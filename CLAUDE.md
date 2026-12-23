# Prompter camera

A teleprompter web app for phones. The script floats over the live camera near the lens, and the app records video at the same time. The script is never part of the recording. Target browsers: Chrome on Android, Safari on iPhone. Published with GitHub Pages from `main`, root folder, at https://promptercamera.com (`www` redirects there).

## Commands

- `npm install`, then `npx playwright install chromium` (once, for the tests)
- `npm start`: serve at http://localhost:8123
- `npm run check`: fast checks with no browser (script parses, ids exist, published files present)
- `npm test`: the checks plus an end-to-end run with a fake camera and a recorded voice, about a minute. `HEADED=1 npm test` shows the browser. Screenshots go to `test/out/`; look at them after any layout change.

Run `npm test` before calling a change to behaviour done.

## Files

- `index.html`: the whole app (styles, markup, one inline script). No build step, no framework, no bundler.
- `sw.js`: offline support. App files are network first. `vosk.js` and `model.bin` are cache first.
- `vosk.js`: vosk-browser 0.0.8, vendored. Do not edit or reformat; it is 5.8 MB, so do not read it whole.
- `model.bin`: the Vosk model vosk-model-small-en-us-0.15, a .tar.gz renamed so that hosts don't add a Content-Encoding header. 41 MB.
- `CNAME`: the custom domain for GitHub Pages. Don't delete it, or the site leaves promptercamera.com.
- `fonts/`: the script and interface fonts with their licences, so nothing loads from Google. Both apps copy this folder too.
- `privacy.html`: the privacy page, linked from About and needed by the stores. Keep it true: change it with any change to what is stored, sent or asked for.
- `support.html`: common questions and the support address. The App Store's support link.
- `scripts/icon.svg`: the icon's source. `node scripts/icons.mjs` draws the iPhone icon; Android's is `ic_foreground.xml`, the same drawing.
- `test/talk.wav`: the microphone input for the test. It reads the sample script.

- `android/`, `ios/`: thin native apps around the same files (see below).

Everything at the root is served publicly by Pages, this file included. Never commit secrets, recordings or private scripts.

## Inside the script in index.html

Sections are marked with `/* name */` comments, in this order: constants (`FONTS`, `COLS`, `ACT`, `PRE`, `SAMPLE`), numbers as they are spoken, script layout, motion, actions, look, panel, remote buttons, voice commands, follow the reader, sound, words (`asr`), camera, takes, touch. The last line boots the app.

State:

- `S`: settings, saved to localStorage key `promptercam` with `docs` (the scripts). Change settings through `set(key, value, message)`, which saves and redraws. `S.follow` is derived from `S.mode === 'words'` in `look()`; change the mode with `setMode()`.
- `W`, `E`, `T`: one entry per spoken word: normalised word, its element, its top offset. A numeral such as "140" makes several entries that share one element.
- `pos`: index of the next word to read. `y`: scroll offset in px. `measure(true)` re-lays out and keeps the reader's place.
- `mr`: the active MediaRecorder; `recOn()` tests it. `cur`: the take being recorded.

How it works:

