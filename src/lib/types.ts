export type Role = "alum" | "student" | "educator";
export type OpenTo = "mentoring" | "speaking" | "hiring" | "shadowing";
export type Stop = { base: string; from?: number; to?: number };
export type Job = { title: string; org: string; from?: string; to?: string };
export type School = { school: string; degree?: string; year?: string };
export type Member = {
  slug: string; full_name: string; role: Role; photo_url?: string | null; headline?: string | null; bio?: string | null;
  school?: string | null; class_year?: number | null; career: Job[]; education: School[];
  open_to: OpenTo[]; topics: string[]; visibility: "public" | "private"; linkedin?: string | null;
  /** Null when the viewer is not verified. */
  stops: Stop[] | null; fun_facts: string[] | null; area: string | null;
};
export type Me = Member & { verified: "unverified" | "pending" | "verified"; adult_on: string | null; moderator: boolean };
export type Kind = "connect" | "mentor" | "speak";
export type Msg = { mine: boolean; body: string; at: string };
export type Connection = { id: string; kind: Kind; state: "pending" | "accepted" | "declined"; outgoing: boolean; name: string; slug: string | null; minor: boolean; messages: Msg[] };
export type Level = "9" | "10" | "11" | "12" | "college" | "grad";
export type Overseas = "yes" | "some" | "unclear" | "no";
export type Scholarship = { id: string; name: string; url: string; amount?: string | null; deadline?: string | null; deadline_note?: string | null; who?: string | null; overseas: Overseas; overseas_note?: string | null; levels: Level[]; kind: "scholarship" | "contest" | "program" | "search"; checked_at?: string | null; bot_note?: string | null };
export type Problem = "no_apo" | "states_only" | "zip" | "phone" | "other";
export type Report = { id: string; name: string; url: string; problem: Problem; detail?: string | null; found_by: string; state: "new" | "confirmed" | "contacted" | "fixed" | "dismissed"; created_at: string };
export type Post = { id: string; kind: "victory" | "memory" | "reunion" | "history"; base: string; title: string; body: string; year?: number | null; source_url?: string | null; state: "pending" | "approved" | "rejected" };
export type News = { url: string; title: string; source: string; published: string };
export type VerifyMethod = "dodea_email" | "transcript" | "diploma" | "schoolinks" | "vouch" | "other";
export type QueueItem = { id: string; type: "verification" | "post" | "report" | "flag"; title: string; detail: string; link?: string };
export type JoinInput = { email: string; full_name: string; role: Role; birth: string; school?: string; class_year?: number; override?: string };

/** Every screen talks to this and nothing else. lib/demo.ts and lib/live.ts are the two implementations. */
export interface Api {
  demo: boolean;
  me(): Promise<Me | null>;
  join(i: JoinInput): Promise<"signed-in" | "check-email">;
  signIn(email: string): Promise<"signed-in" | "check-email">;
  linkedIn(): Promise<void>;
  signOut(): Promise<void>;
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
}
