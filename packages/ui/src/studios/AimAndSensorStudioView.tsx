import { type Locale, translate } from "@webgg/core";
import type { DualSenseCalibrationData, DualSenseInputTelemetry } from "@webgg/drivers";
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  Crosshair,
  Gauge,
  Mouse,
  Play,
  RotateCcw,
  Square,
  Target,
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { DualSenseGyroAimArena } from "../hardware/DualSenseGyroAimArena.js";
import { GlassBandHeader, StatusPill } from "../primitives/Primitives.js";
import { Button, Card, Chip, Input, Label, Surface } from "../primitives/ui-kit.js";

export interface AimGamePreset {
  readonly id: string;
  readonly name: string;
  readonly yaw: number;
  readonly genre: string;
}

export const AIM_66_GAMES: readonly AimGamePreset[] = [
  { id: "valorant", name: "Valorant", yaw: 0.07, genre: "Tactical" },
  { id: "cs2", name: "Counter-Strike 2", yaw: 0.022, genre: "Tactical" },
  { id: "apex", name: "Apex Legends", yaw: 0.022, genre: "Battle Royale" },
  { id: "ow2", name: "Overwatch 2", yaw: 0.0066, genre: "Hero Shooter" },
  { id: "cod_warzone", name: "Call of Duty: Warzone", yaw: 0.0066, genre: "Battle Royale" },
  { id: "cod_bo6", name: "Call of Duty: Black Ops 6", yaw: 0.0066, genre: "Arena" },
  { id: "fortnite", name: "Fortnite", yaw: 0.005555, genre: "Battle Royale" },
  { id: "r6_siege", name: "Rainbow Six Siege", yaw: 0.005729, genre: "Tactical" },
  { id: "pubg", name: "PUBG: Battlegrounds", yaw: 0.007, genre: "Battle Royale" },
  { id: "destiny2", name: "Destiny 2", yaw: 0.0066, genre: "Looter Shooter" },
  { id: "halo_infinite", name: "Halo Infinite", yaw: 0.022, genre: "Arena" },
  { id: "bf2042", name: "Battlefield 2042", yaw: 0.014, genre: "Large-Scale" },
  { id: "bf_v", name: "Battlefield 1 / V", yaw: 0.014, genre: "Large-Scale" },
  { id: "titanfall2", name: "Titanfall 2", yaw: 0.022, genre: "Movement" },
  { id: "quake_champions", name: "Quake Champions", yaw: 0.022, genre: "Arena" },
  { id: "tf2", name: "Team Fortress 2", yaw: 0.022, genre: "Hero Shooter" },
  { id: "paladins", name: "Paladins", yaw: 0.011, genre: "Hero Shooter" },
  { id: "marvel_rivals", name: "Marvel Rivals", yaw: 0.00875, genre: "Hero Shooter" },
  { id: "the_finals", name: "THE FINALS", yaw: 0.0044, genre: "Arena" },
  { id: "deadlock", name: "Deadlock", yaw: 0.022, genre: "MOBA Shooter" },
  { id: "tarkov", name: "Escape from Tarkov", yaw: 0.015, genre: "Extraction" },
  { id: "hunt_showdown", name: "Hunt: Showdown 1896", yaw: 0.024, genre: "Extraction" },
  { id: "insurgency", name: "Insurgency: Sandstorm", yaw: 0.022, genre: "Tactical" },
  { id: "hell_let_loose", name: "Hell Let Loose", yaw: 0.018, genre: "Tactical" },
  { id: "squad", name: "Squad", yaw: 0.02, genre: "Tactical" },
  { id: "arma3", name: "Arma 3", yaw: 0.025, genre: "Mil-Sim" },
  { id: "dayz", name: "DayZ", yaw: 0.028, genre: "Survival" },
  { id: "rust", name: "Rust", yaw: 0.05625, genre: "Survival" },
  { id: "splitgate2", name: "Splitgate 2", yaw: 0.012, genre: "Arena" },
  { id: "xdefiant", name: "XDefiant", yaw: 0.01, genre: "Arena" },
  { id: "doom_eternal", name: "DOOM Eternal", yaw: 0.022, genre: "Movement" },
  { id: "ultrakill", name: "ULTRAKILL", yaw: 0.022, genre: "Movement" },
  { id: "krunker", name: "Krunker.io", yaw: 0.068, genre: "Browser FPS" },
  { id: "aimlabs", name: "Aimlabs", yaw: 0.05, genre: "Trainer" },
  { id: "kovaaks", name: "KovaaK's", yaw: 0.022, genre: "Trainer" },
  { id: "osu", name: "osu! (3D Raw)", yaw: 0.04, genre: "Rhythm" },
  { id: "minecraft", name: "Minecraft", yaw: 0.036, genre: "Sandbox" },
  { id: "cyberpunk2077", name: "Cyberpunk 2077", yaw: 0.018, genre: "RPG" },
  { id: "farcry6", name: "Far Cry 6", yaw: 0.012, genre: "Action" },
  { id: "borderlands3", name: "Borderlands 3", yaw: 0.011, genre: "Looter Shooter" },
  { id: "payday3", name: "PAYDAY 3", yaw: 0.015, genre: "Co-op" },
  { id: "ready_or_not", name: "Ready or Not", yaw: 0.022, genre: "Tactical" },
  { id: "gray_zone", name: "Gray Zone Warfare", yaw: 0.016, genre: "Extraction" },
  { id: "delta_force", name: "Delta Force", yaw: 0.0085, genre: "Extraction" },
  { id: "arena_breakout", name: "Arena Breakout: Infinite", yaw: 0.012, genre: "Extraction" },
  { id: "fragpunk", name: "FragPunk", yaw: 0.045, genre: "Tactical" },
  { id: "spectre_divide", name: "Spectre Divide", yaw: 0.07, genre: "Tactical" },
  { id: "strinova", name: "Strinova", yaw: 0.02, genre: "Tactical" },
  { id: "supervive", name: "SUPERVIVE", yaw: 0.022, genre: "Hero" },
  { id: "sea_of_thieves", name: "Sea of Thieves", yaw: 0.025, genre: "Adventure" },
  { id: "l4d2", name: "Left 4 Dead 2", yaw: 0.022, genre: "Co-op" },
  { id: "gmod", name: "Garry's Mod", yaw: 0.022, genre: "Sandbox" },
  { id: "portal2", name: "Portal 2", yaw: 0.022, genre: "Puzzle" },
  { id: "hl2", name: "Half-Life 2", yaw: 0.022, genre: "Action" },
  { id: "drg", name: "Deep Rock Galactic", yaw: 0.022, genre: "Co-op" },
  { id: "helldivers2", name: "Helldivers 2", yaw: 0.018, genre: "Co-op" },
  { id: "warframe", name: "Warframe", yaw: 0.012, genre: "Action" },
  { id: "ror2", name: "Risk of Rain 2", yaw: 0.015, genre: "Action" },
  { id: "roboquest", name: "Roboquest", yaw: 0.02, genre: "Movement" },
  { id: "gunfire_reborn", name: "Gunfire Reborn", yaw: 0.022, genre: "Action" },
  { id: "kf2", name: "Killing Floor 2", yaw: 0.019, genre: "Co-op" },
  { id: "back4blood", name: "Back 4 Blood", yaw: 0.014, genre: "Co-op" },
  { id: "wwz", name: "World War Z", yaw: 0.016, genre: "Co-op" },
  { id: "space_marine2", name: "Warhammer 40K: Space Marine 2", yaw: 0.015, genre: "Action" },
  { id: "stalker2", name: "S.T.A.L.K.E.R. 2", yaw: 0.017, genre: "Survival" },
  { id: "metro_exodus", name: "Metro Exodus", yaw: 0.019, genre: "Action" },
] as const;

