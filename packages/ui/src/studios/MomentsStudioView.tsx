import { type Locale, translate } from "@webgg/core";
import {
  DEFAULT_MOMENTS_MODEL_URL,
  DEFAULT_ONNX_WASM_PATH,
  detectGameFromWindowTitle,
  detectHybridFrameHighlight,
  type MomentsHighlightClass,
  probeWebNnNpu,
  RollingReplayBuffer,
  runMomentsHighlightCrnn,
  type WebNnNpuProbeResult,
} from "@webgg/media-ai";
import {
  ArrowLeft,
  CloudUpload,
  Cpu,
  Download,
  Film,
  Mic,
  Monitor,
  Scissors,
  Sparkles,
  Square,
  Trash2,
  Video,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { GlassBandHeader, StatusPill } from "../primitives/Primitives.js";
import { Alert, Button, Card, Chip, Input, Label, Surface } from "../primitives/ui-kit.js";

export interface MomentsHighlightMarker {
  readonly id: string;
  readonly timeSec: number;
  readonly category: MomentsHighlightClass | "hud_flash" | "audio_peak";
  readonly confidence: number;
  readonly source: "onnx_crnn" | "hybrid";
}

export interface MomentsSavedClip {
  readonly id: string;
  readonly createdAtLabel: string;
  readonly durationSec: number;
  readonly blob: Blob;
  readonly previewUrl: string;
  readonly markers: readonly MomentsHighlightMarker[];
}

export interface MomentsStudioViewProps {
  readonly locale: Locale;
  readonly onBackToDevices?: (() => void) | undefined;
  readonly googleDriveConnected?: boolean | undefined;
  readonly onUploadClipToGoogleDrive?:
    | ((blob: Blob, fileName: string) => Promise<void> | void)
    | undefined;
}

const REPLAY_WINDOW_OPTIONS = [15, 30, 60] as const;

const MARKER_CATEGORY_LABELS: Readonly<
  Record<MomentsHighlightMarker["category"], { readonly tr: string; readonly en: string }>
> = {
  ambient: { tr: "Ortam", en: "Ambient" },
  voice_callout: { tr: "Ses Çağrısı", en: "Voice Callout" },
  combat_burst: { tr: "Çatışma Patlaması", en: "Combat Burst" },
  victory_flash: { tr: "Zafer Flaşı", en: "Victory Flash" },
  hud_flash: { tr: "HUD Parlaması", en: "HUD Flash" },
  audio_peak: { tr: "Ses Zirvesi", en: "Audio Peak" },
};

function formatMarkerCategory(
  locale: Locale,
  category: MomentsHighlightMarker["category"],
): string {
  return MARKER_CATEGORY_LABELS[category][locale];
}

function hasEbmlMagic(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  );
}

function findWebmClusterOffsets(bytes: Uint8Array): number[] {
  const offsets: number[] = [];
  for (let i = 0; i <= bytes.byteLength - 4; i++) {
    if (
      bytes[i] === 0x1f &&
      bytes[i + 1] === 0x43 &&
      bytes[i + 2] === 0xb6 &&
      bytes[i + 3] === 0x75
    ) {
      offsets.push(i);
    }
  }
  return offsets;
}

async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === "function") {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof FileReader !== "undefined") {
    return new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
      reader.readAsArrayBuffer(blob);
    });
  }
  return new Uint8Array(await new Response(blob).arrayBuffer());
}

