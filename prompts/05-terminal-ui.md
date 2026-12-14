# 05 — The browser terminal

**Tool:** Claude (claude.ai)

## Prompt

> Make `index.html`, `css/style.css` and `js/terminal.js`. A CRT monitor on the page with a
> screen and a prompt line `guest@meridian:~$`. Print every line with `textContent` only —
> no `innerHTML` anywhere. Arrow Up/Down for history (keep the half-typed line), Tab completion,
> Ctrl+L clears, Ctrl+C cancels the line. Save the shell (files, folder, history, theme, quest)
> to localStorage after each command, and survive a broken save. A boot animation with a memory
> test and a logo, short on later visits, skipped with any key, off with prefers-reduced-motion.
> Four themes: amber, green, cyber, grandma. It must work by double-clicking index.html.

## What happened

* Browser check (Playwright): 25 checks, all passing at the end.
* Two layout bugs found on a phone (390 px) and fixed:
  the page scrolled sideways because the wide ASCII art set the width of the grid track
  (`grid-template-columns: minmax(0, 1fr)` fixed it), and the `help` table did not fit —
  now usage and description are two parts that stack on narrow screens.