export interface AimConnectedMouse {
  readonly logicalId: string;
  readonly displayName: string;
  readonly maxDpi: number;
  readonly currentDpi: number;
}

export interface AimAndSensorStudioViewProps {
  readonly locale: Locale;
  readonly connectedMice: readonly AimConnectedMouse[];
  readonly onApplyDpiToMouse: (logicalId: string, dpi: number) => void;
  readonly dualSenseTelemetry?: DualSenseInputTelemetry | null | undefined;
  readonly dualSenseCalibration?: DualSenseCalibrationData | null | undefined;
  readonly onBackToDevices?: (() => void) | undefined;
}

type AimArenaMode = "Gridshot" | "Tracking" | "Flick" | "Reflex";

interface ArenaTarget {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly vx: number;
  readonly spawnedAtMs: number;
  readonly isCenter?: boolean | undefined;
}

interface SensorIntervalSample {
  readonly id: number;
  readonly dtMs: number;
}

interface SensorStats {
  readonly pollingHz: number;
  readonly peakHz: number;
  readonly jitterMs: number;
  readonly angleSnapPct: number;
  readonly doubleClickCount: number;
  readonly sampleCount: number;
  readonly recentIntervalsMs: readonly SensorIntervalSample[];
}

const ARENA_W = 640;
const ARENA_H = 300;
const AIM_MODES: readonly AimArenaMode[] = ["Gridshot", "Tracking", "Flick", "Reflex"];
const QUICK_GAME_IDS = ["valorant", "cs2", "apex", "ow2"] as const;

function computeSensitivity(params: {
  readonly fromSens: number;
  readonly fromYaw: number;
  readonly toYaw: number;
  readonly dpi: number;
}) {
  const safeFromSens = Math.max(0.0001, params.fromSens);
  const safeFromYaw = Math.max(0.0001, params.fromYaw);
  const safeToYaw = Math.max(0.0001, params.toYaw);
  const safeDpi = Math.max(100, params.dpi);

  const convertedSens = (safeFromSens * safeFromYaw) / safeToYaw;
  const degPerInch = safeFromSens * safeFromYaw * safeDpi;
  const inPer360 = degPerInch > 0 ? 360 / degPerInch : 0;
  const cmPer360 = inPer360 * 2.54;
  const eDpi = Math.round(safeFromSens * safeDpi);

  return {
    convertedSens: convertedSens.toFixed(4),
    cmPer360: cmPer360.toFixed(2),
    inPer360: inPer360.toFixed(2),
    eDpi: String(eDpi),
  };
}

