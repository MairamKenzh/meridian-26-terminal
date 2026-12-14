# 07 — Checking the AI traps

**Tool:** Claude (claude.ai) + Playwright (headless Chrome) for the browser checks

## Prompt

> Check every trap from the task in a real browser, not only in unit tests:
> `echo <script>alert(1)</script>` and `<img onerror>` (no alert, no HTML elements in the output),
> `echo "hello world"`, extra spaces, an unclosed quote, empty input, `cd ../../..`,
> `cd` into a file, `cat` of a missing file, ↑/↓ with duplicates and a half-typed line,
> history, files and theme after a page reload, a broken localStorage save, Ctrl+L,
> and a phone screen. Write `docs/traps.md`: each trap, what usually goes wrong, what we do,
> and which test proves it, plus the "real commands" server example for the class.

## What happened

* 25 browser checks, all passing (after the two phone layout fixes from step 05).
* Bugs found during the project, all fixed:
  1. `>` inside `<script>…</script>` was parsed as a redirect (step 02).
  2. The page scrolled sideways on phones (step 05).
  3. The `help` table didn't fit on phones (step 05).
