import { type Locale, translate } from "@webgg/core";
import {
  decodeAnimatedGif,
  ditherGifFramesToOled,
  drawUnifontText,
  loadUnifontGlyphMap,
  NOVA_OLED_BYTE_SIZE,
  Oled128x40Buffer,
  Oled128x64Buffer,
  type OledStudioTarget,
  type PomodoroPhase,
  renderPomodoroOledWidget,
  renderQuickSetBadgeOledWidget,
  renderSpectrumOledWidget,
  renderWpmOledWidget,
} from "@webgg/effects";
import { Activity, Award, Film, Pause, Play, Sparkles, Timer, Type } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Alert, Button, Chip, Input, Label, Surface } from "../primitives/ui-kit.js";

export interface OledAdvancedStudioControlsProps {
  readonly locale: Locale;
  readonly target: OledStudioTarget;
  readonly ditherThreshold?: number | undefined;
  readonly activeQuickSetName?: string | undefined;
  readonly connectedDeviceCount?: number | undefined;
  readonly fftBins?: Uint8Array | readonly number[] | undefined;
  readonly onApplyPackedFrame: (packedBytes: Uint8Array) => void;
}

interface GifOledFrame {
  readonly packed: Uint8Array;
  readonly delayMs: number;
}

function packOledBufferForTarget(
  target: OledStudioTarget,
  buf: Oled128x40Buffer | Oled128x64Buffer,
): Uint8Array {
  if (target === "128x40" && buf instanceof Oled128x40Buffer) {
    return buf.packVerticalPages640();
  }
  const buf64 = buf instanceof Oled128x64Buffer ? buf : new Oled128x64Buffer();
  const [left, right] = buf64.packNovaProFeatureStrips();
  const out = new Uint8Array(NOVA_OLED_BYTE_SIZE);
  out.set(left.subarray(5), 0);
  out.set(right.subarray(5), NOVA_OLED_BYTE_SIZE / 2);
  return out;
}

function splitTextForOledLines(text: string, maxCharsPerLine = 15): readonly string[] {
  const chars = Array.from(text);
  if (chars.length <= maxCharsPerLine) return [text];
  return [
    chars.slice(0, maxCharsPerLine).join(""),
    chars.slice(maxCharsPerLine, maxCharsPerLine * 2).join(""),
  ];
}

