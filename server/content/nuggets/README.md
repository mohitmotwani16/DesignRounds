# Nugget ladders

Every library question (`src/data/prompts.js`) has one file here, `<promptId>.json`. A nugget is a
short incident drill: the design is already on the canvas, one part of it is failing, and the
learner explains what broke and how to fix it to the AI interviewer.

## Format (schemaVersion 2)

- `design.diagram`: the one shared architecture for the question, 8–18 components. Every drill
  in the file is played on this same design.
- `design.summary`: two or three sentences about that design. The interviewer reads it.
- `nuggets`: the ladder, 5–6 drills ordered easiest first, each with `level` (1, 2, 3…) and
  `difficulty`:

| difficulty | drills per ladder | minutes | what it asks for |
| --- | --- | --- | --- |
| easy | 1–2 | 2–3 | one component, one well-known fix |
| medium | 2–3 | 3–4 | two parts interact; the fix has a trade-off |
| hard | 1–2 | 4–5 | a failure across components, under concurrency, partial failure or scale |

A drill's `incident` names the components and edges it highlights. They must exist in the shared
design, and no two drills may highlight exactly the same components. The full rules are in
`server/modules/nuggets/schema.js` (`ladderProblems`, `designProblems`).

Access follows the library: a free question's drills are free, a Plus question's drills need Plus.

## Building and checking

```sh
npm run nuggets:build -- <promptId>          # build one question's ladder (Gemini, about 2 minutes)
npm run nuggets:build -- --missing           # every library question without a ladder
npm run nuggets:build -- --force <promptId>  # rebuild an existing ladder
node scripts/check-nuggets.mjs               # validate everything and refresh src/data/nuggets.json
```

The build checks the model's output against every rule and sends it back for repair when it
breaks one. `check-nuggets` (part of `npm run check:build`) fails when a library question has no
ladder, so adding a question to the library means building its ladder too.

## Retired drills

`retired/` holds the earlier v1 drills, each with its own small diagram. They are never listed
or picked; they stay only so that sessions started on them still resolve by id. A new drill
must not reuse a retired id.
