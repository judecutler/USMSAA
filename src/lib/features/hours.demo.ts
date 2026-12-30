import type { Api, Connection, Hours } from "../types";
import type { DemoCtx } from "./ctx";
import { isAdult } from "../config";
const ago = (n: number) => { const d = new Date(Date.now() - n * 864e5); return d.toISOString().slice(0, 10); };
/** Same rules as 0010_letters_hours.sql. The invented person says yes a moment after being asked. */
export const demoHours = { wait: 2500 };
export function hoursDemo(ctx: DemoCtx, conns: () => Connection[]): Pick<Api, "hours" | "logHours" | "answerHours"> {
  const list: (Hours & { due?: number })[] = ctx.persona === "alum" ? [{ id: "h1", connection_id: "c3", kind: "mentor", day: ago(9), minutes: 45, state: "yes", mine: true }, { id: "h2", connection_id: "c3", kind: "mentor", day: ago(23), minutes: 60, state: "yes", mine: true }] : [];
  return {
    async hours() { for (const h of list) if (h.due && h.state === "asked" && Date.now() >= h.due) h.state = "yes"; return structuredClone(ctx.me() ? list : []).map(({ due: _d, ...h }) => h).sort((a, b) => b.day.localeCompare(a.day)); },
    async logHours(cid, day, minutes) {
      const me = ctx.verified(), c = conns().find((x) => x.id === cid); if (!isAdult(me.adult_on)) throw new Error("Service hours are for verified members over 18.");
      if (!c || c.outgoing || c.kind === "connect") throw new Error("You can log time when someone asked you for advice or invited you to speak.");
      if (c.state !== "accepted") throw new Error("This conversation isn't open."); if (!day || day > ago(-1)) throw new Error("Pick a day since this conversation began.");
      if (!(minutes >= 10 && minutes <= 480)) throw new Error("Enter between 10 minutes and 8 hours.");
      const i = list.findIndex((h) => h.connection_id === cid && h.day === day); if (i >= 0) { if (list[i].state !== "asked") throw new Error("That day is already on your record."); list.splice(i, 1); }
      list.push({ id: ctx.id(), connection_id: cid, kind: c.kind, day, minutes, state: "asked", mine: true, due: Date.now() + demoHours.wait });
    },
    async answerHours(id, yes) { const h = list.find((x) => x.id === id && !x.mine && x.state === "asked"); if (!h) throw new Error("Nothing to answer."); h.state = yes ? "yes" : "no"; },
  };
}
