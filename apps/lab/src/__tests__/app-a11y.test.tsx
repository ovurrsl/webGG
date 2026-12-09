import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../App.js";
import { useLabStore } from "../store/lab-store.js";

async function expectNoAxeViolations(container: HTMLElement): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      // jsdom does not compute visual layout/color contrast accurately
      "color-contrast": { enabled: false },
    },
  });
  expect(results.violations).toEqual([]);
}

describe("apps/lab Phase 0 UI, browser guard, write lock and accessibility", () => {
  beforeEach(() => {
    useLabStore.getState().resetForTest();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows clean Chromium warning with zero Demo Mode button when WebHID is unavailable (Karar 7/8)", async () => {
    const { container } = render(<App webHidSupportedOverride={false} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/WebHID Desteklemiyor/i);
    expect(screen.queryByRole("button", { name: /Demo|Simülatör/i })).toBeNull();

    await expectNoAxeViolations(container);
  });

  it("renders TR by default, toggles to EN cleanly, and exposes 3 separate channel buttons (Karar 1 & 4)", async () => {
    const { container } = render(<App webHidSupportedOverride={true} />);

    expect(document.documentElement.lang).toBe("tr");
    expect(screen.getByRole("button", { name: /0xFFC0/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /0xFFC1/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /0xFF00/i })).toBeTruthy();

    // Switch to English
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(
      /Phase 0 Hardware Verification Lab/i,
    );

    await expectNoAxeViolations(container);
  });

  it("keeps hardware write test actions locked in Read-Only mode until explicitly unlocked", () => {
    render(<App webHidSupportedOverride={true} />);

    const aeroxDpiBtn = screen.getByRole("button", { name: /A3-05/i }) as HTMLButtonElement;
    const apexOledBtn = screen.getByRole("button", { name: /AP-04/i }) as HTMLButtonElement;
    expect(aeroxDpiBtn.disabled).toBe(true);
    expect(apexOledBtn.disabled).toBe(true);

    // Toggle master write unlock
    const unlockCheckbox = screen.getByRole("checkbox", { name: /Lab Yazma Kilidini Aç/i });
    fireEvent.click(unlockCheckbox);

    // Write lock state reflects unlocked badge
    expect(screen.getByText(/Yazma Kilidi Açık/i)).toBeTruthy();
  });
});
