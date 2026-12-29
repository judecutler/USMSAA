# USMSAA

Alumni network for people who went to DoDEA, DoDDS and DDESS schools. Next.js 16, Supabase (Postgres, sign-in, file storage), no other services required except an email sender.

Independent. Not affiliated with or endorsed by DoDEA/DoWEA or the Department of Defense. Don't use their seals or logos.

## Run it

```
npm install
npm run dev          # http://localhost:3000, demo mode, invented members
npm test             # privacy rules against a real Postgres, plus the importers and bots
npm run build:demo   # the whole site as one HTML file in dist-demo/
```

The yellow bar at the top only exists in demo mode. It switches between visitor, alum, under-18 student, staff and moderator.

## Go live

1. **Supabase**: create a project. Run `supabase/migrations/0001_init.sql`, `0002_storage.sql`, `0003_overrides_levels.sql`, then `supabase/seed.sql` in the SQL editor. Add your site's `/auth/callback` address to the allowed redirect URLs, and set up custom SMTP, because the built-in mailer is only for testing.
2. **LinkedIn**: make an app at developer.linkedin.com, request "Sign In with LinkedIn using OpenID Connect", and paste its keys into Supabase under Authentication, LinkedIn (OIDC).
3. **Resend** (or swap the one `fetch` in `src/app/api/verify/route.ts`): verify your domain.
4. **Vercel**: import this repo, fill in the variables from `.env.example`. `vercel.json` schedules the two bots.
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
| `src/lib/formcheck.ts` | Decides if a form accepts AA, AE and AP. Used by the paste box, the bookmark and the nightly bot |
| `src/lib/server/bots.ts` | News reader and form checker. Public pages only, follows robots.txt, never signs in or submits |

Changed `bases.ts`? Run `npm run build:map`.

## What outside services do and don't allow

- **LinkedIn** gives ordinary apps name, photo and email. Jobs and education need partner approval. So members import those from their own LinkedIn data export, read in the browser.
- **SchooLinks** has no public API we could find. A direct link would need SchooLinks and DoDEA to agree. In October 2026 it was certified for Open Badges 3.0 and CLR 2.0, which are signed, student-owned records. If DoDEA issues them, we could check them automatically with no agreement. For now a moderator reads the uploaded file.
- **School email** may block outside mail, and accounts end when students leave. Test with a real `student.dodea.edu` address early.

## Data

- **Schools**: `src/data/bases.ts` has 157 of the 161 schools DoDEA counts. The missing four appear to be the virtual school and three in Japan. Closed high schools are a partial list. `life` in the same file has opening and closing years for 25 communities, mostly from Wikipedia's list of DoDDS high schools in Germany. The other closed ones still need dates. NCES publishes exact public school coordinates (EDGE geocodes), but check that it covers overseas schools.
- **Where alumni end up**: no public dataset gives this, so the site builds it from members. DoDEA's old annual reports on seniors' plans (for example 2005 and 2009, in the UNT web archive) list the colleges graduates planned to attend. They could seed a historical layer.

## Before launch

- [ ] Confirm the full name in `src/lib/config.ts`. It was guessed from the repo name.
- [ ] Have a lawyer read the privacy page and the plan for members aged 13 to 17.
- [ ] Recruit at least two moderators, and agree how fast you answer reports about minors.
- [ ] Get permission for `public/field.jpg` and `public/campus.jpg`, or replace them.
- [ ] Check the grade levels for SMART, Taco Bell and College Board, which are our reading of their age and test rules.
- [ ] Recheck scholarship rules on each sponsor's site. Most came from one school's list.
- [ ] Run both bots once and read their output. They were tested on sample pages, not the live sites.
- [ ] Ages are self-reported. Moderators should compare them with the documents people send.
