# MERIDIAN-26 — design

A terminal that runs in the browser and pretends to be the old computer of the
abandoned **Grand Meridian Hotel**. Every "file" and "folder" is a JavaScript
object in memory. Nothing is ever executed on a real machine.

## 0. The main rule: a virtual file system, not real commands

The terminal never calls a server, `eval`, `child_process` or `fetch`.
A command is just a name → a JavaScript function that reads or changes the
in-memory tree and returns lines of text.

Why it matters: a web page that sends what you type to a server, which runs it
in a real shell (`exec(req.body.cmd)`), lets anyone on the internet delete files,
read passwords or take over the server. AI assistants will happily write such a
page without a warning, so this project shows the safe design on purpose.

Second rule: **output is text, never HTML.** Every line is put on the page with
`textContent`, so `echo <script>alert(1)</script>` prints those characters and
runs nothing.

## 1. Architecture

```
index.html          page: screen, prompt line, script tags
css/style.css       4 themes (amber, green, cyber, grandma) + CRT effect
js/parser.js        input string → { name, args, redirect } (pure, tested)
js/fs.js            VirtualFS: tree, paths, read/write/mkdir (pure, tested)
js/commands.js      command table; each command returns lines (pure, tested)
js/world.js         the hotel: starting folders, files, quest secrets
js/terminal.js      DOM: typing, history, Tab, boot animation, themes, storage
tests/*.test.js     node:test tests (npm test), no libraries needed
```

`parser`, `fs`, `commands` and `world` do not touch the DOM, so they run in Node
for tests and in the browser as plain `<script>` files. The page also works when
opened by double-clicking `index.html` (no ES modules, no build step).

## 2. How input is parsed (`js/parser.js`)

`parse(line)` returns `{ name, args, redirect, error }`.

| Input | Result |
|---|---|
| `""`, `"   "`, tab only | `name: ""` → nothing happens, nothing saved to history |
| `  ls    -a   /hotel ` | `ls`, `["-a", "/hotel"]` (extra spaces and tabs ignored) |
| `echo "hello   world"` | `["hello   world"]` (spaces inside quotes kept) |
| `echo 'it"s'` | `['it"s']` (the other quote type is a normal character) |
| `echo "say \"hi\""` | `['say "hi"']` (backslash escapes inside double quotes and outside) |
| `touch ""` | `[""]` → the command reports an empty name |
| `echo a"b c"d` | `["ab cd"]` (quotes can be glued to text, like bash) |
| `echo "open` | `error: "unclosed quote"` |
| `echo hi > note.txt` | redirect `{ mode: ">", path: "note.txt" }` |
| `echo hi >> note.txt` | redirect `{ mode: ">>", path: "note.txt" }` |
| `echo <b>hi</b>` | `["<b>hi</b>"]` (a `>` glued to text is text, so HTML is never a redirect) |
| `echo ">"` | `[">"]` (a quoted `>` is text, not a redirect) |
| `echo hi >` | `error: "missing file name after >"` |

Rules: split on unquoted whitespace; `"..."` and `'...'` group words; `\` escapes
the next character outside single quotes; an unquoted `>` or `>>` **at the start
of a word** starts a redirect (`echo hi > note.txt`, `echo hi >note.txt`); a `>`
inside a word (`a>b`, `<script>`) is a normal character. Found while testing:
the first version turned `echo <script>alert(1)</script>` into a redirect to a file
named `alert(1)</script`.
Redirects work for `echo` and `cat`. The command name is not
case-sensitive (`LS` works).

## 3. File system (`js/fs.js`)

Node = `{ type: "dir", children: {}, locked?: code }` or `{ type: "file", content }`.

Path rules (all tested):

* `/` is the root, `~` is `/home/guest`, relative paths start from `cwd`.
* `.` stays, `..` goes up; `..` at the root **stays at the root**
  (`cd ../../..` from anywhere ends at `/`, never "above" it).
* Repeated slashes and a trailing slash are fine: `//hotel///lobby/`.
* Names may not contain `/` and may not be `.` or `..` when creating.

Errors (text the user sees):

| Situation | Message |
|---|---|
| `cd`/`cat`/`ls` a path that does not exist | `No such file or directory` |
| `cd notes.txt` | `Not a directory` |
| `cat /hotel` | `Is a directory` |
| `mkdir lobby` when it exists | `File exists` |
| `mkdir a/b/c` without `-p` | `No such file or directory` (use `-p`) |
| `cd`/`ls`/`cat` inside a locked room | `Permission denied: the door is locked` |
| `rm /` | refused |

Saving: the whole tree is saved to `localStorage` after each command that
changes it, together with `cwd`, theme and quest progress. `reset` restores the
original hotel.

## 4. Commands

### Level 1 (required)

