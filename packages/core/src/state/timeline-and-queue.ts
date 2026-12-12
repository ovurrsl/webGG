export const LOW_BATTERY_THRESHOLD_PERCENT = 15;

export function isLowBatteryWarning(percent: number | null, isCharging: boolean): boolean {
  if (percent === null || isCharging) return false;
  return percent >= 0 && percent < LOW_BATTERY_THRESHOLD_PERCENT;
}

export interface TimelineUndoEntry<T> {
  readonly id: string;
  readonly timestampUtc: string;
  readonly label: string;
  readonly snapshot: T;
}

export class TimelineUndoManager<T> {
  private readonly maxDepth: number;
  private entries: TimelineUndoEntry<T>[] = [];
  private cursorIndex = -1;

  constructor(maxDepth = 30) {
    this.maxDepth = Math.max(2, maxDepth);
  }

  recordChange(label: string, snapshot: T): TimelineUndoEntry<T> {
    if (this.cursorIndex < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursorIndex + 1);
    }
    const entry: TimelineUndoEntry<T> = {
      id: crypto.randomUUID(),
      timestampUtc: new Date().toISOString(),
      label,
      snapshot,
    };
    this.entries.push(entry);
    if (this.entries.length > this.maxDepth) {
      this.entries.shift();
    }
    this.cursorIndex = this.entries.length - 1;
    return entry;
  }

  canUndo(): boolean {
    return this.cursorIndex > 0;
  }

  undo(): TimelineUndoEntry<T> | null {
    if (!this.canUndo()) return null;
    this.cursorIndex -= 1;
    return this.entries[this.cursorIndex] ?? null;
  }

  getCurrent(): TimelineUndoEntry<T> | null {
    return this.cursorIndex >= 0 ? (this.entries[this.cursorIndex] ?? null) : null;
  }

  getHistory(): readonly TimelineUndoEntry<T>[] {
    return this.entries;
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }
}

export interface QueuedCommandItem {
  readonly id: string;
  readonly dedupeKey: string;
  readonly label: string;
  readonly isBarrier: boolean;
  readonly queuedAtUtc: string;
  readonly execute: () => Promise<void>;
}

export interface QueueFlushResult {
  readonly flushedCount: number;
  readonly remainingCount: number;
  readonly stillSleeping: boolean;
  readonly errorMessage: string | null;
}

/**
 * Buffers hardware writes when a 2.4 GHz wireless peripheral replies with sleep NACK
 * (`0x40 0xFF`, `BC=0x00`, or Gen 3 `0x40 0x0F`). Coalesces rapid non-barrier updates by `dedupeKey`.
 */
export class SleepCommandQueue {
  private queue: QueuedCommandItem[] = [];
  private flushInFlight: Promise<QueueFlushResult> | null = null;
  private readonly isSleepError: (err: unknown) => boolean;

  constructor(isSleepError: (err: unknown) => boolean = () => false) {
    this.isSleepError = isSleepError;
  }

  enqueue(
    dedupeKey: string,
    label: string,
    isBarrier: boolean,
    execute: () => Promise<void>,
  ): void {
    if (!isBarrier) {
      this.queue = this.queue.filter((item) => item.isBarrier || item.dedupeKey !== dedupeKey);
    }
    this.queue.push({
      id: crypto.randomUUID(),
      dedupeKey,
      label,
      isBarrier,
      queuedAtUtc: new Date().toISOString(),
      execute,
    });
  }

  getPendingCount(): number {
    return this.queue.length;
  }

  listPendingLabels(): readonly string[] {
    return this.queue.map((item) => item.label);
  }

  clear(): void {
    this.queue = [];
  }

  async flush(): Promise<QueueFlushResult> {
    if (this.flushInFlight) {
      return this.flushInFlight;
    }
    const run = this.flushInternal();
    this.flushInFlight = run;
    try {
      return await run;
    } finally {
      if (this.flushInFlight === run) {
        this.flushInFlight = null;
      }
    }
  }

  private async flushInternal(): Promise<QueueFlushResult> {
    let flushedCount = 0;
    while (this.queue.length > 0) {
      const head = this.queue[0];
      if (!head) break;
      try {
        await head.execute();
        this.queue.shift();
        flushedCount += 1;
      } catch (err: unknown) {
        if (this.isSleepError(err)) {
          return {
            flushedCount,
            remainingCount: this.queue.length,
            stillSleeping: true,
            errorMessage: null,
          };
        }
        return {
          flushedCount,
          remainingCount: this.queue.length,
          stillSleeping: false,
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    }
    return {
      flushedCount,
      remainingCount: 0,
      stillSleeping: false,
      errorMessage: null,
    };
  }
}
