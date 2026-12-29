// Every published result we hold, in one list. The JSON files are the source; nothing else stores a result.
import type { Row } from "@/lib/archive";
import { tidy } from "@/lib/archive";
import type { Result } from "@/lib/archive-types";
import farEast from "./far-east.json";
import euros from "./euros.json";
export const archive: Result[] = [...(farEast as unknown as Result[]), ...(euros as unknown as Result[])].map((r) => ({ id: r.id, ...tidy(r as Row) }));
