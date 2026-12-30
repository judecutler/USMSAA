import type { Result, StoredResult } from "./archive-types";
export type Role = "alum" | "student" | "educator";
export type OpenTo = "mentoring" | "speaking" | "hiring" | "shadowing";
export type Stop = { base: string; from?: number; to?: number };
export type Job = { title: string; org: string; from?: string; to?: string };
export type School = { school: string; degree?: string; year?: string };
export type Member = {
  slug: string; full_name: string; role: Role; photo_url?: string | null; headline?: string | null; bio?: string | null;
  school?: string | null; class_year?: number | null; career: Job[]; education: School[];
  open_to: OpenTo[]; topics: string[]; /** Activity ids, for varsity letters. */ sports?: string[]; visibility: "public" | "private"; linkedin?: string | null;
  /** Null when the viewer is not verified. */
  stops: Stop[] | null; fun_facts: string[] | null; area: string | null;
};
export type Me = Member & { verified: "unverified" | "pending" | "verified"; adult_on: string | null; moderator: boolean; asked_name?: string | null };
export type Kind = "connect" | "mentor" | "speak";
export type Msg = { mine: boolean; body: string; at: string };
export type Connection = { id: string; kind: Kind; state: "pending" | "accepted" | "declined"; outgoing: boolean; name: string; slug: string | null; minor: boolean; messages: Msg[] };
export type Level = "9" | "10" | "11" | "12" | "college" | "grad";
export type Overseas = "yes" | "some" | "unclear" | "no";
export type Scholarship = { id: string; name: string; url: string; amount?: string | null; deadline?: string | null; deadline_note?: string | null; who?: string | null; overseas: Overseas; overseas_note?: string | null; levels: Level[]; kind: "scholarship" | "contest" | "program" | "search"; checked_at?: string | null; bot_note?: string | null };
export type Problem = "no_apo" | "states_only" | "zip" | "phone" | "other";
export type Report = { id: string; name: string; url: string; problem: Problem; detail?: string | null; found_by: string; state: "new" | "confirmed" | "contacted" | "fixed" | "dismissed"; created_at: string };
export type Post = { id: string; kind: "victory" | "memory" | "reunion" | "history"; base: string; title: string; body: string; year?: number | null; source_url?: string | null; state: "pending" | "approved" | "rejected" };
export type News = { url: string; title: string; source: string; published: string; image?: string | null };
export type VerifyMethod = "dodea_email" | "transcript" | "diploma" | "schoolinks" | "vouch" | "other";
export type QueueItem = { id: string; type: "verification" | "post" | "report" | "flag" | "result" | "claim" | "fix" | "name"; title: string; detail: string; link?: string };
/** The only questions asked before someone has an account. */
export type Basics = { full_name: string; role: Role; birth: string; school?: string; class_year?: number; override?: string };

// How a member wants to be reached. The site is the record; the conversation happens where they already look.
export type Channel = "email" | "sms" | "site";
export type Contact = { via: Channel; phone: string | null; phone_ok: boolean; linkedin_ok: boolean };
/** One true thing two people have in common. This is what makes a message from here warmer than a cold email. */
export type Tie = { kind: "overlap" | "school" | "base" | "team" | "topic" | "area" | "region"; text: string; weight: number };

export type Voucher = { slug: string; full_name: string; school: string | null; class_year: number | null };
export type Vouch = { id: string; state: "asked" | "yes" | "no"; outgoing: boolean; name: string; slug: string | null; school: string | null; class_year: number | null; note: string };

/** Time spent helping. It counts once the person who was helped says yes. */
export type Hours = { id: string; connection_id: string | null; kind: "mentor" | "speak"; day: string; minutes: number; state: "asked" | "yes" | "no"; mine: boolean };

// Member corrections. Several people saying the same thing changes the value; everything is logged and can be undone.
export type FixKind = "scholarship" | "result";
export type Fix = { kind: FixKind; id: string; field: string; value: string; votes: number; need: number; mine: boolean; state: "open" | "applied" | "review" | "rejected"; bot: "agrees" | "disagrees" | "unsure" | null };
export type Change = { id: string; kind: FixKind; target: string; label: string; field: string; before: string | null; after: string | null; by: "members" | "bot" | "moderator"; votes: number; at: string; undone: boolean };

/** Every screen talks to this and nothing else. lib/demo.ts and lib/live.ts are the two implementations. */
export interface Api {
  demo: boolean;
  me(): Promise<Me | null>;
  /** One door for new and returning people: send a 6-digit code to this address. */
  start(email: string): Promise<void>;
  /** Checks the code and signs in. "new" means basics() still has to be answered. */
  finish(email: string, code: string): Promise<"new" | "back">;
  oauth(provider: "linkedin_oidc" | "google"): Promise<void>;
  basics(b: Basics): Promise<void>;
  signOut(): Promise<void>;
  /** For good. `sure` is the word the person typed. */
  deleteAccount(sure: string): Promise<void>;
  save(p: Partial<Me>): Promise<void>;
  members(): Promise<Member[]>;
  member(slug: string): Promise<Member | null>;
  areas(): Promise<Record<string, number>>;
  request(slug: string, kind: Kind, message: string): Promise<void>;
  connections(): Promise<Connection[]>;
  answer(id: string, ok: boolean): Promise<void>;
  send(id: string, body: string): Promise<void>;
  emailCode(email: string): Promise<void>;
  confirmCode(code: string): Promise<void>;
  /** One-time code from a moderator, for people the normal checks keep turning away. */
  redeem(code: string): Promise<void>;
  makeOverride(reason: string, resetBirth: boolean): Promise<string>;
  verify(method: VerifyMethod, note: string, file?: File): Promise<void>;
  scholarships(): Promise<Scholarship[]>;
  reports(): Promise<Report[]>;
  report(r: Pick<Report, "name" | "url" | "problem" | "detail">): Promise<void>;
  posts(): Promise<Post[]>;
  addPost(p: Omit<Post, "id" | "state">): Promise<void>;
  news(): Promise<News[]>;
  flag(slug: string, reason: string): Promise<void>;
  queue(): Promise<QueueItem[]>;
  decide(item: QueueItem, ok: boolean): Promise<void>;

  // features/vouch
  findVouchers(q: string): Promise<Voucher[]>;
  askVouch(slug: string, note: string): Promise<void>;
  vouches(): Promise<Vouch[]>;
  answerVouch(id: string, yes: boolean): Promise<void>;
  // features/contact
  contact(): Promise<Contact>;
  setContact(c: Partial<Contact>): Promise<void>;
  // features/archive
  results(): Promise<StoredResult[]>;
  addResults(rows: Omit<Result, "id">[], file?: File): Promise<{ added: number; review: number; problems: string[] }>;
  claim(resultId: string): Promise<"yours" | "review">;
  unclaim(resultId: string): Promise<void>;
  // features/hours
  hours(): Promise<Hours[]>;
  logHours(connectionId: string, day: string, minutes: number): Promise<void>;
  answerHours(id: string, yes: boolean): Promise<void>;
  // features/fixes
  fixes(): Promise<Fix[]>;
  suggest(kind: FixKind, id: string, field: string, value: string, source?: string): Promise<Fix>;
  changes(): Promise<Change[]>;
  undoChange(id: string): Promise<void>;
}
