# 11 — Many new commands

**Tool:** Claude Code (VS Code extension)

## Prompt

> Это мой проект — терминал в браузере MERIDIAN-26 (заброшенный отель 1926 года).
> Прочитай design.md, README.md, js/commands.js, js/terminal.js и tests/.
>
> Задача: добавить МНОГО новых команд. Делай по группам, по порядку.
> После КАЖДОЙ группы: тесты → npm.cmd test (все должны пройти) → git commit.
> Если какая-то команда уже есть (например, matrix), пропусти её.
>
> ГРУППА 1 — файлы, как в настоящем терминале:
>   grep [-i] слово файл...   строки со словом (с номером строки)
>   head [-n N] файл          первые N строк (по умолчанию 10)
>   tail [-n N] файл          последние N строк
>   wc файл                   строки, слова, символы
>   cp откуда куда            копировать файл (и в папку)
>   mv откуда куда            переместить/переименовать
>   find [путь] имя           найти файлы по части имени во всех папках
>   rmdir папка               удалить ПУСТУЮ папку
>   sort файл, uniq файл      сортировка и уникальные строки
>   man команда               то же, что help команда
>
> ГРУППА 2 — утилиты:
>   calc выражение    калькулятор: числа, + - * / %, скобки. НИКАКОГО eval() и
>                     new Function() — напиши свой разбор выражения. Деление на ноль
>                     и неправильный ввод — понятная ошибка.
>   dice [N]          бросить кубик (или N кубиков)
>   rev текст         текст задом наперёд
>   banner текст      текст большими ASCII-буквами (только A-Z, 0-9, пробел)
>   cal               календарь октября 1926, 13 число отмечено
>   uptime            "up 36,525 days" — сколько работает компьютер отеля
>   uname             "MERIDIAN-26 OS 1.26 (steam-powered)"
>
> ГРУППА 3 — характер отеля:
>   joke          плохие анекдоты (минимум 10, про отель, программистов, мотыльков)
>   weather       погода за окном: всегда туман, 1926
>   elevator      лифт, который никогда не приезжает (каждый раз новая отговорка)
>   roomservice [блюдо]   меню; с названием — "заказ" и смешной ответ
>   map           ASCII-карта этажей отеля (lobby, kitchen, floor3, basement)
>   radio         новости 1926 года из радиоприёмника (вымышленные, в стиле эпохи)
>   postcard текст        написать открытку: сохраняется файлом в ~/postcards/
>   tip           дать чаевые посыльному; счётчик сохраняется, после 5 раз —
>                 посыльный раскрывает секрет (новый скрытый файл)
>
> ГРУППА 4 — эффекты (рисует js/terminal.js, команда возвращает effect):
>   matrix        цифровой дождь на canvas 6 секунд, цвета из темы
>   rain          дождь за окном (капли падают поверх экрана), 6 секунд
>   sound on|off  звук печатной машинки при наборе (Web Audio API, без файлов),
>                 по умолчанию выключен, настройка сохраняется
>   crt on|off    включить/выключить мерцание и полосы экрана
> Любая клавиша или клик останавливают эффект. При prefers-reduced-motion —
> вместо анимации одна строка текста.
>
> ГРУППА 5 — мини-игры внутри терминала:
>   guess         угадай число 1–100; дальше игрок пишет "guess 50",
>                 терминал отвечает "больше/меньше"; состояние сохраняется
>   rps камень|ножницы|бумага (rock|paper|scissors)   против портье
>   hangman       виселица со словами отеля; буквы: "hangman a"
>
> ПРАВИЛА ПРОЕКТА (обязательно):
> - каждая команда — функция в Shell.prototype.commands, возвращает строки текста,
>   и описание в HELP;
> - вывод только через textContent, никакого innerHTML;
> - никакого eval(), new Function(), fetch, настоящих файлов и команд;
> - понятные ошибки при неправильных аргументах;
> - состояние игр и настроек — в this.state (оно уже сохраняется в localStorage);
> - соблюдай лимиты огромного вывода из design.md;
> - help теперь показывает группы: help → список групп и команд кратко,
>   help files / help fun / help games → подробно по группе,
>   help команда → подробно по одной команде.
>
> ТЕСТЫ: для каждой команды хотя бы один тест в tests/commands.test.js
> (для calc — минимум 5: приоритет операций, скобки, деление на ноль,
> мусор вроде "2+abc", попытка "alert(1)" должна дать ошибку, а не выполниться).
>
> ДОКУМЕНТЫ: обнови design.md (раздел команд) и README (таблица команд).
> В prompts/ добавь файл 11-many-commands.md: этот промпт, что сделано по
> группам и какие ошибки нашли тесты; и строку в prompts/README.md.
>
> git push НЕ делай — я сама.
> В конце по-русски: список всех новых команд и коротко, как работает calc
> без eval (это спросят на защите).

## What was done, group by group