- **One microphone stream.** `openCam()` gets camera and microphone together. `snd` feeds the same audio to the level meter, the speech detector and Vosk, while MediaRecorder records it. Don't use the browser's `SpeechRecognition`: on phones it competes with the recording for the microphone. That is why Vosk is here.
- **Choosing the microphone.** `pickMic()` runs after the camera starts and when devices change, never during a take. `S.mic` holds the chosen label (ids change on iPhones); empty is automatic, which prefers a label matching `EXTMIC`. If the chosen one is missing, automatic is used and the user is told. `*` leaves the choice to the phone. "Test all microphones" in Setup tries each one with noise reduction on and off; ask for a screenshot of it when someone reports no sound. Changing microphone replaces `stream` and the `AudioContext`.
- **Recogniser vocabulary.** `asr.grammar()` limits Vosk to the current script plus the commands. It is rebuilt when the script, call word or mode changes. A word missing from the model's dictionary can't be heard, so call words come from the tested list in `WAKE`.
- **Following.** `hear()` receives partial and final text. `align()` scores the last few heard words against a window around `pos` (40 back, 70 ahead). Going further away needs a stronger match, and going back needs the strongest, so ad-libs don't move the script.
- **Commands.** The call word is needed while scrolling or recording; between takes a bare command works. `CMD` is matched in order, so a longer phrase must come before a shorter one that it starts with ("start over" before "start").
- **Remote buttons.** Keys arrive as events. Game controllers have none, so `readPads()` reads them on every frame while one is connected. Both go through `press()` and `release()`, which handle assigning, tap and hold. Saved ids are key codes, `Game0` (shown as "Game 1") and `Axis0L`/`Axis0H` for sticks.
- **Pace modes.** `steady` (set speed), `speak` (set speed, stops in silence, any language), `words` (the default; follows the words, English only). Until the voice files are ready, `words` scrolls at the set speed.
- **Takes.** MediaRecorder emits a chunk each second, and each is written to IndexedDB (`promptercam`: stores `takes` and `chunks`) as it arrives, so a killed page loses about a second. If storage fails, chunks stay in memory and the user is told to save at once.
- **Scripts.** `docs` holds them all and `S.cur` is the one on the screen. The Script panel opens on a list, newest first: tap one to use it, or Edit. Editing a script also puts it on the screen. Deleted ones stay in `docs` as `del`.
- **Menu and panels.** `#menu` is the only set of panel buttons. It never moves: `panel()` opens above it in portrait and beside the deck in landscape.
- **Back button.** An open panel has its own history entry (`trail()`), so Back closes it. Open and close panels only through `panel()` or `home()`.
- **Recording layout.** The `rec` class on `body` (countdown included) makes the script fill the view, hides the menu and shrinks the deck. The reading line keeps its place, so eyes stay near the lens.
- **Donations.** "Support this app", under About in Setup, is a plain link to a Stripe Payment Link, also in the README. No Stripe keys or scripts belong in this repo.
- **Page hidden.** Phones cut the camera when the page is hidden, so the take is ended and saved.

## Rules

- `getUserMedia`, the service worker and sharing need https or localhost.
- iOS needs `AudioContext` and the camera to start from a tap. Keep `openCam()` reachable directly from a click handler.
- `navigator.share` must be called straight from the click, with nothing awaited first. That is why `show()` builds the File in advance.
- iPhones save to Photos through the share sheet. On Android, download is the main route, because sharing may refuse large videos.
- Keep what people have already saved working: don't rename localStorage or IndexedDB keys without converting the old data.
- If `vosk.js` or `model.bin` changes, give it a new file name and update `index.html`, `sw.js` and `scripts/check.mjs`. Phones keep the old copy under the old name.
- GitHub rejects files over 100 MB.
- Script text reaches `innerHTML` only through `esc()`.
- Touch targets are at least 44px. The controls must fit a 360px wide phone and landscape; the test checks this.
- Interface text: plain words, sentence case, and errors that say what to do next.
- A new remote action needs an entry in `ACT` (label) and `act` (function). A new voice command needs `CMD`, the list in `asr.grammar()`, and the help list in the Voice panel.
- Changing `SAMPLE` breaks the match with `test/talk.wav`. Update both, and the word positions in `test/e2e.mjs`.

## The native apps

`com.promptercamera.app`, set up like `../Folio`: a web view that loads the app's own copy of `index.html`, `vosk.js` and `model.bin`, copied at build time. Debug builds install beside the store app as `.dev`. Entries exist in App Store Connect and Play Console (created 2026-12-17). Version 1.0, build 2, was sent for review in both stores on 2026-12-19, set to release automatically once approved. The App Store version was live by 2026-12-23; Google Play was still in review. On the website, iPhone visitors see an App Store link on the start screen (`#getapp`) until they close it (`S.noapp`), and About and `support.html` link to the App Store. Add the Google Play link the same way for Android once it is live (links in `store/LISTING.md`). Never inside the apps or during a take. The app is free and will stay free: no ads, no account, nothing to buy. The developer name in both stores is CloudxLab Inc., and `privacy.html` must match it.

