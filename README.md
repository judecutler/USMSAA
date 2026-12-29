# USMSAA

Alumni network for people who went to DoDEA, DoDDS and DDESS schools. Next.js 16, Supabase (Postgres, sign-in, file storage), no other services required except an email sender.

New here? [PROJECT.md](PROJECT.md) explains the whole project in plain English. This file is for whoever runs the code.

Independent. Not affiliated with or endorsed by DoDEA/DoWEA or the Department of Defense. Keep that line in the footer.

## Run it

```
npm install
npm run dev          # http://localhost:3000, demo mode, invented members
npm test             # privacy rules against a real Postgres, plus the importers and bots
npm run build:demo   # the whole site as one HTML file in dist-demo/
```

The yellow bar at the top only exists in demo mode. It switches between visitor, alum, under-18 student, staff and moderator.

## Go live

1. **Supabase**: create a project. Run `supabase/migrations/0001_init.sql`, `0002_storage.sql`, then `0003` to `0009` in order, then `seed.sql` and `seed-archive.sql` in the SQL editor. Add your site's `/auth/callback` address to the allowed redirect URLs, and set up custom SMTP, because the built-in mailer is only for testing. Under Authentication, set the email code length to 6 and put `{{ .Token }}` in both the "Magic Link" and "Confirm signup" templates, because people type the code instead of following a link.
2. **LinkedIn**: make an app at developer.linkedin.com, request "Sign In with LinkedIn using OpenID Connect", and paste its keys into Supabase under Authentication, LinkedIn (OIDC). Turn on Google there too, or remove its button in `src/views/Join.tsx`.
3. **Resend** (or swap the one `fetch` in `src/app/api/verify/route.ts`): verify your domain. For replies by email, turn on receiving for `REPLY_DOMAIN` and send the `email.received` webhook to `/api/inbound/email`. For texts, point a Twilio number at `/api/inbound/sms`. U.S. texting usually needs sender registration first. Without either, messages stay on the site.
4. **Vercel**: import this repo, fill in the variables from `.env.example`. `vercel.json` schedules the three jobs. The message sweep runs every 15 minutes, which needs a paid Vercel plan. On the free plan change it to once a day.
5. **First moderator**: sign up on the site, then run `insert into moderators select id from profiles where slug = 'your-slug';`

## Letting someone in by hand

If the normal checks keep turning a real alum away, a moderator opens the review queue and chooses "Make an override code". Each code works once, lasts 14 days and is recorded with who made it and why. The person enters it while joining or under Get verified. A code can also let someone re-enter a mistyped birth month. It never lifts the 13-and-over rule. There is no master code on purpose: one leaked code would open every private profile.

## Where things are

| Path | What |
| --- | --- |
| `supabase/migrations/0001_init.sql` | All privacy rules, listed at the top of the file |
| `src/views` | Screens. Shared by the site and the one-file demo |
| `src/lib/types.ts` | The `Api` every screen uses. `demo.ts` and `live.ts` implement it |
| `src/lib/config.ts` | Name, accepted school email domains, topics |
| `src/data` | Schools, scholarships, news, histories. `npx tsx scripts/make-seed.ts` turns them into SQL |
| `src/data/archive` | THE results dataset. Titles, podiums, record books, claims and search are computed from it by `src/lib/archive.ts`. After a change run `npx tsx scripts/make-archive-seed.ts` and the tests |
| `src/lib/features` | Vouching, contact, archive and corrections, each with a demo and a live half |
| `src/lib/corrections.ts` | When members' suggestions change a value by themselves |
| `src/lib/server/relay.ts` | Email and text relay with masked addresses |
| `src/components/WorldMap.tsx` | The map (MapLibre). Loads only when it scrolls into view |
| `src/lib/formcheck.ts` | Decides if a form accepts AA, AE and AP. Used by the paste box, the bookmark and the nightly bot |
| `src/lib/server/bots.ts` | News reader and form checker. Public pages only, follows robots.txt, never signs in or submits |

