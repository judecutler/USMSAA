# AOSHS redesign proposal

A new front end for the American Overseas Schools Historical Society site, made by E.J. King alumni to show AOSHS. **It is a proposal, not their website.** Every page says so until AOSHS decides otherwise.

## Look at it

Open `site/index.html`, or run `node build.mjs` and open `preview.html`, which is the whole site in one file. It needs Node and nothing else.

| Setting | What it does |
| --- | --- |
| `ALUMNI_URL=https://alumni.aoshs.org` | Turns on the links to the alumni network, including "Alumni from here" on each school. Without it the page says "Opening soon." |
| `OFFICIAL=1` | Removes the proposal notice and lets search engines in. Only for AOSHS to turn on. |

## What's in the folder

| Path | What it is |
| --- | --- |
| `pages/` | The words, one plain HTML file per page |
| `style.css`, `app.js` | The look, the search, the shelves and the forms |
| `data/schools.txt` | 823 listings with AOSHS's own ID numbers |
| `data/books.txt` | 5,966 yearbook scans: school, year and file |
| `data/dates.txt` | When each school opened and closed |
| `data/newsletters.txt`, `data/meetings.txt` | Every newsletter since 1996 and every set of annual meeting papers since 2014 |
| `import.mjs` | Brings in AOSHS's own words, once they agree |
| `site/` | The finished pages, ready for any web host |

## One site, no way back to the old one

Every page of the current site has a home here, and nothing links to aoshs.org. Scans and papers open straight from AOSHS's file storage. The object database, shop, Facebook and YouTube are other companies' services, so those links stay.

| Current page | New home |
| --- | --- |
| Yearbooks, School Histories | Yearbooks, with a page for each school |
| Digital Collections, Historical Books, Memories, Remembrances, Tiles, Newsletter, Berlin Wall | Collections |
| Our Mission, History, Why Wichita, Dr. Drysdale, Volunteer Board, FAQ, By-Laws, Annual Meetings | About |
| Membership, Donate, Archive Donations, Shop | Join or give |
| Contact, Video Tour | Contact |
| Affiliations, Links | Alumni network |
| Privacy | Privacy and accessibility |

## Using AOSHS's exact words

AOSHS's terms say visitors may not copy the site, and this repository is public. So the pages use short summaries of our own, and a "To come" note marks each longer text that is still missing. Once AOSHS agrees:

```
npm install
node aoshs/import.mjs --aoshs-agreed
node aoshs/build.mjs
```

That puts their own wording on the mission, history, by-laws, questions and privacy pages, and a full history on each school page. It reads slowly on purpose, so allow about an hour. If it stops, run it again and it carries on. The 170 memories, the remembrance pages and the Famous Brats list are better exported from their database by AOSHS.

## Before it could go live

- AOSHS agrees to it, checks every word, and supplies its seal and photos. Neither is used here.
- The forms get connected. In the proposal they send nothing and say so. Payment should open AOSHS's existing payment provider.
- Old addresses redirect to new ones, so existing links and search results keep working.
- The yearbook list is refreshed. It was read from aoshs.org on December 29, 2026.
- The scans get smaller. The 30 we checked run from 12 to 255 MB, which is slow on a phone.

## How the two sites join

They share one key: AOSHS's school ID. `scripts/make-yearbooks.ts` in the parent folder matches those IDs to the alumni site's schools and writes `src/data/yearbooks.json`. That gives every alumni school page its yearbooks, and every AOSHS school its alumni. To run the alumni site at `alumni.aoshs.org`, AOSHS adds one DNS record pointing to its host.
