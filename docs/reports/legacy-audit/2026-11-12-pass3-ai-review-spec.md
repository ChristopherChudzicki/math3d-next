# Pass 3: AI review of the screenshot pairs

## Short version

Claude Opus 5.5 judges each `next:threejs` pair: is math3d-next's render (order-independent transparency and glossy shading on) at least as good as math3d-react's? The goal is parity or better, not identical pixels. Requests go through the Message Batches API, one pair per request, with structured output. A person checks what the model flags, the 50 most-viewed scenes, and a sample of the rest. Budget: under $50; expected about $25.

## Decisions (owner, 2026-11-12)

- Capture with OIT and gloss on (`?renderer=threejs`), which will be the defaults. The pixel diff then differs almost everywhere, so the model judges instead.
- Scenes are public, so sending screenshots to the API is fine. Keys still stay out of GitHub.
- The two math3d-react bugs (`react_color_range`, `react_axis_label`) are intended differences.

## One request per pair

The pairs are `next:threejs` pairs with both captures `ok`, excluding taken-over scenes: about 490.

- **Model:** `claude-opus-5-5`, `output_config.effort: "high"`, `max_tokens` 16000 (thinking counts against it).
- **System prompt**, the same for every request:
  - the task: compare two renders of one scene, judged from the reader's side;
  - what to ignore: anti-aliasing, a pixel or two of line width, font rasterisation, and small lighting changes;
  - every tag's text from `tags.ts` (`TAGS`), as the intended differences.
- **User message:**
  - the math3d-react image, then the math3d-next image, each labelled;
  - the tags `tagsFor` gives the scene;
  - the scene's migrated items as JSON, whole items only, up to 8,000 characters, then "N more items omitted".
- **`custom_id`:** the first 32 hex characters of SHA-256 of `key|pair id`. Pair ids alone repeat when two scenes have identical screenshots.

### Output (`output_config.format`)

Every field is required, and `additionalProperties` is false.

```json
{
  "verdict": "fine | intended | regression | react_wrong | unsure",
  "intended": ["<a TAGS key>"],
  "differences": ["<one sentence per difference not covered by `intended`>"],
  "worse": ["<one sentence per place math3d-next is worse, intended or not>"]
}
```

- The verdicts are the gallery's (`VERDICT_KINDS`), plus `unsure`.
- `regression` only when math3d-next is worse: a graphic missing or wrong, a wrong colour mapping, a wrong camera.
- A difference that is as good as math3d-react, or better, is `fine`. `react_wrong` means math3d-react draws it wrong.

## `yarn pass3 ai-review --dir <dir> --legacy <legacy.jsonl> [--keys k1,k2 | --limit n | --all]`

One command, safe to rerun:

1. **Collect** any batch in `ai_batches.jsonl` that has ended, appending to `ai_reviews.jsonl`: the pair id, the key, the output, `usage`, and a hash of the system prompt.
   - A result that is `errored`, `expired` or `canceled`, that stopped on `max_tokens` or `refusal`, or whose text isn't JSON, gets no review.
2. **Submit** the pairs with no review under the current prompt that aren't in an unfinished batch, after printing their count and an estimated cost. `--keys` resubmits those keys anyway; without it the command needs `--limit` or `--all`, so a bare run can't spend the whole budget. The prompt hash covers every tag's text, so editing one tag makes `--all` resubmit every pair.
3. **Wait** until the batch ends, polling every minute, then collect it.
4. **Print** the cost from `usage` at batch prices ($2 / $10 per million input and output tokens).

The SDK signs in with the `ant auth login` profile. The gallery shows the model's verdict and `differences` beside the human verdict, and sorts by them: `regression`, `unsure`, any other with a `worse` note, `react_wrong`, then the rest. A human verdict always wins.

## Pilot

About 20 pairs:

- the most-viewed pair for each tag;
- the 10 untagged pairs that differ most.

Claude and the owner check them in the gallery. The full run (`--all`) goes ahead if:

- no regression is called `fine` or `intended`;
- at most 3 are wrongly called `regression`;
- the pilot's cost × 25 is under $35.

Otherwise, revise the prompt and rerun the pilot with `--keys`.

## Human review

- A person checks every `regression`, `unsure` and `react_wrong`.
- A person also checks every pair among the 50 most-viewed scenes, which carry 61% of all views, so a single miss there changes the answer.
- A person checks a seeded 10% of the other `fine` and `intended` pairs. The gallery has no section for them yet.
- Claude groups the confirmed differences in-session from `ai_reviews.jsonl`. Each regression group becomes a witan task listing its most-viewed keys.

## Report

Write it beside this spec as `<date>-pass3.md`, aggregates only:

- **What counts:** human-confirmed regressions, plus `next_failed`.
  - `react_failed` and taken-over scenes are out of the denominator and are reported beside the rate.
  - So are scenes sampled only as `feature:` or `calibration:` examples.
- **Top 200 scenes** (73% of views): an exact view-weighted rate.
- **The rest:** estimated from the uniform draws outside the top 200, with a bootstrap CI. One draw holds 22% of the draws' weight, so give the unweighted rate too.
- **Model miss rate:** from the 10% check, reported beside the regression rate.
- **The goal:** regressions under 5% of views.