`npm run build:map` rebuilds the map outlines.

## Yearbooks and AOSHS

`aoshs/` holds the redesign proposal for the American Overseas Schools Historical Society, with its own README. `npx tsx scripts/make-yearbooks.ts` matches their school list to ours and writes `src/data/yearbooks.json`, one entry per scan. The scans stay on AOSHS's file storage.

## Keeping it light

- Members, posts, results and news live in Supabase. Nothing people add goes into the code.
- Big fixed lists (yearbooks, the archive, map shapes) load the first time a page needs them.
- Search fetches nothing until someone clicks into it.
- Yearbook scans are linked, never copied. All of them together would be hundreds of gigabytes.
- **At about 1,000 members**, move member search into the database. Until then the browser gets the list, and `live.ts` stops at 1,000 names.

## Before launch

Fill in `contact` in `src/lib/config.ts`. The privacy and accessibility page asks people to write there, and says so until it is set.

## The archive

Every row says where it came from. Names are left out of anything from the last five years, because those people may still be under 18. An adult can claim a win and choose to show their name. Coverage so far is basketball and wrestling for Far East, and track and wrestling for Euros. The empty squares on the archive page show what's missing. Good next sources: the "format, history" stories for other sports on stripes.com, and the 2026 European track finals.

## What outside services do and don't allow

- **LinkedIn** gives ordinary apps name, photo and email. Jobs and education need partner approval. So members import those from their own LinkedIn data export, read in the browser.
- **SchooLinks** has no public API we could find. A direct link would need SchooLinks and DoDEA to agree. In October 2026 it was certified for Open Badges 3.0 and CLR 2.0, which are signed, student-owned records. If DoDEA issues them, we could check them automatically with no agreement. For now a moderator reads the uploaded file.
- **School email** may block outside mail, and accounts end when students leave. Test with a real `student.dodea.edu` address early.

## Data

- **Schools**: `src/data/bases.ts` has 157 of the 161 schools DoDEA counts. The missing four appear to be the virtual school and three in Japan. Closed high schools are a partial list. `life` in the same file has opening and closing years for 25 communities, mostly from Wikipedia's list of DoDDS high schools in Germany. The other closed ones still need dates. The school map uses community coordinates. NCES publishes exact public school coordinates (EDGE geocodes), but check that it covers overseas schools.
- **Where alumni end up**: no public dataset gives this, so the site builds it from members. DoDEA's old annual reports on seniors' plans (for example 2005 and 2009, in the UNT web archive) list the colleges graduates planned to attend. They could seed a historical layer.

## Before launch

- [ ] Delete one test account on the live site and check that its files went too.
- [ ] Get permission for the logos in `public/logos`, or remove them. Make sure an alum really is connected to each one shown. Don't add military service marks back.
- [ ] Zoom the map into Sasebo after the first deploy. Street detail comes from OpenFreeMap, which could not be reached while building.
- [ ] Send one real message by email and one by text, and reply to both.
- [ ] Put a CAPTCHA or per-visitor limit on signed-out requests to take a name down. Today 100 of them fill the queue for everyone.
- [ ] Know the limit of claims: an adult with exactly the same full name and school as a student could claim that student's result. Removing a name is one click for a moderator.
- [ ] Spot-check archive rows against their source pages.
- [ ] Confirm the full name in `src/lib/config.ts`. It was guessed from the repo name.
- [ ] Have a lawyer read the privacy page and the plan for members aged 13 to 17.
- [ ] Recruit at least two moderators, and agree how fast you answer reports about minors.
- [ ] Get permission for `public/field.jpg` and `public/campus.jpg`, or replace them.
- [ ] Check the grade levels for SMART, Taco Bell and College Board, which are our reading of their age and test rules.
- [ ] Recheck scholarship rules on each sponsor's site. Most came from one school's list.
- [ ] Run both bots once and read their output. They were tested on sample pages, not the live sites.
- [ ] Ages are self-reported. Moderators should compare them with the documents people send.
