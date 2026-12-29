/** Where people write about privacy, accessibility and children's data. Must be filled in before launch. */
export const contact = "";
export const org = {
  short: "USMSAA",
  // Assumed from the repository name. Change it here and it changes everywhere.
  long: "United States Military Schools Alumni Association",
};
/** Addresses that prove someone is current staff or a current student. Add the new domain here if the agency's rename reaches email. */
export const schoolDomains = ["dodea.edu", "student.dodea.edu"];
export const isSchoolEmail = (e: string) => schoolDomains.includes(e.trim().toLowerCase().split("@")[1] ?? "");
export const roleName = { alum: "Alum", student: "Current student", educator: "DoDEA staff" } as const;
export const openName = { mentoring: "Mentoring", speaking: "Speaking at schools", hiring: "Hiring and internships", shadowing: "Job shadowing" } as const;
export const topicList = ["College applications", "Financial aid", "Moving back stateside", "First job", "Internships", "Military service", "Trades", "Medicine", "Law", "Engineering", "Computing", "Arts and media", "Business", "Teaching", "Public service", "Sports in college"];

/** birth is "YYYY-MM". Returns the first day we are sure they are 18, or throws below 13. */
export function adultOn(birth: string, today = new Date()): string {
  const m = /^(\d{4})-(\d{2})$/.exec(birth);
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1920) throw new Error("Enter your birth month and year.");
  // Without the day we assume the last day of the month, so nobody is treated as older than they are.
  const next = (years: number) => new Date(Date.UTC(+m[1] + years, +m[2], 1));
  if (next(13) > today) throw new Error("You need to be 13 or older to join.");
  return next(18).toISOString().slice(0, 10);
}
export const isAdult = (adult_on: string | null, today = new Date()) => !!adult_on && adult_on <= today.toISOString().slice(0, 10);
