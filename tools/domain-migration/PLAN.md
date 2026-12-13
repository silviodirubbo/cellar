# Move to cellargeneve.com: regeneration plan and go-live order

Prepared on the `domain-migration` branch. Nothing here has been run yet.
`tools/` is excluded from the Jekyll build, so this file is not published.

## What the branch already changes

- `_config.yml`: `url: "https://cellargeneve.com"`, `baseurl: ""`.
- `CNAME`: `cellargeneve.com`.
- `assets/js/main.js`: share links read the site root from `data-site-url`
  on `<html>` (set in `_layouts/default.html` from url + baseurl) instead of
  a hardcoded address.
- `scripts/check-links.js`: reads url and baseurl from `_config.yml`.
- `tools/calendar-sync/Code.gs`: matches both `cellargeneve.com/tastings`
  and `silviodirubbo.github.io/cellar/tastings` (see `TASTINGS_LINKS`).
- Story link bar, feed closing slides, feed builders and the Rhône capture
  script: display `cellargeneve.com`.
- `404.html`, `robots.txt`, `assets/css/main.css` comment, README files.

## QR codes: nothing to regenerate

All 71 QR images under `assets/tastings/**` were decoded. Every one points
to a producer, importer or reference page (for example
`https://www.domainehuet.com/`), none to the Cellar site. No other image in
`assets/` contains a decodable QR code.

## Social assets to re-render (only if they will be posted again)

Posts already published on Instagram or LinkedIn cannot be edited, and the
old address keeps working through GitHub's redirect, so re-rendering is only
needed for images that will be reused.

Instagram Stories, all from `scripts/render-stories.js` (the sources already
show the new URL through `_includes/story/linkbar.html`):

    story-02-what-it-is.png
    story-03-how-it-works.png
    story-16-chateauneuf-whites-spots-left.png
    story-27-upcoming-tastings.png
    story-28-clos-rougeard-teaser.png
    story-30-vouvray-montlouis-teaser.png
    story-32-vouvray-montlouis-chenin-range.png
    story-34-sancerre-pouilly-fume-teaser.png
    story-christmas-night-2026-01-cover.png

Command (after merge, from the repo root, with the Ruby gems installed):

    cd scripts && npm ci && cd ..
    node scripts/render-stories.js
    git add assets/social/instagram/stories/*.png

The script renders all 46 stories. Commit only the nine above unless a diff
in another one is intended (fonts or data may have moved since the last
render).

Instagram feed (each folder has its own `src/render.js`, which opens the
`slide-*.html` files directly; run `build.py` first only if the data changed):

    feed/christmas-night-2026/slide-9-closing.png      node src/render.js
    feed/fiano-horizontal/slide-b-closing.png          node src/render.js
    feed/loire-chapter/slide-15-closing.png            node src/render.js
    feed/rhone-chapter/slide-5-closing.png             node src/render.js
    feed/rhone-chapter/slide-6-chapters-screenshot.png node src/capture.js
    feed/rhone-chapter/slide-7-tastings-screenshot.png node src/capture.js

`capture.js` screenshots a locally served build (default
`http://127.0.0.1:8123`, override with `SITE_BASE`), so it now shows the
current Chapters and Tastings pages, not the ones from the original post.

LinkedIn (no source in this repo, so a rebuild means making them again):

    linkedin/pilot-launch/slide-4-chapters.png
    linkedin/pilot-launch/slide-5-tastings.png
    linkedin/pilot-launch/slide-6-propose-topic.png
    linkedin/rhone-chapter/05-chapters-screenshot.png
    linkedin/rhone-chapter/06-tastings-screenshot.png
    linkedin/rhone-chapter/07-closing.png

## After merge

1. Paste the new `tools/calendar-sync/Code.gs` into the Apps Script editor
   (script.google.com, as cellar.geneve@gmail.com) and save. Run `dryRun`
   and check the log shows `matched <slug> by link` for each invite.
2. Edit each upcoming invite description to the new link
   (`https://cellargeneve.com/tastings/<slug>/`). Old links still match.
3. Once no upcoming invite carries the old link, remove the old entry from
   `TASTINGS_LINKS`, here and in Apps Script.
