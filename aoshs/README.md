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
| `style.css`, `app.js` | The look and the yearbook search |
| `data/schools.txt` | 817 school listings with AOSHS's own ID numbers |
| `data/years.txt` | Which years are scanned, for 85 school listings so far |
| `site/` | The finished pages, ready for any web host |

## What it keeps from the current site

Nothing is moved or copied out. Scans, forms, payments and the object database stay where they are, and the new pages link to them.

| Current page | New home |
| --- | --- |
| Home, Our Mission, History, Why Wichita, Dr. Drysdale, Volunteer Board | Home and About |
| Yearbooks | Yearbooks: one search instead of country, town, then school |
| Digital Collections, School Histories, Historical Books, Memories, Links, Berlin Wall | Collections |
| Virtual Remembrances, Tiles, Kiosk | Remembrances |
| Membership, Donate, Archive Donations, Share a Memory, Shop, Newsletter | Support |
| Contact, Video Tour | Visit |
| Affiliations | Alumni network |
| By-Laws, Annual Meetings, FAQ, Forms, Privacy, Famous Brats | Linked from About or the footer |

## Before it could go live

- AOSHS agrees to it, checks every word, and supplies its seal and photos. Neither is used here.
- Someone decides where the forms live. If the current WordPress site stays, it can move to an address such as `records.aoshs.org`, and `LIVE` in `build.mjs` changes to match.
- Old addresses redirect to new ones, so existing links and search results keep working.
- The yearbook list is refreshed. It was read from aoshs.org on December 29, 2026.

## How the two sites join

They share one key: AOSHS's school ID. `scripts/make-yearbooks.ts` in the parent folder matches those IDs to the alumni site's schools and writes `src/data/yearbooks.json`. That gives every alumni school page its yearbooks, and every AOSHS school its alumni. To run the alumni site at `alumni.aoshs.org`, AOSHS adds one DNS record pointing to its host.
