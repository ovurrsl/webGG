import { type ChannelGate, isWriteActionEnabled, translate } from "@webgg/core";
import type { ITransport } from "@webgg/transport";
import { useId, useState } from "react";
import {
  type RunnerResult,
  runAerox3BatteryTest,
  runAerox3DpiReadProbe,
  runAerox3FirmwareTest,
  runAerox3FlashSaveTest,
  runAerox3PollingWriteTest,
  runAerox3ProbeReadback,
  runAerox3RamDpiTest,
  runAerox5BatteryTest,
  runApexConnectionAndBattery,
  runApexLiveActuationTest,
  runApexOledRamTest,
  runApexReadSlot2AndBackup,
  runApexSlot5NoOpFlashTest,
  runDualSenseBlockedResetTest,
  runDualSenseIdentityTest,
  runDualSenseLightbarTest,
  runDualSenseNvsCalibrationTest,
  runDualSenseRumblePulseTest,
  runDualSenseTriggerWeaponTest,
  runDualSenseUsbStatusTest,
  runNovaProStatusTest,
  runNovaProVolumeTest,
  runSenseiRivalBatteryTest,
  runSenseiRivalDpiAndPerfReadTest,
  runSenseiRivalIdentityTest,
  runSenseiRivalLiveRamDpiTest,
  runSenseiRivalSensorAndPowerReadTest,
} from "../lab/phase0-runners.js";
import { useLabStore } from "../store/lab-store.js";

