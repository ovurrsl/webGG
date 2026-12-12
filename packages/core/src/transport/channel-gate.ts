import {
  detectDualSenseTransportFromSummary,
  type InputReportFrame,
  type ITransport,
  isDualSenseProductId,
} from "@webgg/transport";
import type { ReportKind, SafetyFirewall } from "../safety/safety-firewall.js";
import type { PacketDemuxer } from "./packet-demuxer.js";

export interface ChannelGateOptions {
  readonly minIntervalMs: number;
  readonly rgbReleaseOpcode?: number;
}

export interface SendCommandRequest {
  readonly reportType: ReportKind;
  readonly reportId?: number;
  readonly payload: Uint8Array;
  readonly settleDelayMs?: number;
}

export interface SendAndAwaitRequest extends SendCommandRequest {
  readonly expectedOpcode: number;
  readonly timeoutMs?: number;
  readonly matcher?: (frame: InputReportFrame) => boolean;
}

export interface ExclusiveChannelSession {
  sendNoReply(request: SendCommandRequest): Promise<void>;
  sendAndAwait(request: SendAndAwaitRequest): Promise<InputReportFrame>;
  receiveFeature(reportId?: number): Promise<Uint8Array>;
}

function monotonicNowMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ChannelGate {
  private readonly transport: ITransport;
  private readonly demuxer: PacketDemuxer;
  private readonly firewall: SafetyFirewall;
  private readonly minIntervalMs: number;
  private readonly rgbReleaseOpcode: number | undefined;

  private queue: Promise<unknown> = Promise.resolve();
  private lastCommandEndMs: number | null = null;
  private temporaryRgbActive = false;

  constructor(
    transport: ITransport,
    demuxer: PacketDemuxer,
    firewall: SafetyFirewall,
    options: ChannelGateOptions,
  ) {
    this.transport = transport;
    this.demuxer = demuxer;
    this.firewall = firewall;
    this.minIntervalMs = options.minIntervalMs;
    this.rgbReleaseOpcode = options.rgbReleaseOpcode;
  }

  markTemporaryRgbActive(): void {
    this.temporaryRgbActive = true;
  }

  /**
   * Run an exclusive multi-step transaction (e.g., 24-block profile read/write)
   * holding the channel gate so no background frame can interleave.
   * Use the provided `session` inside the callback to avoid re-entrant deadlocks.
   */
  runExclusive<T>(fn: (session: ExclusiveChannelSession) => Promise<T>): Promise<T> {
    let released = false;
    const assertActive = (): void => {
      if (released) {
        throw new Error("ExclusiveChannelSession has already been released.");
      }
    };
    const session: ExclusiveChannelSession = {
      sendNoReply: async (request) => {
        assertActive();
        return this.sendInternal(request);
      },
      sendAndAwait: async (request) => {
        assertActive();
        return this.sendAndAwaitInternal(request);
      },
      receiveFeature: async (reportId?: number) => {
        assertActive();
        return this.receiveFeatureInternal(reportId);
      },
    };
    const run = async (): Promise<T> => {
      try {
        return await fn(session);
      } finally {
        released = true;
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  sendNoReply(request: SendCommandRequest): Promise<void> {
    return this.runExclusive((session) => session.sendNoReply(request));
  }

  sendAndAwait(request: SendAndAwaitRequest): Promise<InputReportFrame> {
    return this.runExclusive((session) => session.sendAndAwait(request));
  }

  receiveFeature(reportId?: number): Promise<Uint8Array> {
    return this.runExclusive((session) => session.receiveFeature(reportId));
  }

  private async sendAndAwaitInternal(request: SendAndAwaitRequest): Promise<InputReportFrame> {
    const opcode = request.payload[0] ?? 0;
    // ALWAYS run SafetyFirewall BEFORE sending RGB release or touching hardware!
    this.assertFirewall(request.reportType, request.payload, request.reportId);
    await this.maybeReleaseTemporaryRgb(opcode);
    await this.enforcePacing();

    const expectedInputReportId = this.transport.getSummary().input?.reportId;
    const matcher =
      request.matcher ??
      ((frame) =>
        (expectedInputReportId === undefined || frame.reportId === expectedInputReportId) &&
        frame.data[0] === request.expectedOpcode);

    const armed = this.demuxer.arm({
      matcher,
      timeoutMs: request.timeoutMs ?? 5000,
      description: `opcode 0x${request.expectedOpcode.toString(16)}`,
    });
    // Prevent UnhandledPromiseRejection if armed.promise rejects while dispatchReport is in flight
    armed.promise.catch(() => undefined);

    try {
      await this.dispatchReport(request.reportType, request.payload, request.reportId);
      this.updateRgbStateAfterSend(request.reportType, opcode);
      const frame = await armed.promise;
      this.lastCommandEndMs = monotonicNowMs();
      if (request.settleDelayMs) {
        await sleep(request.settleDelayMs);
      }
      return frame;
    } catch (err) {
      armed.cancel();
      this.lastCommandEndMs = monotonicNowMs();
      throw err;
    }
  }

  private async sendInternal(request: SendCommandRequest): Promise<void> {
    const opcode = request.payload[0] ?? 0;
    this.assertFirewall(request.reportType, request.payload, request.reportId);
    await this.maybeReleaseTemporaryRgb(opcode);
    await this.enforcePacing();
    await this.dispatchReport(request.reportType, request.payload, request.reportId);
    this.updateRgbStateAfterSend(request.reportType, opcode);
    this.lastCommandEndMs = monotonicNowMs();
    if (request.settleDelayMs) {
      await sleep(request.settleDelayMs);
    }
  }

  private async receiveFeatureInternal(reportId?: number): Promise<Uint8Array> {
    try {
      const buffer = await this.transport.receiveFeature(reportId);
      this.lastCommandEndMs = monotonicNowMs();
      return buffer;
    } catch (err) {
      this.lastCommandEndMs = monotonicNowMs();
      throw err;
    }
  }

  private updateRgbStateAfterSend(reportType: ReportKind, opcode: number): void {
    if (this.rgbReleaseOpcode === undefined) return;
    const lightingOpcode = this.rgbReleaseOpcode === 0x62 ? 0x61 : 0x21;
    if (reportType === "feature" && opcode === lightingOpcode) {
      this.temporaryRgbActive = true;
    } else if (reportType === "output" && opcode === this.rgbReleaseOpcode) {
      this.temporaryRgbActive = false;
    }
  }

  private async maybeReleaseTemporaryRgb(nextOpcode: number): Promise<void> {
    if (!this.temporaryRgbActive || this.rgbReleaseOpcode === undefined) {
      return;
    }
    const lightingOpcode = this.rgbReleaseOpcode === 0x62 ? 0x61 : 0x21;
    if (nextOpcode === lightingOpcode || nextOpcode === this.rgbReleaseOpcode) {
      return;
    }
    const releasePayload = new Uint8Array([this.rgbReleaseOpcode]);
    this.assertFirewall("output", releasePayload);
    await this.enforcePacing();
    await this.transport.sendOutput(releasePayload);
    this.temporaryRgbActive = false;
    const waitMs = Math.max(31, this.minIntervalMs);
    await sleep(waitMs);
    this.lastCommandEndMs = monotonicNowMs();
  }

  private async enforcePacing(): Promise<void> {
    if (this.minIntervalMs <= 0 || this.lastCommandEndMs === null) return;
    const elapsed = monotonicNowMs() - this.lastCommandEndMs;
    const remaining = this.minIntervalMs - Math.max(0, elapsed);
    if (remaining > 0) {
      await sleep(remaining);
    }
  }

  private assertFirewall(
    reportType: ReportKind,
    payload: Uint8Array,
    explicitReportId?: number,
  ): void {
    const summary = this.transport.getSummary();
    const reportId =
      explicitReportId ??
      (reportType === "feature"
        ? (summary.feature?.reportId ?? 0)
        : (summary.output?.reportId ?? 0));
    const connectionMode = isDualSenseProductId(summary.productId)
      ? detectDualSenseTransportFromSummary(summary) === "bluetooth"
        ? "wireless"
        : "wired"
      : undefined;

    this.firewall.assertAllowed({
      vendorId: summary.vendorId,
      productId: summary.productId,
      reportId,
      reportType,
      payload,
      ...(connectionMode ? { connectionMode } : {}),
    });
  }

  private async dispatchReport(
    reportType: ReportKind,
    payload: Uint8Array,
    reportId?: number,
  ): Promise<void> {
    if (reportType === "feature") {
      await this.transport.sendFeature(payload, reportId);
    } else {
      await this.transport.sendOutput(payload, reportId);
    }
  }
}
