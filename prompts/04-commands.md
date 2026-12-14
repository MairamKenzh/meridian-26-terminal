# 04 — Level 1 commands, history, quest logic

**Tool:** Claude (claude.ai)

## Prompt

> Write `js/world.js` (the hotel folders and texts from design.md, with the quest code hidden
> in the recipe) and `js/commands.js`: a `Shell` class with a command table. Every command is a
> function that returns lines of text — never HTML, never a real command.
> Level 1: help, ls [-a], cd, pwd, cat, mkdir [-p], touch, echo with > and >>, clear, history [-c].
> History: no empty commands, no duplicates in a row, max 200, saved with the rest of the state.
> Add tree, rm, theme, reset, the quest (clues are found by `cat`, room 313 opens with `unlock`),
> Tab completion, and a "did you mean" for typos. Then tests for all of it, including
> `echo <script>alert(1)</script>` and the whole quest from start to finish.

## What happened

* 15 more tests (42 in total), all passing.
* The XSS test checks two things: the output is the literal text, and no file
  named `alert(1)</script` appears (the bug from step 02 would have created one).
* `rm -rf /` is answered with a joke; `rm` also refuses `~` and the folder you are in.
