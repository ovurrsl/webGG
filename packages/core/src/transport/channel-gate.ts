import type { InputReportFrame, ITransport } from "@webgg/transport";
import type { ReportKind, SafetyFirewall } from "../safety/safety-firewall.js";
import type { PacketDemuxer } from "./packet-demuxer.js";

export interface ChannelGateOptions {
  readonly minIntervalMs: number;
  readonly rgbReleaseOpcode?: number;
}

export interface SendCommandRequest {
  readonly reportType: ReportKind;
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
  private lastCommandEndMs = 0;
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
    const session: ExclusiveChannelSession = {
      sendNoReply: (request) => this.sendInternal(request),
      sendAndAwait: (request) => this.sendAndAwaitInternal(request),
    };
    const next = this.queue.then(
      () => fn(session),
      () => fn(session),
    );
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

  private async sendAndAwaitInternal(request: SendAndAwaitRequest): Promise<InputReportFrame> {
    await this.maybeReleaseTemporaryRgb(request.payload[0] ?? 0);
    await this.enforcePacing();
    this.assertFirewall(request.reportType, request.payload);

    const matcher = request.matcher ?? ((frame) => frame.data[0] === request.expectedOpcode);
    const armed = this.demuxer.arm({
      matcher,
      timeoutMs: request.timeoutMs ?? 5000,
      description: `opcode 0x${request.expectedOpcode.toString(16)}`,
    });

    try {
      await this.dispatchReport(request.reportType, request.payload);
      const frame = await armed.promise;
      this.lastCommandEndMs = Date.now();
      if (request.settleDelayMs) {
        await sleep(request.settleDelayMs);
      }
      return frame;
    } catch (err) {
      armed.cancel();
      this.lastCommandEndMs = Date.now();
      throw err;
    }
  }

  private async sendInternal(request: SendCommandRequest): Promise<void> {
    await this.maybeReleaseTemporaryRgb(request.payload[0] ?? 0);
    await this.enforcePacing();
    this.assertFirewall(request.reportType, request.payload);
    await this.dispatchReport(request.reportType, request.payload);
    this.lastCommandEndMs = Date.now();
    if (request.settleDelayMs) {
      await sleep(request.settleDelayMs);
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
    await this.transport.sendOutput(releasePayload);
    this.temporaryRgbActive = false;
    const waitMs = Math.max(31, this.minIntervalMs);
    await sleep(waitMs);
    this.lastCommandEndMs = Date.now();
  }

  private async enforcePacing(): Promise<void> {
    if (this.minIntervalMs <= 0 || this.lastCommandEndMs === 0) return;
    const elapsed = Date.now() - this.lastCommandEndMs;
    if (elapsed < this.minIntervalMs) {
      await sleep(this.minIntervalMs - elapsed);
    }
  }

  private assertFirewall(reportType: ReportKind, payload: Uint8Array): void {
    const summary = this.transport.getSummary();
    const reportId =
      reportType === "feature" ? (summary.feature?.reportId ?? 0) : (summary.output?.reportId ?? 0);

    this.firewall.assertAllowed({
      productId: summary.productId,
      reportId,
      reportType,
      payload,
    });
  }

  private async dispatchReport(reportType: ReportKind, payload: Uint8Array): Promise<void> {
    if (reportType === "feature") {
      await this.transport.sendFeature(payload);
    } else {
      await this.transport.sendOutput(payload);
    }
  }
}