- Android: `cd android && ./gradlew assembleDebug`. Needs `local.properties` with `sdk.dir`. Page address: `https://appassets.androidplatform.net/assets/web/index.html`.
- iPhone: `cd ios && xcodegen generate`, then build in Xcode. Page address: `prompter://app/index.html`. `PROMPTER_TEST_JS` runs JavaScript after the page loads, with a pretend camera in the simulator.
- `native` in `index.html` is the bridge, null on the website. It saves a video in 3 MB pieces (`begin`, `chunk`, `end`). Elements with class `web` are hidden in the apps: the Stripe link is, because of the stores' payment rules.
- Android release: `./gradlew bundleRelease`. It is signed with `android/prompter-upload.jks`, using the password in `android/keystore.properties`. Both exist only on the owner's Mac and its backup. This repo is public: never commit, print or copy them into another file. Raise `versionCode` for every upload.
- `store/LISTING.md` holds the text and answers for both stores, and `scripts/store-shots.mjs` and `scripts/feature.mjs` make the pictures.
- iPhone release: `xcodebuild archive`, then `-exportArchive` with `ios/ExportOptions.plist`, both with `-allowProvisioningUpdates`. It only makes the file; change `destination` to `upload` to send it.
- To install on an iPhone: `xcodebuild -project Prompter.xcodeproj -scheme Prompter -destination "id=<UDID>" -allowProvisioningUpdates build`, then `xcrun devicectl device install app`. The phone must be unlocked to launch it.
- The owner tried the debug apps on a Pixel 10 and an iPhone SE (iPhone12,8) on 2026-12-16 and reported that they work fine. On 2026-12-17 they reported that 10-minute scripts work well too (phone not named). Nothing was said about the RT02 or external microphones in the apps.

## Testing on real phones

- Android over USB: `adb reverse tcp:8123 tcp:8123`, run `npm start`, then open http://localhost:8123 in Chrome on the phone. Localhost counts as secure, so the camera works. Debug from `chrome://inspect`.
- iPhone: use https://promptercamera.com, or an https tunnel. Debug from Safari's Develop menu on the Mac.
- A push to `main` is live in about a minute. Reload the phone while online to get it.

## Writing tests

- The `__t()` helper exists only on pages loaded through the test's route. After a reload the service worker serves the page and `__t()` is gone, so read the state from the page instead.
- `test/talk.wav` begins with silence. For a test that needs sound straight away, start a browser without the file; its fake microphone beeps.
- Controllers and microphones are simulated by replacing `navigator.getGamepads`, `enumerateDevices` and `getUserMedia` in `addInitScript`.

## Confirmed on a real phone

Reported by the owner on 2026-12-16. The website also works on an iPhone (model and features not given). These were on the website on a Pixel 10:

- Ulanzi RT02 Bluetooth remote. It is a game controller (its buttons show as "Game 1", "Game 3"), so it depends on `readPads()`. Before that existed, its buttons set off Chrome's own controls instead of reaching the app
- DJI Mic Mini. Not recorded: whether by USB receiver or Bluetooth

## Not yet verified

The automated tests use desktop Chromium with a fake camera and a synthetic voice. Still to confirm on real phones, then move to the list above:

- Vosk loads and keeps up on iPhone (memory) and on older Android phones
- H.264 MP4 output: the test browser has no H.264 encoder and records VP9
- Portrait recordings are the right way up, and the sound is in sync
- Takes much longer than 10 minutes, and 4K. `cur.parts` keeps every chunk until the take ends, so watch memory
- Remotes and external microphones on iPhone, and other models. Camera shutters usually send volume keys, which browsers may never receive
