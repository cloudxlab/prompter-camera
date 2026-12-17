# Prompter camera

A teleprompter that records. Your script floats over the phone's camera, close to the lens, and never appears in the video.

- Keeps a list of scripts; tap one to play or record it
- Follows your voice through the script, or scrolls at a set speed
- Voice commands: "record", "faster", "prompter, pause", "prompter, cut"
- Any button a Bluetooth keypad, clicker or game controller sends to the browser can be assigned to an action
- Videos, scripts and speech recognition stay on the phone

## Use it

Open the published https address in Chrome on Android or Safari on iPhone, press **Start camera**, and allow the camera and microphone. Use **Add to Home screen** to keep it like an app.

Voice follow is on by default. Voice follow and commands work in English and need a one-time 41 MB download, which begins the first time the camera starts. To avoid it, choose another option under Voice first.

## Develop

```
npm install
npx playwright install chromium
npm start        # http://localhost:8123
npm test
```

There is no build step. Pushing to `main` updates GitHub Pages. Push with git or GitHub Desktop: the website's upload page refuses files over 25 MB, and `model.bin` is 41 MB.

## Credits

Speech recognition: [vosk-browser](https://github.com/ccoreilly/vosk-browser) 0.0.8 and the [vosk-model-small-en-us-0.15](https://alphacephei.com/vosk/models) model, both Apache License 2.0.

Fonts: Atkinson Hyperlegible, Barlow Semi Condensed, Lexend and Source Serif 4, under the SIL Open Font License 1.1. The licences are in `fonts/`.

## About

Made by Sandeep Giri ([girisandeep.com](https://girisandeep.com/)).

Prompter camera is free. If it helps you, you can [support its developer](https://buy.stripe.com/14A4gAaWF4jz9yP2BP73G02). Stripe handles the payment.