None of the 33 commands existed before, so none was skipped. The project rules held in every group:
- every command is in `Shell.prototype.commands` and in `HELP`;
- output is text only;
- the code has no `eval`, `new Function` or `fetch`;
- state lives in `this.state`;
- the long-output limits from design.md apply, because all output goes through `limitOutput`.

| # | Commit | Commands | Notes |
|---|---|---|---|
| 1 | Files group | `grep head tail wc cp mv find rmdir sort uniq man` | New in `VirtualFS`: `rmdir`, `copy`, `move`, `walk`. `help` is now grouped. |
| 2 | Tools group | `calc dice rev banner cal uptime uname` | `calc` uses its own tokenizer and recursive-descent parser. Output lines can set their own part separator (`sep`), so the calendar columns line up. |
| 3 | Hotel group | `joke weather elevator roomservice map radio postcard tip` | Counters live in `state`. The 5th tip writes `/hotel/lobby/.bellhop_whisper`. |
| 4 | Effects group | `matrix rain sound crt` | The shell returns `effect`; `terminal.js` draws on a `<canvas>`, makes sound with Web Audio, and turns CRT off with `[data-crt="off"]`. |
| 5 | Games group | `guess rps hangman` | Games are saved in `state`, so a page reload does not lose them. `reset` ends them but keeps the theme, sound and crt. |
| — | Docs | | Updated design.md, README, this file, and the line in prompts/README. Turned off font ligatures (see below). |

### Decisions

* **`help` groups.** The six groups are Level 1, Files, Tools, Hotel, Effects and Games.
  Their keys are `basics files tools fun effects games`. The Commands panel from step 09
  reads the same `HELP_GROUPS`, so it now shows six groups instead of three.
* **`find` skips hidden files and locked rooms.** Otherwise `find / note` would give away
  `.desk_note`, and `find / diary` would see into room 313 before the quest opens it.
* **`uniq` works like the real one.** It removes only repeated lines that stand next to each
  other, and its help text says "sort first to remove all".
* **Secrets stay out of `HELP`**, so they are not in `help` or in the panel either. That covers
  `elevator please` and the bellhop's hidden file.
* **Unknown commands.** The "Did you mean" suggestion is taken in `help` order and only from
  `HELP`, so it never suggests a secret command.

## Bugs the tests and checks found

| Found by | Problem | Fix |
|---|---|---|
| new `cp` test | The error for copying a folder read `cp: box (cp copies files only): Is a directory`. | It now reads `cp: box: Is a directory (cp copies files only)`. |
| old "Did you mean" test | After `crt` was added, the typo `cst` suggested `crt` instead of `cat`. The suggestion came from the first match in the command table. | Suggestions are now taken in `help` order, Level 1 first. |
| old Tab test | The test had a fixed list of commands starting with "c". Every new command (`cp`, `cal`, `calc`, `crt`) broke it. | The test now builds the list from the command table, and still checks the original six names. |
| a screenshot at 390px | On the `map`, the walls of the `floor3` and `floor 2` lines were one column off, although the text was right. The VT323 font draws "fl" as one ligature glyph. | `font-variant-ligatures: none` on the screen. |
| reading the code before the tests | The `313 locked` map line was 25 characters inside a 24-character box. | The line was shortened. |
| browser panel check | The "no secrets in the panel" check matched "bellhop" in the description of `tip`. That word is the character, not the secret. | The check now looks for secret command names and secret phrases. |

The tests also caught mistakes in the tests themselves. The code was right in each case:

| Test | What was wrong in the test |
|---|---|
| `find / diary` | `/diary/` also matched the message `nothing called "diary"`. |
| `cal` | It expected 15 spaces before the 1st. The right number is 16, so the 1 stands under "Fr". |
| `calc` brackets | 2 × 5000 brackets went over the old 10 000-character command limit. |
| `map` walls | `indexOf` found the inner `lobby | kitchen` wall instead of the right wall. |

Two of these show the old safeguards working: the input limit stopped the bracket test, and
the bracket-depth limit (50) works below it.

## How it was checked

* `npm.cmd test` passes 83 of 83 tests. Before this step there were 48.
  * Each command has at least one test. `calc` has 6, including `alert(1)` and a scan of `js/` for `eval` and `new Function`.
  * One test runs every `HELP` command with no arguments and with rubbish arguments.
* Headless Chrome was driven over the DevTools protocol with real keys and clicks.
  * Effects, 21 of 21 checks:
    * The canvas appears and draws.
    * A key or a click stops it, and the key that stops it is not typed.
    * Enter during an effect runs nothing.
    * The effect ends by itself after 6 s.
    * `crt off` works and survives a reload; grandma keeps her paper.
    * `sound on` makes the AudioContext.
    * The page throws no errors.
    * With reduced motion, one line of text is printed instead of the animation.
  * Commands panel, 24 of 24 checks, all 4 themes at 390px.
  * 24 new commands were run on a 390px screen. No horizontal scroll appeared and the page threw no errors.
