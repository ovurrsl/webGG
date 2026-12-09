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
      if (waiter.matcher(frame)) {
        waiter.resolve(frame);
        return;
      }
    }
    for (const listener of [...this.unsolicitedListeners]) {
      listener(frame);
    }
  }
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

  // Wireless sleep NACK pattern: [0xD2, 0xFF, ...] or [0x92, 0xFF, ...]
  if ((b0 === 0xd2 || b0 === 0x92) && b1 === 0xff) {
    return { kind: "sleeping" };
  }

  if (family === "mouse-aerox5-wireless") {
    // Aerox 5 Wireless: bit7 = charging flag, lower 7 bits = (level - 1) * 5
    const rawByte = b0 === 0xd2 || b0 === 0x92 ? b1 : b0;
    const isCharging = Boolean(rawByte & 0x80);
    const step = rawByte & 0x7f;
    const percent = Math.max(0, Math.min(100, (step - 1) * 5));
    return { kind: "ok", percent, rawStatus: rawByte, isCharging };
  }

  if (family === "mouse-aerox3-gen2") {
    // Aerox 3 Gen 2 spec: [status, level] where level is direct 0..100%; status undocumented
    const percent = Math.max(0, Math.min(100, b1));
    return { kind: "ok", percent, rawStatus: b0, isCharging: null };
  }

  return { kind: "invalid", reason: `Unsupported battery classifier for family "${family}".` };
}
