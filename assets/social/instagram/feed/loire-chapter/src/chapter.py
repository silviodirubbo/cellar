# Chapter config for the feed carousel: the only chapter-specific part of
# build.py, key.py and wines.py. The chapter name, numeral and colour are
# read from _chapters/<slug>.md.
# GROUPS run west to east; within a group the
# tastings run in the order they were poured, which for the Loire is also the
# order along the river.
CHAPTER=dict(
    slug='loire',
    expect_colour='#5B6670',             # guard against a silent palette change
    closing='{n} tastings along the river, west to east.',
    river_title='The river, west to east.',
    map_title='The Loire valley.',
    river_ends=('Atlantic','Centre'),
)
GROUPS=[
    ('western-loire','Western Loire',['muscadet','savennieres-bonnezeaux','saumur-champigny']),
    ('touraine-centre','Touraine and the Centre',['chinon-bourgueil','vouvray-montlouis','sancerre-pouilly-fume']),
]
ORDER=[s for _,_,g in GROUPS for s in g]
# Final carousel positions of the graphic slides (photo slots fill the gaps,
# see ../CAROUSEL.md).
POS=dict(cover=1,map=4,river=6,group0=7,group1=11,closing=15,bottles=16)   # map takes 4 and 5
