import { FLAGS_PER_TEAM, GROUND_Y, MAX_SLOTS, inZone, slotPos } from "./constants";

export interface Flag {
  id: number;
  owner: 0 | 1;
  state: "base" | "carried" | "dropped";
  carrier: string | null;
  x: number;
  y: number;
  slot: number;
  dropT: number;
}

export type FlagAct =
  | { t: "grab"; f: number }
  | { t: "ret"; f: number }
  | { t: "cap" }
  | { t: "drop"; x?: number; y?: number };

export interface Actor {
  id: string;
  team: 0 | 1;
  x: number;
  y: number;
}

export function initFlags(perTeam = FLAGS_PER_TEAM): Flag[] {
  const flags: Flag[] = [];
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < perTeam; i++) {
      const p = slotPos(team, i);
      flags.push({
        id: team * perTeam + i,
        owner: team as 0 | 1,
        state: "base",
        carrier: null,
        x: p.x,
        y: p.y,
        slot: i,
        dropT: 0,
      });
    }
  }
  return flags;
}

function freeSlot(flags: Flag[], team: number) {
  const used = new Set(flags.filter((f) => f.owner === team && f.state === "base").map((f) => f.slot));
  for (let i = 0; i < MAX_SLOTS; i++) if (!used.has(i)) return i;
  return 0;
}

function toBase(flags: Flag[], f: Flag) {
  f.state = "base";
  f.carrier = null;
  f.slot = freeSlot(flags.filter((o) => o.id !== f.id), f.owner);
  const p = slotPos(f.owner, f.slot);
  f.x = p.x;
  f.y = p.y;
}

/** Applies a flag action. Returns true if something changed. Shared by server and local mode. */
export function applyAct(flags: Flag[], act: FlagAct, actor: Actor, now: number): boolean {
  const carrying = flags.filter((f) => f.carrier === actor.id);
  switch (act.t) {
    case "grab": {
      const f = flags[act.f];
      if (!f || f.state === "carried" || f.owner === actor.team || carrying.length > 0) return false;
      if (Math.abs(f.x - actor.x) > 170) return false;
      f.state = "carried";
      f.carrier = actor.id;
      return true;
    }
    case "ret": {
      const f = flags[act.f];
      if (!f || f.state !== "dropped" || f.owner !== actor.team) return false;
      if (Math.abs(f.x - actor.x) > 170) return false;
      toBase(flags, f);
      return true;
    }
    case "cap": {
      if (carrying.length === 0 || !inZone(actor.team, actor.x, 100)) return false;
      for (const f of carrying) {
        f.owner = actor.team;
        toBase(flags, f);
      }
      return true;
    }
    case "drop": {
      if (carrying.length === 0) return false;
      for (const f of carrying) {
        f.state = "dropped";
        f.carrier = null;
        f.x = act.x ?? actor.x;
        f.y = GROUND_Y;
        f.dropT = now;
      }
      return true;
    }
  }
}

/** Dropped flags return to their owner's base after 10 seconds. */
export function tickFlags(flags: Flag[], now: number): boolean {
  let changed = false;
  for (const f of flags) {
    if (f.state === "dropped" && now - f.dropT > 10) {
      toBase(flags, f);
      changed = true;
    }
  }
  return changed;
}

export function countBase(flags: Flag[]): [number, number] {
  const c: [number, number] = [0, 0];
  for (const f of flags) if (f.state === "base") c[f.owner]++;
  return c;
}

/** Returns winning team if one team holds every flag in its own area. */
export function allFlagsWinner(flags: Flag[]): 0 | 1 | null {
  const c = countBase(flags);
  if (c[0] === flags.length) return 0;
  if (c[1] === flags.length) return 1;
  return null;
}

export function timeWinner(flags: Flag[]): 0 | 1 | -1 {
  const c = countBase(flags);
  if (c[0] === c[1]) return -1;
  return c[0] > c[1] ? 0 : 1;
}
