import type { TKey } from "@/lib/i18n";
import type { RoleId } from "./constants";
import type { Engine } from "./engine";
import type { Unit } from "./types";

export type AiKind = "attack" | "heal" | "shield" | "buff" | "dash" | "trap" | "stealth" | "freeze";

export interface SkillDef {
  id: string;
  name: TKey;
  cd: number;
  ai: AiKind;
  range: number;
  cast: (g: Engine, u: Unit) => boolean;
}

export const cy = (u: Unit) => u.y - 22;

function near(list: Unit[], x: number, y: number, r: number) {
  return list.filter((e) => Math.hypot(e.x - x, cy(e) - y) <= r);
}

const sign = (n: number) => (n >= 0 ? 1 : -1);

const slam: SkillDef = {
  id: "slam",
  name: "sk_slam",
  cd: 4,
  ai: "attack",
  range: 120,
  cast(g, u) {
    for (const e of near(g.enemiesOf(u), u.x, cy(u), 130)) {
      g.send(e, { k: "dmg", v: g.dmgOf(u, 10), d: 0 });
      g.send(e, { k: "slow", v: 0.5, d: 3 });
      g.send(e, { k: "push", v: sign(e.x - u.x) * 260, d: 0 });
    }
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 130, color: "#94a3b8", dur: 0.4 });
    g.sfx("slash");
    return true;
  },
};

const quake: SkillDef = {
  id: "quake",
  name: "sk_quake",
  cd: 12,
  ai: "attack",
  range: 300,
  cast(g, u) {
    for (const e of near(g.enemiesOf(u), u.x, cy(u), 320)) g.send(e, { k: "slow", v: 0.4, d: 5 });
    g.addFx({ shape: "disc", x: u.x, y: u.y - 4, r: 320, color: "rgba(148,163,184,0.45)", dur: 0.6 });
    g.sfx("freeze");
    return true;
  },
};

const bulwark: SkillDef = {
  id: "bulwark",
  name: "sk_bulwark",
  cd: 15,
  ai: "shield",
  range: 380,
  cast(g, u) {
    for (const a of near(g.alliesOf(u), u.x, cy(u), 260)) g.send(a, { k: "shield", v: 45, d: 6 });
    g.addFx({ shape: "disc", x: u.x, y: cy(u), r: 260, color: "rgba(125,211,252,0.35)", dur: 0.6 });
    g.sfx("buff");
    return true;
  },
};

const heal: SkillDef = {
  id: "heal",
  name: "sk_heal",
  cd: 3,
  ai: "heal",
  range: 240,
  cast(g, u) {
    for (const a of near(g.alliesOf(u), u.x, cy(u), 240)) g.send(a, { k: "heal", v: 40, d: 0 });
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 240, color: "#4ade80", dur: 0.5 });
    g.sfx("heal");
    return true;
  },
};

const boost: SkillDef = {
  id: "boost",
  name: "sk_boost",
  cd: 12,
  ai: "buff",
  range: 320,
  cast(g, u) {
    for (const a of near(g.alliesOf(u), u.x, cy(u), 320)) {
      g.send(a, { k: "boost", v: 1.3, d: 5 });
      g.send(a, { k: "speed", v: 1.3, d: 5 });
    }
    g.addFx({ shape: "disc", x: u.x, y: cy(u), r: 320, color: "rgba(250,204,21,0.3)", dur: 0.6 });
    g.sfx("buff");
    return true;
  },
};

const wave: SkillDef = {
  id: "wave",
  name: "sk_wave",
  cd: 10,
  ai: "attack",
  range: 200,
  cast(g, u) {
    for (const e of near(g.enemiesOf(u), u.x, cy(u), 240)) {
      g.send(e, { k: "push", v: sign(e.x - u.x) * 650, d: 0 });
      g.send(e, { k: "dmg", v: g.dmgOf(u, 5), d: 0 });
    }
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 240, color: "#bbf7d0", dur: 0.45 });
    g.sfx("hit");
    return true;
  },
};

const triple: SkillDef = {
  id: "triple",
  name: "sk_triple",
  cd: 3,
  ai: "attack",
  range: 520,
  cast(g, u) {
    for (const a of [-0.1, 0, 0.1]) {
      g.shoot(u, {
        vx: Math.cos(a) * 820 * u.facing,
        vy: Math.sin(a) * 820,
        dmg: g.dmgOf(u, 14),
        r: 55,
        color: "#e9d5ff",
        size: 5,
        life: 0.8,
      });
    }
    g.sfx("shoot");
    return true;
  },
};

const dash: SkillDef = {
  id: "dash",
  name: "sk_dash",
  cd: 2,
  ai: "dash",
  range: 0,
  cast(g, u) {
    u.dashUntil = g.time + 0.2;
    u.dashDir = u.inX || u.facing;
    u.vy = Math.min(u.vy, -40);
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 40, color: "#c084fc", dur: 0.25 });
    g.sfx("jump");
    return true;
  },
};

const big: SkillDef = {
  id: "big",
  name: "sk_big",
  cd: 30,
  ai: "attack",
  range: 600,
  cast(g, u) {
    g.shoot(u, {
      vx: 700 * u.facing,
      vy: 0,
      dmg: g.dmgOf(u, 25),
      r: 140,
      weak: 6,
      color: "#f0abfc",
      size: 10,
      life: 1.2,
    });
    g.sfx("shoot");
    return true;
  },
};

