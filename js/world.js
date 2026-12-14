/* MERIDIAN-26 — the starting world: the abandoned Grand Meridian Hotel.
   Only data (folders and texts). The quest code is in the kitchen recipe. */
(function (root) {
  "use strict";
  const { dir, file } = typeof module !== "undefined" && module.exports ? require("./fs.js") : root.VFS;

  const QUEST_CODE = "472";

  function createWorld() {
    return dir({
      home: dir({
        guest: dir({
          "readme.txt": file(
`Welcome, guest.

This is MERIDIAN-26, the booking computer of the Grand Meridian Hotel.
The hotel closed in 1926. The computer, somehow, did not.

Start here:
  help          what you can type
  ls            look around this folder
  cd /hotel     go to the hotel
  quest         the story of room 313

Everything here is pretend: the files live only in this browser tab.`),
          "todo.txt": file(
`- find out why room 313 is still "occupied"
- do NOT go to the basement after midnight
- tip the bellhop`),
          ".secret": file(
`You found a hidden file!

Files whose names start with a dot are hidden. "ls" does not show them,
"ls -a" does. The hotel has more of these. The night porter loved them.`),
        }),
      }),
      hotel: dir({
        lobby: dir({
          "welcome.txt": file(
`GRAND MERIDIAN HOTEL  ·  est. 1899
"Every guest checks out eventually."

Floors: lobby, kitchen, floor3, basement.
Reception is open all night. The night porter is always on duty.`),
          "guestbook.txt": file(
`GUEST BOOK — OCTOBER 1926

 9 Oct   Mr & Mrs Albright    room 204   checked out 11 Oct
11 Oct   Prof. H. Okafor      room 118   checked out 12 Oct
13 Oct   Miss E. Vance        room 313   ...

The last line has no check-out date. The ink is still wet.`),
          ".desk_note": file(
`(a note, half hidden under the reception bell)

  The master code for the upper floors is NOT kept at the desk.
  I put it where nobody looks: in the kitchen, with the recipes.
  I always read a recipe like a lock: only the numbers, top to bottom.
                                                   — the night porter`),
        }),
        kitchen: dir({
          "menu_1926.txt": file(
`TONIGHT'S MENU
  Cream of mushroom soup
  Roast duck with cherries
  The porter's lemon cake (ask the porter)`),
          "recipes.txt": file(
`THE NIGHT PORTER'S LEMON CAKE

  4 eggs, at room temperature
  7 spoons of sugar
  2 lemons, juice and zest
  flour, as much as the batter asks for
  a pinch of salt and a pinch of patience

Bake until the hall clock strikes. Serve to whoever is still awake.`),
        }),
        floor3: dir({
          room311: dir({
            "note.txt": file("Do not disturb. (Someone is snoring very loudly. It is 1926 in here.)"),
          }),
          room312: dir({}),
          room313: dir({
            "diary.txt": file(
`THE DIARY OF E. VANCE — 13 October 1926

I came to the Grand Meridian to finish my novel and found that the hotel
was finishing me instead. Every night the porter asks: "Checking out?"
and every night I say: "Not yet. One more chapter."

If you are reading this, you found the code. That means you read the
guest book, you looked for what was hidden, and you followed the numbers.
You would have made a fine detective. Or a fine porter.

The last chapter is yours. Type:  checkout`),
            "key.txt": file("A heavy brass key. The tag says: 313. It is warm, as if someone just held it."),
          }, { locked: QUEST_CODE }),
        }),
        basement: dir({
          "boiler.log": file(
`02:13  boiler ok
02:14  boiler ok
02:15  boiler ok
02:16  someone is humming down here
02:17  boiler ok`),
          ".ghost": file(
`        .-.
       (o o)   boo.
       | O \\
        \\   \\
         \`~~~'

You found the basement ghost. It only wanted someone to read its file.`),
        }),
      }),
      etc: dir({
        motd: file("Message of the day: the elevator is out of order since 1926."),
        "hotel.conf": file(
`# Grand Meridian configuration
lights=dim
guests=1
checkout_time=never
real_commands=false   # this terminal never runs real commands`),
      }),
    });
  }

  const api = { createWorld, QUEST_CODE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.World = api;
})(this);
