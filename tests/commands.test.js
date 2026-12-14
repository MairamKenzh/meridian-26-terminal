// Tests for the shell: commands, history, redirects, XSS, quest. node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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
/* ---------- group 2: tools ---------- */
test("calc: priority of operations (* / % before + -)", () => {
  const sh = new Shell();
  assert.equal(run(sh, "calc 2+3*4"), "2+3*4 = 14");
  assert.equal(run(sh, "calc 10 - 4 / 2"), "10 - 4 / 2 = 8");
  assert.equal(run(sh, "calc 7 % 4 + 1"), "7 % 4 + 1 = 4");
  assert.equal(run(sh, "calc 8 - 3 - 2"), "8 - 3 - 2 = 3");   // left to right, not 8 - (3 - 2)
  assert.equal(run(sh, "calc 64 / 4 / 2"), "64 / 4 / 2 = 8");
});

test("calc: brackets, minus signs, decimals", () => {
  const sh = new Shell();
  assert.equal(run(sh, "calc (2+3)*4"), "(2+3)*4 = 20");
  assert.equal(run(sh, "calc ((1+2)*(3+4))"), "((1+2)*(3+4)) = 21");
  assert.equal(run(sh, "calc -3 + 5"), "-3 + 5 = 2");
  assert.equal(run(sh, "calc 2 * -(1 + 1)"), "2 * -(1 + 1) = -4");
  assert.equal(run(sh, "calc 0.1 + 0.2"), "0.1 + 0.2 = 0.3");
  assert.equal(run(sh, "calc .5 * 4"), ".5 * 4 = 2");
  assert.equal(run(sh, "calc 1 / 3"), "1 / 3 = 0.333333333333");
});

test("calc: division by zero is a clear error", () => {
  const sh = new Shell();
  assert.equal(run(sh, "calc 1/0"), "calc: division by zero");
  assert.equal(run(sh, "calc 5 % (2-2)"), "calc: division by zero");
  assert.equal(sh.run("calc 1/0").lines[0].cls, "err");
});

test("calc: rubbish like 2+abc, unclosed brackets and empty input are errors", () => {
  const sh = new Shell();
  assert.match(run(sh, "calc 2+abc"), /^calc: unexpected "a" at position 3/);
  assert.match(run(sh, "calc (2+3"), /missing "\)" at the end/);
  assert.match(run(sh, "calc 2+3)"), /extra "\)" at position 4/);
  assert.match(run(sh, "calc 2 3"), /expected an operator at position 3/);
  assert.match(run(sh, "calc 2*"), /ends too early/);
  assert.match(run(sh, "calc ()"), /expected a number at position 2/);
  assert.match(run(sh, "calc 1.2.3"), /bad number/);
  assert.match(run(sh, "calc"), /what should I count/);
  assert.match(run(sh, "calc " + "(".repeat(1000) + "1" + ")".repeat(1000)), /too many brackets/);
  assert.match(run(sh, "calc 9" + "9".repeat(400)), /too big/);
});

