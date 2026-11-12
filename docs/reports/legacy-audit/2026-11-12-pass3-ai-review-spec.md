# Pass 3: AI review of the screenshot pairs

## Short version

Claude Opus 5.5 judges every pass-3 pair: math3d-react's screenshot against math3d-next's three.js screenshot, with order-independent transparency and glossy shading on. Requests go through the Message Batches API, one pair per request, with structured output. A second, text-only request groups the differences the first pass found. A person reviews what the model flags, plus a spot check of what it passes. Budget: under $50 in all; expected cost is $20–30.

## Decisions (owner, 2026-11-12)

- Capture `next:threejs` with OIT and gloss on (`?renderer=threejs`): they will be the defaults. The pixel diff stops being a useful gate, so the model judges.
- Use the Batch API: half price, and results are keyed by `custom_id`, so no pair can be dropped or misattributed.
- Scenes are public, so sending screenshots to the API is fine. Keys still stay out of GitHub.
- Treat the three math3d-react bugs (`react_color_range`, `react_blank_visibility`, `react_axis_label`) as intended differences.

## One request per pair

Every pair with both captures `ok`, except taken-over scenes: about 490.

- **Model:** `claude-opus-5-5`, adaptive thinking, `effort` from the pilot (`high` or `medium`), `max_tokens` 8000.
- **System prompt** (the same for every request, versioned as `PROMPT_VERSION`):
  - the task: compare two renders of one scene; math3d-react is the reference, not ground truth;
  - what to ignore: anti-aliasing, a pixel or two of line width, font rasterisation, small lighting and highlight changes, colour shifts where translucent graphics overlap;
  - every tag's text from `tags.ts` (`TAGS`), as the list of intended differences.
- **User message:**
  - the math3d-react image, then the math3d-next image, each labelled (1024×768 PNG, about 1,050 tokens each);
  - the tags `tagsFor` gives this scene;
  - the scene's migrated items as compact JSON (`id`, `type`, `description`, and the properties that set what is drawn), cut at 8,000 characters.
- No heatmap: with gloss on it lights up every shaded surface.
- **`custom_id`:** the first 32 hex characters of the SHA-256 of the pair's `id`. Pair ids contain `|` and `:`, which `custom_id` doesn't allow.

### Output (`output_config.format`, JSON schema)

```json
{
  "verdict": "same | intended | regression | react_wrong | unsure",
  "intended": ["<tag>", "..."],
  "differences": "<one sentence per difference not covered by `intended`, or empty>",
  "severity": "none | minor | major",
  "confidence": "low | medium | high"
}
```

- `same`: no difference beyond what the system prompt says to ignore.
- `intended`: every difference is explained by tags listed in `intended`.
- `regression`: math3d-next draws something wrong or missing. `react_wrong`: math3d-react draws it wrong.
- `major`: a reader would misread the math (a missing or wrong graphic, a wrong colour mapping, a wrong camera). `minor`: noticeable, but the math reads the same.

## CLI

Commands added to `yarn pass3`. Each appends to a JSONL file in the output directory, like the rest of the harness:

| Command                                           | Does                                                                                                                                             | Writes                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `ai-submit [--keys] [--limit] [--effort] [--yes]` | Builds requests for pairs with no review at this `PROMPT_VERSION` and effort, prints the count and projected cost, and submits only with `--yes` | `ai_batches.jsonl` (`batch_id`, `custom_id` → pair id, settings) |
| `ai-collect`                                      | Fetches results of ended batches; `errored` and `expired` requests are left without a review, so the next `ai-submit` resubmits them             | `ai_reviews.jsonl` (pair id, the output, `usage`, settings)      |
| `ai-cluster`                                      | One ordinary (not batch) request: every non-`same` review's `differences`, with pair ids → named clusters                                        | `ai_clusters.json`                                               |

`ai-collect` prints the actual cost from `usage` at batch prices ($2 / $10 per million input / output tokens for Opus 5.5). The SDK authenticates with the `ant auth login` profile.

A model review is advisory. It sits beside human verdicts in the gallery and never replaces one.

## Pilot

About 30 pairs, before the full run:

- the most-viewed example of each math3d-react bug and each renderer tag;
- 10 of the old `unexpected` route;
- 10 that the old diff called `alike`.

Claude in this session labels them from the images before reading the model's output, and the owner settles disagreements. Run the pilot at `effort` `high` and `medium` (about $3 in all). Choose `medium` if it matches `high` on these labels.

**Go on to the full run if:** no labelled regression comes back `same` or `intended`, at most 3 false `regression`s, and the projected cost is under $35.

**Otherwise:** revise the system prompt (bump `PROMPT_VERSION`) and rerun the pilot.

## Human review

- The gallery sorts by model verdict: `regression`, `unsure`, `react_wrong`, then the rest. Each card shows the verdict, `differences`, `severity` and `confidence`.
- A person checks every `regression`, `unsure` and `react_wrong`, plus a random 10% of `same` and `intended`, to estimate what the model misses.
- `ai-cluster` names the groups. Each regression cluster becomes a witan task with its most-viewed keys.

## Report

Write it to `reports/`, with aggregates only:

- the regression rate, raw and weighted by `times_accessed`;
- the clusters;
- the model's miss rate from the spot check;
- pass-2 labels against the model's verdicts.

The sample is the 200 most-viewed scenes plus 300 drawn uniformly. Count the top 200 exactly. Estimate the rest from the uniform draws outside the top 200, scaled to the scenes outside it. The goal is under 5% of views in regressions.

## Budget

| Step               | Pairs | Estimate |
| ------------------ | ----- | -------- |
| Pilot, two efforts | 60    | ~$3      |
| Full run           | ~490  | ~$15–25  |
| Clustering         | 1     | < $1     |
| Each pilot rerun   | 30    | ~$1.5    |

Per pair: about 4,500 input tokens ($0.009) plus 1,500–3,500 thinking and output tokens ($0.015–0.035), at batch prices.
