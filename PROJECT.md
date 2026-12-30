# USMSAA project guide

December 29, 2026

## What it is

USMSAA is an independent alumni network for anyone who went to a DoDEA, DoDDS or DDESS school, open or closed. It is built and run by alumni of E.J. King, the school in Sasebo, Japan. DoDEA now also goes by DoWEA.

Military kids move often and lose touch, and there is no single place to find each other again. The site gives four groups a reason to come back:

- **Alumni** find old classmates and see where people ended up.
- **Current students** ask alumni for advice and find scholarships that accept overseas addresses.
- **Staff** find former students to speak or mentor.
- **Families of closed schools** keep the history from disappearing.

## What people can do

| Part of the site | What it does |
| --- | --- |
| Joining | Email, a six-digit code, then name, birth month and school. The rest can wait. |
| Getting verified | Two members who knew you say yes, or use a school email, transcript, diploma or a moderator’s one-time code. |
| Members | Search by name, school, year, job or college. Profiles can be public or members-only. |
| Messages | Reach someone by email or text through the site. Neither person sees the other’s address. |
| Service hours | An alum logs time spent helping. It counts once the person they helped confirms it, and it prints as a record. |
| Varsity letters | Sports and activities on each profile, with a medal for a claimed Far East or Euros win. |
| Schools | A world map with a dot for every base, and a page for each school with history, titles, records and alumni. |
| Far East and Euros archive | 1,032 results so far, mostly basketball, wrestling and track. Members can add results and claim their own. |
| Scholarships | Sorted by who can apply, with a note on whether overseas addresses are accepted. |
| Corrections | Three members who agree can change a wrong fact. Two are enough if the bot’s check agrees. Every change is logged. |
| News | Recent stories about the schools, from public sources. |

## Rules that protect people

The database enforces nearly all of these, so a mistake on one page can’t undo them.

- **Under 13:** can’t join.
- **13 to 17:** never listed anywhere. Adults can’t start a conversation with them. When they ask for advice, the adult sees a first name only, and moderators can read the thread.
- **Results from the last five years:** shown by school, without names, because the students may still be minors.
- **Where someone lives:** state or country at most. The site never asks for a unit or a city.
- **Verification documents:** private to moderators and deleted once a decision is made.
- **Changing a verified name:** needs a moderator. Members can delete their own account at any time.
- **Scholarship links:** only a moderator can change one, so nobody can swap in a scam.

## Getting recognized by DoWEA

