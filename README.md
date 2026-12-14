# MERIDIAN-26 — a terminal in the browser

The booking computer of the **Grand Meridian Hotel**, closed since 1926.
A terminal with a virtual file system, four themes and a small detective quest:
*Miss E. Vance checked into room 313 and never checked out.*

> Everything is pretend: folders and files are a JavaScript object in this browser tab.
> The page never runs a real command and has no server.

## Run it

* Double-click `index.html`, or
* open the folder in VS Code and use **Live Server**, or
* publish the folder on GitHub Pages / Vercel (it is a static site).

Run the tests (Node 18+, no packages to install):

```bash
npm test
```

## What you can type

`help` shows the groups, `help files` one group in detail, `help grep` (or `man grep`) one command.

**Level 1** (`help basics`)

| Command | | Command | |
|---|---|---|---|
| `help [group\|cmd]` | list commands | `touch file` | new empty file |
| `ls [-a] [path]` | list a folder (`-a` hidden files) | `echo text [> f \| >> f]` | print or write to a file |
| `cd [path]` | `..`, `~`, `-`, absolute or relative | `clear` | clear (also Ctrl+L) |
| `pwd` | where am I | `history [-c]` | your commands |
| `cat file...` | print files | `mkdir [-p] dir` | new folder |

**Files** (`help files`)

| Command | | Command | |
|---|---|---|---|
| `grep [-i] word file...` | lines with a word, with line numbers | `cp from to` | copy a file |
| `head [-n N] file` | first N lines (10) | `mv from to` | move or rename |
| `tail [-n N] file` | last N lines (10) | `rm [-r] path` / `rmdir dir` | delete / delete an empty folder |
| `wc file` | lines, words, characters | `find [path] name` | find by part of the name |
| `sort [-r] file` / `uniq file` | sorted / no repeated lines | `tree [path]`, `man cmd` | draw folders, the manual |

**Tools** (`help tools`)

| Command | | Command | |
|---|---|---|---|
| `calc (2 + 3) * 4` | calculator (no `eval`!) | `cal` | October 1926 |
| `dice [N]` | roll dice | `uptime`, `uname [-a]` | the old computer |
| `rev text` | text backwards | `date`, `whoami` | the hotel's answers |
| `banner text` | BIG letters | `theme amber\|green\|cyber\|grandma`, `reset` | look, restore the hotel |

**Hotel** (`help fun`)

| Command | | Command | |
|---|---|---|---|
| `quest`, `unlock room code` | the story of room 313 | `roomservice [dish]` | the menu, place an order |
| `map` | the floors and where you are | `radio` | news from 1926 |
| `joke`, `fortune` | bad jokes, fortunes | `postcard text` | saved in `~/postcards/` |
| `weather` | outside the window | `tip` | tip the bellhop (keep tipping…) |
| `elevator` | call the elevator | `cowsay`, `coffee`, `hack` | fun |

**Effects** (`help effects`): `matrix` and `rain` (6 seconds; any key or click stops them;
just one line of text if your system asks for less motion), `sound on|off` (typewriter clicks,
off at first), `crt on|off` (flicker and stripes).

**Games** (`help games`): `guess` then `guess 50` (higher or lower?), `rps rock|paper|scissors`
(or `камень|ножницы|бумага`), `hangman` then `hangman e`. Games are saved, so a reload does not lose them.
Keys: **↑ / ↓** history (the half-typed line comes back), **Tab** completes commands and paths,
**Ctrl+L** clears, **Ctrl+C** cancels the line. `"quotes"` keep spaces: `touch "my notes.txt"`.

There are hidden files and a few secret commands. `ls -a` is your friend.

### Commands panel

The **Commands** button in the top bar (next to the themes) opens a list of commands next to the
screen; on a phone it slides up from the bottom.

* Commands are grouped the same way as in `help`: **Level 1**, **Files**, **Tools**, **Hotel**, **Effects**, **Games**. The list is built
  from the `HELP` object in `js/commands.js`, so the panel and `help` always match.
* **Click** a command to type it into the input line (the cursor goes there; nothing runs yet).
  **Double-click** runs it. On a phone, a tap types the command and closes the drawer.
* Keyboard: **Tab** moves between commands, **Enter** types the chosen one, **Esc** closes the panel.
* Secret commands and quest answers are not in the panel. Find them yourself.
* The page remembers whether the panel was open (in localStorage).

## Example session

```text
guest@meridian:~$ ls
readme.txt  todo.txt
guest@meridian:~$ mkdir "my folder"
guest@meridian:~$ echo "a   b" > "my folder/note.txt"
guest@meridian:~$ cat "my folder/note.txt"
a   b
guest@meridian:~$ cd ../../..
guest@meridian:/$ cd /hotel/lobby
guest@meridian:/hotel/lobby$ ls -a
.desk_note  guestbook.txt  welcome.txt
guest@meridian:/hotel/lobby$ cat welcome.txt/x
cat: /hotel/lobby/welcome.txt: Not a directory
guest@meridian:/hotel/lobby$ cat ghost.txt
cat: ghost.txt: No such file or directory
guest@meridian:/hotel/lobby$ echo <img src=x onerror=alert(1)>
<img src=x onerror=alert(1)>
guest@meridian:/hotel/lobby$ unlock room313 111
unlock: the lock does not move. Wrong code.
  The porter's note said: read the recipe like a lock.
guest@meridian:/hotel/lobby$ dance
dance: command not found. Type help.
```

## How it is built

| File | Job |
|---|---|
| `design.md` | written first: commands, file system, parsing rules, quest |
| `js/parser.js` | text → command name, arguments, redirect (quotes, escapes, errors) |
| `js/fs.js` | the virtual file system: paths, folders, files, locked rooms |
| `js/world.js` | the hotel: starting folders and texts |
| `js/commands.js` | the commands (and `HELP` / `HELP_GROUPS`), history rules, Tab completion, the `calc` parser |
| `js/terminal.js` | the page: keys, printing with `textContent`, boot animation, saving, Commands panel, matrix/rain canvas, typewriter sound |
| `tests/` | 83 tests with Node's built-in test runner |
| `prompts/` | the prompt log, step by step |
| `docs/traps.md` | the usual AI mistakes (XSS, paths, parsing, history) and how they are handled |

## Security

* No server, no `eval`, no `innerHTML`: output is always text, so `echo <img src=x onerror=alert(1)>`
  shows the characters and runs nothing.
* Limits against huge output: a command can be at most 10 000 characters, one command prints at
  most 1 000 lines and 5 000 characters per line, a file holds at most 200 000 characters, and the
  screen keeps the last 3 000 lines. Pasting a million characters gives an error in under a second.
* History is kept after a page refresh on purpose (saved in localStorage); `history -c` clears it.
* The optional "real folder" mode is not built: this terminal never touches real files.
* See `docs/traps.md` for why a web page that runs *real* commands is a security hole.
