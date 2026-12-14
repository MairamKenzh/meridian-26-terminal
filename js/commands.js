/* MERIDIAN-26 — the shell: history, command table, Tab completion.
   A command is a name → a JavaScript function that returns lines of TEXT.
   No command runs anything real; they only read or change the VirtualFS.
   Output lines are { text, cls } or { parts: [{ text, cls }] }; the page
   prints them with textContent, so "<script>" stays visible characters. */
(function (root) {
  "use strict";
  const isNode = typeof module !== "undefined" && module.exports;
  const { parse } = isNode ? require("./parser.js") : root.Parser;
  const { VirtualFS } = isNode ? require("./fs.js") : root.VFS;
  const { createWorld } = isNode ? require("./world.js") : root.World;

  const THEMES = ["amber", "green", "cyber", "grandma"];
  const HISTORY_MAX = 200;
  // Limits against "huge output": nothing a user types can freeze the page
  const MAX_INPUT = 10000;      // characters in one command
  const MAX_LINES = 1000;       // lines printed by one command
  const MAX_LINE_CHARS = 5000;  // characters shown in one line

  /* ---------- History ---------- */
  class History {
    constructor(items = []) { this.items = items.slice(-HISTORY_MAX); }
    add(line) {
      const cmd = String(line).trim();
      if (!cmd) return false;                                   // no empty commands
      if (this.items[this.items.length - 1] === cmd) return false; // no duplicates in a row
      this.items.push(cmd);
      if (this.items.length > HISTORY_MAX) this.items.shift();
      return true;
    }
    clear() { this.items = []; }
  }

  /* ---------- helpers for output ---------- */
  const out = (text, cls) => ({ text: String(text), cls: cls || "" });
  const err = (text) => out(text, "err");
  const linesOf = (text, cls) => String(text).split("\n").map((t) => out(t, cls));

  const FORTUNES = [
    "A guest who reads the small print never pays for the minibar.",
    "The elevator will come. Not today.",
    "Someone in room 313 is thinking about you. Probably about your key.",
    "Every hotel has a secret. This one has at least four.",
    "You will meet a tall, dark stranger. He is the coat stand.",
    "Breakfast is served from 7 to 10. It is always 6:59.",
    "The best room is the one you are not allowed into.",
    "A moth is just a butterfly that works the night shift.",
    "Do not trust a staircase that counts backwards.",
    "Check-out is a state of mind.",
  ];

  const HELP = {
    help: ["help [command]", "Show all commands, or details about one."],
    ls: ["ls [-a] [path]", "List a folder. Folders end with /. -a also shows hidden .files."],
    cd: ["cd [path]", "Go to a folder. cd alone goes home, cd .. goes up, cd - goes back."],
    pwd: ["pwd", "Print the folder you are in."],
    cat: ["cat file... [> file]", "Print files. With > it copies into a file."],
    mkdir: ["mkdir [-p] folder...", "Create folders. -p also creates missing parent folders."],
    touch: ["touch file...", "Create an empty file (an existing file is not changed)."],
    echo: ["echo [text] [> file | >> file]", "Print text. > writes it into a file, >> adds to the end."],
    clear: ["clear", "Clear the screen. Ctrl+L does the same."],
    history: ["history [-c]", "Show the commands you typed. -c clears the list."],
    tree: ["tree [path]", "Draw a folder and everything inside it."],
    rm: ["rm [-r] path...", "Delete files. -r deletes folders too."],
    whoami: ["whoami", "Who are you in this hotel?"],
    date: ["date", "The hotel clock."],
    theme: ["theme [amber|green|cyber|grandma]", "Change how the terminal looks."],
    reset: ["reset", "Put the hotel back the way it was (files, folder, quest)."],
    quest: ["quest", "The mystery of room 313: story, progress and a hint."],
    unlock: ["unlock <room> <code>", "Try a code on a locked door."],
    fortune: ["fortune", "A fortune from the hotel's old cookie jar."],
    cowsay: ["cowsay [text]", "A moth says your text. (The hotel has no cows.)"],
    coffee: ["coffee", "Order coffee from room service."],
    hack: ["hack", "Hack the mainframe. Sort of."],
    // files, like a real terminal
    grep: ["grep [-i] word file...", "Show the lines that contain a word, with line numbers. -i ignores upper/lower case."],
    head: ["head [-n N] file...", "Show the first N lines of a file (10 if you don't say)."],
    tail: ["tail [-n N] file...", "Show the last N lines of a file (10 if you don't say)."],
    wc: ["wc file...", "Count lines, words and characters in a file."],
    cp: ["cp from to", "Copy a file. If 'to' is a folder, the copy goes inside it."],
    mv: ["mv from to", "Move or rename a file or folder. If 'to' is a folder, it goes inside it."],
    find: ["find [path] name", "Find files and folders whose name contains 'name', in all folders below."],
    rmdir: ["rmdir folder...", "Delete a folder, but only if it is empty."],
    sort: ["sort [-r] file", "Print the lines of a file in A-Z order. -r: Z-A."],
    uniq: ["uniq file", "Print a file without repeated lines that stand next to each other (sort first to remove all)."],
    man: ["man command", "The manual page of a command. Same as help command."],
    // tools
    calc: ["calc expression", "Calculator: numbers, + - * / %, brackets. Example: calc (2 + 3) * 4"],
    dice: ["dice [N]", "Roll one die, or N dice (up to 20)."],
    rev: ["rev text", "Print the text backwards."],
    banner: ["banner text", "Print text in big letters (A-Z, 0-9 and spaces, up to 12)."],
    cal: ["cal", "The calendar of October 1926. One day is marked."],
    uptime: ["uptime", "How long the hotel computer has been running."],
    uname: ["uname [-a]", "The name of the system. -a: everything about it."],
    // the hotel's character
    joke: ["joke", "A bad joke about the hotel, programmers or moths."],
    weather: ["weather", "The weather outside the window."],
    elevator: ["elevator", "Call the elevator."],
    roomservice: ["roomservice [dish]", "The menu. With a dish: order it."],
    map: ["map", "A map of the hotel floors, and where you are."],
    radio: ["radio", "The evening news from the old wireless set."],
    postcard: ["postcard text", "Write a postcard. It is saved in ~/postcards/."],
    tip: ["tip", "Tip the bellhop. He remembers generous guests."],
    // effects (the page draws them; any key or click stops them)
    matrix: ["matrix", "Digital rain on the screen for 6 seconds."],
    rain: ["rain", "Rain on the hotel windows for 6 seconds."],
    sound: ["sound [on|off]", "Typewriter clicks while you type. Off at first."],
    crt: ["crt [on|off]", "Turn the old screen's flicker and stripes on or off."],
    // games
    guess: ["guess [number]", "Guess the porter's number from 1 to 100. guess starts, guess 50 tries 50, guess new starts again."],
    rps: ["rps rock|paper|scissors", "Rock, paper, scissors against the porter. Also: камень, ножницы, бумага."],
    hangman: ["hangman [letter|word]", "Hangman with hotel words. hangman starts, hangman e tries a letter, hangman new starts again."],
  };
  // The same groups feed the help command and the Commands panel on the page,
  // so the two lists can never disagree. Secret commands are not in HELP on purpose.
  // key = the word for "help <key>"
  const HELP_GROUPS = [
    { key: "basics", title: "Level 1", names: ["help", "ls", "cd", "pwd", "cat", "mkdir", "touch", "echo", "clear", "history"] },
    { key: "files", title: "Files", names: ["tree", "cp", "mv", "rm", "rmdir", "find", "grep", "head", "tail", "wc", "sort", "uniq", "man"] },
    { key: "tools", title: "Tools", names: ["calc", "dice", "rev", "banner", "cal", "date", "uptime", "uname", "whoami", "theme", "reset"] },
    { key: "fun", title: "Hotel", names: ["quest", "unlock", "map", "joke", "fortune", "weather", "elevator", "roomservice", "radio", "postcard", "tip", "cowsay", "coffee", "hack"] },
    { key: "effects", title: "Effects", names: ["matrix", "rain", "sound", "crt"] },
    { key: "games", title: "Games", names: ["guess", "rps", "hangman"] },
  ];

  const JOKES = [
    "Why did the moth check into the Grand Meridian? It heard the lamps were included.",
    "A programmer walks into the hotel bar. Orders 1 beer. Orders 0 beers. Orders -1 beers. Orders a lizard. The barman has seen worse since 1926.",
    "Why is room 404 always empty? Nobody can find it.",
    "The porter told me a joke about the elevator. I'm still waiting for it to arrive.",
    "How many programmers does it take to change the lobby light bulb? None. That's a hardware problem. The moths filed a complaint anyway.",
    "Two moths in a lamp. One says: \"Bit warm in here.\" The other: \"Don't look at the light, Gerald.\"",
    "There are 10 kinds of guests: those who understand binary, and those who asked for room 2.",
    "A guest asked for a room with a view. The porter gave him a window into the boiler room. Technically, a view.",
    "Why did the developer refuse room 101? He asked for a room without bugs. The hotel only had moths.",
    "\"Waiter, there's a fly in my soup!\" \"That's not a fly, sir. That's a moth. He's a regular.\"",
    "What's a moth's favourite tech stack? LAMP. Specifically, the one in the lobby.",
    "Why did the ghost fail the job interview? He had no body of work.",
    "A programmer's partner says: \"Buy bread, and if they have eggs, get twelve.\" He came back with twelve loaves. The hotel kitchen still uses them.",
  ];
  const WEATHER = [
    "Visibility: one lamp post. Maybe half.",
    "The fog has checked in and asked for a late checkout.",
    "Temperature: 9 °C. Feels like: 1926.",
    "Wind: none. The fog is not going anywhere.",
    "Forecast for tomorrow: fog, with a chance of more fog.",
    "A seagull flies into the fog. It does not come out.",
  ];
  const ELEVATOR = [
    "The elevator is on floor 3. It has been on floor 3 since 1926.",
    "A sign appears: OUT OF ORDER. It was always there. You just noticed it.",
    "The elevator is coming. It is just taking the stairs.",
    "The operator is on his lunch break. It started in 1926.",
    "Somewhere above, a cable sighs. The elevator decides not to.",
    "The button lights up, thinks about it, and goes dark again.",
    "The elevator only comes for guests with a reservation. Do you have one?",
    "It's here! ...no. That was the boiler.",
  ];
  const MENU = {
    soup: ["Cream of mushroom soup", "15¢", "The soup arrives cold. The chef says it was hot in 1926."],
    duck: ["Roast duck with cherries", "60¢", "The duck refuses to be roasted. It has been a guest here since 1924."],
    cake: ["The porter's lemon cake", "10¢", "The porter brings it himself. \"Good, isn't it? I keep the recipe in the kitchen.\""],
    tea: ["Pot of tea", "5¢", "Tea for one. A second cup appears. Nobody ordered it. It's still warm."],
    oysters: ["A dozen oysters", "80¢", "Oysters are out of season. They have been out of season since 1926."],
    toast: ["Buttered toast", "3¢", "Toast, burnt exactly the way the hotel has always burnt it."],
  };
  const RADIO = [
    "The new transatlantic telephone works splendidly. Both callers report they could not hear a thing.",
    "A dance called the \"Meridian Shuffle\" is sweeping the city. Doctors advise against it after supper.",
    "The city council promises the fog will lift by Thursday. It did not say which Thursday.",
    "A gentleman in the north has built a machine that \"thinks\". So far it mostly thinks about tea.",
    "Cricket: the match was stopped for rain, then for fog, then for an argument about the rain.",
    "Fashion: hats are getting smaller. Experts expect them to vanish entirely by 1950.",
    "An airship flew over the Grand Meridian today. The porter waved. The airship did not wave back.",
    "Science: a professor says one day every home will have a wireless set. Everyone laughed. You are listening to one.",
  ];
  const TIPS = [
    "The bellhop bows. \"Thank you kindly.\"",
    "He pockets the coin and polishes a brass button with it.",
    "He looks left, then right. \"You are very generous.\"",
    "He leans closer. \"One more, and I'll tell you something nobody knows.\"",
  ];
  const BELLHOP_SECRET =
`The secret of the Grand Meridian, as told by the bellhop:

  The elevator DOES come. It just never comes for people
  who forget the magic word.

  Try:  elevator please

(And don't tell the porter I told you.)`;

  const QUEST_STEPS = [
    ["guest", "Read the hotel guest book (it's in the lobby).", "Try: cat /hotel/lobby/guestbook.txt"],
    ["note", "Find what the night porter hid at the desk.", "Hidden files start with a dot. Try: ls -a /hotel/lobby"],
    ["recipe", "Find where the master code is kept.", "The note says: the kitchen, with the recipes."],
    ["door", "Open room 313.", "Read only the numbers of the recipe, top to bottom, then: unlock room313 <code>"],
    ["diary", "Find out what happened to E. Vance.", "Go in: cd /hotel/floor3/room313 and read what is there."],
    ["checkout", "Finish the story.", "The diary tells you the last command."],
  ];
  // Which file reveals which clue
  const CLUE_FILES = {
    "/hotel/lobby/guestbook.txt": "guest",
    "/hotel/lobby/.desk_note": "note",
    "/hotel/kitchen/recipes.txt": "recipe",
    "/hotel/floor3/room313/diary.txt": "diary",
  };

  /* ---------- Shell ---------- */
  class Shell {
    constructor(saved = {}) {
      this.fs = saved.fs ? VirtualFS.fromJSON(saved.fs) : new VirtualFS(createWorld());
      this.history = new History(saved.history || []);
      this.state = Object.assign({ theme: "amber", found: [], solved: false }, saved.state || {});
      if (!THEMES.includes(this.state.theme)) this.state.theme = "amber";
    }

    prompt() {
      const home = "/home/guest";
      const cwd = this.fs.cwd === home ? "~" : this.fs.cwd.startsWith(home + "/") ? "~" + this.fs.cwd.slice(home.length) : this.fs.cwd;
      return { user: "guest@meridian", cwd };
    }

    toJSON() { return { fs: this.fs.toJSON(), history: this.history.items, state: this.state }; }

    found(clue) {
      if (!this.state.found.includes(clue)) { this.state.found.push(clue); return true; }
      return false;
    }

    // Run one line. Returns { lines, clear?, slow?, theme?, changed? }
    run(line) {
      if (String(line).length > MAX_INPUT) {
        return { lines: [err(`command too long: ${String(line).length.toLocaleString("en")} characters (max ${MAX_INPUT.toLocaleString("en")})`)] };
      }
      this.history.add(line);
      const p = parse(line);
      if (p.error) return { lines: [err("parse error: " + p.error)] };
      if (!p.name) return { lines: [] };

      const cmd = this.commands[p.name];
      if (!cmd) return { lines: this.unknown(p.name, p.args) };
      if (p.redirect && !["echo", "cat"].includes(p.name)) {
        return { lines: [err(p.name + ": > works only with echo and cat")] };
      }

      let result;
      try {
        result = cmd.call(this, p.args, p) || {};
      } catch (e) {
        result = { lines: [err(p.name + ": " + (e.message || e))] };
      }
      if (Array.isArray(result)) result = { lines: result };
      result.lines = result.lines || [];

      // echo/cat with > or >>: send the text into a file instead of the screen
      if (p.redirect) {
        const text = result.lines.filter((l) => l.cls !== "err").map((l) => l.text).join("\n");
        const errors = result.lines.filter((l) => l.cls === "err");
        try {
          this.fs.write(p.redirect.path, text + "\n", { append: p.redirect.mode === ">>" });
          result = { lines: errors, changed: true };
        } catch (e) {
          result = { lines: errors.concat(err(p.name + ": " + e.message)) };
        }
      }
      result.lines = limitOutput(result.lines);
      if (this.state.theme === "grandma") {
        result.lines.forEach((l) => { if (l.cls === "err") l.text = "Oh dear, " + l.text.charAt(0).toLowerCase() + l.text.slice(1) + " Never mind, sweetie."; });
      }
      return result;
    }

    unknown(name, args) {
      if (name === "sudo") return [err("Nice try. The night porter does not take orders from guests.")];
      if (name === "xyzzy") return [out("A hollow voice says: 'Wrong game. But I like your style.'", "accent")];
      if (name === "exit" || name === "logout") return [out("You can't leave. You haven't checked out. (Type quest.)", "accent")];
      if (name === "hello" || name === "hi") return [out("Good evening. The porter nods at you.", "accent")];
      if (name === "bellhop") return [out("🛎  Ding! Nobody comes. Somewhere upstairs a door closes.", "accent")];
      // in the order of help (Level 1 first), so "cst" suggests cat, not crt
      const order = [...new Set(HELP_GROUPS.flatMap((g) => g.names).concat(Object.keys(HELP)))];
      const close = order.find((c) => levenshtein(c, name) === 1);
      return [err(`${name}: command not found.` + (close ? ` Did you mean "${close}"?` : " Type help."))];
    }

    complete(line) {
      // Tab completion for command names (first word) and paths (other words).
      const m = String(line).match(/^(.*?)(\S*)$/);
      const before = m[1];
      const word = m[2];
      if (!before.trim()) {
        const names = Object.keys(this.commands).filter((c) => c.startsWith(word.toLowerCase()));
        return completion(before, word, names.map((n) => n + " "));
      }
      const slash = word.lastIndexOf("/");
      const dirPart = slash >= 0 ? word.slice(0, slash + 1) : "";
      const namePart = slash >= 0 ? word.slice(slash + 1) : word;
      let entries = [];
      try { entries = this.fs.list(dirPart || ".", { all: namePart.startsWith(".") }); } catch (e) { return { line, options: [] }; }
      const names = entries.filter((e) => e.name.startsWith(namePart)).map((e) => dirPart + e.name + (e.type === "dir" ? "/" : " "));
      return completion(before, word, names);
    }
  }

  // Cut very long output so the page never has to draw millions of characters
  function limitOutput(lines) {
    let shown = lines;
    if (lines.length > MAX_LINES) {
      shown = lines.slice(0, MAX_LINES).concat(out(`… ${(lines.length - MAX_LINES).toLocaleString("en")} more lines not shown`, "dim"));
    }
    return shown.map((l) => {
      if (l.text && l.text.length > MAX_LINE_CHARS) {
        return { ...l, text: l.text.slice(0, MAX_LINE_CHARS) + ` … (+${(l.text.length - MAX_LINE_CHARS).toLocaleString("en")} characters)` };
      }
      return l;
    });
  }

  function completion(before, word, options) {
    if (options.length === 1) return { line: before + escapeArg(options[0]), options: [] };
    if (!options.length) return { line: before + word, options: [] };
    let common = options[0];
    for (const o of options) while (!o.startsWith(common)) common = common.slice(0, -1);
    return { line: before + (common.length > word.length ? escapeArg(common) : word), options: options.map((o) => o.trim()) };
  }
  function escapeArg(s) { return s.replace(/ (?=.)/g, "\\ "); }

  function levenshtein(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[a.length][b.length];
  }

  function splitFlags(args, allowed) {
    const flags = new Set();
    const rest = [];
    for (const a of args) {
      if (/^-[a-zA-Z]+$/.test(a)) {
        for (const f of a.slice(1)) {
          if (!allowed.includes(f)) throw new Error("unknown option -" + f);
          flags.add(f);
        }
      } else rest.push(a);
    }
    return { flags, rest };
  }

  /* ---------- the commands ---------- */
  Shell.prototype.commands = {
    // help → short list of groups · help <group> → that group in detail · help <command> → one command
    help(args, p, name = "help") {
      // usage + description as two parts, so the page can stack them on narrow screens
      const row = (names) => names.map((n) => ({ cls: "help-row", parts: [{ text: "  " + HELP[n][0], cls: "help-usage" }, { text: HELP[n][1], cls: "help-desc" }] }));
      if (args[0]) {
        const word = args[0].toLowerCase();
        const group = HELP_GROUPS.find((g) => g.key === word || g.title.toLowerCase() === word);
        if (group) return [out(`${group.title} · help ${group.key}`, "accent"), ...row(group.names)];
        const h = HELP[word];
        if (!h) {
          return [err(name === "man" ? `man: no manual entry for "${args[0]}"` : `help: no help for "${args[0]}"`),
            out("  Groups: " + HELP_GROUPS.map((g) => g.key).join(", "), "dim")];
        }
        return [out(h[0], "accent"), out("  " + h[1])];
      }
      const lines = [out("MERIDIAN-26 · commands", "accent")];
      HELP_GROUPS.forEach((g) => {
        lines.push(out(""), out(`${g.title}  (help ${g.key})`, "accent"), out("  " + g.names.join("  ")));
      });
      lines.push(out(""),
        out("help <group> or help <command> for details. Example: help files, help grep", "dim"),
        out("Tips: Tab completes names · ↑/↓ history · Ctrl+L clears · \"quotes\" keep spaces", "dim"));
      return lines;
    },

    man(args, p) {
      if (!args.length) return [err("man: which command? Example: man ls")];
      return this.commands.help.call(this, args, p, "man");
    },

    grep(args) {
      const { flags, rest } = splitFlags(args, ["i"]);
      if (rest.length < 2) return [err("grep: usage: grep [-i] word file...   (example: grep room /hotel/lobby/guestbook.txt)")];
      const [word, ...files] = rest;
      const norm = (s) => (flags.has("i") ? s.toLowerCase() : s);
      const needle = norm(word);
      const lines = [];
      let matches = 0;
      for (const f of files) {
        let text;
        try { text = this.fs.read(f); } catch (e) { lines.push(err("grep: " + e.message)); continue; }
        textLines(text).forEach((line, i) => {
          if (!norm(line).includes(needle)) return;
          matches++;
          const where = (files.length > 1 ? f + ":" : "") + (i + 1) + ":";
          lines.push({ parts: [{ text: where, cls: "dim" }, { text: line }] });
        });
      }
      if (!matches && lines.every((l) => l.cls !== "err")) lines.push(out(`(no lines with "${word}")`, "dim"));
      return lines;
    },

    head(args) { return headTail.call(this, "head", args); },
    tail(args) { return headTail.call(this, "tail", args); },

    wc(args) {
      if (!args.length) return [err("wc: which file? Example: wc readme.txt")];
      const rows = [];
      const lines = [];
      for (const f of args) {
        try {
          const text = this.fs.read(f);
          rows.push([textLines(text).length, (text.match(/\S+/g) || []).length, text.length, f]);
        } catch (e) { lines.push(err("wc: " + e.message)); }
      }
      if (rows.length > 1) rows.push([0, 1, 2].map((k) => rows.reduce((s, r) => s + r[k], 0)).concat("total"));
      if (rows.length) lines.unshift(out("  lines  words  chars", "dim"), ...rows.map((r) => out(r.slice(0, 3).map((n) => String(n).padStart(7)).join("") + "  " + r[3])));
      return lines;
    },

    cp(args) {
      if (args.length !== 2) return [err("cp: usage: cp from to   (example: cp todo.txt todo-copy.txt)")];
      this.fs.copy(args[0], args[1]);
      return { lines: [], changed: true };
    },

    mv(args) {
      if (args.length !== 2) return [err("mv: usage: mv from to   (example: mv todo.txt done.txt)")];
      this.fs.move(args[0], args[1]);
      return { lines: [], changed: true };
    },

    find(args) {
      if (!args.length || args.length > 2) return [err("find: usage: find [path] name   (example: find /hotel txt)")];
      const [start, name] = args.length === 2 ? args : [".", args[0]];
      const needle = name.toLowerCase();
      const hits = this.fs.walk(start).filter(([abs]) => this.fs.baseName(abs).toLowerCase().includes(needle));
      if (!hits.length) return [out(`(nothing called "${name}" under ${this.fs.normalize(start)})`, "dim")];
      return hits.map(([abs, node]) => out(abs + (node.type === "dir" ? "/" : ""), node.type === "dir" ? "dir" : ""));
    },

    rmdir(args) {
      if (!args.length) return [err("rmdir: which folder? Example: rmdir photos")];
      const lines = [];
      for (const a of args) {
        try { this.fs.rmdir(a); } catch (e) { lines.push(err("rmdir: " + e.message + (e.code === "ENOTEMPTY" ? " (use rm -r to delete it with everything inside)" : ""))); }
      }
      return { lines, changed: true };
    },

    sort(args) {
      const { flags, rest } = splitFlags(args, ["r"]);
      if (rest.length !== 1) return [err("sort: usage: sort [-r] file")];
      const lines = textLines(this.fs.read(rest[0])).sort((a, b) => a.localeCompare(b));
      if (flags.has("r")) lines.reverse();
      return lines.map((l) => out(l));
    },

    uniq(args) {
      if (args.length !== 1) return [err("uniq: usage: uniq file")];
      return textLines(this.fs.read(args[0])).filter((l, i, all) => i === 0 || l !== all[i - 1]).map((l) => out(l));
    },

    /* ---------- tools ---------- */
    calc(args) {
      const expr = args.join(" ");
      if (!expr.trim()) return [err("calc: what should I count? Example: calc (2 + 3) * 4")];
      try {
        return [out(`${expr} = ${formatNumber(calculate(expr))}`)];
      } catch (e) {
        return [err("calc: " + e.message)];
      }
    },

    dice(args) {
      if (args.length > 1 || (args[0] !== undefined && !/^\d+$/.test(args[0]))) return [err("dice: usage: dice [N]   (N is a whole number from 1 to 20)")];
      const n = args[0] === undefined ? 1 : Number(args[0]);
      if (n < 1 || n > 20) return [err("dice: you can roll from 1 to 20 dice")];
      const FACES = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
      const rolls = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
      const faces = rolls.map((r) => FACES[r - 1]).join(" ");
      const sum = rolls.reduce((a, b) => a + b, 0);
      return [out(n === 1 ? `${faces}  ${sum}` : `${faces}  ${rolls.join(" + ")} = ${sum}`, "accent")];
    },

    rev(args) {
      if (!args.length) return [err("rev: what should I turn around? Example: rev hello")];
      return [out(Array.from(args.join(" ")).reverse().join(""))]; // Array.from keeps emoji in one piece
    },

    banner(args) {
      const text = args.join(" ").toUpperCase();
      if (!text.trim()) return [err("banner: what should I write? Example: banner hotel")];
      if (!/^[A-Z0-9 ]+$/.test(text)) return [err("banner: only letters A-Z, digits 0-9 and spaces")];
      if (text.length > 12) return [err(`banner: too long (${text.length} characters, max 12)`)];
      return [0, 1, 2, 3, 4].map((row) => out(Array.from(text, (ch) => BIG[ch][row]).join(" ").replace(/\s+$/, ""), "art"));
    },

    cal() {
      // October 1926; the weekday of the 1st comes from Date, not from a guess
      const first = new Date(1926, 9, 1).getDay();
      const cells = Array(first).fill(0).concat(Array.from({ length: 31 }, (_, i) => i + 1));
      const lines = [out("    October 1926", "accent"), out("Su Mo Tu We Th Fr Sa", "dim")];
      for (let i = 0; i < cells.length; i += 7) {
        const parts = [];
        cells.slice(i, i + 7).forEach((d, k) => {
          if (k) parts.push({ text: " " });
          parts.push({ text: d ? String(d).padStart(2) : "  ", cls: d === 13 ? "cal-mark" : "" });
        });
        lines.push({ cls: "art", sep: "", parts });
      }
      lines.push(out(""), out("13 — the night the hotel clocks stopped.", "dim"));
      return lines;
    },

    uptime() {
      return [out("up 36,525 days, 1 guest, load average: 0.13, 0.13, 3.13"), out("(nobody has switched it off since 1926. Nobody dares.)", "dim")];
    },

    uname(args) {
      if (args.length && !(args.length === 1 && args[0] === "-a")) return [err("uname: only -a is known here")];
      return [out(args[0] === "-a" ? "MERIDIAN-26 OS 1.26 (steam-powered) reception-tty1 brass-valves 640K Grand-Meridian-Hotel" : "MERIDIAN-26 OS 1.26 (steam-powered)")];
    },

    /* ---------- the hotel's character ---------- */
    joke() {
      // never the same joke twice in a row
      let i = Math.floor(Math.random() * JOKES.length);
      if (i === this.state.lastJoke) i = (i + 1) % JOKES.length;
      this.state.lastJoke = i;
      return { lines: [out("🎭 " + JOKES[i], "accent")], changed: true };
    },

    weather() {
      return [
        out("   ~   ~   ~   ~   ~   ~", "art"),
        out(" ~   ~   ~   ~   ~   ~   ~", "art"),
        out("WEATHER · Grand Meridian · October 1926", "dim"),
        out("Fog. " + WEATHER[Math.floor(Math.random() * WEATHER.length)]),
      ];
    },

    elevator(args) {
      if (args.length === 1 && args[0].toLowerCase() === "please") {
        if ((this.state.tips || 0) >= 5) {
          return {
            slow: 300,
            lines: [
              out("*ding*", "accent"),
              out("The doors open. The bellhop is inside, grinning. \"Going down?\""),
              out("The elevator sinks past the basement, to a floor that is not on any map:"),
              out("a tiny room with a jar of biscuits and a note: \"Thank you for the tips. — the staff\"", "ok"),
              out("(Then it brings you back up. The biscuits come with you.)", "dim"),
            ],
          };
        }
        return [out("You say please. The elevator does not know you well enough yet.", "dim")];
      }
      if (args.length) return [err("elevator: just press the button (no arguments)")];
      const i = this.state.elevator || 0;  // a counter, so each call gives the next excuse
      this.state.elevator = i + 1;
      return { lines: [out("🛎  You press the button. Nothing happens.", "dim"), out(ELEVATOR[i % ELEVATOR.length])], changed: true };
    },

    roomservice(args) {
      if (!args.length) {
        const lines = [out("ROOM SERVICE · prices of 1926", "accent")];
        for (const [key, [name, price]] of Object.entries(MENU)) lines.push(out(`  ${key.padEnd(8)} ${name.padEnd(26, ".")} ${price}`));
        lines.push(out(""), out("Order with: roomservice <dish>   (example: roomservice tea)", "dim"));
        return lines;
      }
      const want = args.join(" ").toLowerCase();
      const key = Object.keys(MENU).find((k) => k === want || MENU[k][0].toLowerCase() === want);
      if (!key) return [err(`roomservice: the kitchen does not make "${args.join(" ")}". Dishes: ${Object.keys(MENU).join(", ")}`)];
      return [out(`☎  One ${MENU[key][0].toLowerCase()}, room 0, coming up.`, "dim"), out(MENU[key][2], "accent")];
    },

    map() {
      const W = 24;
      const cwd = this.fs.cwd;
      const at = (dir) => cwd === dir || cwd.startsWith(dir + "/");
      const room313 = this.fs.exists("/hotel/floor3/room313")
        ? (this.fs.getNode("/hotel/floor3/room313", { allowLockedTarget: true }).locked ? "313 locked" : "313 open")
        : "313 ???";
      const here = "  ◄ you are here";
      const row = (text, mark) => out(" |" + text.padEnd(W) + "|" + (mark ? here : ""), mark ? "accent" : "art");
      const lines = [
        out(" ." + "-".repeat(W) + ".", "art"),
        out(" |" + "GRAND MERIDIAN HOTEL".padStart(22).padEnd(W) + "|", "art"),
        out(" |" + "=".repeat(W) + "|", "art"),
        row(" floor3", at("/hotel/floor3")),
        row("  311  312  " + room313),
        out(" |" + "-".repeat(W) + "|", "art"),
        row(" floor 2 · closed"),
        out(" |" + "-".repeat(W) + "|", "art"),
        row(" lobby      | kitchen", at("/hotel/lobby") || at("/hotel/kitchen")),
        out(" |" + "-".repeat(W) + "|", "art"),
        row(" basement · boiler", at("/hotel/basement")),
        out(" '" + "-".repeat(W) + "'", "art"),
      ];
      if (!at("/hotel")) lines.push(out(`You are not in the hotel, you are in ${cwd}. To go in: cd /hotel`, "dim"));
      else if (cwd === "/hotel") lines.push(out("You are standing at the front door. (cd lobby)", "dim"));
      return lines;
    },

    radio() {
      const i = this.state.radio || 0;
      this.state.radio = i + 1;
      return {
        slow: 200,
        changed: true,
        lines: [
          out("📻 *crackle* … MERIDIAN WIRELESS, the evening bulletin …", "dim"),
          out(RADIO[i % RADIO.length], "accent"),
          out("*static*", "dim"),
        ],
      };
    },

    postcard(args) {
      const text = args.join(" ").trim();
      if (!text) return [err("postcard: what do you want to write? Example: postcard \"Dear Mum, the fog is lovely.\"")];
      if (text.length > 500) return [err(`postcard: too long for a postcard (${text.length} characters, max 500)`)];
      this.fs.mkdir("~/postcards", { parents: true });
      let n = 1;
      while (this.fs.exists(`~/postcards/postcard-${n}.txt`)) n++;
      const name = `~/postcards/postcard-${n}.txt`;
      this.fs.write(name, [
        "POSTCARD · Grand Meridian Hotel · October 1926",
        "-".repeat(46),
        "",
        text,
        "",
        "Wish you were here. (Or that I were not.)",
        "",
      ].join("\n"));
      return { lines: [out(`✉  Postcard saved: ${name}`, "ok"), out(`Read it: cat ${name}`, "dim")], changed: true };
    },

    tip(args) {
      if (args.length) return [err("tip: just tip (no arguments). The bellhop takes whatever you give.")];
      const n = (this.state.tips || 0) + 1;
      this.state.tips = n;
      const lines = [out(`🪙 You tip the bellhop. (tips so far: ${n})`, "dim")];
      if (n < 5) lines.push(out(TIPS[n - 1]));
      else if (n === 5) {
        // the secret: a new hidden file (in the lobby; at home if the lobby was deleted)
        let where = "/hotel/lobby/.bellhop_whisper";
        try { this.fs.write(where, BELLHOP_SECRET + "\n"); } catch (e) { where = "~/.bellhop_whisper"; this.fs.write(where, BELLHOP_SECRET + "\n"); }
        lines.push(out("He whispers: \"I left you a note. It's hidden, like all the good things here.\"", "accent"),
          out(`(A new hidden file appeared: ${where}. Try ls -a.)`, "ok"));
      } else lines.push(out("He smiles. \"I already told you everything. Did you read my note?\""));
      return { lines, changed: true };
    },

    /* ---------- effects: the command only describes the effect, js/terminal.js draws it ---------- */
    matrix(args) {
      if (args.length) return [err("matrix: no arguments needed")];
      return { lines: [], effect: { name: "matrix", ms: 6000, hint: "Wake up, guest… (any key or click stops it)", fallback: "(Green numbers fall behind your eyelids. Animations are off on this device.)" } };
    },

    rain(args) {
      if (args.length) return [err("rain: no arguments needed")];
      return { lines: [], effect: { name: "rain", ms: 6000, hint: "It starts to rain on the hotel windows… (any key or click stops it)", fallback: "(Rain taps on the windows of the Grand Meridian. Animations are off on this device.)" } };
    },

    sound(args) { return onOff.call(this, "sound", args, {
      on: "Clack, clack. The typewriter wakes up. (sound off to stop)",
      off: "The typewriter goes quiet.",
      status: (on) => `Typewriter sound is ${on ? "on" : "off"}. Use: sound on | sound off`,
    }); },

    crt(args) { return onOff.call(this, "crt", args, {
      on: "The old tube warms up: stripes and flicker are back.",
      off: "Flicker and stripes off. A calm, flat screen.",
      status: (on) => `CRT effect is ${on ? "on" : "off"}. Use: crt on | crt off`,
    }); },

    /* ---------- games: their state lives in this.state, so a game survives a reload ---------- */
    guess(args) {
      if (args.length > 1) return [err("guess: usage: guess [number]   (example: guess 50)")];
      const word = (args[0] || "").toLowerCase();
      const start = () => { this.state.guess = { target: 1 + Math.floor(Math.random() * 100), tries: 0 }; };
      if (!word || word === "new") {
        if (word === "new" || !this.state.guess) {
          start();
          return { lines: [out("The porter thinks of a number from 1 to 100 and hides it behind his ear.", "accent"), out("Your turn: guess 50", "dim")], changed: true };
        }
        return [out(`A game is on: ${this.state.guess.tries} tries so far. Type guess <number>, or guess new.`, "dim")];
      }
      if (!/^\d+$/.test(word) || Number(word) < 1 || Number(word) > 100) return [err(`guess: "${args[0]}" is not a whole number from 1 to 100`)];
      const lines = [];
      if (!this.state.guess) { start(); lines.push(out("(A new game starts: a number from 1 to 100.)", "dim")); }
      const g = this.state.guess;
      const n = Number(word);
      g.tries++;
      if (n === g.target) {
        const best = this.state.guessBest;
        this.state.guessBest = best ? Math.min(best, g.tries) : g.tries;
        delete this.state.guess;
        lines.push(out(`Yes! It was ${n}. You got it in ${g.tries} ${g.tries === 1 ? "try" : "tries"}.`, "ok"),
          out(`The porter tips his cap. (Best: ${this.state.guessBest} · play again: guess)`, "dim"));
      } else {
        lines.push(out(n < g.target ? `${n}? Higher! ⬆` : `${n}? Lower! ⬇`, "accent"), out(`(try ${g.tries})`, "dim"));
      }
      return { lines, changed: true };
    },

    rps(args) {
      const names = { rock: "rock", paper: "paper", scissors: "scissors", "камень": "rock", "бумага": "paper", "ножницы": "scissors" };
      const you = args.length === 1 ? names[args[0].toLowerCase()] : undefined;
      if (!you) return [err("rps: choose one: rps rock | rps paper | rps scissors   (or камень, бумага, ножницы)")];
      const ICON = { rock: "✊", paper: "✋", scissors: "✌" };
      const BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
      const porter = ["rock", "paper", "scissors"][Math.floor(Math.random() * 3)];
      const score = this.state.rps || { you: 0, porter: 0, draws: 0 };
      let verdict;
      if (you === porter) { score.draws++; verdict = out("A draw. The porter nods slowly.", "dim"); }
      else if (BEATS[you] === porter) { score.you++; verdict = out("You win! The porter mutters something about 1926.", "ok"); }
      else { score.porter++; verdict = out("The porter wins. He has been practising for a hundred years.", "err"); }
      this.state.rps = score;
      return {
        lines: [out(`You: ${you} ${ICON[you]}   Porter: ${porter} ${ICON[porter]}`), verdict,
          out(`Score: you ${score.you} · porter ${score.porter} · draws ${score.draws}`, "dim")],
        changed: true,
      };
    },

    hangman(args) {
      if (args.length > 1) return [err("hangman: one letter or one word at a time. Example: hangman e")];
      const word = (args[0] || "").toUpperCase();
      const start = () => {
        this.state.hangman = { word: HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)], tried: [], misses: 0 };
      };
      if (!word || word === "NEW") {
        if (word === "NEW" || !this.state.hangman) start();
        return { lines: [out("HANGMAN · a word from the hotel", "accent"), ...hangmanBoard(this.state.hangman), out("Guess a letter: hangman e   (or the whole word)", "dim")], changed: true };
      }
      if (!/^[A-Z]+$/.test(word)) return [err(`hangman: "${args[0]}" is not a letter (A-Z) or a word`)];
      if (!this.state.hangman) start();
      const g = this.state.hangman;
      const lines = [];
      if (word.length === 1) {
        if (g.tried.includes(word)) return [out(`You already tried ${word}. No penalty.`, "dim"), ...hangmanBoard(g)];
        g.tried.push(word);
        if (g.word.includes(word)) lines.push(out(`Yes, ${word} is in the word.`, "ok"));
        else { g.misses++; lines.push(out(`No ${word} in this word.`, "err")); }
      } else if (word === g.word) {
        g.word.split("").forEach((ch) => { if (!g.tried.includes(ch)) g.tried.push(ch); });
      } else {
        g.misses++;
        lines.push(out(`It is not ${word}.`, "err"));
      }
      lines.push(...hangmanBoard(g));
      const solved = g.word.split("").every((ch) => g.tried.includes(ch));
      if (solved) {
        lines.push(out(`You got it: ${g.word}! The porter applauds, slowly.`, "ok"), out("Play again: hangman new", "dim"));
        delete this.state.hangman;
      } else if (g.misses >= HANGMAN_LIVES) {
        lines.push(out(`Out of tries. The word was ${g.word}.`, "err"), out("Play again: hangman new", "dim"));
        delete this.state.hangman;
      }
      return { lines, changed: true };
    },

    ls(args) {
      const { flags, rest } = splitFlags(args, ["a", "l"]);
      const targets = rest.length ? rest : ["."];
      const lines = [];
      targets.forEach((t, i) => {
        try {
          const entries = this.fs.list(t, { all: flags.has("a") });
          if (targets.length > 1) lines.push(out(t + ":", "dim"));
          if (!entries.length) { lines.push(out("(empty)", "dim")); }
          else if (flags.has("l")) {
            entries.forEach((e) => lines.push(out(`${e.type === "dir" ? "d" : "-"}${e.locked ? " 🔒 " : "    "}${e.name}${e.type === "dir" ? "/" : ""}`, e.type === "dir" ? "dir" : "")));
          } else {
            lines.push({ parts: entries.map((e) => ({ text: e.name + (e.type === "dir" ? "/" : "") + (e.locked ? "🔒" : ""), cls: e.type === "dir" ? (e.locked ? "dir locked" : "dir") : e.name.startsWith(".") ? "hidden" : "" })) });
          }
          if (targets.length > 1 && i < targets.length - 1) lines.push(out(""));
        } catch (e) { lines.push(err("ls: " + e.message)); }
      });
      return lines;
    },

    cd(args) {
      if (args.length > 1) return [err("cd: too many arguments")];
      try {
        this.fs.cd(args[0] === undefined ? undefined : args[0]);
        return { lines: [], changed: true };
      } catch (e) {
        if (e.code === "EACCES") {
          return [err("cd: " + e.message), out(`  A brass plate says: "Master code required." Try: unlock ${this.fs.baseName(this.fs.normalize(args[0]))} <code>`, "dim")];
        }
        throw e;
      }
    },

    pwd() { return [out(this.fs.cwd)]; },

    cat(args) {
      if (!args.length) return [err("cat: which file? Example: cat readme.txt")];
      const lines = [];
      let clue = null;
      for (const a of args) {
        try {
          const text = this.fs.read(a);
          lines.push(...linesOf(text.replace(/\n$/, "")));
          const c = CLUE_FILES[this.fs.normalize(a)];
          if (c && this.found(c)) clue = c;
        } catch (e) { lines.push(err("cat: " + e.message)); }
      }
      if (clue) lines.push(out(""), out("✦ New clue found. Type quest to see your progress.", "ok"));
      return { lines, changed: !!clue };
    },

    mkdir(args) {
      const { flags, rest } = splitFlags(args, ["p"]);
      if (!rest.length) return [err("mkdir: missing folder name. Example: mkdir photos")];
      const lines = [];
      for (const a of rest) {
        try { this.fs.mkdir(a, { parents: flags.has("p") }); } catch (e) { lines.push(err("mkdir: " + e.message)); }
      }
      return { lines, changed: true };
    },

    touch(args) {
      if (!args.length) return [err("touch: missing file name. Example: touch notes.txt")];
      const lines = [];
      for (const a of args) {
        try { this.fs.touch(a); } catch (e) { lines.push(err("touch: " + e.message)); }
      }
      return { lines, changed: true };
    },

    echo(args) { return [out(args.join(" "))]; },

    clear() { return { lines: [], clear: true }; },

    history(args) {
      if (args[0] === "-c") { this.history.clear(); return { lines: [out("History cleared.", "dim")], changed: true }; }
      if (args.length) return [err("history: unknown option " + args[0] + " (only -c)")];
      const w = String(this.history.items.length).length;
      return this.history.items.map((c, i) => out(`${String(i + 1).padStart(w)}  ${c}`));
    },

    tree(args) {
      const start = args[0] || ".";
      const node = this.fs.getNode(start);
      if (node.type !== "dir") return [out(start)];
      const lines = [out(this.fs.normalize(start), "dir")];
      const walk = (n, prefix) => {
        const names = Object.keys(n.children).filter((x) => !x.startsWith(".")).sort();
        names.forEach((name, i) => {
          const child = n.children[name];
          const last = i === names.length - 1;
          const label = name + (child.type === "dir" ? "/" : "") + (child.locked ? " 🔒" : "");
          lines.push(out(prefix + (last ? "└── " : "├── ") + label, child.type === "dir" ? "dir" : ""));
          if (child.type === "dir" && !child.locked) walk(child, prefix + (last ? "    " : "│   "));
        });
      };
      walk(node, "");
      return lines;
    },

    rm(args) {
      if (args.join(" ").replace(/\s+/g, " ") === "-rf /" || args.join(" ") === "-fr /") {
        return [out("Absolutely not. The hotel has stood since 1899 and it will not fall to you.", "accent")];
      }
      const { flags, rest } = splitFlags(args, ["r", "f"]);
      if (!rest.length) return [err("rm: missing file name")];
      const lines = [];
      for (const a of rest) {
        try { this.fs.remove(a, { recursive: flags.has("r") }); } catch (e) { lines.push(err("rm: " + e.message)); }
      }
      return { lines, changed: true };
    },

    whoami() { return [out(this.state.solved ? "A former guest of room 313. The porter remembers you." : "guest — no room key yet. The night porter is watching.")]; },

    date() {
      const d = new Date();
      const s = d.toDateString().replace(/\d{4}$/, "1926");
      const t = d.toTimeString().slice(0, 5);
      return [out(`${s} ${t}`), out("(The hotel clocks stopped in 1926. They still tell the right time, just the wrong year.)", "dim")];
    },

    theme(args) {
      const name = (args[0] || "").toLowerCase();
      if (!name) return [out("Themes: " + THEMES.join(", ") + ` (now: ${this.state.theme})`)];
      if (!THEMES.includes(name)) return [err(`theme: unknown theme "${args[0]}". Try: ${THEMES.join(", ")}`)];
      this.state.theme = name;
      const msg = {
        amber: "Amber phosphor, like 1986.",
        green: "Green screen. Very serious. Very mainframe.",
        cyber: "Neon in the rain. The hotel got a nightclub upgrade.",
        grandma: "Big letters and a cup of tea. Take your time, dear.",
      }[name];
      return { lines: [out(msg, "ok")], theme: name, changed: true };
    },

    reset() {
      // the hotel and the games start again; the look and sound settings stay
      const { theme, sound, crt } = this.state;
      this.fs = new VirtualFS(createWorld());
      this.state = { theme, found: [], solved: false };
      if (sound !== undefined) this.state.sound = sound;
      if (crt !== undefined) this.state.crt = crt;
      return { lines: [out("The hotel is as it was. Room 313 is locked again.", "ok")], changed: true };
    },

    quest() {
      const lines = [
        out("THE MYSTERY OF ROOM 313", "accent"),
        out("October 1926. Miss E. Vance checked into room 313 and never checked out."),
        out("Find out what happened, using only cd, ls and cat."),
        out(""),
      ];
      let hintShown = false;
      QUEST_STEPS.forEach(([key, text, hint]) => {
        const done = this.state.found.includes(key) || (key === "checkout" && this.state.solved);
        lines.push(out(`  [${done ? "x" : " "}] ${text}`, done ? "ok" : ""));
        if (!done && !hintShown) { lines.push(out("      hint: " + hint, "dim")); hintShown = true; }
      });
      if (this.state.solved) lines.push(out(""), out("You solved it. Type reset to play again.", "ok"));
      return lines;
    },

    unlock(args) {
      if (args.length < 2) return [err("unlock: usage: unlock <room> <code>   (example: unlock room313 123)")];
      let path = args[0];
      if (!this.fs.exists(path) && this.fs.exists("/hotel/floor3/" + path)) path = "/hotel/floor3/" + path;
      if (!this.fs.exists(path)) return [err(`unlock: ${args[0]}: No such door`)];
      const r = this.fs.unlock(path, args[1]);
      if (r === "not-locked") return [out(`${args[0]} is not locked.`, "dim")];
      if (r === "wrong") return [err("unlock: the lock does not move. Wrong code."), out("  The porter's note said: read the recipe like a lock.", "dim")];
      this.found("door");
      return { lines: [out("*click* The door of room 313 swings open. Cold air smells of lemon cake.", "ok"), out(`Go in: cd ${this.fs.normalize(path)}`, "dim")], changed: true };
    },

    checkout() {
      if (!this.state.found.includes("diary")) return [out("The porter looks up: \"Checking out? But you haven't even found your room yet.\"", "accent")];
      if (this.state.solved) return [out("You already checked out. The porter waves from the window.", "dim")];
      this.state.solved = true;
      return {
        slow: 260,
        changed: true,
        lines: [
          out("The porter takes the brass key from your hand.", "accent"),
          out("\"Room 313. Miss Vance. Finally.\" He writes a date in the guest book."),
          out("The ink dries. Upstairs, a typewriter goes quiet."),
          out(""),
          out("   ╔══════════════════════════════════╗", "art"),
          out("   ║   GUEST BOOK — CHECKED OUT        ║", "art"),
          out("   ║   Miss E. Vance, room 313         ║", "art"),
          out("   ║   and one very curious guest      ║", "art"),
          out("   ╚══════════════════════════════════╝", "art"),
          out(""),
          out("THE END. Thank you for staying at the Grand Meridian.", "ok"),
          out("(reset plays again · there are still two hidden files to find)", "dim"),
        ],
      };
    },

    fortune() { return [out("🔮 " + FORTUNES[Math.floor(Math.random() * FORTUNES.length)], "accent")]; },

    cowsay(args) {
      const text = args.join(" ") || "Moo? No. Flutter.";
      const lines = wrap(text, 36);
      const width = Math.max(...lines.map((l) => l.length));
      const bubble = [" " + "_".repeat(width + 2)];
      if (lines.length === 1) bubble.push(`< ${lines[0]} >`);
      else lines.forEach((l, i) => {
        const [a, b] = i === 0 ? ["/", "\\"] : i === lines.length - 1 ? ["\\", "/"] : ["|", "|"];
        bubble.push(`${a} ${l.padEnd(width)} ${b}`);
      });
      bubble.push(" " + "-".repeat(width + 2));
      const moth = [
        "     \\",
        "      \\   .-.       .-.",
        "         (   `-._.-'   )",
        "          `-.  (o)  .-'",
        "          .-'  / \\  '-.",
        "         (__.-'   '-.__)",
      ];
      return bubble.concat(moth).map((l) => out(l, "art"));
    },

    coffee() {
      return {
        slow: 140,
        lines: [
          out("Calling room service… ☎", "dim"),
          out("          ( (", "art"),
          out("           ) )", "art"),
          out("        ........", "art"),
          out("        |      |]", "art"),
          out("        \\      /", "art"),
          out("         `----'", "art"),
          out("One black coffee, on the house. It has been brewing since 1926.", "ok"),
        ],
      };
    },

    hack() {
      return {
        slow: 180,
        lines: [
          out("> bypassing firewall ..........  [OK]", "ok"),
          out("> decrypting guest ledger .....  [OK]", "ok"),
          out("> downloading the internet ....  [43%]", "ok"),
          out("> downloading the internet ....  [100%]", "ok"),
          out("> ACCESS GRANTED", "accent"),
          out(""),
          out("You now control: the lost and found."),
          out("  1 umbrella · 3 left gloves · 1 monocle · 1 very offended moth"),
          out(""),
          out("(Nothing was hacked. This terminal can't run real commands — on purpose.)", "dim"),
        ],
      };
    },
  };

  /* ---------- calc: our own little parser, NO eval() and NO new Function() ----------
     1. tokenize: the text becomes a list of tokens: numbers and + - * / % ( ).
        Any other character (a letter, a quote, ";") is an error right away,
        so "alert(1)" can never be run: it is not even read past the "a".
     2. parse with "recursive descent", one function per level of priority:
          expr   = term   { ("+" | "-") term }      lowest priority
          term   = unary  { ("*" | "/" | "%") unary }
          unary  = { "+" | "-" } primary             -5, --5
          primary = number | "(" expr ")"            highest priority
        Because term() is called from inside expr(), * and / are done before + and -. */
  const CALC_MAX_DEPTH = 50;
  function tokenize(src) {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      const num = /^(\d+(\.\d*)?|\.\d+)/.exec(src.slice(i));
      if (num) {
        if (/^[\d.]/.test(src.slice(i + num[0].length))) throw new Error(`bad number at position ${i + 1}`);
        tokens.push({ type: "num", value: Number(num[0]), pos: i + 1 });
        i += num[0].length;
        continue;
      }
      if ("+-*/%()".includes(ch)) { tokens.push({ type: ch, pos: i + 1 }); i++; continue; }
      throw new Error(`unexpected "${ch}" at position ${i + 1} (only numbers, + - * / % and brackets)`);
    }
    return tokens;
  }
  function calculate(src) {
    const tokens = tokenize(String(src));
    if (!tokens.length) throw new Error("nothing to count");
    let k = 0;
    let depth = 0;
    const peek = () => tokens[k];
    const where = () => (peek() ? `at position ${peek().pos}` : "at the end");

    function expr() {
      let value = term();
      while (peek() && (peek().type === "+" || peek().type === "-")) {
        const op = tokens[k++].type;
        const right = term();
        value = op === "+" ? value + right : value - right;
      }
      return value;
    }
    function term() {
      let value = unary();
      while (peek() && "*/%".includes(peek().type)) {
        const op = tokens[k++].type;
        const right = unary();
        if ((op === "/" || op === "%") && right === 0) throw new Error("division by zero");
        value = op === "*" ? value * right : op === "/" ? value / right : value % right;
      }
      return value;
    }
    function unary() {
      let sign = 1;
      while (peek() && (peek().type === "+" || peek().type === "-")) { if (tokens[k++].type === "-") sign = -sign; } // a loop, not recursion
      return sign * primary();
    }
    function primary() {
      const t = peek();
      if (!t) throw new Error("the expression ends too early: a number is missing");
      if (t.type === "num") { k++; return t.value; }
      if (t.type === "(") {
        if (++depth > CALC_MAX_DEPTH) throw new Error(`too many brackets inside each other (max ${CALC_MAX_DEPTH})`);
        k++;
        const value = expr();
        if (!peek() || peek().type !== ")") throw new Error(`missing ")" ${where()}`);
        k++;
        depth--;
        return value;
      }
      throw new Error(`expected a number ${where()}, found "${t.type}"`);
    }

    const value = expr();
    if (k < tokens.length) {
      const t = tokens[k];
      throw new Error(t.type === ")" ? `extra ")" at position ${t.pos}` : `expected an operator at position ${t.pos}`);
    }
    if (!Number.isFinite(value)) throw new Error("the number is too big");
    return value;
  }
  // 0.1 + 0.2 shows 0.3, not 0.30000000000000004
  function formatNumber(n) {
    const r = Number(n.toPrecision(12));
    return Object.is(r, -0) ? "0" : String(r);
  }

  // banner font: 5 rows per character, rows separated by "|"
  const BIG = {};
  Object.entries({
    A: " ### |#   #|#####|#   #|#   #", B: "#### |#   #|#### |#   #|#### ", C: " ####|#    |#    |#    | ####",
    D: "#### |#   #|#   #|#   #|#### ", E: "#####|#    |#### |#    |#####", F: "#####|#    |#### |#    |#    ",
    G: " ####|#    |#  ##|#   #| ### ", H: "#   #|#   #|#####|#   #|#   #", I: "#####|  #  |  #  |  #  |#####",
    J: "#####|   # |   # |#  # | ##  ", K: "#   #|#  # |###  |#  # |#   #", L: "#    |#    |#    |#    |#####",
    M: "#   #|## ##|# # #|#   #|#   #", N: "#   #|##  #|# # #|#  ##|#   #", O: " ### |#   #|#   #|#   #| ### ",
    P: "#### |#   #|#### |#    |#    ", Q: " ### |#   #|# # #|#  # | ## #", R: "#### |#   #|#### |#  # |#   #",
    S: " ####|#    | ### |    #|#### ", T: "#####|  #  |  #  |  #  |  #  ", U: "#   #|#   #|#   #|#   #| ### ",
    V: "#   #|#   #|#   #| # # |  #  ", W: "#   #|#   #|# # #|## ##|#   #", X: "#   #| # # |  #  | # # |#   #",
    Y: "#   #| # # |  #  |  #  |  #  ", Z: "#####|   # |  #  | #   |#####",
    0: " ### |#  ##|# # #|##  #| ### ", 1: "  #  | ##  |  #  |  #  | ### ", 2: " ### |#   #|  ## | #   |#####",
    3: "#### |    #| ### |    #|#### ", 4: "#   #|#   #|#####|    #|    #", 5: "#####|#    |#### |    #|#### ",
    6: " ### |#    |#### |#   #| ### ", 7: "#####|    #|   # |  #  |  #  ", 8: " ### |#   #| ### |#   #| ### ",
    9: " ### |#   #| ####|    #| ### ", " ": "   |   |   |   |   ",
  }).forEach(([ch, rows]) => { BIG[ch] = rows.split("|"); });

  // hangman: words from the hotel, 6 misses allowed
  const HANGMAN_WORDS = ["PORTER", "ELEVATOR", "LOBBY", "BELLHOP", "KITCHEN", "BASEMENT", "LEMON", "MOTH", "BOILER",
    "GUESTBOOK", "LUGGAGE", "CHANDELIER", "TYPEWRITER", "RECEPTION", "TELEGRAM"];
  const HANGMAN_LIVES = 6;
  function hangmanBoard(g) {
    const m = g.misses;
    const art = [
      "  +---+",
      "  |   |",
      `  ${m > 0 ? "O" : " "}   |`,
      ` ${m > 2 ? "/" : " "}${m > 1 ? "|" : " "}${m > 3 ? "\\" : " "}  |`,
      ` ${m > 4 ? "/" : " "} ${m > 5 ? "\\" : " "}  |`,
      "      |",
      "=========",
    ].map((t) => out(t, "art"));
    const shown = g.word.split("").map((ch) => (g.tried.includes(ch) ? ch : "_")).join(" ");
    const missed = g.tried.filter((ch) => !g.word.includes(ch));
    return art.concat(out("Word:   " + shown, "accent"), out(`Missed: ${missed.join(" ") || "-"}  (${m}/${HANGMAN_LIVES})`, "dim"));
  }

  // sound / crt: a setting that is on or off, kept in state (saved with the shell)
  const SETTING_DEFAULTS = { sound: false, crt: true };
  function onOff(name, args, text) {
    const now = this.state[name] === undefined ? SETTING_DEFAULTS[name] : this.state[name];
    if (!args.length) return [out(text.status(now))];
    const word = args.length === 1 ? args[0].toLowerCase() : "";
    if (word !== "on" && word !== "off") return [err(`${name}: use ${name} on or ${name} off`)];
    this.state[name] = word === "on";
    return { lines: [out(text[word], "ok")], changed: true };
  }

  // The lines of a file's text; a final newline does not make an extra empty line
  function textLines(text) {
    const t = String(text).replace(/\n$/, "");
    return t === "" ? [] : t.split("\n");
  }

  // head / tail [-n N] file...   (also -nN, like the real ones)
  function headTail(name, args) {
    let n = 10;
    const files = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      let value = null;
      if (a === "-n") { value = args[++i]; if (value === undefined) return [err(`${name}: -n needs a number. Example: ${name} -n 3 readme.txt`)]; }
      else if (/^-n.+/.test(a)) value = a.slice(2);
      else if (a.startsWith("-") && a.length > 1) return [err(`${name}: unknown option ${a} (only -n N)`)];
      else files.push(a);
      if (value !== null) {
        if (!/^\d+$/.test(value)) return [err(`${name}: invalid number of lines: "${value}" (use a whole number, like 5)`)];
        n = Number(value);
      }
    }
    if (!files.length) return [err(`${name}: which file? Example: ${name} -n 3 readme.txt`)];
    const lines = [];
    files.forEach((f, k) => {
      try {
        const all = textLines(this.fs.read(f));
        const part = name === "head" ? all.slice(0, n) : n === 0 ? [] : all.slice(-n);
        if (files.length > 1) lines.push(out(`==> ${f} <==`, "dim"));
        lines.push(...part.map((l) => out(l)));
        if (files.length > 1 && k < files.length - 1) lines.push(out(""));
      } catch (e) { lines.push(err(`${name}: ` + e.message)); }
    });
    return lines;
  }

  function wrap(text, width) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > width && line) { lines.push(line); line = w; }
      else line = (line + " " + w).trim();
    }
    if (line) lines.push(line);
    return lines.map((l) => (l.length > width ? l.slice(0, width) : l));
  }

  const api = { Shell, History, THEMES, HELP, HELP_GROUPS, calculate, MAX_INPUT, MAX_LINES, MAX_LINE_CHARS };
  if (isNode) module.exports = api;
  else root.Meridian = api;
})(this);
