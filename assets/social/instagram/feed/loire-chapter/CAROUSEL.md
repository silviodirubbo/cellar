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
| 4 | GRAPHIC | slide-04-map-west.png: "The Loire valley.", western half of the map (tastings 01 to 04) |
| 5 | GRAPHIC | slide-05-map-east.png: eastern half of the map (05 and 06) with the key to all six |
| 6 | GRAPHIC | slide-06-western-loire.png: Western Loire, three tastings |
| 7 | PHOTO SLOT | Muscadet, 8 Oct. The four bottles, a glass of the pale wine, or the oyster side of the evening. |
| 8 | PHOTO SLOT | Savennières & Bonnezeaux, 23 Oct. The Savennières line-up, or the Bonnezeaux poured last. |
| 9 | PHOTO SLOT | Saumur & Champigny, 14 Nov. The sparkling wines being poured, or the two Champigny reds side by side. |
| 10 | GRAPHIC | slide-10-touraine-centre.png: Touraine and the Centre, three tastings |
| 11 | PHOTO SLOT | Chinon & Bourgueil, 20 Nov. The three Cabernet Franc bottles, or the reds in the glass. |
| 12 | PHOTO SLOT | Vouvray & Montlouis, 27 Nov. The five Chenins from sparkling to moelleux, or the sweet one in the glass. |
| 13 | PHOTO SLOT | Sancerre & Pouilly-Fumé, 5 Dec. The Silex bottle, or the two Sancerre vintages together. |
| 14 | GRAPHIC | slide-14-closing.png: "Six tastings along the river, west to east." and the site link |
| 15 | GRAPHIC | slide-15-all-bottles.png: all 24 bottles in river order, six to a row |

Notes for composing

- The photo slots in each group follow the river and the dates: west
  to east is also the order the tastings were poured.
- If slot 3 is skipped, the carousel has 14 slides and nothing else moves.
- Slides 4 and 5 are one map split across two slides: keep them together
  and in this order, so the map joins up as you swipe.
- The river-line slide from the earlier version ("The river, west to
  east.") is not in this carousel; it can be restored from src/build.py.
- Photos are used as taken. No crop, filter or retouch was applied to them
  here, and none of them is in this folder.
- The map on slide 4 is the Loire overview map the chapter decks already
  use (assets/tastings/muscadet/map_loire.jpg), cropped only to drop a
  stray UI card at its right edge and a half-cut label at the bottom.
- The caption is drafted separately.

Rebuilding the graphic slides

    cd src
    npm i @fontsource/cormorant-garamond @fontsource/dm-mono   # or set FONTSOURCE_DIR
    python3 key.py      # bottle cutouts into src/bottles/
    python3 build.py    # slide HTML into src/
    node render.js      # PNGs into this folder (needs playwright)

The chapter-specific settings are in src/chapter.py. render.js refuses to
write a PNG if either font failed to load, an image did not decode, or any
text or image sits within 60px of an edge.
