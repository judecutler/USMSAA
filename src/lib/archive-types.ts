// THE archive. One flat list of results. School wins, podiums, record books, profile wins and search are all computed from it.
// Nothing about a competition is stored anywhere else.
export type Series = "far-east" | "euros";
export type Division = "I" | "II" | "III";
export type Result = {
  id: string;
  /** null = a record or result from outside Far East and Euros, such as a school record. */
  series: Series | null;
  /** Key in the activities registry in lib/archive.ts, e.g. "wrestling", "mun". */
  activity: string;
  /** Calendar year the event was held. */
  year: number;
  kind: "team" | "individual" | "award";
  division?: Division | null;
  /** "Boys 120 lb", "Girls 1600 m", "Best delegate". Absent for the overall team result. */
  event?: string | null;
  place?: number | null;
  /** Id from data/schools.ts. null for schools outside DoDEA, which then use school_text. */
  school: string | null;
  school_text?: string | null;
  /** Left out of the public data whenever the person could still be under 18. See mayName(). */
  name?: string | null;
  /** As published: "4:32.10", "38-6", "162 ft". Parsed by parseMark(). */
  mark?: string | null;
  note?: string | null;
  src: string;
};
export type StoredResult = Result & { state: "approved" | "pending" | "rejected"; claimed_by?: { slug: string; name: string } | null; mine?: boolean };
