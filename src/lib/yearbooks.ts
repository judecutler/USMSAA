// Yearbooks scanned by the American Overseas Schools Historical Society. We point at their files and copy nothing.
// The list is big, so it loads the first time something needs it: a school page, a profile or a search.
import { useEffect, useState } from "react";
/** `books` is [year, note, file]. A school has one shelf for each name it has had, oldest first. */
export type Shelf = { id: number; path: string; name: string; history: boolean; books: [number, string, string][] };
let shelves: Record<string, Shelf[]> = {}, asked: Promise<void> | undefined;
export const loadBooks = () => (asked ??= import("@/data/yearbooks.json").then((m) => { shelves = m.default as unknown as typeof shelves; }).catch(() => { asked = undefined; }));
/** True once the list is here. */
export function useBooks() { const [ready, set] = useState(false); useEffect(() => { let on = true; void loadBooks().then(() => on && set(true)); return () => { on = false; }; }, []); return ready; }
const FILES = "https://s3.us-east-2.amazonaws.com/aoshsweb/yearbooks/", AOSHS = "https://aoshs.org";
export type Book = { year: number; note: string; url: string };
export const booksOf = (school: string): Book[] => (shelves[school] ?? []).flatMap((s) => s.books.map(([year, note, f]) => ({ year, note, url: f.startsWith("http") ? f : FILES + f }))).sort((a, b) => a.year - b.year);
export const bookFor = (school: string | undefined, year: number | null) => (school && year ? booksOf(school).find((b) => b.year === year && !/elem/i.test(b.note)) ?? null : null);
/** The fullest account AOSHS has of this school. */
export const historyUrl = (school: string) => { const s = (shelves[school] ?? []).find((x) => x.history); return s ? `${AOSHS}/collections/school-histories/${s.path}/${s.id}/` : null; };
export const giveUrl = AOSHS + "/support/archive-donations/";
export const everyBook = () => Object.keys(shelves).flatMap((school) => booksOf(school).map((b) => ({ school, ...b })));
