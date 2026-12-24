# Changelog

## 1.0.4

- Installs on Node 24 and later again. The old `better-sqlite3` 11 has no ready-made
  file for them, so the install tried to compile it and failed. Now version 13.
- Needs Node 22 or newer. Node 20 no longer gets updates.
- `npx huischeck` starts. The packages that the first build needs were development
  packages, so an install from npm did not have them and the build failed.
- `npx huischeck add-user` works before the first start, as the quick start says. It
  makes the database.

## 1.0.3

- Added AGENTS.md: the invariants that fail silently rather than loudly, chiefly
  that deterministic logic stays in code, that grounding and `responseSchema` are
  never combined on Gemini 3, and that no default ever carries personal data.
  `CLAUDE.md` points at it.

## 1.0.2

- All four screenshots now render inline in the README, on GitHub and on npm.

## 1.0.1

- **Removed a seeded household profile that described a specific couple.** It
  shipped in 1.0.0. Beyond being someone else's personal detail, it silently
  skewed every user's neighbourhood research toward what that household cared
  about. It now starts empty and falls back to a generic buyer.
- Added ARCHITECTURE.md, CONTRIBUTING.md, SECURITY.md and screenshots.

## 1.0.0

First public release.

- One Funda URL in, one scored due-diligence report out.
- Commute gates computed twice per reference location, off-peak and rush hour,
  with live traffic. The gate uses the rush-hour figure.
- Erfpacht scored as a first-class risk, not a footnote.
- Neighbourhood safety from three parallel grounded research passes, merged
  before extraction, because a single pass misses recent incidents.
- Deterministic affordability over the 2026 lending norms: max mortgage,
  energy-label bonus, NHG, startersvrijstelling, kosten koper, and net monthly
  cost after hypotheekrenteaftrek. Every constant cited to its source.
- Condition read from the listing text and the full harvested photo gallery,
  with red flags that must quote their trigger.
- Weighted 0-100 score across six components, weights editable in Settings.
