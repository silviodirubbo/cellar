# Loire, Chapter II: feed carousel

15 slides, 4:5 (1080x1350). Seven are graphic slides, rendered here at
2160x2700. Eight are photo slots for Silvio's own photos, added in Instagram
when composing the post. File names carry the final position, so the
graphic slides already sort into the right order.

| # | Type | File or photo |
|---|------|---------------|
| 1 | GRAPHIC | slide-01-cover.png: "Loire", "Chapter II" |
| 2 | PHOTO SLOT | Opener. The chapter at a glance: bottles lined up, the table, or the room. |
| 3 | PHOTO SLOT | Optional. A painting or a place photo that sets the mood of the river. Skip it and the carousel still reads; the graphic slides do not depend on it. |
| 4 | GRAPHIC | slide-04-river.png: "The river, west to east", the six tastings along one line |
| 5 | GRAPHIC | slide-05-western-loire.png: Western Loire, three tastings |
| 6 | PHOTO SLOT | Muscadet, 8 Oct. The four bottles, a glass of the pale wine, or the oyster side of the evening. |
| 7 | PHOTO SLOT | Savennières & Bonnezeaux, 23 Oct. The Savennières line-up, or the Bonnezeaux poured last. |
| 8 | PHOTO SLOT | Saumur & Champigny, 14 Nov. The sparkling wines being poured, or the two Champigny reds side by side. |
| 9 | GRAPHIC | slide-09-touraine-centre.png: Touraine and the Centre, three tastings |
| 10 | PHOTO SLOT | Chinon & Bourgueil, 20 Nov. The three Cabernet Franc bottles, or the reds in the glass. |
| 11 | PHOTO SLOT | Vouvray & Montlouis, 27 Nov. The five Chenins from sparkling to moelleux, or the sweet one in the glass. |
| 12 | PHOTO SLOT | Sancerre & Pouilly-Fumé, 5 Dec. The Silex bottle, or the two Sancerre vintages together. |
| 13 | GRAPHIC | slide-13-closing.png: "Six tastings along the river, west to east." and the site link |
| 14 | GRAPHIC | slide-14-all-bottles-west.png: every bottle of the Western Loire, one row per tasting |
| 15 | GRAPHIC | slide-15-all-bottles-east.png: every bottle of Touraine and the Centre, one row per tasting |

Notes for composing

- Order of the photo slots inside each group follows the river and the
  dates: west to east is also the order the tastings were poured.
- If slot 3 is skipped the carousel has 14 slides and nothing else moves.
- Photos are used as taken: no crop, filter or retouch was applied to them
  here, and none of them is in this folder.
- The caption is drafted separately.

Rebuilding the graphic slides

    cd src
    npm i @fontsource/cormorant-garamond @fontsource/dm-mono   # or set FONTSOURCE_DIR
    python3 key.py      # bottle cutouts into src/bottles/
    python3 build.py    # slide HTML into src/
    node render.js      # PNGs into this folder (needs playwright)

The chapter-specific settings live in src/chapter.py. render.js refuses to
write a PNG if either font failed to load, an image did not decode, or any
text or image sits within 60px of an edge.
