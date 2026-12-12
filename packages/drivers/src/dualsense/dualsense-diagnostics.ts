import type {
  DualSenseButtonsState,
  DualSenseCalibratedImu,
  DualSenseDeviceIdentity,
  DualSenseFirmwareInfo,
  DualSenseInputTelemetry,
  DualSenseTransportMode,
} from "./dualsense-protocol.js";

export type DualSenseOverclockHint = "idle" | "bt_125" | "usb_stock_250" | "usb_oc_500_1000";

export interface DualSensePollingSnapshot {
  readonly pollingRateHz: number;
  readonly avgIntervalMs: number;
  readonly minIntervalMs: number;
  readonly maxIntervalMs: number;
  readonly jitterMs: number;
  readonly totalFrames: number;
  readonly crcErrorCount: number;
  readonly overclockHint: DualSenseOverclockHint;
  readonly histogramBuckets: readonly number[];
}

export const EMPTY_DUALSENSE_POLLING_SNAPSHOT: DualSensePollingSnapshot = {
  pollingRateHz: 0,
  avgIntervalMs: 0,
  minIntervalMs: 0,
  maxIntervalMs: 0,
  jitterMs: 0,
  totalFrames: 0,
  crcErrorCount: 0,
  overclockHint: "idle",
  histogramBuckets: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

export class DualSensePollingTracker {
  private lastTimestampMs: number | null = null;
  private intervals: number[] = [];
  private totalFrames = 0;
  private crcErrorCount = 0;
  private lastMode: DualSenseTransportMode = "usb";

  reset(): void {
    this.lastTimestampMs = null;
    this.intervals = [];
    this.totalFrames = 0;
    this.crcErrorCount = 0;
  }

  ingest(
    timestampMs: number,
    crcValid: boolean | null,
    transportMode: DualSenseTransportMode,
  ): void {
    this.totalFrames += 1;
    this.lastMode = transportMode;
    if (crcValid === false) {
      this.crcErrorCount += 1;
    }
    if (this.lastTimestampMs !== null) {
      const dt = timestampMs - this.lastTimestampMs;
      if (dt > 0 && dt < 500) {
        this.intervals.push(dt);
        if (this.intervals.length > 250) {
          this.intervals.shift();
        }
      }
    }
    this.lastTimestampMs = timestampMs;
  }

  getSnapshot(): DualSensePollingSnapshot {
    if (this.intervals.length === 0) {
      return {
        ...EMPTY_DUALSENSE_POLLING_SNAPSHOT,
        totalFrames: this.totalFrames,
        crcErrorCount: this.crcErrorCount,
      };
    }

    const n = this.intervals.length;
    let sum = 0;
    let min = Number.POSITIVE_INFINITY;
    let max = 0;
    const buckets = new Array<number>(12).fill(0);

    for (let i = 0; i < n; i++) {
      const v = this.intervals[i] ?? 0;
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
      const bin = Math.max(0, Math.min(11, Math.floor(v)));
      buckets[bin] = (buckets[bin] ?? 0) + 1;
    }

    const avg = sum / n;
    let varSum = 0;
    for (let i = 0; i < n; i++) {
      const d = (this.intervals[i] ?? 0) - avg;
      varSum += d * d;
    }
    const sd = Math.sqrt(varSum / n);
    const hz = avg > 0 ? Math.round(1000 / avg) : 0;

    let hint: DualSenseOverclockHint = "usb_stock_250";
    if (this.lastMode === "bluetooth" || hz < 180) {
      hint = "bt_125";
    } else if (hz >= 420) {
      hint = "usb_oc_500_1000";
    }

    return {
      pollingRateHz: hz,
      avgIntervalMs: Number(avg.toFixed(2)),
      minIntervalMs: Number((Number.isFinite(min) ? min : 0).toFixed(2)),
      maxIntervalMs: Number(max.toFixed(2)),
      jitterMs: Number(sd.toFixed(2)),
      totalFrames: this.totalFrames,
      crcErrorCount: this.crcErrorCount,
      overclockHint: hint,
      histogramBuckets: buckets,
    };
  }
}

export interface DualSenseQuat {
  readonly w: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface DualSense3DOrientationSnapshot {
  readonly quat: DualSenseQuat;
  readonly pitchDeg: number;
  readonly yawDeg: number;
  readonly rollDeg: number;
  readonly gyroDriftRmsDegPerSec: number;
}

export class DualSenseImuOrientationTracker {
  private q: DualSenseQuat = { w: 1, x: 0, y: 0, z: 0 };
  private pitchDeg = 0;
  private yawDeg = 0;
  private rollDeg = 0;
  private stationaryMags: number[] = [];
  private lastSensorTimestamp: number | null = null;

  recenter(): void {
    this.q = { w: 1, x: 0, y: 0, z: 0 };
    this.pitchDeg = 0;
    this.yawDeg = 0;
    this.rollDeg = 0;
    this.lastSensorTimestamp = null;
  }

  update(
    imu: DualSenseCalibratedImu,
    dtSec: number,
    sensorTimestampRaw?: number,
  ): DualSense3DOrientationSnapshot {
    let resolvedDtSec = dtSec;
    if (sensorTimestampRaw !== undefined) {
      const nextTicks = sensorTimestampRaw >>> 0;
      if (this.lastSensorTimestamp !== null) {
        const deltaTicks = (nextTicks - this.lastSensorTimestamp) >>> 0;
        // DualSense IMU timestamp runs at 3 MHz (0.333333 µs per tick); accept 0..100 ms deltas
        if (deltaTicks > 0 && deltaTicks <= 300_000) {
          resolvedDtSec = deltaTicks / 3_000_000;
        }
      }
      this.lastSensorTimestamp = nextTicks;
    }
    const dt = Math.max(0.00025, Math.min(0.1, resolvedDtSec));
    const gx = imu.gyroDegPerSec.x;
    const gy = imu.gyroDegPerSec.y;
    const gz = imu.gyroDegPerSec.z;

    const gyroMag = Math.hypot(gx, gy, gz);
    if (gyroMag < 5) {
      this.stationaryMags.push(gyroMag);
      if (this.stationaryMags.length > 60) {
        this.stationaryMags.shift();
      }
    }

    // Integrate angular rate (complementary filter pulls pitch/roll gently toward accel gravity)
    const rawPitch = this.pitchDeg + gx * dt;
    const rawYaw = ((this.yawDeg + gy * dt + 540) % 360) - 180;
    const rawRoll = this.rollDeg + gz * dt;

    this.pitchDeg = Math.max(-89, Math.min(89, 0.96 * rawPitch + 0.04 * imu.tiltPitchDeg));
    this.yawDeg = rawYaw;
    this.rollDeg = Math.max(-180, Math.min(180, 0.96 * rawRoll + 0.04 * imu.tiltRollDeg));

    this.q = eulerDegToQuat(this.pitchDeg, this.yawDeg, this.rollDeg);

    let sumSq = 0;
    for (const v of this.stationaryMags) {
      sumSq += v * v;
    }
    const rms =
      this.stationaryMags.length > 0 ? Math.sqrt(sumSq / this.stationaryMags.length) : gyroMag;

    return {
      quat: this.q,
      pitchDeg: Number(this.pitchDeg.toFixed(1)),
      yawDeg: Number(this.yawDeg.toFixed(1)),
      rollDeg: Number(this.rollDeg.toFixed(1)),
      gyroDriftRmsDegPerSec: Number(rms.toFixed(2)),
    };
  }
}

export function eulerDegToQuat(pitchDeg: number, yawDeg: number, rollDeg: number): DualSenseQuat {
  const rad = Math.PI / 180;
  const cx = Math.cos((pitchDeg * rad) / 2);
  const sx = Math.sin((pitchDeg * rad) / 2);
  const cy = Math.cos((yawDeg * rad) / 2);
  const sy = Math.sin((yawDeg * rad) / 2);
  const cz = Math.cos((rollDeg * rad) / 2);
  const sz = Math.sin((rollDeg * rad) / 2);

  return {
    w: cx * cy * cz + sx * sy * sz,
    x: sx * cy * cz - cx * sy * sz,
    y: cx * sy * cz + sx * cy * sz,
    z: cx * cy * sz - sx * sy * cz,
  };
}

export interface ProjectedCubeEdge {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

const CUBE_VERTS: readonly (readonly [number, number, number])[] = [
  [-1, -0.35, -0.65],
  [1, -0.35, -0.65],
  [1, 0.35, -0.65],
  [-1, 0.35, -0.65],
  [-1, -0.35, 0.65],
  [1, -0.35, 0.65],
  [1, 0.35, 0.65],
  [-1, 0.35, 0.65],
];

const CUBE_EDGES: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

function rotateVecByQuat(
  v: readonly [number, number, number],
  q: DualSenseQuat,
): readonly [number, number, number] {
  const vx = v[0];
  const vy = v[1];
  const vz = v[2];
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;
  const ix = qw * vx + qy * vz - qz * vy;
  const iy = qw * vy + qz * vx - qx * vz;
  const iz = qw * vz + qx * vy - qy * vx;
  const iw = -qx * vx - qy * vy - qz * vz;
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

export function projectCubeVertices(
  quat: DualSenseQuat,
  centerX: number,
  centerY: number,
  scale: number,
): readonly ProjectedCubeEdge[] {
  const projected = CUBE_VERTS.map((v) => {
    const r = rotateVecByQuat(v, quat);
    const depth = 3.2 / (3.2 + r[2]);
    return {
      x: centerX + r[0] * scale * depth,
      y: centerY - r[1] * scale * depth,
    };
  });

  return CUBE_EDGES.map(([a, b]) => {
    const pa = projected[a] ?? { x: centerX, y: centerY };
    const pb = projected[b] ?? { x: centerX, y: centerY };
    return {
      x1: Number(pa.x.toFixed(1)),
      y1: Number(pa.y.toFixed(1)),
      x2: Number(pb.x.toFixed(1)),
      y2: Number(pb.y.toFixed(1)),
    };
  });
}

export type DualSenseTrackedButtonKey =
  | keyof DualSenseButtonsState
  | "dpadUp"
  | "dpadDown"
  | "dpadLeft"
  | "dpadRight";

export interface DualSenseButtonStats {
  readonly key: DualSenseTrackedButtonKey;
  readonly label: string;
  readonly pressed: boolean;
  readonly pressCount: number;
  readonly chatterCount: number;
  readonly lastIntervalMs: number | null;
}

const STANDARD_BUTTON_LIST: readonly {
  readonly key: DualSenseTrackedButtonKey;
  readonly label: string;
  readonly isEdge?: boolean;
}[] = [
  { key: "cross", label: "✕ Cross" },
  { key: "circle", label: "○ Circle" },
  { key: "square", label: "□ Square" },
  { key: "triangle", label: "△ Triangle" },
  { key: "dpadUp", label: "D-Up" },
  { key: "dpadDown", label: "D-Down" },
  { key: "dpadLeft", label: "D-Left" },
  { key: "dpadRight", label: "D-Right" },
  { key: "l1", label: "L1" },
  { key: "r1", label: "R1" },
  { key: "l2", label: "L2 Dig" },
  { key: "r2", label: "R2 Dig" },
  { key: "l3", label: "L3" },
  { key: "r3", label: "R3" },
  { key: "create", label: "Create" },
  { key: "options", label: "Options" },
  { key: "ps", label: "PS" },
  { key: "touchpad", label: "Touch" },
  { key: "mute", label: "Mute" },
  { key: "fnLeft", label: "Fn L", isEdge: true },
  { key: "fnRight", label: "Fn R", isEdge: true },
  { key: "paddleLeft", label: "LB Paddle", isEdge: true },
  { key: "paddleRight", label: "RB Paddle", isEdge: true },
];

export class DualSenseButtonMatrixTracker {
  private prevPressed = new Map<DualSenseTrackedButtonKey, boolean>();
  private lastRiseMs = new Map<DualSenseTrackedButtonKey, number>();
  private counts = new Map<DualSenseTrackedButtonKey, number>();
  private chatters = new Map<DualSenseTrackedButtonKey, number>();
  private lastIntervals = new Map<DualSenseTrackedButtonKey, number>();

  reset(): void {
    this.prevPressed.clear();
    this.lastRiseMs.clear();
    this.counts.clear();
    this.chatters.clear();
    this.lastIntervals.clear();
  }

  getSnapshot(includeEdge: boolean): readonly DualSenseButtonStats[] {
    const result: DualSenseButtonStats[] = [];
    for (const def of STANDARD_BUTTON_LIST) {
      if (def.isEdge && !includeEdge) continue;
      result.push({
        key: def.key,
        label: def.label,
        pressed: this.prevPressed.get(def.key) ?? false,
        pressCount: this.counts.get(def.key) ?? 0,
        chatterCount: this.chatters.get(def.key) ?? 0,
        lastIntervalMs: this.lastIntervals.get(def.key) ?? null,
      });
    }
    return result;
  }

  ingest(
    telemetry: DualSenseInputTelemetry,
    timestampMs: number,
    includeEdge: boolean,
  ): readonly DualSenseButtonStats[] {
    const stateMap: Record<DualSenseTrackedButtonKey, boolean> = {
      ...telemetry.buttons,
      fnLeft: Boolean(telemetry.buttons.fnLeft),
      fnRight: Boolean(telemetry.buttons.fnRight),
      paddleLeft: Boolean(telemetry.buttons.paddleLeft),
      paddleRight: Boolean(telemetry.buttons.paddleRight),
      dpadUp: telemetry.dpad === "n" || telemetry.dpad === "ne" || telemetry.dpad === "nw",
      dpadDown: telemetry.dpad === "s" || telemetry.dpad === "se" || telemetry.dpad === "sw",
      dpadLeft: telemetry.dpad === "w" || telemetry.dpad === "nw" || telemetry.dpad === "sw",
      dpadRight: telemetry.dpad === "e" || telemetry.dpad === "ne" || telemetry.dpad === "se",
    };

    const result: DualSenseButtonStats[] = [];
    for (const def of STANDARD_BUTTON_LIST) {
      if (def.isEdge && !includeEdge) continue;
      const pressed = stateMap[def.key];
      const wasPressed = this.prevPressed.get(def.key) ?? false;
      if (pressed && !wasPressed) {
        this.counts.set(def.key, (this.counts.get(def.key) ?? 0) + 1);
        const prevRise = this.lastRiseMs.get(def.key);
        if (prevRise !== undefined) {
          const interval = timestampMs - prevRise;
          this.lastIntervals.set(def.key, Math.round(interval));
          if (interval > 0 && interval < 35) {
            this.chatters.set(def.key, (this.chatters.get(def.key) ?? 0) + 1);
          }
        }
        this.lastRiseMs.set(def.key, timestampMs);
      }
      this.prevPressed.set(def.key, pressed);
      result.push({
        key: def.key,
        label: def.label,
        pressed,
        pressCount: this.counts.get(def.key) ?? 0,
        chatterCount: this.chatters.get(def.key) ?? 0,
        lastIntervalMs: this.lastIntervals.get(def.key) ?? null,
      });
    }
    return result;
  }
}

export interface DualSenseTouchPointSample {
  readonly x: number;
  readonly y: number;
}

export interface DualSenseTouchSnapshot {
  readonly trail0: readonly DualSenseTouchPointSample[];
  readonly trail1: readonly DualSenseTouchPointSample[];
  readonly gestureLabel: string;
}

export class DualSenseTouchGestureTracker {
  private trail0: DualSenseTouchPointSample[] = [];
  private trail1: DualSenseTouchPointSample[] = [];
  private fp0Start: DualSenseTouchPointSample | null = null;
  private fp0Last: DualSenseTouchPointSample | null = null;
  private wasFp0Active = false;
  private wasFp1Active = false;
  private lastTapMs = 0;
  private initialPinchDist: number | null = null;
  private gestureLabel = "Idle";

  reset(): void {
    this.trail0 = [];
    this.trail1 = [];
    this.fp0Start = null;
    this.fp0Last = null;
    this.wasFp0Active = false;
    this.wasFp1Active = false;
    this.initialPinchDist = null;
    this.gestureLabel = "Idle";
  }

  getSnapshot(): DualSenseTouchSnapshot {
    return {
      trail0: [...this.trail0],
      trail1: [...this.trail1],
      gestureLabel: this.gestureLabel,
    };
  }

  ingest(telemetry: DualSenseInputTelemetry, timestampMs: number): DualSenseTouchSnapshot {
    const [p0, p1] = telemetry.touchPoints;

    if (telemetry.buttons.touchpad) {
      this.gestureLabel = "Touchpad Click";
    }

    if (p0.active) {
      const pt = { x: p0.x, y: p0.y };
      this.trail0.push(pt);
      if (this.trail0.length > 36) this.trail0.shift();
      if (!this.wasFp0Active) {
        this.fp0Start = pt;
      }
      this.fp0Last = pt;
    } else if (this.wasFp0Active && this.fp0Start && this.fp0Last) {
      const dx = this.fp0Last.x - this.fp0Start.x;
      const dy = this.fp0Last.y - this.fp0Start.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 280) {
        if (Math.abs(dx) > Math.abs(dy)) {
          this.gestureLabel = dx > 0 ? "Swipe Right" : "Swipe Left";
        } else {
          this.gestureLabel = dy > 0 ? "Swipe Down" : "Swipe Up";
        }
      } else if (dist < 45) {
        if (this.wasFp1Active) {
          this.gestureLabel = "2-Finger Tap";
        } else if (timestampMs - this.lastTapMs < 350) {
          this.gestureLabel = "Double Tap";
        } else {
          this.gestureLabel = "Tap";
        }
        this.lastTapMs = timestampMs;
      }
      this.fp0Start = null;
      this.fp0Last = null;
    }

    if (p1.active) {
      this.trail1.push({ x: p1.x, y: p1.y });
      if (this.trail1.length > 36) this.trail1.shift();
    }

    if (p0.active && p1.active) {
      const dist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
      if (this.initialPinchDist === null) {
        this.initialPinchDist = dist;
      } else if (dist - this.initialPinchDist > 160) {
        this.gestureLabel = "Pinch Out";
      } else if (this.initialPinchDist - dist > 160) {
        this.gestureLabel = "Pinch In";
      }
    } else {
      this.initialPinchDist = null;
    }

    this.wasFp0Active = p0.active;
    this.wasFp1Active = p1.active;

    return {
      trail0: [...this.trail0],
      trail1: [...this.trail1],
      gestureLabel: this.gestureLabel,
    };
  }
}

export interface DualSenseAuthenticityResult {
  readonly status: "verified_authentic" | "partial_bt" | "suspect_clone";
  readonly score: number;
  readonly checks: readonly { readonly label: string; readonly passed: boolean }[];
}

export function evaluateDualSenseAuthenticity(
  identity: DualSenseDeviceIdentity | null,
  transportMode: DualSenseTransportMode,
): DualSenseAuthenticityResult {
  const fwOk = Boolean(identity?.firmware && identity.firmware.bdmRevision !== "unknown");
  const calOk = Boolean(identity?.calibration?.valid);
  const macOk = Boolean(
    identity?.bluetooth?.controllerMac && identity.bluetooth.controllerMac !== "00:00:00:00:00:00",
  );
  const serialOk = Boolean(identity?.serialNumber && identity.serialNumber.length >= 12);

  const checks = [
    { label: "Feature 0x20 Firmware / BDM", passed: fwOk },
    { label: "Feature 0x05 IMU Calibration", passed: calOk },
    { label: "Feature 0x09 BD-ADDR", passed: macOk },
    { label: "USB 0x80->0x81 Serial/PCBA", passed: serialOk },
  ];

  if (transportMode === "usb") {
    const passed = checks.filter((c) => c.passed).length;
    return {
      status: passed >= 4 ? "verified_authentic" : "suspect_clone",
      score: Math.round((passed / 4) * 100),
      checks,
    };
  }

  const btChecks = checks.slice(0, 3);
  const passed = btChecks.filter((c) => c.passed).length;
  return {
    status: passed >= 2 ? "partial_bt" : "suspect_clone",
    score: Math.round((passed / 3) * 100),
    checks,
  };
}

export interface DualSenseFirmwareCurrencyResult {
  readonly status: "up_to_date" | "update_available" | "unknown";
  readonly currentHex: string;
  readonly baselineHex: string;
  readonly currentNum: number;
}

const DUALSENSE_MULTI_DEVICE_BASELINE_FW = 0x0630;

export function assessDualSenseFirmwareCurrency(
  firmware: DualSenseFirmwareInfo | null | undefined,
): DualSenseFirmwareCurrencyResult {
  const baselineHex = "0x0630";
  if (!firmware) {
    return { status: "unknown", currentHex: "—", baselineHex, currentNum: 0 };
  }
  const num = Number.parseInt(firmware.updateVersionHex.replace(/^0x/i, ""), 16);
  if (!Number.isFinite(num) || num <= 0) {
    return {
      status: "unknown",
      currentHex: firmware.updateVersionHex,
      baselineHex,
      currentNum: 0,
    };
  }
  return {
    status: num >= DUALSENSE_MULTI_DEVICE_BASELINE_FW ? "up_to_date" : "update_available",
    currentHex: firmware.updateVersionHex,
    baselineHex,
    currentNum: num,
  };
}

export type DualSenseShortcutPresetTarget = "competitive" | "stream" | "chill" | "stealth";

export function evaluateDualSenseSceneShortcut(
  prev: DualSenseInputTelemetry | null,
  next: DualSenseInputTelemetry,
): DualSenseShortcutPresetTarget | null {
  if (!next.buttons.create) return null;
  if (prev?.buttons.create && prev.dpad === next.dpad) return null;
  switch (next.dpad) {
    case "n":
      return "competitive";
    case "e":
      return "stream";
    case "s":
      return "chill";
    case "w":
      return "stealth";
    default:
      return null;
  }
}

export type StickResponseCurveMode = "linear" | "exponential" | "s_curve";

export function applyStickResponseCurve(
  rawNorm: number,
  deadzone: number,
  curve: StickResponseCurveMode,
): number {
  const clampedDeadzone = Math.max(0, Math.min(0.45, deadzone));
  const absVal = Math.abs(rawNorm);
  if (absVal <= clampedDeadzone) return 0;
  const scaled = Math.min(1, (absVal - clampedDeadzone) / Math.max(0.01, 1 - clampedDeadzone));
  let curved = scaled;
  if (curve === "exponential") {
    curved = scaled ** 2.1;
  } else if (curve === "s_curve") {
    curved = scaled * scaled * (3 - 2 * scaled);
  }
  return Number((Math.sign(rawNorm) * curved).toFixed(4));
}
