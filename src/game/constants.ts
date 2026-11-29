export const W = 3600;
export const H = 720;
export const GROUND_Y = 640;
export const ZONE_W = 700;
export const MATCH_SECONDS = 180;
export const FLAGS_PER_TEAM = 5;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;

export const TEAM_COLORS = ["#3b82f6", "#ef4444"] as const;
export const TEAM_DARK = ["#1e3a8a", "#7f1d1d"] as const;

export type RoleId = "tank" | "healer" | "ranged" | "melee" | "support" | "trapper";
export const ROLE_IDS: RoleId[] = ["tank", "healer", "ranged", "melee", "support", "trapper"];

export interface RoleStats {
  hp: number;
  speed: number;
  color: string;
  icon: string;
}

const MELEE_SPEED = 220;
export const ROLE_STATS: Record<RoleId, RoleStats> = {
  tank: { hp: 240, speed: 195, color: "#94a3b8", icon: "🛡️" },
  healer: { hp: 110, speed: 225, color: "#4ade80", icon: "💚" },
  ranged: { hp: 100, speed: MELEE_SPEED * 1.3, color: "#c084fc", icon: "🏹" },
  melee: { hp: 170, speed: MELEE_SPEED, color: "#fb923c", icon: "⚔️" },
  support: { hp: 125, speed: 232, color: "#fde047", icon: "✨" },
  trapper: { hp: 105, speed: 238, color: "#2dd4bf", icon: "🪤" },
};

export interface Platform {
  x: number;
  y: number;
  w: number;
}

const half: Platform[] = [
  { x: 120, y: 520, w: 220 },
  { x: 430, y: 420, w: 220 },
  { x: 780, y: 540, w: 240 },
  { x: 1090, y: 440, w: 220 },
  { x: 1380, y: 540, w: 200 },
];
export const PLATFORMS: Platform[] = [
  ...half,
  ...half.map((p) => ({ x: W - p.x - p.w, y: p.y, w: p.w })),
  { x: 1650, y: 410, w: 300 },
  { x: 1500, y: 300, w: 160 },
  { x: 1940, y: 300, w: 160 },
];

export const MAX_SLOTS = 10;

export function slotPos(team: number, slot: number) {
  const x = team === 0 ? 70 + slot * 62 : W - 70 - slot * 62;
  return { x, y: GROUND_Y };
}

export function inZone(team: number, x: number, margin = 0) {
  return team === 0 ? x <= ZONE_W + margin : x >= W - ZONE_W - margin;
}

export function zoneInner(team: number) {
  return team === 0 ? ZONE_W - 160 : W - ZONE_W + 160;
}
