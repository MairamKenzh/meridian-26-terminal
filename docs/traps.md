# The AI traps, and how this project handles them

A list of the mistakes an AI assistant usually makes when asked for "a terminal in the browser",
what this project does instead, and which test proves it.

| Trap | What usually goes wrong | What MERIDIAN-26 does | Proof |
|---|---|---|---|
| **Real commands** | The page sends input to a server that runs it in a real shell. Anyone can then delete files or read secrets on the server. | No server at all. Commands are JavaScript functions over an object in memory (`js/fs.js`). | `etc/hotel.conf`; there is no `fetch`, `eval` or `innerHTML` in `js/` |
| **XSS** | `echo <img src=x onerror=alert(1)>` runs code, because output is added with `innerHTML` (a plain `<script>` added this way usually does not run, an `<img onerror>` does). | Every line is printed with `textContent`; the shell never returns HTML. | `commands.test.js` "XSS from the task", browser test: no `<img>`/`<script>` in the output, no alert |
| **`>` inside HTML** | The parser takes the `>` in `</script>` as a redirect and creates a file. *(Our own first version did this; a test caught it.)* | A redirect starts only at the beginning of a word: `echo hi > file`. | `parser.test.js` "HTML is just characters" |
| **Above the root** | `cd ../../..` ends at an empty path or crashes. | `..` at `/` stays at `/`. | `fs.test.js` "never goes above the root" |
| **`cd` into a file** | The current folder becomes a file; next `ls` breaks. | `Not a directory`, the folder does not change. | `fs.test.js`, `commands.test.js` "cd traps" |
| **`mkdir` of an existing folder** | Silently replaces the folder and loses its files. | `mkdir: x: File exists` (`-p` is fine with existing folders). | `fs.test.js` "mkdir" |
| **`cat` of a missing file** | `undefined` printed, or a JS error. | `cat: x: No such file or directory`; `cat` of a folder → `Is a directory`. | `commands.test.js` "cat traps" |
| **Quotes** | `mkdir "my folder"` makes two folders, `echo "a   b"` loses the spaces. | A real tokenizer: double and single quotes, `\` escapes, glued quotes, an error for an unclosed quote. | `parser.test.js` (14 tests) |
| **Empty input** | Empty lines are saved in history or crash the parser. | Nothing happens, nothing is saved. | `parser.test.js`, `commands.test.js` |
| **History duplicates** | Pressing Enter on `ls` five times stores five `ls`. | The same command twice in a row is stored once; max 200. | `commands.test.js` "history" |
| **History lost on reload** | History lives in a variable and disappears. | Saved to `localStorage` with the files and theme; a broken save starts a fresh hotel instead of a blank page. | browser test: reload keeps history, files and theme |
| **Huge output** | Pasting a million characters, or `cat` of a giant file, freezes the tab; localStorage fills up and the save silently breaks. | Max 10 000 characters per command, 1 000 lines and 5 000 characters per line of output, 200 000 characters per file, last 3 000 lines on screen. | `commands.test.js` "huge input", "huge output", "files can't grow"; browser: 1 000 000 characters → error in 0.3 s |
| **Dangerous `rm`** | `rm -r /` happily deletes everything, including the folder you stand in. | Refuses `/`, `~` and the current folder. | `fs.test.js`, `commands.test.js` "rm" |

## Example for the class: why "real commands" is a security hole

This is the kind of server code an AI may write when asked for a "web terminal".
**Do not use it.** It is shown only to explain the danger.

```js
// server.js — DANGEROUS, for discussion only
app.post("/run", (req, res) => {
  exec(req.body.cmd, (err, stdout) => res.send(stdout)); // runs ANY text as a real command
});
```

Whatever a visitor types is run on the server with the server's rights: reading `.env` with
passwords, deleting the project, installing anything. Filtering "bad words" does not fix it,
because there are endless ways to write the same command. The only safe design for a learning
terminal is the one used here: no real shell, only a pretend file system in the browser.
