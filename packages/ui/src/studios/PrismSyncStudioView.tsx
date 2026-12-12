import { type Locale, translate } from "@webgg/core";
import {
  AMBILIGHT_GRID_HEIGHT,
  AMBILIGHT_GRID_WIDTH,
  type DeviceDeskPlacement,
  evaluatePrismDeskPlacements,
  evaluatePrismSpatialPoint,
  PRISM_TEMPLATES,
  type PrismTemplateId,
  type RgbTriplet,
  type StreamingPolicyMode,
  shouldPauseLiveStream,
} from "@webgg/effects";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Grid3x3,
  Hand,
  Headphones,
  Keyboard,
  Lasso,
  Layers,
  Mic,
  Monitor,
  Mouse,
  MousePointer2,
  Plus,
  Send,
  Sparkles,
  Speaker,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BentoDeviceCardItem } from "../chrome/ChromeViews.js";
import {
  BottomActionCapsule,
  HeroSlider,
  HeroSwitch,
  SecondaryContextCapsule,
  SpatialHardwareStage,
  SpatialLeaderOverlay,
  StatusPill,
} from "../primitives/Primitives.js";
import { Button, Label } from "../primitives/ui-kit.js";

export interface PrismSyncStudioViewProps {
  readonly locale: Locale;
  readonly devices: readonly BentoDeviceCardItem[];
  readonly activeTemplateId: PrismTemplateId;
  readonly placements: readonly DeviceDeskPlacement[];
  readonly streamingPolicy: StreamingPolicyMode;
  readonly streamingActive: boolean;
  readonly ambilightRgba32x18?: Uint8ClampedArray | undefined;
  readonly fftBins?: Uint8Array | undefined;
  readonly onCaptureAmbilightFrame?:
    | (() => Uint8ClampedArray | Promise<Uint8ClampedArray>)
    | undefined;
  readonly onSelectTemplate: (templateId: PrismTemplateId) => void;
  readonly onUpdatePlacements: (placements: readonly DeviceDeskPlacement[]) => void;
  readonly onPushSpatialRgbFrame?:
    | ((colorsByLogicalId: ReadonlyMap<string, RgbTriplet>) => void)
    | undefined;
  readonly onChangeStreamingPolicy: (policy: StreamingPolicyMode) => void;
  readonly onToggleStreaming: (active: boolean) => void;
  readonly onBackToDevices?: (() => void) | undefined;
}

const DESK_WIDTH = 1000;
const DESK_HEIGHT = 560;

const QUICK_EFFECT_CHIPS: readonly {
  readonly id: PrismTemplateId;
  readonly labelTr: string;
  readonly labelEn: string;
}[] = [
  { id: "color_shift", labelTr: "ColorShift", labelEn: "ColorShift" },
  { id: "rainbow_wave", labelTr: "Dalga", labelEn: "Wave" },
  { id: "audio_spectrum", labelTr: "Ses Görselleştirici", labelEn: "Audio Visualizer" },
  { id: "breathing", labelTr: "Nefes Alma", labelEn: "Breathing" },
  { id: "reactive", labelTr: "Tek Renk", labelEn: "Solid" },
];

export function buildDefaultDeskPlacements(
  devices: readonly BentoDeviceCardItem[],
): DeviceDeskPlacement[] {
  return devices.map((dev, idx) => {
    const isKeyboard = dev.family?.includes("keyboard");
    const isMousepad = dev.family?.includes("mousemat");
    const isMouse = dev.family?.includes("mouse") && !isMousepad;
    const isSpeaker = dev.family?.includes("audio") || dev.family?.includes("speaker");
    if (isMousepad) {
      return { logicalId: dev.logicalId, x: 140, y: 200, width: 720, height: 290 };
    }
    if (isKeyboard) {
      return { logicalId: dev.logicalId, x: 240, y: 255, width: 340, height: 155 };
    }
    if (isMouse) {
      return { logicalId: dev.logicalId, x: 640, y: 270, width: 135, height: 120 };
    }
    if (isSpeaker) {
      return { logicalId: dev.logicalId, x: 165, y: 45, width: 180, height: 140 };
    }
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      logicalId: dev.logicalId,
      x: 100 + col * 280,
      y: 70 + row * 190,
      width: 170,
      height: 125,
    };
  });
}