export function GuidedTestBench() {
  const locale = useLabStore((s) => s.locale);
  const flags = useLabStore((s) => s.flags);
  const setFlag = useLabStore((s) => s.setFlag);
  const logicalDevices = useLabStore((s) => s.logicalDevices);
  const recordPacket = useLabStore((s) => s.recordPacket);
  const reloadStoreViews = useLabStore((s) => s.reloadStoreViews);
  const getChannelGate = useLabStore((s) => s.getChannelGate);
  const getLocalStore = useLabStore((s) => s.getLocalStore);

  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<{
    readonly text: string;
    readonly ok: boolean;
  } | null>(null);
  const unlockId = useId();
  const aeroxWriteId = useId();
  const senseiRivalWriteId = useId();
  const apexRamWriteId = useId();
  const apexFlashNoOpId = useId();
  const dsNvsWriteId = useId();

  const findTransport = (family: string): ITransport | null => {
    const dev = logicalDevices.find((d) => d.logicalId === family);
    return dev ? dev.activeTransport : null;
  };

  const aerox3 = findTransport("mouse-aerox3-gen2");
  const senseiRival = findTransport("mouse-sensei-pro") ?? findTransport("mouse-rival-pro");
  const apexGen3 = findTransport("keyboard-apex-pro-gen3");
  const aerox5 = findTransport("mouse-aerox5-wireless");
  const novaPro = findTransport("headset-nova-pro");
  const dualsense = findTransport("controller-dualsense");

  const canRunAerox3Write =
    aerox3 !== null && isWriteActionEnabled(flags, "aerox3ExperimentalWrites");
  const canRunSenseiRivalWrite =
    senseiRival !== null && isWriteActionEnabled(flags, "senseiRivalProWrites");
  const canRunApexRamWrite = apexGen3 !== null && isWriteActionEnabled(flags, "apexGen3RamWrites");
  const canRunApexFlashNoOp =
    apexGen3 !== null && isWriteActionEnabled(flags, "apexGen3FlashNoOpWrite");
  const canRunDualSenseNvs =
    dualsense !== null && isWriteActionEnabled(flags, "dualsenseNvsCalibration");

  const runAction = async (
    transport: ITransport | null,
    label: string,
    fn: (t: ITransport, gate: ChannelGate) => Promise<RunnerResult>,
  ) => {
    if (!transport || busy) return;
    const gate = getChannelGate(transport.id);
    if (!gate) return;
    setBusy(true);
    const localStore = getLocalStore();
    const s = transport.getSummary();
    const persistAuditSafe = async (entry: {
      category: "hid_rx" | "error";
      severity: "info" | "error";
      productId: number;
      summary: string;
      hexPayload?: string | null;
    }) => {
      try {
        await localStore.appendAuditEntry(entry);
        await reloadStoreViews();
      } catch (auditErr) {
        recordPacket({
          transportId: transport.id,
          channel: s.channel,
          direction: "ERROR",
          reportId: s.output?.reportId ?? 0,
          text: `Audit log write failed: ${auditErr instanceof Error ? auditErr.message : String(auditErr)}`,
        });
      }
    };
    try {
      const result = await fn(transport, gate);
      setLastResult({ text: result.summary, ok: result.ok });
      recordPacket({
        transportId: transport.id,
        channel: s.channel,
        direction: result.ok ? "INFO" : "ERROR",
        reportId: s.output?.reportId ?? 0,
        text: result.hex ? `${result.summary} | ${result.hex}` : result.summary,
      });
      await persistAuditSafe({
        category: result.ok ? "hid_rx" : "error",
        severity: result.ok ? "info" : "error",
        productId: s.productId,
        summary: result.summary,
        hexPayload: result.hex ?? null,
      });
    } catch (err) {
      const msg = `${label} ERROR: ${err instanceof Error ? err.message : String(err)}`;
      setLastResult({ text: msg, ok: false });
      recordPacket({
        transportId: transport.id,
        channel: s.channel,
        direction: "ERROR",
        reportId: s.output?.reportId ?? 0,
        text: msg,
      });
      await persistAuditSafe({
        category: "error",
        severity: "error",
        productId: s.productId,
        summary: msg,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--color-lab-ink)]">
          {translate(locale, "bench.title")}
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <input
              id={unlockId}
              type="checkbox"
              checked={flags.labWriteUnlock}
              onChange={(e) => setFlag("labWriteUnlock", e.target.checked)}
              className="accent-amber-400"
            />
            <label htmlFor={unlockId} className="font-semibold text-[var(--color-lab-warn)]">
              {translate(locale, "bench.writeLockLabel")}
            </label>
          </div>
          {flags.labWriteUnlock && (
            <>
              <div className="flex items-center gap-1.5">
                <input
                  id={aeroxWriteId}
                  type="checkbox"
                  checked={flags.aerox3ExperimentalWrites}
                  onChange={(e) => setFlag("aerox3ExperimentalWrites", e.target.checked)}
                />
                <label htmlFor={aeroxWriteId}>{translate(locale, "bench.flagAerox3Writes")}</label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id={senseiRivalWriteId}
                  type="checkbox"
                  checked={flags.senseiRivalProWrites}
                  onChange={(e) => setFlag("senseiRivalProWrites", e.target.checked)}
                />
                <label htmlFor={senseiRivalWriteId}>
                  {translate(locale, "bench.flagSenseiRivalWrites")}
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id={apexRamWriteId}
                  type="checkbox"
                  checked={flags.apexGen3RamWrites}
                  onChange={(e) => setFlag("apexGen3RamWrites", e.target.checked)}
                />
                <label htmlFor={apexRamWriteId}>
                  {translate(locale, "bench.flagApexRamWrites")}
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id={apexFlashNoOpId}
                  type="checkbox"
                  checked={flags.apexGen3FlashNoOpWrite}
                  onChange={(e) => setFlag("apexGen3FlashNoOpWrite", e.target.checked)}
                />
                <label htmlFor={apexFlashNoOpId}>
                  {translate(locale, "bench.flagApexFlashNoOp")}
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id={dsNvsWriteId}
                  type="checkbox"
                  checked={flags.dualsenseNvsCalibration}
                  onChange={(e) => setFlag("dualsenseNvsCalibration", e.target.checked)}
                />
                <label htmlFor={dsNvsWriteId}>
                  {locale === "tr"
                    ? "DualSense NVS Kalibrasyon (0x80–0x83)"
                    : "DualSense NVS Calibration (0x80–0x83)"}
                </label>
              </div>
            </>
          )}
        </div>
      </div>

      {!flags.labWriteUnlock && (
        <p className="text-xs text-[var(--color-lab-muted)]">
          {translate(locale, "bench.writeLockedHint")}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">{translate(locale, "bench.aerox3Title")}</h3>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!aerox3 || busy}
              onClick={() => void runAction(aerox3, "A3-01", runAerox3FirmwareTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox3Fw")}
            </button>
            <button
              type="button"
              disabled={!aerox3 || busy}
              onClick={() => void runAction(aerox3, "A3-02", runAerox3BatteryTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox3Battery")}
            </button>
            <button
              type="button"
              disabled={!aerox3 || busy}
              onClick={() =>
                void runAction(aerox3, "A3-03", (t, g) =>
                  runAerox3ProbeReadback(t, g, 0xab, "A3-03"),
                )
              }
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox3PollRead")}
            </button>
            <button
              type="button"
              disabled={!aerox3 || busy}
              onClick={() =>
                void runAction(aerox3, "A3-04", (t, g) =>
                  runAerox3ProbeReadback(t, g, 0xaa, "A3-04"),
                )
              }
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox3ButtonsRead")}
            </button>
            <button
              type="button"
              disabled={!aerox3 || busy}
              onClick={() => void runAction(aerox3, "A3-04b", runAerox3DpiReadProbe)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox3DpiRead")}
            </button>
            <button
              type="button"
              disabled={!canRunAerox3Write || busy}
              onClick={() => void runAction(aerox3, "A3-05", runAerox3RamDpiTest)}
              className="text-left text-xs rounded border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[var(--color-lab-warn)] disabled:opacity-40"
            >
              {translate(locale, "bench.aerox3DpiRam")}
            </button>
            <button
              type="button"
              disabled={!canRunAerox3Write || busy}
              onClick={() =>
                void runAction(aerox3, "A3-06", (t, g) =>
                  runAerox3PollingWriteTest(t, g, 1000, 1000, { verifyAndRestoreOriginal: true }),
                )
              }
              className="text-left text-xs rounded border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[var(--color-lab-warn)] disabled:opacity-40"
            >
              {translate(locale, "bench.aerox3PollWrite")}
            </button>
            <button
              type="button"
              disabled={!canRunAerox3Write || busy}
              onClick={() => void runAction(aerox3, "A3-07", runAerox3FlashSaveTest)}
              className="text-left text-xs rounded border border-red-500/40 bg-red-950/20 px-3 py-2 text-[var(--color-lab-danger)] disabled:opacity-40"
            >
              {translate(locale, "bench.aerox3FlashSave")}
            </button>
          </div>
        </div>

        <div className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">{translate(locale, "bench.apexTitle")}</h3>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!apexGen3 || busy}
              onClick={() => void runAction(apexGen3, "AP-01", runApexConnectionAndBattery)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.apexConnBat")}
            </button>
            <button
              type="button"
              disabled={!apexGen3 || busy}
              onClick={() =>
                void runAction(apexGen3, "AP-02", (t, g) =>
                  runApexReadSlot2AndBackup(t, g, getLocalStore()),
                )
              }
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.apexReadSlot2")}
            </button>
            <button
              type="button"
              disabled={!canRunApexRamWrite || busy}
              onClick={() => void runAction(apexGen3, "AP-04", runApexOledRamTest)}
              className="text-left text-xs rounded border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[var(--color-lab-warn)] disabled:opacity-40"
            >
              {translate(locale, "bench.apexOledRam")}
            </button>
            <button
              type="button"
              disabled={!canRunApexRamWrite || busy}
              onClick={() => void runAction(apexGen3, "AP-05", runApexLiveActuationTest)}
              className="text-left text-xs rounded border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[var(--color-lab-warn)] disabled:opacity-40"
            >
              {translate(locale, "bench.apexLiveActuation")}
            </button>
            <button
              type="button"
              disabled={!canRunApexFlashNoOp || busy}
              onClick={() =>
                void runAction(apexGen3, "AP-06", (t, g) =>
                  runApexSlot5NoOpFlashTest(t, g, getLocalStore()),
                )
              }
              className="text-left text-xs rounded border border-red-500/40 bg-red-950/20 px-3 py-2 text-[var(--color-lab-danger)] disabled:opacity-40"
            >
              {translate(locale, "bench.apexSlot5NoOp")}
            </button>
          </div>
        </div>

        <div className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">{translate(locale, "bench.wave2Title")}</h3>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!aerox5 || busy}
              onClick={() => void runAction(aerox5, "Aerox5", runAerox5BatteryTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.aerox5Battery")}
            </button>
            <button
              type="button"
              disabled={!novaPro || busy}
              onClick={() => void runAction(novaPro, "NovaPro-B0", runNovaProStatusTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.novaStatus")}
            </button>
            <button
              type="button"
              disabled={!novaPro || busy}
              onClick={() => void runAction(novaPro, "NovaPro-20", runNovaProVolumeTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.novaVolume")}
            </button>
          </div>
        </div>

        <div className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">
            {locale === "tr" ? "Sony DualSense (0x0CE6)" : "Sony DualSense (0x0CE6)"}
          </h3>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-01", runDualSenseIdentityTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-01 Feature Identity (0x05/0x20/0x09)
            </button>
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-02", runDualSenseUsbStatusTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-02 USB 0x80-&gt;0x81 NVS &amp; Serial
            </button>
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-03", runDualSenseLightbarTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-03 Lightbar Cyan + P1 LED
            </button>
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-04", runDualSenseTriggerWeaponTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-04 R2 Weapon Trigger (0x25)
            </button>
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-05", runDualSenseRumblePulseTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-05 250ms Rumble Pulse
            </button>
            <button
              type="button"
              disabled={!dualsense || busy}
              onClick={() => void runAction(dualsense, "DS-06", runDualSenseBlockedResetTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              DS-06 SafetyFirewall Block 0x80 [1,1]
            </button>
            <button
              type="button"
              disabled={!canRunDualSenseNvs || busy}
              onClick={() => void runAction(dualsense, "DS-07", runDualSenseNvsCalibrationTest)}
              className="text-left text-xs rounded border border-red-500/40 bg-red-950/20 px-3 py-2 text-[var(--color-lab-danger)] disabled:opacity-40"
            >
              DS-07 Stick Center RAM Cal (0x82)
            </button>
          </div>
        </div>

        <div className="rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface-alt)] p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">{translate(locale, "bench.senseiRivalTitle")}</h3>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!senseiRival || busy}
              onClick={() => void runAction(senseiRival, "SR-01", runSenseiRivalIdentityTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.senseiRivalIdentity")}
            </button>
            <button
              type="button"
              disabled={!senseiRival || busy}
              onClick={() => void runAction(senseiRival, "SR-02", runSenseiRivalBatteryTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.senseiRivalBattery")}
            </button>
            <button
              type="button"
              disabled={!senseiRival || busy}
              onClick={() => void runAction(senseiRival, "SR-03", runSenseiRivalDpiAndPerfReadTest)}
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.senseiRivalDpiPerfRead")}
            </button>
            <button
              type="button"
              disabled={!senseiRival || busy}
              onClick={() =>
                void runAction(senseiRival, "SR-04", runSenseiRivalSensorAndPowerReadTest)
              }
              className="text-left text-xs rounded border border-[var(--color-lab-border)] bg-[var(--color-lab-surface)] px-3 py-2 disabled:opacity-40 hover:border-[var(--color-lab-accent)]"
            >
              {translate(locale, "bench.senseiRivalSensorPowerRead")}
            </button>
            <button
              type="button"
              disabled={!canRunSenseiRivalWrite || busy}
              onClick={() => void runAction(senseiRival, "SR-05", runSenseiRivalLiveRamDpiTest)}
              className="text-left text-xs rounded border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-[var(--color-lab-warn)] disabled:opacity-40"
            >
              {translate(locale, "bench.senseiRivalRamDpiWrite")}
            </button>
          </div>
        </div>
      </div>

      {lastResult && (
        <div
          role={lastResult.ok ? "status" : "alert"}
          className={
            lastResult.ok
              ? "rounded border border-[var(--color-lab-border)] bg-slate-950/80 px-3 py-2 text-xs font-mono text-[var(--color-lab-ok)]"
              : "rounded border border-red-500/50 bg-red-950/30 px-3 py-2 text-xs font-mono text-[var(--color-lab-danger)]"
          }
        >
          {lastResult.text}
        </div>
      )}
    </section>
  );
}
