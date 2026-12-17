# Don't Think Alike

**Beda itu menang.** Think of something you’d find in a fridge. If two friends answer *telur* and *egg*, they both get zero. If you’re the only one who says *tempe*, you score.

[Download the game (ZIP)](https://github.com/mhmmdrifat/dont-think-alike/archive/refs/heads/main.zip) · [Run multiplayer](#run-multiplayer) · [Host your own game](VPS.md)

For a quick game, unzip the download and open `play.html` in your browser. Pass one device around. No installation or internet connection is needed after downloading.

<p align="center">
  <img src="docs/screenshots/home.png" width="30%" alt="Indonesian and English start screen with two jellyfish beneath a lighthouse">
  <img src="docs/screenshots/setup.png" width="30%" alt="Room setup with four topics and twelve sea creatures to choose from">
  <img src="docs/screenshots/reveal.png" width="30%" alt="Two players match and score zero while the only unique answer earns 150 points">
</p>

## Play with friends

| Mode | Players | How to start |
| --- | --- | --- |
| Multiplayer | 2–10 | Create a room and share its QR code or four-letter code. Everyone plays on their own device. |
| Pass and play | 2–10 | Choose **Main bergantian · 1 HP** or **Pass & play · one phone**. Once the cards load, you can play offline until you refresh. |
| Offline demo | 2–6 | Open [play.html](play.html) from the extracted folder. This smaller English edition uses simple matching. |

The full game has **146 questions in Indonesian and English** across daily life, trivia, geography and K-pop. Pick a topic and a sea creature. Each round gives you ten seconds to type an answer. Everyone sees the answers together at the reveal. After five rounds, the highest score wins.

A valid unique answer earns **100 points**. Add 50 if yours is the only unique answer, and another 50 when you first reach three unique answers in a row. Both bonuses can land on the same turn. Matches, timeouts and unverified answers score zero.

## Run multiplayer

Install Node.js 22.12 or newer and npm. No API key or database is required.

```sh
git clone https://github.com/mhmmdrifat/dont-think-alike.git
cd dont-think-alike
npm ci --ignore-scripts
HOST=127.0.0.1 npm start
```

Open [the game](http://127.0.0.1:3000) in two browser tabs. Create a room in one tab and enter the code in the other. The language switch is on the home screen.

To play across phones on trusted Wi-Fi, start the server with `HOST=0.0.0.0 npm start`. Open the host computer’s LAN address on port 3000 before sharing the QR code. On macOS, [Play on Wi-Fi.command](Play%20on%20Wi-Fi.command) starts a local game on port 3141 and prints the address. Local HTTP traffic is unencrypted.

## How it works

- [server.js](server.js) runs a Node.js HTTP server and Socket.IO rooms. The server owns the clock, hidden submissions, reconnects and multiplayer scores. Rooms live in memory and disappear on restart.
- [catalog.js](catalog.js) builds a dictionary for each question. [round.js](round.js) checks spelling, groups equivalent answers and awards points. A suggested correction needs the player’s confirmation before time runs out.
- [pass.js](pass.js) shares those scoring rules with one-phone play. The browser downloads five cards per topic and handles the handoffs locally.
- [sound.js](sound.js) generates the music and effects with the Web Audio API. The reveal animation respects reduced motion.

The dictionary can miss creative answers. For unfamiliar answers, a host can opt into [on-device or server-side judging](VPS.md#optional-answer-checks). The offline demo never calls an AI service.

## Test

```sh
npm test
npm run test:browser
```

The first command checks scoring, questions, rooms and audio. The second uses Playwright with Chrome to play through multiplayer and offline rounds. Set `CHROME_PATH` to your Chrome executable if it is outside the default macOS location. Browser screenshots go to `.runs/browser/`.

## Credits

The [VT323 typeface](OFL.txt) is distributed under the SIL Open Font License 1.1.
