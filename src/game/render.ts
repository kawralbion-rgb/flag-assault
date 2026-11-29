import { GROUND_Y, H, PLATFORMS, ROLE_STATS, TEAM_COLORS, TEAM_DARK, W, ZONE_W } from "./constants";
import type { Engine } from "./engine";
import { cy } from "./skills";
import type { Unit } from "./types";

function mountains(ctx: CanvasRenderingContext2D, camX: number, viewW: number, base: number, amp: number, speed: number, color: string, seed: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= viewW + 40; x += 40) {
    const wx = x + camX * speed;
    const y = base - Math.abs(Math.sin(wx * 0.004 + seed + Math.sin(wx * 0.0013 + seed))) * amp;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(viewW + 40, H);
  ctx.closePath();
  ctx.fill();
}

function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, time: number, dim = false) {
  ctx.save();
  if (dim) ctx.globalAlpha = 0.6 + Math.sin(time * 10) * 0.3;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 54);
  ctx.stroke();
  const wv = Math.sin(time * 5 + x) * 3;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 54);
  ctx.quadraticCurveTo(x + 14, y - 54 + wv, x + 28, y - 44 + wv);
  ctx.quadraticCurveTo(x + 14, y - 40 - wv, x, y - 32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawUnit(g: Engine, ctx: CanvasRenderingContext2D, u: Unit) {
  const t = g.time;
  const friendly = u.team === g.myTeam;
  const inv = t < u.invUntil;
  if (inv && !friendly) return;
  const st = ROLE_STATS[u.role];
  ctx.save();
  if (inv) ctx.globalAlpha = 0.35;
  if (t < u.protectUntil && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.5;
  const frozen = t < u.frozenUntil;
  const moving = Math.abs(u.vx) > 25 && u.onGround;
  const swing = Math.sin(t * 16) * 6 * (moving ? 1 : 0);
  const x = u.x;
  const y = u.y;
  const col = TEAM_COLORS[u.team];
  const dark = TEAM_DARK[u.team];

  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(x, GROUND_Y + 2, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // legs
  ctx.fillStyle = dark;
  ctx.fillRect(x - 10, y - 12, 8, 12 - Math.max(0, swing));
  ctx.fillRect(x + 2, y - 12, 8, 12 + Math.min(0, swing));
  // body
  const bodyW = u.role === "tank" ? 32 : 26;
  ctx.fillStyle = frozen ? "#bfdbfe" : t - u.hurtAt < 0.12 ? "#ffffff" : col;
  ctx.beginPath();
  ctx.roundRect(x - bodyW / 2, y - 38, bodyW, 28, 6);
  ctx.fill();
  ctx.fillStyle = st.color;
  ctx.fillRect(x - bodyW / 2, y - 24, bodyW, 5);
  // head
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.arc(x, y - 46, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.fillRect(x + u.facing * 3 - 1.5, y - 48, 3, 3);
  // weapon
  const atk = t - u.atkAt < 0.2;
  ctx.strokeStyle = u.role === "melee" ? "#e5e7eb" : u.role === "ranged" ? "#a16207" : st.color;
  ctx.lineWidth = u.role === "melee" ? 4 : 3;
  ctx.beginPath();
  if (u.role === "ranged") {
    ctx.arc(x + u.facing * 16, y - 28, 12, -Math.PI / 2 + (u.facing < 0 ? Math.PI : 0), Math.PI / 2 + (u.facing < 0 ? Math.PI : 0));
  } else if (u.role === "tank") {
    ctx.fillStyle = st.color;
    ctx.fillRect(x + u.facing * 16 - 5, y - 38, 10, 24);
  } else {
    const a = atk ? -1.2 + ((t - u.atkAt) / 0.2) * 2.4 : -0.6;
    const len = u.role === "melee" ? 34 : 22;
    ctx.moveTo(x + u.facing * 10, y - 26);
    ctx.lineTo(x + u.facing * (10 + Math.cos(a) * len), y - 26 + Math.sin(a) * len);
  }
  ctx.stroke();

  // status effects
  if (u.shield > 0) {
    ctx.strokeStyle = "rgba(125,211,252,0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, cy(u), 36, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (frozen) {
    ctx.fillStyle = "rgba(147,197,253,0.55)";
    ctx.beginPath();
    ctx.roundRect(x - 22, y - 62, 44, 66, 8);
    ctx.fill();
  }
  if (t < u.slowUntil) {
    ctx.fillStyle = "rgba(45,212,191,0.5)";
    ctx.beginPath();
    ctx.ellipse(x, GROUND_Y + 2, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (t < u.boostUntil || t < u.speedUntil) {
    ctx.fillStyle = "rgba(250,204,21,0.85)";
    ctx.font = "14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⚡", x + 22, y - 50);
  }
  ctx.restore();

  // labels (not faded)
  ctx.save();
  if (inv) ctx.globalAlpha = 0.6;
  const barW = 44;
  const by = y - 82;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - barW / 2, by, barW, 6);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#4ade80" : frac > 0.25 ? "#facc15" : "#ef4444";
  ctx.fillRect(x - barW / 2, by, barW * frac, 6);
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.lineWidth = 3;
  const label = `${st.icon} ${u.name}`;
  ctx.strokeText(label, x, by - 5);
  ctx.fillText(label, x, by - 5);
  if (u === g.me) {
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.moveTo(x, by - 30);
    ctx.lineTo(x - 6, by - 40);
    ctx.lineTo(x + 6, by - 40);
    ctx.fill();
  }
  ctx.restore();
}

export function render(g: Engine, ctx: CanvasRenderingContext2D, w: number, h: number) {
  const scale = h / H;
  const viewW = w / scale;
  const camX = g.camX;
  const t = g.time;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1e1b4b");
  sky.addColorStop(0.55, "#6d28d9");
  sky.addColorStop(1, "#fb7185");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.scale(scale, scale);
  // parallax
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 50; i++) {
    const px = (((i * 211) % 1700) - camX * 0.08 + 1700 * 10) % 1700;
    ctx.fillRect(px * (viewW / 1700), (i * 53) % 320, 2, 2);
  }
  mountains(ctx, camX, viewW, 560, 170, 0.3, "#4c1d95", 1);
  mountains(ctx, camX, viewW, 650, 120, 0.55, "#2e1065", 3);

  ctx.translate(-camX, 0);

  // zones
  for (let team = 0; team < 2; team++) {
    const [x0, x1] = g.zoneOf(team);
    ctx.fillStyle = team === 0 ? "rgba(59,130,246,0.16)" : "rgba(239,68,68,0.16)";
    ctx.fillRect(x0, 0, x1 - x0, GROUND_Y);
    ctx.strokeStyle = TEAM_COLORS[team];
    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    const lx = team === 0 ? ZONE_W : W - ZONE_W;
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ground
  const gg = ctx.createLinearGradient(0, GROUND_Y, 0, H);
  gg.addColorStop(0, "#365314");
  gg.addColorStop(0.12, "#3f2a1d");
  gg.addColorStop(1, "#1c1410");
  ctx.fillStyle = gg;
  ctx.fillRect(camX - 20, GROUND_Y, viewW + 40, H - GROUND_Y);
  ctx.fillStyle = "#65a30d";
  ctx.fillRect(camX - 20, GROUND_Y, viewW + 40, 6);

  // platforms
  for (const p of PLATFORMS) {
    if (p.x > camX + viewW || p.x + p.w < camX) continue;
    ctx.fillStyle = "#57534e";
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, 16, 5);
    ctx.fill();
    ctx.fillStyle = "#84cc16";
    ctx.fillRect(p.x + 2, p.y, p.w - 4, 4);
  }

  // flags
  for (const f of g.flags) {
    const col = TEAM_COLORS[f.owner];
    if (f.state === "carried") {
      const c = g.units.find((u) => u.id === f.carrier);
      if (c && !c.dead) drawFlag(ctx, c.x - c.facing * 18, c.y - 18, col, t);
    } else {
      drawFlag(ctx, f.x, f.y, col, t, f.state === "dropped");
    }
  }

  // traps (visible to own team)
  for (const tr of g.traps) {
    if (tr.team !== g.myTeam) continue;
    ctx.fillStyle = "rgba(45,212,191,0.8)";
    ctx.beginPath();
    ctx.ellipse(tr.x, tr.y - 3, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // units
  for (const u of g.units) if (!u.dead && u !== g.me) drawUnit(g, ctx, u);
  if (g.me && !g.me.dead) drawUnit(g, ctx, g.me);

  // projectiles
  for (const p of g.projs) {
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = Math.max(2, p.size / 2);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // fx
  for (const f of g.fxs) {
    const age = t - f.t0;
    const a = Math.min(1, age / f.dur);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - a);
    switch (f.shape) {
      case "ring":
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.3 + 0.7 * a), 0, Math.PI * 2);
        ctx.stroke();
        break;
      case "disc":
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.4 + 0.6 * Math.min(1, a * 2.5)), 0, Math.PI * 2);
        ctx.fill();
        break;
      case "slash": {
        const dir = f.vx ?? 1;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        const base = dir > 0 ? 0 : Math.PI;
        ctx.arc(f.x - dir * f.r * 0.5, f.y, f.r * 0.9, base - 1 + a * 0.4, base + 1 - a * 0.4, dir < 0);
        ctx.stroke();
        break;
      }
      case "proj": {
        const px = f.x + (f.vx ?? 0) * age;
        const py = f.y + (f.vy ?? 0) * age;
        ctx.globalAlpha = 1;
        ctx.fillStyle = f.color;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = Math.max(2, f.r / 2);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - (f.vx ?? 0) * 0.03, py - (f.vy ?? 0) * 0.03);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, f.r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "text":
        ctx.fillStyle = f.color;
        ctx.strokeStyle = "rgba(0,0,0,0.7)";
        ctx.lineWidth = 3;
        ctx.font = "bold 16px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.strokeText(f.text ?? "", f.x, f.y - 34 * a);
        ctx.fillText(f.text ?? "", f.x, f.y - 34 * a);
        break;
    }
    ctx.restore();
  }
  ctx.restore();

  // minimap (screen space)
  const mw = Math.min(320, w * 0.4);
  const mh = 38;
  const mx = 14;
  const my = h - mh - 14;
  const k = mw / W;
  ctx.save();
  ctx.fillStyle = "rgba(15,23,42,0.7)";
  ctx.beginPath();
  ctx.roundRect(mx - 4, my - 4, mw + 8, mh + 8, 8);
  ctx.fill();
  ctx.fillStyle = "rgba(59,130,246,0.35)";
  ctx.fillRect(mx, my, ZONE_W * k, mh);
  ctx.fillStyle = "rgba(239,68,68,0.35)";
  ctx.fillRect(mx + (W - ZONE_W) * k, my, ZONE_W * k, mh);
  for (const f of g.flags) {
    let fx = f.x;
    if (f.state === "carried") {
      const c = g.units.find((u) => u.id === f.carrier);
      if (c) fx = c.x;
    }
    ctx.fillStyle = TEAM_COLORS[f.owner];
    ctx.fillRect(mx + fx * k - 2, my + mh - 14, 5, 8);
  }
  for (const u of g.units) {
    if (u.dead || (u.team !== g.myTeam && g.time < u.invUntil)) continue;
    ctx.fillStyle = u === g.me ? "#fde047" : TEAM_COLORS[u.team];
    ctx.beginPath();
    ctx.arc(mx + u.x * k, my + 12, u === g.me ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.7)";
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + camX * k, my, viewW * k, mh);
  ctx.restore();
}
