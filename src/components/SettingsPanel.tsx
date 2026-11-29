"use client";

import { useEffect, useState } from "react";
import { sfx } from "@/lib/audio";
import { LANGS } from "@/lib/i18n";
import { ACTIONS, keyLabel, useSettings, type Action } from "@/lib/settings";

export default function SettingsPanel({ onBack }: { onBack: () => void }) {
  const { t, volume, setVol, lang, setLang, keys, rebind, resetKeys } = useSettings();
  const [listening, setListening] = useState<Action | null>(null);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== "Escape") rebind(listening, e.code);
      setListening(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, rebind]);

  return (
    <div className="fa-card fa-pop mx-auto w-full max-w-2xl p-6 sm:p-8">
      <h2 className="mb-6 text-3xl font-black uppercase tracking-wide">{t("settings")}</h2>

      <section className="mb-6">
        <label className="mb-2 flex items-center justify-between text-sm font-bold uppercase tracking-widest text-violet-200">
          <span>🔊 {t("volume")}</span>
          <span className="tabular-nums text-white">{volume}%</span>
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={volume}
          className="fa-range w-full"
          onChange={(e) => setVol(Number(e.target.value))}
          onMouseUp={() => sfx("flag")}
          onTouchEnd={() => sfx("flag")}
          onKeyUp={() => sfx("flag")}
        />
      </section>

      <section className="mb-6">
        <div className="mb-2 text-sm font-bold uppercase tracking-widest text-violet-200">🌐 {t("language")}</div>
        <div className="grid grid-cols-3 gap-2">
          {LANGS.map((l) => (
            <button
              key={l.id}
              onClick={() => setLang(l.id)}
              className={`rounded-xl border px-3 py-3 font-bold transition ${
                lang === l.id ? "border-fuchsia-400 bg-fuchsia-500/30" : "border-white/15 bg-white/5 hover:bg-white/10"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>

      <section className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <div className="text-sm font-bold uppercase tracking-widest text-violet-200">⌨️ {t("controls")}</div>
          <button onClick={resetKeys} className="text-xs font-bold text-fuchsia-300 underline hover:text-fuchsia-200">
            {t("resetKeys")}
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {ACTIONS.map((a) => (
            <div key={a} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2">
              <span className="text-sm">{t(`act_${a}` as const)}</span>
              <button
                onClick={() => setListening(a)}
                className={`min-w-20 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold ${
                  listening === a ? "animate-pulse border-yellow-300 bg-yellow-400/20 text-yellow-200" : "border-white/20 bg-black/40"
                }`}
              >
                {listening === a ? t("pressKey") : keyLabel(keys[a])}
              </button>
            </div>
          ))}
        </div>
      </section>

      <button className="fa-btn alt w-full" onClick={onBack}>
        ← {t("back")}
      </button>
    </div>
  );
}