function createInitialTargets(mode: AimArenaMode, seedOffset = 0): ArenaTarget[] {
  const now = Date.now();
  if (mode === "Gridshot") {
    return [
      { id: 1, x: 180 + ((seedOffset * 37) % 80), y: 110, radius: 22, vx: 0, spawnedAtMs: now },
      { id: 2, x: 320, y: 150 + ((seedOffset * 23) % 40), radius: 22, vx: 0, spawnedAtMs: now },
      { id: 3, x: 460 - ((seedOffset * 29) % 70), y: 105, radius: 22, vx: 0, spawnedAtMs: now },
    ];
  }
  if (mode === "Tracking") {
    return [{ id: 10, x: ARENA_W / 2, y: ARENA_H / 2, radius: 24, vx: 2.8, spawnedAtMs: now }];
  }
  if (mode === "Flick") {
    return [
      {
        id: 20,
        x: ARENA_W / 2,
        y: ARENA_H / 2,
        radius: 18,
        vx: 0,
        spawnedAtMs: now,
        isCenter: true,
      },
    ];
  }
  return [
    { id: 30, x: 240 + ((seedOffset * 61) % 200), y: 130, radius: 20, vx: 0, spawnedAtMs: now },
  ];
}

function nextTargetPosition(seed: number): { readonly x: number; readonly y: number } {
  const x = 76 + Math.abs((seed * 137 + 91) % (ARENA_W - 152));
  const y = 64 + Math.abs((seed * 89 + 53) % (ARENA_H - 128));
  return { x, y };
}

function summarizeIntervals(
  intervals: readonly SensorIntervalSample[],
  snappedCount: number,
  motionCount: number,
  doubleClickCount: number,
  prevPeakHz: number,
): SensorStats {
  if (intervals.length === 0) {
    return {
      pollingHz: 0,
      peakHz: prevPeakHz,
      jitterMs: 0,
      angleSnapPct: 0,
      doubleClickCount,
      sampleCount: 0,
      recentIntervalsMs: [],
    };
  }
  const sorted = intervals.map((s) => s.dtMs).sort((a, b) => a - b);
  const medianDt = sorted[Math.floor(sorted.length / 2)] ?? 1;
  const safeMedian = Math.max(0.125, medianDt);
  const pollingHz = Math.min(8000, Math.round(1000 / safeMedian));
  const mean = intervals.reduce((acc, v) => acc + v.dtMs, 0) / intervals.length;
  const variance = intervals.reduce((acc, v) => acc + (v.dtMs - mean) ** 2, 0) / intervals.length;
  const jitterMs = Number(Math.sqrt(variance).toFixed(3));
  const angleSnapPct = motionCount > 0 ? Math.round((snappedCount / motionCount) * 100) : 0;

  return {
    pollingHz,
    peakHz: Math.max(prevPeakHz, pollingHz),
    jitterMs,
    angleSnapPct,
    doubleClickCount,
    sampleCount: intervals.length,
    recentIntervalsMs: intervals.slice(-40),
  };
}