DoWEA can’t endorse the site, even if it meets every rule. The [Joint Ethics Regulation](https://dodsoco.ogc.osd.mil/Portals/102/Documents/Issuances/JER%20and%20Directives/JER%20May%2015%202024.pdf) (section 3-102.d, May 2024 edition) bars staff from officially endorsing an outside group unless a law or regulation allows it. Staff also can’t officially support its membership drives, with a few named exceptions.

Three kinds of recognition are possible:

1. **A listing on DoWEA’s site.** Its [history page](https://www.dodea.edu/about/about-dodea/preserving-doweas-history) lists alumni groups and invites changes by email. It already has “Decades of E.J. King School,” with EJ King MHS as the contact. This is the best first ask.
2. **A partnership.** The same page says DoWEA partners with the American Overseas Schools Historical Society, a nonprofit that preserves school memorabilia. It also works with alumni groups, so it is worth contacting early.
3. **Permission to operate on a base,** for reunions or school visits. [32 CFR 212](https://www.ecfr.gov/current/title-32/subtitle-A/chapter-I/subchapter-M/part-212) asks for written approval, bylaws, insurance, a non-discrimination policy and a disclaimer on anything carrying the group’s name.

### The plan: join forces with AOSHS

AOSHS is a nonprofit and already DoWEA's partner. A partner isn't the same as an endorsement, but it is the closest relationship available to a group like ours.

- **The offer:** a free redesign of their site, kept in the `aoshs` folder. It is marked as a proposal and uses none of their photos or their seal.
- **Their own redesign:** AOSHS's fall 2026 newsletter says its designers are already working on a new site organized around each school. Ours already works that way, so we offer it as help with their project.
- **What each side gets:** AOSHS gets a modern site and a way to reach younger alumni. We get their yearbooks and histories on our school pages.
- **What already works:** on both sites, clicking a year opens that yearbook. AOSHS has 5,966 of them online, from 455 schools. All 186 of our school pages show theirs.
- **If they say yes:** the alumni network could move to an address such as `alumni.aoshs.org`. AOSHS would then need to agree who runs it, who moderates, and who is responsible for members' data and minors' safety.

### Which rules apply

| Rule | Does it apply? | Where the site stands |
| --- | --- | --- |
| No implied endorsement | Yes, now | The footer says the site is independent. |
| Military logos | Yes, now | **Met on the homepage.** The logo strip shows no service marks. The other logos in it still need their owners’ permission. |
| Accessibility (Section 508) | [Only to federal agencies](https://section508.gov/blog/do-section-508-accessibility-standards-apply-to-mywebsite), but expect to be asked | Automated checks pass on 14 screens. A person still needs to test it with a screen reader. |
| Children’s privacy (COPPA) | Only if children under 13 join. [Most nonprofits are exempt](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-C/part-312). | Under-13s are refused. |
| Privacy Act and privacy reviews | Likely only if DoWEA runs the site or we hold its records | We take no records from DoWEA. |
| Government security approval | Likely only if it becomes a government system | Not started, and not needed for a listing. |

This is research, not legal advice. DoWEA’s ethics counselor has the final say on what it can do.

## What would change for users

A listing or partnership changes little. Becoming a government-run site would change almost everything, so it is not recommended. The effects below are our reading of the rules, not a ruling from DoWEA.

| Path | What users would notice |
| --- | --- |
| Listing | A more prominent disclaimer. |
| Partnership | The same, plus possible limits on current students. DoWEA may ask for parent permission, or for students to join only after graduating. |
| Government-run | A government login, tighter limits on messaging, and member data treated as federal records. Private profiles and quick sign-up would be hard to keep. |

Two changes matter most:

- **Logos.** The [Army](https://www.army.mil/atlp) says it doesn’t approve its marks for outside groups, including on nonprofit websites. The [Navy](https://www.navy.mil/TRADEMARKS/Trademark-License/) won’t license uses that suggest it endorses a group. So the homepage shows none of the services. The universities, NBA, Coca-Cola Scholars and Boys & Girls Clubs each control theirs.
- **Current students.** Contact between adults and minors is what a school system will look at hardest. If DoWEA objects, the simplest answer is to keep scholarships open to everyone and hold messaging until age 18.

## How it’s built

The code is public at [github.com/judecutler/USMSAA](https://github.com/judecutler/USMSAA). The README there has the step-by-step setup.

| Service | What it does | Needed to launch? |
| --- | --- | --- |
| Supabase | Database, sign-in and private files | Yes |
| Vercel | Runs the website and the scheduled jobs. Checking messages every 15 minutes needs a paid plan. | Yes |
| Resend | Sends email, and receives replies | Yes |
| LinkedIn and Google | One-tap sign-in | Optional |
| Twilio | Messages by text. U.S. numbers usually need registering first. | Optional |
| OpenFreeMap | Street detail when you zoom into a base | Optional, no account |

Bots collect news, check scholarship pages, and compare members’ corrections with the source. They only read public pages.

## Where things stand

The site is built and tested in preview. It has not gone live, and no real person has used it yet.

**Before launch**

- [ ] Set up the services above and send one real email and one real text
- [ ] Get permission for each logo on the homepage and confirm an alum is connected to each
- [ ] Choose at least two moderators
- [ ] Have someone test the site with a screen reader
- [ ] Check a sample of archive results against their sources
- [ ] Limit how often signed-out visitors can ask to take a name down
- [ ] Have a lawyer read the privacy page and write terms of use

**Before contacting DoWEA**

- [ ] Settle the legal home: part of AOSHS, or a nonprofit of our own
- [ ] Show AOSHS the redesign and agree on a partnership in writing
- [ ] Contact EJ King MHS
- [ ] Ask DoWEA for a listing first, not an endorsement

**Still to decide**

- Should current students be able to message alumni at launch, or join after graduating?
- Who owns the member data if the founders step away?
- Who will fill the archive gaps? There is no Model UN yet, and E.J. King has titles but no record times.
