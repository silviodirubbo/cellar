# Silvio's Cellar

A personal wine tasting site built with Jekyll, hosted on GitHub Pages.

**→ [cellargeneve.com](https://cellargeneve.com)**

---

## What it is

A lightweight site that tracks private wine tasting evenings in Geneva. Each event has a dedicated presentation with maps, bottle images, and producer QR codes. Upcoming tastings are listed with sign-up and availability forms.

## Structure

```
_data/tastings.yml      - single source of truth for all events
_data/tags.yml          - tag categories for the tastings filter
_data/night_after.yml   - "The night after": five lines per past evening, the only place to write them
_data/your_words.yml    - every other sentence only the host can write: grapes, chapters, why each painting. A line shows once written
_data/paintings.yml     - the paintings behind the evenings: credit and three details each, for the Paintings page
_data/painting_stories.yml - the ONE file where the painting stories are checked: a story shows only with `opened: yes` or `checked: yes`
_data/atlas.yml         - what the Atlas cannot read from the wines: named vineyards, village pins, map credits
_data/places.yml        - where regions and evenings sit on the maps
_data/maps.yml          - size and scale of the map drawings, written by scripts/base-maps.js
_data/availability.yml  - live places taken per tasting, written by the calendar sync
_tastings/              - one HTML presentation file per tasting
_night_after/           - one page per past evening, written by scripts/night-after.js (nothing to edit)
_chapters/              - one file per curriculum chapter (`painting:` is the evening whose cover opens its page)
_look/                  - the old "Look closer" addresses, /tastings/<slug>/look-closer/, which forward to /paintings/#<slug>
_grapes/                - one page per grape, at /wines/grapes/<slug>/
calendar.ics            - the calendar guests can subscribe to, rebuilt from tastings.yml with the site
chapters/               - chapters index page
assets/small/           - small copies of covers and bottles for the pages, written by scripts/small-images.js
assets/tastings/        - images, maps, QR codes, and PDFs per tasting
assets/social/          - off-site post assets, not used by the site
  instagram/feed/       - Instagram feed posts, one folder per post (src/ rebuilds it)
  instagram/stories/    - Instagram Stories, one PNG per story (src/ rebuilds them via scripts/render-stories.js)
  linkedin/             - LinkedIn carousels, one folder per post
_layouts/               - chapter, default, presentation, and story layouts
_includes/              - nav, footer, chapter progress, story/ slide partials
assets/css/main.css     - full site styles (fonts.css: the self-hosted @font-face rules)
assets/fonts/           - Cormorant Garamond and DM Mono, woff2, latin and latin-ext
assets/js/              - popup.js (opens and closes every popup, through the browser history), main.js (site-wide), rooms.js (evening and painting windows), forms.js (dialogs), wines.js (Wines page), supabase.js (reserved)
scripts/                - status sync, availability updater, data and link checks, image size table, small image copies, map drawings, Atlas shapes, night-after blocks and pages, Story renderer
tools/calendar-sync/    - Google Apps Script that sends invite counts to GitHub (not built into the site; setup in its README)
wines/                  - wine grid with filters (`/wines/?region=Loire` arrives filtered), the grapes (grapes.html) and the old map address (map.html), which forwards to the Atlas
atlas/                  - the Atlas: wines and paintings on one map (`assets/js/atlas.js`, shapes in `assets/atlas/`)
paintings/              - the paintings by chapter, each in a window (`/paintings/#<slug>`)
tastings/               - one tile per evening; it opens the full details (`/tastings/#<slug>`, `_includes/evening-window.html`)
_layouts/moved.html     - forwards an old address of this site
planner/                - redirect stub to /tastings/ (old shared links); sign-up and proposals now live on the Tastings page
tastings/               - public tastings index
```

## Adding a tasting

The schedule, the Wines page, the chapter pages, the cover date of each deck and the link previews all read `_data/tastings.yml`. The deck's wine slides are the one thing written by hand.

1. **Chapter.** Pick the curriculum chapter in `_chapters/` (`grape-studies`, `rhone`, `loire`, `jura`, `alsace`; a new chapter is a new file there with `slug`, `title`, `order` and `color`). Note the next free `chapter_order` in that chapter: it is the position in the curriculum, not the date.
2. **Data.** Add an entry to `_data/tastings.yml` (the schema is at the top of the file):
   - `slug`: lowercase words joined by hyphens. It becomes the URL, the deck filename and the assets folder name, so choose it once.
   - `title`, `date` (YYYY-MM-DD, or `date: null` with `date_tbd: true`), `location`, `region`, `description`.
   - `tags`: each one must already exist in `_data/tags.yml`.
   - `chapter` and `chapter_order` from step 1.
   - `status: upcoming` (the daily sync turns it to `past` the day after).
   - `capacity`: places at the table, 6 if left out.
   - optionally `start_time` and `end_time` (`"19:30"`, in quotes, Geneva time) when an evening differs from the usual 20:00 to 23:00, which is set once in `_config.yml` (`evening_start`, `evening_end`). The site and the calendar entries both read them.
   - `cost_estimate`, for example `"38 CHF"`: per person, the bottles divided by the table plus about 10 CHF for food.
   - `slides: false` until the deck exists.
   - `tastings_only: true` for an evening that shows on the Tastings page alone, without a sign-up: not on Home, Wines, Atlas, Paintings or Chapters, not in the calendar guests subscribe to, not in the closing slide of other decks, and skipped by the calendar sync. Leave out `chapter`, `chapter_order`, `capacity` and `cost_estimate`; its deck keeps `sitemap: false` and `noindex: true`. Every list of `site.data.tastings` that is not on the Tastings page filters it out (`where_exp: "x", "x.tastings_only != true"`), so a new one must too.
   - `one_off: true` for an evening held outside the calendar and added by hand with `status: past`: it is in the cellar like any other, but not in the calendar guests subscribe to.
   - `wines`: `name`, `producer`, `vintage`, `appellation`, `blend`, `colour`, `country`, `region`, `image`, and optionally `url`.
3. **Assets.** Create `assets/tastings/<slug>/`:
   - the cover: a file whose name starts with `cover` (`cover.jpg` or `cover.png`). It is found by that prefix and used on the schedule card and the feature card. The link preview is separate (see below).
   - bottle pictures (`bottle_<name>.png`), maps and QR codes (`qr_<producer>.png`). Maps: `map_<appellation>_aop.png` for the topline appellation map (the first slide of a wine), `map_<appellation>_communes.png` or `map_<appellation>_vineyards.png` for a detailed commune or parcel map of the whole appellation, and `map_<lieu-dit>_lieudit.png` for a single site (outline from the French cadastre, only where a source ties the wine to that plot). A detailed map named as `map_detail` in the deck's `wine_notes` adds a second slide for that wine, right after the first, once the file exists. Shared maps (`map_loire.jpg`, `map_touraine.png`) are referenced, not copied. The Jura chapter's maps and QR codes sit together in `assets/tastings/jura/`. A deck outside the Loire sets `map_fallback` (and `map_fallback_tag`) in its front matter, the map shown for a wine that has none of its own. Each wine's `image` field points to its bottle, relative to `assets/tastings/`.
   - then run `node scripts/image-sizes.js`: it records the pixel size of the cover and bottles in `_data/image_sizes.yml`, which the pages use for the `width` and `height` of those images. The Check workflow fails when this file is out of date.
   - and `cd scripts && npm install && node small-images.js`: it writes the small copies of the cover and bottles in `assets/small/` that Home, Tastings and Wines show. The decks always use the originals. An image without a small copy is shown at full size, and the Check workflow fails until the script has run.
   - **The painting (optional).** For a cover that is a painting with a sure credit, add an entry to `_data/paintings.yml` (its header explains the numbers) and an empty page `_look/<slug>.md` like the others, then run `small-images.js` again: it cuts out the details. Describe only what can be seen, or what a source confirms. The links appear by themselves. Add the painting to `_data/painting_stories.yml` too (its header explains the lines); its story stays hidden until you mark it checked.
   - **The maps.** A region not poured before, or a new Rhône or Loire evening, needs a line in `_data/places.yml`. `validate-data.js` says which is missing.
4. **Deck.** Copy the most recent deck (for example `_tastings/sancerre-pouilly-fume.html`) to `_tastings/<slug>.html`:
   - set `title` in the front matter to the tasting title;
   - keep the `{% assign this_tasting = ... %}` line, which fills in the cover date from the data;
   - keep the cover title as `<h1 class="cover-title">`;
   - build the wine slides with `{% for wine in this_tasting.wines %}{% include deck/wine-slide.html wine=wine index=forloop.index total=forloop.length %}{% endfor %}` (see `_tastings/vouvray-montlouis.html`). Names, producers, vintages, appellations and blends then come from `tastings.yml`, in its order. Deck-only extras (style, lieu-dit, soil, extra rows, map, QR) go in the deck's front matter under `wine_notes`, matched by wine name. A map or QR file named there appears on its slide as soon as the file exists. The four Jura decks use their own includes instead (`_includes/deck/jura-*.html`, `assets/css/deck-jura.css`, facts and map positions in `_data/jura.yml`): one numbered map for the evening, then the usual appellation and detail maps per wine, and a layout for phones. A map `<name>.png` there can have a `<name>_phone.png` twin, square and with larger labels, which phones get;
   - on a phone every deck gets its layout from `assets/css/deck-phone.css` (the Jura decks from `deck-jura.css`), with a strip of the evening's bottles that jumps between wines: it finds a wine's slides by their counter (`02 / 05`). Each slide has its own address (`/tastings/<slug>/#5`). A wine's `url` replaces its QR code there;
   - the closing slide (`_includes/deck/closing.html`: the wines side by side, the next evening, the recap link) is added to every deck by the layout. `closing_wines: false` in the front matter leaves out the wines, for a deck that already has such a slide;
   - then set `slides: true` in the data and, if the deck has it, delete `sitemap: false` from its front matter (it keeps an unfinished deck out of the sitemap).
5. **Check locally.** `bundle exec jekyll serve`, then look at `/tastings/` and `/tastings/<slug>/`. The Check workflow runs the same build, the data checks and a link crawl on every push.
6. **Calendar invite.** In the Cellar calendar (cellar.geneve@gmail.com), create the event on the tasting date and paste the tasting link into its description, for example `https://cellargeneve.com/tastings/<slug>/`. The calendar sync matches events by date and this link (the title is only a fallback). Then invite guests as usual.
7. **Availability, automatic from here.** On every invite change, and hourly, the calendar sync counts guests who have not declined (the organiser account excluded) and sends the count to the Update availability workflow, which writes `_data/availability.yml`. Pages redeploys, the card shows "N places available" or "Fully booked", and the sign-up form shows "N places available out of C". Do not edit `availability.yml` by hand; to remove a count, run Update availability from the Actions tab with `taken` set to `clear`. To hold a corrected count against the sync (for example after a reschedule, until the invites are fixed), set `taken` by hand and add `pinned: true` under that tasting: the sync and manual runs then leave the entry alone. Delete the `pinned: true` line to let the sync resume. To show a tasting as "Fully booked" whatever the real count (display only), add `force_fully_booked: true` to its entry in `_data/tastings.yml`: the overview card, the home page's Next up row, the sign-up dialog and the stories then read it as full, while `availability.yml` keeps the real count and the sync keeps updating it. Delete the line to undo; the daily status sync also deletes it once the tasting is past. Setup and troubleshooting: `tools/calendar-sync/README.md`.
8. **After the evening.** The daily Sync tasting status workflow sets `status: past` and removes `capacity` and `cost_estimate`. It also adds the evening's empty block to `_data/night_after.yml`.
   - **The night after.** Fill in the five lines of that block: three things to remember, the number of the bottle of the night, what to try next. The page `/tastings/<slug>/night-after/`, and the links to it from the deck's closing slide, the Tastings archive and the chapter page, appear once all five are written and disappear if one is emptied.
9. **Instagram Stories (optional).** Add a page to `assets/social/instagram/stories/src/` with `layout: story`, a `story_type`, a `permalink`, `sitemap: false` and `tasting_slug: <slug>` (see the existing files). Render the PNGs with:
   ```
   cd scripts && npm install && npx playwright install chromium
   node render-stories.js
   ```
   It needs the Ruby toolchain as well (it runs its own Jekyll build). The fonts are self-hosted (`assets/fonts/`), so no access to Google Fonts is needed.

## Maps

The drawings in `_includes/maps/` and `_data/maps.yml` come from `scripts/base-maps.js` and are only redrawn to change their area. Coasts and borders: Natural Earth, through world-atlas. Rivers: World Data Bank II and GSHHG, in `scripts/rivers.json`. Towns: GeoNames. The circles, counts and numbers are placed at build time from `_data/tastings.yml` and `_data/places.yml`.

### The Atlas

The shapes in `assets/atlas/` (one JSON per region, `base.json` for the wide map, `relief/` for the shading) come from `scripts/atlas-shapes.py` and are only redrawn to add an appellation. The steps are at the top of that file: add the INAO name to `REGIONS`, look at `--check`, write, then `node scripts/atlas-cards.js`. It needs Python with `scripts/atlas-requirements.txt`. It does not redraw the coasts, the rivers of the wide map, the named vineyards (`plots`) or the `d` in `outlines.json`. What the shapes are made of:

- Appellations: INAO, "Délimitation parcellaire des AOC viticoles de l'INAO", from data.gouv.fr (updated 30 November 2026). Communes: IGN ADMIN EXPRESS. Lakes and rivers: IGN BD CARTO. The licence (Licence Ouverte) asks for the credit on the page, with producer and date (`credit` in `_data/atlas.yml`), and nothing may suggest that INAO or IGN approved the map.
- Whole regions: `outlines.json`, one grey outline per French wine region, joined from every INAO plot that carries one of its names (plots less than 2.4 km apart are joined, small crumbs dropped). Each region file has a finer `outline` for when it is open. `p` (where the name sits) marks a region a tap answers with "Not poured yet"; `areas` lists what we have there; `in` means its name is already on a circle. The groups:
  - Bordeaux: Bordeaux and every appellation inside it.
  - Sud-Ouest: Bergerac and its neighbours, Duras, Marmandais, Buzet, Brulhois, Cahors, Coteaux du Quercy, Gaillac, Fronton, Saint-Sardos, Marcillac, Estaing, Entraygues, Millau, Madiran, Saint-Mont, Tursan, Béarn, Jurançon, Irouléguy.
  - Languedoc: Languedoc and its crus, Corbières, Minervois, Fitou, Limoux, Cabardès, Malepère, Saint-Chinian, Faugères, the Muscats of the Hérault.
  - Roussillon: Côtes du Roussillon, Collioure, Banyuls, Maury, Rivesaltes.
  - Provence: Côtes de Provence, Aix, Varois, Baux, Bandol, Palette, Pierrevert, Cassis, Bellet.
  - Corsica: Corse, Ajaccio, Patrimonio, Muscat du Cap Corse. Savoie: Savoie, Seyssel, Bugey. Lorraine: Moselle, Côtes de Toul.
  - Burgundy: Chablis and the Yonne, Côte d'Or, Côte Chalonnaise, Mâconnais. Beaujolais: Beaujolais, its crus, Coteaux du Lyonnais. Jura, Alsace: all their appellations.
  - Loire: from the Muscadet to Sancerre, with Fiefs Vendéens, Haut-Poitou, Orléans, Saint-Pourçain, Côtes d'Auvergne, Forez, Côte roannaise.
  - Northern Rhône: its crus, Côtes du Rhône plots north of Montélimar, the Diois. Southern Rhône: the other Côtes du Rhône, Ventoux, Luberon, Costières de Nîmes, Grignan, Vivarais.
  - Champagne, Cassis and Bellet are not in the plot data. They are drawn from the communes in INAO's "Aires géographiques des AOC/AOP" (9 October 2025), so they are wider than the vineyards.
- Colour is only for appellations: poured in full, coming (all its wines still ahead) in a lighter tint, worked out from `tastings.yml`. It is the colour of the chapter. To give a region its own colour, add a line to `region_colours` (appellations, circle, home map) or `region_outlines` (its outline) in `_data/atlas.yml`; after changing an outline, run `node scripts/atlas-cards.js`.
- Relief: Terrain Tiles, whose Europe data come from EU-DEM (Copernicus). Coasts: Natural Earth. Rivers on the wide map: World Data Bank II.
- Coordinates are flat: x = longitude x 68.8, y = -latitude x 100, stored x 1000 in the paths.

A wine lands on its appellation by the name in `appellation`. A pin marks a village, never the vineyard, and the page says so; add one in `villages` in `_data/atlas.yml`. An appellation we poured that has no shape yet goes in `undrawn`, so the panel of its region says so. A named vineyard is drawn only from an outline in the INAO data (`plots`). Côte du Py, Château-Thébaud and Monnières-Saint Fiacre have no outline there, so they are village pins. `node scripts/atlas-cards.js` redraws the small region maps of the home page. The page colours the appellations on them itself (`_includes/atlas-card-areas.html`).

### Colours and styles

`assets/css/main.css` holds the base, the menu, the forms and the older pages; `assets/css/site.css`, loaded after it, holds the look of every page: Home, Tastings, Chapters, Paintings, the Atlas, and the shared type, buttons, links and colours of the inner pages (Wines, Grapes, one chapter). Each chapter's colour is the `color` in its `_chapters/` file.

### Going back to the site of 25 December 2026

The site as it was before this structure is kept on GitHub under the name `archive-2026-12-25`. This puts its files back, on main, ready to commit:

```bash
git fetch origin archive-2026-12-25 && git restore --source FETCH_HEAD --staged --worktree -- .
```

Keep the newer `_data/availability.yml` and `_data/tastings.yml` if evenings or guests have changed since: `git restore --source HEAD --staged --worktree -- _data/availability.yml _data/tastings.yml`. Then commit and push. History stays, so this can be undone the same way.

## Calendar feed

`/calendar.ics` holds every dated evening since 24 December 2026, held ones included, so an evening does not vanish from a guest's calendar afterwards. It is rebuilt each time the site is, and calendar apps fetch it when they choose (Google can take a day). The file needs CRLF line ends, which `.gitattributes` protects.

## Christmas Night 2026 (branch christmas-night-draft)

The wine slides of this blind tasting are kept on this branch until the
evening. Go-live is one step, documented in `_golive/README.md`
(`bash _golive/golive.sh`). Research and sources: `_golive/DOSSIER.md`.

## Theme-less slots

A date can be held before its theme is decided, as the one-off slot of September 2026 was. The entry uses:

- `slug: tbd-YYYY-MM-DD`, so it cannot clash with a real tasting;
- `title: "Theme to be announced"`, `region: "TBD"`, `description: Theme and wines are still to be decided.`;
- the real `date`, `date_tbd: false`, `location`, `capacity`, `status: upcoming`, `slides: false`, `tags: []` and `wines: []`;
- no `chapter` and no `chapter_order`, so the slot stays off the chapter pages and chapter filters until it has a theme.

A slot already assigned to a chapter, with its theme still open, carries `chapter` and `chapter_order` so it shows on that chapter's page.

It shows on the schedule as a dated upcoming evening with the usual sign-up. Its deck in `_tastings/<slug>.html` is a cover only, plus the shared wine-slide loop, so it grows as wines are added. To turn the slot into a tasting, rename the slug (see below), set the title, description, tags, chapter and wines, add the assets, and set `slides: true` once the deck is ready.

## Link previews

Every page and deck shares the same preview image, `assets/share/default.jpg`, set once under `defaults` in `_config.yml`, so a new page has it without doing anything. The Grape Studies, Rhône and Loire chapters set their own with `image:` (`path` and `alt`) in `_chapters/*.md`. These files are separate 1200x630 crops: changing a cover does not change them.

## Renaming a slug

A slug appears in several places. Change all of them in one commit:

1. `slug:` in `_data/tastings.yml`, and every wine `image:` path of that tasting.
2. The deck file: `_tastings/<old>.html` becomes `_tastings/<new>.html`. The URL changes too: add `redirect_from: /tastings/<old>/` to the deck's front matter so links already shared keep working.
3. The folder `assets/tastings/<old>/` becomes `assets/tastings/<new>/`, and every `/assets/tastings/<old>/` path inside the deck.
4. The availability key: do not edit `_data/availability.yml` by hand. Run Update availability from the Actions tab with the old slug and `taken` set to `clear`, then run `forceResend` in the Apps Script editor (or wait for the next invite change) to write the count under the new key.
5. Story front matter in `assets/social/instagram/stories/src/`: `tasting_slug`, `tasting_slug_a`, `tasting_slug_b`. The feed post builders in `assets/social/instagram/feed/*/src/` match wines by slug too.
6. The link in the calendar invite description, so guests get the new URL (matching still works with the old one, since it uses the date and the link prefix).
7. Build locally, or push and watch the Check workflow: it flags a deck without a matching slug, missing images and availability keys without a tasting.

## Stack

Jekyll · GitHub Pages · Formspree · Supabase (reserved)

---

*Cost = bottles, plus about 10 CHF each for food. Nothing on top.*
