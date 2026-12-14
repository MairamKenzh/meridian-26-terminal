// Tests for the shell: commands, history, redirects, XSS, quest. node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { Shell, History } = require("../js/commands.js");

const text = (r) => r.lines.map((l) => (l.parts ? l.parts.map((p) => p.text).join("  ") : l.text)).join("\n");
const run = (sh, line) => text(sh.run(line));

test("every level-1 command exists and help basics lists it", () => {
  const sh = new Shell();
  const help = run(sh, "help basics");
  for (const c of ["help", "ls", "cd", "pwd", "cat", "mkdir", "touch", "echo", "clear", "history"]) {
    assert.ok(sh.commands[c], c + " exists");
    assert.match(help, new RegExp("^  " + c + "\\b", "m"));
  }
});

test("echo \"hello world\" keeps the space; extra spaces outside quotes collapse", () => {
  const sh = new Shell();
  assert.equal(run(sh, 'echo "hello world"'), "hello world");
  assert.equal(run(sh, 'echo "hello    world"'), "hello    world");
  assert.equal(run(sh, "echo   hello     world  "), "hello world");
  assert.equal(run(sh, "echo"), "");
});

test("XSS: echo <script> returns plain text, not HTML", () => {
  const sh = new Shell();
  const r = sh.run("echo <script>alert(1)</script>");
  assert.equal(r.lines[0].text, "<script>alert(1)</script>");
  assert.equal(r.lines[0].html, undefined); // the shell never produces HTML
  assert.equal(sh.fs.exists("alert(1)</script"), false); // and no file was created by accident
});

test("empty and whitespace input do nothing and are not saved", () => {
  const sh = new Shell();
  assert.deepEqual(sh.run("").lines, []);
  assert.deepEqual(sh.run("    ").lines, []);
  assert.equal(sh.history.items.length, 0);
});

test("history: no empty commands, no duplicates in a row, clear with -c", () => {
  const h = new History();
  ["ls", "ls", "  ls  ", "", "   ", "pwd", "ls"].forEach((c) => h.add(c));
  assert.deepEqual(h.items, ["ls", "pwd", "ls"]);
  const sh = new Shell();
  sh.run("pwd"); sh.run("pwd"); sh.run("ls");
  assert.match(run(sh, "history"), /1  pwd\n2  ls\n3  history/);
  sh.run("history -c");
  assert.deepEqual(sh.history.items, []);
});

test("history is limited to 200 and survives save/load", () => {
  const sh = new Shell();
  for (let i = 0; i < 250; i++) sh.run("echo " + i);
  assert.equal(sh.history.items.length, 200);
  const copy = new Shell(JSON.parse(JSON.stringify(sh)));
  assert.equal(copy.history.items.at(-1), "echo 249");
});

test("cd traps: above root, into a file, missing folder", () => {
  const sh = new Shell();
  sh.run("cd ../../..");
  assert.equal(run(sh, "pwd"), "/");
  sh.run("cd ~");
  assert.match(run(sh, "cd readme.txt"), /Not a directory/);
  assert.equal(run(sh, "pwd"), "/home/guest");
  assert.match(run(sh, "cd nowhere"), /No such file or directory/);
  assert.match(run(sh, "cd a b"), /too many arguments/);
});

test("cat traps: missing file, folder, no argument; several files", () => {
  const sh = new Shell();
  assert.match(run(sh, "cat nope.txt"), /cat: nope\.txt: No such file or directory/);
  assert.match(run(sh, "cat /hotel"), /Is a directory/);
  assert.match(run(sh, "cat"), /which file/);
  sh.run("echo one > a.txt"); sh.run("echo two > b.txt");
  assert.equal(run(sh, "cat a.txt b.txt"), "one\ntwo");
});

