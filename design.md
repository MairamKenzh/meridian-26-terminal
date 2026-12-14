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
| `help [command]` | list of commands, or details for one |
| `ls [-a] [path]` | list a folder; folders end with `/`; `-a` shows hidden `.files` |
| `cd [path]` | change folder; `cd` alone → `~`; `cd -` → previous folder |
| `pwd` | print current folder |
| `cat file...` | print files; `cat a > b` copies |
| `mkdir [-p] dir...` | create folders |
| `touch file...` | create an empty file (or keep an existing one) |
| `echo [text]` | print text; `> file` overwrites, `>> file` appends |
| `clear` | clear the screen (also Ctrl+L) |
| `history [-c]` | numbered history; `-c` clears it |

### Extra

`tree [path]`, `rm [-r] path`, `whoami`, `date`, `theme [name]`, `reset`.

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
  echo redirects, the full quest.
