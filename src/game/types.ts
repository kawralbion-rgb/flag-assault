import type { RoleId } from "./constants";
import type { Flag, FlagAct } from "./rules";

export type EffKind = "dmg" | "heal" | "shield" | "slow" | "freeze" | "weak" | "boost" | "speed" | "tj" | "push";
export interface Eff {
  k: EffKind;
  v: number;
  d: number;
}

export interface Fx {
  shape: "ring" | "disc" | "slash" | "proj" | "text";
  x: number;
  y: number;
  r: number;
  color: string;
  dur: number;
  vx?: number;
  vy?: number;
  text?: string;
}

export interface NetMe {
  x: number;
  y: number;
  vx: number;
  vy: number;
  f: 1 | -1;
  hp: number;
  mhp: number;
  dead: boolean;
  inv: boolean;
  frz: boolean;
  sh: number;
}

export interface NetPlayer extends NetMe {
  id: string;
  name: string;
  team: 0 | 1;
  role: RoleId;
}

export type Phase = "lobby" | "countdown" | "playing" | "ended";

export interface SyncRequest {
  pid: string;
  me?: NetMe;
  acts?: FlagAct[];
  evs?: { to: string; e: Eff }[];
  fx?: Fx[];
  fxSince?: number;
  leave?: boolean;
}

export interface SyncResponse {
  ok: boolean;
  phase: Phase;
  msLeft: number;
  winner: -1 | 0 | 1 | null;
  players: NetPlayer[];
  flags: Flag[];
  evs: Eff[];
  fx: { seq: number; from: string; fx: Fx }[];
  fxSeq: number;
  needed: number;
}

export interface Unit {
  id: string;
  name: string;
  team: 0 | 1;
  role: RoleId;
  human: boolean;
  remote: boolean;
  bot: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  facing: 1 | -1;
  onGround: boolean;
  jumps: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldUntil: number;
  cd: number[];
  slowUntil: number;
  slowF: number;
  frozenUntil: number;
  weakUntil: number;
  boostUntil: number;
  speedUntil: number;
  tjUntil: number;
  invUntil: number;
  dashUntil: number;
  dashDir: number;
  dead: boolean;
  respawnAt: number;
  carry: number | null;
  buffSel: number;
  inX: number;
  wantJump: boolean;
  nextJump: number;
  thinkAt: number;
  castAt: number;
  atkAt: number;
  hurtAt: number;
  protectUntil: number;
}
