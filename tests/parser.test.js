// Tests for the command parser: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { parse } = require("../js/parser.js");

test("empty input does nothing", () => {
  for (const line of ["", "   ", "\t", " \t  ", null, undefined]) {
    const r = parse(line);
    assert.equal(r.name, "");
    assert.deepEqual(r.args, []);
    assert.equal(r.error, null);
  }
});

test("extra spaces and tabs between words are ignored", () => {
  const r = parse("   ls    -a \t  /hotel   ");
  assert.equal(r.name, "ls");
  assert.deepEqual(r.args, ["-a", "/hotel"]);
});

test("double quotes keep spaces: echo \"hello world\" is ONE argument", () => {
  assert.deepEqual(parse('echo "hello world"').args, ["hello world"]);
  assert.deepEqual(parse('echo "hello   world"').args, ["hello   world"]);
});

test("single quotes are literal and can contain double quotes", () => {
  assert.deepEqual(parse(`echo 'say "hi"'`).args, ['say "hi"']);
  assert.deepEqual(parse(`echo 'a\\b'`).args, ["a\\b"]);
});

test("escaped quotes inside double quotes", () => {
  assert.deepEqual(parse('echo "say \\"hi\\""').args, ['say "hi"']);
});

test("backslash escapes a space outside quotes", () => {
  assert.deepEqual(parse("cat my\\ file.txt").args, ["my file.txt"]);
});

test("quotes glued to text make one word, like bash", () => {
  assert.deepEqual(parse('echo a"b c"d').args, ["ab cd"]);
});

test("an empty quoted string is a real (empty) argument", () => {
  assert.deepEqual(parse('touch ""').args, [""]);
  assert.deepEqual(parse("echo '' x").args, ["", "x"]);
});

test("unclosed quote is an error, not a crash", () => {
  assert.match(parse('echo "open').error, /unclosed quote/);
  assert.match(parse("echo 'open").error, /unclosed quote/);
});

test("command name is case-insensitive, arguments are not", () => {
  const r = parse("LS /Hotel");
  assert.equal(r.name, "ls");
  assert.deepEqual(r.args, ["/Hotel"]);
});

test("> and >> redirects", () => {
  assert.deepEqual(parse("echo hi > note.txt").redirect, { mode: ">", path: "note.txt" });
  assert.deepEqual(parse("echo hi >> note.txt").redirect, { mode: ">>", path: "note.txt" });
  assert.deepEqual(parse("echo hi >note.txt").redirect, { mode: ">", path: "note.txt" });
  // a > glued to the end of a word is text, so HTML and arrows are safe to echo
  assert.deepEqual(parse("echo a>b").args, ["a>b"]);
  assert.deepEqual(parse('echo "a b" > "my notes.txt"').redirect.path, "my notes.txt");
});

test("a quoted > is just text", () => {
  const r = parse('echo ">" \'>>\'');
  assert.deepEqual(r.args, [">", ">>"]);
  assert.equal(r.redirect, null);
});

test("broken redirects are errors", () => {
  assert.match(parse("echo hi >").error, /missing file name/);
  assert.match(parse("echo hi > > x").error, /missing file name/);
  assert.match(parse("> x").error, /missing command/);
  assert.match(parse('echo hi > ""').error, /missing file name/);
});

test("HTML is just characters to the parser", () => {
  const r = parse("echo <script>alert(1)</script>");
  assert.deepEqual(r.args, ["<script>alert(1)</script>"]);
  assert.equal(r.redirect, null);
  assert.deepEqual(parse('echo <img src=x onerror="alert(1)">').args, ["<img", "src=x", "onerror=alert(1)>"]);
});