export function OledAdvancedStudioControls({
  locale,
  target,
  ditherThreshold = 128,
  activeQuickSetName,
  connectedDeviceCount = 3,
  fftBins,
  onApplyPackedFrame,
}: OledAdvancedStudioControlsProps) {
  const unifontInputId = useId();
  const gifInputId = useId();

  const [unifontText, setUnifontText] = useState(
    locale === "tr" ? "Şampiyon ğüşiöç" : "Champion ĞÜŞİÖÇ",
  );
  const [unifontBusy, setUnifontBusy] = useState(false);

  const [gifFrames, setGifFrames] = useState<readonly GifOledFrame[]>([]);
  const [gifFileName, setGifFileName] = useState<string | null>(null);
  const [gifFrameIdx, setGifFrameIdx] = useState(0);
  const [gifPlaying, setGifPlaying] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);

  const [pomodoroPhase, setPomodoroPhase] = useState<PomodoroPhase>("focus");
  const [pomodoroRemainingMs, setPomodoroRemainingMs] = useState(25 * 60 * 1000);
  const pomodoroRemainingRef = useRef(25 * 60 * 1000);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [wpmValue, setWpmValue] = useState(96);
  const [wpmHistory, setWpmHistory] = useState<readonly number[]>([64, 78, 88, 92, 96]);

  const onApplyRef = useRef(onApplyPackedFrame);
  onApplyRef.current = onApplyPackedFrame;

  useEffect(() => {
    if (!gifPlaying || gifFrames.length <= 1) return;
    const current = gifFrames[gifFrameIdx];
    const delay = Math.max(50, current?.delayMs ?? 100);
    const timer = window.setTimeout(() => {
      const nextIdx = (gifFrameIdx + 1) % gifFrames.length;
      const nextFrame = gifFrames[nextIdx];
      setGifFrameIdx(nextIdx);
      if (nextFrame) {
        onApplyRef.current(nextFrame.packed);
      }
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [gifPlaying, gifFrames, gifFrameIdx]);

  const stampPomodoro = useCallback(
    async (remainingMs: number, phase: PomodoroPhase) => {
      const totalMs =
        phase === "focus"
          ? 25 * 60 * 1000
          : phase === "short_break"
            ? 5 * 60 * 1000
            : 15 * 60 * 1000;
      const label =
        locale === "tr"
          ? phase === "focus"
            ? "ODAK"
            : phase === "short_break"
              ? "MOLA"
              : "UZUN MOLA"
          : phase === "focus"
            ? "FOCUS"
            : phase === "short_break"
              ? "BREAK"
              : "LONG";
      let glyphMap: ReadonlyMap<number, Uint8Array> | undefined;
      try {
        glyphMap = await loadUnifontGlyphMap();
      } catch {
        glyphMap = undefined;
      }
      const buf = renderPomodoroOledWidget(target, {
        remainingMs,
        totalMs,
        phase,
        cyclesCompleted: 1,
        label,
        glyphMap,
      });
      onApplyRef.current(packOledBufferForTarget(target, buf));
    },
    [locale, target],
  );

  useEffect(() => {
    if (!pomodoroRunning) return;
    const timer = window.setInterval(() => {
      const next = Math.max(0, pomodoroRemainingRef.current - 1000);
      pomodoroRemainingRef.current = next;
      setPomodoroRemainingMs(next);
      void stampPomodoro(next, pomodoroPhase);
      if (next === 0) {
        setPomodoroRunning(false);
      }
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [pomodoroRunning, pomodoroPhase, stampPomodoro]);

  const handleRenderUnifont = async () => {
    setUnifontBusy(true);
    try {
      const glyphMap = await loadUnifontGlyphMap();
      const buf = target === "128x40" ? new Oled128x40Buffer() : new Oled128x64Buffer();
      buf.drawRect(0, 0, buf.width, buf.height, false, true);
      const lines = splitTextForOledLines(unifontText.trim() || "webGG", 15);
      const baseY =
        lines.length > 1 ? (target === "128x40" ? 4 : 12) : target === "128x40" ? 12 : 24;
      const lineStep = target === "128x40" ? 17 : 20;
      lines.forEach((line, idx) => {
        drawUnifontText(buf, line, 4, baseY + idx * lineStep, glyphMap, true);
      });
      onApplyPackedFrame(packOledBufferForTarget(target, buf));
    } finally {
      setUnifontBusy(false);
    }
  };

  const handleGifFileChange = async (file: File | null) => {
    if (!file) return;
    setGifError(null);
    setGifPlaying(false);
    try {
      const buffer = await file.arrayBuffer();
      const decoded = decodeAnimatedGif(new Uint8Array(buffer));
      const dithered = ditherGifFramesToOled(decoded, target, ditherThreshold);
      setGifFrames(dithered);
      setGifFileName(file.name);
      setGifFrameIdx(0);
      if (dithered[0]) {
        onApplyPackedFrame(dithered[0].packed);
      }
    } catch (err: unknown) {
      setGifFrames([]);
      setGifFileName(null);
      setGifFrameIdx(0);
      setGifError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleStampWpm = () => {
    const nextWpm = Math.min(180, Math.max(40, wpmValue + 4));
    const nextHistory = [...wpmHistory.slice(-7), nextWpm];
    setWpmValue(nextWpm);
    setWpmHistory(nextHistory);
    const buf = renderWpmOledWidget(target, {
      wpm: nextWpm,
      peakWpm: Math.max(...nextHistory, 120),
      accuracyPercent: 98.4,
      history: nextHistory,
      label: "WPM",
    });
    onApplyPackedFrame(packOledBufferForTarget(target, buf));
  };

  const handleStampSpectrum = () => {
    const defaultBins = [72, 148, 210, 245, 190, 156, 220, 180, 134, 98, 165, 112, 84, 52];
    const bins = fftBins && fftBins.length > 0 ? fftBins : defaultBins;
    const peakHold = Array.from(bins, (v) => Math.min(255, Number(v) + 24));
    const buf = renderSpectrumOledWidget(target, {
      bins,
      peakHold,
      label: "SONAR",
    });
    onApplyPackedFrame(packOledBufferForTarget(target, buf));
  };

  const handleStampQuickSetBadge = async () => {
    let glyphMap: ReadonlyMap<number, Uint8Array> | undefined;
    try {
      glyphMap = await loadUnifontGlyphMap();
    } catch {
      glyphMap = undefined;
    }
    const buf = renderQuickSetBadgeOledWidget(target, {
      loadoutName: activeQuickSetName ?? (locale === "tr" ? "FPS Rekabetçi" : "FPS Competitive"),
      deviceCount: connectedDeviceCount,
      active: true,
      label: "QUICKSET",
      glyphMap,
    });
    onApplyPackedFrame(packOledBufferForTarget(target, buf));
  };

  return (
    <Surface variant="secondary" className="rounded-2xl border border-border p-3 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span>{translate(locale, "oled.unifontTitle")}</span>
        </span>
        <Chip size="sm" variant="soft" color="accent">
          <Chip.Label className="font-mono text-[10px]">
            {target === "128x40" ? "128×40 · 640 B" : "128×64 · 1024 B"}
          </Chip.Label>
        </Chip>
      </div>

      {/* Unifont UTF-8 / Turkish Text Stamper */}
      <div className="space-y-1.5">
        <Label htmlFor={unifontInputId} className="text-[11px] font-medium text-muted block">
          {translate(locale, "oled.unifontInputLabel")}
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={unifontInputId}
            variant="secondary"
            value={unifontText}
            maxLength={32}
            onChange={(e) => setUnifontText(e.target.value)}
            className="flex-1 min-w-[160px] h-8 text-xs"
          />
          <Button
            size="sm"
            variant="secondary"
            isDisabled={unifontBusy}
            onPress={() => void handleRenderUnifont()}
          >
            <Type className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{translate(locale, "oled.renderText")}</span>
          </Button>
        </div>
      </div>

      {/* GIF89a Multi-Frame Uploader & Playback */}
      <div className="space-y-2 pt-1 border-t border-border">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={gifInputId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-default px-3 py-1.5 font-semibold text-foreground cursor-pointer hover:opacity-90"
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{translate(locale, "oled.uploadGif")}</span>
          </label>
          <input
            id={gifInputId}
            type="file"
            accept="image/gif,.gif"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleGifFileChange(file);
              e.currentTarget.value = "";
            }}
          />

          {gifFrames.length > 0 && (
            <>
              <Chip size="sm" variant="soft" color="default">
                <Chip.Label className="font-mono">
                  {translate(locale, "oled.gifFrameCount", { count: gifFrames.length })}
                </Chip.Label>
              </Chip>
              {gifFileName && (
                <span className="font-mono text-[11px] text-muted truncate max-w-[130px]">
                  {gifFileName}
                </span>
              )}
              <Button
                size="sm"
                variant={gifPlaying ? "primary" : "secondary"}
                onPress={() => setGifPlaying((p) => !p)}
              >
                {gifPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{translate(locale, "oled.gifPause")}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{translate(locale, "oled.gifPlay")}</span>
                  </>
                )}
              </Button>
            </>
          )}
        </div>

        {gifError && (
          <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title className="text-xs font-bold">
                {translate(locale, "oled.gifErrorInvalid")}
              </Alert.Title>
              <Alert.Description className="text-[11px] font-mono">{gifError}</Alert.Description>
            </Alert.Content>
          </Alert>
        )}
      </div>

      {/* OLED Studio Widgets: Pomodoro, WPM, Audio Spectrum, QuickSet Badge */}
      <div className="space-y-1.5 pt-1 border-t border-border">
        <div className="text-[11px] font-semibold text-muted">
          {locale === "tr" ? "Akıllı OLED Widget'ları" : "Smart OLED Widgets"}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={pomodoroRunning ? "primary" : "secondary"}
            onPress={() => {
              setPomodoroPhase("focus");
              void stampPomodoro(pomodoroRemainingMs, "focus");
            }}
          >
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pomodoro</span>
          </Button>
          <Button size="sm" variant="tertiary" onPress={() => setPomodoroRunning((r) => !r)}>
            {pomodoroRunning
              ? locale === "tr"
                ? "Sayacı Durdur"
                : "Stop Timer"
              : locale === "tr"
                ? "Sayacı Başlat"
                : "Start Timer"}
          </Button>
          <Button size="sm" variant="secondary" onPress={handleStampWpm}>
            <span>WPM ({wpmValue})</span>
          </Button>
          <Button size="sm" variant="secondary" onPress={handleStampSpectrum}>
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === "tr" ? "Ses Spektrumu" : "Audio Spectrum"}</span>
          </Button>
          <Button size="sm" variant="secondary" onPress={() => void handleStampQuickSetBadge()}>
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === "tr" ? "QuickSet Rozeti" : "QuickSet Badge"}</span>
          </Button>
        </div>
      </div>
    </Surface>
  );
}