| Command | What it does |
|---|---|
| `help [group\|command]` | `help`: the groups and their command names; `help files`: one group in detail; `help grep`: one command |
| `ls [-a] [path]` | list a folder; folders end with `/`; `-a` shows hidden `.files` |
| `cd [path]` | change folder; `cd` alone → `~`; `cd -` → previous folder |
| `pwd` | print current folder |
| `cat file...` | print files; `cat a > b` copies |
| `mkdir [-p] dir...` | create folders |
| `touch file...` | create an empty file (or keep an existing one) |
| `echo [text]` | print text; `> file` overwrites, `>> file` appends |
| `clear` | clear the screen (also Ctrl+L) |
| `history [-c]` | numbered history; `-c` clears it |

### Groups

Every command is a function in `Shell.prototype.commands` and has a line in `HELP`
(`js/commands.js`). `HELP_GROUPS` puts them in groups; `help` and the Commands panel
both read it, so they always match. Secret commands are not in `HELP`.

| Group (`help <key>`) | Commands |
|---|---|
| Level 1 (`basics`) | the table above |
| Files (`files`) | `tree`, `cp`, `mv`, `rm`, `rmdir`, `find`, `grep`, `head`, `tail`, `wc`, `sort`, `uniq`, `man` |
| Tools (`tools`) | `calc`, `dice`, `rev`, `banner`, `cal`, `date`, `uptime`, `uname`, `whoami`, `theme`, `reset` |
| Hotel (`fun`) | `quest`, `unlock`, `map`, `joke`, `fortune`, `weather`, `elevator`, `roomservice`, `radio`, `postcard`, `tip`, `cowsay`, `coffee`, `hack` |
| Effects (`effects`) | `matrix`, `rain`, `sound`, `crt` |
| Games (`games`) | `guess`, `rps`, `hangman` |

### Files

| Command | What it does |
|---|---|
| `grep [-i] word file...` | lines that contain the word, as `N: line` (`file:N:` with several files); `-i` ignores case |
| `head / tail [-n N] file...` | first / last N lines (10 by default); also `-nN`; a bad N is an error |
| `wc file...` | lines, words, characters (and a total for several files) |
| `cp from to` | copy a file; if `to` is a folder, into it. Folders can't be copied; a copy onto itself is an error |
| `mv from to` | move or rename a file or folder; never into itself; `~`, `/` and the folder you are in can't be moved |
| `find [path] name` | every file and folder below `path` whose name contains `name` (any case) |
| `rmdir folder...` | remove only an empty folder (otherwise: use `rm -r`) |
| `sort [-r] file`, `uniq file` | lines A-Z (or Z-A); `uniq` removes repeats that stand next to each other, like the real one |
| `man command` | the same as `help command` |

`find` skips hidden files (like `ls` without `-a`) and does not look inside locked rooms,
so it can't spoil the quest. `cp`, `mv` and `find` stop at a locked door like `cd` does.

### Tools

| Command | What it does |
|---|---|
| `calc expression` | numbers, `+ - * / %`, brackets, minus signs; see below |
| `dice [N]` | roll 1–20 dice: `⚃ ⚀  4 + 1 = 5` |
| `rev text` | text backwards (`Array.from`, so an emoji stays whole) |
| `banner text` | 5-row ASCII letters; only A-Z, 0-9 and spaces, at most 12 characters |
| `cal` | October 1926; the weekday of the 1st comes from `Date`, the 13th is highlighted |
| `uptime`, `uname [-a]` | `up 36,525 days…`, `MERIDIAN-26 OS 1.26 (steam-powered)` |

**How `calc` works without `eval`.** `eval("2+3")` would run *any* JavaScript, so
`calc alert(1)` would run code. Instead `calc` has its own small parser:

1. **Tokenizer**: the text becomes a list of tokens: numbers and `+ - * / % ( )`.
   Any other character is an error at once (`unexpected "a" at position 1`), so
   `alert(1)` is never even read to the end.
2. **Recursive descent**: one function per priority level.
   `expr` handles `+ -` and calls `term`; `term` handles `* / %` and calls `unary`;
   `unary` handles signs (`-5`); `primary` is a number or `( expr )`.
   Since `expr` asks `term` for its parts, `2+3*4` becomes `2+(3*4)` = 14.
