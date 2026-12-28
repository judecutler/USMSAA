import { useEffect, useState, type AnchorHTMLAttributes } from "react";
const toHash = (p: string) => { const [a, b] = p.split("?")[0].replace(/^\//, "").split("/"); return "#" + (a || "home") + (b ? "-" + b : ""); };
const toPath = () => { const [a, ...b] = location.hash.slice(1).split("-"); return !a || a === "home" ? "/" : "/" + a + (b.length ? "/" + b.join("-") : ""); };
export function Link({ href, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) { return <a href={toHash(href)} {...p} />; }
export function usePath() {
  const [p, set] = useState(toPath);
  useEffect(() => { const f = () => { set(toPath()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return p;
}
export const useGo = () => (to: string) => { location.hash = toHash(to); };