function rgbCss(c: RgbTriplet): string {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): RgbTriplet {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function rgbToHex(c: RgbTriplet): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

function buildSyntheticFftBins(elapsedMs: number): Uint8Array {
  const bins = new Uint8Array(64);
  for (let i = 0; i < bins.length; i++) {
    const wave = 0.5 + 0.5 * Math.sin(elapsedMs * 0.008 + i * 0.35);
    const tilt = 1 - i / (bins.length * 1.4);
    bins[i] = Math.max(0, Math.min(255, Math.round(wave * tilt * 240)));
  }
  return bins;
}

function iconForDevice(family: string | null | undefined) {
  if (family?.includes("keyboard")) return <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />;
  if (family?.includes("mousemat")) return <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />;
  if (family?.includes("mouse")) return <Mouse className="h-3.5 w-3.5" aria-hidden="true" />;
  if (family?.includes("audio") || family?.includes("speaker"))
    return <Speaker className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Headphones className="h-3.5 w-3.5" aria-hidden="true" />;
}

export function PrismSyncStudioView({
  locale,
  devices,
  activeTemplateId,
  placements,
  streamingPolicy,
  streamingActive,
  ambilightRgba32x18,
  fftBins,
  onCaptureAmbilightFrame,
  onSelectTemplate,
  onUpdatePlacements,
  onPushSpatialRgbFrame,
  onChangeStreamingPolicy,
  onToggleStreaming,
  onBackToDevices: _onBackToDevices,
}: PrismSyncStudioViewProps) {
  const [hueDeg, setHueDeg] = useState(190);
  const [lightnessPct, setLightnessPct] = useState(55);
  const [brightnessPct, setBrightnessPct] = useState(100);
  const [waveSpeed, setWaveSpeed] = useState(52);
  const [regionGuidesOn, setRegionGuidesOn] = useState(true);
  const [leftModeTab, setLeftModeTab] = useState<"presets" | "effects">("presets");
  const [layerProfile, setLayerProfile] = useState("default");
  const [layerState, setLayerState] = useState("active");
  const [canvasTool, setCanvasTool] = useState<"select" | "lasso" | "pan" | "grid">("select");
  const [zoomPct] = useState(100);
  const [syncedZones, setSyncedZones] = useState<Record<string, boolean>>({});

  const baseColor = useMemo(
    () => hslToRgb(hueDeg, 96, Math.max(15, Math.min(72, lightnessPct))),
    [hueDeg, lightnessPct],
  );

  const [elapsedMs, setElapsedMs] = useState(1200);
  const elapsedMsRef = useRef(1200);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(
    devices[0]?.logicalId ?? null,
  );
  const canvasRef = useRef<HTMLElement | null>(null);

  // Reactive Ambilight screen capture state
  const [capturedAmbilight, setCapturedAmbilight] = useState<Uint8ClampedArray | undefined>(
    undefined,
  );
  const [ambilightActive, setAmbilightActive] = useState(false);
  const [ambilightStatus, setAmbilightStatus] = useState<string | null>(null);
  const ambilightStreamRef = useRef<MediaStream | null>(null);
  const ambilightVideoRef = useRef<HTMLVideoElement | null>(null);
  const ambilightCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reactive Audio FFT capture state
  const [capturedFftBins, setCapturedFftBins] = useState<Uint8Array | undefined>(undefined);
  const [audioFftActive, setAudioFftActive] = useState(false);
  const [syntheticAudioFallback, setSyntheticAudioFallback] = useState(false);
  const [audioFftStatus, setAudioFftStatus] = useState<string | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);

  const stopAmbilightCapture = useCallback(() => {
    if (ambilightStreamRef.current) {
      for (const track of ambilightStreamRef.current.getTracks()) {
        track.stop();
      }
      ambilightStreamRef.current = null;
    }
    if (ambilightVideoRef.current) {
      ambilightVideoRef.current.srcObject = null;
      ambilightVideoRef.current = null;
    }
    ambilightCanvasRef.current = null;
    setCapturedAmbilight(undefined);
    setAmbilightActive(false);
  }, []);

  const stopAudioFftCapture = useCallback(() => {
    if (audioStreamRef.current) {
      for (const track of audioStreamRef.current.getTracks()) {
        track.stop();
      }
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setAudioFftActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAmbilightCapture();
      stopAudioFftCapture();
    };
  }, [stopAmbilightCapture, stopAudioFftCapture]);

  useEffect(() => {
    if (activeTemplateId !== "ambilight" && ambilightActive) {
      stopAmbilightCapture();
    }
    if (activeTemplateId !== "audio_spectrum") {
      if (audioFftActive) stopAudioFftCapture();
      if (syntheticAudioFallback) setSyntheticAudioFallback(false);
    }
  }, [
    activeTemplateId,
    ambilightActive,
    audioFftActive,
    syntheticAudioFallback,
    stopAmbilightCapture,
    stopAudioFftCapture,
  ]);

  useEffect(() => {
    if (activeTemplateId !== "ambilight") return;
    if (!ambilightActive && !onCaptureAmbilightFrame) return;

    const sampleFrame = async () => {
      if (onCaptureAmbilightFrame) {
        try {
          const buf = await onCaptureAmbilightFrame();
          setCapturedAmbilight(buf);
          return;
        } catch {
          // fall through
        }
      }
      const video = ambilightVideoRef.current;
      if (!video || typeof document === "undefined") return;
      let offscreen = ambilightCanvasRef.current;
      if (!offscreen) {
        offscreen = document.createElement("canvas");
        offscreen.width = AMBILIGHT_GRID_WIDTH;
        offscreen.height = AMBILIGHT_GRID_HEIGHT;
        ambilightCanvasRef.current = offscreen;
      }
      const ctx = offscreen.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, AMBILIGHT_GRID_WIDTH, AMBILIGHT_GRID_HEIGHT);
      const imageData = ctx.getImageData(0, 0, AMBILIGHT_GRID_WIDTH, AMBILIGHT_GRID_HEIGHT);
      setCapturedAmbilight(imageData.data);
    };

    void sampleFrame();
    const timer = window.setInterval(() => {
      void sampleFrame();
    }, 120);
    return () => window.clearInterval(timer);
  }, [activeTemplateId, ambilightActive, onCaptureAmbilightFrame]);

  useEffect(() => {
    if (activeTemplateId !== "audio_spectrum") return;
    if (!audioFftActive && !syntheticAudioFallback) return;

    const sampleAudio = () => {
      if (analyserRef.current) {
        const buf = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(buf);
        setCapturedFftBins(buf);
      } else if (syntheticAudioFallback) {
        setCapturedFftBins(buildSyntheticFftBins(Date.now()));
      }
    };

    sampleAudio();
    const timer = window.setInterval(sampleAudio, 80);
    return () => window.clearInterval(timer);
  }, [activeTemplateId, audioFftActive, syntheticAudioFallback]);

  const handleToggleAmbilightCapture = async () => {
    if (ambilightActive) {
      stopAmbilightCapture();
      setAmbilightStatus(
        locale === "tr" ? "Ekran Ambilight yakalaması durduruldu." : "Screen Ambilight stopped.",
      );
      return;
    }

    if (onCaptureAmbilightFrame) {
      try {
        const frame = await onCaptureAmbilightFrame();
        setCapturedAmbilight(frame);
        setAmbilightActive(true);
        setAmbilightStatus(
          locale === "tr"
            ? "Ekran Ambilight 32×18 yakalaması aktif."
            : "Screen Ambilight 32×18 capture active.",
        );
        return;
      } catch (err: unknown) {
        setAmbilightStatus(err instanceof Error ? err.message : String(err));
        return;
      }
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== "function"
    ) {
      setAmbilightStatus(
        locale === "tr"
          ? "Bu ortamda getDisplayMedia desteklenmiyor."
          : "getDisplayMedia is not available in this environment.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 320, height: 180 },
        audio: false,
      });
      ambilightStreamRef.current = stream;
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      void video.play().catch(() => undefined);
      ambilightVideoRef.current = video;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener("ended", () => stopAmbilightCapture(), { once: true });
      }
      setAmbilightActive(true);
      setAmbilightStatus(
        locale === "tr"
          ? "Ekran Ambilight 32×18 yakalaması aktif."
          : "Screen Ambilight 32×18 capture active.",
      );
    } catch (err: unknown) {
      setAmbilightStatus(
        locale === "tr"
          ? `Ekran yakalama başlatılamadı: ${err instanceof Error ? err.message : String(err)}`
          : `Screen capture unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const handleToggleAudioFft = async () => {
    if (audioFftActive) {
      stopAudioFftCapture();
      setAudioFftStatus(
        locale === "tr" ? "Ses FFT yakalaması durduruldu." : "Audio FFT capture stopped.",
      );
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof AudioContext === "undefined"
    ) {
      setSyntheticAudioFallback(true);
      setAudioFftStatus(
        locale === "tr"
          ? "Mikrofon API yok; sentetik FFT test sinyali etkin."
          : "Microphone API unavailable; synthetic FFT test signal enabled.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      audioStreamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      setSyntheticAudioFallback(false);
      setAudioFftActive(true);
      setAudioFftStatus(
        locale === "tr"
          ? "Canlı WebAudio FFT analizörü aktif."
          : "Live WebAudio FFT analyser active.",
      );
    } catch (err: unknown) {
      setAudioFftStatus(
        locale === "tr"
          ? `Ses yakalama başlatılamadı: ${err instanceof Error ? err.message : String(err)}`
          : `Audio capture unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const effectivePlacements = useMemo(() => {
    if (placements.length > 0) return placements;
    return buildDefaultDeskPlacements(devices);
  }, [placements, devices]);

  const effectiveAmbilightRgba = ambilightRgba32x18 ?? capturedAmbilight;
  const effectiveFftBins = fftBins ?? capturedFftBins;

  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== "undefined" ? document.hidden : false,
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const isBatteryPaused = useMemo(() => {
    if (streamingPolicy === "singleFrame") return false;
    return devices.some((d) =>
      shouldPauseLiveStream({
        policy: streamingPolicy,
        documentHidden: isTabHidden,
        batteryPercent: d.batteryPercent,
        isCharging: d.isCharging,
      }),
    );
  }, [devices, streamingPolicy, isTabHidden]);

  const evaluatedColors = useMemo(
    () =>
      evaluatePrismDeskPlacements(
        activeTemplateId,
        effectivePlacements,
        elapsedMs,
        baseColor,
        effectiveAmbilightRgba,
        effectiveFftBins,
      ),
    [
      activeTemplateId,
      effectivePlacements,
      elapsedMs,
      baseColor,
      effectiveAmbilightRgba,
      effectiveFftBins,
    ],
  );

  useEffect(() => {
    if (!streamingActive) return;

    if (streamingPolicy === "singleFrame") {
      onPushSpatialRgbFrame?.(
        evaluatePrismDeskPlacements(
          activeTemplateId,
          effectivePlacements,
          elapsedMsRef.current,
          baseColor,
          effectiveAmbilightRgba,
          effectiveFftBins,
        ),
      );
      onToggleStreaming(false);
      return;
    }

    if (isBatteryPaused) return;

    onPushSpatialRgbFrame?.(
      evaluatePrismDeskPlacements(
        activeTemplateId,
        effectivePlacements,
        elapsedMsRef.current,
        baseColor,
        effectiveAmbilightRgba,
        effectiveFftBins,
      ),
    );

    if (typeof window === "undefined") return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      const nextMs = (elapsedMsRef.current + 120) % 12000;
      elapsedMsRef.current = nextMs;
      const nextColors = evaluatePrismDeskPlacements(
        activeTemplateId,
        effectivePlacements,
        nextMs,
        baseColor,
        effectiveAmbilightRgba,
        effectiveFftBins,
      );
      setElapsedMs(nextMs);
      onPushSpatialRgbFrame?.(nextColors);
    }, 120);
    return () => window.clearInterval(timer);
  }, [
    streamingActive,
    streamingPolicy,
    isBatteryPaused,
    activeTemplateId,
    effectivePlacements,
    baseColor,
    effectiveAmbilightRgba,
    effectiveFftBins,
    onPushSpatialRgbFrame,
    onToggleStreaming,
  ]);

  const deviceById = useMemo(() => {
    const map = new Map<string, BentoDeviceCardItem>();
    for (const d of devices) {
      map.set(d.logicalId, d);
    }
    return map;
  }, [devices]);

  const nudgePlacement = (logicalId: string, dx: number, dy: number) => {
    const next = effectivePlacements.map((p) => {
      if (p.logicalId !== logicalId) return p;
      const clampedX = Math.max(0, Math.min(DESK_WIDTH - p.width, p.x + dx));
      const clampedY = Math.max(0, Math.min(DESK_HEIGHT - p.height, p.y + dy));
      return { ...p, x: clampedX, y: clampedY };
    });
    onUpdatePlacements(next);
  };

  const handleDragOnCanvas = (logicalId: string, clientX: number, clientY: number) => {
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    const normX = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
    const normY = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
    const next = effectivePlacements.map((p) => {
      if (p.logicalId !== logicalId) return p;
      const targetX = Math.max(
        0,
        Math.min(DESK_WIDTH - p.width, Math.round(normX * DESK_WIDTH - p.width / 2)),
      );
      const targetY = Math.max(
        0,
        Math.min(DESK_HEIGHT - p.height, Math.round(normY * DESK_HEIGHT - p.height / 2)),
      );
      return { ...p, x: targetX, y: targetY };
    });
    onUpdatePlacements(next);
  };

  const deskColor = rgbCss(baseColor);

  return (
    <section aria-label={translate(locale, "prism.title")} className="space-y-3 pb-2">
      <SecondaryContextCapsule
        leftBadge={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <Layers className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="text-muted">{locale === "tr" ? "KATMAN:" : "LAYER:"}</span>
            <span>
              {layerProfile === "default" ? "Default" : "Custom"} •{" "}
              {layerState === "active"
                ? locale === "tr"
                  ? "Etkin"
                  : "Active"
                : locale === "tr"
                  ? "Duraklatıldı"
                  : "Paused"}
            </span>
          </span>
        }
        centerPills={
          <fieldset
            aria-label={locale === "tr" ? "Hızlı Efektler" : "Quick Effects"}
            className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
          >
            <span className="text-[10px] font-bold tracking-wider text-muted mr-1">
              {locale === "tr" ? "HIZLI EFEKTLER" : "QUICK EFFECTS"}
            </span>
            {QUICK_EFFECT_CHIPS.map((eff) => {
              const isSelected = activeTemplateId === eff.id;
              return (
                <label
                  key={eff.id}
                  className={`h-7 px-3 rounded-full border text-[11px] font-medium transition-colors inline-flex items-center cursor-pointer ${
                    isSelected
                      ? "border-white/25 bg-white/14 text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                      : "border-white/12 bg-white/[0.04] text-muted hover:text-foreground hover:bg-white/[0.08]"
                  }`}
                >
                  <input
                    type="radio"
                    name="prism-quick-effect"
                    checked={isSelected}
                    onChange={() => onSelectTemplate(eff.id)}
                    className="sr-only"
                  />
                  <span>{locale === "tr" ? eff.labelTr : eff.labelEn}</span>
                </label>
              );
            })}
            <button
              type="button"
              aria-label={locale === "tr" ? "Özel Efekt Ekle" : "Add Custom Effect"}
              onClick={() => onSelectTemplate("rainbow_wave")}
              className="h-7 w-7 rounded-lg border border-white/12 bg-white/[0.04] text-muted hover:text-foreground hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </fieldset>
        }
        rightAction={
          <div className="flex items-center gap-2">
            {isBatteryPaused && (
              <StatusPill tone="warn">{translate(locale, "web.streamPolicyPausedHint")}</StatusPill>
            )}
            <HeroSwitch
              label={
                locale === "tr"
                  ? `BÖLGE KILAVUZLARI: ${regionGuidesOn ? "AÇIK" : "KAPALI"}`
                  : `REGION GUIDES: ${regionGuidesOn ? "ON" : "OFF"}`
              }
              checked={regionGuidesOn}
              onChange={setRegionGuidesOn}
            />
          </div>
        }
      />

      {(ambilightStatus || audioFftStatus) && (
        <p role="status" className="text-xs text-muted px-1">
          {activeTemplateId === "ambilight" ? ambilightStatus : audioFftStatus}
        </p>
      )}

      <SpatialHardwareStage
        leaders={<SpatialLeaderOverlay variant="prismDesk" />}
        leftColumn={
          <div className="card p-3.5 space-y-3">
            <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
              <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                {locale === "tr" ? "PRISM KATMANLAR & EFEKTLER" : "PRISM LAYERS & EFFECTS"}
              </h3>
              <StatusPill tone="ok">RAM</StatusPill>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted text-[11px]">
                  {locale === "tr" ? "Yapılandırma:" : "Config:"}
                </span>
                <select
                  aria-label={locale === "tr" ? "Prism Yapılandırması" : "Prism Configuration"}
                  value={layerProfile}
                  onChange={(e) => setLayerProfile(e.target.value)}
                  className="h-7 flex-1 max-w-[175px] px-2 rounded-md border border-white/15 bg-white/[0.05] text-[11px] text-foreground focus:outline-none focus:border-[#6C63FF]"
                >
                  <option value="default" className="bg-[#0e121a] text-white">
                    Default
                  </option>
                  <option value="fps" className="bg-[#0e121a] text-white">
                    FPS Arena
                  </option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted text-[11px]">
                  {locale === "tr" ? "Katman:" : "Layer:"}
                </span>
                <select
                  aria-label={locale === "tr" ? "Prism Katman Durumu" : "Prism Layer Status"}
                  value={layerState}
                  onChange={(e) => setLayerState(e.target.value)}
                  className="h-7 flex-1 max-w-[175px] px-2 rounded-md border border-white/15 bg-white/[0.05] text-[11px] text-foreground focus:outline-none focus:border-[#6C63FF]"
                >
                  <option value="active" className="bg-[#0e121a] text-white">
                    {locale === "tr" ? "Etkin" : "Active"}
                  </option>
                  <option value="paused" className="bg-[#0e121a] text-white">
                    {locale === "tr" ? "Duraklatıldı" : "Paused"}
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 p-0.5 rounded-lg bg-white/[0.04] border border-white/10 text-[11px]">
              <button
                type="button"
                onClick={() => setLeftModeTab("presets")}
                className={`h-7 rounded-md font-medium transition-colors cursor-pointer ${
                  leftModeTab === "presets"
                    ? "bg-white/[0.1] text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {locale === "tr" ? "Ön Ayarlar" : "Presets"}
              </button>
              <button
                type="button"
                onClick={() => setLeftModeTab("effects")}
                className={`h-7 rounded-md font-medium transition-colors cursor-pointer ${
                  leftModeTab === "effects"
                    ? "bg-white/[0.1] text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {locale === "tr" ? "Efektler" : "Effects"}
              </button>
            </div>

            {/* All 12 PRISM_TEMPLATES mounted immediately in scrollable radio-style list */}
            <div className="max-h-[210px] overflow-y-auto space-y-1.5 pr-1">
              {PRISM_TEMPLATES.map((tpl) => {
                const active = activeTemplateId === tpl.id;
                const label = locale === "tr" ? tpl.nameTr : tpl.nameEn;
                const c0 = evaluatePrismSpatialPoint(
                  tpl.id,
                  0.15,
                  0.5,
                  elapsedMs,
                  baseColor,
                  effectiveAmbilightRgba,
                  effectiveFftBins,
                );
                const c2 = evaluatePrismSpatialPoint(
                  tpl.id,
                  0.85,
                  0.5,
                  elapsedMs,
                  baseColor,
                  effectiveAmbilightRgba,
                  effectiveFftBins,
                );
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => onSelectTemplate(tpl.id)}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? "border-white/30 bg-white/[0.09] text-foreground"
                        : "border-white/10 bg-white/[0.025] text-muted hover:text-foreground hover:bg-white/[0.05]"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          active ? "border-white bg-white/15" : "border-white/30"
                        }`}
                        aria-hidden="true"
                      >
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </span>
                      <span className="text-xs font-medium truncate text-foreground">{label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span
                        className="h-2 w-8 rounded-full"
                        aria-hidden="true"
                        style={{
                          background: `linear-gradient(90deg, ${rgbCss(c0)}, ${rgbCss(c2)})`,
                        }}
                      />
                      <span className="text-[10px] font-mono text-muted">{tpl.source}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {activeTemplateId === "ambilight" && (
              <Button
                size="sm"
                variant={ambilightActive ? "danger" : "secondary"}
                fullWidth
                onPress={() => void handleToggleAmbilightCapture()}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                {ambilightActive
                  ? locale === "tr"
                    ? "Ambilight Yakalamayı Durdur"
                    : "Stop Screen Ambilight"
                  : locale === "tr"
                    ? "Ekran Ambilight Başlat (32×18)"
                    : "Start Screen Ambilight (32×18)"}
              </Button>
            )}

            {activeTemplateId === "audio_spectrum" && (
              <div className="space-y-1.5">
                <Button
                  size="sm"
                  variant={audioFftActive ? "danger" : "secondary"}
                  fullWidth
                  onPress={() => void handleToggleAudioFft()}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  {audioFftActive
                    ? locale === "tr"
                      ? "Ses FFT Durdur"
                      : "Stop Audio FFT"
                    : locale === "tr"
                      ? "Ses FFT Başlat"
                      : "Start Audio FFT"}
                </Button>
                <Button
                  size="sm"
                  variant={syntheticAudioFallback ? "primary" : "outline"}
                  fullWidth
                  onPress={() => setSyntheticAudioFallback((prev) => !prev)}
                >
                  {locale === "tr" ? "Sentetik FFT Test Sinyali" : "Synthetic FFT Test Signal"}
                </Button>
              </div>
            )}
          </div>
        }
        centerStage={
          <div className="relative w-full h-[460px] flex items-center justify-center">
            {/* Isometric 3D Desk Setup Canvas bleeding under left & right frosted glass cards */}
            <section
              ref={canvasRef}
              aria-label={
                locale === "tr" ? "2B Masa RGB Yerleşim Tuvali" : "2D Desk RGB Placement Canvas"
              }
              className="relative w-full max-w-[780px] h-[430px] rounded-2xl overflow-visible flex items-center justify-center"
            >
              {/* Isometric desk mat base with QcK Prism Cloth XL texture & live RGB perimeter */}
              <div
                aria-hidden="true"
                className="relative w-[700px] h-[340px] rounded-[22px] bg-gradient-to-br from-[#121621] via-[#0c1018] to-[#080b11] border-2 transition-colors overflow-hidden"
                style={{
                  borderColor: deskColor,
                  boxShadow: `0 0 34px ${deskColor}55, inset 0 0 28px ${deskColor}28`,
                  transform: "perspective(950px) rotateX(24deg) rotateZ(-4deg)",
                }}
              >
                <img
                  src="/assets/devices/qck-prism-cloth-xl.webp"
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-35 mix-blend-lighten pointer-events-none"
                />
                {/* Desk mat USB controller pod */}
                <div className="absolute left-3 bottom-6 h-5 w-7 rounded bg-[#1d2230] border border-white/25" />
              </div>

              {/* Real 3D Hardware Desk Cluster wrapped in 1px #22D3EE cyan wireframe bounding boxes */}
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none select-none">
                {/* Left Arena 9 Speaker (aligned with buildDefaultDeskPlacements x:165, y:45) */}
                <div
                  className={`absolute left-[16.5%] top-[8%] w-[18%] h-[25%] rounded-lg flex items-center justify-center transition-all ${
                    regionGuidesOn ? "border border-[#22D3EE]/80 bg-[#22D3EE]/[0.03]" : ""
                  }`}
                  style={{
                    boxShadow: `0 0 26px ${deskColor}44`,
                  }}
                >
                  <img
                    src="/assets/devices/arena-9.webp"
                    alt=""
                    className="h-28 w-28 object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.7)]"
                  />
                </div>

                {/* Right Arena 9 Speaker */}
                <div
                  className={`absolute right-[16.5%] top-[8%] w-[18%] h-[25%] rounded-lg flex items-center justify-center transition-all ${
                    regionGuidesOn ? "border border-[#22D3EE]/80 bg-[#22D3EE]/[0.03]" : ""
                  }`}
                  style={{
                    boxShadow: `0 0 26px ${deskColor}44`,
                  }}
                >
                  <img
                    src="/assets/devices/arena-9.webp"
                    alt=""
                    className="h-28 w-28 object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.7)] -scale-x-100"
                  />
                </div>

                {/* Center Apex Pro TKL Keyboard (aligned with buildDefaultDeskPlacements x:240, y:255) */}
                <div
                  className={`absolute left-[24%] top-[45.5%] w-[34%] h-[27.7%] rounded-lg flex items-center justify-center transition-all ${
                    regionGuidesOn ? "border border-[#22D3EE]/85 bg-[#22D3EE]/[0.03]" : ""
                  }`}
                  style={{
                    boxShadow: `0 0 28px ${deskColor}55`,
                  }}
                >
                  <img
                    src="/assets/devices/apex-pro-tkl-wl-gen3.webp"
                    alt=""
                    className="h-28 w-full object-contain -rotate-6 drop-shadow-[0_16px_26px_rgba(0,0,0,0.75)]"
                  />
                </div>

                {/* Right Aerox 3 Honeycomb Mouse (aligned with buildDefaultDeskPlacements x:640, y:270) */}
                <div
                  className={`absolute left-[64%] top-[48.2%] w-[13.5%] h-[21.4%] rounded-lg flex items-center justify-center transition-all ${
                    regionGuidesOn ? "border border-[#22D3EE]/85 bg-[#22D3EE]/[0.03]" : ""
                  }`}
                  style={{
                    boxShadow: `0 0 24px ${deskColor}66`,
                  }}
                >
                  <img
                    src="/assets/devices/aerox-3-wireless-gen2.webp"
                    alt=""
                    className="h-20 w-20 object-contain rotate-12 drop-shadow-[0_14px_22px_rgba(0,0,0,0.75)]"
                  />
                </div>
              </div>

              {/* Interactive Spatial Placements with 1px #22D3EE cyan wireframe bounding boxes */}
              {effectivePlacements.map((p) => {
                const dev = deviceById.get(p.logicalId);
                const name = dev?.displayName ?? p.logicalId;
                const color = evaluatedColors.get(p.logicalId) ?? baseColor;
                const isSelected = selectedDeviceId === p.logicalId;
                const leftPct = `${((p.x / DESK_WIDTH) * 100).toFixed(1)}%`;
                const topPct = `${((p.y / DESK_HEIGHT) * 100).toFixed(1)}%`;
                const widthPct = `${((p.width / DESK_WIDTH) * 100).toFixed(1)}%`;
                const heightPct = `${((p.height / DESK_HEIGHT) * 100).toFixed(1)}%`;
                return (
                  <button
                    key={p.logicalId}
                    type="button"
                    aria-label={`${name} (${p.x}, ${p.y})`}
                    onClick={() => setSelectedDeviceId(p.logicalId)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        nudgePlacement(p.logicalId, -25, 0);
                      } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        nudgePlacement(p.logicalId, 25, 0);
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        nudgePlacement(p.logicalId, 0, -25);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        nudgePlacement(p.logicalId, 0, 25);
                      }
                    }}
                    onPointerDown={(e) => {
                      setSelectedDeviceId(p.logicalId);
                      if (e.buttons === 1) {
                        handleDragOnCanvas(p.logicalId, e.clientX, e.clientY);
                      }
                    }}
                    className={`absolute rounded-lg p-1.5 flex flex-col justify-between text-left text-[10px] cursor-move select-none transition-all bg-[#0e121a]/25 text-foreground ${
                      isSelected ? "ring-1 ring-[#FF5200]" : ""
                    }`}
                    style={{
                      left: leftPct,
                      top: topPct,
                      width: widthPct,
                      height: heightPct,
                      border: regionGuidesOn
                        ? "1px solid rgba(34, 211, 238, 0.72)"
                        : `1px solid ${rgbCss(color)}`,
                      boxShadow: `0 0 14px ${rgbCss(color)}44`,
                    }}
                  >
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#080B11]/75 border border-white/10 max-w-full">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        aria-hidden="true"
                        style={{ backgroundColor: rgbCss(color) }}
                      />
                      <span className="font-semibold text-[9px] text-foreground truncate">
                        {name}
                      </span>
                    </span>
                    <span className="font-mono text-[9px] px-1 rounded bg-[#080B11]/70 text-muted w-fit">
                      {rgbToHex(color).toUpperCase()}
                    </span>
                  </button>
                );
              })}
            </section>
          </div>
        }
        rightColumn={
          <>
            <div className="card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr" ? "RENK & BÖLGE SEÇİCİ" : "COLOR & ZONE PICKER"}
                </h3>
                {onPushSpatialRgbFrame && (
                  <button
                    type="button"
                    aria-label={locale === "tr" ? "Tek Kare Gönder (RAM)" : "Push Single Frame Now"}
                    onClick={() => onPushSpatialRgbFrame(evaluatedColors)}
                    className="inline-flex items-center gap-1 text-[10px] text-muted hover:text-foreground bg-transparent border-0 cursor-pointer"
                  >
                    <Send className="h-3 w-3" aria-hidden="true" />
                    <span>RAM</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex-1 space-y-2">
                  {/* Rainbow hue bar */}
                  <div className="space-y-1">
                    <Label htmlFor="prism-hue-range" className="sr-only">
                      {locale === "tr" ? "Renk Spektrumu" : "Color Spectrum"}
                    </Label>
                    <input
                      id="prism-hue-range"
                      type="range"
                      min={0}
                      max={360}
                      value={hueDeg}
                      onChange={(e) => setHueDeg(Number(e.target.value))}
                      className="w-full h-3 rounded-full appearance-none cursor-pointer"
                      style={{
                        background:
                          "linear-gradient(90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
                      }}
                    />
                  </div>
                  {/* Saturation / lightness bar */}
                  <div className="space-y-1">
                    <Label htmlFor="prism-light-range" className="sr-only">
                      {locale === "tr" ? "Ton ve Açıklık" : "Tone and Lightness"}
                    </Label>
                    <input
                      id="prism-light-range"
                      type="range"
                      min={15}
                      max={75}
                      value={lightnessPct}
                      onChange={(e) => setLightnessPct(Number(e.target.value))}
                      className="w-full h-3 rounded-full appearance-none cursor-pointer"
                      style={{
                        background: `linear-gradient(90deg, #0b0e14, ${rgbCss(hslToRgb(hueDeg, 96, 52))}, #ffffff)`,
                      }}
                    />
                  </div>
                </div>

                <div
                  role="img"
                  className="h-11 w-11 rounded-xl border border-white/20 shrink-0 shadow-inner"
                  style={{ backgroundColor: deskColor }}
                  aria-label={rgbToHex(baseColor).toUpperCase()}
                />
              </div>

              <HeroSlider
                label={locale === "tr" ? "Parlaklık" : "Brightness"}
                min={0}
                max={100}
                step={5}
                value={brightnessPct}
                displayValue={`%${brightnessPct}`}
                onChange={setBrightnessPct}
              />

              <HeroSlider
                label={locale === "tr" ? "Dalga Hızı" : "Wave Speed"}
                min={10}
                max={100}
                step={2}
                value={waveSpeed}
                displayValue={`${waveSpeed}%`}
                onChange={setWaveSpeed}
              />

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06] text-[11px]">
                <span className="text-muted">{translate(locale, "web.streamPolicyLabel")}</span>
                <select
                  aria-label={translate(locale, "web.streamPolicyLabel")}
                  value={streamingPolicy}
                  onChange={(e) => onChangeStreamingPolicy(e.target.value as StreamingPolicyMode)}
                  className="h-7 px-2 rounded-md border border-white/15 bg-white/[0.05] text-[11px] text-foreground focus:outline-none"
                >
                  <option value="smartBattery" className="bg-[#0e121a] text-white">
                    {translate(locale, "web.streamPolicySmartBattery")}
                  </option>
                  <option value="continuous" className="bg-[#0e121a] text-white">
                    {translate(locale, "web.streamPolicyContinuous")}
                  </option>
                  <option value="singleFrame" className="bg-[#0e121a] text-white">
                    {translate(locale, "web.streamPolicySingleFrame")}
                  </option>
                </select>
              </div>
            </div>

            <div className="card p-3.5 space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-white/[0.08]">
                <h3 className="text-[11px] font-bold tracking-[0.06em] text-foreground">
                  {locale === "tr" ? "SENKRONİZE CİHAZ BÖLGELERİ" : "SYNCED DEVICE ZONES"}
                </h3>
              </div>

              <div className="space-y-1.5 max-h-[175px] overflow-y-auto pr-0.5">
                {effectivePlacements.map((p) => {
                  const dev = deviceById.get(p.logicalId);
                  const name = dev?.displayName ?? p.logicalId;
                  const isSynced = syncedZones[p.logicalId] ?? true;
                  return (
                    <div
                      key={`sync-${p.logicalId}`}
                      className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.06] last:border-b-0 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-muted shrink-0">{iconForDevice(dev?.family)}</span>
                        <span className="truncate font-medium text-foreground">{name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`-X ${name}`}
                          onClick={() => nudgePlacement(p.logicalId, -30, 0)}
                          className="h-5 w-5 rounded border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                        >
                          <ArrowLeft className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`+X ${name}`}
                          onClick={() => nudgePlacement(p.logicalId, 30, 0)}
                          className="h-5 w-5 rounded border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                        >
                          <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`-Y ${name}`}
                          onClick={() => nudgePlacement(p.logicalId, 0, -30)}
                          className="h-5 w-5 rounded border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                        >
                          <ArrowUp className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`+Y ${name}`}
                          onClick={() => nudgePlacement(p.logicalId, 0, 30)}
                          className="h-5 w-5 rounded border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] inline-flex items-center justify-center text-muted hover:text-foreground cursor-pointer"
                        >
                          <ArrowDown className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                        <HeroSwitch
                          label=""
                          ariaLabel={locale === "tr" ? `${name} senkronizasyonu` : `Sync ${name}`}
                          checked={isSynced}
                          onChange={(next) =>
                            setSyncedZones((prev) => ({ ...prev, [p.logicalId]: next }))
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        }
      />

      <BottomActionCapsule
        leftContent={
          <div className="flex items-center gap-1.5">
            {(
              [
                {
                  id: "select",
                  label: "Seçim",
                  icon: <MousePointer2 className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: "lasso",
                  label: "Serbest Seçim",
                  icon: <Lasso className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: "pan",
                  label: "Kaydırma",
                  icon: <Hand className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  id: "grid",
                  label: "Izgara",
                  icon: <Grid3x3 className="h-3.5 w-3.5" aria-hidden="true" />,
                },
              ] as const
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                aria-label={tool.label}
                aria-pressed={canvasTool === tool.id}
                onClick={() => {
                  setCanvasTool(tool.id);
                  if (tool.id === "grid") setRegionGuidesOn((prev) => !prev);
                }}
                className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                  canvasTool === tool.id
                    ? "border-white/30 bg-white/[0.12] text-foreground"
                    : "border-white/10 bg-white/[0.03] text-muted hover:text-foreground"
                }`}
              >
                {tool.icon}
              </button>
            ))}
            <span className="px-2 text-[11px] font-mono tabular-nums text-foreground">
              {zoomPct}%
            </span>
          </div>
        }
        extraActions={
          <Button
            size="sm"
            variant={streamingActive ? "secondary" : "outline"}
            className="h-7 text-[11px] border-white/15"
            onPress={() => onToggleStreaming(!streamingActive)}
          >
            <span
              className={`h-2 w-2 rounded-full ${streamingActive ? "bg-[#10B981]" : "bg-white/40"}`}
              aria-hidden="true"
            />
            <span>
              {streamingActive
                ? locale === "tr"
                  ? "Canlı Akışı Durdur"
                  : "Stop Live Stream"
                : locale === "tr"
                  ? "Canlı Akışı Başlat"
                  : "Start Live Stream"}
            </span>
          </Button>
        }
        primaryLabel={locale === "tr" ? "Kaydet" : "Save"}
        onPrimaryAction={() => onPushSpatialRgbFrame?.(evaluatedColors)}
      />
    </section>
  );
}
