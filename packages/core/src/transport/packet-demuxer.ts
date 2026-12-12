import type { InputReportFrame, ITransport } from "@webgg/transport";
import type { DeviceFamilyId } from "../registry/device-catalog.js";

export type BatteryClassification =
  | { readonly kind: "sleeping" }
  | {
      readonly kind: "ok";
      readonly percent: number;
      readonly rawStatus: number;
      readonly isCharging: boolean | null;
    }
  | { readonly kind: "invalid"; readonly reason: string };

export interface PendingMatchOptions {
  readonly matcher: (frame: InputReportFrame) => boolean;
  readonly timeoutMs: number;
  readonly description?: string;
}

interface Waiter {
  readonly matcher: (frame: InputReportFrame) => boolean;
  readonly resolve: (frame: InputReportFrame) => void;
  readonly reject: (error: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

export class PacketDemuxer {
  private readonly waiters = new Set<Waiter>();
  private readonly unsolicitedListeners = new Set<(frame: InputReportFrame) => void>();
  private readonly unsubscribe: () => void;

  constructor(transport: ITransport) {
    this.unsubscribe = transport.onInputReport((frame) => this.dispatch(frame));
  }

  /**
   * Arm a matcher BEFORE calling sendOutput/sendFeature so fast replies are never missed.
   */
  arm(options: PendingMatchOptions): { promise: Promise<InputReportFrame>; cancel: () => void } {
    let waiterRef: Waiter | null = null;

    const promise = new Promise<InputReportFrame>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (waiterRef) this.waiters.delete(waiterRef);
        reject(
          new Error(
            `HID reply timeout after ${options.timeoutMs}ms${options.description ? ` (${options.description})` : ""}.`,
          ),
        );
      }, options.timeoutMs);

      waiterRef = {
        matcher: options.matcher,
        resolve: (frame) => {
          clearTimeout(timer);
          if (waiterRef) this.waiters.delete(waiterRef);
          resolve(frame);
        },
        reject: (err) => {
          clearTimeout(timer);
          if (waiterRef) this.waiters.delete(waiterRef);
          reject(err);
        },
        timer,
      };

      this.waiters.add(waiterRef);
    });

    const cancel = (): void => {
      if (waiterRef) {
        clearTimeout(waiterRef.timer);
        this.waiters.delete(waiterRef);
        waiterRef.reject(new Error("HID reply wait cancelled."));
        waiterRef = null;
      }
    };

    return { promise, cancel };
  }

  onUnsolicited(listener: (frame: InputReportFrame) => void): () => void {
    this.unsolicitedListeners.add(listener);
    return () => {
      this.unsolicitedListeners.delete(listener);
    };
  }

  dispose(): void {
    this.unsubscribe();
    for (const waiter of [...this.waiters]) {
      waiter.reject(new Error("PacketDemuxer disposed."));
    }
    this.waiters.clear();
    this.unsolicitedListeners.clear();
  }

  private dispatch(frame: InputReportFrame): void {
    for (const waiter of [...this.waiters]) {
      let matched = false;
      try {
        matched = waiter.matcher(frame);
      } catch (err) {
        waiter.reject(err instanceof Error ? err : new Error(String(err)));
        continue;
      }
      if (matched) {
        waiter.resolve(frame);
        return;
      }
    }
    for (const listener of [...this.unsolicitedListeners]) {
      listener(frame);
    }
  }
}

export function isWirelessSleepNackFrame(
  frame: InputReportFrame,
  expectedInputReportId?: number,
): boolean {
  if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
    return false;
  }
  return frame.data.byteLength >= 2 && frame.data[0] === 0x40 && frame.data[1] === 0xff;
}

export function isApexWirelessSleepNackFrame(
  frame: InputReportFrame,
  expectedInputReportId?: number,
): boolean {
  if (expectedInputReportId !== undefined && frame.reportId !== expectedInputReportId) {
    return false;
  }
  return (
    frame.data.byteLength >= 2 &&
    frame.data[0] === 0x40 &&
    (frame.data[1] === 0x0f || frame.data[1] === 0xff)
  );
}

export function classifyBatteryReply(
  family: DeviceFamilyId,
  data: Uint8Array,
): BatteryClassification {
  if (data.byteLength < 2) {
    return { kind: "invalid", reason: "Battery response shorter than 2 bytes." };
  }
  const b0 = data[0] ?? 0;
  const b1 = data[1] ?? 0;
  const b2 = data[2] ?? 0;

  // Never misinterpret 0xFF wireless sleep NACK as 100% battery regardless of byte 0 prefix
  if (b0 === 0xff || b1 === 0xff) {
    return { kind: "sleeping" };
  }

  if (family === "keyboard-apex-pro-gen3") {
    if (b0 === 0x40 && (b1 === 0x0f || b1 === 0xff)) {
      return { kind: "sleeping" };
    }
    const rawByte = b0 === 0xd2 || b0 === 0x92 ? b1 : b0;
    if (rawByte === 0xff) {
      return { kind: "sleeping" };
    }
    const isCharging = Boolean(rawByte & 0x80);
    const step = rawByte & 0x7f;
    if (step === 0) {
      return { kind: "invalid", reason: "Apex Pro Gen 3 battery step 0 (unreported)" };
    }
    if (step < 1 || step > 21) {
      return {
        kind: "invalid",
        reason: `Apex Pro Gen 3 battery step out of range (raw=0x${rawByte.toString(16)}, step=${step}).`,
      };
    }
    const percent = Math.min(100, (step - 1) * 5);
    return { kind: "ok", percent, rawStatus: rawByte, isCharging };
  }

  if (family === "mouse-aerox5-wireless") {
    const rawByte = b0 === 0xd2 || b0 === 0x92 ? b1 : b0;
    if (rawByte === 0xff) {
      return { kind: "sleeping" };
    }
    const isCharging = Boolean(rawByte & 0x80);
    const step = rawByte & 0x7f;
    if (step < 1 || step > 21) {
      return {
        kind: "invalid",
        reason: `Aerox 5 battery step out of range (raw=0x${rawByte.toString(16)}, step=${step}).`,
      };
    }
    const percent = (step - 1) * 5;
    return { kind: "ok", percent, rawStatus: rawByte, isCharging };
  }

  if (family === "mouse-aerox3-gen2") {
    // Handle both echoed [0xD2/0x92, status, level] and un-echoed [status, level]
    const echoed = (b0 === 0xd2 || b0 === 0x92) && data.byteLength >= 3;
    const rawStatus = echoed ? b1 : b0;
    const rawLevel = echoed ? b2 : b1;
    if (rawStatus === 0xff || rawLevel === 0xff) {
      return { kind: "sleeping" };
    }
    const level = rawLevel > 100 && (rawLevel & 0x7f) <= 100 ? rawLevel & 0x7f : rawLevel;
    if (level > 100) {
      return {
        kind: "invalid",
        reason: `Aerox 3 Gen 2 battery byte out of 0..100 range (level=${rawLevel}, status=0x${rawStatus.toString(16)}).`,
      };
    }
    const isCharging = rawStatus === 0x01 || Boolean(rawStatus & 0x80) || Boolean(rawLevel & 0x80);
    return { kind: "ok", percent: level, rawStatus, isCharging };
  }

  return { kind: "invalid", reason: `Unsupported battery classifier for family "${family}".` };
}