export function AimAndSensorStudioView({
  locale,
  connectedMice,
  onApplyDpiToMouse,
  dualSenseTelemetry = null,
  dualSenseCalibration = null,
  onBackToDevices,
}: AimAndSensorStudioViewProps) {
  const sourceGameSelectId = useId();
  const targetGameSelectId = useId();
  const gameFilterInputId = useId();
  const mouseSelectId = useId();
  const dpiInputId = useId();
  const fromSensId = useId();
  const fromYawId = useId();
  const toYawId = useId();

  // Converter state
  const [gameFilter, setGameFilter] = useState("");
  const [fromGameId, setFromGameId] = useState("valorant");
  const [toGameId, setToGameId] = useState("cs2");
  const [fromSens, setFromSens] = useState(0.35);
  const [fromYaw, setFromYaw] = useState(0.07);
  const [toYaw, setToYaw] = useState(0.022);
  const [dpi, setDpi] = useState(() => connectedMice[0]?.currentDpi ?? 1600);
  const [selectedMouseId, setSelectedMouseId] = useState<string>(
    () => connectedMice[0]?.logicalId ?? "",
  );
  const [dpiAppliedNotice, setDpiAppliedNotice] = useState<string | null>(null);

  useEffect(() => {
    const first = connectedMice[0];
    if (!first) return;
    if (!connectedMice.some((m) => m.logicalId === selectedMouseId)) {
      setSelectedMouseId(first.logicalId);
      setDpi(first.currentDpi);
    }
  }, [connectedMice, selectedMouseId]);

  const activeMouse = useMemo(
    () => connectedMice.find((m) => m.logicalId === selectedMouseId) ?? connectedMice[0] ?? null,
    [connectedMice, selectedMouseId],
  );

  const filteredGames = useMemo(() => {
    const q = gameFilter.trim().toLowerCase();
    if (!q) return AIM_66_GAMES;
    const matches = AIM_66_GAMES.filter(
      (g) => g.name.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q),
    );
    return matches.length > 0 ? matches : AIM_66_GAMES;
  }, [gameFilter]);

  const conversion = useMemo(
    () => computeSensitivity({ fromSens, fromYaw, toYaw, dpi }),
    [fromSens, fromYaw, toYaw, dpi],
  );

  const handleSelectFromGame = (id: string) => {
    setFromGameId(id);
    const game = AIM_66_GAMES.find((g) => g.id === id);
    if (game) setFromYaw(game.yaw);
  };

  const handleSelectToGame = (id: string) => {
    setToGameId(id);
    const game = AIM_66_GAMES.find((g) => g.id === id);
    if (game) setToYaw(game.yaw);
  };

  const handleSwapGames = () => {
    setFromGameId(toGameId);
    setToGameId(fromGameId);
    setFromYaw(toYaw);
    setToYaw(fromYaw);
  };

  const handleApplyDpi = () => {
    if (!activeMouse) return;
    const clamped = Math.max(100, Math.min(activeMouse.maxDpi, Math.round(dpi)));
    setDpi(clamped);
    onApplyDpiToMouse(activeMouse.logicalId, clamped);
    setDpiAppliedNotice(
      locale === "tr"
        ? `${activeMouse.displayName} → ${clamped} CPI (RAM) uygulandı`
        : `Applied ${clamped} CPI (RAM) to ${activeMouse.displayName}`,
    );
  };

  // Interactive 3D/Canvas Aim Arena state
  const arenaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [arenaMode, setArenaMode] = useState<AimArenaMode>("Gridshot");
  const [arenaRunning, setArenaRunning] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [reticle, setReticle] = useState({ x: ARENA_W / 2, y: ARENA_H / 2 });
  const [targets, setTargets] = useState<ArenaTarget[]>(() => createInitialTargets("Gridshot"));
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [reactionSumMs, setReactionSumMs] = useState(0);
  const nextIdRef = useRef(100);
  const reticleRef = useRef(reticle);
  reticleRef.current = reticle;
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  useEffect(() => {
    const onLockChange = () => {
      setPointerLocked(document.pointerLockElement === arenaCanvasRef.current);
    };
    document.addEventListener("pointerlockchange", onLockChange);
    return () => {
      document.removeEventListener("pointerlockchange", onLockChange);
      if (document.pointerLockElement === arenaCanvasRef.current) {
        document.exitPointerLock?.();
      }
    };
  }, []);

  const switchArenaMode = (mode: AimArenaMode) => {
    setArenaMode(mode);
    setTargets(createInitialTargets(mode));
    setHits(0);
    setMisses(0);
    setReactionSumMs(0);
  };

  // Animate Tracking strafe or Reflex respawn
  useEffect(() => {
    if (!arenaRunning) return;
    if (arenaMode !== "Tracking" && arenaMode !== "Reflex") return;
    const timer = window.setInterval(() => {
      setTargets((prev) =>
        prev.map((t) => {
          if (arenaMode === "Tracking") {
            let nx = t.x + t.vx * 2.4;
            let nvx = t.vx;
            if (nx < 64 || nx > ARENA_W - 64) {
              nvx = -nvx;
              nx = Math.max(64, Math.min(ARENA_W - 64, nx));
            }
            return { ...t, x: nx, vx: nvx };
          }
          // Reflex: respawn if older than 1800ms
          if (Date.now() - t.spawnedAtMs > 1800) {
            const pos = nextTargetPosition(nextIdRef.current++);
            return { ...t, x: pos.x, y: pos.y, spawnedAtMs: Date.now() };
          }
          return t;
        }),
      );
    }, 32);
    return () => window.clearInterval(timer);
  }, [arenaRunning, arenaMode]);

  // Draw 3D perspective arena canvas
  useEffect(() => {
    const canvas = arenaCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#080b12";
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // 3D perspective horizon & grid lines
    const horizonY = 92;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = 1;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(ARENA_W / 2 + i * 24, horizonY);
      ctx.lineTo(ARENA_W / 2 + i * 95, ARENA_H);
      ctx.stroke();
    }
    for (let row = 0; row <= 5; row++) {
      const y = horizonY + ((ARENA_H - horizonY) * (row * row)) / 25;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_W, y);
      ctx.stroke();
    }

    // Draw 3D shaded targets
    for (const t of targets) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius + 4, 0, Math.PI * 2);
      ctx.fillStyle = t.isCenter ? "rgba(56, 189, 248, 0.2)" : "rgba(255, 81, 0, 0.24)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      ctx.fillStyle = t.isCenter ? "#38BDF8" : "#FF5100";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(t.x - t.radius * 0.28, t.y - t.radius * 0.28, t.radius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fill();
    }

    // Draw crosshair reticle
    ctx.strokeStyle = "#22C55E";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(reticle.x - 10, reticle.y);
    ctx.lineTo(reticle.x + 10, reticle.y);
    ctx.moveTo(reticle.x, reticle.y - 10);
    ctx.lineTo(reticle.x, reticle.y + 10);
    ctx.stroke();
  }, [targets, reticle]);

  const tryEnterPointerLock = () => {
    const canvas = arenaCanvasRef.current;
    if (!canvas || typeof canvas.requestPointerLock !== "function") return;
    try {
      const maybePromise = canvas.requestPointerLock({ unadjustedMovement: true }) as unknown;
      if (maybePromise && typeof (maybePromise as Promise<void>).catch === "function") {
        void (maybePromise as Promise<void>).catch(() => undefined);
      }
    } catch {
      try {
        canvas.requestPointerLock();
      } catch {
        // PointerLock unavailable in headless/jsdom
      }
    }
  };

  const fireArenaShot = useCallback(
    (fx: number, fy: number) => {
      const currentTargets = targetsRef.current;
      const hitTarget = currentTargets.find((t) => Math.hypot(fx - t.x, fy - t.y) <= t.radius + 6);
      if (!hitTarget) {
        setMisses((m) => m + 1);
        return;
      }

      const elapsed = Math.max(40, Date.now() - hitTarget.spawnedAtMs);
      setHits((h) => h + 1);
      setReactionSumMs((s) => s + elapsed);

      const seed = nextIdRef.current++;
      const nextPos = nextTargetPosition(seed);
      setTargets((prev) => {
        if (arenaMode === "Gridshot") {
          return prev.map((t) =>
            t.id === hitTarget.id
              ? { id: seed, x: nextPos.x, y: nextPos.y, radius: 22, vx: 0, spawnedAtMs: Date.now() }
              : t,
          );
        }
        if (arenaMode === "Flick") {
          const spawnOuter = Boolean(hitTarget.isCenter);
          return [
            {
              id: seed,
              x: spawnOuter ? nextPos.x : ARENA_W / 2,
              y: spawnOuter ? nextPos.y : ARENA_H / 2,
              radius: spawnOuter ? 20 : 18,
              vx: 0,
              spawnedAtMs: Date.now(),
              isCenter: !spawnOuter,
            },
          ];
        }
        if (arenaMode === "Tracking") {
          return prev;
        }
        return [
          { id: seed, x: nextPos.x, y: nextPos.y, radius: 20, vx: 0, spawnedAtMs: Date.now() },
        ];
      });
    },
    [arenaMode],
  );

  const arenaAccuracy = hits + misses === 0 ? 100 : Math.round((hits / (hits + misses)) * 100);
  const arenaAvgReaction = hits === 0 ? 0 : Math.round(reactionSumMs / hits);

  // 4000 Hz Sensor Lab state
  const intervalsRef = useRef<SensorIntervalSample[]>([]);
  const intervalSeqRef = useRef(1);
  const lastSampleRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const lastClickMsRef = useRef<number | null>(null);
  const snappedCountRef = useRef(0);
  const motionCountRef = useRef(0);
  const doubleClickRef = useRef(0);
  const peakHzRef = useRef(0);
  const [sensorStats, setSensorStats] = useState<SensorStats>({
    pollingHz: 0,
    peakHz: 0,
    jitterMs: 0,
    angleSnapPct: 0,
    doubleClickCount: 0,
    sampleCount: 0,
    recentIntervalsMs: [],
  });

  const ingestSensorSamples = (samples: ReadonlyArray<{ t: number; x: number; y: number }>) => {
    for (const sample of samples) {
      const prev = lastSampleRef.current;
      if (prev) {
        const dt = sample.t - prev.t;
        if (dt > 0.05 && dt < 100) {
          intervalsRef.current.push({ id: intervalSeqRef.current++, dtMs: dt });
          if (intervalsRef.current.length > 240) {
            intervalsRef.current.shift();
          }
        }
        const dx = sample.x - prev.x;
        const dy = sample.y - prev.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= 1) {
          motionCountRef.current += 1;
          const deg = ((Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI) % 45;
          if (deg < 1.5 || deg > 43.5) {
            snappedCountRef.current += 1;
          }
        }
      }
      lastSampleRef.current = sample;
    }
    const nextStats = summarizeIntervals(
      intervalsRef.current,
      snappedCountRef.current,
      motionCountRef.current,
      doubleClickRef.current,
      peakHzRef.current,
    );
    peakHzRef.current = nextStats.peakHz;
    setSensorStats(nextStats);
  };

  const handleSensorPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [native];
    const events = coalesced.length > 0 ? coalesced : [native];
    ingestSensorSamples(
      events.map((ev) => ({
        t: ev.timeStamp,
        x: ev.clientX,
        y: ev.clientY,
      })),
    );
  };

  const handleSensorPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = e.timeStamp || performance.now();
    if (lastClickMsRef.current !== null && now - lastClickMsRef.current < 80) {
      doubleClickRef.current += 1;
    }
    lastClickMsRef.current = now;
    setSensorStats((prev) => ({
      ...prev,
      doubleClickCount: doubleClickRef.current,
    }));
  };

  const handleSimulate4000HzBurst = () => {
    const baseT = performance.now();
    const samples: Array<{ t: number; x: number; y: number }> = [];
    for (let i = 0; i < 120; i++) {
      const jitter = ((i % 5) - 2) * 0.008;
      samples.push({
        t: baseT + i * 0.25 + jitter,
        x: 100 + i * 1.7,
        y: 80 + Math.sin(i * 0.22) * 14,
      });
    }
    ingestSensorSamples(samples);
  };

  const handleResetSensorLab = () => {
    intervalsRef.current = [];
    lastSampleRef.current = null;
    lastClickMsRef.current = null;
    snappedCountRef.current = 0;
    motionCountRef.current = 0;
    doubleClickRef.current = 0;
    peakHzRef.current = 0;
    setSensorStats({
      pollingHz: 0,
      peakHz: 0,
      jitterMs: 0,
      angleSnapPct: 0,
      doubleClickCount: 0,
      sampleCount: 0,
      recentIntervalsMs: [],
    });
  };

  const targetGameObj = AIM_66_GAMES.find((g) => g.id === toGameId);

  return (
    <div className="space-y-4 pb-6">
      <Card className="p-2">
        <GlassBandHeader
          as="h3"
          tone="indigo"
          icon={<Crosshair className="h-4 w-4" aria-hidden="true" />}
          title={translate(locale, "aim.title")}
          subtitle={translate(locale, "aim.subtitle")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Chip size="sm" variant="soft" color="accent">
                <Chip.Label className="font-mono text-[10px]">
                  {locale === "tr" ? "66 Oyun · 4000 Hz Lab" : "66 Games · 4000 Hz Lab"}
                </Chip.Label>
              </Chip>
              {onBackToDevices && (
                <Button size="sm" variant="secondary" onPress={onBackToDevices}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{locale === "tr" ? "Donanımlara Dön" : "Back to Hardware"}</span>
                </Button>
              )}
            </div>
          }
        />

        <Card.Content className="space-y-5 pt-4">
          {/* Section 1: 66-Game cm/360° Sensitivity Converter + 1-Click DPI Push */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-8 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <Surface
                  variant="secondary"
                  className="rounded-2xl p-3 border border-border space-y-1"
                >
                  <div className="text-muted">
                    {targetGameObj?.name ?? "Target"} —{" "}
                    {locale === "tr" ? "Dönüştürülmüş Sens" : "Converted Sens"}
                  </div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-accent">
                    {conversion.convertedSens}
                  </div>
                </Surface>
                <Surface
                  variant="secondary"
                  className="rounded-2xl p-3 border border-border space-y-1"
                >
                  <div className="text-muted">{translate(locale, "aim.cmPer360")}</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
                    {conversion.cmPer360} cm{" "}
                    <span className="text-xs font-normal text-muted">
                      ({conversion.inPer360} in)
                    </span>
                  </div>
                </Surface>
                <Surface
                  variant="secondary"
                  className="rounded-2xl p-3 border border-border space-y-1"
                >
                  <div className="text-muted">eDPI</div>
                  <div className="font-mono text-2xl font-bold tabular-nums text-foreground">
                    {conversion.eDpi}
                  </div>
                </Surface>
              </div>

              <Surface
                variant="secondary"
                className="rounded-2xl p-3.5 border border-border space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {QUICK_GAME_IDS.map((qid) => {
                      const g = AIM_66_GAMES.find((x) => x.id === qid);
                      if (!g) return null;
                      return (
                        <Button
                          key={g.id}
                          size="sm"
                          variant={toGameId === g.id ? "primary" : "tertiary"}
                          onPress={() => handleSelectToGame(g.id)}
                        >
                          {g.name}
                        </Button>
                      );
                    })}
                  </div>
                  <div className="w-full sm:w-52">
                    <Label htmlFor={gameFilterInputId} className="sr-only">
                      {locale === "tr" ? "66 oyunda ara" : "Search 66 games"}
                    </Label>
                    <Input
                      id={gameFilterInputId}
                      type="search"
                      variant="secondary"
                      fullWidth
                      placeholder={locale === "tr" ? "66 oyunda filtrele..." : "Filter 66 games..."}
                      value={gameFilter}
                      onChange={(e) => setGameFilter(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-11 gap-2 items-end">
                  <div className="md:col-span-5 space-y-1">
                    <Label htmlFor={sourceGameSelectId} className="text-xs font-semibold block">
                      {translate(locale, "aim.sourceGame")} ({AIM_66_GAMES.length})
                    </Label>
                    <select
                      id={sourceGameSelectId}
                      value={fromGameId}
                      onChange={(e) => handleSelectFromGame(e.target.value)}
                      className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-foreground"
                    >
                      {filteredGames.map((g) => (
                        <option key={`src-${g.id}`} value={g.id}>
                          {g.name} (yaw {g.yaw})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-1 flex justify-center">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={locale === "tr" ? "Oyunları Değiştir" : "Swap Games"}
                      onPress={handleSwapGames}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="md:col-span-5 space-y-1">
                    <Label htmlFor={targetGameSelectId} className="text-xs font-semibold block">
                      {translate(locale, "aim.targetGame")} ({AIM_66_GAMES.length})
                    </Label>
                    <select
                      id={targetGameSelectId}
                      value={toGameId}
                      onChange={(e) => handleSelectToGame(e.target.value)}
                      className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-foreground"
                    >
                      {filteredGames.map((g) => (
                        <option key={`dst-${g.id}`} value={g.id}>
                          {g.name} (yaw {g.yaw})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor={fromSensId} className="text-xs font-semibold">
                      {locale === "tr" ? "Kaynak Sens" : "From Sens"}
                    </Label>
                    <Input
                      id={fromSensId}
                      variant="secondary"
                      fullWidth
                      type="number"
                      step="0.01"
                      value={String(fromSens)}
                      onChange={(e) => setFromSens(Number(e.target.value) || 0.01)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={fromYawId} className="text-xs font-semibold">
                      {locale === "tr" ? "Kaynak Yaw" : "From Yaw"}
                    </Label>
                    <Input
                      id={fromYawId}
                      variant="secondary"
                      fullWidth
                      type="number"
                      step="0.001"
                      value={String(fromYaw)}
                      onChange={(e) => setFromYaw(Number(e.target.value) || 0.001)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={toYawId} className="text-xs font-semibold">
                      {locale === "tr" ? "Hedef Yaw" : "To Yaw"}
                    </Label>
                    <Input
                      id={toYawId}
                      variant="secondary"
                      fullWidth
                      type="number"
                      step="0.001"
                      value={String(toYaw)}
                      onChange={(e) => setToYaw(Number(e.target.value) || 0.001)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={dpiInputId} className="text-xs font-semibold">
                      {translate(locale, "aim.dpiLabel")}
                    </Label>
                    <Input
                      id={dpiInputId}
                      variant="secondary"
                      fullWidth
                      type="number"
                      step="50"
                      min={100}
                      max={activeMouse?.maxDpi ?? 26000}
                      value={String(dpi)}
                      onChange={(e) => setDpi(Number(e.target.value) || 100)}
                    />
                  </div>
                </div>
              </Surface>
            </div>

            {/* 1-Click Apply DPI to Mouse */}
            <Surface
              variant="secondary"
              className="xl:col-span-4 rounded-2xl p-4 border border-border flex flex-col justify-between gap-3 text-xs"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-foreground">
                    <Mouse className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>{locale === "tr" ? "Donanım CPI Aktarımı" : "Hardware CPI Sync"}</span>
                  </span>
                  <StatusPill tone="local">
                    {locale === "tr" ? "Yalnızca RAM" : "RAM Only"}
                  </StatusPill>
                </div>
                <p className="text-muted leading-relaxed">
                  {locale === "tr"
                    ? "Hesaplanan DPI değerini bağlı SteelSeries farenin aktif kademesine doğrudan uçucu RAM üzerinden uygular."
                    : "Applies the target DPI directly to the connected SteelSeries mouse via volatile RAM without touching Flash."}
                </p>

                {connectedMice.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    <Label htmlFor={mouseSelectId} className="text-xs font-semibold block">
                      {locale === "tr" ? "Hedef Fare" : "Target Mouse"}
                    </Label>
                    <select
                      id={mouseSelectId}
                      value={activeMouse?.logicalId ?? ""}
                      onChange={(e) => {
                        setSelectedMouseId(e.target.value);
                        const found = connectedMice.find((m) => m.logicalId === e.target.value);
                        if (found) setDpi(found.currentDpi);
                      }}
                      className="w-full h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-foreground"
                    >
                      {connectedMice.map((m) => (
                        <option key={m.logicalId} value={m.logicalId}>
                          {m.displayName} ({locale === "tr" ? "maks" : "max"} {m.maxDpi} CPI)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="font-mono text-[11px] text-muted">
                    {locale === "tr"
                      ? "Bağlı fare algılanmadı — dönüştürücü çevrimdışı aktif."
                      : "No mouse connected — converter remains active offline."}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Button
                  size="md"
                  variant="primary"
                  fullWidth
                  isDisabled={!activeMouse}
                  onPress={handleApplyDpi}
                >
                  {locale === "tr" ? "Fareye DPI Uygula" : "Apply DPI to Mouse"}
                </Button>
                {dpiAppliedNotice && (
                  <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                    {dpiAppliedNotice}
                  </div>
                )}
              </div>
            </Surface>
          </div>

          {/* Section 2: PointerLock 3D/Canvas Aim Arena + 4000 Hz Sensor Lab */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 p-1 text-xs">
              <GlassBandHeader
                tone="cyan"
                icon={<Target className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "3B PointerLock Aim Arenası" : "3D PointerLock Aim Arena"}
                subtitle={
                  pointerLocked
                    ? locale === "tr"
                      ? "PointerLock · Ham"
                      : "PointerLock · Raw"
                    : locale === "tr"
                      ? "Tuval İmleci"
                      : "Canvas Pointer"
                }
                actions={
                  <div className="flex flex-wrap gap-1">
                    {AIM_MODES.map((mode) => (
                      <Button
                        key={mode}
                        size="sm"
                        variant={arenaMode === mode ? "primary" : "secondary"}
                        onPress={() => switchArenaMode(mode)}
                      >
                        {mode}
                      </Button>
                    ))}
                  </div>
                }
              />

              <Card.Content className="space-y-3 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      {translate(locale, "aim.hitsLabel")}: {hits}
                    </span>
                    <span className="text-muted">
                      {translate(locale, "aim.accuracyLabel")}: {arenaAccuracy}%
                    </span>
                    <span className="text-muted">
                      {locale === "tr" ? "Ort:" : "Avg:"} {arenaAvgReaction} ms
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant={arenaRunning ? "danger" : "primary"}
                      onPress={() => {
                        const next = !arenaRunning;
                        setArenaRunning(next);
                        if (next) tryEnterPointerLock();
                      }}
                    >
                      {arenaRunning ? (
                        <>
                          <Square className="h-3 w-3" aria-hidden="true" />
                          <span>{locale === "tr" ? "Durdur" : "Stop"}</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{translate(locale, "aim.trainerStart")}</span>
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => switchArenaMode(arenaMode)}
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{translate(locale, "aim.trainerReset")}</span>
                    </Button>
                  </div>
                </div>

                <div
                  role="application"
                  aria-label={locale === "tr" ? "3B Aim Arena Tuvali" : "3D Aim Arena Canvas"}
                  onPointerMove={(e) => {
                    if (pointerLocked) {
                      const next = {
                        x: Math.max(12, Math.min(ARENA_W - 12, reticleRef.current.x + e.movementX)),
                        y: Math.max(12, Math.min(ARENA_H - 12, reticleRef.current.y + e.movementY)),
                      };
                      reticleRef.current = next;
                      setReticle(next);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) return;
                    const next = {
                      x: Math.max(
                        12,
                        Math.min(ARENA_W - 12, ((e.clientX - rect.left) / rect.width) * ARENA_W),
                      ),
                      y: Math.max(
                        12,
                        Math.min(ARENA_H - 12, ((e.clientY - rect.top) / rect.height) * ARENA_H),
                      ),
                    };
                    reticleRef.current = next;
                    setReticle(next);
                  }}
                  onPointerDown={(e) => {
                    if (!arenaRunning) setArenaRunning(true);
                    if (pointerLocked) {
                      fireArenaShot(reticleRef.current.x, reticleRef.current.y);
                      return;
                    }
                    const rect = e.currentTarget.getBoundingClientRect();
                    const fx =
                      rect.width > 0
                        ? ((e.clientX - rect.left) / rect.width) * ARENA_W
                        : reticleRef.current.x;
                    const fy =
                      rect.height > 0
                        ? ((e.clientY - rect.top) / rect.height) * ARENA_H
                        : reticleRef.current.y;
                    fireArenaShot(fx, fy);
                  }}
                  className="rounded-xl overflow-hidden border border-border cursor-crosshair focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  <canvas
                    ref={arenaCanvasRef}
                    width={ARENA_W}
                    height={ARENA_H}
                    className="w-full h-56 block bg-[#080B12]"
                  />
                </div>
              </Card.Content>
            </Card>

            {/* 4000 Hz Coalesced Sensor Lab */}
            <Card className="lg:col-span-5 p-1 text-xs">
              <GlassBandHeader
                tone="green"
                icon={<Gauge className="h-4 w-4" aria-hidden="true" />}
                title={locale === "tr" ? "4000 Hz Sensör Laboratuvarı" : "4000 Hz Sensor Lab"}
                subtitle="getCoalescedEvents()"
                actions={
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="secondary" onPress={handleSimulate4000HzBurst}>
                      <Activity className="h-3 w-3" aria-hidden="true" />
                      <span>{locale === "tr" ? "4000 Hz Test" : "Simulate 4000 Hz"}</span>
                    </Button>
                    <Button size="sm" variant="tertiary" onPress={handleResetSensorLab}>
                      {locale === "tr" ? "Sıfırla" : "Reset"}
                    </Button>
                  </div>
                }
              />

              <Card.Content className="space-y-3 pt-3">
                <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                  <Surface variant="secondary" className="rounded-xl p-2.5 border border-border">
                    <div className="text-[10px] text-muted">
                      {locale === "tr" ? "Anlık Polling" : "Live Polling"}
                    </div>
                    <div className="text-lg font-bold text-orange-700 dark:text-orange-400">
                      {sensorStats.pollingHz} Hz
                    </div>
                    <div className="text-[10px] text-muted">
                      {locale === "tr" ? "Tepe:" : "Peak:"} {sensorStats.peakHz} Hz
                    </div>
                  </Surface>
                  <Surface variant="secondary" className="rounded-xl p-2.5 border border-border">
                    <div className="text-[10px] text-muted">Jitter (σ)</div>
                    <div className="text-lg font-bold text-foreground">
                      {sensorStats.jitterMs.toFixed(3)} ms
                    </div>
                    <div className="text-[10px] text-muted">
                      {sensorStats.sampleCount} {locale === "tr" ? "örnek" : "samples"}
                    </div>
                  </Surface>
                  <Surface variant="secondary" className="rounded-xl p-2.5 border border-border">
                    <div className="text-[10px] text-muted">Angle Snapping</div>
                    <div className="text-base font-bold text-foreground">
                      %{sensorStats.angleSnapPct}
                    </div>
                  </Surface>
                  <Surface variant="secondary" className="rounded-xl p-2.5 border border-border">
                    <div className="text-[10px] text-muted">
                      {locale === "tr" ? "Çift Tık (Chatter)" : "Double-Click (<80ms)"}
                    </div>
                    <div className="text-base font-bold text-foreground">
                      {sensorStats.doubleClickCount}
                    </div>
                  </Surface>
                </div>

                <section
                  aria-label={
                    locale === "tr"
                      ? "4000 Hz fare sensör yakalama alanı"
                      : "4000 Hz mouse sensor capture pad"
                  }
                  onPointerMove={handleSensorPointerMove}
                  onPointerDown={handleSensorPointerDown}
                  className="rounded-xl border border-dashed border-border bg-surface-secondary/70 p-3 text-center space-y-2 cursor-crosshair select-none"
                >
                  <div className="text-muted">
                    {locale === "tr"
                      ? "Polling, jitter, angle-snapping ve anahtar sekmesini ölçmek için fareyi bu alanda daire çizerek hareket ettirin ve tıklayın."
                      : "Move the mouse in circles and click inside this pad to measure polling rate, jitter, angle-snapping, and switch chatter."}
                  </div>

                  <svg
                    viewBox="0 0 240 42"
                    className="w-full h-10 rounded-lg bg-[#080B12] border border-border"
                    role="img"
                    aria-label={
                      locale === "tr" ? "Polling aralığı grafiği" : "Polling interval timeline"
                    }
                  >
                    {sensorStats.recentIntervalsMs.map((sample, idx) => {
                      const barH = Math.max(3, Math.min(36, (sample.dtMs / 8) * 36));
                      const x = 4 + idx * 5.8;
                      return (
                        <rect
                          key={sample.id}
                          x={x}
                          y={40 - barH}
                          width={4}
                          height={barH}
                          rx={1}
                          fill={
                            sample.dtMs <= 0.5
                              ? "#22C55E"
                              : sample.dtMs <= 1.2
                                ? "#38BDF8"
                                : "#FF5100"
                          }
                        />
                      );
                    })}
                  </svg>
                </section>
              </Card.Content>
            </Card>
          </div>

          {/* Section 3: Preserved DualSense Gyro & Flick Stick Arena */}
          <DualSenseGyroAimArena
            locale={locale}
            telemetry={dualSenseTelemetry}
            calibration={dualSenseCalibration}
          />
        </Card.Content>
      </Card>
    </div>
  );
}
