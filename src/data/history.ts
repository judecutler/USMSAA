import type { Post } from "@/lib/types";
const ao = "https://aoshs.org/famous-brats/letter/S/";
/** role = what the school years had to do with it, from the source and nothing more. */
export const famous = [
  { name: "Mark Hamill", known: "Actor, Luke Skywalker in Star Wars", school: "Nile C. Kinnick High", place: "Yokohama, Japan", years: "Class of 1969", base: "yokohama", role: "Student council president, and in the school's drama productions. He came back to visit in 1978, a year after Star Wars opened.", src: "https://www.stripes.com/history/archive_photo_of_the_day/mark-hamill-returns-to-yokosuka-1978-1.466619", srcName: "Stars and Stripes" },
  { name: "Shaquille O'Neal", known: "NBA Hall of Famer", school: "Fulda American High", place: "Fulda, Germany", years: "", base: "fulda", role: "Went to school on the Army post at Fulda while his family was stationed in Germany.", src: ao, srcName: "AOSHS" },
  { name: "Suzanne Collins", known: "Author of The Hunger Games", school: "Brussels American School", place: "Brussels, Belgium", years: "7th to 10th grade", base: "brussels", role: "Spent four years of middle and high school at the American school in Brussels.", src: ao, srcName: "AOSHS" },
  { name: "Crystal Kay", known: "Singer", school: "Nile C. Kinnick High", place: "Yokosuka, Japan", years: "", base: "yokosuka", role: "Kinnick's other household name, at least in Japan.", src: "https://en.wikipedia.org/wiki/Nile_C._Kinnick_High_School", srcName: "Wikipedia" },
  { name: "Ron George", known: "Pro athlete", school: "Heidelberg High", place: "Heidelberg, Germany", years: "Class of 1988", base: "heidelberg", role: "The first professional athlete to have spent all twelve years in DoDDS schools. His mother taught in them.", src: "https://aoshs.org/famous-brats/page/7", srcName: "AOSHS" },
  { name: "Sharon Tate", known: "Film actress", school: "Vicenza American High", place: "Vicenza, Italy", years: "Class of 1961", base: "vicenza", role: "Commuted to school in Vicenza from Verona.", src: ao, srcName: "AOSHS" },
  { name: "Susan Blakely", known: "Actress", school: "Seoul American High", place: "Seoul, South Korea", years: "Class of 1966", base: "seoul", role: "On the cheerleading squad in 1963 and 1964.", src: ao, srcName: "AOSHS" },
  { name: "Mitch Pileggi", known: "Actor, The X-Files", school: "Ankara American High", place: "Ankara, Turkey", years: "", base: "ankara", role: "His music teacher from Ankara is the one who told the historical society about him.", src: "https://aoshs.org/famous-brats/page/6/", srcName: "AOSHS" },
  { name: "Sarah Bird", known: "Novelist", school: "Yokota", place: "Yokota, Japan", years: "", base: "yokota", role: "An Air Force kid who went to school at Yokota.", src: ao, srcName: "AOSHS" },
];
export const timeline = [
  { y: "1821", t: "Congress first allows schools on military posts in the United States." },
  { y: "1946", t: "The Army opens the first dependents' schools in occupied Germany, Austria and Japan. The system counts October 14 as its birthday." },
  { y: "1949", t: "Almost 100 schools, run separately by the Army, Navy and Air Force." },
  { y: "1960s", t: "Enrollment averages about 160,000 students, more than twice what it is today." },
  { y: "1964", t: "The three service systems merge into one." },
  { y: "1978", t: "The name DoDDS, Department of Defense Dependents Schools, arrives." },
  { y: "1992", t: "DoDEA is formed as the Cold War ends and bases close." },
  { y: "1994", t: "The stateside schools become DDESS and join the overseas schools under DoDEA." },
  { y: "2012", t: "Heidelberg High closes. It was the last of the six original high schools in Germany." },
  { y: "2026", t: "161 schools and about 67,000 students. The agency starts using a second name, DoWEA." },
];
export const timelineSources = [["DoDEA's 75-year history", "https://www.dodea.edu/about/about-dodea/doweas-75-year-history"], ["Wikipedia on DoDDS", "https://Www.Wikipedia.org/wiki/DoDDS"]];

const h = (base: string, title: string, body: string, source_url: string, year?: number): Post => ({ id: "h-" + base, kind: "history", base, title, body, source_url, year, state: "approved" });
export const histories: Post[] = [
  h("yokosuka", "Yo-Hi moved, and kept its name", "Kinnick opened in Yokohama in 1946 and moved to the Yokosuka naval base in 1971. It kept the Red Devils and the nickname Yo-Hi. The formal naming after Nile Kinnick came in 1990, though people had been using it for decades.", "https://en.wikipedia.org/wiki/Nile_C._Kinnick_High_School", 1946),
  h("yokohama", "The first Yo-Hi", "This was the original home of what is now Nile C. Kinnick High, from 1946 until the move to Yokosuka in 1971. Mark Hamill's class of 1969 was one of the last to graduate here.", "https://en.wikipedia.org/wiki/Nile_C._Kinnick_High_School", 1946),
  h("kaiserslautern", "Once the largest", "From 1953 to 1958 the school had a dormitory for about 150 French and German students. By 1982, with more than 1,600 students, it was the largest military-run high school outside the continental United States.", "https://en.wikipedia.org/wiki/Kaiserslautern_High_School", 1953),
  h("kadena", "Kadena High opens", "Kadena High opened in 1981. The class of 1982 had 41 students, and 35 of them graduated.", "https://en.wikipedia.org/wiki/Kadena_High_School", 1981),
  h("heidelberg", "Last of the original six", "Berlin, Bremen, Frankfurt, Heidelberg, Munich and Nürnberg all opened American high schools in the autumn of 1946. When Heidelberg closed in 2012, none of the six were left.", "https://Www.Wikipedia.org/wiki/DoDDS", 1946),
  h("bahrain", "A campus on hold", "The Bahrain School was reported not to be operating on campus as of September 2026. High school students could finish the year through the DoDEA Virtual High School or enroll somewhere new..", "https://en.wikipedia.org/wiki/Bahrain_School", 2026),
];
const v = (id: string, base: string, title: string, body: string, source_url: string): Post => ({ id, kind: "victory", base, title, body, source_url, year: 2026, state: "approved" });
export const victories: Post[] = [
  v("v1", "kadena", "Far East Division I volleyball champions", "Kadena beat Humphreys 3-0 for its first girls volleyball title in more than forty years.", "https://www.stripes.com/scoreboards-pacific/2026-10-17/pacific-scoreboard:-oct.-17,-2026-23179740.html"),
  v("v2", "kadena", "Far East cross country, overall school champions", "Kadena won the relay ahead of the hosts, Kinnick, and took its first overall crown since 2013.", "https://www.stripes.com/sports/pacific/2026-10-20/far-east-cross-country-day-two-23206816.html"),
  v("v3", "yokota", "Far East Division II wrestling champions", "Yokota's seventh Division II title, ninth overall, and first since 2020.", "https://www.stripes.com/sports/pacific/2026-02-03/far-east-individual-wrestling-championships-20612358.html"),
  v("v4", "camp-zama", "Three in a row in Division II cheer", "Zama's third straight Far East title and fifth overall since 1989.", "https://www.stripes.com/sports/pacific/2026-02-06/far-east-cheerleading-championships-20644441.html"),
  v("v5", "kadena", "Far East Division I wrestling champions", "Kadena's eighth Division I team title.", "https://www.stripes.com/sports/pacific/2026-02-03/far-east-individual-wrestling-championships-20612358.html"),
];
