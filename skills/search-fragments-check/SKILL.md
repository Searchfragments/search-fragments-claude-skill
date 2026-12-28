---
name: search-fragments-check
description: Check Markdown notes and research drafts with Search Fragments before saving or shipping.
license: MIT
---

# Search Fragments check for Claude Code

Cross-check answers and research in one place: fact-check a document, an AI or agent answer, or a half-memory against every source, with sources.

Use this skill before Markdown notes, research drafts, or changed `.md` files are saved or shipped. Each point comes back **Found**, **Leads**, **Contradicted**, or **Not reachable**, with original web source URLs.

## When this skill activates

Use this skill when:

- You are about to save or ship a Markdown note, research draft, or second-brain page
- A write, edit, or commit would change one or more `.md` files
- The user asks to check notes, a draft, or changed files before saving or shipping
- Unsourced points are still on the page and need a verdict

## Before saving or shipping

1. Write the note or draft first. Keep the original claim text. Keep original web source URLs (`https://…`) on the page.
2. Run the check **before** treating the save or ship as finished.

The checker is `scripts/check-notes.mjs`. Node 18+ is enough. There are no npm dependencies.

From this repository:

```bash
node scripts/check-notes.mjs path/to/note.md --write
node scripts/check-notes.mjs --changed --write
```

If this skill was copied into `~/.claude/skills/search-fragments-check/`:

```bash
node ~/.claude/skills/search-fragments-check/scripts/check-notes.mjs path/to/note.md --write
node ~/.claude/skills/search-fragments-check/scripts/check-notes.mjs --changed --write
```

If this skill was installed as a Claude Code plugin, run the `scripts/check-notes.mjs` that ships with the plugin (repository root, or next to this skill under `skills/search-fragments-check/scripts/`).

`--write` inserts or updates the verdict block in each Markdown file. Use `--json` when you need the mapped points as JSON. Use `-` to read one note from stdin. `--changed` checks changed `.md` files. `--max-notes 10` is the default cap of 10 notes per run.

3. Read the `## Checked by Search Fragments` block. Act on the verdicts:
   - **Found**: keep the claim and the cited web URL
   - **Leads**: keep the claim, keep the leads, and mark what still needs a source
   - **Contradicted**: revise the claim to match the sources, or record the contradiction on the page
   - **Not reachable**: keep the claim on the page and mark it Not reachable
   - **Not checked**: leave the point visible and note that this scan did not finish it

4. Save or ship the file with the verdict block still wrapped in:

```
<!-- search-fragments:start -->
…
<!-- search-fragments:end -->
```

A later `--write` replaces that block in place.

## Keep unsourced points on the page

Keep unsourced points on the page and mark them **Not reachable**.

Not reachable means this search reached nothing to continue from, not that it does not exist.

The verdict block lists original web source URLs (`https://…` or `http://…`) so a reader can open the page that was checked.

## Verdict block

The script writes this Obsidian-style block:

```markdown
<!-- search-fragments:start -->
## Checked by Search Fragments

`notes/ulrich-1984.md` · 2026-12-28

Found 1 · Leads 0 · Contradicted 0 · Not reachable 1

- **Found** #search-fragments #found
  Ulrich (1984) published "View through a window may influence recovery from surgery" in Science.
  - [Science](<https://www.science.org/doi/10.1126/science.6143402>) (science.org)

- **Not reachable** #search-fragments #not-reachable
  A half-remembered follow-up study on the same ward.

Not reachable means this search reached nothing to continue from, not that it does not exist.

Checked with [Search Fragments](https://searchfragments.com).
<!-- search-fragments:end -->
```

Tags: `#search-fragments #found`, `#search-fragments #leads`, `#search-fragments #contradicted`, `#search-fragments #not-reachable`, `#search-fragments #not-checked`.

## Limits and keys

- Endpoint: `https://searchfragments.com/api/mcp` (override with `SEARCH_FRAGMENTS_URL`)
- Optional key: `SEARCH_FRAGMENTS_API_KEY` sent as `Authorization: Bearer …`
- Default cap: `--max-notes 10` (10 notes per run)
- Notes over 100,000 characters: the script prints a clear notice and leaves the page unchanged
- Daily free limit or HTTP 429: the script prints `Search Fragments daily free limit reached; set SEARCH_FRAGMENTS_API_KEY or re-run tomorrow` and exits 0
- Test runs: `--run-tag <tag>` sends `run_tag` and `x-sf-exclude-graph: 1`

## Privacy

Note text is sent to `searchfragments.com` for checking; document text is not stored in the logs.
