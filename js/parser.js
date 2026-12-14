/* MERIDIAN-26 — command parser.
   Turns one line of input into { name, args, redirect, error }.
   Pure function: no DOM, no execution. Works in the browser and in Node. */
(function (root) {
  "use strict";

  function parse(line) {
    const result = { name: "", args: [], redirect: null, error: null };
    const input = String(line == null ? "" : line);
    const words = [];      // finished words
    let word = "";         // the word being built
    let inWord = false;    // true once a word has started (even an empty "" one)
    let quote = null;      // '"' or "'" while inside quotes
    let pendingRedirect = null; // ">" or ">>" waiting for its file name

    function finishWord() {
      if (!inWord) return;
      if (pendingRedirect) {
        if (result.redirect) { result.error = "only one redirect is allowed"; }
        result.redirect = { mode: pendingRedirect, path: word };
        pendingRedirect = null;
      } else {
        words.push(word);
      }
      word = "";
      inWord = false;
    }

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];

      if (quote === "'") {                    // single quotes: everything is literal
        if (ch === "'") quote = null; else word += ch;
        continue;
      }
      if (quote === '"') {                    // double quotes: only \" and \\ are special
        if (ch === "\\" && (input[i + 1] === '"' || input[i + 1] === "\\")) { word += input[++i]; continue; }
        if (ch === '"') quote = null; else word += ch;
        continue;
      }

      if (ch === "\\") {                      // backslash outside quotes escapes the next char
        if (i + 1 < input.length) { word += input[++i]; inWord = true; }
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; inWord = true; continue; }
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") { finishWord(); continue; }
      if (ch === ">" && !inWord) {            // > or >> at the start of a word starts a redirect
        // (a > glued to text, like <b>hi</b> or a>b, is a normal character)
        finishWord();
        if (pendingRedirect) { result.error = "missing file name after " + pendingRedirect; return result; }
        if (input[i + 1] === ">") { pendingRedirect = ">>"; i++; } else { pendingRedirect = ">"; }
        continue;
      }
      word += ch;
      inWord = true;
    }

    if (quote) { result.error = "unclosed quote " + quote; return result; }
    finishWord();
    if (pendingRedirect) { result.error = "missing file name after " + pendingRedirect; return result; }
    if (result.redirect && result.redirect.path === "") { result.error = "missing file name after " + result.redirect.mode; return result; }

    if (words.length) {
      result.name = words[0].toLowerCase();
      result.args = words.slice(1);
    } else if (result.redirect) {
      result.error = "missing command before " + result.redirect.mode;
    }
    return result;
  }

  const api = { parse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Parser = api;
})(this);