test("mkdir, touch, ls, ls -a, files with spaces", () => {
  const sh = new Shell();
  sh.run("mkdir photos");
  sh.run('touch "my notes.txt"');
  const ls = run(sh, "ls");
  assert.match(ls, /photos\//);
  assert.match(ls, /my notes\.txt/);
  assert.doesNotMatch(ls, /\.secret/);
  assert.match(run(sh, "ls -a"), /\.secret/);
  assert.match(run(sh, "mkdir photos"), /File exists/);
  assert.match(run(sh, "mkdir"), /missing folder name/);
  assert.match(run(sh, "ls -z"), /unknown option -z/);
});

test("echo > and >> write to files; > with other commands is refused", () => {
  const sh = new Shell();
  sh.run('echo "line one" > log.txt');
  sh.run("echo line two >> log.txt");
  assert.equal(run(sh, "cat log.txt"), "line one\nline two");
  assert.match(run(sh, "ls > out.txt"), /works only with echo and cat/);
  assert.match(run(sh, "echo x > /hotel"), /Is a directory/);
  assert.match(run(sh, 'echo "open'), /unclosed quote/);
});

test("unknown commands suggest a close one", () => {
  const sh = new Shell();
  assert.match(run(sh, "sl"), /command not found/);
  assert.match(run(sh, "cst readme.txt"), /Did you mean "cat"/);
  assert.match(run(sh, "LS"), /readme\.txt/); // names are case-insensitive
});

test("rm refuses dangerous targets", () => {
  const sh = new Shell();
  assert.match(run(sh, "rm -rf /"), /Absolutely not/);
  assert.match(run(sh, "rm -r ~"), /Refusing/);
  sh.run("touch tmp.txt"); sh.run("rm tmp.txt");
  assert.match(run(sh, "cat tmp.txt"), /No such file/);
});

test("Tab completion for commands and paths", () => {
  const sh = new Shell();
  assert.equal(sh.complete("hi").line, "history ");
  assert.equal(sh.complete("cat rea").line, "cat readme.txt ");
  assert.equal(sh.complete("cd /hotel/lo").line, "cd /hotel/lobby/");
  const cOptions = sh.complete("c").options.sort();
  assert.deepEqual(cOptions, Object.keys(sh.commands).filter((n) => n.startsWith("c")).sort());
  for (const c of ["cat", "cd", "checkout", "clear", "coffee", "cowsay"]) assert.ok(cOptions.includes(c), c);
});

test("the full quest: guest book → hidden note → recipe → unlock → diary → checkout", () => {
  const sh = new Shell();
  assert.match(run(sh, "checkout"), /haven't even found your room/);
  assert.match(run(sh, "cd /hotel/floor3/room313"), /locked/);
  assert.match(run(sh, "cat /hotel/floor3/room313/diary.txt"), /locked/);
  run(sh, "cat /hotel/lobby/guestbook.txt");
  assert.doesNotMatch(run(sh, "ls /hotel/lobby"), /desk_note/);
  assert.match(run(sh, "ls -a /hotel/lobby"), /\.desk_note/);
  run(sh, "cat /hotel/lobby/.desk_note");
  run(sh, "cat /hotel/kitchen/recipes.txt");
  assert.match(run(sh, "unlock room313 123"), /Wrong code/);
  assert.match(run(sh, "unlock room313 472"), /swings open/);
  sh.run("cd /hotel/floor3/room313");
  assert.match(run(sh, "cat diary.txt"), /checkout/);
  assert.match(run(sh, "checkout"), /THE END/);
  assert.match(run(sh, "quest"), /You solved it/);
  sh.run("reset");
  assert.match(run(sh, "cd /hotel/floor3/room313"), /locked/);
});

test("themes, and grandma's polite errors", () => {
  const sh = new Shell();
  assert.equal(sh.run("theme cyber").theme, "cyber");
  assert.match(run(sh, "theme disco"), /unknown theme/);
  sh.run("theme grandma");
  assert.match(run(sh, "cat nope"), /^Oh dear,.*sweetie\.$/);
});

test('mkdir "my folder" makes ONE folder; echo "a   b" keeps the spaces', () => {
  const sh = new Shell();
  sh.run('mkdir "my folder"');
  assert.ok(sh.fs.isDir("my folder"));
  assert.equal(sh.fs.exists("my"), false);
  assert.equal(sh.fs.exists("folder"), false);
  assert.equal(run(sh, 'echo "a   b"'), "a   b");
});

test("XSS from the task: echo <img src=x onerror=alert(1)> is plain text", () => {
  const sh = new Shell();
  assert.equal(run(sh, "echo <img src=x onerror=alert(1)>"), "<img src=x onerror=alert(1)>");
});

test("huge input is refused and not saved in history", () => {
  const sh = new Shell();
  const r = sh.run("echo " + "x".repeat(1000000));
  assert.match(text(r), /command too long/);
  assert.equal(sh.history.items.length, 0);
});

test("huge output is cut: max lines per command and max characters per line", () => {
  const { MAX_LINES, MAX_LINE_CHARS } = require("../js/commands.js");
  const sh = new Shell();
  sh.fs.write("many.txt", "line\n".repeat(5000));
  const r = sh.run("cat many.txt");
  assert.equal(r.lines.length, MAX_LINES + 1);
  assert.match(r.lines.at(-1).text, /more lines not shown/);
  sh.fs.write("wide.txt", "y".repeat(9000));
  const w = sh.run("cat wide.txt").lines[0].text;
  assert.ok(w.length < MAX_LINE_CHARS + 40);
  assert.match(w, /\+4,000 characters/);
});

test("files can't grow without limit", () => {
  const sh = new Shell();
  const chunk = "z".repeat(9000);
  let lastError = "";
  for (let i = 0; i < 30; i++) lastError = run(sh, `echo ${chunk} >> big.txt`);
  assert.match(lastError, /File too large/);
  assert.ok(sh.fs.read("big.txt").length <= 200000);
});

test("Commands panel data: every command in HELP exists in the command table", () => {
  const { HELP, HELP_GROUPS } = require("../js/commands.js");
  const sh = new Shell();
  for (const name of Object.keys(HELP)) {
    assert.equal(typeof sh.commands[name], "function", name + " is in HELP but not a command");
  }
  // the panel groups show every HELP entry exactly once, and only HELP entries
  const grouped = HELP_GROUPS.flatMap((g) => g.names);
  assert.deepEqual([...grouped].sort(), Object.keys(HELP).sort());
  assert.equal(HELP_GROUPS[0].title, "Level 1");
  assert.equal(new Set(HELP_GROUPS.map((g) => g.key)).size, HELP_GROUPS.length, "group keys are unique");
  for (const g of HELP_GROUPS) assert.equal(HELP[g.key], undefined, g.key + " is a group, not a command");
  // the secret ending stays secret: not in HELP, so not in the panel either
  assert.equal(HELP.checkout, undefined);
});
/* ---------- group 1: files ---------- */
const lineTexts = (r) => r.lines.map((l) => (l.parts ? l.parts.map((p) => p.text).join("  ") : l.text));
const freshWithFile = (content) => { const sh = new Shell(); sh.fs.write("f.txt", content); return sh; };

test("help shows groups; help <group> and help <command> show details; man = help", () => {
  const sh = new Shell();
  const short = run(sh, "help");
  assert.match(short, /Level 1 {2}\(help basics\)/);
  assert.match(short, /Files {2}\(help files\)/);
  assert.match(short, /grep/);
  assert.match(run(sh, "help files"), /^ {2}grep \[-i\] word file\.\.\..*with line numbers/m);
  assert.match(run(sh, "help fun"), /^ {2}quest/m);
  assert.match(run(sh, "help grep"), /^grep \[-i\] word file/);
  assert.equal(run(sh, "man grep"), run(sh, "help grep"));
  assert.match(run(sh, "man"), /man: which command/);
  assert.match(run(sh, "man dance"), /no manual entry for "dance"/);
  assert.match(run(sh, "help dance"), /no help for "dance"[\s\S]*Groups: basics, files/);
});

test("grep finds lines with line numbers; -i ignores case; errors are clear", () => {
  const sh = new Shell();
  assert.equal(run(sh, "grep Vance /hotel/lobby/guestbook.txt"), "5:  13 Oct   Miss E. Vance        room 313   ...");
  assert.equal(run(sh, "grep vance /hotel/lobby/guestbook.txt"), '(no lines with "vance")');
  assert.match(run(sh, "grep -i VANCE /hotel/lobby/guestbook.txt"), /^5: {2}13 Oct/);
  assert.match(run(sh, "grep boiler /hotel/basement/boiler.log /etc/motd"), /^\/hotel\/basement\/boiler\.log:1: {2}02:13/);
  assert.match(run(sh, "grep room"), /usage: grep/);
  assert.match(run(sh, "grep room nope.txt"), /grep: nope\.txt: No such file or directory/);
  assert.match(run(sh, "grep x /hotel"), /Is a directory/);
});

test("head and tail: 10 lines by default, -n N, -nN, bad numbers", () => {
  const sh = freshWithFile(Array.from({ length: 15 }, (_, i) => "line " + (i + 1)).join("\n") + "\n");
  assert.deepEqual(lineTexts(sh.run("head f.txt")), Array.from({ length: 10 }, (_, i) => "line " + (i + 1)));
  assert.deepEqual(lineTexts(sh.run("head -n 2 f.txt")), ["line 1", "line 2"]);
  assert.deepEqual(lineTexts(sh.run("tail -n 2 f.txt")), ["line 14", "line 15"]);
  assert.deepEqual(lineTexts(sh.run("tail -n3 f.txt")), ["line 13", "line 14", "line 15"]);
  assert.equal(lineTexts(sh.run("tail f.txt")).length, 10);
  assert.deepEqual(lineTexts(sh.run("tail -n 0 f.txt")), []);
  assert.match(run(sh, "head -n abc f.txt"), /invalid number of lines: "abc"/);
  assert.match(run(sh, "head -n"), /-n needs a number/);
  assert.match(run(sh, "tail"), /which file/);
  assert.match(run(sh, "head -x f.txt"), /unknown option -x/);
});

test("wc counts lines, words and characters", () => {
  const sh = freshWithFile("one two\nthree\n");
  assert.equal(lineTexts(sh.run("wc f.txt"))[1], "      2      3     14  f.txt");
  sh.fs.write("g.txt", "a b c");
  assert.match(run(sh, "wc f.txt g.txt"), / {6}3 {6}6 {5}19 {2}total/);
  assert.match(run(sh, "wc"), /which file/);
});

test("cp copies a file, also into a folder; refuses folders and the same file", () => {
  const sh = new Shell();
  run(sh, "cp todo.txt copy.txt");
  assert.equal(sh.fs.read("copy.txt"), sh.fs.read("todo.txt"));
  run(sh, "mkdir box");
  run(sh, "cp todo.txt box");
  assert.equal(sh.fs.read("box/todo.txt"), sh.fs.read("todo.txt"));
  assert.match(run(sh, "cp box other"), /Is a directory \(cp copies files only\)/);
  assert.match(run(sh, "cp todo.txt todo.txt"), /same file/);
  assert.match(run(sh, "cp nope.txt x"), /No such file/);
  assert.match(run(sh, "cp todo.txt /hotel/floor3/room313"), /locked/);
  assert.match(run(sh, "cp todo.txt"), /usage: cp/);
});

test("mv renames and moves; never into itself; locked rooms stay", () => {
  const sh = new Shell();
  run(sh, "mv todo.txt done.txt");
  assert.ok(sh.fs.exists("done.txt") && !sh.fs.exists("todo.txt"));
  run(sh, "mkdir a");
  run(sh, "mv done.txt a");
  assert.ok(sh.fs.exists("a/done.txt"));
  run(sh, "mv a b");
  assert.ok(sh.fs.exists("b/done.txt") && !sh.fs.exists("a"));
  assert.match(run(sh, "mv b b/inner"), /into itself/);
  assert.match(run(sh, "mv /hotel/floor3/room313 ~"), /locked/);
  assert.match(run(sh, "mv ~ /tmp"), /Refusing/);
  assert.match(run(sh, "mv nope x"), /No such file/);
  assert.match(run(sh, "mv x"), /usage: mv/);
});

test("find looks in all folders below, skips hidden files and locked rooms", () => {
  const sh = new Shell();
  assert.equal(run(sh, "find /hotel guest"), "/hotel/lobby/guestbook.txt");
  assert.equal(run(sh, "find / ROOM31").split("\n").join(","), "/hotel/floor3/room311/,/hotel/floor3/room312/,/hotel/floor3/room313/");
  assert.doesNotMatch(run(sh, "find / note"), /desk_note/);   // the quest clue is still found with ls -a
  assert.match(run(sh, "find / diary"), /nothing called "diary"/); // not inside the locked room
  assert.match(run(sh, "find readme"), /^\/home\/guest\/readme\.txt$/);
  assert.match(run(sh, "find /hotel zzz"), /nothing called "zzz"/);
  assert.match(run(sh, "find"), /usage: find/);
});

test("rmdir removes only empty folders", () => {
  const sh = new Shell();
  run(sh, "mkdir empty");
  assert.equal(run(sh, "rmdir empty"), "");
  assert.ok(!sh.fs.exists("empty"));
  assert.match(run(sh, "rmdir /hotel/lobby"), /Directory not empty \(use rm -r/);
  assert.match(run(sh, "rmdir todo.txt"), /Not a directory/);
  assert.match(run(sh, "rmdir nope"), /No such file/);
  assert.match(run(sh, "rmdir"), /which folder/);
});

test("sort and uniq", () => {
  const sh = freshWithFile("pear\napple\napple\nfig\napple\n");
  assert.deepEqual(lineTexts(sh.run("sort f.txt")), ["apple", "apple", "apple", "fig", "pear"]);
  assert.deepEqual(lineTexts(sh.run("sort -r f.txt")), ["pear", "fig", "apple", "apple", "apple"]);
  assert.deepEqual(lineTexts(sh.run("uniq f.txt")), ["pear", "apple", "fig", "apple"]);
  assert.match(run(sh, "sort"), /usage: sort/);
  assert.match(run(sh, "uniq /hotel"), /Is a directory/);
});