const sword: SkillDef = {
  id: "sword",
  name: "sk_sword",
  cd: 3,
  ai: "attack",
  range: 115,
  cast(g, u) {
    const cx = u.x + u.facing * 45;
    for (const e of near(g.enemiesOf(u), cx, cy(u), 115)) {
      g.send(e, { k: "dmg", v: g.dmgOf(u, 24), d: 0 });
      g.send(e, { k: "push", v: u.facing * 120, d: 0 });
    }
    g.addFx({ shape: "slash", x: cx, y: cy(u), r: 115, color: "#fdba74", dur: 0.25, vx: u.facing });
    g.sfx("slash");
    u.atkAt = g.time;
    return true;
  },
};

const great: SkillDef = {
  id: "great",
  name: "sk_great",
  cd: 10,
  ai: "attack",
  range: 100,
  cast(g, u) {
    let best: Unit | null = null;
    let bd = 105;
    for (const e of g.enemiesOf(u)) {
      const d = Math.hypot(e.x - u.x, cy(e) - cy(u));
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (!best) return false;
    g.send(best, { k: "dmg", v: g.dmgOf(u, 72), d: 0 });
    g.send(best, { k: "push", v: sign(best.x - u.x) * 300, d: 0 });
    g.addFx({ shape: "slash", x: best.x, y: cy(best), r: 80, color: "#fb923c", dur: 0.4, vx: sign(best.x - u.x) });
    g.sfx("hit");
    u.atkAt = g.time;
    return true;
  },
};

const sheal: SkillDef = {
  id: "sheal",
  name: "sk_sheal",
  cd: 5,
  ai: "heal",
  range: 240,
  cast(g, u) {
    for (const a of near(g.alliesOf(u), u.x, cy(u), 240)) g.send(a, { k: "heal", v: 20, d: 0 });
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 240, color: "#bef264", dur: 0.5 });
    g.sfx("heal");
    return true;
  },
};

const bolt: SkillDef = {
  id: "bolt",
  name: "sk_bolt",
  cd: 1.5,
  ai: "attack",
  range: 450,
  cast(g, u) {
    g.shoot(u, { vx: 700 * u.facing, vy: 0, dmg: g.dmgOf(u, 12), r: 28, color: "#fde047", size: 6, life: 0.8 });
    g.sfx("shoot");
    return true;
  },
};

const buff: SkillDef = {
  id: "buff",
  name: "sk_buff",
  cd: 20,
  ai: "buff",
  range: 320,
  cast(g, u) {
    const sel = u.buffSel % 3;
    for (const a of near(g.alliesOf(u), u.x, cy(u), 320)) {
      if (sel === 0) g.send(a, { k: "speed", v: 1.4, d: 15 });
      else if (sel === 1) g.send(a, { k: "tj", v: 1, d: 15 });
      else g.send(a, { k: "shield", v: 35, d: 15 });
    }
    const col = ["rgba(56,189,248,0.3)", "rgba(232,121,249,0.3)", "rgba(125,211,252,0.35)"][sel];
    g.addFx({ shape: "disc", x: u.x, y: cy(u), r: 320, color: col, dur: 0.6 });
    g.sfx("buff");
    return true;
  },
};

const trap: SkillDef = {
  id: "trap",
  name: "sk_trap",
  cd: 5,
  ai: "trap",
  range: 500,
  cast(g, u) {
    const mine = g.traps.filter((t) => t.team === u.team);
    if (mine.length >= 5) g.traps.splice(g.traps.indexOf(mine[0]), 1);
    g.traps.push({ x: u.x, y: u.y, team: u.team, owner: u.id, until: g.time + 30 });
    g.addFx({ shape: "ring", x: u.x, y: u.y - 6, r: 30, color: "#2dd4bf", dur: 0.3 }, { net: false });
    g.sfx("click");
    return true;
  },
};

const shadow: SkillDef = {
  id: "shadow",
  name: "sk_shadow",
  cd: 25,
  ai: "stealth",
  range: 700,
  cast(g, u) {
    u.invUntil = g.time + 15;
    g.addFx({ shape: "ring", x: u.x, y: cy(u), r: 60, color: "#475569", dur: 0.4 });
    g.sfx("buff");
    return true;
  },
};

const freeze: SkillDef = {
  id: "freeze",
  name: "sk_freeze",
  cd: 30,
  ai: "freeze",
  range: 450,
  cast(g, u) {
    for (const e of near(g.enemiesOf(u), u.x, cy(u), 450)) g.send(e, { k: "freeze", v: 1, d: 10 });
    g.addFx({ shape: "disc", x: u.x, y: cy(u), r: 450, color: "rgba(147,197,253,0.35)", dur: 0.8 });
    g.sfx("freeze");
    return true;
  },
};

export const ROLE_SKILLS: Record<RoleId, SkillDef[]> = {
  tank: [slam, quake, bulwark],
  healer: [heal, boost, wave],
  ranged: [triple, dash, big],
  melee: [sword, great],
  support: [sheal, bolt, buff],
  trapper: [trap, shadow, freeze],
};
