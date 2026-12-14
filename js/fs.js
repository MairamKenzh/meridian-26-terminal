/* MERIDIAN-26 — virtual file system.
   Everything is a plain object in memory:
     folder: { type: "dir",  children: { name: node }, locked?: "code", hint?: "text" }
     file:   { type: "file", content: "text" }
   Nothing here touches the real disk or runs a command. */
(function (root) {
  "use strict";

  const HOME = "/home/guest";

  class FsError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const ERR = {
    ENOENT: "No such file or directory",
    ENOTDIR: "Not a directory",
    EISDIR: "Is a directory",
    EEXIST: "File exists",
    EACCES: "Permission denied: the door is locked",
    EINVAL: "Invalid name",
    ENOTEMPTY: "Directory not empty",
    EBUSY: "Refusing to remove that",
    EFBIG: "File too large (max 200 000 characters)",
  };
  const MAX_FILE = 200000; // a file bigger than this would slow the page and fill localStorage
  const fail = (code, path) => { throw new FsError(code, (path ? path + ": " : "") + ERR[code]); };

  const dir = (children = {}, extra = {}) => ({ type: "dir", children, ...extra });
  const file = (content = "") => ({ type: "file", content: String(content) });

  class VirtualFS {
    constructor(tree) {
      this.root = tree || dir({ home: dir({ guest: dir() }) });
      this.cwd = this.exists(HOME) ? HOME : "/";
      this.prevCwd = this.cwd;
    }

    /* ---------- paths ---------- */

    // Turn any path into a clean absolute path. ".." at the root stays at the root.
    normalize(path, cwd = this.cwd) {
      let p = String(path == null ? "" : path);
      if (p === "" ) p = ".";
      if (p === "~") p = HOME;
      else if (p.startsWith("~/")) p = HOME + p.slice(1);
      const start = p.startsWith("/") ? [] : cwd.split("/").filter(Boolean);
      for (const part of p.split("/")) {
        if (part === "" || part === ".") continue;
        if (part === "..") { start.pop(); continue; } // pop() on [] does nothing → never above "/"
        start.push(part);
      }
      return "/" + start.join("/");
    }

    parts(abs) { return abs.split("/").filter(Boolean); }
    parentOf(abs) { const p = this.parts(abs); p.pop(); return "/" + p.join("/"); }
    baseName(abs) { const p = this.parts(abs); return p[p.length - 1] || "/"; }

    // Find a node. Locked folders can't be entered (but the locked folder itself can be seen).
    getNode(path, { allowLockedTarget = false } = {}) {
      const abs = this.normalize(path);
      let node = this.root;
      const parts = this.parts(abs);
      for (let i = 0; i < parts.length; i++) {
        if (node.type !== "dir") fail("ENOTDIR", "/" + parts.slice(0, i).join("/"));
        if (node.locked) fail("EACCES", "/" + parts.slice(0, i).join("/"));
        node = node.children[parts[i]];
        if (!node) fail("ENOENT", path);
      }
      if (node.locked && !allowLockedTarget) fail("EACCES", path);
      return node;
    }

    exists(path) {
      try { this.getNode(path, { allowLockedTarget: true }); return true; } catch (e) { return false; }
    }

    isDir(path) {
      try { return this.getNode(path, { allowLockedTarget: true }).type === "dir"; } catch (e) { return false; }
    }

    /* ---------- reading ---------- */

    list(path = ".", { all = false } = {}) {
      const node = this.getNode(path);
      if (node.type !== "dir") return [{ name: this.baseName(this.normalize(path)), type: "file" }];
      return Object.keys(node.children)
        .filter((name) => all || !name.startsWith("."))
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ name, type: node.children[name].type, locked: !!node.children[name].locked }));
    }

    read(path) {
      const node = this.getNode(path);
      if (node.type === "dir") fail("EISDIR", path);
      return node.content;
    }

    /* ---------- changing ---------- */

    cd(path = HOME) {
      if (path === "-") path = this.prevCwd;
      const abs = this.normalize(path);
      const node = this.getNode(abs, { allowLockedTarget: true });
      if (node.type !== "dir") fail("ENOTDIR", path);
      if (node.locked) fail("EACCES", path);
      this.prevCwd = this.cwd;
      this.cwd = abs;
      return abs;
    }

    // Returns the parent folder node and the new name, after checking both.
    prepareCreate(path) {
      if (String(path) === "") fail("EINVAL", "''");
      const abs = this.normalize(path);
      if (abs === "/") fail("EEXIST", "/");
      const parent = this.getNode(this.parentOf(abs));
      if (parent.type !== "dir") fail("ENOTDIR", this.parentOf(abs));
      return { parent, name: this.baseName(abs), abs };
    }

    mkdir(path, { parents = false } = {}) {
      if (String(path) === "") fail("EINVAL", "''");
      const abs = this.normalize(path);
      if (parents) {
        let node = this.root;
        for (const part of this.parts(abs)) {
          if (node.locked) fail("EACCES", path);
          if (!node.children[part]) node.children[part] = dir();
          node = node.children[part];
          if (node.type !== "dir") fail("ENOTDIR", path);
        }
        return abs;
      }
      const { parent, name } = this.prepareCreate(path);
      if (parent.children[name]) fail("EEXIST", path);
      parent.children[name] = dir();
      return abs;
    }

    touch(path) {
      const { parent, name, abs } = this.prepareCreate(path);
      const existing = parent.children[name];
      if (existing && existing.type === "dir") return abs; // touching a folder is fine, nothing changes
      if (!existing) parent.children[name] = file("");
      return abs;
    }

    write(path, text, { append = false } = {}) {
      const { parent, name, abs } = this.prepareCreate(path);
      const existing = parent.children[name];
      if (existing && existing.type === "dir") fail("EISDIR", path);
      const size = (existing && append ? existing.content.length : 0) + String(text).length;
      if (size > MAX_FILE) fail("EFBIG", path);
      if (existing && append) existing.content += text;
      else parent.children[name] = file(text);
      return abs;
    }

    remove(path, { recursive = false } = {}) {
      const abs = this.normalize(path);
      if (abs === "/" || abs === HOME || abs === "/home") fail("EBUSY", path);
      if (this.cwd === abs || this.cwd.startsWith(abs + "/")) fail("EBUSY", path);
      const parent = this.getNode(this.parentOf(abs));
      const name = this.baseName(abs);
      const node = parent.children[name];
      if (!node) fail("ENOENT", path);
      if (node.type === "dir" && !recursive) fail("EISDIR", path + " (use rm -r)");
      delete parent.children[name];
      return abs;
    }

    // rmdir: only an EMPTY folder can be removed this way
    rmdir(path) {
      const abs = this.normalize(path);
      const node = this.getNode(path, { allowLockedTarget: true });
      if (node.type !== "dir") fail("ENOTDIR", path);
      if (Object.keys(node.children).length) fail("ENOTEMPTY", path);
      return this.remove(abs, { recursive: true });
    }

    // If `to` is an existing folder, the item goes inside it with its own name.
    targetPath(from, to) {
      const src = this.normalize(from);
      const dst = this.normalize(to);
      return this.isDir(dst) ? (dst === "/" ? "" : dst) + "/" + this.baseName(src) : dst;
    }

    // cp copies files only (no -r): a copy of a whole folder is not needed in the hotel
    copy(from, to) {
      const node = this.getNode(from);
      if (node.type === "dir") throw new FsError("EISDIR", `${from}: ${ERR.EISDIR} (cp copies files only)`);
      const dst = this.targetPath(from, to);
      if (dst === this.normalize(from)) throw new FsError("EINVAL", `${from}: source and destination are the same file`);
      return this.write(dst, node.content);
    }

    move(from, to) {
      const src = this.normalize(from);
      if (src === "/" || src === HOME || src === "/home") fail("EBUSY", from);
      if (this.cwd === src || this.cwd.startsWith(src + "/")) fail("EBUSY", from + " (you are inside it)");
      const node = this.getNode(from);               // locked rooms can't be moved
      const dst = this.targetPath(from, to);
      if (dst === src) return dst;                   // mv a a: nothing to do
      if (dst.startsWith(src + "/")) throw new FsError("EINVAL", `${from}: can't move a folder into itself`);
      const { parent, name } = this.prepareCreate(dst);
      const existing = parent.children[name];
      if (existing && existing.type === "dir") fail("EEXIST", dst);
      if (existing && node.type === "dir") fail("EEXIST", dst);
      const oldParent = this.getNode(this.parentOf(src));
      delete oldParent.children[this.baseName(src)];
      parent.children[name] = node;
      return dst;
    }

    // Every item under a folder (not inside locked rooms), as [absolute path, node]
    walk(path = ".", { all = false } = {}) {
      const start = this.normalize(path);
      const node = this.getNode(start);
      const found = [];
      const visit = (n, abs) => {
        if (n.type !== "dir" || n.locked) return;
        for (const name of Object.keys(n.children).sort((a, b) => a.localeCompare(b))) {
          if (!all && name.startsWith(".")) continue;
          const childAbs = (abs === "/" ? "" : abs) + "/" + name;
          found.push([childAbs, n.children[name]]);
          visit(n.children[name], childAbs);
        }
      };
      visit(node, start);
      return found;
    }

    unlock(path, code) {
      const node = this.getNode(path, { allowLockedTarget: true });
      if (node.type !== "dir" || !node.locked) return "not-locked";
      if (String(code) !== String(node.locked)) return "wrong";
      delete node.locked;
      return "ok";
    }

    /* ---------- saving ---------- */

    toJSON() { return { root: this.root, cwd: this.cwd }; }

    static fromJSON(data) {
      const vfs = new VirtualFS(data.root);
      if (data.cwd && vfs.isDir(data.cwd)) { try { vfs.cd(data.cwd); } catch (e) { /* stay home */ } }
      vfs.prevCwd = vfs.cwd;
      return vfs;
    }
  }

  const api = { VirtualFS, FsError, dir, file, HOME, MAX_FILE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VFS = api;
})(this);
