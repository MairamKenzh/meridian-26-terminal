# 02 — Command parser

**Tool:** Claude (claude.ai)

## Prompt

> Write `js/parser.js` following section 2 of design.md: split on unquoted spaces and tabs,
> support "double" and 'single' quotes, backslash escapes, `>` and `>>` redirects, and return
> an error (not a crash) for an unclosed quote. No DOM. It must work both as a browser
> `<script>` and with `require()` in Node. Then write tests with `node:test` for:
> empty input, extra spaces, `echo "hello world"`, single quotes, escaped quotes,
> empty `""` argument, unclosed quote, redirects, quoted `>`, and `<script>` text.

## What happened

* 14 tests, one failed on the first run: **`echo <script>alert(1)</script>` was parsed as a
  redirect** to a file called `alert(1)</script` — because the `>` inside the tag was taken
  as `>`-redirect. This is exactly the kind of bug the AI writes without noticing.
* Fix: `>` starts a redirect only at the start of a word (`echo hi > file`, `echo hi >file`).
  A `>` glued to text (`a>b`, `<b>hi</b>`) is a normal character. design.md updated.
* `npm test` runs `node --test` (no packages needed).
