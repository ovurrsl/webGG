import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Card, RamDirtyBanner, StatusPill, WebGGStage } from "../index.js";

const meta: Meta = {
  title: "webGG/RAM Flash Ergonomics",
};
export default meta;

export const RamFlashErgonomicsComparison: StoryObj = {
  render: () => {
    const [autoFlash, setAutoFlash] = useState(false);
    return (
      <WebGGStage theme="dark" accent="amber">
        <div className="space-y-4 p-4">
          <Card className="p-2">
            <Card.Header className="flex flex-row items-center justify-between gap-2">
              <Card.Title className="text-base">
                RAM → Flash Uyarı Şeridi Varyantları (A / B / C)
              </Card.Title>
              <StatusPill tone="local">Liquid Glass</StatusPill>
            </Card.Header>
            <Card.Content>
              <p className="text-xs text-muted">
                Üç RAM → Flash uyarı şeridi ergonomisini donanım bağlamadan yan yana
                kıyaslayabilirsiniz.
              </p>
            </Card.Content>
          </Card>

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
