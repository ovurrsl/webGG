import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Alert, Button, Card, Chip, Input, Label, Surface, Switch, TextArea } from "../index.js";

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

export const InputShowcase: StoryObj = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 320 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Label htmlFor="pilot-input-name">Device name</Label>
        <Input id="pilot-input-name" placeholder="Aerox 3 Wireless" />
      </div>
      <Input aria-label="Search devices" placeholder="Search (secondary)" variant="secondary" />
      <Input aria-label="Disabled input" placeholder="Disabled" disabled />
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Label htmlFor="pilot-notes">Profile notes</Label>
        <TextArea id="pilot-notes" placeholder="Notes for this onboard profile" rows={3} />
      </div>
    </div>
  ),
};

export const CardSurfaceShowcase: StoryObj = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 420 }}>
      <Card>
        <Card.Header>
          <Card.Title>Arctis Nova Pro Wireless</Card.Title>
          <Card.Description>Headset · 2.4 GHz receiver linked</Card.Description>
        </Card.Header>
        <Card.Content>Splitter and Sonar routing live here.</Card.Content>
        <Card.Footer>Default card variant</Card.Footer>
      </Card>
      <Surface variant="secondary">
        <p>Secondary surface (bg-surface-secondary)</p>
      </Surface>
      <Surface variant="tertiary">
        <p>Tertiary surface (bg-surface-tertiary)</p>
      </Surface>
    </div>
  ),
};

export const AlertShowcase: StoryObj = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 520 }}>
      <Alert status="accent">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Update available</Alert.Title>
          <Alert.Description>Refresh to get the latest firmware notes.</Alert.Description>
        </Alert.Content>
      </Alert>
      <Alert status="success">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Profile saved</Alert.Title>
        </Alert.Content>
      </Alert>
      <Alert status="warning">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Low battery</Alert.Title>
          <Alert.Description>Plug in the mouse to keep playing.</Alert.Description>
        </Alert.Content>
      </Alert>
      <Alert status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Unable to connect to device</Alert.Title>
          <Alert.Description>Check the receiver and try again.</Alert.Description>
        </Alert.Content>
      </Alert>
    </div>
  ),
};
