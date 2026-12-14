# 09 — Commands panel

**Tool:** Claude Code (VS Code extension)

## Prompt

> Это мой проект — терминал в браузере MERIDIAN-26 (index.html, css/style.css,
> js/commands.js, js/terminal.js). Прочитай design.md и README.md, чтобы понять устройство.
>
> Задача: добавить в интерфейс панель со списком команд.
>
> 1. В шапке рядом с кнопками тем добавь кнопку "Commands". Она открывает и закрывает
>    панель справа от экрана терминала (на телефоне — выезжающая снизу шторка).
> 2. В панели команды по группам: Level 1, More, Hotel. Для каждой — команда и короткое
>    описание. Данные НЕ дублируй: бери их из объекта HELP в js/commands.js
>    (экспортируй его, если нужно), чтобы список и команда help всегда совпадали.
> 3. Клик по команде вписывает её в строку ввода и ставит туда курсор, но не запускает.
>    Двойной клик — сразу запускает.
> 4. Пасхалки и прохождение квеста в панели НЕ показывай — пусть их ищут сами.
> 5. Безопасность: создавай элементы только через createElement и textContent,
>    никакого innerHTML (это правило проекта, см. docs/traps.md).
> 6. Панель должна выглядеть в стиле всех 4 тем (amber, green, cyber, grandma),
>    работать с клавиатуры (Tab, Enter, Escape закрывает), и на экране 390px
>    не должно быть горизонтальной прокрутки. Открыта панель или нет — сохраняй
>    в localStorage (в try/catch).
> 7. Добавь тест в tests/commands.test.js: каждая команда из HELP существует
>    в таблице commands. Запусти npm.cmd test — все тесты должны пройти.
> 8. Обнови README (раздел про интерфейс) и добавь в prompts/ файл
>    09-commands-panel.md: этот промпт и что ты изменил и почему.
>    Добавь строку о нём в prompts/README.md.
> 9. Сделай git commit с понятным сообщением. git push не делай — я сама.
> 10. В конце коротко по-русски объясни, что изменил в каждом файле, чтобы я могла
>     это объяснить на защите.

## What changed and why

| File | Change | Why |
|---|---|---|
| `js/commands.js` | New `HELP_GROUPS` (`Level 1`, `More`, `Hotel` → lists of names). `help` now builds its list from it. `HELP` and `HELP_GROUPS` are exported. | One source of data: the panel and `help` read the same object, so they cannot drift apart. `help` prints exactly the same text as before. |
| `index.html` | A `Commands` button after the theme buttons (`aria-expanded`, `aria-controls`). The screen and a new `<aside id="cmd-panel" hidden>` share a `.workspace` wrapper. | The panel sits next to the screen. With `hidden`, a closed panel is also skipped by Tab and screen readers. |
| `js/terminal.js` | `buildPanel()` makes the list with `createElement` + `textContent` only. Click → `setInput()` (the same helper the history keys use), focus on the input, nothing runs. Double-click → `submit()` (the same path as pressing Enter). Esc closes the panel and gives focus back to the button. The open/closed state is saved in `localStorage` inside `try/catch`. | No `innerHTML`, so no XSS (see `docs/traps.md`). Reusing `setInput`/`submit` means panel commands follow the same history and saving rules as typed ones. Double-click is ignored during the boot animation and slow output. |
| `css/style.css` | `.panel-toggle` looks like the theme buttons. `.cmd-panel` is a second "glass" built only from theme variables (`--bg`, `--fg`, `--accent`, `--dim`, `--scan`, `--glow`), plus extra touches for cyber (neon edge) and grandma (paper, double border). Under 700px it becomes a fixed drawer at the bottom (`max-height: 60dvh`, slide-up animation, turned off with reduced motion). `.screen` got `min-width: 0`. | Every theme gets the panel for free through its variables. `min-width: 0` and `overflow-wrap` keep long lines like `echo [text] [> file \| >> file]` from widening the page at 390px. |
| `tests/commands.test.js` | A new test: every name in `HELP` is a function in `commands`; the panel groups contain each `HELP` entry exactly once; the group titles are right; `checkout` (the quest ending) is not in `HELP`. | Breaks if someone adds a command to the help text but forgets to write it, or adds it to `HELP` without putting it in a group. |
| `README.md` | New "Commands panel" section; test count 47 → 48. | |

### Secrets stay secret

The panel shows only what `help` already shows. `checkout`, `sudo`, `xyzzy`, `bellhop`, hidden
files and the room code are not in `HELP`, so they cannot appear in the panel. `quest` and
`unlock <room> <code>` stay: `help` lists them too, and they don't give away any answer.

### Phone

On a phone the drawer covers the input line. So a tap types the command and **closes the drawer**,
and you see what you are about to run. On a phone you then press Enter (double-tap is not used).

## How it was checked

* `npm.cmd test`: 48 of 48 pass.
* Headless Chrome, driven over the DevTools protocol with real mouse and key events: 24 of 24 checks pass.
  * The panel is closed at first, the button opens it, and it shows 22 commands in 3 groups.
  * A click types `ls ` with the cursor at the end, and nothing runs.
  * A double-click on `pwd` prints `/home/guest`.
  * Keyboard: Enter on the button → Tab → Enter types the command; Esc closes and gives focus back to the button.
  * The open state survives a reload.
  * At 390px, in all 4 themes: `scrollWidth` is 390 (no horizontal scroll), and the panel is a drawer at the bottom of the screen.
* I looked at screenshots of all 4 themes on desktop and at 390px.