test("calc: alert(1) and other code are errors, never run", () => {
  const sh = new Shell();
  let called = 0;
  const saved = globalThis.alert;
  globalThis.alert = () => { called++; };
  try {
    for (const code of ["alert(1)", "1+alert(1)", "constructor", "this", "process.exit()", "1;2", "[1]", "'a'"]) {
      const r = sh.run("calc " + code);
      assert.equal(r.lines[0].cls, "err", code);
      assert.match(r.lines[0].text, /^calc: unexpected/, code);
    }
  } finally { globalThis.alert = saved; }
  assert.equal(called, 0);
  // and the project never uses eval or new Function anywhere in js/
  const src = ["parser", "fs", "world", "commands", "terminal"].map((f) => fs.readFileSync(path.join(__dirname, "../js", f + ".js"), "utf8")).join("\n");
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(code, /\beval\s*\(|new\s+Function\b/);
});

test("dice rolls 1–6, N dice add up, wrong N is an error", () => {
  const sh = new Shell();
  for (let i = 0; i < 30; i++) {
    const n = Number(run(sh, "dice").split("  ")[1]);
    assert.ok(n >= 1 && n <= 6, String(n));
  }
  const saved = Math.random;
  Math.random = () => 0.99;   // every die shows 6
  try { assert.equal(run(sh, "dice 3"), "⚅ ⚅ ⚅  6 + 6 + 6 = 18"); } finally { Math.random = saved; }
  assert.match(run(sh, "dice 0"), /from 1 to 20/);
  assert.match(run(sh, "dice 21"), /from 1 to 20/);
  assert.match(run(sh, "dice two"), /usage: dice/);
});

test("rev turns text around (emoji stay whole)", () => {
  const sh = new Shell();
  assert.equal(run(sh, 'rev "hello world"'), "dlrow olleh");
  assert.equal(run(sh, "rev ab🛎"), "🛎ba");
  assert.match(run(sh, "rev"), /what should I turn around/);
});

test("banner prints 5 rows of big letters; only A-Z, 0-9, space", () => {
  const sh = new Shell();
  const r = sh.run("banner hi 1");
  assert.equal(r.lines.length, 5);
  assert.equal(r.lines[0].text, "#   # #####       #");
  assert.equal(r.lines[4].text, "#   # #####      ###");
  assert.ok(r.lines.every((l) => l.cls === "art"));
  assert.match(run(sh, "banner hi!"), /only letters A-Z/);
  assert.match(run(sh, "banner <b>"), /only letters A-Z/);
  assert.match(run(sh, "banner abcdefghijklm"), /too long \(13 characters, max 12\)/);
  assert.match(run(sh, "banner"), /what should I write/);
});

test("cal shows October 1926 starting on a Friday, with the 13th marked", () => {
  const sh = new Shell();
  const r = sh.run("cal");
  assert.equal(r.lines[0].text, "    October 1926");
  assert.equal(r.lines[1].text, "Su Mo Tu We Th Fr Sa");
  const row = (l) => l.parts.map((p) => p.text).join("");
  assert.equal(row(r.lines[2]), "                1  2"); // the 1st under "Fr"
  assert.equal(row(r.lines[2]).indexOf("1"), r.lines[1].text.indexOf("Fr") + 1);
  assert.equal(row(r.lines[4]), "10 11 12 13 14 15 16");
  const marked = r.lines.flatMap((l) => l.parts || []).filter((p) => p.cls === "cal-mark");
  assert.deepEqual(marked.map((p) => p.text), ["13"]);
  assert.equal(row(r.lines[6]), "24 25 26 27 28 29 30");
  assert.equal(row(r.lines[7]), "31");
});

test("uptime and uname", () => {
  const sh = new Shell();
  assert.match(run(sh, "uptime"), /^up 36,525 days/);
  assert.equal(run(sh, "uname"), "MERIDIAN-26 OS 1.26 (steam-powered)");
  assert.match(run(sh, "uname -a"), /^MERIDIAN-26 OS 1\.26 \(steam-powered\) reception-tty1/);
  assert.match(run(sh, "uname -x"), /only -a/);
});
/* ---------- group 3: the hotel's character ---------- */
const withRandom = (value, fn) => { const saved = Math.random; Math.random = () => value; try { return fn(); } finally { Math.random = saved; } };

test("joke: at least 10 jokes, never the same one twice in a row", () => {
  const sh = new Shell();
  const seen = new Set();
  for (let k = 0; k < 13; k++) seen.add(withRandom(k / 13 + 0.001, () => run(sh, "joke")));
  assert.ok(seen.size >= 10, "jokes: " + seen.size);
  const a = withRandom(0, () => run(sh, "joke"));
  const b = withRandom(0, () => run(sh, "joke"));   // same random number → still a different joke
  assert.notEqual(a, b);
  assert.match([...seen].join("\n"), /moth/i);
  assert.match([...seen].join("\n"), /programmer/i);
});

test("weather is always fog, in 1926", () => {
  const sh = new Shell();
  for (const r of [0, 0.5, 0.99]) {
    const t = withRandom(r, () => run(sh, "weather"));
    assert.match(t, /^Fog\. /m);
    assert.match(t, /1926/);
  }
});

test("elevator: a new excuse every time, and it never arrives", () => {
  const sh = new Shell();
  const excuses = Array.from({ length: 8 }, () => run(sh, "elevator"));
  assert.equal(new Set(excuses).size, 8);
  for (let k = 1; k < excuses.length; k++) assert.notEqual(excuses[k], excuses[k - 1]);
  assert.ok(excuses.every((e) => /Nothing happens/.test(e)));
  assert.match(run(sh, "elevator up"), /no arguments/);
  assert.match(run(sh, "elevator please"), /does not know you well enough/);
});

test("roomservice: the menu, an order with a funny answer, unknown dish", () => {
  const sh = new Shell();
  const menu = run(sh, "roomservice");
  assert.match(menu, /ROOM SERVICE/);
  assert.match(menu, /tea .*Pot of tea\.+ 5¢/);
  assert.match(run(sh, "roomservice tea"), /One pot of tea[\s\S]*second cup appears/);
  assert.match(run(sh, "roomservice TEA"), /second cup/);
  assert.match(run(sh, 'roomservice "pot of tea"'), /second cup/);
  assert.match(run(sh, "roomservice pizza"), /does not make "pizza"\. Dishes: soup, duck/);
});

test("map shows the floors, the lock of room 313 and where you are", () => {
  const sh = new Shell();
  const home = run(sh, "map");
  for (const floor of ["floor3", "lobby", "kitchen", "basement"]) assert.match(home, new RegExp(floor));
  assert.match(home, /313 locked/);
  assert.match(home, /not in the hotel, you are in \/home\/guest/);
  const rows = sh.run("map").lines.filter((l) => l.text.startsWith(" |"));
  assert.ok(rows.length >= 8 && rows.every((l) => l.text.lastIndexOf("|") === 26), "the right wall is straight");
  run(sh, "cd /hotel/kitchen");
  assert.match(run(sh, "map"), /lobby {6}\| kitchen.*◄ you are here/);
  run(sh, "unlock room313 472");
  assert.match(run(sh, "map"), /313 open/);
});

test("radio plays a new 1926 bulletin each time", () => {
  const sh = new Shell();
  const a = run(sh, "radio");
  const b = run(sh, "radio");
  assert.match(a, /MERIDIAN WIRELESS/);
  assert.notEqual(a, b);
  assert.equal(sh.state.radio, 2);   // the counter is in state, so it is saved
});

test("postcard saves a file in ~/postcards, numbered", () => {
  const sh = new Shell();
  assert.match(run(sh, 'postcard "Dear Mum, the fog is lovely."'), /saved: ~\/postcards\/postcard-1\.txt/);
  assert.match(sh.fs.read("~/postcards/postcard-1.txt"), /Dear Mum, the fog is lovely\./);
  run(sh, "postcard second one");
  assert.match(sh.fs.read("~/postcards/postcard-2.txt"), /second one/);
  assert.match(run(sh, "postcard"), /what do you want to write/);
  assert.match(run(sh, "postcard " + "x".repeat(501)), /max 500/);
  assert.match(run(sh, "postcard <script>alert(1)</script>"), /postcard-3/);
  assert.match(sh.fs.read("~/postcards/postcard-3.txt"), /<script>alert\(1\)<\/script>/); // kept as text
});

test("tip: the count is saved; after 5 tips the bellhop leaves a hidden file", () => {
  const sh = new Shell();
  for (let k = 1; k <= 4; k++) assert.match(run(sh, "tip"), new RegExp("tips so far: " + k));
  assert.ok(!sh.fs.exists("/hotel/lobby/.bellhop_whisper"));
  assert.match(run(sh, "tip"), /new hidden file appeared: \/hotel\/lobby\/\.bellhop_whisper/);
  assert.doesNotMatch(run(sh, "ls /hotel/lobby"), /bellhop/);
  assert.match(run(sh, "ls -a /hotel/lobby"), /\.bellhop_whisper/);
  assert.match(run(sh, "cat /hotel/lobby/.bellhop_whisper"), /elevator please/);
  assert.match(run(sh, "tip"), /already told you everything/);
  assert.match(run(sh, "elevator please"), /Going down\?/);
  // the count survives a page reload (state goes to localStorage with the shell)
  const again = new Shell(JSON.parse(JSON.stringify(sh)));
  assert.equal(again.state.tips, 6);
  assert.match(run(sh, "tip 5"), /no arguments/);
});
/* ---------- group 4: effects (the page draws them; the shell only describes them) ---------- */
test("matrix and rain return an effect for the page, with a text fallback", () => {
  const sh = new Shell();
  for (const name of ["matrix", "rain"]) {
    const r = sh.run(name);
    assert.equal(r.effect.name, name);
    assert.equal(r.effect.ms, 6000);
    assert.match(r.effect.hint, /any key or click stops it/);
    assert.match(r.effect.fallback, /Animations are off/);     // one line for prefers-reduced-motion
    assert.deepEqual(r.lines, []);
    assert.match(run(sh, name + " now"), /no arguments/);
  }
});

test("sound: off at first, on/off is saved in state, wrong words are errors", () => {
  const sh = new Shell();
  assert.match(run(sh, "sound"), /sound is off/);
  assert.match(run(sh, "sound on"), /typewriter wakes up/);
  assert.equal(sh.state.sound, true);
  assert.match(run(sh, "sound"), /sound is on/);
  assert.equal(new Shell(JSON.parse(JSON.stringify(sh))).state.sound, true); // survives a reload
  run(sh, "sound OFF");
  assert.equal(sh.state.sound, false);
  assert.match(run(sh, "sound loud"), /use sound on or sound off/);
});

test("crt: on at first, can be turned off; reset keeps sound and crt", () => {
  const sh = new Shell();
  assert.match(run(sh, "crt"), /CRT effect is on/);
  run(sh, "crt off");
  assert.equal(sh.state.crt, false);
  assert.match(run(sh, "crt"), /CRT effect is off/);
  assert.match(run(sh, "crt maybe"), /use crt on or crt off/);
  run(sh, "sound on");
  run(sh, "tip");
  run(sh, "reset");
  assert.equal(sh.state.crt, false);
  assert.equal(sh.state.sound, true);
  assert.equal(sh.state.tips, undefined);   // the games and the hotel start again
});
/* ---------- group 5: games ---------- */
test("guess: higher / lower, the game is saved, a win ends it", () => {
  const sh = new Shell();
  assert.match(withRandom(0.369, () => run(sh, "guess")), /number from 1 to 100/);
  assert.equal(sh.state.guess.target, 37);
  assert.match(run(sh, "guess 50"), /50\? Lower!/);
  assert.match(run(sh, "guess 20"), /20\? Higher!/);
  const reloaded = new Shell(JSON.parse(JSON.stringify(sh)));   // the game survives a page reload
  assert.deepEqual(reloaded.state.guess, { target: 37, tries: 2 });
  assert.match(run(sh, "guess"), /A game is on: 2 tries/);
  assert.match(run(sh, "guess 37"), /Yes! It was 37\. You got it in 3 tries\./);
  assert.equal(sh.state.guess, undefined);
  assert.equal(sh.state.guessBest, 3);
  assert.match(run(sh, "guess 0"), /not a whole number from 1 to 100/);
  assert.match(run(sh, "guess 101"), /not a whole number from 1 to 100/);
  assert.match(run(sh, "guess abc"), /not a whole number/);
  assert.match(run(sh, "guess 1 2"), /usage: guess/);
  assert.match(withRandom(0, () => run(sh, "guess 5")), /new game starts[\s\S]*5\? Lower/);   // no game yet → it starts one
  assert.match(withRandom(0.5, () => run(sh, "guess new")), /thinks of a number/);
  assert.equal(sh.state.guess.target, 51);
});

test("rps: all three outcomes, Russian words, score kept in state", () => {
  const sh = new Shell();
  assert.match(withRandom(0.9, () => run(sh, "rps rock")), /Porter: scissors[\s\S]*You win!/);
  assert.match(withRandom(0.5, () => run(sh, "rps rock")), /Porter: paper[\s\S]*The porter wins/);
  assert.match(withRandom(0, () => run(sh, "rps ROCK")), /Porter: rock[\s\S]*A draw/);
  assert.match(withRandom(0.5, () => run(sh, "rps ножницы")), /You: scissors[\s\S]*You win!/);
  assert.match(withRandom(0, () => run(sh, "rps бумага")), /You: paper[\s\S]*You win!/);
  assert.deepEqual(sh.state.rps, { you: 3, porter: 1, draws: 1 });
  assert.match(run(sh, "rps lizard"), /choose one: rps rock/);
  assert.match(run(sh, "rps"), /choose one/);
});

test("hangman: letters, misses, a win, a loss, bad input", () => {
  const sh = new Shell();
  run(sh, "hangman");
  sh.state.hangman = { word: "LOBBY", tried: [], misses: 0 };   // a known word for the test
  assert.match(run(sh, "hangman b"), /Yes, B is in the word[\s\S]*Word: {3}_ _ B B _/);
  assert.match(run(sh, "hangman z"), /No Z in this word[\s\S]*Missed: Z {2}\(1\/6\)/);
  assert.match(run(sh, "hangman b"), /already tried B\. No penalty/);
  assert.equal(sh.state.hangman.misses, 1);
  assert.match(run(sh, "hangman lotty"), /It is not LOTTY[\s\S]*\(2\/6\)/);
  assert.match(run(sh, "hangman 1"), /is not a letter/);
  assert.match(run(sh, "hangman a b"), /one letter or one word/);
  assert.match(run(sh, "hangman lobby"), /You got it: LOBBY!/);
  assert.equal(sh.state.hangman, undefined);
  // six misses lose the game
  run(sh, "hangman new");
  sh.state.hangman = { word: "MOTH", tried: [], misses: 0 };
  let last = "";
  for (const ch of "abcdef") last = run(sh, "hangman " + ch);
  assert.match(last, / \/ \\ {2}\|/);                         // the full drawing
  assert.match(last, /Out of tries\. The word was MOTH\./);
  assert.equal(sh.state.hangman, undefined);
});

test("help games and help effects show their groups", () => {
  const sh = new Shell();
  assert.match(run(sh, "help games"), /^Games · help games[\s\S]*guess[\s\S]*rps[\s\S]*hangman/);
  assert.match(run(sh, "help effects"), /matrix[\s\S]*rain[\s\S]*sound[\s\S]*crt/);
});

test("every command in HELP survives no arguments and rubbish arguments", () => {
  for (const name of Object.keys(require("../js/commands.js").HELP)) {
    for (const line of [name, `${name} ??? -z "" ../../.. 99999999999999999999`]) {
      const sh = new Shell();
      const r = sh.run(line);
      assert.ok(Array.isArray(r.lines), line);
      for (const l of r.lines) {
        const t = l.parts ? l.parts.map((p) => p.text).join("") : l.text;
        assert.equal(typeof t, "string", line);
        assert.doesNotMatch(t, /undefined|TypeError|ReferenceError|\[object Object\]/, line + " → " + t);
      }
    }
  }
});