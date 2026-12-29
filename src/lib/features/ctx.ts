import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me, Member, QueueItem, Scholarship } from "../types";
import type { Persona } from "../demo";
/** What a feature's demo half may touch. `queue` and `scholarships` are live arrays: change them in place. */
export type DemoCtx = { persona: Persona; me: () => Me | null; need: () => Me; verified: () => Me; all: Member[]; queue: QueueItem[]; id: () => string; scholarships: Scholarship[] };
export type LiveCtx = { db: SupabaseClient; ok: <T>(r: { data: T; error: { message: string } | null }) => T; uid: () => Promise<string>; post: (path: string, body: object) => Promise<void> };
