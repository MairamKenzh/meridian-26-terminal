// Tests for the virtual file system: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { VirtualFS, dir, file } = require("../js/fs.js");

function makeFs() {
  return new VirtualFS(dir({
    home: dir({ guest: dir({ "notes.txt": file("hello"), ".secret": file("shh") }) }),
    hotel: dir({
      lobby: dir({ "guestbook.txt": file("E. Vance, room 313") }),
      floor3: dir({ room313: dir({ "diary.txt": file("the end") }, { locked: "472" }) }),
    }),
  }));
}

test("starts in the home folder", () => {
  assert.equal(makeFs().cwd, "/home/guest");
});

test("cd ../../.. never goes above the root", () => {
  const fs = makeFs();
  assert.equal(fs.cd("../../.."), "/");
  assert.equal(fs.cd("../../../../.."), "/");
  assert.equal(fs.cd("/../../hotel/../.."), "/");
  assert.equal(fs.normalize("/.."), "/");
});

test("relative, absolute, ~, ., repeated and trailing slashes", () => {
  const fs = makeFs();
  assert.equal(fs.cd("/hotel/lobby/"), "/hotel/lobby");
  assert.equal(fs.cd("../floor3"), "/hotel/floor3");
  assert.equal(fs.cd("~"), "/home/guest");
  assert.equal(fs.cd("//hotel///lobby/./"), "/hotel/lobby");
  assert.equal(fs.cd(), "/home/guest");
  assert.equal(fs.cd("-"), "/hotel/lobby");
});

test("cd into a file is an error and cwd does not change", () => {
  const fs = makeFs();
  assert.throws(() => fs.cd("notes.txt"), /Not a directory/);
  assert.throws(() => fs.cd("notes.txt/deeper"), /Not a directory/);
  assert.equal(fs.cwd, "/home/guest");
});

test("missing files and folders", () => {
  const fs = makeFs();
  assert.throws(() => fs.cd("nowhere"), /No such file or directory/);
  assert.throws(() => fs.read("ghost.txt"), /No such file or directory/);
  assert.throws(() => fs.list("/nope"), /No such file or directory/);
});

test("cat a folder is an error", () => {
  assert.throws(() => makeFs().read("/hotel"), /Is a directory/);
});

test("hidden files only with all: true", () => {
  const fs = makeFs();
  assert.deepEqual(fs.list().map((e) => e.name), ["notes.txt"]);
  assert.deepEqual(fs.list(".", { all: true }).map((e) => e.name), [".secret", "notes.txt"]);
});

test("mkdir, mkdir -p, existing names", () => {
  const fs = makeFs();
  fs.mkdir("photos");
  assert.ok(fs.isDir("/home/guest/photos"));
  assert.throws(() => fs.mkdir("photos"), /File exists/);
  assert.throws(() => fs.mkdir("a/b/c"), /No such file or directory/);
  fs.mkdir("a/b/c", { parents: true });
  assert.ok(fs.isDir("/home/guest/a/b/c"));
  fs.mkdir("a/b/c", { parents: true }); // -p on an existing folder is fine
  assert.throws(() => fs.mkdir("notes.txt/x", { parents: true }), /Not a directory/);
  assert.throws(() => fs.mkdir(""), /Invalid name/);
});

test("touch creates empty files and keeps existing ones", () => {
  const fs = makeFs();
  fs.touch("new.txt");
  assert.equal(fs.read("new.txt"), "");
  fs.touch("notes.txt");
  assert.equal(fs.read("notes.txt"), "hello");
  assert.throws(() => fs.touch("nope/new.txt"), /No such file or directory/);
});

test("write and append", () => {
  const fs = makeFs();
  fs.write("a.txt", "one\n");
  fs.write("a.txt", "two\n", { append: true });
  assert.equal(fs.read("a.txt"), "one\ntwo\n");
  fs.write("a.txt", "new\n");
  assert.equal(fs.read("a.txt"), "new\n");
  assert.throws(() => fs.write("/hotel", "x"), /Is a directory/);
});

test("locked room: can't enter, list or read until unlocked", () => {
  const fs = makeFs();
  assert.throws(() => fs.cd("/hotel/floor3/room313"), /locked/);
  assert.throws(() => fs.read("/hotel/floor3/room313/diary.txt"), /locked/);
  assert.throws(() => fs.list("/hotel/floor3/room313"), /locked/);
  assert.equal(fs.list("/hotel/floor3")[0].locked, true);
  assert.equal(fs.unlock("/hotel/floor3/room313", "000"), "wrong");
  assert.equal(fs.unlock("/hotel/floor3/room313", "472"), "ok");
  assert.equal(fs.read("/hotel/floor3/room313/diary.txt"), "the end");
});

test("rm refuses the root, home and the folder you are in", () => {
  const fs = makeFs();
  assert.throws(() => fs.remove("/", { recursive: true }), /Refusing/);
  assert.throws(() => fs.remove("~", { recursive: true }), /Refusing/);
  fs.cd("/hotel/lobby");
  assert.throws(() => fs.remove("/hotel", { recursive: true }), /Refusing/);
  assert.throws(() => fs.remove("/hotel/floor3"), /use rm -r/);
  fs.remove("guestbook.txt");
  assert.equal(fs.exists("guestbook.txt"), false);
});

test("save and load keeps files and the current folder", () => {
  const fs = makeFs();
  fs.write("saved.txt", "kept");
  fs.cd("/hotel/lobby");
  const copy = VirtualFS.fromJSON(JSON.parse(JSON.stringify(fs)));
  assert.equal(copy.cwd, "/hotel/lobby");
  assert.equal(copy.read("/home/guest/saved.txt"), "kept");
});
