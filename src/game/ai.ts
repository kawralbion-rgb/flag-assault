import { GROUND_Y, W, ZONE_W, inZone, zoneInner } from "./constants";
import type { Engine } from "./engine";
import { ROLE_SKILLS } from "./skills";
import type { Unit } from "./types";

const sign = (n: number) => (n >= 0 ? 1 : -1);
const dist = (a: Unit, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function flagGoal(g: Engine, u: Unit) {
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const f of g.flags) {
    if (f.state === "carried") continue;
    const wanted = f.owner !== u.team || f.state === "dropped";
    if (!wanted) continue;
    const d = Math.abs(f.x - u.x);
    if (d < bd) {
      bd = d;
      best = { x: f.x, y: f.y };
    }
  }
  return best;
}

function hash(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h % 100) / 100;
}

/**
 * Simple role-based AI.
 * Allies (player's team): protect flags, boost/support the player, attack, steal & deliver flags.
 * Enemies: attack the player's territory, steal & deliver flags, chase the player and companions.
 */
export function thinkBot(g: Engine, u: Unit) {
  u.inX = 0;
  u.wantJump = false;
  const t = g.time;
  if (u.dead || t < u.frozenUntil || g.phase !== "playing") return;

  const isAlly = u.team === g.myTeam;
  const role = u.role;
  const enemies = g.enemiesOf(u).filter((e) => e.invUntil <= t);

  let near: Unit | null = null;
  let nd = Infinity;
  for (const e of enemies) {
    const d = dist(u, e);
    if (d < nd) {
      nd = d;
      near = e;
    }
  }

  const enemyCarrier = enemies.find((e) => e.carry !== null) ?? null;
  const human = g.me && !g.me.dead && g.me.team === u.team ? g.me : null;
  const enemyHuman = g.me && !g.me.dead && g.me.team !== u.team && g.me.invUntil <= t ? g.me : null;

  let goal: { x: number; y: number } | null = null;
  let engage: Unit | null = null;
  let stop = 25;
  let raiding = false;

  if (u.carry !== null) {
    // Whoever holds a flag must go claim it in their own territory first.
    goal = { x: zoneInner(u.team), y: GROUND_Y };
    stop = 30;
  } else if (enemyCarrier && role !== "healer" && role !== "support") {
    engage = enemyCarrier; // chase the thief
  } else {
    const raider = isAlly ? role === "melee" || role === "ranged" : role === "melee" || role === "ranged" || role === "trapper";
    if (raider) {
      const fg = flagGoal(g, u);
      if (fg) {
        raiding = true;
        goal = fg;
        if (near && nd < 150 && Math.abs(fg.x - u.x) > 500 && role === "melee") engage = near;
      } else if (near) engage = near;
    } else if (role === "tank") {
      const intruder = isAlly ? enemies.find((e) => inZone(u.team, e.x, 350)) : undefined;
      if (intruder) engage = intruder; // protect the flags
      else if (near && nd < 600) engage = near;
      else if (isAlly) goal = { x: u.team === 0 ? 1500 : W - 1500, y: GROUND_Y };
      else goal = { x: g.myTeam === 0 ? ZONE_W + 150 : W - ZONE_W - 150, y: GROUND_Y };
      if (!isAlly && enemyHuman && dist(u, enemyHuman) < 600) engage = enemyHuman;
    } else if (role === "trapper") {
      // ally trapper guards the flags
      const patrol = (u.team === 0 ? 360 : W - 360) + Math.sin(t * 0.5 + hash(u.id) * 6) * 220;
      if (near && inZone(u.team, near.x, 300) && nd < 700) engage = near;
      else goal = { x: patrol, y: GROUND_Y };
    } else {
      // healer / support: follow the player (or the strongest ally) and support
      let leader: Unit | null = human;
      if (!leader) {
        let bd = Infinity;
        for (const a of g.alliesOf(u)) {
          if (a === u || a.role === "healer" || a.role === "support") continue;
          const d = dist(u, a);
          if (d < bd) {
            bd = d;
            leader = a;
          }
        }
      }
      if (leader) {
        goal = { x: leader.x - leader.facing * 70, y: leader.y };
        stop = 90;
      } else goal = { x: zoneInner(u.team), y: GROUND_Y };
    }
    if (!isAlly && (role === "melee" || role === "tank") && enemyHuman && dist(u, enemyHuman) < 450 && u.carry === null) {
      engage = enemyHuman;
    }
  }

  if (engage) {
    goal = { x: engage.x, y: engage.y };
    stop = role === "ranged" ? 0 : 55;
  }

  let retreat = false;
  if (goal) {
    const dx = goal.x - u.x;
    if (engage && role === "ranged") {
      const d = Math.abs(dx);
      if (d < 230) {
        u.inX = -sign(dx);
        retreat = true;
      } else if (d > 430) u.inX = sign(dx);
    } else if (Math.abs(dx) > stop) u.inX = sign(dx);

    if (goal.y < u.y - 60 && Math.abs(dx) < 260) u.wantJump = true;
    if (u.onGround && u.inX !== 0 && Math.random() < 0.004) u.wantJump = true;
    if (retreat && u.onGround && Math.random() < 0.02) u.wantJump = true;
  }

  if (near && nd < 450) u.facing = sign(near.x - u.x) as 1 | -1;
  else if (u.inX) u.facing = u.inX as 1 | -1;

  if (t < u.castAt) return;
  u.castAt = t + 0.2 + Math.random() * 0.15;

  const skills = ROLE_SKILLS[role];
  const allies = g.alliesOf(u);
  for (let i = 0; i < skills.length; i++) {
    if (t < u.cd[i]) continue;
    const sk = skills[i];
    let ok = false;
    switch (sk.ai) {
      case "attack":
        ok = !!near && nd <= sk.range && Math.abs(near.y - u.y) <= 120;
        break;
      case "heal":
        ok = allies.some((a) => Math.hypot(a.x - u.x, a.y - u.y) <= sk.range && a.hp < a.maxHp * 0.7);
        break;
      case "shield":
        ok = !!near && nd <= sk.range;
        break;
      case "buff": {
        const others = allies.filter((a) => a !== u && dist(u, a) <= sk.range);
        const humanNear = !!human && dist(u, human) <= sk.range;
        ok = others.length > 0 && ((!!near && nd < 600) || others.some((a) => a.carry !== null) || humanNear);
        if (ok && sk.id === "buff") u.buffSel = Math.floor(Math.random() * 3);
        break;
      }
      case "dash":
        ok = (retreat && !!near && nd < 170) || (!engage && !!goal && Math.abs(goal.x - u.x) > 600 && u.onGround);
        break;
      case "trap":
        ok = !!near && nd <= sk.range && nd > 80;
        break;
      case "stealth":
        ok = u.invUntil <= t && (raiding || u.carry !== null) && !!near && nd < sk.range;
        break;
      case "freeze": {
        const c = enemies.filter((e) => dist(u, e) <= sk.range).length;
        ok = c >= 2 || (!!enemyCarrier && dist(u, enemyCarrier) <= sk.range);
        break;
      }
    }
    if (ok && g.castSkill(u, i)) break;
  }
}
