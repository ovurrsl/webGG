import { isLowBatteryWarning, type Locale, translate } from "@webgg/core";
import type { RgbColor } from "@webgg/drivers";
import {
  Activity,
  AudioWaveform,
  Calculator,
  Clapperboard,
  Cpu,
  Crosshair,
  Headphones,
  History,
  Keyboard,
  LayoutGrid,
  Lock,
  Mouse,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { cn } from "../../lib/utils.js";
import { Badge } from "./badge.js";
import { Button } from "./button.js";
import { Separator } from "./separator.js";

export type CockpitNavSection = "overview" | "devices" | "sonar" | "moments" | "aimTools";

export interface CockpitDeviceSummary {
  readonly logicalId: string;
  readonly displayName: string;
  readonly family: string | null;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly sleeping: boolean;
}

export interface InsetPillCardProps {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly icon?: ReactNode | undefined;
  readonly trailing?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

/**
 * Single-header DFUX Liquid Glass card: places the title once inside the inset indigo pill
 * so controls stay spacious with zero redundant labels.
 */
export function InsetPillCard({
  title,
  subtitle,
  icon,
  trailing,
  children,
  className,
}: InsetPillCardProps) {
  return (
    <section
      data-slot="dfux-card"
      className={cn("dfux-liquid-card p-3.5 sm:p-4 space-y-3.5", className)}
    >
      <div className="dfux-header-pill">
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="shrink-0 opacity-90">{icon}</span>}
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold tracking-tight truncate">{title}</h3>
            {subtitle && (
              <div className="text-[11px] font-normal opacity-80 truncate">{subtitle}</div>
            )}
          </div>
        </div>
        {trailing && <div className="shrink-0 flex items-center gap-1.5">{trailing}</div>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

export interface StudioSliderProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number | undefined;
  readonly unit?: string | undefined;
  readonly formatValue?: ((value: number) => string) | undefined;
  readonly ariaValueText?: string | undefined;
  readonly leftHint?: string | undefined;
  readonly rightHint?: string | undefined;
  readonly showTicks?: boolean | undefined;
  readonly tickCount?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly onChange: (nextValue: number) => void;
  readonly className?: string | undefined;
}

/**
 * Zero-inline-style CSP range slider built from native `<input type="range">` layered over
 * an SVG geometry track + tabular-nums value bubble.
 */
export function StudioSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  formatValue,
  ariaValueText,
  leftHint,
  rightHint,
  showTicks = false,
  tickCount = 5,
  disabled = false,
  onChange,
  className,
}: StudioSliderProps) {
  const span = max - min;
  const clamped = Math.max(min, Math.min(max, value));
  const pct = span > 0 ? Math.max(0, Math.min(100, ((clamped - min) / span) * 100)) : 0;
  const displayValue = formatValue ? formatValue(clamped) : `${clamped}${unit ? ` ${unit}` : ""}`;

  const ticks = useMemo(() => {
    if (!showTicks || tickCount < 2) return [];
    return Array.from({ length: tickCount }, (_, idx) => (idx / (tickCount - 1)) * 100);
  }, [showTicks, tickCount]);

  return (
    <div data-slot="studio-slider" className={cn("space-y-1.5 text-xs", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-semibold cursor-pointer">
          {label}
        </label>
        <span className="dfux-value-bubble">{displayValue}</span>
      </div>

      <div className="dfux-slider-wrap">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 10"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 h-2.5 w-full rounded-full overflow-hidden"
        >
          <rect x={0} y={2} width={100} height={6} rx={3} fill="currentColor" fillOpacity={0.16} />
          <rect x={0} y={2} width={pct} height={6} rx={3} fill="var(--dfux-indigo)" />
          {ticks.map((xPos) => (
            <line
              key={xPos}
              x1={xPos}
              y1={0}
              x2={xPos}
              y2={10}
              stroke="currentColor"
              strokeOpacity={0.28}
              strokeWidth={0.75}
            />
          ))}
        </svg>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={clamped}
          aria-valuetext={ariaValueText ?? displayValue}
          disabled={disabled}
          className="dfux-range-input"
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>

      {(leftHint || rightHint) && (
        <div className="flex items-center justify-between text-[11px] webgg-muted font-mono tabular-nums">
          <span>{leftHint ?? ""}</span>
          <span>{rightHint ?? ""}</span>
        </div>
      )}
    </div>
  );
}

function pulseCountForRateHz(rateHz: number): number {
  if (rateHz >= 4000) return 14;
  if (rateHz >= 2000) return 11;
  if (rateHz >= 1000) return 8;
  if (rateHz >= 500) return 5;
  if (rateHz >= 250) return 3;
  return 2;
}

export function PollingWaveVisualizer({
  rateHz,
  locale,
  className,
}: {
  readonly rateHz: number;
  readonly locale: Locale;
  readonly className?: string | undefined;
}) {
  const safeHz = Math.max(125, rateHz);
  const latencyMs = (1000 / safeHz).toFixed(safeHz >= 2000 ? 2 : 1);
  const cycles = pulseCountForRateHz(safeHz);
  const width = 220;
  const highY = 10;
  const lowY = 36;
  const stepW = width / cycles;

  const wavePath = useMemo(() => {
    const parts: string[] = [`M 0 ${lowY}`];
    for (let i = 0; i < cycles; i++) {
      const x0 = i * stepW;
      const xMid = x0 + stepW * 0.5;
      const x1 = (i + 1) * stepW;
      parts.push(
        `L ${x0.toFixed(1)} ${highY} L ${xMid.toFixed(1)} ${highY} L ${xMid.toFixed(1)} ${lowY} L ${x1.toFixed(1)} ${lowY}`,
      );
    }
    return parts.join(" ");
  }, [cycles, stepW]);

  return (
    <div data-slot="polling-wave" className={cn("dfux-osc-well p-3 space-y-2", className)}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold webgg-muted">
          <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          {locale === "tr" ? "Yoklama Sinyali" : "Polling Signal"}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="dfux-value-bubble">{safeHz} Hz</span>
          <span className="webgg-muted font-mono text-[11px] tabular-nums">{latencyMs} ms</span>
        </div>
      </div>

      <svg
        viewBox="0 0 220 46"
        role="img"
        aria-label={
          locale === "tr"
            ? `${safeHz} Hz kare dalga telemetri grafiği (${latencyMs} ms gecikme)`
            : `${safeHz} Hz square wave telemetry graph (${latencyMs} ms interval)`
        }
        className="w-full h-12 block"
      >
        <line x1={0} y1={10} x2={220} y2={10} stroke="currentColor" strokeOpacity={0.12} />
        <line x1={0} y1={23} x2={220} y2={23} stroke="currentColor" strokeOpacity={0.1} />
        <line x1={0} y1={36} x2={220} y2={36} stroke="currentColor" strokeOpacity={0.12} />
        <path
          d={wavePath}
          fill="none"
          stroke="var(--webgg-accent)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export interface MouseSilhouetteStageProps {
  readonly locale: Locale;
  readonly displayName: string;
  readonly isAerox5: boolean;
  readonly rgbZones: readonly [RgbColor, RgbColor, RgbColor];
  readonly activeDpiIndex: number;
  readonly dpiStages: readonly { readonly x: number; readonly y: number }[];
  readonly pollingHz: number;
  readonly batteryPercent: number | null;
  readonly isCharging: boolean;
  readonly sleeping: boolean;
  readonly buttonCount: number;
  readonly className?: string | undefined;
}

/**
 * Borderless dark-studio hardware stage floating an unbranded product render over subtle
 * gridlines, ambient RGB wave ribbons, and crisp orthogonal indigo callouts (zero canvas, zero inline styles).
 */
export function MouseSilhouetteStage({
  locale,
  displayName,
  isAerox5,
  rgbZones,
  activeDpiIndex,
  dpiStages,
  pollingHz,
  batteryPercent,
  isCharging,
  sleeping,
  buttonCount,
  className,
}: MouseSilhouetteStageProps) {
  const z0 = rgbZones[0];
  const z1 = rgbZones[1];
  const z2 = rgbZones[2];
  const activeStage = dpiStages[activeDpiIndex] ?? dpiStages[0];
  const cpiLabel = activeStage ? `${activeStage.x} CPI` : "800 CPI";
  const imageSrc = isAerox5
    ? "/assets/devices/aerox5-studio.jpg"
    : "/assets/devices/aerox3-studio.jpg";

  return (
    <section
      data-slot="mouse-2d-stage"
      aria-label={
        locale === "tr" ? `${displayName} 2B Donanım Sahnesi` : `${displayName} 2D Hardware Stage`
      }
      className={cn("dfux-center-void p-4 flex flex-col justify-between gap-3", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold">
          <Mouse className="h-4 w-4 text-[color:var(--dfux-indigo)]" aria-hidden="true" />
          <span>{displayName}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="local">{cpiLabel}</Badge>
          <Badge variant="outline">{pollingHz} Hz</Badge>
          <Badge variant="neutral">
            {buttonCount} {locale === "tr" ? "Tuş" : "Btns"}
          </Badge>
          {sleeping && <Badge variant="warn">ZZZ</Badge>}
          {batteryPercent !== null && isCharging && (
            <Badge variant="ok">{locale === "tr" ? "Şarjda" : "Charging"}</Badge>
          )}
        </div>
      </div>

      <div className="relative flex items-center justify-center py-2">
        <img src={imageSrc} alt={displayName} className="dfux-hero-device-img" />

        <svg
          viewBox="0 0 420 280"
          role="img"
          aria-label={
            locale === "tr"
              ? `${displayName} canlı 3 bölgeli RGB ve buton yerleşimi`
              : `${displayName} live 3-zone RGB and button blueprint`
          }
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          {/* Ambient RGB studio wave trails */}
          <path
            d="M 10 218 Q 110 176, 210 214 T 410 198"
            fill="none"
            stroke={`rgb(${z0.r}, ${z0.g}, ${z0.b})`}
            strokeOpacity={0.55}
            strokeWidth={2}
          />
          <path
            d="M 10 230 Q 115 262, 215 224 T 410 232"
            fill="none"
            stroke={`rgb(${z2.r}, ${z2.g}, ${z2.b})`}
            strokeOpacity={0.45}
            strokeWidth={1.75}
          />

          {/* Orthogonal Blueprint Callout Leaders */}
          <polyline
            points="210,74 238,24 294,24"
            fill="none"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <rect
            x={294}
            y={12}
            width={116}
            height={22}
            rx={5}
            fill="var(--dfux-callout-bg)"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <text
            x={352}
            y={26}
            textAnchor="middle"
            fill="var(--dfux-callout-fg)"
            fontSize={9.5}
            fontWeight="700"
          >
            {locale === "tr" ? "CPI DÜĞMESİ" : "DPI / CPI SWITCH"}
          </text>

          <polyline
            points="164,136 122,136 122,126 106,126"
            fill="none"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <rect
            x={6}
            y={114}
            width={106}
            height={22}
            rx={5}
            fill="var(--dfux-callout-bg)"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <text
            x={59}
            y={128}
            textAnchor="middle"
            fill="var(--dfux-callout-fg)"
            fontSize={9.5}
            fontWeight="700"
          >
            {buttonCount} {locale === "tr" ? "TUŞ YUVASI" : "BUTTON SLOTS"}
          </text>

          <polyline
            points="248,166 286,166 286,124 296,124"
            fill="none"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <rect
            x={296}
            y={112}
            width={116}
            height={22}
            rx={5}
            fill="var(--dfux-callout-bg)"
            stroke="var(--dfux-indigo)"
            strokeWidth={1.25}
          />
          <circle cx={310} cy={123} r={4} fill={`rgb(${z1.r}, ${z1.g}, ${z1.b})`} />
          <text
            x={360}
            y={127}
            textAnchor="middle"
            fill="var(--dfux-callout-fg)"
            fontSize={9.5}
            fontWeight="700"
          >
            {locale === "tr" ? "3 BÖLGE RGB" : "3-ZONE RGB"}
          </text>

          {isAerox5 ? (
            <>
              <polyline
                points="166,168 124,188 110,188"
                fill="none"
                stroke="var(--webgg-accent)"
                strokeWidth={1.25}
              />
              <rect
                x={6}
                y={176}
                width={106}
                height={22}
                rx={5}
                fill="var(--dfux-callout-bg)"
                stroke="var(--webgg-accent)"
                strokeWidth={1.25}
              />
              <text
                x={59}
                y={190}
                textAnchor="middle"
                fill="var(--dfux-callout-fg)"
                fontSize={9.5}
                fontWeight="700"
              >
                {locale === "tr" ? "SNİPER / YAN TUŞ" : "SNIPER / ROCKER"}
              </text>
            </>
          ) : (
            <>
              <polyline
                points="232,206 276,206 288,236 298,236"
                fill="none"
                stroke="var(--webgg-accent)"
                strokeWidth={1.25}
              />
              <rect
                x={298}
                y={224}
                width={114}
                height={22}
                rx={5}
                fill="var(--dfux-callout-bg)"
                stroke="var(--webgg-accent)"
                strokeWidth={1.25}
              />
              <text
                x={355}
                y={238}
                textAnchor="middle"
                fill="var(--dfux-callout-fg)"
                fontSize={9.5}
                fontWeight="700"
              >
                {locale === "tr" ? "LOD + 4K SENSÖR" : "LOD + 4K SENSOR"}
              </text>
            </>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] webgg-muted border-t border-current/10 pt-2">
        <div className="flex items-center gap-2">
          <svg width="42" height="12" aria-hidden="true">
            <circle cx={6} cy={6} r={5} fill={`rgb(${z0.r}, ${z0.g}, ${z0.b})`} />
            <circle cx={20} cy={6} r={5} fill={`rgb(${z1.r}, ${z1.g}, ${z1.b})`} />
            <circle cx={34} cy={6} r={5} fill={`rgb(${z2.r}, ${z2.g}, ${z2.b})`} />
          </svg>
          <span>
            {isAerox5
              ? locale === "tr"
                ? "TrueMove Air (100–18.000 CPI LUT) · Yerel Gölge"
                : "TrueMove Air (100–18,000 CPI LUT) · Local Shadow"
              : locale === "tr"
                ? "TrueMove Air 4K (100–26.000 DPI) · Canlı Okuma"
                : "TrueMove Air 4K (100–26,000 DPI) · Live Hardware Read"}
          </span>
        </div>
        <span className="font-mono tabular-nums">
          {activeStage ? `${activeStage.x}×${activeStage.y}` : "800×800"}
        </span>
      </div>
    </section>
  );
}

/**
 * Clean hardware studio thumbnail for 2x2 Bento ecosystem cards.
 */
export function DeviceHeroThumb({
  family,
  displayName,
}: {
  readonly family: string | null;
  readonly displayName: string;
}) {
  if (family === "mouse-aerox5-wireless") {
    return (
      <img
        src="/assets/devices/aerox5-studio.jpg"
        alt={displayName}
        className="dfux-thumb-img shrink-0"
      />
    );
  }
  if (family === "mouse-aerox3-gen2") {
    return (
      <img
        src="/assets/devices/aerox3-studio.jpg"
        alt={displayName}
        className="dfux-thumb-img shrink-0"
      />
    );
  }
  if (family === "headset-nova-pro") {
    return (
      <img
        src="/assets/devices/nova-pro-studio.jpg"
        alt={displayName}
        className="dfux-thumb-img shrink-0"
      />
    );
  }
  return (
    <div
      className="dfux-thumb-fallback shrink-0 [&>svg]:h-10 [&>svg]:w-10 [&>svg]:stroke-[1.6]"
      aria-hidden="true"
    >
      {deviceIconFor(family)}
    </div>
  );
}

/**
 * Clean-room locked module placeholder for desktop-only features (`Sonar`, `Moments`, `Aim Tools`),
 * including a safe pure client-side Sensitivity Calculator for Aim Tools.
 */
export function LockedModulePreviewCard({
  locale,
  moduleId,
  onBackToDevices,
}: {
  readonly locale: Locale;
  readonly moduleId: "sonar" | "moments" | "aimTools";
  readonly onBackToDevices: () => void;
}) {
  const [fromSens, setFromSens] = useState(0.35);
  const [fromYaw, setFromYaw] = useState(0.07);
  const [toYaw, setToYaw] = useState(0.022);
  const [dpi, setDpi] = useState(800);

  const cmPer360 = useMemo(() => {
    const degPerCount = Math.max(0.0001, fromSens * fromYaw);
    const counts360 = 360 / degPerCount;
    return ((counts360 / Math.max(100, dpi)) * 2.54).toFixed(1);
  }, [fromSens, fromYaw, dpi]);

  const convertedSens = useMemo(() => {
    return ((fromSens * fromYaw) / Math.max(0.0001, toYaw)).toFixed(3);
  }, [fromSens, fromYaw, toYaw]);

  const meta =
    moduleId === "sonar"
      ? {
          title: "Sonar Ses Mikseri",
          badge: locale === "tr" ? "Masaüstü Gerektirir · Kilitli" : "Desktop Required · Locked",
          icon: <AudioWaveform className="h-4 w-4" aria-hidden="true" />,
          body:
            locale === "tr"
              ? "Sanal ses aygıtları, 360° Spatial Audio ve ChatMix tarayıcı WebHID koruması dışındadır. Güvenlik gereği SafetyFirewall, Arctis Nova Pro baz istasyonundaki Sonar ele geçirme komutlarını (0x8D 0x01 / 0x49 0x01) donanımı korumak için bloklar."
              : "Virtual audio devices, 360° Spatial Audio, and ChatMix are outside WebHID sandbox scope. SafetyFirewall explicitly blocks Nova Pro Sonar-hijack opcodes (0x8D 0x01 / 0x49 0x01) to keep the hardware volume wheel local.",
        }
      : moduleId === "moments"
        ? {
            title: "Moments Klip Motoru",
            badge: locale === "tr" ? "Masaüstü Gerektirir · Kilitli" : "Desktop Required · Locked",
            icon: <Clapperboard className="h-4 w-4" aria-hidden="true" />,
            body:
              locale === "tr"
                ? "Otomatik oyun anı yakalama, donanım kodlayıcı tamponu ve yerel disk kayıt akışı tarayıcı WebHID modülünde desteklenmez. webGG %100 cihaz ayarlarına odaklanır ve hiçbir telemetri veya ekran görüntüsü toplamaz."
                : "Automatic gameplay replay clipping requires native desktop capture hooks and local disk buffers not exposed via WebHID. webGG stays 100% offline-first and zero-telemetry.",
          }
        : {
            title: locale === "tr" ? "Aim Tools & Hassasiyet Dönüştürücü" : "Aim Tools & Converter",
            badge:
              locale === "tr" ? "WebHID Dışı · Yerel Hesaplayıcı" : "Out of WebHID · Local Math",
            icon: <Crosshair className="h-4 w-4" aria-hidden="true" />,
            body:
              locale === "tr"
                ? "Canlı oyun antrenörü masaüstü istemci gerektirir; ancak aşağıdan donanım yazma olmadan anlık cm/360° ve oyunlar arası hassasiyet dönüşümü yapabilirsiniz."
                : "Live in-game trainer hooks require desktop binaries; below is a pure client-side cm/360° and yaw-matched sensitivity calculator.",
          };

  return (
    <InsetPillCard
      title={meta.title}
      icon={meta.icon}
      trailing={
        <Badge variant="warn">
          <Lock className="h-3 w-3" aria-hidden="true" />
          {meta.badge}
        </Badge>
      }
    >
      <div className="flex items-start gap-3 text-xs leading-relaxed">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
        <p className="webgg-muted">{meta.body}</p>
      </div>

      {moduleId === "aimTools" && (
        <div className="rounded-xl border border-current/15 bg-black/15 p-3.5 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              {locale === "tr" ? "Saf İstemci Tarafı Dönüştürücü" : "Pure Client-Side Converter"}
            </span>
            <div className="flex items-center gap-2">
              <Badge variant="local">{cmPer360} cm / 360°</Badge>
              <Badge variant="ok">
                {locale === "tr" ? "Hedef:" : "Target:"} {convertedSens}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="space-y-1">
              <span className="block webgg-muted font-semibold">CPI / DPI</span>
              <input
                type="number"
                min={100}
                max={26000}
                step={50}
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value) || 800)}
                className="w-full webgg-btn px-2 py-1 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block webgg-muted font-semibold">
                {locale === "tr" ? "Mevcut Hassasiyet" : "Source Sens"}
              </span>
              <input
                type="number"
                step={0.01}
                min={0.01}
                value={fromSens}
                onChange={(e) => setFromSens(Number(e.target.value) || 0.35)}
                className="w-full webgg-btn px-2 py-1 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block webgg-muted font-semibold">
                {locale === "tr" ? "Kaynak Yaw (°)" : "Source Yaw (°)"}
              </span>
              <select
                value={fromYaw}
                onChange={(e) => setFromYaw(Number(e.target.value))}
                className="w-full webgg-btn px-2 py-1 font-mono"
              >
                <option value={0.07}>Tactical FPS (0.07)</option>
                <option value={0.022}>Source / Arena (0.022)</option>
                <option value={0.0066}>Track / Hero (0.0066)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block webgg-muted font-semibold">
                {locale === "tr" ? "Hedef Yaw (°)" : "Target Yaw (°)"}
              </span>
              <select
                value={toYaw}
                onChange={(e) => setToYaw(Number(e.target.value))}
                className="w-full webgg-btn px-2 py-1 font-mono"
              >
                <option value={0.022}>Source / Arena (0.022)</option>
                <option value={0.07}>Tactical FPS (0.07)</option>
                <option value={0.0066}>Track / Hero (0.0066)</option>
              </select>
            </label>
          </div>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <Button data-variant="primary" onClick={onBackToDevices}>
          {locale === "tr" ? "Bağlı Cihaz Stüdyosuna Dön" : "Back to Connected Hardware"}
        </Button>
      </div>
    </InsetPillCard>
  );
}

function deviceIconFor(family: string | null) {
  if (family === "keyboard-apex-pro-gen3") {
    return <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (family === "headset-nova-pro" || family === "audio-arena-9") {
    return <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (family === "mousemat-qck-prism") {
    return <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  return <Mouse className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

export interface CockpitSidebarProps {
  readonly locale: Locale;
  readonly devices: readonly CockpitDeviceSummary[];
  readonly focusedLogicalId?: string | null | undefined;
  readonly activeNav: CockpitNavSection;
  readonly onSelectNav: (section: CockpitNavSection) => void;
  readonly onSelectDevice: (logicalId: string) => void;
  readonly onOpenDrawer?: (() => void) | undefined;
  readonly onConnectPrimary?: (() => void) | undefined;
}

/**
 * Clean-room DFUX left navigation rail for Overview, connected devices, locked desktop modules,
 * and optional drawer/connect actions. Never renders any 3D Twin entry or external branding.
 */
export function CockpitSidebar({
  locale,
  devices,
  focusedLogicalId,
  activeNav,
  onSelectNav,
  onSelectDevice,
  onOpenDrawer,
  onConnectPrimary,
}: CockpitSidebarProps) {
  return (
    <aside className="dfux-sidebar text-xs">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="font-bold tracking-tight text-sm">webGG</div>
            <div className="text-[10px] webgg-muted">WebHID Cockpit</div>
          </div>
        </div>
        <Badge variant="outline">{devices.length}</Badge>
      </div>

      <Separator />

      <nav
        aria-label={locale === "tr" ? "Kokpit Menüsü" : "Cockpit Navigation"}
        className="space-y-1"
      >
        <button
          type="button"
          className="dfux-nav-btn"
          data-active={activeNav === "overview" && !focusedLogicalId ? "true" : "false"}
          onClick={() => onSelectNav("overview")}
        >
          <span className="inline-flex items-center gap-2">
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "Genel Bakış" : "Overview"}
          </span>
        </button>

        <button
          type="button"
          className="dfux-nav-btn"
          data-active={activeNav === "devices" && !focusedLogicalId ? "true" : "false"}
          onClick={() => onSelectNav("devices")}
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "Cihaz Stüdyosu" : "Device Studio"}
          </span>
        </button>

        {devices.length > 0 && (
          <div className="pl-2 space-y-1 pt-1">
            {devices.map((dev) => {
              const selected = focusedLogicalId === dev.logicalId && activeNav === "devices";
              const lowBat = isLowBatteryWarning(dev.batteryPercent, dev.isCharging);
              return (
                <button
                  key={dev.logicalId}
                  type="button"
                  className="dfux-nav-btn"
                  data-active={selected ? "true" : "false"}
                  onClick={() => onSelectDevice(dev.logicalId)}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    {deviceIconFor(dev.family)}
                    <span className="truncate">{dev.displayName}</span>
                  </span>
                  <span className="font-mono text-[10px] tabular-nums shrink-0 webgg-muted">
                    {dev.sleeping ? "ZZZ" : lowBat ? "LOW" : "HID"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      <Separator />

      <div className="space-y-1">
        <div className="px-2 text-[10px] font-bold uppercase tracking-wider webgg-muted">
          {locale === "tr" ? "Masaüstü Modülleri" : "Desktop Modules"}
        </div>
        {(
          [
            {
              id: "sonar",
              label: "Sonar",
              icon: <AudioWaveform className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "moments",
              label: "Moments",
              icon: <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              id: "aimTools",
              label: "Aim Tools",
              icon: <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className="dfux-nav-btn"
            data-active={activeNav === item.id ? "true" : "false"}
            onClick={() => onSelectNav(item.id)}
          >
            <span className="inline-flex items-center gap-2 opacity-85">
              {item.icon}
              {item.label}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] webgg-muted">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {locale === "tr" ? "Kilitli" : "Locked"}
            </span>
          </button>
        ))}
      </div>

      {(onOpenDrawer || onConnectPrimary) && (
        <>
          <Separator />
          <div className="space-y-1.5 pt-1">
            {onOpenDrawer && (
              <Button size="sm" className="w-full justify-start" onClick={onOpenDrawer}>
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                {translate(locale, "web.drawerToggle")}
              </Button>
            )}
            {onConnectPrimary && (
              <Button size="sm" className="w-full justify-start" onClick={onConnectPrimary}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {translate(locale, "web.connectPrimary")}
              </Button>
            )}
          </div>
        </>
      )}

      <div className="mt-auto pt-2 border-t border-current/10 flex items-center justify-between gap-2 text-[10px] webgg-muted">
        <span>{locale === "tr" ? "Yerel WebHID" : "Local WebHID"}</span>
        <span className="font-mono">{devices.length > 0 ? "ONLINE" : "IDLE"}</span>
      </div>
    </aside>
  );
}
