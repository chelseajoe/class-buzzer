# Class Buzzer

A phone buzzer for classroom games (like Money Jeopardy). Each team joins on one phone with a team name. The teacher’s screen shows who buzzed first, second, third… with the time difference.

It uses the same Firebase project as Fool the Table (`config.js`), so there’s no new setup.

## Put it on GitHub Pages
1. Make a new public repository, for example `class-buzzer`.
2. Upload all the files in this folder (`index.html`, `buzz.js`, `host.html`, `host.js`, `shared.js`, `config.js`, `style.css`, `README.md`).
3. Settings → Pages → Deploy from a branch → `main` / root → Save.
4. Teacher: open `https://YOUR-USERNAME.github.io/class-buzzer/host.html`
   Students: scan the QR code on the teacher screen (or go to the same address without `host.html`).

## In class
1. Teacher: **Create a room**. A 4-number code and a QR code appear.
2. One phone per team: join with the code and a team name.
3. Read the question, then tap **Open buzzers**. Phones can’t buzz while locked, so nobody can buzz early.
4. The first team to buzz appears big on the screen, with a beep. The others are listed with how much later they buzzed (+0.42s).
5. Tap **Next question** to clear the buzzes and lock again.

## Sounds
The teacher screen plays a buzzer “beep” for the first buzz and a small “blip” for every other buzz. Turn each one on or off with the two sound buttons under the results (your choice is remembered). Tap anywhere on the page once before class so the browser allows sound.

## Notes
- The buzz time is recorded by Firebase’s server clock, so a slow phone can’t cheat by having the wrong time.
- It needs internet (Wi-Fi or mobile data).
- Try it without internet: add `?test` to the address and open the teacher page and phone page in two tabs of the same browser.
