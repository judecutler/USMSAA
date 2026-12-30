import type { Api, Hours } from "../types";
import type { LiveCtx } from "./ctx";
/** Who can log time and who confirms it is decided in 0010_letters_hours.sql. */
export function hoursLive({ db, ok }: LiveCtx): Pick<Api, "hours" | "logHours" | "answerHours"> {
  return {
    hours: async () => (ok(await db.from("my_hours").select("*").order("day", { ascending: false })) ?? []) as Hours[],
    async logHours(cid, d, mins) { ok(await db.rpc("log_hours", { cid, d, mins })); },
    async answerHours(hid, yes) { ok(await db.rpc("answer_hours", { hid, yes })); },
  };
}
