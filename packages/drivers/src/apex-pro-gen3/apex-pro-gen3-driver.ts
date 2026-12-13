import {
  type AsyncHardwareEvent,
  classifyBatteryReply,
  encodeTenthsMmToActuationPair,
  isApexWirelessSleepNackFrame,
  parseAsyncHardwareEvent,
  SCHEMA19_BLOCK_COUNT,
  SCHEMA19_BLOCK_SIZE,
  SCHEMA19_PROFILE_SIZE,
  validateSchema19Profile,
} from "@webgg/core";
import {
  type BatteryState,
  type DecodedSchema19Profile,
  DeviceSleepError,
  type DriverContext,
  type KeyboardDriverCapabilities,
  type RgbColor,
} from "../capabilities.js";
import { decodeSchema19Profile } from "./schema19-codec.js";

export class ApexProGen3Driver implements KeyboardDriverCapabilities {
  readonly family = "keyboard-apex-pro-gen3" as const;
  private readonly ctx: DriverContext;

  constructor(ctx: DriverContext) {
    this.ctx = ctx;
  }

  private isWireless(): boolean {
    return this.ctx.transport.getSummary().productId === 0x1644;
  }

  async readConnectionAndBattery(): Promise<BatteryState> {
    const wireless = this.isWireless();
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const batOpcode = wireless ? 0xd2 : 0x92;

    return this.ctx.gate.runExclusive(async (session) => {
      if (wireless) {
        const bcReply = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([0xbc]),
          expectedOpcode: 0xbc,
          timeoutMs: 2000,
          matcher: (frame) => {
            if (expectedId !== undefined && frame.reportId !== expectedId) return false;
            return frame.data[0] === 0xbc || isApexWirelessSleepNackFrame(frame, expectedId);
          },
        });
        if (isApexWirelessSleepNackFrame(bcReply, expectedId) || (bcReply.data[1] ?? 0) === 0x00) {
          return {
            connectionState: "connected_sleeping",
            percent: null,
            isCharging: false,
            rawStatus: bcReply.data[1] ?? 0x00,
            dockBatteryBars: null,
          };
        }
      }

      const batReply = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([batOpcode]),
        expectedOpcode: batOpcode,
        timeoutMs: 2000,
        matcher: (frame) => {
          if (expectedId !== undefined && frame.reportId !== expectedId) return false;
          if (wireless && isApexWirelessSleepNackFrame(frame, expectedId)) return true;
          return frame.data[0] === batOpcode;
        },
      });

      if (wireless && isApexWirelessSleepNackFrame(batReply, expectedId)) {
        return {
          connectionState: "connected_sleeping",
          percent: null,
          isCharging: false,
          rawStatus: batReply.data[1] ?? 0xff,
          dockBatteryBars: null,
        };
      }

      if ((batReply.data[1] ?? 0) === 0x00) {
        return {
          connectionState: "connected",
          percent: null,
          isCharging: false,
          rawStatus: 0x00,
          dockBatteryBars: null,
        };
      }

      const parsed = classifyBatteryReply(this.family, batReply.data);
      if (parsed.kind === "sleeping") {
        return {
          connectionState: "connected_sleeping",
          percent: null,
          isCharging: false,
          rawStatus: batReply.data[1] ?? 0xff,
          dockBatteryBars: null,
        };
      }
      if (parsed.kind === "invalid") {
        throw new Error(`Invalid Apex Pro Gen 3 battery frame: ${parsed.reason}`);
      }
      return {
        connectionState: "connected",
        percent: parsed.percent,
        isCharging: Boolean(parsed.isCharging),
        rawStatus: parsed.rawStatus,
        dockBatteryBars: null,
      };
    });
  }

  subscribeAsyncEvents(listener: (ev: AsyncHardwareEvent) => void): () => void {
    const target = this.ctx.asyncTransport;
    if (!target) return () => undefined;
    return target.onInputReport((frame) => {
      const ev = parseAsyncHardwareEvent(frame.data);
      if (ev) {
        listener(ev);
      }
    });
  }

  private async readSlotRaw(slot: number): Promise<Uint8Array> {
    if (slot < 1 || slot > 5) {
      throw new Error(`Invalid Apex Pro Gen 3 slot ${slot}; must be 1..5.`);
    }
    const wireless = this.isWireless();
    const namespace = wireless ? 0x01 : 0x03;
    const fileId = wireless ? 10 + slot : slot;
    const assembled = new Uint8Array(SCHEMA19_PROFILE_SIZE);

    return this.ctx.gate.runExclusive(async (session) => {
      for (let block = 0; block < SCHEMA19_BLOCK_COUNT; block++) {
        const offset = block * SCHEMA19_BLOCK_SIZE;
        const req = new Uint8Array(9);
        const view = new DataView(req.buffer);
        req[0] = 0x83;
        req[1] = namespace;
        req[2] = fileId;
        view.setUint16(3, SCHEMA19_BLOCK_SIZE, true);
        view.setUint32(5, offset, true);

        const ack = await session.sendAndAwait({
          reportType: "feature",
          payload: req,
          expectedOpcode: 0x83,
          timeoutMs: 5000,
          matcher: this.sleepAwareMatcher(0x83),
        });
        this.throwIfSleeping(ack);
        if (ack.data[1] !== 0x00) {
          throw new Error(
            `Slot ${slot} block ${block} read failed (status 0x${(ack.data[1] ?? 0).toString(16)}).`,
          );
        }

        const feat = await session.receiveFeature();
        let dataStart = 2;
        if (feat[0] === 0x00 && feat[1] === 0x83 && feat[2] === 0x00) {
          dataStart = 3;
        } else if (!(feat[0] === 0x83 && feat[1] === 0x00)) {
          throw new Error("Unexpected 0x83 feature header during slot read.");
        }
        if (feat.byteLength < dataStart + SCHEMA19_BLOCK_SIZE) {
          throw new Error(`Truncated 0x83 feature reply (${feat.byteLength} B).`);
        }
        assembled.set(feat.subarray(dataStart, dataStart + SCHEMA19_BLOCK_SIZE), offset);
      }
      return assembled;
    });
  }

  private sleepAwareMatcher(
    expectedOpcode: number,
  ): (frame: { readonly reportId: number; readonly data: Uint8Array }) => boolean {
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    return (frame) => {
      if (expectedId !== undefined && frame.reportId !== expectedId) return false;
      if (
        this.isWireless() &&
        isApexWirelessSleepNackFrame({ ...frame, timestampMs: 0 }, expectedId)
      )
        return true;
      return frame.data[0] === expectedOpcode;
    };
  }

  private throwIfSleeping(frame: { readonly reportId: number; readonly data: Uint8Array }): void {
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    if (
      this.isWireless() &&
      isApexWirelessSleepNackFrame({ ...frame, timestampMs: 0 }, expectedId)
    ) {
      throw new DeviceSleepError(this.family, "Apex Pro Gen 3 is sleeping.");
    }
  }

  async readSlotProfile(slot: number): Promise<DecodedSchema19Profile> {
    const raw = await this.readSlotRaw(slot);
    return decodeSchema19Profile(raw);
  }

  async activateSlot(slot: number): Promise<void> {
    if (slot < 1 || slot > 5) {
      throw new Error(`Invalid Apex Pro Gen 3 slot ${slot}; must be 1..5.`);
    }
    const wireless = this.isWireless();
    const selectOp = wireless ? 0x53 : 0x13;
    const persistOp = wireless ? 0x68 : 0x28;
    const zeroIdx = slot - 1;
    await this.ctx.gate.runExclusive(async (session) => {
      const a1 = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([selectOp, zeroIdx]),
        expectedOpcode: selectOp,
        timeoutMs: 3000,
        matcher: this.sleepAwareMatcher(selectOp),
      });
      this.throwIfSleeping(a1);
      if (a1.data[1] !== 0x00) {
        throw new Error(`Slot ${slot} activation failed.`);
      }
      const a2 = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([persistOp, 0x00]),
        expectedOpcode: persistOp,
        timeoutMs: 3000,
        matcher: this.sleepAwareMatcher(persistOp),
      });
      this.throwIfSleeping(a2);
      if (a2.data[1] !== 0x00) {
        throw new Error(`Slot ${slot} persist step failed.`);
      }
    });
  }

  private async sendLiveActuationLayer(
    layer: 0 | 1,
    updates: readonly { readonly hidUsage: number; readonly tenthsMm: number }[],
  ): Promise<void> {
    if (updates.length === 0) return;
    const op = this.isWireless() ? 0x6f : 0x2f;
    const payload = new Uint8Array(3 + updates.length * 3);
    payload[0] = op;
    payload[1] = layer;
    payload[2] = updates.length;
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      if (!u) continue;
      const pair = encodeTenthsMmToActuationPair(u.tenthsMm);
      payload[3 + i * 3] = u.hidUsage & 0xff;
      payload[3 + i * 3 + 1] = pair.actuationByte;
      payload[3 + i * 3 + 2] = pair.releaseByte;
    }
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const reply = await this.ctx.gate.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: op,
      timeoutMs: 3000,
      matcher: (frame) => {
        if (expectedId !== undefined && frame.reportId !== expectedId) return false;
        if (
          this.isWireless() &&
          isApexWirelessSleepNackFrame({ ...frame, timestampMs: 0 }, expectedId)
        )
          return true;
        return frame.data[0] === op;
      },
    });
    if (this.isWireless() && isApexWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(this.family, "Apex Pro Gen 3 is sleeping.");
    }
    if (reply.data[1] !== 0x00) {
      throw new Error(`Live actuation failed (status 0x${(reply.data[1] ?? 0).toString(16)}).`);
    }
  }

  async applyLiveActuation(
    updates: readonly { readonly hidUsage: number; readonly tenthsMm: number }[],
  ): Promise<void> {
    await this.sendLiveActuationLayer(0, updates);
  }

  async applyLiveSecondaryActuation(
    updates: readonly { readonly hidUsage: number; readonly tenthsMm: number }[],
  ): Promise<void> {
    await this.sendLiveActuationLayer(1, updates);
  }

  private createLiveMatcher(
    op: number,
    expectedId: number | undefined,
  ): (frame: { reportId: number; data: Uint8Array; timestampMs: number }) => boolean {
    const wireless = this.isWireless();
    return (frame) => {
      if (expectedId !== undefined && frame.reportId !== expectedId) return false;
      if (wireless && isApexWirelessSleepNackFrame(frame, expectedId)) return true;
      return frame.data[0] === op;
    };
  }

  private assertLiveAck(
    reply: { reportId: number; data: Uint8Array; timestampMs: number },
    expectedId: number | undefined,
    errorMessage: string,
  ): void {
    if (this.isWireless() && isApexWirelessSleepNackFrame(reply, expectedId)) {
      throw new DeviceSleepError(this.family, "Apex Pro Gen 3 is sleeping.");
    }
    if (reply.data[1] !== 0x00) {
      throw new Error(errorMessage);
    }
  }

  async applyLiveRapidTrigger(
    updates: readonly {
      readonly hidUsage: number;
      readonly enabled: boolean;
      readonly tenthsMm: number;
    }[],
  ): Promise<void> {
    if (updates.length === 0) return;
    const wireless = this.isWireless();
    const toggleOp = wireless ? 0x76 : 0x36;
    const sensOp = wireless ? 0x77 : 0x37;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;

    const togglePayload = new Uint8Array(2 + updates.length * 2);
    togglePayload[0] = toggleOp;
    togglePayload[1] = updates.length;
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      if (!u) continue;
      togglePayload[2 + i * 2] = u.hidUsage & 0xff;
      togglePayload[2 + i * 2 + 1] = u.enabled ? 1 : 0;
    }

    const enabledOnly = updates.filter((u) => u.enabled);
    await this.ctx.gate.runExclusive(async (session) => {
      const ackToggle = await session.sendAndAwait({
        reportType: "feature",
        payload: togglePayload,
        expectedOpcode: toggleOp,
        timeoutMs: 3000,
        matcher: this.createLiveMatcher(toggleOp, expectedId),
      });
      this.assertLiveAck(ackToggle, expectedId, "Live Rapid Trigger toggle failed.");
      if (enabledOnly.length > 0) {
        const sensPayload = new Uint8Array(2 + enabledOnly.length * 2);
        sensPayload[0] = sensOp;
        sensPayload[1] = enabledOnly.length;
        for (let i = 0; i < enabledOnly.length; i++) {
          const u = enabledOnly[i];
          if (!u) continue;
          sensPayload[2 + i * 2] = u.hidUsage & 0xff;
          sensPayload[2 + i * 2 + 1] = Math.max(1, Math.min(40, Math.round(u.tenthsMm)));
        }
        const ackSens = await session.sendAndAwait({
          reportType: "feature",
          payload: sensPayload,
          expectedOpcode: sensOp,
          timeoutMs: 3000,
          matcher: this.createLiveMatcher(sensOp, expectedId),
        });
        this.assertLiveAck(ackSens, expectedId, "Live Rapid Trigger sensitivity update failed.");
      }
    });
  }

  async applyLiveProtection(
    updates: readonly { readonly hidUsage: number; readonly enabled: boolean }[],
  ): Promise<void> {
    if (!this.isWireless() || updates.length === 0) return;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const payload = new Uint8Array(2 + updates.length * 2);
    payload[0] = 0x54;
    payload[1] = updates.length;
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      if (!u) continue;
      payload[2 + i * 2] = u.hidUsage & 0xff;
      payload[2 + i * 2 + 1] = u.enabled ? 1 : 0;
    }
    const ack = await this.ctx.gate.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: 0x54,
      timeoutMs: 3000,
      matcher: this.createLiveMatcher(0x54, expectedId),
    });
    this.assertLiveAck(ack, expectedId, "Live Protection update failed.");
  }

  async applyLiveRapidTap(
    enabled: boolean,
    pairs: readonly { readonly hidA: number; readonly hidB: number; readonly mode: number }[],
  ): Promise<void> {
    if (!this.isWireless()) return;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const capped = pairs.slice(0, 10);
    await this.ctx.gate.runExclusive(async (session) => {
      const ackEnable = await session.sendAndAwait({
        reportType: "output",
        payload: new Uint8Array([0x57, enabled ? 1 : 0]),
        expectedOpcode: 0x57,
        timeoutMs: 3000,
        matcher: this.createLiveMatcher(0x57, expectedId),
      });
      this.assertLiveAck(ackEnable, expectedId, "Live Rapid Tap enable/disable failed.");
      const pairsPayload = new Uint8Array(2 + capped.length * 6);
      pairsPayload[0] = 0x58;
      pairsPayload[1] = capped.length;
      for (let i = 0; i < capped.length; i++) {
        const p = capped[i];
        if (!p) continue;
        const off = 2 + i * 6;
        pairsPayload[off] = i;
        pairsPayload[off + 1] = p.hidA & 0xff;
        pairsPayload[off + 2] = p.hidB & 0xff;
        pairsPayload[off + 3] = p.mode & 0xff;
        pairsPayload[off + 4] = 0;
        pairsPayload[off + 5] = 0;
      }
      const ackPairs = await session.sendAndAwait({
        reportType: "output",
        payload: pairsPayload,
        expectedOpcode: 0x58,
        timeoutMs: 3000,
        matcher: this.createLiveMatcher(0x58, expectedId),
      });
      this.assertLiveAck(ackPairs, expectedId, "Live Rapid Tap pair write failed.");
    });
  }

  async applyTemporaryRgb(
    updates: readonly { readonly hidUsage: number; readonly color: RgbColor }[],
  ): Promise<void> {
    if (updates.length === 0) return;
    const op = this.isWireless() ? 0x61 : 0x21;
    const payload = new Uint8Array(2 + updates.length * 4);
    payload[0] = op;
    payload[1] = updates.length;
    for (let i = 0; i < updates.length; i++) {
      const u = updates[i];
      if (!u) continue;
      payload[2 + i * 4] = u.hidUsage & 0xff;
      payload[2 + i * 4 + 1] = u.color.r & 0xff;
      payload[2 + i * 4 + 2] = u.color.g & 0xff;
      payload[2 + i * 4 + 3] = u.color.b & 0xff;
    }
    await this.ctx.gate.sendNoReply({ reportType: "feature", payload });
    this.ctx.gate.markTemporaryRgbActive();
  }

  async releaseTemporaryRgb(): Promise<void> {
    const releaseOp = this.isWireless() ? 0x62 : 0x22;
    await this.ctx.gate.sendNoReply({
      reportType: "output",
      payload: new Uint8Array([releaseOp]),
    });
  }

  async drawTemporaryOled(bitmap640: Uint8Array): Promise<void> {
    if (bitmap640.byteLength !== 640) {
      throw new Error(`OLED bitmap must be exactly 640 bytes (got ${bitmap640.byteLength}).`);
    }
    const drawOp = this.isWireless() ? 0x4a : 0x0a;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const payload = new Uint8Array(641);
    payload[0] = drawOp;
    payload.set(bitmap640, 1);
    const ack = await this.ctx.gate.sendAndAwait({
      reportType: "feature",
      payload,
      expectedOpcode: drawOp,
      timeoutMs: 3000,
      matcher: this.createLiveMatcher(drawOp, expectedId),
    });
    this.assertLiveAck(ack, expectedId, "Temporary OLED draw rejected.");
  }

  async restoreOled(): Promise<void> {
    const restoreOp = this.isWireless() ? 0x4b : 0x0b;
    const expectedId = this.ctx.transport.getSummary().input?.reportId;
    const ack = await this.ctx.gate.sendAndAwait({
      reportType: "feature",
      payload: new Uint8Array([restoreOp]),
      expectedOpcode: restoreOp,
      timeoutMs: 3000,
      matcher: this.createLiveMatcher(restoreOp, expectedId),
    });
    this.assertLiveAck(ack, expectedId, "OLED restore rejected.");
  }

  async commitSlotFlash(
    slot: number,
    nextBlob: Uint8Array,
    backupNote = "Plan #2 Pre-Write Safety Backup",
  ): Promise<{ readonly backupId: string; readonly sha256Hex: string }> {
    const check = validateSchema19Profile(nextBlob);
    if (!check.valid) {
      throw new Error(`Refusing invalid Schema 19 flash commit: ${check.reason}`);
    }
    if (slot < 1 || slot > 5) {
      throw new Error(`Invalid slot ${slot}; must be 1..5.`);
    }

    const baseline = await this.readSlotRaw(slot);
    const baselineCheck = validateSchema19Profile(baseline);
    if (!baselineCheck.valid) {
      throw new Error(
        `Aborted before erase — slot ${slot} baseline invalid: ${baselineCheck.reason}`,
      );
    }

    const summary = this.ctx.transport.getSummary();
    const backup = await this.ctx.localStore.saveProfileBackup({
      deviceFamily: this.family,
      productId: summary.productId,
      slot,
      blob: baseline,
      note: backupNote,
    });

    const wireless = this.isWireless();
    const validateOp = wireless ? 0xe6 : 0xa6;
    const slotZeroIdx = slot - 1;
    const targets: readonly { ns: number; fileId: number; eraseOp: number; writeOp: number }[] =
      wireless
        ? [
            { ns: 0x03, fileId: slot, eraseOp: 0x42, writeOp: 0x43 },
            { ns: 0x01, fileId: 10 + slot, eraseOp: 0x02, writeOp: 0x03 },
          ]
        : [{ ns: 0x03, fileId: slot, eraseOp: 0x02, writeOp: 0x03 }];

    await this.ctx.gate.runExclusive(async (session) => {
      for (const target of targets) {
        const eraseAck = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([target.eraseOp, target.ns, target.fileId]),
          expectedOpcode: target.eraseOp,
          timeoutMs: 5000,
          matcher: this.sleepAwareMatcher(target.eraseOp),
        });
        this.throwIfSleeping(eraseAck);
        if (eraseAck.data[1] !== 0x00) {
          throw new Error(`Erase stopped on ns=${target.ns}. Backup ID: ${backup.id}`);
        }

        for (let block = 0; block < SCHEMA19_BLOCK_COUNT; block++) {
          const offset = block * SCHEMA19_BLOCK_SIZE;
          const frame = new Uint8Array(9 + SCHEMA19_BLOCK_SIZE);
          const view = new DataView(frame.buffer);
          frame[0] = target.writeOp;
          frame[1] = target.ns;
          frame[2] = target.fileId;
          view.setUint16(3, SCHEMA19_BLOCK_SIZE, true);
          view.setUint32(5, offset, true);
          frame.set(nextBlob.subarray(offset, offset + SCHEMA19_BLOCK_SIZE), 9);

          const writeAck = await session.sendAndAwait({
            reportType: "feature",
            payload: frame,
            expectedOpcode: target.writeOp,
            timeoutMs: 5000,
            matcher: this.sleepAwareMatcher(target.writeOp),
          });
          this.throwIfSleeping(writeAck);
          if (writeAck.data[1] !== 0x00) {
            throw new Error(
              `Block ${block} write stopped (ns=${target.ns}). Backup ID: ${backup.id}`,
            );
          }
        }

        const valAck = await session.sendAndAwait({
          reportType: "output",
          payload: new Uint8Array([validateOp, slotZeroIdx]),
          expectedOpcode: validateOp,
          timeoutMs: 5000,
          matcher: this.sleepAwareMatcher(validateOp),
        });
        this.throwIfSleeping(valAck);
        if (valAck.data[1] !== 0x00) {
          throw new Error(`Slot validate failed (ns=${target.ns}). Backup ID: ${backup.id}`);
        }
      }
    });

    const readback = await this.readSlotRaw(slot);
    for (let i = 0; i < SCHEMA19_PROFILE_SIZE; i++) {
      if (readback[i] !== nextBlob[i]) {
        throw new Error(`Flash readback mismatch at byte ${i}. Backup ID: ${backup.id}`);
      }
    }

    await this.ctx.localStore.appendAuditEntry({
      category: "hid_tx",
      severity: "info",
      deviceFamily: this.family,
      productId: summary.productId,
      summary: `Apex Pro Gen 3 Slot ${slot} Flash committed & byte-verified (Backup ${backup.id.slice(0, 8)})`,
    });

    return { backupId: backup.id, sha256Hex: backup.sha256Hex };
  }
}
