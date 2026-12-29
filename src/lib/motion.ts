"use client";
import { useEffect, useState } from "react";
/** Whether the home page may move. Set on the privacy and accessibility page and remembered in this browser. */
export function useStill(): [boolean, (v: boolean) => void] {
  const [still, set] = useState(false);
  useEffect(() => { try { set(localStorage.getItem("still") === "1"); } catch { /* it moves */ } }, []);
  return [still, (v) => { set(v); try { localStorage.setItem("still", v ? "1" : "0"); } catch { /* this visit only */ } }];
}
