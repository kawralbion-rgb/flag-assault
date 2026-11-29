import { sfx as playSfx, type Sfx } from "@/lib/audio";
import type { TKey } from "@/lib/i18n";
import type { Action, Bindings } from "@/lib/settings";
import { thinkBot } from "./ai";
import {
  GROUND_Y,
  H,
  MATCH_SECONDS,
  PLATFORMS,
  ROLE_IDS,
  ROLE_STATS,
  W,
  ZONE_W,
  inZone,
  type RoleId,
} from "./constants";
import {
  allFlagsWinner,
  applyAct,
  countBase,
  initFlags,
  tickFlags,
  timeWinner,
  type Flag,
  type FlagAct,
} from "./rules";
import { ROLE_SKILLS, cy } from "./skills";
import type { Eff, Fx, Phase, SyncRequest, SyncResponse, Unit } from "./types";
import { render } from "./render";

export interface Proj {
  x: number;
  y: number;
  vx: number;
  vy: number;
  team: 0 | 1;
  owner: string;
  dmg: number;
  r: number;
  weak: number;
  color: string;
  size: number;
  life: number;
}
export interface Trap {
  x: number;
  y: number;
  team: 0 | 1;
  owner: string;
  until: number;
}
export interface FxLive extends Fx {
  t0: number;
}
export interface Msg {
  id: number;
  key: "stolen" | "captured" | "dropped" | "returned";
  team: number;
  name: string;
  at: number;
}

export interface Hud {
  phase: Phase;
  timeLeft: number;
  score: [number, number];
  myTeam: 0 | 1;
  hp: number;
  maxHp: number;
  shield: number;
  role: RoleId;
  skills: { name: TKey; remain: number; cd: number; key: Action }[];
  buffSel: number;
  carrying: boolean;
  deadIn: number;
  msgs: Msg[];
  winner: -1 | 0 | 1 | null;
  players: { name: string; team: number; role: RoleId; me: boolean }[];
  needed: number;
  connected: boolean;
  status: string[];
  online: boolean;
}

export interface EngineOpts {
  canvas: HTMLCanvasElement;
  mode: "local" | "online";
  role: RoleId;
  name: string;
  teamSize: number;
  room: string;
  getKeys: () => Bindings;
  onPause: (p: boolean) => void;
  onError: (e: "full" | "lost") => void;
}

const sign = (n: number) => (n >= 0 ? 1 : -1);
const approach = (v: number, target: number, step: number) =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

function mkUnit(
  id: string,
  name: string,
  team: 0 | 1,
  role: RoleId,
  o: { human?: boolean; remote?: boolean; bot?: boolean },
): Unit {
  const st = ROLE_STATS[role];
  return {
    id,
    name,
    team,
    role,
    human: !!o.human,
    remote: !!o.remote,
    bot: !!o.bot,
    x: 0,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    tx: 0,
    ty: GROUND_Y,
    facing: team === 0 ? 1 : -1,
    onGround: true,
    jumps: 0,
    hp: st.hp,
    maxHp: st.hp,
    shield: 0,
    shieldUntil: 0,
    cd: [0, 0, 0],
    slowUntil: 0,
    slowF: 1,
    frozenUntil: 0,
    weakUntil: 0,
    boostUntil: 0,
    speedUntil: 0,
    tjUntil: 0,
    invUntil: 0,
    dashUntil: 0,
    dashDir: 1,
    dead: false,
    respawnAt: 0,
    carry: null,
    buffSel: 0,
    inX: 0,
    wantJump: false,
    nextJump: 0,
    thinkAt: 0,
    castAt: 0,
    atkAt: -9,
    hurtAt: -9,
    protectUntil: 0,
  };
}

const BOT_NAMES = ["Nova", "Kira", "Bolt", "Rex", "Luna", "Zed", "Mako", "Ivy", "Orion", "Sage", "Tao", "Vex"];

