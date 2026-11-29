import { MATCH_SECONDS, MAX_PLAYERS, MIN_PLAYERS, ROLE_IDS, type RoleId } from "@/game/constants";
import {
  allFlagsWinner,
  applyAct,
  initFlags,
  tickFlags,
  timeWinner,
  type Flag,
} from "@/game/rules";
import type { Eff, Fx, NetMe, Phase, SyncRequest, SyncResponse } from "@/game/types";

interface RPlayer {
  id: string;
  name: string;
  team: 0 | 1;
  role: RoleId;
  me: NetMe;
  lastSeen: number;
  evs: Eff[];
}

interface Room {
  code: string;
  players: Map<string, RPlayer>;
  flags: Flag[];
  phase: Phase;
  phaseEnd: number;
  winner: -1 | 0 | 1 | null;
  fxSeq: number;
  fx: { seq: number; at: number; from: string; fx: Fx }[];
}

const g = globalThis as unknown as { __fa_rooms?: Map<string, Room> };
const rooms: Map<string, Room> = (g.__fa_rooms ??= new Map());

const COUNTDOWN_MS = 8000;
const END_MS = 12000;

function newRoom(code: string): Room {
  return {
    code,
    players: new Map(),
    flags: initFlags(),
    phase: "lobby",
    phaseEnd: 0,
    winner: null,
    fxSeq: 0,
    fx: [],
  };
}

export function cleanCode(code: unknown) {
  const c = String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return c || "PUBLIC";
}

function dropCarried(room: Room, p: RPlayer, now: number) {
  applyAct(room.flags, { t: "drop" }, { id: p.id, team: p.team, x: p.me.x, y: p.me.y }, now / 1000);
}

function tick(room: Room, now: number) {
  for (const p of [...room.players.values()]) {
    if (now - p.lastSeen > 6000) {
      dropCarried(room, p, now);
      room.players.delete(p.id);
    }
  }
  room.fx = room.fx.filter((f) => now - f.at < 3000);
  const n = room.players.size;
  switch (room.phase) {
    case "lobby":
      if (n >= MIN_PLAYERS) {
        room.phase = "countdown";
        room.phaseEnd = now + COUNTDOWN_MS;
      }
      break;
    case "countdown":
      if (n < MIN_PLAYERS) room.phase = "lobby";
      else if (now >= room.phaseEnd) {
        room.phase = "playing";
        room.phaseEnd = now + MATCH_SECONDS * 1000;
        room.flags = initFlags();
        room.winner = null;
      }
      break;
    case "playing": {
      tickFlags(room.flags, now / 1000);
      const w = allFlagsWinner(room.flags);
      if (w !== null || now >= room.phaseEnd || n === 0) {
        room.winner = w !== null ? w : timeWinner(room.flags);
        room.phase = "ended";
        room.phaseEnd = now + END_MS;
      }
      break;
    }
    case "ended":
      if (now >= room.phaseEnd) {
        room.phase = n >= MIN_PLAYERS ? "countdown" : "lobby";
        room.phaseEnd = now + COUNTDOWN_MS;
        room.flags = initFlags();
        room.winner = null;
      }
      break;
  }
}

export function joinRoom(codeIn: unknown, nameIn: unknown, roleIn: unknown) {
  const code = cleanCode(codeIn);
  let room = rooms.get(code);
  if (!room) {
    room = newRoom(code);
    rooms.set(code, room);
  }
  const now = Date.now();
  tick(room, now);
  if (room.players.size >= MAX_PLAYERS) return null;
  const count = [0, 0];
  for (const p of room.players.values()) count[p.team]++;
  const team: 0 | 1 = count[0] === count[1] ? (Math.random() < 0.5 ? 0 : 1) : count[0] < count[1] ? 0 : 1;
  const role = ROLE_IDS.includes(roleIn as RoleId) ? (roleIn as RoleId) : "melee";
  const id = Math.random().toString(36).slice(2, 10);
  const name = String(nameIn ?? "").trim().slice(0, 14) || "Player" + id.slice(0, 3);
  const x = team === 0 ? 300 : 3300;
  room.players.set(id, {
    id,
    name,
    team,
    role,
    lastSeen: now,
    evs: [],
    me: { x, y: 640, vx: 0, vy: 0, f: team === 0 ? 1 : -1, hp: 100, mhp: 100, dead: false, inv: false, frz: false, sh: 0 },
  });
  return { pid: id, team, code, role };
}

function num(v: unknown, fallback: number) {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export function syncRoom(code: string, req: SyncRequest): SyncResponse | null {
  const room = rooms.get(cleanCode(code));
  if (!room) return null;
  const now = Date.now();
  const p = room.players.get(req.pid);
  if (!p) return null;
  p.lastSeen = now;

  if (req.me) {
    const m = req.me;
    p.me = {
      x: Math.max(0, Math.min(3600, num(m.x, p.me.x))),
      y: num(m.y, p.me.y),
      vx: num(m.vx, 0),
      vy: num(m.vy, 0),
      f: m.f === -1 ? -1 : 1,
      hp: num(m.hp, p.me.hp),
      mhp: num(m.mhp, p.me.mhp),
      dead: !!m.dead,
      inv: !!m.inv,
      frz: !!m.frz,
      sh: num(m.sh, 0),
    };
  }
  if (req.leave) {
    dropCarried(room, p, now);
    room.players.delete(p.id);
    return { ok: true, phase: room.phase, msLeft: 0, winner: null, players: [], flags: [], evs: [], fx: [], fxSeq: room.fxSeq, needed: 0 };
  }
  if (room.phase === "playing" && Array.isArray(req.acts)) {
    for (const a of req.acts.slice(0, 10)) {
      if (!a || typeof a.t !== "string") continue;
      applyAct(room.flags, a, { id: p.id, team: p.team, x: p.me.x, y: p.me.y }, now / 1000);
    }
  }
  if (Array.isArray(req.evs)) {
    for (const ev of req.evs.slice(0, 40)) {
      const target = room.players.get(ev?.to);
      if (!target || !ev.e || typeof ev.e.k !== "string") continue;
      if (target.evs.length < 60) target.evs.push({ k: ev.e.k, v: num(ev.e.v, 0), d: num(ev.e.d, 0) });
    }
  }
  if (Array.isArray(req.fx)) {
    for (const fx of req.fx.slice(0, 12)) {
      room.fx.push({ seq: ++room.fxSeq, at: now, from: p.id, fx });
    }
  }
  tick(room, now);

  const since = num(req.fxSince, 0);
  const evs = p.evs;
  p.evs = [];
  const msLeft = room.phase === "lobby" ? 0 : Math.max(0, room.phaseEnd - now);
  return {
    ok: true,
    phase: room.phase,
    msLeft,
    winner: room.winner,
    players: [...room.players.values()].map((q) => ({ id: q.id, name: q.name, team: q.team, role: q.role, ...q.me })),
    flags: room.flags,
    evs,
    fx: room.fx.filter((f) => f.seq > since && f.from !== p.id).map((f) => ({ seq: f.seq, from: f.from, fx: f.fx })),
    fxSeq: room.fxSeq,
    needed: Math.max(0, MIN_PLAYERS - room.players.size),
  };
}
