"use client";

import { useEffect, useRef, useState } from "react";
import { Engine, type Hud } from "@/game/engine";
import { TEAM_COLORS, type RoleId } from "@/game/constants";
import { startMusic, stopMusic } from "@/lib/audio";
import type { TKey } from "@/lib/i18n";
import { keyLabel, useSettings } from "@/lib/settings";

export interface GameConfig {
  mode: "local" | "online";
  role: RoleId;
  name: string;
  teamSize: number;
  room: string;
}

export const SKILL_ICONS: Partial<Record<TKey, string>> = {
  sk_slam: "💥",
  sk_quake: "🌋",
  sk_bulwark: "🛡️",
  sk_heal: "💚",
  sk_boost: "⚡",
  sk_wave: "🌊",
  sk_triple: "🏹",
  sk_dash: "💨",
  sk_big: "🎯",
  sk_sword: "⚔️",
  sk_great: "🗡️",
  sk_sheal: "✨",
  sk_bolt: "🔮",
  sk_buff: "🎵",
  sk_trap: "🪤",
  sk_shadow: "👤",
  sk_freeze: "❄️",
};

const BUFF_KEYS: TKey[] = ["buff_speed", "buff_tj", "buff_shield"];
const STATUS_ICONS: Record<string, string> = {
  slow: "🐌",
  frozen: "🧊",
  boost: "⚡",
  speed: "👟",
  tj: "🦘",
  inv: "👤",
  shield: "🛡️",
};

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function GameView({
  config,
  onExit,
  onRestart,
}: {
  config: GameConfig;
  onExit: (err?: string) => void;
  onRestart: () => void;
}) {
  const { t, keys, keysRef, volume, setVol } = useSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [paused, setPaused] = useState(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine({
      canvas,
      mode: config.mode,
      role: config.role,
      name: config.name,
      teamSize: config.teamSize,
      room: config.room,
      getKeys: () => keysRef.current,
      onPause: setPaused,
      onError: (e) => exitRef.current(e),
    });
    engineRef.current = engine;
    startMusic();
    const iv = setInterval(() => setHud(engine.snapshot()), 100);
    return () => {
      clearInterval(iv);
      stopMusic();
      engine.destroy();
      engineRef.current = null;
    };
  }, [config, keysRef]);

  const myTeam = hud?.myTeam ?? 0;
  const lobbyWait = hud && hud.online && (hud.phase === "lobby" || hud.phase === "countdown");

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black">
      <canvas ref={canvasRef} className="h-full w-full" />

      {hud && (
        <>
          {/* scoreboard */}
          <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-stretch gap-0 overflow-hidden rounded-2xl border border-white/20 bg-black/60 shadow-xl backdrop-blur">
            <div className="flex items-center gap-2 px-4 py-2" style={{ background: TEAM_COLORS[0] + "55" }}>
              <span className="text-xs font-bold uppercase">{t("blue")}{myTeam === 0 ? ` (${t("you")})` : ""}</span>
              <span className="text-3xl font-black tabular-nums">🚩{hud.score[0]}</span>
            </div>
            <div className="flex min-w-24 flex-col items-center justify-center px-4 py-1">
              <span className="text-[10px] uppercase tracking-widest text-violet-200">{t("timeLeft")}</span>
              <span className="text-2xl font-black tabular-nums">{fmt(hud.phase === "playing" ? hud.timeLeft : hud.phase === "ended" ? 0 : 180)}</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-2" style={{ background: TEAM_COLORS[1] + "55" }}>
              <span className="text-3xl font-black tabular-nums">{hud.score[1]}🚩</span>
              <span className="text-xs font-bold uppercase">{t("red")}{myTeam === 1 ? ` (${t("you")})` : ""}</span>
            </div>
          </div>

          {/* player panel */}
          <div className="pointer-events-none absolute top-3 left-3 w-60 rounded-2xl border border-white/15 bg-black/55 p-3 backdrop-blur">
            <div className="flex items-center justify-between text-sm font-bold">
              <span>{t(`role_${hud.role}` as const)}</span>
              <span className="tabular-nums">
                {Math.ceil(hud.hp)}/{hud.maxHp}
                {hud.shield > 0 ? ` +${Math.ceil(hud.shield)}` : ""}
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-gradient-to-r from-green-500 to-lime-300 transition-[width]"
                style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
              />
            </div>
            <div className="mt-2 flex min-h-6 gap-1 text-lg">
              {hud.status.map((s) => (
                <span key={s}>{STATUS_ICONS[s]}</span>
              ))}
            </div>
          </div>

          {/* messages */}
          <div className="pointer-events-none absolute top-28 left-3 flex w-72 flex-col gap-1">
            {hud.msgs.map((m) => (
              <div
                key={m.id}
                className="fa-pop rounded-lg border-l-4 bg-black/60 px-3 py-1.5 text-sm font-bold"
                style={{ borderColor: TEAM_COLORS[m.team as 0 | 1] }}
              >
                {m.key === "stolen" && t("msg_stolen", { name: m.name })}
                {m.key === "captured" && t("msg_captured", { team: m.team === 0 ? t("blue") : t("red") })}
                {m.key === "dropped" && t("msg_dropped")}
                {m.key === "returned" && t("msg_returned")}
              </div>
            ))}
          </div>

          <div className="pointer-events-none absolute top-3 right-3 rounded-xl bg-black/50 px-3 py-2 text-xs text-violet-200">
            <kbd className="rounded bg-white/20 px-1.5 font-bold">Esc</kbd> {t("paused")}
          </div>

          {/* carrying banner */}
          {hud.carrying && (
            <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 animate-pulse rounded-full bg-yellow-400 px-5 py-2 font-black text-black shadow-lg">
              🚩 {t("carrying")}
            </div>
          )}

          {/* skill bar */}
          <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-end gap-3">
            {hud.skills.map((s) => {
              const frac = s.cd > 0 ? Math.min(1, s.remain / s.cd) : 0;
              return (
                <div key={s.name} className="flex flex-col items-center">
                  <div
                    className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border-2 text-3xl backdrop-blur ${
                      s.remain <= 0 ? "border-fuchsia-300 bg-violet-600/70 shadow-[0_0_18px_rgba(232,121,249,0.6)]" : "border-white/20 bg-black/60"
                    }`}
                  >
                    {SKILL_ICONS[s.name]}
                    <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${frac * 100}%` }} />
                    {s.remain > 0 && <span className="absolute text-lg font-black">{Math.ceil(s.remain)}</span>}
                    <kbd className="absolute top-0.5 left-1 text-[11px] font-black">{keyLabel(keys[s.key])}</kbd>
                  </div>
                  <span className="mt-1 max-w-20 truncate text-[11px] font-bold text-white drop-shadow">{t(s.name)}</span>
                </div>
              );
            })}
            {hud.role === "support" && (
              <div className="mb-5 rounded-xl border border-yellow-300/50 bg-black/60 px-3 py-2 text-xs">
                <div className="text-violet-200">
                  <kbd className="rounded bg-white/20 px-1 font-bold">{keyLabel(keys.swap)}</kbd> {t("nextBuff")}
                </div>
                <div className="font-black text-yellow-200">{t(BUFF_KEYS[hud.buffSel % 3])}</div>
              </div>
            )}
          </div>

          {/* dead */}
          {hud.deadIn > 0 && hud.phase === "playing" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-900/30">
              <div className="rounded-2xl bg-black/70 px-8 py-4 text-3xl font-black">💀 {t("respawnIn", { n: Math.ceil(hud.deadIn) })}</div>
            </div>
          )}

          {/* local countdown */}
          {!hud.online && hud.phase === "countdown" && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
              <div className="text-8xl font-black drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)]">{Math.ceil(hud.timeLeft)}</div>
              <div className="rounded-xl bg-black/60 px-5 py-2 text-xl font-bold">{t("countdown")}</div>
              <div className="max-w-md rounded-xl bg-black/60 px-4 py-2 text-center text-sm text-violet-100">{t("objective")}</div>
            </div>
          )}

          {/* online lobby */}
          {lobbyWait && (
            <div className="absolute top-24 left-1/2 w-80 -translate-x-1/2 rounded-2xl border border-white/20 bg-black/70 p-4 text-center backdrop-blur">
              <div className="text-sm font-black uppercase tracking-widest text-violet-200">{t("lobby")} · {config.room}</div>
              <div className="mt-1 text-lg font-black">
                {hud.phase === "countdown" ? `${t("countdown")} ${Math.ceil(hud.timeLeft)}` : t("waiting", { n: hud.needed })}
              </div>
              <div className="mt-3 text-left text-xs uppercase tracking-widest text-violet-300">{t("inRoom")} ({hud.players.length})</div>
              <ul className="mt-1 space-y-1 text-left text-sm">
                {hud.players.map((p, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ background: TEAM_COLORS[p.team as 0 | 1] }} />
                    <span className="font-bold">{p.name}{p.me ? ` (${t("you")})` : ""}</span>
                    <span className="ml-auto text-xs text-violet-200">{t(`role_${p.role}` as const)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!hud.connected && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 rounded-full bg-red-600 px-4 py-1 text-sm font-bold">
              {t("connecting")}
            </div>
          )}

          {/* end */}
          {hud.phase === "ended" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
              <div className="fa-card fa-pop p-8 text-center">
                <div
                  className="fa-title text-6xl font-black uppercase"
                  style={hud.winner === -1 ? { filter: "none" } : undefined}
                >
                  {hud.winner === -1 ? t("draw") : hud.winner === hud.myTeam ? t("victory") : t("defeat")}
                </div>
                <div className="mt-4 text-3xl font-black tabular-nums">
                  <span style={{ color: TEAM_COLORS[0] }}>{hud.score[0]}</span> – <span style={{ color: TEAM_COLORS[1] }}>{hud.score[1]}</span> 🚩
                </div>
                <div className="mt-6 flex justify-center gap-3">
                  {!hud.online && (
                    <button className="fa-btn" onClick={onRestart}>
                      ↻ {t("playAgain")}
                    </button>
                  )}
                  <button className="fa-btn alt" onClick={() => onExit()}>
                    {t("exit")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* pause */}
      {paused && hud?.phase !== "ended" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="fa-card fa-pop w-80 p-6 text-center">
            <div className="mb-4 text-3xl font-black uppercase">{t("paused")}</div>
            <label className="mb-1 flex justify-between text-sm font-bold uppercase text-violet-200">
              <span>🔊 {t("volume")}</span>
              <span>{volume}%</span>
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVol(Number(e.target.value))}
              className="fa-range mb-6 w-full"
            />
            <div className="flex flex-col gap-3">
              <button className="fa-btn" onClick={() => engineRef.current?.setPaused(false)}>
                {t("resume")}
              </button>
              <button className="fa-btn alt" onClick={() => onExit()}>
                {t("exit")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
