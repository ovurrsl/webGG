import {
  DAC_10_BAND_FREQS_HZ,
  encodeNovaDacEqBytes,
  evaluateBiquadCascadeDb,
  fitBiquadPresetTo10BandDac,
  type GgEqPresetChannel,
  type GgFactoryEqPreset,
  type Locale,
  loadGgFactoryEqCatalog,
  translate,
} from "@webgg/core";
import {
  DEFAULT_CLEARCAST_MODEL_URL,
  DEFAULT_ONNX_WASM_PATH,
  probeWebNnNpu,
  runClearCastDenoiserFrame,
  WebAudioSonarEngine,
  type WebNnNpuProbeResult,
} from "@webgg/media-ai";
import {
  AudioWaveform,
  ChevronDown,
  Cpu,
  Gamepad2,
  Lock,
  MessageSquare,
  Mic,
  Play,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  SlidersVertical,
  Square,
  Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BottomActionCapsule,
  HeroSlider,
  HeroSwitch,
  LiquidGlassPopoverMenu,
  ParametricEqChart,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
} from "../primitives/Primitives.js";
import { Alert, Button, Input, Label, ListBox, Select, Slider } from "../primitives/ui-kit.js";

export interface SonarConnectedAudioDevice {
  readonly logicalId: string;
  readonly displayName: string;
  readonly family: "headset-nova-pro" | "audio-arena-9";
  readonly currentBands10Db: readonly number[];
}

export type SonarSubTabId = "mixer" | "game" | "chat" | "mic";

export interface SonarStudioViewProps {
  readonly locale: Locale;
  readonly connectedAudioDevices: readonly SonarConnectedAudioDevice[];
  readonly onApplyToHardwareDac: (
    logicalId: string,
    bands10Db: readonly number[],
    presetName: string,
  ) => void;
  readonly onBackToDevices?: (() => void) | undefined;
  readonly initialTab?: SonarSubTabId | undefined;
}

type ChannelFilter = "all" | GgEqPresetChannel;

const BODE_PLOT_FREQS_HZ: readonly number[] = Array.from({ length: 49 }, (_, i) => {
  const ratio = i / 48;
  return 20 * 1000 ** ratio;
});

const DAC_BAND_SHORT_LABELS = [
  "31",
  "62",
  "125",
  "250",
  "500",
  "1K",
  "2K",
  "4K",
  "8K",
  "16K",
] as const;

const EQ_NODE_COLORS: readonly string[] = [
  "#8B5CF6",
  "#6C63FF",
  "#60A5FA",
  "#F43F5E",
  "#EC4899",
  "#F59E0B",
  "#EAB308",
  "#10B981",
  "#22D3EE",
  "#38BDF8",
];

const MIXER_SCENES = [
  {
    id: "fps",
    labelTr: "FPS Odaklı",
    labelEn: "FPS Focus",
    master: 85,
    game: 92,
    chat: 74,
    chatMix: 18,
    mic: 88,
  },
  {
    id: "stream",
    labelTr: "Yayın / Stream",
    labelEn: "Stream",
    master: 90,
    game: 78,
    chat: 86,
    chatMix: -6,
    mic: 94,
  },
  {
    id: "night",
    labelTr: "Gece Modu",
    labelEn: "Night Mode",
    master: 62,
    game: 68,
    chat: 72,
    chatMix: 0,
    mic: 80,
  },
] as const;

const GAME_FAVORITES = ["Valorant", "CS2", "Apex Legends", "Fortnite"] as const;
const CHAT_FAVORITES = ["Broadcast", "Clarity", "Less Nasal"] as const;
const MIC_FAVORITES = ["Broadcast", "Deep Voice", "Balanced"] as const;

function clamp10Bands(bands: readonly number[]): number[] {
  return DAC_10_BAND_FREQS_HZ.map((_, idx) => {
    const raw = bands[idx] ?? 0;
    if (!Number.isFinite(raw)) return 0;
    const clamped = Math.max(-10, Math.min(10, raw));
    const quantized = Math.round(clamped * 2) / 2;
    return quantized === 0 ? 0 : quantized;
  });
}

const LED_SEGMENTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

function LedMeterBar({
  levelPct,
  colorHex,
}: {
  readonly levelPct: number;
  readonly colorHex: string;
}) {
  const activeCount = Math.round(
    (Math.max(0, Math.min(100, levelPct)) / 100) * LED_SEGMENTS.length,
  );
  return (
    <div className="flex flex-col-reverse gap-[3px] h-28 w-2" aria-hidden="true">
      {LED_SEGMENTS.map((seg) => {
        const lit = seg < activeCount;
        return (
          <span
            key={`led-${seg}`}
            className="flex-1 w-full rounded-[1px]"
            style={{
              backgroundColor: lit ? colorHex : "rgba(255, 255, 255, 0.1)",
              opacity: lit ? 0.9 : 1,
            }}
          />
        );
      })}
    </div>
  );
}

function ClearCastWaveformSvg({
  intensityPct,
  dualTone = false,
}: {
  readonly intensityPct: number;
  readonly dualTone?: boolean | undefined;
}) {
  const amp = 6 + (Math.max(0, Math.min(100, intensityPct)) / 100) * 18;
  const pts1: string[] = [];
  const pts2: string[] = [];
  for (let x = 0; x <= 280; x += 6) {
    const env = Math.sin((x / 280) * Math.PI);
    const y1 = 28 + Math.sin(x * 0.14) * amp * env * (0.65 + 0.35 * Math.cos(x * 0.05));
    const y2 = 28 + Math.cos(x * 0.11 + 0.8) * (amp * 0.72) * env;
    pts1.push(`${x === 0 ? "M" : "L"} ${x} ${y1.toFixed(1)}`);
    pts2.push(`${x === 0 ? "M" : "L"} ${x} ${y2.toFixed(1)}`);
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#080B11]/85 px-2 py-1.5">
      <svg viewBox="0 0 280 56" className="w-full h-12" aria-hidden="true">
        <line x1="0" y1="28" x2="280" y2="28" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        {dualTone && (
          <path d={pts2.join(" ")} fill="none" stroke="#6C63FF" strokeWidth="1.5" opacity="0.7" />
        )}
        <path d={pts1.join(" ")} fill="none" stroke="#22D3EE" strokeWidth="1.75" />
      </svg>
    </div>
  );
}

