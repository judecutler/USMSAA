"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type DependencyList, type ReactNode } from "react";
import type { Api, Me } from "./types";
import { demoApi, type Persona } from "./demo";
import { liveApi, supabaseUrl } from "./live";

type Ctx = { api: Api; me: Me | null; ready: boolean; tick: number; refresh: () => Promise<void>; persona: Persona; become: (p: Persona) => void };
const C = createContext<Ctx>(null!);
export const useApp = () => useContext(C);
export function Provider({ children }: { children: ReactNode }) {
  const [persona, setPersona] = useState<Persona>("visitor");
  const api = useMemo(() => (supabaseUrl ? liveApi() : demoApi(persona)), [persona]);
  const [me, setMe] = useState<Me | null>(null), [ready, setReady] = useState(false), [tick, setTick] = useState(0);
  const refresh = useCallback(async () => { setMe(await api.me()); setReady(true); setTick((t) => t + 1); }, [api]);
  useEffect(() => { refresh(); }, [refresh]);
  return <C.Provider value={{ api, me, ready, tick, refresh, persona, become: setPersona }}>{children}</C.Provider>;
}
/** Loads something and reloads it whenever the signed-in person or their data changes. */
export function useLoad<T>(f: (a: Api) => Promise<T>, first: T, deps: DependencyList = []) {
  const { api, tick } = useApp(), [d, set] = useState<T>(first), [loaded, setLoaded] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { let on = true; f(api).then((x) => { if (on) { set(x); setLoaded(true); } }).catch(() => on && setLoaded(true)); return () => { on = false; }; }, [api, tick, ...deps]);
  return [d, loaded] as const;
}
/** Wraps a form action: shows its error, blocks double clicks, refreshes afterwards. */
export function useAct() {
  const { refresh } = useApp(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const act = async (f: () => Promise<string | void>) => {
    setBusy(true); setError(""); setDone("");
    try { const m = await f(); if (m) setDone(m); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  };
  return { act, busy, error, done, note: (error || done) ? <p className={error ? "msg bad" : "msg"} role={error ? "alert" : "status"}>{error || done}</p> : null };
}