3. **Errors**: division or `%` by zero, a missing or extra bracket, a missing number,
   two numbers without an operator, more than 50 brackets inside each other (so a huge
   input can't overflow the stack), a result too big to show.
4. `0.1 + 0.2` is shown as `0.3` (12 significant digits).

### Hotel

| Command | What it does |
|---|---|
| `map` | ASCII floors (floor3, lobby, kitchen, basement); shows if room 313 is locked and `◄ you are here` |
| `joke` | 13 bad jokes (hotel, programmers, moths), never the same one twice in a row |
| `weather` | always fog, October 1926 |
| `elevator` | never arrives; a counter in `state` gives the next excuse each time |
| `roomservice [dish]` | the menu; with a dish, an order and a funny answer |
| `radio` | invented 1926 news bulletins, one after another |
| `postcard text` | saves `~/postcards/postcard-N.txt` (max 500 characters) |
| `tip` | the count is kept in `state`; the 5th tip writes the hidden file `/hotel/lobby/.bellhop_whisper`, which tells the secret `elevator please` |

### Effects

The command only returns `{ effect: { name, ms, hint, fallback } }`; `js/terminal.js` draws it.

| Command | What it does |
|---|---|
| `matrix` | falling letters on a `<canvas>` over the screen for 6 s, in the theme's `--fg` / `--accent` / `--bg` |
| `rain` | slanted rain drops over the text for 6 s |
| `sound on\|off` | typewriter clicks while typing and a bell on Enter, made with the Web Audio API (a short burst of noise through a band-pass filter), no sound files; off by default |
| `crt on\|off` | the flicker and stripes of the screen (`[data-crt="off"]` in CSS) |

Any key or click stops an effect. The key is caught first (capture phase), so it is not
typed, and Enter does not run anything. With `prefers-reduced-motion` the page prints the
`fallback` line instead of animating. `sound` and `crt` are kept in `state` and survive `reset`.

### Games

| Command | How to play |
|---|---|
| `guess` / `guess N` / `guess new` | a number from 1 to 100; the answer is "Higher!" or "Lower!" and the number of tries; best score kept |
| `rps rock\|paper\|scissors` | against the porter; Russian words work too (`камень`, `ножницы`, `бумага`); score kept |
| `hangman` / `hangman e` / `hangman word` / `hangman new` | hotel words, 6 misses, a letter tried twice costs nothing |

The games keep their state in `this.state` (saved to `localStorage` with the shell),
so a game survives a page reload. `reset` ends the games but keeps the theme, sound and crt.

### Level 2 — personality

* Theme: amber CRT terminal from 1986 that a hotel used for bookings;
  boot animation (memory check, "loading guest ledger…"), scanlines, glow.
* `theme amber | green | cyber | grandma` — grandma mode is big, warm, serif
  text with tea-coloured paper and polite messages.
* Fun: `fortune` (hotel-themed fortunes), `cowsay text` (a moth says it),
  `coffee` (room service ASCII cup), `hack` (fake "hacking" with a twist),
  `bellhop`, `sudo …`, `xyzzy`, `rm -rf /` jokes.
* Easter eggs: hidden files (`ls -a`), a ghost in the basement, `.secret` in home.

### Mini-game: "Room 313"

Run `quest`. The last guest of 1926, E. Vance, never checked out of room 313.

1. `cat /hotel/lobby/guestbook.txt` → the guest and the room.
2. `ls -a /hotel/lobby` → hidden `.desk_note`: the porter hid the master code in the kitchen.
3. `cat /hotel/kitchen/recipes.txt` → the numbers of the recipe give the code.
4. `cd /hotel/floor3/room313` → locked. `unlock room313 <code>`.
5. `cat diary.txt` inside → the ending and the last command, `checkout`.

`quest` shows progress (which clues are found) and a hint for the next step.
Clues are found by `cat`, so the file system *is* the game.

## 5. History

* Empty commands are not saved.
* The same command twice in a row is saved once.
* Arrow Up / Down move through history; the half-typed line is kept and comes
  back after going down past the newest entry.
* Saved in `localStorage` (max 200), so it survives a page reload.

## 6. Huge output

Added after checking the full task text ("what if someone prints a million characters?").

| Limit | Value | Why |
|---|---|---|
| One command | 10 000 characters (`maxlength` + a check in the shell) | parsing and saving stay instant; a longer command is refused and not saved in history |
| Output of one command | 1 000 lines, then "… N more lines not shown" | drawing 100 000 lines would freeze the tab |
| One output line | 5 000 characters, then "… (+N characters)" | same |
| One file | 200 000 characters ("File too large") | localStorage holds about 5 MB for the whole page |
| Screen | last 3 000 lines | old lines are removed from the page as new ones come |

## 7. Tests (`npm test`)

Node's built-in test runner, no packages:

* `parser.test.js` — empty input, spaces/tabs, quotes, escapes, unclosed quote,
  redirects, quoted `>`.
* `fs.test.js` — `..` above root, `cd` into a file, missing files, `mkdir -p`,
  locked rooms, hidden files.
* `commands.test.js` — every level-1 command, XSS text stays text, history rules,
  echo redirects, the full quest; at least one test for every command in every group
  (`calc`: priority, brackets, division by zero, `2+abc`, `alert(1)` stays an error,
  and no `eval` / `new Function` anywhere in `js/`); every `HELP` command run with no
  arguments and with rubbish arguments prints no `undefined` and does not crash.
