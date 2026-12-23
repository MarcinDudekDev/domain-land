# Domain Land

Your domains as a dark fantasy map. Each domain owns a piece of land that suits what the site is about: a shop gets a market, a blog a library, a developer tool a forge. More visitors, more land; more pages, a bigger town; an older domain, taller trees. A slow site sits under a storm, and a domain that expires within 30 days is on fire. The **Legend** button on the map explains the signs it uses.

![The demo map with made-up domains](docs/map.webp)

The coastline comes from the domain names. Every list gets its own country, the same list always gets the same one, and adding a domain to a long list only bends the shore a little.

Open `map.html` in a browser to see a demo with made-up domains. There is no server, no account and no build step.

## Use your own domains

You need Python 3.10+ and `curl`. `whois` is used when it is installed.

```sh
git clone https://github.com/MarcinDudekDev/domain-land.git
cd domain-land
cp config.example.json config.json   # then list your domains in it
python3 refresh.py                   # measures them and writes map-data.js
open map.html                        # xdg-open on Linux
```

A domain is a plain name, or an object with a chosen `land` and a hand-typed `rating` (Domain Rating):

```json
{ "domain": "example.org", "land": "windmills", "rating": 42 }
```

Lands: castle, harbour, windmills, forge, tower, market, library, volcano, farm, arena, observatory, granary, wreck, stones, hall, throne, inn, pavilion, alchemist. Without one, `refresh.py` reads the homepage and picks the land from its words, in English or Polish; the card on the map shows which words decided. A site that says nothing clear gets a plain land, and one that redirects elsewhere gets a stone portal. The choice stays the same on later refreshes. The word lists are in `lands.py`.

One domain is enough. Up to about 20 fit on one screen. With more, the map grows so that every place keeps its room: it opens on your biggest site, and you drag or use the arrow keys to travel. **Whole map** shows everything at once, and a search box finds a domain by any part of its name. Tested up to 300 domains.

Page count, age, expiry and response time need no access to your sites. Page count comes from the sitemap. Some registries hide the expiry date; the map then shows it as unknown.

## Visitors (optional)

Set `analytics` in `config.json`. Keys and passwords go in environment variables, never in the file.

| Service | `analytics` | Environment variable |
|---|---|---|
| None | `{ "type": "none" }` | |
| Umami, self-hosted | `{ "type": "umami", "url": "https://stats.example.com", "username": "admin" }` | `UMAMI_PASSWORD` |
| Umami Cloud | `{ "type": "umami" }` | `UMAMI_API_KEY` |
| Plausible | `{ "type": "plausible", "sites": ["example.com"] }` | `PLAUSIBLE_API_KEY` |

For Plausible, `sites` lists the domains it tracks; leave it out when it tracks all of them. Add `url` for a self-hosted one. Without analytics, land size follows Domain Rating if you typed any, and the page count otherwise.

Tested against a live self-hosted Umami. Umami Cloud and Plausible are tested only against a fake server so far.

## Refresh it daily

The journal shows what changed since your last visit, so run `refresh.py` once a day, for example with cron:

```
30 8 * * * cd /path/to/domain-land && UMAMI_PASSWORD=... python3 refresh.py
```

If a refresh fails, the old numbers stay and the map says how old they are. The last 400 days are kept in `map-data.js`.

## Before you put it online

`map.html` and `map-data.js` are static files, so any host works. But `map-data.js` holds your full domain list, visitor numbers and expiry dates in plain text. Put it behind a password unless you want all of that public.

## Change the map

```sh
npm install
npm run build   # src/ -> map.html
npm test
```

The interface is in English and Polish, chosen from the browser language (`?lang=pl` forces one). Strings are in `src/strings.js`.

Domain Rating is Ahrefs data under [their licence](https://ahrefs.com/legal/domain-rating-license), which asks for the linked credit shown next to the number. Keep it if you change the card. With at least one rating the map can also size the land by it.

MIT licence. Built with [three.js](https://threejs.org), also MIT.