export class Engine {
  opts: EngineOpts;
  online: boolean;
  units: Unit[] = [];
  me: Unit | null = null;
  myTeam: 0 | 1 = 0;
  flags: Flag[] = initFlags();
  projs: Proj[] = [];
  traps: Trap[] = [];
  fxs: FxLive[] = [];
  msgs: Msg[] = [];
  msgId = 0;
  time = 0;
  phase: Phase = "lobby";
  phaseEnd = 0;
  serverEndAt = 0;
  timeLeft = MATCH_SECONDS;
  winner: -1 | 0 | 1 | null = null;
  paused = false;
  camX = 0;
  needed = 0;
  connected = true;
  casterIsMe = false;

  private keys = new Set<string>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private destroyed = false;
  private actAt: Record<string, number> = {};

  // networking
  private pid = "";
  private room = "";
  private outActs: FlagAct[] = [];
  private outEvs: { to: string; e: Eff }[] = [];
  private outFx: Fx[] = [];
  private fxSince = 0;
  private netBusy = false;
  private netTimer: ReturnType<typeof setInterval> | null = null;
  private netFails = 0;
  private prevPhase: Phase = "lobby";

  constructor(opts: EngineOpts) {
    this.opts = opts;
    this.online = opts.mode === "online";
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    if (this.online) {
      this.connected = false;
      void this.join();
    } else {
      this.initLocal();
    }
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    if (this.netTimer) clearInterval(this.netTimer);
    if (this.online && this.pid) {
      void fetch(`/api/rooms/${this.room}/sync`, {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pid: this.pid, leave: true }),
      }).catch(() => undefined);
    }
  }

  // ---------- setup ----------
  private spawnX(team: number, i = Math.random() * 6) {
    const off = 110 + (i % 6) * 70;
    return team === 0 ? off : W - off;
  }

  private initLocal() {
    const n = Math.max(3, Math.min(6, this.opts.teamSize));
    const pr = this.opts.role;
    const allyRoles = ROLE_IDS.filter((r) => r !== pr);
    const roles: RoleId[] = [];
    for (let i = 0; i < n - 1; i++) roles.push(allyRoles[i % allyRoles.length]);
    this.myTeam = 0;
    const me = mkUnit("me", this.opts.name || "You", 0, pr, { human: true });
    me.x = this.spawnX(0, 0);
    this.me = me;
    this.units.push(me);
    roles.forEach((r, i) => {
      const u = mkUnit(`a${i}`, BOT_NAMES[i], 0, r, { bot: true });
      u.x = this.spawnX(0, i + 1);
      this.units.push(u);
    });
    [pr, ...roles].forEach((r, i) => {
      const u = mkUnit(`e${i}`, BOT_NAMES[6 + i], 1, r, { bot: true });
      u.x = this.spawnX(1, i);
      this.units.push(u);
    });
    this.flags = initFlags();
    this.phase = "countdown";
    this.phaseEnd = 3;
    this.timeLeft = 3;
  }

  private async join() {
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: this.opts.room, name: this.opts.name, role: this.opts.role }),
      });
      if (this.destroyed) return;
      if (!res.ok) {
        this.opts.onError(res.status === 409 ? "full" : "lost");
        return;
      }
      const j = (await res.json()) as { pid: string; team: 0 | 1; code: string };
      this.pid = j.pid;
      this.room = j.code;
      this.myTeam = j.team;
      const me = mkUnit(j.pid, this.opts.name || "You", j.team, this.opts.role, { human: true });
      me.x = this.spawnX(j.team);
      this.me = me;
      this.units.push(me);
      this.connected = true;
      this.phase = "lobby";
      this.netTimer = setInterval(() => void this.sync(), 90);
      void this.sync();
    } catch {
      if (!this.destroyed) this.opts.onError("lost");
    }
  }

  private async sync() {
    if (this.netBusy || this.destroyed || !this.me) return;
    this.netBusy = true;
    const me = this.me;
    const body: SyncRequest = {
      pid: this.pid,
      me: {
        x: me.x,
        y: me.y,
        vx: me.vx,
        vy: me.vy,
        f: me.facing,
        hp: me.hp,
        mhp: me.maxHp,
        dead: me.dead,
        inv: this.time < me.invUntil,
        frz: this.time < me.frozenUntil,
        sh: me.shield,
      },
      acts: this.outActs.splice(0),
      evs: this.outEvs.splice(0),
      fx: this.outFx.splice(0),
      fxSince: this.fxSince,
    };
    try {
      const res = await fetch(`/api/rooms/${this.room}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (this.destroyed) return;
      if (res.status === 404) {
        this.opts.onError("lost");
        return;
      }
      if (!res.ok) throw new Error("bad");
      this.applySync((await res.json()) as SyncResponse);
      this.netFails = 0;
      this.connected = true;
    } catch {
      this.netFails++;
      if (this.netFails > 3) this.connected = false;
      if (this.netFails > 60) this.opts.onError("lost");
    } finally {
      this.netBusy = false;
    }
  }

  private applySync(r: SyncResponse) {
    const me = this.me;
    if (!me) return;
    const nowMs = performance.now();
    this.needed = r.needed;
    this.serverEndAt = nowMs + r.msLeft;
    this.winner = r.winner;
    if (r.phase !== this.phase) {
      if (r.phase === "playing") this.resetForMatch();
      if (r.phase === "ended" && r.winner !== null) playSfx(r.winner === this.myTeam ? "win" : r.winner === -1 ? "click" : "lose");
      if (r.phase === "countdown" || r.phase === "lobby") this.resetForMatch(false);
    }
    this.phase = r.phase;

    const seen = new Set<string>();
    for (const p of r.players) {
      seen.add(p.id);
      if (p.id === this.pid) continue;
      let u = this.units.find((x) => x.id === p.id);
      if (!u) {
        u = mkUnit(p.id, p.name, p.team, p.role, { remote: true });
        u.x = p.x;
        u.y = p.y;
        this.units.push(u);
      }
      u.tx = p.x;
      u.ty = p.y;
      u.vx = p.vx;
      u.facing = p.f;
      u.hp = p.hp;
      u.maxHp = p.mhp;
      u.dead = p.dead;
      u.invUntil = p.inv ? this.time + 1 : 0;
      u.frozenUntil = p.frz ? this.time + 1 : 0;
      u.shield = p.sh;
      u.team = p.team;
    }
    this.units = this.units.filter((u) => u === me || seen.has(u.id));

    const prev = this.flags;
    this.flags = r.flags;
    this.diffFlags(prev, this.flags);
    this.syncCarry();

    for (const e of r.evs) this.applyEffect(me, e);
    for (const f of r.fx) this.addFx(f.fx, { net: false });
    this.fxSince = r.fxSeq;
  }

  private resetForMatch(full = true) {
    const me = this.me;
    if (!me) return;
    this.projs = [];
    this.traps = [];
    if (full) {
      me.dead = false;
      me.hp = me.maxHp;
      me.x = this.spawnX(me.team);
      me.y = GROUND_Y;
      me.vx = me.vy = 0;
      me.shield = 0;
      me.cd = [0, 0, 0];
      me.slowUntil = me.frozenUntil = me.weakUntil = me.boostUntil = me.speedUntil = me.tjUntil = me.invUntil = 0;
      me.protectUntil = this.time + 2;
    }
  }

  // ---------- input ----------
  private onBlur = () => this.keys.clear();

  private onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
    if (e.code === "Escape") {
      this.setPaused(!this.paused);
      return;
    }
    const k = this.opts.getKeys();
    const bound = Object.values(k).includes(e.code);
    if (bound || e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    const me = this.me;
    if (!me || this.paused || me.dead) return;
    if (e.code === k.jump && this.phase !== "ended") me.wantJump = true;
    else if (e.code === k.skill1) this.castSkill(me, 0);
    else if (e.code === k.skill2) this.castSkill(me, 1);
    else if (e.code === k.skill3) this.castSkill(me, 2);
    else if (e.code === k.swap) me.buffSel = (me.buffSel + 1) % 3;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  setPaused(p: boolean) {
    if (this.phase === "ended") return;
    this.paused = p;
    this.opts.onPause(p);
  }

  // ---------- main loop ----------
  private loop = (ts: number) => {
    if (this.destroyed) return;
    const dtReal = Math.min(0.1, (ts - (this.last || ts)) / 1000);
    this.last = ts;
    if (!(this.paused && !this.online)) {
      this.acc += dtReal;
      let steps = 0;
      while (this.acc >= 1 / 60 && steps < 5) {
        this.update(1 / 60);
        this.acc -= 1 / 60;
        steps++;
      }
      if (steps === 5) this.acc = 0;
    }
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private draw() {
    const c = this.opts.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render(this, ctx, w, h);
  }

  private update(dt: number) {
    this.time += dt;
    const t = this.time;
    const me = this.me;

    // phase handling
    if (!this.online) {
      if (this.phase === "countdown") {
        this.timeLeft = Math.max(0, this.phaseEnd - t);
        if (t >= this.phaseEnd) {
          this.phase = "playing";
          this.phaseEnd = t + MATCH_SECONDS;
        }
      } else if (this.phase === "playing") {
        this.timeLeft = Math.max(0, this.phaseEnd - t);
        const prevFlags = this.flags.map((f) => ({ ...f }));
        if (tickFlags(this.flags, t)) this.diffFlags(prevFlags, this.flags);
        const w = allFlagsWinner(this.flags);
        if (w !== null || t >= this.phaseEnd) {
          this.winner = w !== null ? w : timeWinner(this.flags);
          this.phase = "ended";
          playSfx(this.winner === this.myTeam ? "win" : this.winner === -1 ? "click" : "lose");
        }
      }
    } else {
      this.timeLeft = Math.max(0, (this.serverEndAt - performance.now()) / 1000);
    }

    // player input
    if (me) {
      me.inX = 0;
      const k = this.opts.getKeys();
      if (!this.paused && !me.dead && this.phase !== "ended") {
        if (this.keys.has(k.left)) me.inX -= 1;
        if (this.keys.has(k.right)) me.inX += 1;
        if (me.inX) me.facing = me.inX as 1 | -1;
      }
    }

    for (const u of this.units) {
      if (u.remote) {
        const k = Math.min(1, dt * 14);
        u.x += (u.tx - u.x) * k;
        u.y += (u.ty - u.y) * k;
        continue;
      }
      if (u.bot) thinkBot(this, u);
      this.stepUnit(u, dt);
    }

    this.stepFlags();
    this.stepProjs(dt);
    this.stepTraps();
    this.fxs = this.fxs.filter((f) => t - f.t0 < f.dur);
    this.msgs = this.msgs.filter((m) => t - m.at < 6);

    // camera
    if (me) {
      const c = this.opts.canvas;
      const scale = c.clientHeight / H;
      const viewW = c.clientWidth / scale;
      const target = Math.max(0, Math.min(W - viewW, me.x - viewW / 2 + me.facing * 60));
      this.camX += (target - this.camX) * Math.min(1, dt * 6);
    }
  }

  private stepUnit(u: Unit, dt: number) {
    const t = this.time;
    if (u.dead) {
      if (t >= u.respawnAt && (this.phase === "playing" || this.phase === "countdown" || this.phase === "lobby")) this.respawn(u);
      return;
    }
    if (u.shield > 0 && t > u.shieldUntil) u.shield = 0;
    const frozen = t < u.frozenUntil;
    let speed = ROLE_STATS[u.role].speed;
    if (t < u.slowUntil) speed *= u.slowF;
    if (t < u.speedUntil) speed *= 1.35;
    if (t < u.boostUntil) speed *= 1.1;
    if (u.carry !== null) speed *= 0.88;

    const dashing = t < u.dashUntil;
    if (frozen) u.vx = approach(u.vx, 0, 2500 * dt);
    else if (dashing) u.vx = u.dashDir * 760;
    else u.vx = approach(u.vx, u.inX * speed, (u.onGround ? 3200 : 1800) * dt);

    if (u.wantJump) {
      if (!frozen && (!u.bot || t >= u.nextJump)) {
        const maxJumps = t < u.tjUntil ? 3 : 2;
        if (u.onGround) {
          u.vy = -650;
          u.jumps = 1;
          u.onGround = false;
          if (u.bot) u.nextJump = t + 0.4;
          if (u === this.me) playSfx("jump");
        } else if (u.jumps < maxJumps) {
          u.vy = -600;
          u.jumps++;
          if (u.bot) u.nextJump = t + 0.4;
          if (u === this.me) playSfx("jump");
        }
      }
      u.wantJump = false;
    }

    u.vy = Math.min(1100, u.vy + 1800 * dt * (dashing ? 0.25 : 1));
    const prevY = u.y;
    u.x += u.vx * dt;
    u.y += u.vy * dt;
    u.x = Math.max(24, Math.min(W - 24, u.x));
    u.onGround = false;
    if (u.y >= GROUND_Y) {
      u.y = GROUND_Y;
      u.vy = 0;
      u.onGround = true;
    } else if (u.vy >= 0) {
      for (const p of PLATFORMS) {
        if (prevY <= p.y + 2 && u.y >= p.y && u.x + 12 > p.x && u.x - 12 < p.x + p.w) {
          u.y = p.y;
          u.vy = 0;
          u.onGround = true;
          break;
        }
      }
    }
    if (u.onGround) u.jumps = 0;
  }

  private respawn(u: Unit) {
    u.dead = false;
    u.hp = u.maxHp;
    u.x = this.spawnX(u.team);
    u.y = GROUND_Y;
    u.vx = u.vy = 0;
    u.shield = 0;
    u.slowUntil = u.frozenUntil = u.weakUntil = u.boostUntil = u.speedUntil = u.tjUntil = u.invUntil = 0;
    u.protectUntil = this.time + 2;
  }

  private die(u: Unit) {
    u.dead = true;
    u.hp = 0;
    u.respawnAt = this.time + 5;
    u.vx = 0;
    this.flagDo({ t: "drop", x: u.x, y: u.y }, u);
    this.addFx({ shape: "disc", x: u.x, y: u.y - 22, r: 40, color: "rgba(255,255,255,0.6)", dur: 0.4 }, { net: false });
    if (u === this.me || (this.me && Math.abs(u.x - this.me.x) < 600)) playSfx("die");
  }

  // ---------- flags ----------
  private stepFlags() {
    if (this.phase !== "playing") return;
    for (const u of this.units) {
      if (u.remote || u.dead) continue;
      if (this.online && u !== this.me) continue;
      for (const f of this.flags) {
        if (f.state === "carried") continue;
        const fx = f.x;
        const fy = f.y;
        if (Math.abs(u.x - fx) < 34 && Math.abs(u.y - fy) < 70) {
          if (f.owner !== u.team && u.carry === null) this.flagDo({ t: "grab", f: f.id }, u);
          else if (f.owner === u.team && f.state === "dropped") this.flagDo({ t: "ret", f: f.id }, u);
        }
      }
      if (u.carry !== null && inZone(u.team, u.x)) this.flagDo({ t: "cap" }, u);
    }
  }

  private flagDo(act: FlagAct, u: Unit) {
    if (this.online) {
      if (u !== this.me) return;
      const key = act.t + ("f" in act ? act.f : "");
      if (act.t !== "drop" && this.time - (this.actAt[key] ?? -9) < 0.4) return;
      this.actAt[key] = this.time;
      this.outActs.push(act);
      if (act.t === "drop") u.carry = null;
      return;
    }
    const prev = this.flags.map((f) => ({ ...f }));
    if (applyAct(this.flags, act, { id: u.id, team: u.team, x: u.x, y: u.y }, this.time)) {
      this.diffFlags(prev, this.flags);
      this.syncCarry();
    }
  }

  private syncCarry() {
    for (const u of this.units) {
      const f = this.flags.find((x) => x.state === "carried" && x.carrier === u.id);
      u.carry = f ? f.id : null;
    }
  }

  private diffFlags(prev: Flag[], next: Flag[]) {
    for (let i = 0; i < next.length; i++) {
      const p = prev[i];
      const n = next[i];
      if (!p || !n) continue;
      if (p.state !== "carried" && n.state === "carried") {
        const c = this.units.find((u) => u.id === n.carrier);
        this.pushMsg("stolen", c?.team ?? 0, c?.name ?? "?");
        playSfx("flag");
      } else if (p.state === "carried" && n.state === "base" && p.owner !== n.owner) {
        this.pushMsg("captured", n.owner, "");
        playSfx("capture");
      } else if (p.state === "carried" && n.state === "dropped") {
        this.pushMsg("dropped", n.owner, "");
      } else if (p.state === "dropped" && n.state === "base") {
        this.pushMsg("returned", n.owner, "");
      }
    }
  }

  private pushMsg(key: Msg["key"], team: number, name: string) {
    this.msgs.push({ id: ++this.msgId, key, team, name, at: this.time });
    if (this.msgs.length > 4) this.msgs.shift();
  }

  // ---------- combat API (used by skills & AI) ----------
  enemiesOf(u: Unit) {
    return this.units.filter((e) => e.team !== u.team && !e.dead);
  }
  alliesOf(u: Unit) {
    return this.units.filter((e) => e.team === u.team && !e.dead);
  }
  dmgOf(u: Unit, base: number) {
    return base * (this.time < u.weakUntil ? 0.5 : 1) * (this.time < u.boostUntil ? 1.3 : 1);
  }
  sfx(k: Sfx) {
    if (this.casterIsMe) playSfx(k);
  }

  castSkill(u: Unit, i: number) {
    const sk = ROLE_SKILLS[u.role][i];
    const t = this.time;
    if (!sk || u.dead || this.phase !== "playing" || t < u.cd[i] || t < u.frozenUntil) return false;
    this.casterIsMe = u === this.me;
    const ok = sk.cast(this, u);
    this.casterIsMe = false;
    if (ok) u.cd[i] = t + sk.cd;
    return ok;
  }

  send(target: Unit, e: Eff) {
    if (target.remote) {
      if (this.outEvs.length < 80) this.outEvs.push({ to: target.id, e });
    } else this.applyEffect(target, e);
  }

  applyEffect(u: Unit, e: Eff) {
    const t = this.time;
    if (u.dead) return;
    switch (e.k) {
      case "dmg": {
        if (t < u.protectUntil) return;
        let left = e.v;
        if (u.shield > 0) {
          const ab = Math.min(u.shield, left);
          u.shield -= ab;
          left -= ab;
        }
        u.hp -= left;
        u.hurtAt = t;
        this.addFx({ shape: "text", x: u.x, y: u.y - 60, r: 0, color: "#fca5a5", dur: 0.7, text: `-${Math.round(e.v)}` }, { net: false });
        if (u === this.me) playSfx("hit");
        if (u.hp <= 0) this.die(u);
        break;
      }
      case "heal":
        u.hp = Math.min(u.maxHp, u.hp + e.v);
        this.addFx({ shape: "text", x: u.x, y: u.y - 60, r: 0, color: "#86efac", dur: 0.7, text: `+${Math.round(e.v)}` }, { net: false });
        break;
      case "shield":
        u.shield = Math.max(u.shield, e.v);
        u.shieldUntil = t + e.d;
        break;
      case "slow":
        u.slowUntil = t + e.d;
        u.slowF = e.v;
        break;
      case "freeze":
        u.frozenUntil = t + e.d;
        u.vx = 0;
        if (u === this.me) playSfx("freeze");
        break;
      case "weak":
        u.weakUntil = t + e.d;
        break;
      case "boost":
        u.boostUntil = t + e.d;
        break;
      case "speed":
        u.speedUntil = t + e.d;
        break;
      case "tj":
        u.tjUntil = t + e.d;
        break;
      case "push":
        u.vx += e.v;
        u.vy = Math.min(u.vy, -240);
        u.onGround = false;
        break;
    }
  }

  shoot(u: Unit, p: Partial<Proj> & { vx: number; vy: number; dmg: number; r: number; color: string; size: number; life: number }) {
    const proj: Proj = {
      x: u.x + u.facing * 16,
      y: cy(u) - 4,
      team: u.team,
      owner: u.id,
      weak: 0,
      ...p,
    };
    this.projs.push(proj);
    if (this.online) {
      this.outFx.push({ shape: "proj", x: proj.x, y: proj.y, r: proj.size, color: proj.color, dur: proj.life, vx: proj.vx, vy: proj.vy });
    }
  }

  addFx(fx: Fx, o: { net?: boolean; local?: boolean } = {}) {
    if (o.local !== false) this.fxs.push({ ...fx, t0: this.time });
    if (this.online && o.net !== false && fx.shape !== "text") this.outFx.push(fx);
  }

  private stepProjs(dt: number) {
    const keep: Proj[] = [];
    for (const p of this.projs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      let hit = false;
      for (const e of this.units) {
        if (e.team === p.team || e.dead) continue;
        if (Math.abs(e.x - p.x) < 20 + p.size && Math.abs(cy(e) - p.y) < 30) {
          hit = true;
          break;
        }
      }
      if (hit || p.y >= GROUND_Y - 4) this.explode(p);
      else if (p.life > 0 && p.x > 0 && p.x < W) keep.push(p);
    }
    this.projs = keep;
  }

  private explode(p: Proj) {
    for (const e of this.units) {
      if (e.team === p.team || e.dead) continue;
      if (Math.hypot(e.x - p.x, cy(e) - p.y) <= p.r) {
        this.send(e, { k: "dmg", v: p.dmg, d: 0 });
        if (p.weak) this.send(e, { k: "weak", v: 0.5, d: p.weak });
      }
    }
    this.addFx({ shape: "disc", x: p.x, y: p.y, r: p.r, color: p.color + "99", dur: 0.3 }, { net: p.r > 40 });
  }

  private stepTraps() {
    const t = this.time;
    this.traps = this.traps.filter((tr) => {
      if (t > tr.until) return false;
      const foes = this.units.filter((e) => e.team !== tr.team && !e.dead);
      const trig = foes.find((e) => Math.abs(e.x - tr.x) < 36 && Math.abs(e.y - tr.y) < 60);
      if (!trig) return true;
      const victims = foes
        .filter((e) => Math.abs(e.x - tr.x) < 120)
        .sort((a, b) => Math.abs(a.x - tr.x) - Math.abs(b.x - tr.x))
        .slice(0, 2);
      const owner = this.units.find((u) => u.id === tr.owner);
      for (const v of victims) {
        this.send(v, { k: "slow", v: 0.3, d: 5 });
        this.send(v, { k: "dmg", v: owner ? this.dmgOf(owner, 6) : 6, d: 0 });
      }
      this.addFx({ shape: "ring", x: tr.x, y: tr.y - 10, r: 90, color: "#2dd4bf", dur: 0.5 });
      return false;
    });
  }

  // ---------- HUD ----------
  snapshot(): Hud {
    const me = this.me;
    const t = this.time;
    const sk = me ? ROLE_SKILLS[me.role] : [];
    const status: string[] = [];
    if (me) {
      if (t < me.slowUntil) status.push("slow");
      if (t < me.frozenUntil) status.push("frozen");
      if (t < me.boostUntil) status.push("boost");
      if (t < me.speedUntil) status.push("speed");
      if (t < me.tjUntil) status.push("tj");
      if (t < me.invUntil) status.push("inv");
      if (me.shield > 0) status.push("shield");
    }
    return {
      phase: this.phase,
      timeLeft: this.timeLeft,
      score: countBase(this.flags),
      myTeam: this.myTeam,
      hp: me?.hp ?? 0,
      maxHp: me?.maxHp ?? 1,
      shield: me?.shield ?? 0,
      role: me?.role ?? this.opts.role,
      skills: sk.map((s, i) => ({
        name: s.name,
        cd: s.cd,
        remain: me ? Math.max(0, me.cd[i] - t) : 0,
        key: `skill${i + 1}` as Action,
      })),
      buffSel: me?.buffSel ?? 0,
      carrying: !!me && me.carry !== null,
      deadIn: me && me.dead ? Math.max(0, me.respawnAt - t) : 0,
      msgs: [...this.msgs],
      winner: this.winner,
      players: this.units.map((u) => ({ name: u.name, team: u.team, role: u.role, me: u === me })),
      needed: this.needed,
      connected: this.connected,
      status,
      online: this.online,
    };
  }

  zoneOf(team: number) {
    return team === 0 ? [0, ZONE_W] : [W - ZONE_W, W];
  }
}