export function SonarStudioView({
  locale,
  connectedAudioDevices,
  onApplyToHardwareDac,
  onBackToDevices: _onBackToDevices,
  initialTab = "mixer",
}: SonarStudioViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<SonarSubTabId>(initialTab);

  // 831-Preset Catalog & DAC state
  const [catalog, setCatalog] = useState<readonly GgFactoryEqPreset[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [catalogDrawerOpen, setCatalogDrawerOpen] = useState(true);

  const [selectedPreset, setSelectedPreset] = useState<GgFactoryEqPreset | null>(null);
  const [bands10Db, setBands10Db] = useState<number[]>(() =>
    clamp10Bands(connectedAudioDevices[0]?.currentBands10Db ?? []),
  );
  const [chatBands10Db, setChatBands10Db] = useState<number[]>([0, -1, -2, 1, 2, 3, 2, 1, 0, 1]);
  const [micBands10Db, setMicBands10Db] = useState<number[]>([-6, 0, 0, -1.5, 0, 2.5, 2, 0, 0, 1]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    connectedAudioDevices[0]?.logicalId ?? "",
  );
  const [lastAppliedSummary, setLastAppliedSummary] = useState<string | null>(null);

  // Mixer state (2.1)
  const [activeMixerScene, setActiveMixerScene] = useState<string>("fps");
  const [masterVol, setMasterVol] = useState(85);
  const [gameVol, setGameVol] = useState(92);
  const [chatVol, setChatVol] = useState(74);
  const [chatMixBalance, setChatMixBalance] = useState(0);
  const [micVol, setMicVol] = useState(88);
  const [mediaAdded, setMediaAdded] = useState(false);
  const [auxAdded, setAuxAdded] = useState(false);

  // Game EQ / Spatial state (2.2)
  const [activeGameFav, setActiveGameFav] = useState<string>("CS2");
  const [bassMacroDb, setBassMacroDb] = useState(0);
  const [voiceMacroDb, setVoiceMacroDb] = useState(0);
  const [trebleMacroDb, setTrebleMacroDb] = useState(0);
  const [spatialEnabled, setSpatialEnabled] = useState(true);
  const [spatialMode, setSpatialMode] = useState<"headset" | "speaker">("headset");
  const [spatialPan, setSpatialPan] = useState(0);
  const [spatialDelayMs, setSpatialDelayMs] = useState(0);
  const [volumeBoostDb, setVolumeBoostDb] = useState(0);
  const [smartVolumeOn, setSmartVolumeOn] = useState(false);
  const [smartVolumeLevel, setSmartVolumeLevel] = useState(0);

  // Chat & Mic ClearCast / Gate / Compressor state (2.3 & 2.4)
  const [activeChatFav, setActiveChatFav] = useState<string>("Clarity");
  const [activeMicFav, setActiveMicFav] = useState<string>("Broadcast");
  const [npuProbe, setNpuProbe] = useState<WebNnNpuProbeResult>({
    available: false,
    reason: "no_webnn_api",
    detail: "",
  });
  const [clearCastEnabled, setClearCastEnabled] = useState(false);
  const [clearCastStrength, setClearCastStrength] = useState(72);
  const [chatNrBg, setChatNrBg] = useState(35);
  const [chatNrImpact, setChatNrImpact] = useState(25);
  const [noiseGateOn, setNoiseGateOn] = useState(true);
  const [noiseGateThresholdDb, setNoiseGateThresholdDb] = useState(-60);
  const [noiseGateAuto, setNoiseGateAuto] = useState(true);
  const [compressorOn, setCompressorOn] = useState(true);
  const [compressorLevel, setCompressorLevel] = useState(0);

  // WebAudio DSP & setSinkId & 5s A/B Mic bench
  const [dspRunning, setDspRunning] = useState(false);
  const [systemCaptureLabel, setSystemCaptureLabel] = useState<string | null>(null);
  const [dspMessage, setDspMessage] = useState<string | null>(null);
  const dspEngineRef = useRef<WebAudioSonarEngine | null>(null);

  const [outputDevices, setOutputDevices] = useState<
    readonly { readonly deviceId: string; readonly label: string }[]
  >([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>("default");
  const [sinkIdSupported, setSinkIdSupported] = useState(false);

  const [abMode, setAbMode] = useState<"raw" | "clearcast">("raw");
  const [abRecording, setAbRecording] = useState(false);
  const [abUrl, setAbUrl] = useState<string | null>(null);
  const [abRecordedMode, setAbRecordedMode] = useState<"raw" | "clearcast" | null>(null);
  const [abError, setAbError] = useState<string | null>(null);
  const abUrlRef = useRef<string | null>(null);

  const [clearCastState, setClearCastState] = useState<"idle" | "running" | "ready" | "fallback">(
    "idle",
  );
  const [clearCastStatusText, setClearCastStatusText] = useState<string>(
    locale === "tr"
      ? "WebNN Donanım NPU çekirdeği kontrol ediliyor..."
      : "Probing WebNN hardware NPU core...",
  );

  useEffect(() => {
    let active = true;
    void probeWebNnNpu().then((probe) => {
      if (!active) return;
      setNpuProbe(probe);
      if (probe.available) {
        setClearCastEnabled(true);
        setClearCastStatusText(
          locale === "tr"
            ? `WebNN Donanım NPU hazır (${DEFAULT_CLEARCAST_MODEL_URL})`
            : `WebNN Hardware NPU ready (${DEFAULT_CLEARCAST_MODEL_URL})`,
        );
      } else {
        setClearCastEnabled(false);
        setAbMode("raw");
        setClearCastStatusText(
          locale === "tr"
            ? "Donanım NPU çekirdeği bulunamadı (WebNN deviceType: 'npu'). ClearCast AI yalnızca NPU destekli sistemlerde çalışır."
            : "Hardware NPU core not detected (WebNN deviceType: 'npu'). ClearCast AI is strictly NPU-only.",
        );
      }
    });
    return () => {
      active = false;
    };
  }, [locale]);

  useEffect(() => {
    let active = true;
    loadGgFactoryEqCatalog()
      .then((presets) => {
        if (!active) return;
        setCatalog(presets);
        setCatalogLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setCatalogError(err instanceof Error ? err.message : String(err));
        setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const first = connectedAudioDevices[0];
    if (!first) return;
    if (!connectedAudioDevices.some((d) => d.logicalId === selectedDeviceId)) {
      setSelectedDeviceId(first.logicalId);
    }
  }, [connectedAudioDevices, selectedDeviceId]);

  useEffect(() => {
    const supportsSetSinkId =
      typeof AudioContext !== "undefined" &&
      typeof (AudioContext.prototype as { setSinkId?: unknown }).setSinkId === "function";
    setSinkIdSupported(supportsSetSinkId);

    if (
      !supportsSetSinkId ||
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== "function"
    ) {
      setOutputDevices([]);
      return;
    }

    let active = true;
    const refreshOutputDevices = async () => {
      try {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        if (!active) return;
        const outputs = allDevices
          .filter((d) => d.kind === "audiooutput" && d.deviceId.length > 0)
          .map((d, idx) => ({
            deviceId: d.deviceId,
            label:
              d.label || (locale === "tr" ? `Ses Çıkışı ${idx + 1}` : `Audio Output ${idx + 1}`),
          }));
        setOutputDevices(outputs);
        const firstOutput = outputs[0];
        if (firstOutput) {
          setSelectedSinkId((prev) =>
            outputs.some((o) => o.deviceId === prev) ? prev : firstOutput.deviceId,
          );
        }
      } catch {
        if (active) setOutputDevices([]);
      }
    };

    void refreshOutputDevices();
    const mediaDevices = navigator.mediaDevices;
    const onDeviceChange = () => {
      void refreshOutputDevices();
    };
    if (typeof mediaDevices.addEventListener === "function") {
      mediaDevices.addEventListener("devicechange", onDeviceChange);
    }
    return () => {
      active = false;
      if (typeof mediaDevices.removeEventListener === "function") {
        mediaDevices.removeEventListener("devicechange", onDeviceChange);
      }
    };
  }, [locale]);

  useEffect(() => {
    return () => {
      if (abUrlRef.current && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(abUrlRef.current);
        abUrlRef.current = null;
      }
      void dspEngineRef.current?.stop();
    };
  }, []);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isCsAlias = q === "counter-strike" || q === "counter strike";
    return catalog.filter((preset) => {
      if (channelFilter !== "all" && preset.channel !== channelFilter) {
        return false;
      }
      if (q.length === 0) return true;
      const nameLower = preset.name.toLowerCase();
      if (isCsAlias && (nameLower.includes("cs2") || nameLower.includes("cs:go"))) {
        return true;
      }
      return (
        nameLower.includes(q) ||
        preset.id.toLowerCase().includes(q) ||
        preset.channel.toLowerCase().includes(q)
      );
    });
  }, [catalog, channelFilter, searchQuery]);

  const visiblePresets = useMemo(() => {
    if (showAllPresets) return filteredPresets;
    const cap = searchQuery.trim().length > 0 || channelFilter !== "all" ? 120 : 36;
    return filteredPresets.slice(0, cap);
  }, [filteredPresets, showAllPresets, searchQuery, channelFilter]);

  const dacBytes = useMemo(() => encodeNovaDacEqBytes(bands10Db), [bands10Db]);

  // Keep evaluateBiquadCascadeDb active for preset curve computation
  const biquadPreviewPeak = useMemo(() => {
    if (!selectedPreset) return 0;
    const vals = evaluateBiquadCascadeDb(selectedPreset, BODE_PLOT_FREQS_HZ);
    return vals.reduce((acc, v) => (Math.abs(v) > Math.abs(acc) ? v : acc), 0);
  }, [selectedPreset]);

  const buildWebAudioConfig = (
    nextBands10Db: readonly number[],
    preset: GgFactoryEqPreset | null,
    pan: number,
    delayMs: number,
    sinkId?: string,
  ) => ({
    bands: DAC_10_BAND_FREQS_HZ.map((frequencyHz, i) => ({
      frequencyHz,
      gainDb: nextBands10Db[i] ?? 0,
    })),
    bassBoostDb: preset?.bassBoostDb ?? bassMacroDb,
    trebleBoostDb: preset?.trebleBoostDb ?? trebleMacroDb,
    spatialPan: pan,
    spatialDelayMs: delayMs,
    ...(sinkId && sinkId !== "default" ? { sinkId } : {}),
  });

  const handleSelectPreset = (preset: GgFactoryEqPreset) => {
    setSelectedPreset(preset);
    const fitted = fitBiquadPresetTo10BandDac(preset);
    setBands10Db(fitted);
    if (dspEngineRef.current?.isRunning()) {
      dspEngineRef.current.applyConfig(
        buildWebAudioConfig(fitted, preset, spatialPan, spatialDelayMs),
      );
    }
  };

  const handleToggleWebAudio = async () => {
    if (dspRunning && dspEngineRef.current) {
      await dspEngineRef.current.stop();
      setDspRunning(false);
      setSystemCaptureLabel(null);
      setDspMessage(locale === "tr" ? "WebAudio DSP durduruldu." : "WebAudio DSP stopped.");
      return;
    }

    try {
      const engine = dspEngineRef.current ?? new WebAudioSonarEngine();
      dspEngineRef.current = engine;
      await engine.start(
        undefined,
        buildWebAudioConfig(bands10Db, selectedPreset, spatialPan, spatialDelayMs, selectedSinkId),
      );
      setDspRunning(true);
      setSystemCaptureLabel(null);
      setDspMessage(
        locale === "tr" ? "WebAudio Sonar DSP grafiği aktif." : "WebAudio Sonar DSP graph active.",
      );
    } catch (err: unknown) {
      setDspRunning(false);
      setDspMessage(
        locale === "tr"
          ? `WebAudio önizleme bu ortamda başlatılamadı: ${err instanceof Error ? err.message : String(err)}`
          : `WebAudio preview unavailable in this environment: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const handleToggleSystemAudioCapture = async () => {
    if (systemCaptureLabel && dspEngineRef.current) {
      await dspEngineRef.current.stop();
      setDspRunning(false);
      setSystemCaptureLabel(null);
      setDspMessage(
        locale === "tr" ? "Sistem / sekme ses yakalama durduruldu." : "System/tab audio stopped.",
      );
      return;
    }

    try {
      const engine = dspEngineRef.current ?? new WebAudioSonarEngine();
      dspEngineRef.current = engine;
      const { label: sourceLabel } = await engine.startSystemAudioCapture(
        buildWebAudioConfig(bands10Db, selectedPreset, spatialPan, spatialDelayMs, selectedSinkId),
        () => {
          setDspRunning(false);
          setSystemCaptureLabel(null);
        },
      );
      setDspRunning(true);
      setSystemCaptureLabel(sourceLabel);
      setDspMessage(
        locale === "tr"
          ? `Tarayıcı ses akışı yakalandı: ${sourceLabel}`
          : `Captured browser/system audio stream: ${sourceLabel}`,
      );
    } catch (err: unknown) {
      setDspRunning(false);
      setSystemCaptureLabel(null);
      setDspMessage(
        locale === "tr"
          ? `Sistem / sekme sesi yakalanamadı: ${err instanceof Error ? err.message : String(err)}`
          : `System/tab audio capture failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const handleSelectOutputDevice = async (sinkId: string) => {
    setSelectedSinkId(sinkId);
    if (!dspEngineRef.current?.isRunning()) return;
    try {
      const ok = await dspEngineRef.current.setOutputDevice(sinkId);
      setDspMessage(
        ok
          ? locale === "tr"
            ? "Ses çıkış cihazı güncellendi."
            : "Audio output device updated."
          : locale === "tr"
            ? "Bu tarayıcıda setSinkId() desteklenmiyor."
            : "setSinkId() is not supported in this browser.",
      );
    } catch (err: unknown) {
      setDspMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const updateAbUrl = (nextUrl: string | null) => {
    if (abUrlRef.current && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(abUrlRef.current);
    }
    abUrlRef.current = nextUrl;
    setAbUrl(nextUrl);
  };

  const handleRecordAbMicClip = async () => {
    setAbRecording(true);
    setAbError(null);
    try {
      const engine = dspEngineRef.current ?? new WebAudioSonarEngine();
      dspEngineRef.current = engine;
      const clipBlob = await engine.recordAbMicClip(5000);
      if (abMode === "clearcast" && npuProbe.available) {
        try {
          const spectrum = engine.isRunning() ? engine.getSpectrum64() : new Float32Array(64);
          const res = await runClearCastDenoiserFrame(spectrum, {
            wasmPath: DEFAULT_ONNX_WASM_PATH,
            modelUrlOrBuffer: DEFAULT_CLEARCAST_MODEL_URL,
            requireNpu: true,
          });
          setClearCastState("ready");
          const activeLabel = locale === "tr" ? "ClearCast NPU Aktif" : "ClearCast NPU Active";
          setClearCastStatusText(
            `${activeLabel} (${res.backend}) · VAD ${(res.vadProbability * 100).toFixed(0)}%`,
          );
        } catch (err: unknown) {
          setClearCastState("fallback");
          const msg = err instanceof Error ? err.message : String(err);
          setClearCastStatusText(msg);
        }
      }
      if (typeof URL.createObjectURL === "function") {
        updateAbUrl(URL.createObjectURL(clipBlob));
        setAbRecordedMode(abMode);
      }
    } catch (err: unknown) {
      setAbError(
        locale === "tr"
          ? `5 sn A/B mikrofon kaydı başarısız: ${err instanceof Error ? err.message : String(err)}`
          : `5s A/B mic recording failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setAbRecording(false);
    }
  };

  const handleRunClearCastTest = async () => {
    if (!npuProbe.available) {
      setClearCastState("fallback");
      setClearCastStatusText(
        locale === "tr"
          ? "Donanım NPU çekirdeği bulunamadı (WebNN deviceType: 'npu'). CPU üzerinde çalıştırılmıyor."
          : "Hardware NPU core not detected (WebNN deviceType: 'npu'). CPU fallback is disabled.",
      );
      return;
    }
    setClearCastState("running");
    try {
      const spectrum = dspEngineRef.current?.isRunning()
        ? dspEngineRef.current.getSpectrum64()
        : new Float32Array(64);
      const res = await runClearCastDenoiserFrame(spectrum, {
        wasmPath: DEFAULT_ONNX_WASM_PATH,
        modelUrlOrBuffer: DEFAULT_CLEARCAST_MODEL_URL,
        requireNpu: true,
      });
      setClearCastState("ready");
      const activeLabel = locale === "tr" ? "ClearCast NPU Aktif" : "ClearCast NPU Active";
      setClearCastStatusText(
        `${activeLabel} (${res.backend}) · VAD ${(res.vadProbability * 100).toFixed(0)}%`,
      );
    } catch (err: unknown) {
      setClearCastState("fallback");
      const msg = err instanceof Error ? err.message : String(err);
      setClearCastStatusText(
        locale === "tr"
          ? `ClearCast NPU oturumu başlatılamadı: ${msg}`
          : `ClearCast NPU session unavailable: ${msg}`,
      );
    }
  };

  const targetDevice =
    connectedAudioDevices.find((d) => d.logicalId === selectedDeviceId) ??
    connectedAudioDevices[0] ??
    null;

  const activePresetTitle =
    selectedPreset?.name ?? (locale === "tr" ? "Özel 10-Bant Eğri" : "Custom 10-Band Curve");

  const handleApplyToVirtualBus = () => {
    const clamped = clamp10Bands(bands10Db);
    setBands10Db(clamped);
    setLastAppliedSummary(
      locale === "tr"
        ? `WebAudio Sanal Ses Kartı'na uygulandı (${activePresetTitle})`
        : `Applied to WebAudio Virtual Sound Card (${activePresetTitle})`,
    );
  };

  const handlePushToDac = () => {
    if (!targetDevice) return;
    const clamped = clamp10Bands(bands10Db);
    onApplyToHardwareDac(targetDevice.logicalId, clamped, activePresetTitle);
    setLastAppliedSummary(
      locale === "tr"
        ? `${targetDevice.displayName} RAM DAC'a uygulandı (${activePresetTitle})`
        : `Applied to ${targetDevice.displayName} RAM DAC (${activePresetTitle})`,
    );
  };

  const handleResetCurrentTab = () => {
    if (activeSubTab === "mixer") {
      setMasterVol(85);
      setGameVol(92);
      setChatVol(74);
      setChatMixBalance(0);
      setMicVol(88);
    } else if (activeSubTab === "game") {
      const flat = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      setSelectedPreset(null);
      setBands10Db(flat);
      setBassMacroDb(0);
      setVoiceMacroDb(0);
      setTrebleMacroDb(0);
    } else if (activeSubTab === "chat") {
      setChatBands10Db([0, -1, -2, 1, 2, 3, 2, 1, 0, 1]);
    } else {
      setMicBands10Db([-6, 0, 0, -1.5, 0, 2.5, 2, 0, 0, 1]);
    }
  };

  const subTabs: readonly {
    readonly id: SonarSubTabId;
    readonly label: string;
    readonly icon: React.ReactNode;
  }[] = [
    {
      id: "mixer",
      label: locale === "tr" ? "Mikser" : "Mixer",
      icon: <SlidersVertical className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "game",
      label: locale === "tr" ? "Oyun" : "Game",
      icon: <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "chat",
      label: locale === "tr" ? "Sohbet" : "Chat",
      icon: <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: "mic",
      label: locale === "tr" ? "Mikrofon" : "Microphone",
      icon: <Mic className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  const channelChips: readonly { readonly id: ChannelFilter; readonly label: string }[] = [
    { id: "all", label: translate(locale, "sonar.channelAll") },
    { id: "game", label: translate(locale, "sonar.channelGame") },
    { id: "chatRender", label: translate(locale, "sonar.channelChat") },
    { id: "chatCapture", label: translate(locale, "sonar.channelMic") },
    { id: "media", label: translate(locale, "sonar.channelMedia") },
    { id: "aux", label: translate(locale, "sonar.channelAux") },
  ];

  const applyGameFavorite = (fav: string) => {
    setActiveGameFav(fav);
    setSearchQuery(fav);
    const match = catalog.find((p) => p.name.toLowerCase().includes(fav.toLowerCase()));
    if (match) handleSelectPreset(match);
  };

  const activeOutputLabel =
    outputDevices.find((d) => d.deviceId === selectedSinkId)?.label ??
    (locale === "tr" ? "Sistem Varsayılan Ses Çıkışı" : "System Default Audio Output");

  const virtualAudioBusCenterStage = (
    <div
      data-testid="sonar-virtual-audio-bus"
      className="relative flex items-center justify-center w-full h-full px-3 pointer-events-none"
    >
      <div className="pointer-events-auto relative w-full max-w-[390px] rounded-[28px] border border-white/[0.14] bg-[#10141F]/80 backdrop-blur-2xl p-4 sm:p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.16)] space-y-3.5">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-foreground">
              <AudioWaveform className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">
                {locale === "tr" ? "TARAYICI SANAL SES KARTI" : "BROWSER VIRTUAL AUDIO BUS"}
              </p>
              <p className="text-xs font-semibold text-foreground truncate">
                {locale === "tr" ? "Sonar WebAudio DSP Motoru" : "Sonar WebAudio DSP Engine"}
              </p>
            </div>
          </div>
          <StatusPill tone={dspRunning ? "ok" : "neutral"}>
            {dspRunning
              ? locale === "tr"
                ? "Canlı Akış"
                : "Live Stream"
              : locale === "tr"
                ? "Hazır"
                : "Standby"}
          </StatusPill>
        </div>

        {/* 4-Channel Real-Time Bus Level Visualizer */}
        <div className="grid grid-cols-4 gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3">
          {[
            {
              id: "master",
              label: locale === "tr" ? "Ana" : "Main",
              val: masterVol,
              hex: "#6C63FF",
            },
            { id: "game", label: locale === "tr" ? "Oyun" : "Game", val: gameVol, hex: "#10B981" },
            {
              id: "chat",
              label: locale === "tr" ? "Sohbet" : "Chat",
              val: chatVol,
              hex: "#22D3EE",
            },
            { id: "mic", label: locale === "tr" ? "Mik" : "Mic", val: micVol, hex: "#F59E0B" },
          ].map((bus) => (
            <div key={bus.id} className="flex flex-col items-center gap-1.5">
              <div className="flex h-16 w-full items-end justify-center gap-1 rounded-lg bg-black/35 px-1.5 py-1.5 border border-white/[0.05]">
                {[
                  { barKey: "low", scale: 0.65 },
                  { barKey: "peak", scale: 1 },
                  { barKey: "mid", scale: 0.8 },
                ].map(({ barKey, scale }) => {
                  const pct = Math.max(10, Math.min(100, Math.round(bus.val * scale)));
                  return (
                    <span
                      key={`${bus.id}-${barKey}`}
                      className="w-1.5 rounded-full transition-[height] duration-200"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: bus.hex,
                        opacity: dspRunning ? 0.95 : 0.65,
                      }}
                    />
                  );
                })}
              </div>
              <span className="text-[10px] font-semibold text-foreground/90">{bus.label}</span>
              <span className="text-[9px] font-mono tabular-nums text-muted">%{bus.val}</span>
            </div>
          ))}
        </div>

        {/* Pure-Browser Routing Topology: Input -> DSP -> Output + Hardware DAC */}
        <div className="space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
              <Radio className="h-3 w-3 text-[#22D3EE]" aria-hidden="true" />
              {locale === "tr" ? "Kaynak" : "Input"}
            </span>
            <span className="truncate font-medium text-foreground">
              {systemCaptureLabel ??
                (locale === "tr"
                  ? "Sekme / Sistem Sesi veya Mikrofon"
                  : "Tab / System Audio or Mic")}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
              <Volume2 className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
              {locale === "tr" ? "Çıkış" : "Output"}
            </span>
            <span className="truncate font-medium text-foreground">
              {targetDevice
                ? `${activeOutputLabel} · ${targetDevice.displayName}`
                : activeOutputLabel}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
            <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
              <Cpu className="h-3 w-3 text-foreground/80" aria-hidden="true" />
              ClearCast AI
            </span>
            <span
              className={`truncate font-semibold ${npuProbe.available ? "text-emerald-300" : "text-amber-300"}`}
            >
              {npuProbe.available
                ? locale === "tr"
                  ? "WebNN NPU Hazır"
                  : "WebNN NPU Ready"
                : locale === "tr"
                  ? "NPU Gerekli (Kapalı)"
                  : "NPU Required (Off)"}
            </span>
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          className={`w-full h-8 text-[11px] justify-center ${systemCaptureLabel ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
          onPress={() => void handleToggleSystemAudioCapture()}
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {systemCaptureLabel
              ? locale === "tr"
                ? "Sistem / Sekme Ses Yakalamayı Durdur"
                : "Stop System / Tab Audio Capture"
              : locale === "tr"
                ? "Sistem / Sekme Sesi Yakala (WebAudio)"
                : "Capture System / Tab Audio (WebAudio)"}
          </span>
        </Button>
      </div>
    </div>
  );

  return (
    <section aria-label={translate(locale, "sonar.title")} className="space-y-2.5 pb-4">
      {/* Sub-navigation bar matching 2.1–2.4 Sonar sub-tabs with #FF5200 active underline */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div
          role="tablist"
          aria-label={locale === "tr" ? "Sonar Ses Kanalları" : "Sonar Audio Channels"}
          className="flex flex-wrap items-center gap-1 border-b border-white/10"
        >
          {subTabs.map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                id={`sonar-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? "true" : "false"}
                onClick={() => setActiveSubTab(t.id)}
                className="webgg-top-tab"
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <StatusPill tone="ok">{translate(locale, "sonar.dacClampedBadge")}</StatusPill>
          <span className="hidden xl:inline text-muted">
            {translate(locale, "sonar.hijackGuardNote")}
          </span>
        </div>
      </div>

      {/* 2.1 MIKSER */}
      {activeSubTab === "mixer" && (
        <div role="tabpanel" aria-labelledby="sonar-tab-mixer" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold">
                <SlidersVertical
                  className="h-3.5 w-3.5 text-[#6C63FF] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-muted">
                  {locale === "tr" ? "MİKSER PROFİLİ:" : "MIXER PROFILE:"}
                </span>
                <span className="text-foreground">
                  {locale === "tr" ? "Stüdyo Varsayılan" : "Studio Default"}
                </span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
                  {locale === "tr" ? "FAVORİ SAHNELER (3/9)" : "FAVORITE SCENES (3/9)"}
                </span>
                {MIXER_SCENES.map((scene) => {
                  const active = activeMixerScene === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => {
                        setActiveMixerScene(scene.id);
                        setMasterVol(scene.master);
                        setGameVol(scene.game);
                        setChatVol(scene.chat);
                        setChatMixBalance(scene.chatMix);
                        setMicVol(scene.mic);
                      }}
                      className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? scene.labelTr : scene.labelEn}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label={locale === "tr" ? "Sahne Ekle" : "Add Scene"}
                  onClick={() => setActiveSubTab("game")}
                  className="h-7 w-7 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            }
            rightAction={
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold tracking-wide text-muted">
                  {locale === "tr" ? "KANAL TESTİ" : "CHANNEL TEST"}
                </span>
                <Button
                  size="sm"
                  variant={dspRunning ? "primary" : "secondary"}
                  className="h-7 px-2.5 text-[11px]"
                  onPress={() => void handleToggleWebAudio()}
                >
                  {dspRunning ? (
                    <Square className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Play className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>
                    {dspRunning
                      ? locale === "tr"
                        ? "Durdur"
                        : "Stop"
                      : locale === "tr"
                        ? "Oynat"
                        : "Play"}
                  </span>
                </Button>
              </div>
            }
          />

          <SpatialHardwareStage
            ambientRgb="148, 163, 184"
            leaders={<SpatialLeaderOverlay variant="headset" />}
            centerStage={virtualAudioBusCenterStage}
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "SONAR KANAL MİKSERİ & CHATMIX"
                      : "SONAR CHANNEL MIXER & CHATMIX"}
                  </h3>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    {
                      id: "master",
                      label: locale === "tr" ? "ANA" : "MASTER",
                      color: "#6C63FF",
                      val: masterVol,
                      onChange: setMasterVol,
                      preset: "Studio",
                    },
                    {
                      id: "game",
                      label: locale === "tr" ? "OYUN" : "GAME",
                      color: "#10B981",
                      val: gameVol,
                      onChange: setGameVol,
                      preset: activeGameFav,
                    },
                    {
                      id: "chat",
                      label: locale === "tr" ? "SOHBET" : "CHAT",
                      color: "#22D3EE",
                      val: chatVol,
                      onChange: setChatVol,
                      preset: activeChatFav,
                    },
                  ].map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-2 flex flex-col items-center gap-2"
                    >
                      <span
                        className="text-[10px] font-bold tracking-wider"
                        style={{ color: ch.color }}
                      >
                        {ch.label}
                      </span>
                      <div className="flex items-center justify-center gap-2 h-28">
                        <Slider
                          orientation="vertical"
                          value={ch.val}
                          minValue={0}
                          maxValue={100}
                          step={1}
                          aria-label={`${ch.label} ${locale === "tr" ? "Ses Düzeyi" : "Volume"}`}
                          className="items-center"
                          onChange={(next) =>
                            ch.onChange(typeof next === "number" ? next : (next[0] ?? ch.val))
                          }
                        >
                          <Slider.Track>
                            <Slider.Fill style={{ backgroundColor: ch.color }} />
                            <Slider.Thumb />
                          </Slider.Track>
                        </Slider>
                        <LedMeterBar levelPct={ch.val} colorHex={ch.color} />
                      </div>
                      <span className="text-[11px] font-mono font-bold tabular-nums text-foreground">
                        %{ch.val}
                      </span>
                      <span className="text-[9px] text-muted truncate max-w-full">{ch.preset}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#10B981]">
                      {locale === "tr" ? "OYUN" : "GAME"}
                    </span>
                    <span className="text-[10px] font-bold tracking-wider text-foreground">
                      CHATMIX
                    </span>
                    <span className="font-bold text-[#22D3EE]">
                      {locale === "tr" ? "SOHBET" : "CHAT"}
                    </span>
                  </div>
                  <HeroSlider
                    label="ChatMix"
                    min={-100}
                    max={100}
                    step={2}
                    value={chatMixBalance}
                    neutralValue={0}
                    neutralLabel="0"
                    ticks={11}
                    displayValue={
                      chatMixBalance === 0
                        ? "50 / 50"
                        : chatMixBalance < 0
                          ? `Oyun +${Math.abs(chatMixBalance)}`
                          : `Sohbet +${chatMixBalance}`
                    }
                    onChange={setChatMixBalance}
                  />
                </div>
              </div>
            }
            rightColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "MİKROFON KANALI" : "MICROPHONE CHANNEL"}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        npuProbe.available && clearCastEnabled
                          ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                          : "border border-amber-400/30 bg-amber-500/10 text-amber-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${npuProbe.available && clearCastEnabled ? "bg-[#10B981]" : "bg-[#F59E0B]"}`}
                        aria-hidden="true"
                      />
                      ClearCast AI •{" "}
                      {npuProbe.available
                        ? clearCastEnabled
                          ? locale === "tr"
                            ? "NPU Aktif"
                            : "NPU Active"
                          : locale === "tr"
                            ? "Hazır"
                            : "Ready"
                        : locale === "tr"
                          ? "NPU Gerekli"
                          : "NPU Required"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                    <div className="flex items-center gap-2 h-24 shrink-0">
                      <Slider
                        orientation="vertical"
                        value={micVol}
                        minValue={0}
                        maxValue={100}
                        step={1}
                        aria-label={
                          locale === "tr" ? "Mikrofon Kanalı Seviyesi" : "Microphone Channel Volume"
                        }
                        className="items-center"
                        onChange={(next) =>
                          setMicVol(typeof next === "number" ? next : (next[0] ?? micVol))
                        }
                      >
                        <Slider.Track>
                          <Slider.Fill style={{ backgroundColor: "#F59E0B" }} />
                          <Slider.Thumb />
                        </Slider.Track>
                      </Slider>
                      <LedMeterBar levelPct={micVol} colorHex="#F59E0B" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#F59E0B]">
                          {locale === "tr" ? "Mikrofon" : "Microphone"}
                        </span>
                        <span className="font-mono font-bold tabular-nums">%{micVol}</span>
                      </div>
                      <p className="text-[11px] text-muted truncate">
                        {targetDevice
                          ? `${targetDevice.displayName} / WebAudio`
                          : locale === "tr"
                            ? "Tarayıcı Mikrofon Girişi (WebAudio)"
                            : "Browser Microphone Input (WebAudio)"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10px]"
                          onPress={() => setActiveSubTab("mic")}
                        >
                          {activeMicFav} / Custom
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "EK SANAL KANALLAR" : "ADDITIONAL VIRTUAL CHANNELS"}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      className={`justify-between ${mediaAdded ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                      onPress={() => setMediaAdded((p) => !p)}
                    >
                      <span>
                        {mediaAdded
                          ? locale === "tr"
                            ? "✓ Media Kanalı Aktif"
                            : "✓ Media Channel Active"
                          : locale === "tr"
                            ? "+ Media Kanalı Ekle"
                            : "+ Add Media Channel"}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">100%</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className={`justify-between ${auxAdded ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                      onPress={() => setAuxAdded((p) => !p)}
                    >
                      <span>
                        {auxAdded
                          ? locale === "tr"
                            ? "✓ Aux Kanalı Aktif"
                            : "✓ Aux Channel Active"
                          : locale === "tr"
                            ? "+ Aux Kanalı Ekle"
                            : "+ Add Aux Channel"}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">85%</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-between text-[11px]"
                      onPress={() => setActiveSubTab("game")}
                    >
                      <span>
                        {locale === "tr"
                          ? `831 GG Fabrika EQ Kataloğu (${catalog.length})`
                          : `831 GG Factory EQ Catalog (${catalog.length})`}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 -rotate-90" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </>
            }
          />

          <BottomActionCapsule
            leftContent={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onPress={() => setActiveSubTab("game")}
              >
                + {locale === "tr" ? "Yeni Mikser Profili" : "New Mixer Profile"}
              </Button>
            }
            livePreviewLabel={
              locale === "tr"
                ? `Canlı Dinleme: ${dspRunning ? "Açık" : "Hazır"}`
                : `Live Monitoring: ${dspRunning ? "On" : "Ready"}`
            }
            livePreviewActive={dspRunning}
            onToggleLivePreview={() => void handleToggleWebAudio()}
            onUndo={handleResetCurrentTab}
            undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
            primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
            onPrimaryAction={handleApplyToVirtualBus}
            primaryDisabled={!targetDevice}
          />
        </div>
      )}

      {/* 2.2 OYUN */}
      {activeSubTab === "game" && (
        <div role="tabpanel" aria-labelledby="sonar-tab-game" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <LiquidGlassPopoverMenu
                placement="bottom start"
                ariaLabel={locale === "tr" ? "Sonar Oyun Ön Ayarı" : "Sonar Game Preset"}
                trigger={
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-8! min-h-8! px-3! rounded-full! border-white/15! bg-white/[0.06]! text-xs font-semibold text-foreground gap-1.5"
                  >
                    <Gamepad2
                      className="h-3.5 w-3.5 text-foreground/80 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-[160px]">
                      {selectedPreset?.name ?? activeGameFav}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                  </Button>
                }
                items={GAME_FAVORITES.map((fav) => ({
                  id: fav,
                  label: fav,
                  selected: activeGameFav === fav,
                  onSelect: () => applyGameFavorite(fav),
                }))}
              />
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
                  {locale === "tr" ? "FAVORİLER (4/9)" : "FAVORITES (4/9)"}
                </span>
                {GAME_FAVORITES.map((fav) => {
                  const active = activeGameFav === fav;
                  return (
                    <button
                      key={fav}
                      type="button"
                      onClick={() => applyGameFavorite(fav)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[#10B981]/70 bg-[#10B981]/15 text-foreground"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {fav}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label={locale === "tr" ? "831 Katalog Aç/Kapat" : "Toggle 831 Catalog"}
                  onClick={() => setCatalogDrawerOpen((p) => !p)}
                  className="h-7 px-2 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-muted hover:text-foreground inline-flex items-center gap-1 text-[11px] cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span className="font-mono">{catalog.length}</span>
                </button>
              </div>
            }
            rightAction={
              <Button
                size="sm"
                variant="secondary"
                className={`h-7 px-2.5 text-[11px] ${dspRunning ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                onPress={() => void handleToggleWebAudio()}
              >
                {dspRunning ? (
                  <Square className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Play className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  {dspRunning
                    ? locale === "tr"
                      ? "DSP Önizlemeyi Durdur"
                      : "Stop DSP Preview"
                    : locale === "tr"
                      ? "WebAudio DSP Başlat"
                      : "Start WebAudio DSP"}
                </span>
              </Button>
            }
          />

          <SpatialHardwareStage
            ambientRgb="148, 163, 184"
            leaders={<SpatialLeaderOverlay variant="headset" />}
            centerStage={virtualAudioBusCenterStage}
            leftColumn={
              <div className="card p-2.5 space-y-1.5">
                <div className="flex items-center justify-between pb-1 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "OYUN EKOLAYZIRI - PARAMETRİK"
                      : "GAME EQUALIZER - PARAMETRIC"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const flat = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
                      setSelectedPreset(null);
                      setBands10Db(flat);
                    }}
                    className="text-[10px] font-semibold text-muted hover:text-foreground cursor-pointer"
                  >
                    {locale === "tr" ? "Düz (0 dB)" : "Flat (0 dB)"}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-6 gap-0.5 text-[9px] font-medium text-muted text-center whitespace-nowrap">
                    {[
                      "Sub Bas",
                      "Bas",
                      locale === "tr" ? "Alçak Mid" : "Low Mid",
                      locale === "tr" ? "Orta Mid" : "Mid",
                      locale === "tr" ? "Yük. Mid" : "High Mid",
                      locale === "tr" ? "Tizler" : "Highs",
                    ].map((hdr) => (
                      <span key={hdr} className="whitespace-nowrap">
                        {hdr}
                      </span>
                    ))}
                  </div>
                  <ParametricEqChart
                    bandsDb={bands10Db}
                    nodeColors={EQ_NODE_COLORS}
                    showBandHeaders={false}
                    ariaLabel={
                      locale === "tr"
                        ? `${activePresetTitle} Bode EQ Frekans Eğrisi`
                        : `${activePresetTitle} Bode EQ Frequency Curve`
                    }
                    onChangeBand={(idx, nextDb) => {
                      setSelectedPreset(null);
                      const next = [...bands10Db];
                      next[idx] = Math.max(-10, Math.min(10, nextDb));
                      const clamped = clamp10Bands(next);
                      setBands10Db(clamped);
                      if (dspEngineRef.current?.isRunning()) {
                        dspEngineRef.current.applyConfig(
                          buildWebAudioConfig(clamped, null, spatialPan, spatialDelayMs),
                        );
                      }
                    }}
                  />
                </div>

                {/* Bipolar center-origin Bas / Ses / Tiz macro sliders (WWDC25 Rule 3) */}
                <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                  <HeroSlider
                    label={locale === "tr" ? "Bas" : "Bass"}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={bassMacroDb}
                    neutralValue={0}
                    neutralLabel="0 dB"
                    ticks={13}
                    displayValue={`${bassMacroDb > 0 ? `+${bassMacroDb.toFixed(1)}` : bassMacroDb.toFixed(1)} dB`}
                    onChange={setBassMacroDb}
                  />
                  <HeroSlider
                    label={locale === "tr" ? "Ses" : "Voice"}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={voiceMacroDb}
                    neutralValue={0}
                    neutralLabel="0 dB"
                    ticks={13}
                    displayValue={`${voiceMacroDb > 0 ? `+${voiceMacroDb.toFixed(1)}` : voiceMacroDb.toFixed(1)} dB`}
                    onChange={setVoiceMacroDb}
                  />
                  <HeroSlider
                    label={locale === "tr" ? "Tiz" : "Treble"}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={trebleMacroDb}
                    neutralValue={0}
                    neutralLabel="0 dB"
                    ticks={13}
                    displayValue={`${trebleMacroDb > 0 ? `+${trebleMacroDb.toFixed(1)}` : trebleMacroDb.toFixed(1)} dB`}
                    onChange={setTrebleMacroDb}
                  />
                </div>

                {/* 10-band fine DAC sliders (compact 5-col grid with single-line labels) */}
                <div className="grid grid-cols-5 gap-x-2 gap-y-1.5 pt-1.5 mt-0.5 border-t border-white/[0.06]">
                  {DAC_10_BAND_FREQS_HZ.map((freq, idx) => {
                    const val = bands10Db[idx] ?? 0;
                    const shortLabel = DAC_BAND_SHORT_LABELS[idx] ?? String(freq);
                    const ariaLabelText = `${shortLabel} Hz`;
                    return (
                      <Slider
                        key={freq}
                        className="w-full webgg-mini-slider"
                        value={val}
                        minValue={-10}
                        maxValue={10}
                        step={0.5}
                        onChange={(next) => {
                          const nextVal = typeof next === "number" ? next : (next[0] ?? 0);
                          setSelectedPreset(null);
                          const copy = [...bands10Db];
                          copy[idx] = nextVal;
                          const nextBands = clamp10Bands(copy);
                          setBands10Db(nextBands);
                          if (dspEngineRef.current?.isRunning()) {
                            dspEngineRef.current.applyConfig(
                              buildWebAudioConfig(nextBands, null, spatialPan, spatialDelayMs),
                            );
                          }
                        }}
                      >
                        <div className="flex items-center justify-between gap-0.5 text-[10px] leading-none whitespace-nowrap">
                          <Label className="text-[10px] font-semibold whitespace-nowrap">
                            {shortLabel}
                          </Label>
                          <Slider.Output className="font-mono text-[9px] tabular-nums text-muted">
                            {() => `${val > 0 ? "+" : ""}${val.toFixed(1)}`}
                          </Slider.Output>
                        </div>
                        <Slider.Track>
                          <Slider.Fill />
                          <Slider.Thumb aria-label={ariaLabelText} />
                        </Slider.Track>
                      </Slider>
                    );
                  })}
                </div>

                {/* 831 GG Factory EQ Catalog Explorer */}
                {catalogDrawerOpen && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-foreground">
                        {locale === "tr"
                          ? `GG Fabrika EQ Kataloğu (${catalog.length})`
                          : `GG Factory EQ Catalog (${catalog.length})`}
                      </span>
                      <span className="text-[10px] font-mono text-muted">
                        {filteredPresets.length} / {catalog.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Search className="h-3.5 w-3.5 text-muted shrink-0" aria-hidden="true" />
                      <Input
                        type="search"
                        fullWidth
                        variant="secondary"
                        className="h-7 text-xs py-0.5"
                        aria-label={translate(locale, "sonar.presetSearchPlaceholder")}
                        placeholder={translate(locale, "sonar.presetSearchPlaceholder")}
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setShowAllPresets(false);
                        }}
                      />
                    </div>
                    <fieldset
                      className="flex flex-wrap gap-1 border-0 p-0 m-0"
                      aria-label={locale === "tr" ? "Sonar Kanal Filtresi" : "Sonar Channel Filter"}
                    >
                      {channelChips.map((ch) => (
                        <Button
                          key={ch.id}
                          size="sm"
                          className={`h-5 min-h-5 px-2 text-[9px] rounded-full! ${
                            channelFilter === ch.id
                              ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                              : ""
                          }`}
                          variant="secondary"
                          onPress={() => setChannelFilter(ch.id)}
                        >
                          {ch.label}
                        </Button>
                      ))}
                    </fieldset>
                    {catalogError && (
                      <Alert status="danger">
                        <Alert.Indicator />
                        <Alert.Content>
                          <Alert.Description className="text-xs">{catalogError}</Alert.Description>
                        </Alert.Content>
                      </Alert>
                    )}
                    {catalogLoading ? (
                      <p className="text-[11px] text-muted py-1 text-center">
                        {locale === "tr"
                          ? "831 EQ ön ayarı yükleniyor..."
                          : "Loading 831 presets..."}
                      </p>
                    ) : (
                      <div className="max-h-[84px] overflow-y-auto space-y-1 pr-1">
                        {visiblePresets.map((preset) => {
                          const active = selectedPreset?.id === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              data-active={active ? "true" : "false"}
                              onClick={() => handleSelectPreset(preset)}
                              className={`w-full text-left px-2 py-0.5 rounded-lg border text-[10px] flex items-center justify-between gap-2 cursor-pointer ${
                                active
                                  ? "border-white/25 bg-white/14 text-foreground"
                                  : "border-white/10 bg-white/[0.02] hover:bg-white/[0.07] text-foreground"
                              }`}
                            >
                              <span className="truncate font-medium">{preset.name}</span>
                              <span className="shrink-0 text-[9px] font-mono text-muted">
                                {preset.channel}
                              </span>
                            </button>
                          );
                        })}
                        {!showAllPresets && filteredPresets.length > visiblePresets.length && (
                          <Button
                            size="sm"
                            variant="tertiary"
                            fullWidth
                            className="h-5 min-h-5 text-[10px]"
                            onPress={() => setShowAllPresets(true)}
                          >
                            {locale === "tr"
                              ? `Tümünü Göster (${filteredPresets.length})`
                              : `Show All (${filteredPresets.length})`}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Push to Hardware DAC Bar */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/[0.08]">
                  <span className="font-mono text-[10px] text-muted truncate">
                    DAC: [{Array.from(dacBytes).slice(0, 5).join(",")}...] ·{" "}
                    {biquadPreviewPeak.toFixed(1)}dB
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 min-h-7 px-2.5 text-[11px]"
                    isDisabled={!targetDevice}
                    onPress={handlePushToDac}
                  >
                    {translate(locale, "sonar.pushToDac")}
                  </Button>
                </div>
                {lastAppliedSummary && (
                  <p role="status" className="text-[10px] text-emerald-300 font-medium">
                    {lastAppliedSummary}
                  </p>
                )}
              </div>
            }
            rightColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "UZAMSAL SES - 3D SPATIAL" : "SPATIAL AUDIO - 3D SPATIAL"}
                    </h3>
                    <HeroSwitch
                      label=""
                      ariaLabel={locale === "tr" ? "3D Uzamsal Ses" : "3D Spatial Audio"}
                      checked={spatialEnabled}
                      onChange={setSpatialEnabled}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border border-white/10 bg-white/[0.03]">
                    <button
                      type="button"
                      onClick={() => setSpatialMode("headset")}
                      className={`h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        spatialMode === "headset"
                          ? "bg-white/[0.12] text-foreground"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? "KULAKLIK MODU" : "HEADSET MODE"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpatialMode("speaker")}
                      className={`h-7 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        spatialMode === "speaker"
                          ? "bg-white/[0.12] text-foreground"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {locale === "tr" ? "HOPARLÖR MODU" : "SPEAKER MODE"}
                    </button>
                  </div>

                  <HeroSlider
                    label={
                      locale === "tr" ? "Performans — Sürükleyicilik" : "Performance — Immersion"
                    }
                    min={-1}
                    max={1}
                    step={0.1}
                    value={spatialPan}
                    neutralValue={0}
                    ticks={9}
                    displayValue={spatialPan.toFixed(1)}
                    isDisabled={!spatialEnabled}
                    onChange={(val) => {
                      setSpatialPan(val);
                      dspEngineRef.current?.applyConfig({ spatialPan: val });
                    }}
                  />

                  <HeroSlider
                    label={locale === "tr" ? "Mesafe" : "Distance"}
                    min={0}
                    max={100}
                    step={2}
                    value={Math.max(0, Math.min(100, Math.round(100 - spatialDelayMs * 2.5)))}
                    ticks={9}
                    displayValue={`${Math.max(0, Math.min(100, Math.round(100 - spatialDelayMs * 2.5)))}`}
                    isDisabled={!spatialEnabled}
                    onChange={(val) => {
                      const nextDelayMs = Math.round(((100 - val) / 100) * 40);
                      setSpatialDelayMs(nextDelayMs);
                      dspEngineRef.current?.applyConfig({ spatialDelayMs: nextDelayMs });
                    }}
                  />

                  <div className="space-y-1 pt-1 border-t border-white/[0.08]">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
                      <Volume2 className="h-3.5 w-3.5 text-[#6C63FF] shrink-0" aria-hidden="true" />
                      <span>
                        {locale === "tr"
                          ? "Ses Çıkış Cihazı (setSinkId)"
                          : "Audio Output Device (setSinkId)"}
                      </span>
                    </div>
                    <Select
                      fullWidth
                      variant="secondary"
                      isDisabled={!sinkIdSupported || outputDevices.length === 0}
                      aria-label={locale === "tr" ? "Ses Çıkış Cihazı" : "Audio Output Device"}
                      value={outputDevices.length > 0 ? selectedSinkId : "default"}
                      onChange={(key) => {
                        if (key) void handleSelectOutputDevice(String(key));
                      }}
                    >
                      <Label className="sr-only">
                        {locale === "tr" ? "Ses Çıkış Cihazı" : "Audio Output Device"}
                      </Label>
                      <Select.Trigger className="h-8 text-xs">
                        <Select.Value />
                        <Select.Indicator />
                      </Select.Trigger>
                      <Select.Popover>
                        <ListBox>
                          {outputDevices.length > 0 ? (
                            outputDevices.map((dev) => (
                              <ListBox.Item
                                key={dev.deviceId}
                                id={dev.deviceId}
                                textValue={dev.label}
                              >
                                {dev.label}
                                <ListBox.ItemIndicator />
                              </ListBox.Item>
                            ))
                          ) : (
                            <ListBox.Item
                              id="default"
                              textValue={
                                locale === "tr"
                                  ? "Sistem Varsayılanı (Kullanılamıyor)"
                                  : "System Default (Unavailable)"
                              }
                            >
                              {locale === "tr"
                                ? "Sistem Varsayılanı (Kullanılamıyor)"
                                : "System Default (Unavailable)"}
                            </ListBox.Item>
                          )}
                        </ListBox>
                      </Select.Popover>
                    </Select>
                    {dspMessage && (
                      <p role="status" className="text-[10px] text-muted">
                        {dspMessage}
                      </p>
                    )}
                  </div>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "SES ARTIRMA & AKILLI SES" : "VOLUME BOOST & SMART VOLUME"}
                    </h3>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "Kazanç" : "Gain"}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={volumeBoostDb}
                    displayValue={`${volumeBoostDb.toFixed(1)} dB`}
                    onChange={setVolumeBoostDb}
                  />

                  <div className="flex items-center justify-between">
                    <HeroSwitch
                      label={locale === "tr" ? "Akıllı Ses" : "Smart Volume"}
                      checked={smartVolumeOn}
                      onChange={setSmartVolumeOn}
                    />
                    <span className="font-mono text-[11px] text-muted tabular-nums">
                      {smartVolumeLevel.toFixed(2)}
                    </span>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "Seviye" : "Level"}
                    min={0}
                    max={1}
                    step={0.05}
                    value={smartVolumeLevel}
                    displayValue={smartVolumeLevel.toFixed(2)}
                    isDisabled={!smartVolumeOn}
                    onChange={setSmartVolumeLevel}
                  />
                </div>
              </>
            }
          />

          <BottomActionCapsule
            leftContent={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onPress={() => setCatalogDrawerOpen((p) => !p)}
              >
                + {locale === "tr" ? "Yeni Oyun Ön Ayarı" : "New Game Preset"}
              </Button>
            }
            livePreviewLabel={
              locale === "tr"
                ? `Canlı Dinleme: ${dspRunning ? "Açık" : "Hazır"}`
                : `Live Monitoring: ${dspRunning ? "On" : "Ready"}`
            }
            livePreviewActive={dspRunning}
            onToggleLivePreview={() => void handleToggleWebAudio()}
            onUndo={handleResetCurrentTab}
            undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
            primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
            onPrimaryAction={handleApplyToVirtualBus}
            primaryDisabled={!targetDevice}
          />
        </div>
      )}

      {/* 2.3 SOHBET */}
      {activeSubTab === "chat" && (
        <div role="tabpanel" aria-labelledby="sonar-tab-chat" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold">
                <MessageSquare className="h-3.5 w-3.5 text-[#22D3EE] shrink-0" aria-hidden="true" />
                <span className="text-cyan-300">{locale === "tr" ? "ÖN AYAR:" : "PRESET:"}</span>
                <span className="text-foreground">{activeChatFav} / Custom</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
                  {locale === "tr" ? "FAVORİLER (3/9)" : "FAVORITES (3/9)"}
                </span>
                {CHAT_FAVORITES.map((fav) => (
                  <button
                    key={fav}
                    type="button"
                    onClick={() => setActiveChatFav(fav)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                      activeChatFav === fav
                        ? "border-[#22D3EE]/70 bg-[#22D3EE]/15 text-foreground"
                        : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                    }`}
                  >
                    {fav}
                  </button>
                ))}
              </div>
            }
            rightAction={
              <Button
                size="sm"
                variant="secondary"
                className={`h-7 px-2.5 text-[11px] ${dspRunning ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                onPress={() => void handleToggleWebAudio()}
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>{locale === "tr" ? "SOHBET TESTİ" : "CHAT TEST"}</span>
              </Button>
            }
          />

          <SpatialHardwareStage
            ambientRgb="148, 163, 184"
            leaders={<SpatialLeaderOverlay variant="headset" />}
            centerStage={virtualAudioBusCenterStage}
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr" ? "SOHBET EKOLAYZIRI - 10 NOKTA" : "CHAT EQUALIZER - 10 POINT"}
                  </h3>
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-6 gap-0.5 text-[9px] font-medium text-muted text-center whitespace-nowrap">
                    {[
                      "Sub Bas",
                      "Bas",
                      locale === "tr" ? "Alçak Mid" : "Low Mid",
                      locale === "tr" ? "Orta Mid" : "Mid",
                      locale === "tr" ? "Yük. Mid" : "High Mid",
                      locale === "tr" ? "Tizler" : "Highs",
                    ].map((hdr) => (
                      <span key={hdr} className="whitespace-nowrap">
                        {hdr}
                      </span>
                    ))}
                  </div>
                  <ParametricEqChart
                    bandsDb={chatBands10Db}
                    nodeColors={EQ_NODE_COLORS}
                    showBandHeaders={false}
                    ariaLabel={
                      locale === "tr" ? "Sohbet 10 Nokta EQ Eğrisi" : "Chat 10-Point EQ Curve"
                    }
                    onChangeBand={(idx, nextDb) => {
                      const copy = [...chatBands10Db];
                      copy[idx] = nextDb;
                      setChatBands10Db(copy);
                    }}
                  />
                </div>

                <Select
                  fullWidth
                  variant="secondary"
                  aria-label={locale === "tr" ? "Sohbet Ön Ayarı" : "Chat Preset"}
                  value={activeChatFav}
                  onChange={(k) => {
                    if (k) setActiveChatFav(String(k));
                  }}
                >
                  <Label className="sr-only">
                    {locale === "tr" ? "Sohbet Ön Ayarı" : "Chat Preset"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      {[...CHAT_FAVORITES, "Özel / Custom"].map((item) => (
                        <ListBox.Item key={item} id={item} textValue={item}>
                          {item}
                          <ListBox.ItemIndicator />
                        </ListBox.Item>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>
            }
            rightColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "CLEARCAST AI GÜRÜLTÜ ENGELLEME"
                        : "CLEARCAST AI NOISE CANCELLATION"}
                    </h3>
                    <HeroSwitch
                      label=""
                      ariaLabel="ClearCast AI"
                      checked={npuProbe.available && clearCastEnabled}
                      isDisabled={!npuProbe.available}
                      onChange={setClearCastEnabled}
                    />
                  </div>
                  <ClearCastWaveformSvg
                    intensityPct={npuProbe.available && clearCastEnabled ? clearCastStrength : 0}
                    dualTone={true}
                  />
                  <HeroSlider
                    label={locale === "tr" ? "Min. ↔ Maks." : "Min. ↔ Max."}
                    min={0}
                    max={100}
                    step={1}
                    value={clearCastStrength}
                    displayValue={`%${clearCastStrength}`}
                    isDisabled={!npuProbe.available || !clearCastEnabled}
                    onChange={setClearCastStrength}
                  />
                  {!npuProbe.available && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[10px] text-[#F59E0B]">
                      <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        {locale === "tr"
                          ? "Yalnızca WebNN Donanım NPU bulunan sistemlerde çalışır (CPU kullanılmaz)."
                          : "Requires WebNN Hardware NPU (CPU fallback disabled)."}
                      </span>
                    </div>
                  )}
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "GÜRÜLTÜ AZALTMA, GEÇİT & KOMPRESÖR"
                        : "NOISE REDUCTION, GATE & COMPRESSOR"}
                    </h3>
                  </div>

                  <HeroSlider
                    label={locale === "tr" ? "Arka Plan" : "Background"}
                    min={0}
                    max={100}
                    step={1}
                    value={chatNrBg}
                    displayValue={`%${chatNrBg}`}
                    onChange={setChatNrBg}
                  />
                  <HeroSlider
                    label={locale === "tr" ? "Darbe" : "Impact"}
                    min={0}
                    max={100}
                    step={1}
                    value={chatNrImpact}
                    displayValue={`%${chatNrImpact}`}
                    onChange={setChatNrImpact}
                  />

                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                    <HeroSwitch
                      label={locale === "tr" ? "GÜRÜLTÜ GEÇİDİ" : "NOISE GATE"}
                      checked={noiseGateOn}
                      onChange={setNoiseGateOn}
                    />
                    <span className="font-mono text-[11px] text-muted">
                      {noiseGateThresholdDb.toFixed(1)} dB
                    </span>
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Eşik" : "Threshold"}
                    min={-80}
                    max={0}
                    step={0.5}
                    value={noiseGateThresholdDb}
                    displayValue={`${noiseGateThresholdDb.toFixed(1)} dB`}
                    isDisabled={!noiseGateOn}
                    onChange={setNoiseGateThresholdDb}
                  />
                  <label className="inline-flex items-center gap-2 text-[11px] text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noiseGateAuto}
                      onChange={(e) => setNoiseGateAuto(e.target.checked)}
                      className="accent-[#6C63FF]"
                    />
                    <span>
                      {locale === "tr" ? "Eşiği Otomatik Hesapla" : "Auto-Calculate Threshold"}
                    </span>
                  </label>

                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                    <HeroSwitch
                      label={locale === "tr" ? "KOMPRESÖR" : "COMPRESSOR"}
                      checked={compressorOn}
                      onChange={setCompressorOn}
                    />
                    <span className="font-mono text-[11px] text-muted">
                      {compressorLevel.toFixed(2)}
                    </span>
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Kompresör Seviye" : "Compressor Level"}
                    min={0}
                    max={1}
                    step={0.05}
                    value={compressorLevel}
                    displayValue={compressorLevel.toFixed(2)}
                    isDisabled={!compressorOn}
                    onChange={setCompressorLevel}
                  />
                </div>
              </>
            }
          />

          <BottomActionCapsule
            leftContent={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onPress={handleResetCurrentTab}
              >
                + {locale === "tr" ? "Yeni Sohbet Ön Ayarı" : "New Chat Preset"}
              </Button>
            }
            livePreviewLabel={locale === "tr" ? "Canlı Dinleme: Açık" : "Live Monitoring: On"}
            livePreviewActive={dspRunning}
            onToggleLivePreview={() => void handleToggleWebAudio()}
            onUndo={handleResetCurrentTab}
            undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
            primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
            onPrimaryAction={handleApplyToVirtualBus}
            primaryDisabled={!targetDevice}
          />
        </div>
      )}

      {/* 2.4 MİKROFON (matches fifueufifueufifu (4).jpeg) */}
      {activeSubTab === "mic" && (
        <div role="tabpanel" aria-labelledby="sonar-tab-mic" className="space-y-3">
          <SecondaryContextCapsule
            leftBadge={
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-2.5 py-1 text-[11px] font-semibold">
                <Mic className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span className="text-[#F59E0B]">{locale === "tr" ? "ÖN AYAR:" : "PRESET:"}</span>
                <span className="text-foreground">{activeMicFav} / Custom</span>
              </span>
            }
            centerPills={
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
                  {locale === "tr" ? "FAVORİLER (3/9)" : "FAVORITES (3/9)"}
                </span>
                {MIC_FAVORITES.map((fav) => {
                  const active = activeMicFav === fav;
                  return (
                    <button
                      key={fav}
                      type="button"
                      onClick={() => setActiveMicFav(fav)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-[#F59E0B]/70 bg-[#F59E0B]/15 text-foreground"
                          : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground"
                      }`}
                    >
                      {fav}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label={locale === "tr" ? "Mikrofon Ön Ayarı Ekle" : "Add Mic Preset"}
                  onClick={() => setActiveMicFav("Broadcast")}
                  className="h-7 w-7 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-muted hover:text-foreground inline-flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            }
            rightAction={
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={abRecording ? "danger" : "secondary"}
                  className="h-7 px-2.5 text-[11px]"
                  isDisabled={abRecording}
                  onPress={() => void handleRecordAbMicClip()}
                >
                  <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                  <span>
                    {abRecording
                      ? locale === "tr"
                        ? "5 sn Kaydediliyor..."
                        : "Recording 5s..."
                      : locale === "tr"
                        ? "5 sn A/B Mikrofon Testi"
                        : "5s A/B Mic Recording"}
                  </span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 px-2 text-[11px]"
                  onPress={() => void handleRunClearCastTest()}
                  isDisabled={!npuProbe.available || clearCastState === "running"}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>
                    {npuProbe.available
                      ? translate(locale, "sonar.clearCastEnable")
                      : locale === "tr"
                        ? "ClearCast AI (NPU Gerekli)"
                        : "ClearCast AI (NPU Required)"}
                  </span>
                </Button>
              </div>
            }
          />

          <SpatialHardwareStage
            ambientRgb="148, 163, 184"
            leaders={<SpatialLeaderOverlay variant="headset" />}
            centerStage={virtualAudioBusCenterStage}
            leftColumn={
              <div className="card p-3.5 space-y-3">
                <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                  <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                    {locale === "tr"
                      ? "MİKROFON EKOLAYZIRI (10 NOKTA)"
                      : "MICROPHONE EQUALIZER (10 POINT)"}
                  </h3>
                </div>

                <div className="space-y-1">
                  <div className="grid grid-cols-6 gap-0.5 text-[9px] font-medium text-muted text-center whitespace-nowrap">
                    {[
                      "Sub Bas",
                      "Bas",
                      locale === "tr" ? "Alçak Mid" : "Low Mid",
                      locale === "tr" ? "Orta Mid" : "Mid",
                      locale === "tr" ? "Yük. Mid" : "High Mid",
                      locale === "tr" ? "Tizler" : "Highs",
                    ].map((hdr) => (
                      <span key={hdr} className="whitespace-nowrap">
                        {hdr}
                      </span>
                    ))}
                  </div>
                  <ParametricEqChart
                    bandsDb={micBands10Db}
                    nodeColors={EQ_NODE_COLORS}
                    showBandHeaders={false}
                    ariaLabel={
                      locale === "tr"
                        ? "Mikrofon 10 Nokta EQ Eğrisi"
                        : "Microphone 10-Point EQ Curve"
                    }
                    onChangeBand={(idx, nextDb) => {
                      const copy = [...micBands10Db];
                      copy[idx] = nextDb;
                      setMicBands10Db(copy);
                    }}
                  />
                </div>

                <Select
                  fullWidth
                  variant="secondary"
                  aria-label={locale === "tr" ? "Mikrofon Ön Ayarı" : "Microphone Preset"}
                  value="custom"
                  onChange={(k) => {
                    if (k === "broadcast") setMicBands10Db([-5, 1, 0, -1, 1, 3, 2, 1, 1, 2]);
                    if (k === "deep") setMicBands10Db([2, 3, 1, -2, -1, 1, 2, 1, 0, 0]);
                    if (k === "balanced") setMicBands10Db([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
                  }}
                >
                  <Label className="sr-only">
                    {locale === "tr" ? "Mikrofon Ön Ayarı" : "Microphone Preset"}
                  </Label>
                  <Select.Trigger className="h-8 text-xs">
                    <Select.Value />
                    <Select.Indicator />
                  </Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBox.Item id="custom" textValue="Özel / Custom">
                        Özel / Custom
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="broadcast" textValue="Broadcast">
                        Broadcast
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="deep" textValue="Deep Voice">
                        Deep Voice
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                      <ListBox.Item id="balanced" textValue="Balanced">
                        Balanced
                        <ListBox.ItemIndicator />
                      </ListBox.Item>
                    </ListBox>
                  </Select.Popover>
                </Select>
              </div>
            }
            rightColumn={
              <>
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr"
                        ? "CLEARCAST AI GÜRÜLTÜ ENGELLEME"
                        : "CLEARCAST AI NOISE CANCELLATION"}
                    </h3>
                    <HeroSwitch
                      label=""
                      ariaLabel="ClearCast AI"
                      checked={npuProbe.available && clearCastEnabled}
                      isDisabled={!npuProbe.available}
                      onChange={setClearCastEnabled}
                    />
                  </div>

                  <ClearCastWaveformSvg
                    intensityPct={npuProbe.available && clearCastEnabled ? clearCastStrength : 0}
                  />

                  <div className="flex items-center justify-between text-[10px] text-muted">
                    <span>Min.</span>
                    <span>Maks.</span>
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "ClearCast AI Gücü" : "ClearCast AI Strength"}
                    min={0}
                    max={100}
                    step={1}
                    value={clearCastStrength}
                    displayValue={`%${clearCastStrength}`}
                    isDisabled={!npuProbe.available || !clearCastEnabled}
                    onChange={setClearCastStrength}
                  />

                  <div className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[10px] text-[#F59E0B]">
                    {npuProbe.available ? (
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {npuProbe.available
                        ? locale === "tr"
                          ? "Manuel Gürültü Azaltma AI etkinken devre dışı"
                          : "Manual Noise Reduction disabled while AI is active"
                        : locale === "tr"
                          ? "NPU çekirdeği bulunamadı — ClearCast AI CPU yükü oluşturmamak için kapalı."
                          : "Hardware NPU not found — ClearCast AI disabled to avoid CPU load."}
                    </span>
                  </div>

                  {/* A/B Mic Recording Mode & Playback */}
                  <fieldset
                    className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0 pt-1"
                    aria-label={locale === "tr" ? "A/B Karşılaştırma Modu" : "A/B Comparison Mode"}
                  >
                    <Button
                      size="sm"
                      variant="secondary"
                      className={`h-6 px-2 text-[10px] ${abMode === "raw" ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                      onPress={() => setAbMode("raw")}
                    >
                      {locale === "tr" ? "A: Ham Mikrofon" : "A: Raw Mic"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      isDisabled={!npuProbe.available}
                      className={`h-6 px-2 text-[10px] ${abMode === "clearcast" && npuProbe.available ? "border-white/25! bg-white/15! text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]" : ""}`}
                      onPress={() => setAbMode("clearcast")}
                    >
                      {locale === "tr" ? "B: AI Gürültü Engelleme (NPU)" : "B: AI Denoised (NPU)"}
                    </Button>
                  </fieldset>

                  {abUrl && (
                    <div className="space-y-1 rounded-xl border border-white/10 bg-white/[0.04] p-2">
                      <p className="text-[10px] font-medium text-foreground">
                        {abRecordedMode === "clearcast"
                          ? locale === "tr"
                            ? "Kayıt Önizlemesi (B: ClearCast AI)"
                            : "Recording Preview (B: ClearCast AI)"
                          : locale === "tr"
                            ? "Kayıt Önizlemesi (A: Ham Mikrofon)"
                            : "Recording Preview (A: Raw Mic)"}
                      </p>
                      {/* biome-ignore lint/a11y/useMediaCaption: Live 5s A/B microphone bench preview has no static caption track */}
                      <audio
                        controls
                        src={abUrl}
                        aria-label={
                          locale === "tr"
                            ? "5 saniyelik A/B mikrofon kayıt önizlemesi"
                            : "5-second A/B microphone recording preview"
                        }
                        className="w-full h-8"
                      />
                    </div>
                  )}

                  {abError && (
                    <p role="status" className="text-[10px] text-danger">
                      {abError}
                    </p>
                  )}

                  <p role="status" className="text-[10px] font-mono text-muted break-all">
                    {clearCastStatusText}
                  </p>
                </div>

                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                    <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                      {locale === "tr" ? "GÜRÜLTÜ GEÇİDİ & KOMPRESÖR" : "NOISE GATE & COMPRESSOR"}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between">
                    <HeroSwitch
                      label={locale === "tr" ? "GÜRÜLTÜ GEÇİDİ" : "NOISE GATE"}
                      checked={noiseGateOn}
                      onChange={setNoiseGateOn}
                    />
                    <span className="font-mono text-[11px] text-muted">
                      {noiseGateThresholdDb.toFixed(1)} dB
                    </span>
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Eşik" : "Threshold"}
                    min={-80}
                    max={0}
                    step={0.5}
                    value={noiseGateThresholdDb}
                    displayValue={`${noiseGateThresholdDb.toFixed(1)} dB`}
                    isDisabled={!noiseGateOn}
                    onChange={setNoiseGateThresholdDb}
                  />
                  <label className="inline-flex items-center gap-2 text-[11px] text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noiseGateAuto}
                      onChange={(e) => setNoiseGateAuto(e.target.checked)}
                      className="accent-[#6C63FF]"
                    />
                    <span>
                      {locale === "tr" ? "Eşiği Otomatik Hesapla" : "Auto-Calculate Threshold"}
                    </span>
                  </label>

                  <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                    <HeroSwitch
                      label={locale === "tr" ? "KOMPRESÖR" : "COMPRESSOR"}
                      checked={compressorOn}
                      onChange={setCompressorOn}
                    />
                    <span className="font-mono text-[11px] text-muted">
                      {compressorLevel.toFixed(2)}
                    </span>
                  </div>
                  <HeroSlider
                    label={locale === "tr" ? "Kompresör Seviye" : "Compressor Level"}
                    min={0}
                    max={1}
                    step={0.05}
                    value={compressorLevel}
                    displayValue={compressorLevel.toFixed(2)}
                    isDisabled={!compressorOn}
                    onChange={setCompressorLevel}
                  />
                </div>
              </>
            }
          />

          <BottomActionCapsule
            leftContent={
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onPress={handleResetCurrentTab}
              >
                + {locale === "tr" ? "Yeni Mikrofon Ön Ayarı" : "New Mic Preset"}
              </Button>
            }
            livePreviewLabel={locale === "tr" ? "Canlı Mikrofon Testi: Açık" : "Live Mic Test: On"}
            livePreviewActive={true}
            onUndo={handleResetCurrentTab}
            undoLabel={locale === "tr" ? "Geri Al" : "Undo"}
            primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
            onPrimaryAction={handleApplyToVirtualBus}
            primaryDisabled={!targetDevice}
          />
        </div>
      )}
    </section>
  );
}
