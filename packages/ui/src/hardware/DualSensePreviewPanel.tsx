import type { Locale } from "@webgg/core";
import { ArrowLeft, Gamepad2 } from "lucide-react";
import { useState } from "react";
import {
  CompatGlassPill,
  GlassBandHeader,
  HeroSlider,
  HeroSwitch,
  StatusPill,
  StudioTabBar,
  type StudioTabItem,
} from "../primitives/Primitives.js";
import { Alert, Button, Card, Chip, Surface } from "../primitives/ui-kit.js";

export type DualSensePreviewTabId = "mapping" | "sticks" | "triggers" | "system";

export interface DualSensePreviewPanelProps {
  readonly locale: Locale;
  readonly onBackToDevices?: (() => void) | undefined;
  readonly onConnectDualSense?: (() => void) | undefined;
}

const STICK_CURVES = ["Doğrusal", "Yumuşak", "Hızlı", "Hassas"] as const;
const CONSOLE_PROFILES = ["Varsayılan", "FPS", "Macera", "Yarış"] as const;

/**
 * Clean-room React Aria + Tailwind v4 interactive design preview for upcoming PlayStation DualSense
 * and DualSense Edge controllers (zero HID writes; design preview only).
 */
export function DualSensePreviewPanel({
  locale,
  onBackToDevices,
  onConnectDualSense,
}: DualSensePreviewPanelProps) {
  const [activeTab, setActiveTab] = useState<DualSensePreviewTabId>("sticks");
  const [model, setModel] = useState<"dualsense" | "edge">("edge");
  const [side, setSide] = useState<"left" | "right">("left");
  const [innerDeadzone, setInnerDeadzone] = useState(12);
  const [outerDeadzone, setOuterDeadzone] = useState(90);
  const [invertX, setInvertX] = useState(false);
  const [invertY, setInvertY] = useState(false);
  const [circularity, setCircularity] = useState<"default" | "circular">("default");
  const [stickCurve, setStickCurve] = useState<string>("Doğrusal");
  const [triggerSync, setTriggerSync] = useState(true);
  const [triggerTravel, setTriggerTravel] = useState(65);
  const [triggerStop, setTriggerStop] = useState<"full" | "medium" | "short">("medium");
  const [activeSystem, setActiveSystem] = useState<"PC" | "PS5" | "Bluetooth">("PC");
  const [activeOnboard, setActiveOnboard] = useState<string>("FPS");

  const tabs: readonly StudioTabItem<DualSensePreviewTabId>[] = [
    { id: "mapping", label: locale === "tr" ? "Eşleme" : "Mapping" },
    { id: "sticks", label: locale === "tr" ? "Çubuklar" : "Sticks" },
    { id: "triggers", label: locale === "tr" ? "Tetikler" : "Triggers" },
    { id: "system", label: locale === "tr" ? "Sistem" : "System" },
  ];

  const displayName =
    model === "edge"
      ? "PlayStation DualSense Edge Wireless Controller"
      : "PlayStation DualSense Wireless Controller";

  const triggerAngleDeg = -35 + (triggerTravel / 100) * 65;

  return (
    <div className="space-y-4">
      <Alert status="accent" aria-label={displayName}>
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title className="text-xs font-bold">
            {locale === "tr"
              ? "Yakında · Tasarım Önizlemesi — Cihaza Yazılmaz"
              : "Coming Soon · Design Preview — Zero Device Writes"}
          </Alert.Title>
          <Alert.Description className="text-xs">
            {locale === "tr"
              ? "PlayStation DualSense kontrolcü WebHID protokolü yol haritasındadır; bu ekran yalnızca arayüz önizlemesidir."
              : "PlayStation DualSense WebHID protocol is on the roadmap; this panel is an interactive design preview only."}
          </Alert.Description>
        </Alert.Content>
        {onConnectDualSense && (
          <Button size="sm" variant="primary" onPress={onConnectDualSense}>
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr"
              ? "DualSense / Edge Bağla (0x0CE6 / 0x0DF2)"
              : "Connect DualSense / Edge (0x0CE6 / 0x0DF2)"}
          </Button>
        )}
        {onBackToDevices && (
          <Button size="sm" variant="secondary" onPress={onBackToDevices}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {locale === "tr" ? "Donanımlara Dön" : "Back to Hardware"}
          </Button>
        )}
      </Alert>

      <section className="webgg-hero-stage p-4 sm:p-5 flex flex-col lg:flex-row items-center justify-between gap-4">
        <div className="webgg-hero-core" aria-hidden="true" />
        <div className="webgg-hero-ring" aria-hidden="true" />

        <div className="relative z-10 flex items-center gap-4 min-w-0 flex-1 w-full">
          <Surface
            variant="secondary"
            className="h-24 w-28 sm:h-28 sm:w-32 shrink-0 rounded-2xl border border-border flex items-center justify-center p-2"
          >
            <svg
              viewBox="0 0 200 140"
              className="h-full w-full"
              role="img"
              aria-label={displayName}
            >
              <path
                d="M58 40c-22 0-34 18-38 44-4 26 6 44 22 44 12 0 18-10 30-18h56c12 8 18 18 30 18 16 0 26-18 22-44-4-26-16-44-38-44-8 0-12 4-18 8H76c-6-4-10-8-18-8z"
                fill="rgba(94, 92, 230, 0.14)"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <circle cx="70" cy="76" r="13" fill="none" stroke="#34d399" strokeWidth="2" />
              <circle cx="130" cy="76" r="13" fill="none" stroke="#8e8cff" strokeWidth="2" />
              <path
                d="M152 56h.01M162 66h.01M142 66h.01M152 76h.01"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
              />
            </svg>
          </Surface>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                {displayName}
              </h2>
              <CompatGlassPill
                badge={locale === "tr" ? "YOL HARİTASI" : "ROADMAP"}
                label={model === "edge" ? "PID 0x0DF2" : "PID 0x0CE6"}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={model === "dualsense" ? "primary" : "secondary"}
                onPress={() => setModel("dualsense")}
              >
                <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                DualSense (0x0CE6)
              </Button>
              <Button
                size="sm"
                variant={model === "edge" ? "primary" : "secondary"}
                onPress={() => setModel("edge")}
              >
                <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                DualSense Edge (0x0DF2)
              </Button>
              <StatusPill tone="neutral">{activeSystem}</StatusPill>
            </div>
          </div>
        </div>
      </section>

      <Card className="p-1">
        <Card.Header>
          <GlassBandHeader
            tone="indigo"
            title={displayName}
            subtitle={
              locale === "tr" ? `Onboard Profil: ${activeOnboard}` : `Onboard: ${activeOnboard}`
            }
          />
        </Card.Header>
        <Card.Content>
          <StudioTabBar
            ariaLabel={locale === "tr" ? "DualSense Önizleme Sekmeleri" : "DualSense Preview Tabs"}
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
          />
        </Card.Content>
      </Card>

      {activeTab === "sticks" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-1">
            <Card.Header>
              <GlassBandHeader
                tone="indigo"
                title={locale === "tr" ? "Çubuklar & Ölü Bölge" : "Sticks & Deadzone"}
                actions={
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant={side === "left" ? "primary" : "secondary"}
                      onPress={() => setSide("left")}
                    >
                      {locale === "tr" ? "Sol" : "Left"}
                    </Button>
                    <Button
                      size="sm"
                      variant={side === "right" ? "primary" : "secondary"}
                      onPress={() => setSide("right")}
                    >
                      {locale === "tr" ? "Sağ" : "Right"}
                    </Button>
                  </div>
                }
              />
            </Card.Header>
            <Card.Content className="space-y-4">
              <HeroSlider
                label={locale === "tr" ? "İç Ölü Bölge (Inner)" : "Inner Deadzone"}
                min={0}
                max={40}
                value={innerDeadzone}
                displayValue={`${innerDeadzone}`}
                onChange={setInnerDeadzone}
              />
              <HeroSlider
                label={locale === "tr" ? "Dış Ölü Bölge (Outer)" : "Outer Deadzone"}
                min={60}
                max={100}
                value={outerDeadzone}
                displayValue={`${outerDeadzone}`}
                onChange={setOuterDeadzone}
              />
              <div className="flex flex-wrap gap-4">
                <HeroSwitch
                  label={locale === "tr" ? "X Eksenini Ters Çevir" : "Invert X Axis"}
                  checked={invertX}
                  onChange={setInvertX}
                />
                <HeroSwitch
                  label={locale === "tr" ? "Y Eksenini Ters Çevir" : "Invert Y Axis"}
                  checked={invertY}
                  onChange={setInvertY}
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold">
                  {locale === "tr" ? "Dairesellik & Eğri" : "Circularity & Response Curve"}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant={circularity === "default" ? "primary" : "secondary"}
                    onPress={() => setCircularity("default")}
                  >
                    {locale === "tr" ? "Varsayılan" : "Default"}
                  </Button>
                  <Button
                    size="sm"
                    variant={circularity === "circular" ? "primary" : "secondary"}
                    onPress={() => setCircularity("circular")}
                  >
                    {locale === "tr" ? "Dairesel" : "Circular"}
                  </Button>
                  {STICK_CURVES.map((c) => (
                    <Chip
                      key={c}
                      size="sm"
                      variant={stickCurve === c ? "primary" : "soft"}
                      color={stickCurve === c ? "accent" : "default"}
                      className="cursor-pointer"
                      onClick={() => setStickCurve(c)}
                    >
                      <Chip.Label>{c}</Chip.Label>
                    </Chip>
                  ))}
                </div>
              </div>
            </Card.Content>
          </Card>

          <Card className="p-1">
            <Card.Header>
              <GlassBandHeader
                tone="cyan"
                title={locale === "tr" ? "Canlı Çubuk Telemetrisi" : "Live Stick Vector"}
                subtitle={`${side === "left" ? "L3" : "R3"} · ${stickCurve}`}
              />
            </Card.Header>
            <Card.Content className="flex flex-col items-center justify-center gap-3">
              <svg
                viewBox="0 0 180 180"
                className="h-48 w-48"
                role="img"
                aria-label={
                  locale === "tr" ? "Analog çubuk ölü bölge grafiği" : "Stick deadzone graph"
                }
              >
                <circle
                  cx="90"
                  cy="90"
                  r={(outerDeadzone / 100) * 76}
                  fill="rgba(52, 211, 153, 0.06)"
                  stroke="#34d399"
                  strokeWidth="2"
                />
                <circle
                  cx="90"
                  cy="90"
                  r={(innerDeadzone / 100) * 76}
                  fill="rgba(255, 107, 122, 0.14)"
                  stroke="#ff6b7a"
                  strokeDasharray="4 3"
                  strokeWidth="1.8"
                />
                <line
                  x1="90"
                  y1="90"
                  x2={invertX ? 52 : 128}
                  y2={invertY ? 128 : 52}
                  stroke="#8e8cff"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx={invertX ? 52 : 128} cy={invertY ? 128 : 52} r="6" fill="#8e8cff" />
              </svg>
              <p className="text-xs text-muted text-center">
                {locale === "tr"
                  ? `İç ölü bölge: ${innerDeadzone} · Dış sınır: ${outerDeadzone} (${circularity})`
                  : `Inner deadzone: ${innerDeadzone} · Outer bound: ${outerDeadzone} (${circularity})`}
              </p>
            </Card.Content>
          </Card>
        </div>
      )}

      {activeTab === "triggers" && (
        <Card className="p-1">
          <Card.Header>
            <GlassBandHeader
              tone="violet"
              title={
                locale === "tr" ? "Tetik Hareketi & Durdurucular" : "Triggers & Mechanical Stops"
              }
            />
          </Card.Header>
          <Card.Content className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="space-y-4">
              <HeroSwitch
                label={locale === "tr" ? "Sol / Sağ Tetik Senkronu" : "Sync L2 / R2 Triggers"}
                checked={triggerSync}
                onChange={setTriggerSync}
              />
              <HeroSlider
                label={
                  locale === "tr" ? "Aktif Tetikleme Aralığı (%)" : "Active Trigger Travel (%)"
                }
                min={10}
                max={100}
                value={triggerTravel}
                displayValue={`${triggerTravel}%`}
                onChange={setTriggerTravel}
              />
              <div className="flex flex-wrap gap-1.5">
                {(["full", "medium", "short"] as const).map((stop) => (
                  <Button
                    key={stop}
                    size="sm"
                    variant={triggerStop === stop ? "primary" : "secondary"}
                    onPress={() => setTriggerStop(stop)}
                  >
                    {stop.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>

            <Surface
              variant="secondary"
              className="rounded-2xl border border-border p-4 flex flex-col items-center gap-2"
            >
              <svg
                viewBox="0 0 180 120"
                className="h-32 w-48"
                role="img"
                aria-label={locale === "tr" ? "Tetik hareket yayı" : "Trigger travel arc"}
              >
                <path
                  d="M30 95 A 65 65 0 0 1 150 95"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M30 95 A 65 65 0 0 1 150 95"
                  fill="none"
                  stroke="#5e5ce6"
                  strokeWidth="10"
                  strokeDasharray={`${(triggerTravel / 100) * 190} 220`}
                  strokeLinecap="round"
                />
                <line
                  x1="90"
                  y1="95"
                  x2={90 + 54 * Math.sin((triggerAngleDeg * Math.PI) / 180)}
                  y2={95 - 54 * Math.cos((triggerAngleDeg * Math.PI) / 180)}
                  stroke="#22d3ee"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-xs font-mono text-muted">
                L2 / R2 · Stop: {triggerStop} · Outer: {triggerTravel}
              </span>
            </Surface>
          </Card.Content>
        </Card>
      )}

      {activeTab === "mapping" && (
        <Card className="p-1">
          <Card.Header>
            <GlassBandHeader
              tone="cyan"
              title={
                model === "edge"
                  ? "DualSense Edge · Arka Paddle & Fonksiyon Tuşları"
                  : "DualSense · Standart Tuş Haritası"
              }
            />
          </Card.Header>
          <Card.Content className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { btn: "L1 / R1", map: "Bumper" },
              { btn: "L2 / R2", map: `Trigger (${triggerStop})` },
              { btn: "Sol / Sağ Arka Paddle", map: model === "edge" ? "Atanabilir (Fn)" : "Yok" },
              { btn: "Yüz Tuşları (△ ○ × □)", map: "Standart" },
            ].map((item) => (
              <Surface
                key={item.btn}
                variant="secondary"
                className="rounded-xl p-3 border border-border space-y-1"
              >
                <div className="font-semibold">{item.btn}</div>
                <div className="text-muted font-mono">{item.map}</div>
              </Surface>
            ))}
          </Card.Content>
        </Card>
      )}

      {activeTab === "system" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-1">
            <Card.Header>
              <GlassBandHeader
                tone="green"
                title={locale === "tr" ? "Sistem Geçişi" : "System Mode"}
              />
            </Card.Header>
            <Card.Content className="flex flex-wrap gap-2">
              {(["PC", "PS5", "Bluetooth"] as const).map((sys) => (
                <Button
                  key={sys}
                  size="sm"
                  variant={activeSystem === sys ? "primary" : "secondary"}
                  onPress={() => setActiveSystem(sys)}
                >
                  {sys}
                </Button>
              ))}
            </Card.Content>
          </Card>

          <Card className="p-1">
            <Card.Header>
              <GlassBandHeader
                tone="indigo"
                title={locale === "tr" ? "Onboard Profiller" : "Onboard Profiles"}
              />
            </Card.Header>
            <Card.Content className="flex flex-wrap gap-2">
              {CONSOLE_PROFILES.map((prof) => (
                <Button
                  key={prof}
                  size="sm"
                  variant={activeOnboard === prof ? "primary" : "secondary"}
                  onPress={() => setActiveOnboard(prof)}
                >
                  {prof}
                </Button>
              ))}
            </Card.Content>
          </Card>
        </div>
      )}
    </div>
  );
}
