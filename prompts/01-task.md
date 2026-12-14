# 01 — Task and design

**Tool:** Claude (claude.ai)

## Prompt

> Проект: «Собери свой терминал»
> Главное правило сразу: терминал работает в виртуальной файловой системе (объект в памяти),
> а не выполняет настоящие команды. […]
> Уровень 1. База: терминал в браузере с виртуальными папками и файлами. Минимум команд:
> help, ls, cd, pwd, cat, mkdir, touch, echo, clear, history. Стрелка вверх возвращает прошлую команду.
> Уровень 2. Характер: свои команды (fortune, cowsay, hack, coffee); тема и анимация загрузки;
> пасхалки и секретные файлы; мини-игра внутри терминала, например текстовый квест,
> где cd и cat нужны для прохождения.
> Процесс: сначала design.md; лог промптов в /prompts; минимум 5 тестов на разбор команд
> (кавычки, пустой ввод, лишние пробелы); коммиты по шагам.
> Ловушки: XSS через echo, cd ../../.. выше корня, cd в файл, cat несуществующего файла,
> echo "hello world" режется по пробелам, дубли и пустые команды в истории, потеря истории при обновлении.

Answer to the clarifying question "what do you need?": *make it as a student* (the whole project).

## Result

* `design.md`: architecture, parsing table, path rules and error messages, command list,
  theme (abandoned 1926 hotel computer "MERIDIAN-26"), quest "Room 313", history rules, test plan.
* Decision: no ES modules and no build step, so the page works by double-clicking `index.html`
  and the same files run in Node for tests.
