# Daily Fold: how to design a model

You are designing ONE new, original origami model for the Daily Fold library.
It is saved as `model.json` (schema `dailyfold/model@1`). The website renders the
step diagrams and the 3D folding animation from this file, so the fold program
must be exact.

## The fold program

- The paper starts as `paper.shape`: a counter-clockwise polygon. Use the
  diamond `[[0,1],[-1,0],[0,-1],[1,0]]` (square on point), or the square
  `[[-1,-1],[1,-1],[1,1],[-1,1]]`. x grows right, y grows up.
- The `front` colour faces up at the start. `back` is the other side.
- Every coordinate in a step is in the paper's CURRENT folded position, after
  all earlier steps. Track positions carefully as you go (reflect points across
  each fold line).
- Step types:
  - `fold`: `line` [[x1,y1],[x2,y2]] is the fold line, which runs on past both
    ends. `move` [x,y] is any point strictly on the side that moves. Everything
    on that side (ALL layers) rotates 180° onto the other side. `dir` is
    `"valley"` (the flap comes up toward you, the default) or `"mountain"`
    (it goes behind).
  - `crease`: the same fields, but it folds and unfolds. It only adds a guide
    line.
  - `turn`: flip the whole model over side to side (x mirrors about the model's
    centre).
  - `decal`: last step only; reveals `decals` (eyes and similar), given as
    [[x,y,rx,ry],...] in FINAL coordinates.
- The engine folds every layer on the moving side. It cannot fold a single
  layer, open pockets, reverse-fold, squash or petal-fold. Design within that:
  sequences of whole-stack valley and mountain folds, turn-overs, and guide
  creases. Animals, faces, boats, cups, hats, leaves, stars, envelopes, tulips,
  arrows and gems all work.
- A fold must move something AND leave something still. To flip everything,
  use `turn`.
- Aim for 4 to 10 steps. The finished model must look recognisable from above
  as a flat silhouette in two colours. Use both colours on purpose.

## Worked check (do this for every fold)

For a fold line through A and B, a point P reflects to P' = 2F - P, where F is
the foot of the perpendicular from P to the line. Before writing the next step,
work out where the key corners went. Example: diamond, fold y=0 with move
(0,0.5) → the top corner (0,1) lands on (0,-1).

## Text

- `title` 3–40 chars, original and evocative (two words is ideal). It must not
  repeat an existing title.
- `summary` 30–220 chars: what it is and what makes the design work.
- Each step: `title` up to 40 chars in the imperative; `text` 20–260 chars. A
  child aged 8+ should be able to follow it with real paper. Give distances as
  fractions of an edge ("one fifth of the way along the top edge").
- `category`: Animals | Flowers | Boxes | Vehicles | Shapes | Decor.
- `difficulty`: Easy (≤6 folds) | Intermediate | Advanced. `minutes`: an
  honest folding time.
- `id`: lowercase-hyphen slug of the title. `date`: today's date in New York
  (YYYY-MM-DD).

## Quality bar

1. Run `node validate.js model.json index.json`. Fix every ERROR and rerun
   until it says VALID. Read every WARN and fix it unless it is clearly fine.
2. Run `node render.js model.json out/`, then LOOK at `out/final.svg` and a few
   step SVGs (open them with the Read tool). If the finished shape does not
   clearly read as the subject, redesign. Do not ship a blob.
3. Be honest: never claim a traditional model is new. If the design is a
   variant of a known fold, say so in the summary.

See `example/ember-fox/model.json` for a complete, valid model.

## Daily Drive task rules (checked by `node daily.js check`)

- Medium difficulty: `difficulty` "Intermediate", 7–12 steps, at least 5 `fold`/`crease` steps,
  at least one `mountain` fold and one `turn`, `minutes` 8–25.
- Add `"subject"`: one or two lowercase words naming what the model depicts ("cat", "sail boat").
  It must not repeat or closely resemble any subject in the library (e.g. "kitten" after "cat").
