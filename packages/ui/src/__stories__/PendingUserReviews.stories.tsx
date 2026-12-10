import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  GlassCard,
  RamDirtyBanner,
  StatusPill,
  type WebGGMotionProfile,
  WebGGStage,
  type WebGGTypographyMode,
} from "../index.js";

const meta: Meta = {
  title: "webGG/Pending User Reviews (Design 5 & 6)",
};
export default meta;

export const Design5RamFlashErgonomicsComparison: StoryObj = {
  render: () => {
    const [autoFlash, setAutoFlash] = useState(false);
    return (
      <WebGGStage theme="dark" accent="amber">
        <div className="space-y-4">
          <GlassCard className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                Tasarım 5/8 Karşılaştırma: A (Önerilen) vs B vs C
              </h2>
              <StatusPill tone="local">Kullanıcı İncelemesine Açık</StatusPill>
            </div>
            <p className="text-xs webgg-muted">
              Üç RAM → Flash uyarı şeridi ergonomisini donanım bağlamadan yan yana
              kıyaslayabilirsiniz.
            </p>
          </GlassCard>

          <RamDirtyBanner
            locale="tr"
            dirty={true}
            activeSlot={2}
            canUndo={true}
            variant="A"
            onUndo={() => undefined}
            onRevert={() => undefined}
            onCommitFlash={() => undefined}
          />
          <RamDirtyBanner
            locale="tr"
            dirty={true}
            activeSlot={2}
            variant="B"
            autoFlashEnabled={autoFlash}
            onToggleAutoFlash={setAutoFlash}
            onRevert={() => undefined}
            onCommitFlash={() => undefined}
          />
          <RamDirtyBanner
            locale="tr"
            dirty={true}
            activeSlot={2}
            variant="C"
            onRevert={() => undefined}
            onCommitFlash={() => undefined}
          />
        </div>
      </WebGGStage>
    );
  },
};

export const Design6TypographyAndMotionComparison: StoryObj = {
  render: () => {
    const [typo, setTypo] = useState<WebGGTypographyMode>("t1");
    const [motion, setMotion] = useState<WebGGMotionProfile>("smooth");
    return (
      <WebGGStage theme="dark" accent="cyan" typography={typo} motion={motion}>
        <GlassCard className="space-y-4">
          <h2 className="text-base font-bold">
            Tasarım 6/8 Karşılaştırma: Tipografi (T1/T2) &amp; Hareket (Smooth/Snappy/Reduced)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="webgg-btn px-3 py-1.5"
              data-active={typo === "t1" ? "true" : "false"}
              onClick={() => setTypo("t1")}
            >
              T1: Temiz Sans + Mono (Önerilen)
            </button>
            <button
              type="button"
              className="webgg-btn px-3 py-1.5"
              data-active={typo === "t2" ? "true" : "false"}
              onClick={() => setTypo("t2")}
            >
              T2: Endüstriyel Monospace
            </button>
            {(["smooth", "snappy", "reduced"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className="webgg-btn px-3 py-1.5"
                data-active={motion === m ? "true" : "false"}
                onClick={() => setMotion(m)}
              >
                Motion: {m}
              </button>
            ))}
          </div>
          <div className="font-mono tabular-nums text-xs p-3 rounded-xl border border-current/15">
            Actuation: 0.4 mm · Slot 2 CRC-32: 0xD62CC281 · Pil: %83
          </div>
        </GlassCard>
      </WebGGStage>
    );
  },
};
