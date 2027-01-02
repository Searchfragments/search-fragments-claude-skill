# Search Fragments Claude Code skill

[![GitHub stars](https://img.shields.io/github/stars/Searchfragments/search-fragments-claude-skill?style=social)](https://github.com/Searchfragments/search-fragments-claude-skill/stargazers) [![Free at searchfragments.com](https://img.shields.io/badge/free-searchfragments.com-2f6fed)](https://searchfragments.com)

Cross-check answers and research in one place: fact-check a document, an AI or agent answer, or a half-memory against every source, with sources.

This skill is for Claude Code. Before Markdown notes, research drafts, or changed files are saved or shipped, it checks each point and writes a `Checked by Search Fragments` block with **Found**, **Leads**, **Contradicted**, or **Not reachable**, plus original web source URLs.

## What it does

1. Reads one Markdown note, several notes, or changed `.md` files (`--changed`).
2. Calls `scan_document` at `https://searchfragments.com/api/mcp`, paging with `offset` in steps of 25.
3. Maps each point to Found, Leads, Contradicted, Not reachable, or Not checked.
4. With `--write`, inserts or updates a verdict block wrapped in `<!-- search-fragments:start -->` … `<!-- search-fragments:end -->`.

Unsourced points stay on the page and are marked **Not reachable**. Not reachable means this search reached nothing to continue from, not that it does not exist.

The default cap is `--max-notes 10` (10 notes per run).

## Quick install

Node 18+ is required. The checker has zero npm dependencies.

### Copy into Claude Code skills

```bash
git clone https://github.com/Searchfragments/search-fragments-claude-skill.git
mkdir -p ~/.claude/skills/search-fragments-check/scripts
cp search-fragments-claude-skill/SKILL.md ~/.claude/skills/search-fragments-check/SKILL.md
cp search-fragments-claude-skill/scripts/check-notes.mjs ~/.claude/skills/search-fragments-check/scripts/check-notes.mjs
```

Then in Claude Code:

```bash
node ~/.claude/skills/search-fragments-check/scripts/check-notes.mjs --changed --write
```

### Plugin install

This repository is also a Claude Code plugin and marketplace:

```bash
claude plugin marketplace add Searchfragments/search-fragments-claude-skill
claude plugin install search-fragments-claude-skill@search-fragments
```

Or load it for one session:

```bash
claude --plugin-dir ./search-fragments-claude-skill
```

The plugin skill lives at `skills/search-fragments-check/SKILL.md`. Root `SKILL.md` is the copy used for `~/.claude/skills/search-fragments-check/`.

## Usage

```bash
node scripts/check-notes.mjs path/to/note.md
node scripts/check-notes.mjs path/to/a.md path/to/b.md --write
node scripts/check-notes.mjs --changed --write
node scripts/check-notes.mjs path/to/note.md --json
cat path/to/note.md | node scripts/check-notes.mjs -
node scripts/check-notes.mjs path/to/note.md --run-tag claude-skill-e2e
node scripts/check-notes.mjs --changed --max-notes 10 --write
```

Optional environment:

- `SEARCH_FRAGMENTS_URL` — MCP endpoint (default `https://searchfragments.com/api/mcp`)
- `SEARCH_FRAGMENTS_API_KEY` — sent as `Authorization: Bearer` when set

Notes over 100,000 characters print a notice and are left unchanged. HTTP 429 or a daily-cap response prints:

> Search Fragments daily free limit reached; set SEARCH_FRAGMENTS_API_KEY or re-run tomorrow

and the process exits 0.

## Example output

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

## Privacy

Note text is sent to `searchfragments.com` for checking; document text is not stored in the logs.

If Search Fragments saves you a search, a ⭐ on this repo helps other people find it.

## Support

Questions: [hello@searchfragments.com](mailto:hello@searchfragments.com)

MIT licensed.
