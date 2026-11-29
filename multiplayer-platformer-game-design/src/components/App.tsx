"use client";

import { useState } from "react";
import { ROLE_IDS, ROLE_STATS, type RoleId } from "@/game/constants";
import { ROLE_SKILLS } from "@/game/skills";
import { unlockAudio, sfx } from "@/lib/audio";
import { keyLabel, SettingsProvider, useSettings, type Action } from "@/lib/settings";
import GameView, { SKILL_ICONS, type GameConfig } from "./GameView";
import SettingsPanel from "./SettingsPanel";

type Screen = "home" | "settings" | "mode" | "role" | "game";

function Flags() {
  return (
    <div className="mb-2 flex items-end justify-center gap-6 text-6xl select-none">
      <span className="fa-float" style={{ animationDelay: "0s" }}>
        🚩
      </span>
      <span className="fa-float text-7xl" style={{ animationDelay: "0.4s" }}>
        ⚔️
      </span>
      <span className="fa-float" style={{ animationDelay: "0.8s" }}>
        🏴
      </span>
    </div>
  );
}

function Inner() {
  const { t, keys, lang, setLang } = useSettings();
  const [screen, setScreen] = useState<Screen>("home");
  const [mode, setMode] = useState<"local" | "online">("local");
  const [role, setRole] = useState<RoleId>("melee");
  const [name, setName] = useState("");
  const [teamSize, setTeamSize] = useState(3);
  const [room, setRoom] = useState("");
  const [cfg, setCfg] = useState<GameConfig | null>(null);
  const [gameKey, setGameKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const go = (s: Screen) => {
    sfx("click");
    setScreen(s);
  };

  const play = () => {
    unlockAudio();
    sfx("click");
    setError(null);
    setCfg({ mode, role, name: name.trim() || t("you"), teamSize, room: room.trim() || "PUBLIC" });
    setGameKey((k) => k + 1);
    setScreen("game");
  };

  if (screen === "game" && cfg) {
    return (
      <GameView
        key={gameKey}
        config={cfg}
        onExit={(err) => {
          setError(err ?? null);
          setScreen(err ? "role" : "home");
        }}
        onRestart={() => setGameKey((k) => k + 1)}
      />
    );
  }

  return (
    <main className="fa-bg flex min-h-screen flex-col items-center justify-center px-4 py-8">
      {screen === "home" && (
        <div className="fa-pop flex w-full max-w-xl flex-col items-center text-center">
          <Flags />
          <h1 className="fa-title text-6xl font-black uppercase tracking-tight sm:text-8xl">{t("title")}</h1>
          <p className="mt-3 mb-10 max-w-md text-lg text-violet-200">{t("tagline")}</p>
          <div className="flex w-full max-w-xs flex-col gap-4">
            <button className="fa-btn text-xl" onClick={() => go("mode")}>
              ▶ {t("start")}
            </button>
            <button className="fa-btn alt" onClick={() => go("settings")}>
              ⚙ {t("settings")}
            </button>
          </div>
          <div className="mt-8 flex gap-2 text-sm">
            {(["en", "es", "pt"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={`rounded-full px-3 py-1 font-bold uppercase ${lang === l ? "bg-white/25" : "bg-white/5 text-violet-200 hover:bg-white/10"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {screen === "settings" && <SettingsPanel onBack={() => go("home")} />}

      {screen === "mode" && (
        <div className="fa-pop w-full max-w-3xl">
          <h2 className="mb-6 text-center text-3xl font-black uppercase">{t("chooseMode")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["online", "🌐", t("multiplayer"), t("multiplayerDesc")],
                ["local", "🤖", t("local"), t("localDesc")],
              ] as const
            ).map(([m, icon, title, desc]) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  go("role");
                }}
                className="fa-card p-6 text-left transition hover:scale-[1.02] hover:border-fuchsia-400"
              >
                <div className="text-5xl">{icon}</div>
                <div className="mt-3 text-2xl font-black uppercase">{title}</div>
                <p className="mt-1 text-violet-200">{desc}</p>
                {m === "local" && (
                  <span className="mt-3 inline-block rounded-full bg-yellow-400/20 px-3 py-1 text-xs font-bold text-yellow-200">
                    NPC Boost · {t("beta")}
                  </span>
                )}
              </button>
            ))}
          </div>
          <button className="fa-btn alt mx-auto mt-8 block" onClick={() => go("home")}>
            ← {t("back")}
          </button>
        </div>
      )}

      {screen === "role" && (
        <div className="fa-pop w-full max-w-5xl">
          <h2 className="mb-1 text-center text-3xl font-black uppercase">{t("chooseRole")}</h2>
          <p className="mb-5 text-center text-sm text-violet-200">{t("objective")}</p>
          {error && (
            <div className="mx-auto mb-4 max-w-md rounded-xl bg-red-500/20 px-4 py-2 text-center font-bold text-red-200">
              {error === "full" ? t("roomFull") : t("connLost")}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROLE_IDS.map((r) => {
              const st = ROLE_STATS[r];
              const active = role === r;
              return (
                <button
                  key={r}
                  onClick={() => {
                    sfx("click");
                    setRole(r);
                  }}
                  className={`fa-card p-4 text-left transition ${active ? "scale-[1.02] border-fuchsia-400 bg-fuchsia-500/20" : "hover:bg-white/10"}`}
                  style={active ? { boxShadow: `0 0 0 2px ${st.color}` } : undefined}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-4xl">{st.icon}</span>
                    <div>
                      <div className="text-xl font-black uppercase" style={{ color: st.color }}>
                        {t(`role_${r}` as const)}
                      </div>
                      <div className="text-xs text-violet-300">
                        {t("hp")} {st.hp} · {Math.round(st.speed)} px/s
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 min-h-10 text-sm text-violet-100">{t(`rd_${r}` as const)}</p>
                  <ul className="mt-2 space-y-1 text-xs">
                    {ROLE_SKILLS[r].map((s, i) => (
                      <li key={s.id} className="flex items-center gap-2">
                        <kbd className="rounded bg-black/50 px-1.5 py-0.5 font-mono font-bold">{keyLabel(keys[`skill${i + 1}` as Action])}</kbd>
                        <span>
                          {SKILL_ICONS[s.name]} {t(s.name)}
                        </span>
                        <span className="ml-auto text-violet-300">{s.cd}s</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          <div className="fa-card mx-auto mt-5 grid max-w-2xl gap-4 p-4 sm:grid-cols-2">
            <label className="block text-sm font-bold uppercase tracking-widest text-violet-200">
              {t("playerName")}
              <input
                value={name}
                maxLength={14}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("you")}
                className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-base normal-case tracking-normal text-white outline-none focus:border-fuchsia-400"
              />
            </label>
            {mode === "local" ? (
              <label className="block text-sm font-bold uppercase tracking-widest text-violet-200">
                {t("teamSize")}: <span className="text-white">{teamSize} vs {teamSize}</span>
                <input
                  type="range"
                  min={3}
                  max={6}
                  value={teamSize}
                  onChange={(e) => setTeamSize(Number(e.target.value))}
                  className="fa-range mt-3 w-full"
                />
              </label>
            ) : (
              <label className="block text-sm font-bold uppercase tracking-widest text-violet-200">
                {t("roomCode")}
                <input
                  value={room}
                  maxLength={10}
                  onChange={(e) => setRoom(e.target.value.toUpperCase())}
                  placeholder="PUBLIC"
                  className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-3 py-2 font-mono text-base tracking-widest text-white outline-none focus:border-fuchsia-400"
                />
                <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-violet-300">{t("roomHint")}</span>
              </label>
            )}
          </div>

          <div className="mt-6 flex justify-center gap-4">
            <button className="fa-btn alt" onClick={() => go("mode")}>
              ← {t("back")}
            </button>
            <button className="fa-btn text-lg" onClick={play}>
              ▶ {t("play")}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <Inner />
    </SettingsProvider>
  );
}