async function remuxWebmTrimViaCaptureStream(
  previewUrl: string,
  startSec: number,
  endSec: number,
): Promise<{ readonly blob: Blob; readonly mode: "remuxed" } | null> {
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined" || !previewUrl) {
    return null;
  }
  const video = document.createElement("video") as HTMLVideoElement & {
    captureStream?: () => MediaStream;
  };
  if (typeof video.captureStream !== "function") {
    return null;
  }
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = previewUrl;
  video.style.position = "fixed";
  video.style.left = "-9999px";
  video.style.width = "1px";
  video.style.height = "1px";
  document.body.appendChild(video);

  let capturedStream: MediaStream | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("metadata timeout")), 3000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("video load failed"));
      };
    });

    const safeSeekSec = Math.max(0, startSec);
    if (Math.abs(video.currentTime - safeSeekSec) > 0.001) {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error("seek timeout")), 3000);
        video.onseeked = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        video.currentTime = safeSeekSec;
      });
    }

    capturedStream = video.captureStream();
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(capturedStream, { mimeType: mime });
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const durationMs = Math.max(150, Math.round((endSec - startSec) * 1000));
    const done = new Promise<Blob>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve(new Blob(chunks, { type: "video/webm" }));
      };
      recorder.onstop = finish;
      const stopTimer = window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
        else finish();
      }, durationMs + 120);
      video.ontimeupdate = () => {
        if (video.currentTime >= endSec && recorder.state !== "inactive") {
          window.clearTimeout(stopTimer);
          recorder.stop();
        }
      };
    });

    recorder.start(100);
    await video.play();
    const blob = await done;
    if (blob.size === 0) return null;
    return { blob, mode: "remuxed" };
  } catch {
    return null;
  } finally {
    video.pause();
    if (capturedStream) {
      for (const track of capturedStream.getTracks()) track.stop();
    }
    video.src = "";
    video.remove();
  }
}

async function buildHeaderPreservedWebmTrim(
  blob: Blob,
  startSec: number,
  endSec: number,
  totalSec: number,
): Promise<{
  readonly blob: Blob;
  readonly mode: "header_preserved" | "full_container";
}> {
  if (startSec <= 0 && endSec >= totalSec) {
    return { blob, mode: "full_container" };
  }
  const bytes = await readBlobBytes(blob);
  if (hasEbmlMagic(bytes)) {
    const clusters = findWebmClusterOffsets(bytes);
    if (clusters.length === 0) {
      return { blob, mode: "full_container" };
    }
    const firstCluster = clusters[0] ?? 0;
    const initHeader = bytes.subarray(0, firstCluster);
    const bodyLen = bytes.byteLength - firstCluster;
    const targetStartByte = firstCluster + Math.floor((startSec / totalSec) * bodyLen);
    const targetEndByte = firstCluster + Math.max(1, Math.ceil((endSec / totalSec) * bodyLen));

    let chosenStart = firstCluster;
    for (const offset of clusters) {
      if (offset <= targetStartByte) {
        chosenStart = offset;
      }
    }
    let chosenEnd = bytes.byteLength;
    for (const offset of clusters) {
      if (offset > chosenStart && offset >= targetEndByte) {
        chosenEnd = offset;
        break;
      }
    }
    const clusterSlice = bytes.subarray(chosenStart, chosenEnd);
    const merged = new Uint8Array(initHeader.byteLength + clusterSlice.byteLength);
    merged.set(initHeader, 0);
    merged.set(clusterSlice, initHeader.byteLength);
    return {
      blob: new Blob([merged], { type: "video/webm" }),
      mode: "header_preserved",
    };
  }

  const startByte = Math.floor((startSec / totalSec) * blob.size);
  const endByte = Math.max(startByte + 1, Math.ceil((endSec / totalSec) * blob.size));
  return {
    blob: blob.slice(startByte, endByte, "video/webm"),
    mode: "header_preserved",
  };
}

function buildSyntheticCombatFeatures(): Float32Array {
  const features = new Float32Array(12 * 16);
  for (let ch = 0; ch < 12; ch++) {
    for (let t = 0; t < 16; t++) {
      features[ch * 16 + t] = ch < 8 ? 0.88 : 0.92;
    }
  }
  return features;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, sec);
  return `${safe.toFixed(1)}s`;
}

