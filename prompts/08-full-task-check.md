# 08 — Checking against the full task text

**Tool:** Claude (claude.ai)

## Prompt

> (attached the full task file `build_your_own_terminal.txt`) Is everything done according to this task?

## What changed and why

The full task had three things the first summary did not:

1. **Huge output.** Pasting a million characters could freeze the page and break saving.
   Added limits: 10 000 characters per command, 1 000 lines and 5 000 characters per line of
   output, 200 000 characters per file, last 3 000 lines on screen (design.md section 6).
   Browser check: 1 000 000 characters → error in 0.3 s; 2 500 commands → the screen keeps 3 000 lines.
2. **Example session in the README.** Added.
3. **The exact trap examples:** `echo <img src=x onerror=alert(1)>` and `mkdir "my folder"`.
   They already worked; now they have their own tests (47 tests in total).

Decisions written down: history is kept after a refresh on purpose; the optional
"real folder" mode is not built.
