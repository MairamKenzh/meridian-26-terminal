# 06 — Personality: themes, fun commands, easter eggs, quest

**Tool:** Claude (claude.ai)

## Prompt

> Give the terminal a character: the booking computer of an abandoned 1926 hotel.
> Boot screen like a 1986 BIOS ("Loading room keys … 1 missing"), a logo, and four themes:
> amber CRT, green mainframe, cyber neon, and "grandma" (warm paper, serif, polite errors:
> "Oh dear, … Never mind, sweetie."). Fun commands: fortune (hotel fortunes), cowsay with a moth
> instead of a cow, coffee, hack (fake hacking that ends in the lost and found, and says
> nothing was hacked). Easter eggs: hidden `.secret`, `.desk_note`, a ghost in the basement,
> `sudo`, `xyzzy`, `exit`, `rm -rf /`. The quest must be played only with cd, ls, cat:
> guest book → hidden note → recipe numbers (code 472) → unlock room313 → diary → checkout.

## What happened

* All of it is in `js/world.js` (texts) and `js/commands.js` (commands); the page only prints.
* The first coffee ASCII art looked broken in the browser; replaced with a simpler cup.
* The quest has a test that plays it from start to finish (`commands.test.js`).
