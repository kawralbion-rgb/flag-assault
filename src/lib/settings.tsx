"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { translate, type Lang, type TKey } from "./i18n";
import { setVolume } from "./audio";

export type Action = "left" | "right" | "jump" | "skill1" | "skill2" | "skill3" | "swap";
export const ACTIONS: Action[] = ["left", "right", "jump", "skill1", "skill2", "skill3", "swap"];
export type Bindings = Record<Action, string>;

export const DEFAULT_KEYS: Bindings = {
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  skill1: "KeyJ",
  skill2: "KeyK",
  skill3: "KeyL",
  swap: "KeyE",
};

interface SettingsState {
  volume: number;
  lang: Lang;
  keys: Bindings;
}

interface Ctx extends SettingsState {
  setVol: (v: number) => void;
  setLang: (l: Lang) => void;
  rebind: (a: Action, code: string) => void;
  resetKeys: () => void;
  t: (k: TKey, p?: Record<string, string | number>) => string;
  keysRef: React.MutableRefObject<Bindings>;
}

const SettingsCtx = createContext<Ctx | null>(null);
const STORE = "flag-assault-settings";

export function keyLabel(code: string) {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  const map: Record<string, string> = {
    ArrowLeft: "←",
    ArrowRight: "→",
    ArrowUp: "↑",
    ArrowDown: "↓",
    Space: "Space",
    ShiftLeft: "Shift",
    ShiftRight: "Shift",
    Semicolon: ";",
    Comma: ",",
    Period: ".",
    Slash: "/",
  };
  return map[code] ?? code;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SettingsState>({ volume: 70, lang: "en", keys: DEFAULT_KEYS });
  const keysRef = useRef<Bindings>(DEFAULT_KEYS);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const s = JSON.parse(raw) as Partial<SettingsState>;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState({
          volume: typeof s.volume === "number" ? s.volume : 70,
          lang: s.lang === "es" || s.lang === "pt" ? s.lang : "en",
          keys: { ...DEFAULT_KEYS, ...(s.keys ?? {}) },
        });
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    keysRef.current = state.keys;
    setVolume(state.volume / 100);
    document.documentElement.lang = state.lang;
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  const setVol = useCallback((v: number) => setState((s) => ({ ...s, volume: v })), []);
  const setLang = useCallback((lang: Lang) => setState((s) => ({ ...s, lang })), []);
  const rebind = useCallback((a: Action, code: string) => {
    setState((s) => {
      const keys = { ...s.keys };
      const other = ACTIONS.find((x) => x !== a && keys[x] === code);
      if (other) keys[other] = keys[a];
      keys[a] = code;
      return { ...s, keys };
    });
  }, []);
  const resetKeys = useCallback(() => setState((s) => ({ ...s, keys: DEFAULT_KEYS })), []);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      setVol,
      setLang,
      rebind,
      resetKeys,
      keysRef,
      t: (k, p) => translate(state.lang, k, p),
    }),
    [state, setVol, setLang, rebind, resetKeys],
  );
  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsCtx);
  if (!c) throw new Error("SettingsProvider missing");
  return c;
}
