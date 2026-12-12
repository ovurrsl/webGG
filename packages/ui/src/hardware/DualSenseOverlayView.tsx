import type { DualSenseInputTelemetry, DualSenseOutputState } from "@webgg/drivers";
import { useEffect } from "react";

export type DualSenseOverlayBackground = "transparent" | "chroma" | "dark";

export interface DualSenseOverlayViewProps {
  readonly telemetry: DualSenseInputTelemetry | null;
  readonly outputState: DualSenseOutputState;
  readonly background: DualSenseOverlayBackground;
  readonly isEdge?: boolean;
}

export function DualSenseOverlayView({
  telemetry,
  outputState,
  background,
  isEdge = false,
}: DualSenseOverlayViewProps) {
  useEffect(() => {
    if (typeof document === "undefined" || background !== "transparent") return;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlBg = htmlEl.style.background;
    const prevHtmlBgColor = htmlEl.style.backgroundColor;
    const prevBodyBg = bodyEl.style.background;
    const prevBodyBgColor = bodyEl.style.backgroundColor;

    htmlEl.style.background = "transparent";
    htmlEl.style.backgroundColor = "transparent";
    bodyEl.style.background = "transparent";
    bodyEl.style.backgroundColor = "transparent";

    return () => {
      htmlEl.style.background = prevHtmlBg;
      htmlEl.style.backgroundColor = prevHtmlBgColor;
      bodyEl.style.background = prevBodyBg;
      bodyEl.style.backgroundColor = prevBodyBgColor;
    };
  }, [background]);

  const b = telemetry?.buttons;
  const d = telemetry?.dpad ?? "neutral";
  const lsX = (telemetry?.leftStick.x ?? 0) * 14;
  const lsY = (telemetry?.leftStick.y ?? 0) * 14;
  const rsX = (telemetry?.rightStick.x ?? 0) * 14;
  const rsY = (telemetry?.rightStick.y ?? 0) * 14;
  const lb = `rgb(${outputState.lightbar.r}, ${outputState.lightbar.g}, ${outputState.lightbar.b})`;
  const l2Pct = Math.round(((telemetry?.l2Analog ?? 0) / 255) * 100);
  const r2Pct = Math.round(((telemetry?.r2Analog ?? 0) / 255) * 100);
  const fp0 = telemetry?.touchPoints[0];
  const fp1 = telemetry?.touchPoints[1];

  const bgClass =
    background === "chroma"
      ? "bg-[#00FF00]"
      : background === "dark"
        ? "bg-[#080B12]"
        : "bg-transparent";

  return (
    <div
      data-testid="dualsense-obs-overlay"
      className={`min-h-screen w-full flex flex-col items-center justify-center p-4 ${bgClass}`}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0A0E17]/90 p-4 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between text-[11px] font-mono mb-2">
          <span className="font-semibold text-white">
            DualSense{isEdge ? " Edge" : ""} Live OBS Overlay
          </span>
          <span className="text-slate-300">
            L2 {outputState.leftTrigger.mode} ({l2Pct}%) · R2 {outputState.rightTrigger.mode} (
            {r2Pct}%)
          </span>
        </div>

        <svg
          viewBox="0 0 360 220"
          className="w-full h-48"
          role="img"
          aria-label="DualSense OBS overlay diagram"
        >
          {/* L2 / R2 analog trigger caps */}
          <rect
            x="68"
            y="18"
            width="36"
            height="12"
            rx="4"
            fill={b?.l2 || l2Pct > 5 ? "#38BDF8" : "#1E293B"}
            stroke="#475569"
            strokeWidth="1"
          />
          <rect
            x="256"
            y="18"
            width="36"
            height="12"
            rx="4"
            fill={b?.r2 || r2Pct > 5 ? "#FF5100" : "#1E293B"}
            stroke="#475569"
            strokeWidth="1"
          />
          {/* Body */}
          <path
            d="M 85 52 C 55 52, 40 96, 36 144 C 34 172, 54 192, 74 184 C 92 176, 102 146, 122 142 L 238 142 C 258 146, 268 176, 286 184 C 306 192, 326 172, 324 144 C 320 96, 305 52, 275 52 Z"
            fill="#1D2434"
            stroke="#475569"
            strokeWidth="2.5"
          />
          {/* L1 / R1 bumpers */}
          <rect x="64" y="34" width="44" height="14" rx="5" fill={b?.l1 ? "#FF5100" : "#334155"} />
          <rect x="252" y="34" width="44" height="14" rx="5" fill={b?.r1 ? "#FF5100" : "#334155"} />
          {/* Create & Options */}
          <rect
            x="116"
            y="60"
            width="8"
            height="16"
            rx="4"
            fill={b?.create ? "#38BDF8" : "#475569"}
          />
          <rect
            x="236"
            y="60"
            width="8"
            height="16"
            rx="4"
            fill={b?.options ? "#38BDF8" : "#475569"}
          />
          {/* Touchpad + Multi-touch FP0 / FP1 */}
          <rect
            x="132"
            y="54"
            width="96"
            height="54"
            rx="8"
            fill={b?.touchpad ? "#1E293B" : "#0F172A"}
            stroke={lb}
            strokeWidth="3.5"
          />
          {fp0?.active && (
            <circle
              cx={136 + (fp0.x / 1920) * 88}
              cy={58 + (fp0.y / 1080) * 46}
              r="4.5"
              fill="#38BDF8"
            />
          )}
          {fp1?.active && (
            <circle
              cx={136 + (fp1.x / 1920) * 88}
              cy={58 + (fp1.y / 1080) * 46}
              r="4.5"
              fill="#FF5100"
            />
          )}
          {/* D-Pad */}
          <circle
            cx="96"
            cy="100"
            r="8"
            fill={d === "n" || d === "ne" || d === "nw" ? "#FF5100" : "#475569"}
          />
          <circle
            cx="96"
            cy="120"
            r="8"
            fill={d === "s" || d === "se" || d === "sw" ? "#FF5100" : "#475569"}
          />
          <circle
            cx="84"
            cy="110"
            r="8"
            fill={d === "w" || d === "nw" || d === "sw" ? "#FF5100" : "#475569"}
          />
          <circle
            cx="108"
            cy="110"
            r="8"
            fill={d === "e" || d === "ne" || d === "se" ? "#FF5100" : "#475569"}
          />
          {/* Face buttons */}
          <circle cx="264" cy="96" r="8" fill={b?.triangle ? "#10B981" : "#475569"} />
          <circle cx="264" cy="124" r="8" fill={b?.cross ? "#38BDF8" : "#475569"} />
          <circle cx="250" cy="110" r="8" fill={b?.square ? "#EC4899" : "#475569"} />
          <circle cx="278" cy="110" r="8" fill={b?.circle ? "#EF4444" : "#475569"} />
          {/* Analog Sticks */}
          <circle cx="144" cy="134" r="19" fill="#0F172A" stroke="#475569" strokeWidth="2" />
          <circle cx={144 + lsX} cy={134 + lsY} r="10" fill={b?.l3 ? "#FF5100" : "#E2E8F0"} />
          <circle cx="216" cy="134" r="19" fill="#0F172A" stroke="#475569" strokeWidth="2" />
          <circle cx={216 + rsX} cy={134 + rsY} r="10" fill={b?.r3 ? "#FF5100" : "#E2E8F0"} />
          {/* PS & Mute */}
          <circle cx="180" cy="128" r="6.5" fill={b?.ps ? "#38BDF8" : "#334155"} />
          <rect
            x="173"
            y="140"
            width="14"
            height="5"
            rx="2.5"
            fill={b?.mute || telemetry?.micMutedHw ? "#F59E0B" : "#334155"}
          />
          {/* DualSense Edge Fn & Rear Paddles */}
          {isEdge && (
            <g>
              <rect
                x="134"
                y="160"
                width="20"
                height="7"
                rx="3"
                fill={b?.fnLeft ? "#38BDF8" : "#334155"}
              />
              <rect
                x="206"
                y="160"
                width="20"
                height="7"
                rx="3"
                fill={b?.fnRight ? "#38BDF8" : "#334155"}
              />
              <rect
                x="104"
                y="168"
                width="24"
                height="8"
                rx="3"
                fill={b?.paddleLeft ? "#FF5100" : "#1E293B"}
                stroke="#475569"
                strokeWidth="1"
              />
              <rect
                x="232"
                y="168"
                width="24"
                height="8"
                rx="3"
                fill={b?.paddleRight ? "#FF5100" : "#1E293B"}
                stroke="#475569"
                strokeWidth="1"
              />
            </g>
          )}
        </svg>

        <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
          <div>
            <div className="flex justify-between mb-1">
              <span>L2 Analog</span>
              <span>{l2Pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-sky-400" style={{ width: `${l2Pct}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>R2 Analog</span>
              <span>{r2Pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-[#FF5100]" style={{ width: `${r2Pct}%` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
