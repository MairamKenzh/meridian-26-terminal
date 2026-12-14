# 03 — Virtual file system

**Tool:** Claude (claude.ai)

## Prompt

> Write `js/fs.js`: a `VirtualFS` class where folders and files are plain objects in memory
> (section 3 of design.md). It must never touch a real disk. Path rules: `/`, `~`, `.`, `..`,
> repeated and trailing slashes; `..` at the root stays at the root. Give clear errors for
> `cd` into a file, `cat` of a folder, missing paths, existing names, and locked folders
> (for the quest). Add `mkdir -p`, `touch`, `write` with append, `rm -r` that refuses `/`,
> home and the current folder, `unlock(path, code)`, and save/load as JSON.
> Write node:test tests for all the path traps.

## What happened

* 13 tests, all passing: `cd ../../..` → `/`, `cd notes.txt` → "Not a directory" and
  the current folder stays the same, `cat` of a missing file, locked room 313, hidden
  `.files`, `mkdir -p`, save/load.
* The key line against "going above the root": `..` does `parts.pop()`, and `pop()` on an
  empty list does nothing.
