import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, Chip, Label, Switch } from "../index.js";

const meta: Meta = {
  title: "webGG/HeroUI Pilot (facade: Button, Chip, Switch)",
};
export default meta;

export const ButtonShowcase: StoryObj = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
      <Button variant="primary">Primary</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="tertiary">Tertiary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="danger">Danger</Button>
      <Button size="sm">Small</Button>
      <Button size="lg">Large</Button>
      <Button isDisabled>Disabled</Button>
    </div>
  ),
};

export const ChipShowcase: StoryObj = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
      <Chip color="default" variant="soft">
        <Chip.Label>Default soft</Chip.Label>
      </Chip>
      <Chip color="accent" variant="primary">
        <Chip.Label>Accent primary</Chip.Label>
      </Chip>
      <Chip color="success" variant="secondary">
        <Chip.Label>Success secondary</Chip.Label>
      </Chip>
      <Chip color="warning" variant="outline">
        <Chip.Label>Warning outline (maps to secondary)</Chip.Label>
      </Chip>
      <Chip color="danger" variant="tertiary">
        <Chip.Label>Danger tertiary</Chip.Label>
      </Chip>
      <Chip size="sm" color="accent">
        <Chip.Label>Small</Chip.Label>
      </Chip>
    </div>
  ),
};

export const SwitchShowcase: StoryObj = {
  render: () => {
    const [withLabel, setWithLabel] = useState(false);
    const [iconOnly, setIconOnly] = useState(true);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <Switch
          isSelected={withLabel}
          onChange={setWithLabel}
          aria-label="HeroUI pilot switch with visible label"
        >
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>Surround Upmix</Label>
          </Switch.Content>
        </Switch>
        <Switch
          isSelected={iconOnly}
          onChange={setIconOnly}
          aria-label="HeroUI pilot switch without visible label"
        >
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
        <Switch isSelected isDisabled aria-label="Disabled pilot switch">
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
            <Label>Disabled</Label>
          </Switch.Content>
        </Switch>
      </div>
    );
  },
};