export function MomentsStudioView({
  locale,
  onBackToDevices,
  googleDriveConnected = false,
  onUploadClipToGoogleDrive,
}: MomentsStudioViewProps) {
  const trimStartId = useId();
  const trimEndId = useId();

  const replayBufferRef = useRef<RollingReplayBuffer>(new RollingReplayBuffer(120_000));
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevRgbaRef = useRef<Uint8ClampedArray | null>(null);
  const featureWindowRef = useRef<Float32Array>(new Float32Array(12 * 16));
  const captureStartMsRef = useRef<number>(0);

  const [capturing, setCapturing] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [captureSourceLabel, setCaptureSourceLabel] = useState<string | null>(null);
  const [detectedGameTitle, setDetectedGameTitle] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [replaySeconds, setReplaySeconds] = useState<number>(30);
  const [bufferedSec, setBufferedSec] = useState(0);
  const [npuProbe, setNpuProbe] = useState<WebNnNpuProbeResult>({
    available: false,
    reason: "no_webnn_api",
    detail: "Checking WebNN NPU...",
  });
  const [onnxStatus, setOnnxStatus] = useState<string>(
    locale === "tr"
      ? "NPU çekirdeği kontrol ediliyor (WebNN deviceType: 'npu')..."
      : "Probing hardware NPU (WebNN deviceType: 'npu')...",
  );

  useEffect(() => {
    let alive = true;
    void probeWebNnNpu().then((res) => {
      if (!alive) return;
      setNpuProbe(res);
      setOnnxStatus(
        res.available
          ? locale === "tr"
            ? `WebNN Donanım NPU Hazır (${DEFAULT_MOMENTS_MODEL_URL})`
            : `WebNN Hardware NPU Ready (${DEFAULT_MOMENTS_MODEL_URL})`
          : locale === "tr"
            ? "AI Oto-Klip (ONNX CRNN): NPU Gerekli — Bu cihazda CPU yükü oluşturmamak için kapalı; hafif HUD/Ses algılayıcı aktif."
            : "AI Auto-Clip (ONNX CRNN): NPU Required — Disabled to avoid CPU load; lightweight HUD/Audio detector active.",
      );
    });
    return () => {
      alive = false;
    };
  }, [locale]);

  const [markers, setMarkers] = useState<MomentsHighlightMarker[]>([]);
  const [savedClips, setSavedClips] = useState<MomentsSavedClip[]>([]);
  const savedClipsRef = useRef<MomentsSavedClip[]>([]);
  savedClipsRef.current = savedClips;
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(5);
  const [trimming, setTrimming] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const selectedClip = savedClips.find((c) => c.id === selectedClipId) ?? savedClips[0] ?? null;

  const stopLiveCapture = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors on already-ended streams
      }
    }
    recorderRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) track.stop();
      mediaStreamRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) track.stop();
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
      videoElRef.current = null;
    }
    setCapturing(false);
  }, []);

  useEffect(() => {
    return () => {
      stopLiveCapture();
      for (const clip of savedClipsRef.current) {
        if (clip.previewUrl && typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(clip.previewUrl);
        }
      }
    };
  }, [stopLiveCapture]);

  const evaluateFrameHighlight = useCallback(
    async (
      rgba: Uint8ClampedArray,
      audioBins8: readonly number[],
      elapsedSec: number,
      overrideFeatures?: Float32Array,
    ) => {
      const prevRgba = prevRgbaRef.current;
      const hybrid = detectHybridFrameHighlight(rgba, prevRgba, Math.max(...audioBins8, 0));
      prevRgbaRef.current = rgba.slice();

      const features = overrideFeatures ?? featureWindowRef.current;
      if (!overrideFeatures) {
        // Shift 16-frame window left by 1 and append current frame
        for (let ch = 0; ch < 12; ch++) {
          for (let t = 0; t < 15; t++) {
            features[ch * 16 + t] = features[ch * 16 + t + 1] ?? 0;
          }
          const val = ch < 8 ? (audioBins8[ch] ?? 0) : hybrid.score;
          features[ch * 16 + 15] = val;
        }
      }

      if (npuProbe.available) {
        try {
          const onnxRes = await runMomentsHighlightCrnn(features, {
            modelUrlOrBuffer: DEFAULT_MOMENTS_MODEL_URL,
            wasmPath: DEFAULT_ONNX_WASM_PATH,
            requireNpu: true,
          });
          setOnnxStatus(
            `WebNN NPU CRNN (${formatMarkerCategory(locale, onnxRes.predictedClass)} · ${Math.round(onnxRes.confidence * 100)}%)`,
          );
          if (onnxRes.predictedClass !== "ambient" && onnxRes.confidence >= 0.45) {
            const marker: MomentsHighlightMarker = {
              id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              timeSec: Number(elapsedSec.toFixed(1)),
              category: onnxRes.predictedClass,
              confidence: onnxRes.confidence,
              source: "onnx_crnn",
            };
            setMarkers((prev) => [...prev.slice(-24), marker]);
            return;
          }
        } catch {
          setOnnxStatus(
            locale === "tr"
              ? "WebNN NPU CRNN kullanılamadı — Hafif HUD/Ses Algılayıcı aktif"
              : "WebNN NPU CRNN unavailable — Lightweight HUD/Audio detector active",
          );
        }
      }

      if (hybrid.triggered) {
        const marker: MomentsHighlightMarker = {
          id: `mk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timeSec: Number(elapsedSec.toFixed(1)),
          category: hybrid.reason === "none" ? "hud_flash" : hybrid.reason,
          confidence: hybrid.score,
          source: "hybrid",
        };
        setMarkers((prev) => [...prev.slice(-24), marker]);
      }
    },
    [locale, npuProbe.available],
  );

  // Sample live video/audio frames for ONNX + hybrid detection while capturing
  useEffect(() => {
    if (!capturing) return;
    const timer = window.setInterval(() => {
      const video = videoElRef.current;
      if (!video || typeof document === "undefined") return;
      let canvas = sampleCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 18;
        sampleCanvasRef.current = canvas;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, 32, 18);
      const rgba = ctx.getImageData(0, 0, 32, 18).data;

      const bins8: number[] = Array(8).fill(0);
      if (analyserRef.current) {
        const freq = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(freq);
        const step = Math.max(1, Math.floor(freq.length / 8));
        for (let b = 0; b < 8; b++) {
          bins8[b] = (freq[b * step] ?? 0) / 255;
        }
      }
      const elapsedSec = (Date.now() - captureStartMsRef.current) / 1000;
      void evaluateFrameHighlight(rgba, bins8, elapsedSec);
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [capturing, evaluateFrameHighlight]);

  const handleStartLiveCapture = async () => {
    setCaptureError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== "function"
    ) {
      setCaptureError(
        locale === "tr"
          ? "getDisplayMedia bu tarayıcı ortamında kullanılamıyor; sentetik demo akışını kullanabilirsiniz."
          : "getDisplayMedia is unavailable in this browser context; use the synthetic demo stream.",
      );
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      mediaStreamRef.current = displayStream;
      captureStartMsRef.current = Date.now();

      const tracks: MediaStreamTrack[] = [...displayStream.getVideoTracks()];
      const audioTracks: MediaStreamTrack[] = [...displayStream.getAudioTracks()];

      if (micEnabled && typeof navigator.mediaDevices.getUserMedia === "function") {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = micStream;
          audioTracks.push(...micStream.getAudioTracks());
        } catch {
          // Continue without mic if permission denied
        }
      }

      const combinedStream = new MediaStream([...tracks, ...audioTracks]);
      if (typeof AudioContext !== "undefined" && audioTracks.length > 0) {
        const audioCtx = new AudioContext();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(new MediaStream(audioTracks));
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;
      }

      if (typeof document !== "undefined") {
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.srcObject = displayStream;
        if (typeof video.play === "function") {
          void Promise.resolve(video.play()).catch(() => undefined);
        }
        videoElRef.current = video;
      }

      if (typeof MediaRecorder !== "undefined") {
        const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
          ? "video/webm;codecs=vp9,opus"
          : "video/webm";
        const recorder = new MediaRecorder(combinedStream, { mimeType: mime });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) {
            replayBufferRef.current.pushChunk(ev.data, 1000, Date.now());
            setBufferedSec((s) => Math.min(120, s + 1));
          }
        };
        recorder.start(1000);
        recorderRef.current = recorder;
      }

      for (const track of displayStream.getVideoTracks()) {
        track.addEventListener("ended", () => stopLiveCapture());
      }

      const primaryVideoTrack = displayStream.getVideoTracks()[0];
      const recognizedGame = detectGameFromWindowTitle(primaryVideoTrack?.label);
      setDetectedGameTitle(recognizedGame);

      setCaptureSourceLabel(
        recognizedGame
          ? locale === "tr"
            ? `Oyun Penceresi Algılandı: ${recognizedGame}`
            : `Detected Game Window: ${recognizedGame}`
          : locale === "tr"
            ? "Canlı Ekran Yakalama (getDisplayMedia)"
            : "Live Screen Capture",
      );
      setCapturing(true);
    } catch (err: unknown) {
      setCaptureError(err instanceof Error ? err.message : String(err));
      stopLiveCapture();
    }
  };

  const handleGenerateDemoHighlightStream = async () => {
    setCaptureError(null);
    const now = Date.now();
    // Seed 6 rolling chunks into RollingReplayBuffer (6.0 seconds total)
    for (let i = 0; i < 6; i++) {
      const payload = new Uint8Array(2048);
      payload.fill((i * 37 + 19) & 0xff);
      replayBufferRef.current.pushChunk(
        new Blob([payload], { type: "video/webm" }),
        1000,
        now + i * 1000,
      );
    }
    setBufferedSec((prev) => Math.min(120, prev + 6));
    setCaptureSourceLabel(
      locale === "tr" ? "Sentetik HUD + Ses Demo Akışı" : "Synthetic HUD + Audio Demo Stream",
    );

    // Trigger HUD flash + ONNX CRNN inference
    const prevRgba = new Uint8ClampedArray(32 * 18 * 4).fill(18);
    const flashRgba = new Uint8ClampedArray(32 * 18 * 4).fill(238);
    prevRgbaRef.current = prevRgba;

    await evaluateFrameHighlight(
      flashRgba,
      [0.82, 0.91, 0.78, 0.65, 0.54, 0.48, 0.42, 0.35],
      3.2,
      buildSyntheticCombatFeatures(),
    );
  };

  const handleSaveReplayClip = () => {
    const exported = replayBufferRef.current.exportLastSeconds(replaySeconds, "video/webm");
    if (exported.size === 0) {
      setCaptureError(
        locale === "tr"
          ? "Replay tamponu boş. Önce canlı yakalama veya sentetik demo akışı başlatın."
          : "Replay buffer is empty. Start live capture or generate a demo stream first.",
      );
      return;
    }
    setCaptureError(null);
    const durationSec = Math.max(1, Math.min(replaySeconds, bufferedSec || 6));
    const url = typeof URL.createObjectURL === "function" ? URL.createObjectURL(exported) : "";
    const clip: MomentsSavedClip = {
      id: `clip-${Date.now()}`,
      createdAtLabel: new Date().toLocaleTimeString(),
      durationSec,
      blob: exported,
      previewUrl: url,
      markers: [...markers],
    };
    setSavedClips((prev) => [clip, ...prev]);
    setSelectedClipId(clip.id);
    setTrimStartSec(0);
    setTrimEndSec(durationSec);
  };

  const handleTrimAndDownload = async () => {
    if (!selectedClip) return;
    setTrimming(true);
    try {
      const total = Math.max(0.5, selectedClip.durationSec);
      const safeStart = Math.max(0, Math.min(total - 0.1, trimStartSec));
      const safeEnd = Math.max(safeStart + 0.1, Math.min(total, trimEndSec));

      const remuxed =
        safeStart > 0 || safeEnd < total
          ? await remuxWebmTrimViaCaptureStream(selectedClip.previewUrl, safeStart, safeEnd)
          : null;
      const result =
        remuxed ??
        (await buildHeaderPreservedWebmTrim(selectedClip.blob, safeStart, safeEnd, total));

      if (typeof URL.createObjectURL === "function" && typeof document !== "undefined") {
        const downloadUrl = URL.createObjectURL(result.blob);
        const anchor = document.createElement("a");
        anchor.href = downloadUrl;
        anchor.download = `webgg-moment-${selectedClip.id}.webm`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(downloadUrl);
      }

      const modeLabel =
        result.mode === "remuxed"
          ? locale === "tr"
            ? "tam re-mux WebM"
            : "re-muxed WebM"
          : result.mode === "full_container"
            ? locale === "tr"
              ? "bütün WebM kapsayıcısı"
              : "full WebM container"
            : locale === "tr"
              ? "EBML başlığı korunmuş WebM"
              : "EBML init-header preserved WebM";

      setExportNotice(
        locale === "tr"
          ? `Klip kırpıldı (${formatSec(safeStart)}–${formatSec(safeEnd)}, ${modeLabel}) ve WebM indirildi (${result.blob.size} B).`
          : `Clip trimmed (${formatSec(safeStart)}–${formatSec(safeEnd)}, ${modeLabel}) and exported as WebM (${result.blob.size} B).`,
      );
    } finally {
      setTrimming(false);
    }
  };

  const handleClearClips = () => {
    for (const c of savedClips) {
      if (c.previewUrl && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(c.previewUrl);
      }
    }
    replayBufferRef.current.clear();
    setSavedClips([]);
    setSelectedClipId(null);
    setMarkers([]);
    setBufferedSec(0);
    setExportNotice(null);
  };

  return (
    <div className="space-y-4 pb-6">
      <Card className="p-2">
        <GlassBandHeader
          as="h3"
          tone="violet"
          icon={<Film className="h-4 w-4" aria-hidden="true" />}
          title={translate(locale, "moments.title")}
          subtitle={translate(locale, "moments.subtitle")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" variant="soft" color="success">
                <Chip.Label>{translate(locale, "moments.localPrivacyBadge")}</Chip.Label>
              </Chip>
              {onBackToDevices && (
                <Button size="sm" variant="secondary" onPress={onBackToDevices}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === "tr" ? "Donanımlara Dön" : "Back to Hardware"}</span>
                </Button>
              )}
            </div>
          }
        />

        <Card.Content className="space-y-4 pt-4 text-xs">
          {/* Capture & Replay Buffer Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Surface
              variant="secondary"
              className="lg:col-span-7 rounded-2xl p-4 border border-border space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Monitor className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span className="font-bold text-foreground">
                    {locale === "tr"
                      ? "Döngüsel Replay Tamponu (120 sn)"
                      : "Rolling Replay Buffer (120s)"}
                  </span>
                </div>
                <StatusPill tone={capturing || bufferedSec > 0 ? "ok" : "neutral"}>
                  {bufferedSec}s {locale === "tr" ? "tamponda" : "buffered"}
                </StatusPill>
                {detectedGameTitle && (
                  <StatusPill tone="ok">
                    {locale === "tr" ? `Oyun: ${detectedGameTitle}` : `Game: ${detectedGameTitle}`}
                  </StatusPill>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!capturing ? (
                  <Button size="sm" variant="primary" onPress={() => void handleStartLiveCapture()}>
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{translate(locale, "moments.startCapture")}</span>
                  </Button>
                ) : (
                  <Button size="sm" variant="danger" onPress={stopLiveCapture}>
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{translate(locale, "moments.stopCapture")}</span>
                  </Button>
                )}

                <Button
                  size="sm"
                  variant={micEnabled ? "primary" : "secondary"}
                  onPress={() => setMicEnabled((m) => !m)}
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "tr"
                      ? micEnabled
                        ? "Mikrofon Açık"
                        : "Mikrofon Ekle"
                      : micEnabled
                        ? "Mic Enabled"
                        : "Include Mic"}
                  </span>
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => void handleGenerateDemoHighlightStream()}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "tr"
                      ? "Sentetik Demo Akışı Başlat"
                      : "Generate Demo Highlight Stream"}
                  </span>
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                <span className="text-muted font-semibold">
                  {locale === "tr" ? "Klip Süresi:" : "Replay Window:"}
                </span>
                {REPLAY_WINDOW_OPTIONS.map((sec) => (
                  <Button
                    key={sec}
                    size="sm"
                    variant={replaySeconds === sec ? "primary" : "tertiary"}
                    onPress={() => setReplaySeconds(sec)}
                  >
                    {sec}s
                  </Button>
                ))}
                <Button size="sm" variant="primary" onPress={handleSaveReplayClip}>
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === "tr" ? "Tekrarı Kaydet" : "Save Replay Clip"}</span>
                </Button>
                <Button size="sm" variant="ghost" onPress={handleClearClips}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{translate(locale, "moments.clearClips")}</span>
                </Button>
              </div>

              {captureSourceLabel && (
                <div className="font-mono text-[11px] text-muted">
                  {locale === "tr" ? "Kaynak:" : "Source:"} {captureSourceLabel}
                </div>
              )}

              {captureError && (
                <Alert status="warning">
                  <Alert.Indicator />
                  <Alert.Content>
                    <Alert.Description className="text-xs">{captureError}</Alert.Description>
                  </Alert.Content>
                </Alert>
              )}
            </Surface>

            {/* ONNX Highlight CRNN Telemetry & Markers */}
            <Surface
              variant="secondary"
              className="lg:col-span-5 rounded-2xl p-4 border border-border space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                  <Cpu className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>
                    {locale === "tr"
                      ? "ONNX CRNN Otomatik Vurgu Algılama"
                      : "ONNX CRNN Highlight Detector"}
                  </span>
                </span>
                <Chip size="sm" variant="soft" color="accent">
                  <Chip.Label className="font-mono text-[10px]">
                    {markers.length} {locale === "tr" ? "işaret" : "markers"}
                  </Chip.Label>
                </Chip>
              </div>

              <div className="font-mono text-[11px] text-muted">{onnxStatus}</div>

              {markers.length === 0 ? (
                <p className="text-muted">
                  {locale === "tr"
                    ? "Vurgu işaretleri yakalama veya sentetik demo sırasında otomatik oluşturulur."
                    : "Highlight markers are automatically tagged during live capture or demo playback."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {markers.map((mk) => (
                    <Button
                      key={mk.id}
                      size="sm"
                      variant="outline"
                      data-reason={mk.category}
                      onPress={() => {
                        const dur = selectedClip?.durationSec ?? 6;
                        setTrimStartSec(Math.max(0, Number((mk.timeSec - 1).toFixed(1))));
                        setTrimEndSec(Math.min(dur, Number((mk.timeSec + 2).toFixed(1))));
                      }}
                    >
                      <span className="font-mono">
                        {formatMarkerCategory(locale, mk.category)} · {mk.timeSec.toFixed(1)}s (
                        {Math.round(mk.confidence * 100)}%)
                      </span>
                    </Button>
                  ))}
                </div>
              )}
            </Surface>
          </div>

          {/* Saved Clips + In/Out Video Trimmer */}
          {savedClips.length === 0 ? (
            <Alert status="default">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Description className="text-xs">
                  {translate(locale, "moments.noClips")}
                </Alert.Description>
              </Alert.Content>
            </Alert>
          ) : (
            selectedClip && (
              <Surface
                variant="secondary"
                className="rounded-2xl p-4 border border-border space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scissors className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span className="font-bold text-foreground">
                      {locale === "tr" ? "Kare Hassas Klip Kırpıcı" : "Frame-Accurate Clip Trimmer"}
                    </span>
                    <StatusPill tone="local">
                      {selectedClip.durationSec.toFixed(1)}s · {selectedClip.blob.size} B
                    </StatusPill>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {savedClips.map((c, idx) => (
                      <Button
                        key={c.id}
                        size="sm"
                        variant={c.id === selectedClip.id ? "primary" : "tertiary"}
                        onPress={() => {
                          setSelectedClipId(c.id);
                          setTrimStartSec(0);
                          setTrimEndSec(c.durationSec);
                        }}
                      >
                        #{idx + 1} ({c.createdAtLabel})
                      </Button>
                    ))}
                  </div>
                </div>

                {selectedClip.previewUrl && (
                  <video
                    controls
                    src={selectedClip.previewUrl}
                    aria-label={
                      locale === "tr" ? "Kaydedilen klip önizlemesi" : "Saved clip preview"
                    }
                    className="w-full max-h-64 rounded-xl bg-[#080B12] border border-border"
                  >
                    <track
                      kind="captions"
                      srcLang={locale}
                      label={locale === "tr" ? "Oyun Klibi" : "Gameplay Clip"}
                    />
                  </video>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <Label htmlFor={trimStartId} className="text-xs font-semibold">
                      {locale === "tr" ? "Başlangıç (sn)" : "Trim Start (s)"}
                    </Label>
                    <Input
                      id={trimStartId}
                      type="number"
                      variant="secondary"
                      fullWidth
                      min={0}
                      max={Math.max(0.1, selectedClip.durationSec - 0.1)}
                      step="0.1"
                      value={String(trimStartSec)}
                      onChange={(e) => setTrimStartSec(Number(e.target.value) || 0)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={trimEndId} className="text-xs font-semibold">
                      {locale === "tr" ? "Bitiş (sn)" : "Trim End (s)"}
                    </Label>
                    <Input
                      id={trimEndId}
                      type="number"
                      variant="secondary"
                      fullWidth
                      min={0.1}
                      max={selectedClip.durationSec}
                      step="0.1"
                      value={String(trimEndSec)}
                      onChange={(e) => setTrimEndSec(Number(e.target.value) || 0.1)}
                    />
                  </div>
                  <Button
                    size="md"
                    variant="primary"
                    fullWidth
                    isDisabled={trimming}
                    onPress={() => void handleTrimAndDownload()}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {locale === "tr" ? "Kırp & İndir (WebM)" : "Trim & Download (WebM)"}
                    </span>
                  </Button>
                </div>

                {onUploadClipToGoogleDrive && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      isDisabled={!googleDriveConnected || trimming}
                      onPress={() =>
                        void onUploadClipToGoogleDrive(
                          selectedClip.blob,
                          `webgg-moment-${selectedClip.id}.webm`,
                        )
                      }
                    >
                      <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {googleDriveConnected
                          ? locale === "tr"
                            ? "Google Drive'a Yükle (webGG/Moments)"
                            : "Upload to Google Drive (webGG/Moments)"
                          : locale === "tr"
                            ? "Google Drive'a Yükle (Ayarlar'dan Bağlan)"
                            : "Upload to Google Drive (Connect in Settings)"}
                      </span>
                    </Button>
                  </div>
                )}

                {exportNotice && (
                  <Alert status="success">
                    <Alert.Indicator />
                    <Alert.Content>
                      <Alert.Description className="text-xs font-mono">
                        {exportNotice}
                      </Alert.Description>
                    </Alert.Content>
                  </Alert>
                )}
              </Surface>
            )
          )}
        </Card.Content>
      </Card>
    </div>
  );
}
