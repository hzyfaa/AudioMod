# AudioMod
Customize how your music sounds: speed, reverb, equalizer and volume. AudioMod is a web player for your own audio files and a Chrome extension for what plays in your browser.

## Live Demo
🔗 [Try it on Vercel](https://audio-mod.vercel.app)

## Features
- Playback speed control
- Reverb
- Volume (0–200%, the same as the extension)
- 6-band parametric equalizer

## Run locally
1. Clone repo
   ```
   git clone https://github.com/hzyfaa/AudioMod
   cd AudioMod
   ```
2. Install packages (Node 22, see `.nvmrc`)
   ```
   nvm use
   npm install
   ```
3. Run
   ```
   npm run dev
   ```

## Chrome extension
The extension in `extension/` is plain JavaScript with no build step. Chrome Web Store: coming soon. Until then, load it from the source:

1. Open `chrome://extensions` (Chrome 116 or newer) and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.
3. On a tab that is playing audio, open AudioMod from the toolbar and press the orb to start it on that tab.

Each tab has its own independent session: volume, equalizer, reverb and speed apply only to that tab. Speed applies to every player in the tab, including ones that start later, and pressing the orb again stops AudioMod on that tab and restores each player's original speed.

Limitations:
- It does not run on Chrome's own pages (`chrome://`) or the Chrome Web Store.
- Speed cannot change on live streams or on players inside frames from other sites; the effects still apply.
- Reloading a page resets its speed.

[Privacy policy](public/privacy.html)

## Credits
The interface uses [Inter](https://github.com/rsms/inter) by the Inter Project Authors, under the [SIL Open Font License](extension/fonts/Inter-LICENSE.txt).

## Checks
```
npm test
npm run lint
npm run build
```
Tests cover the website and the extension with mocked browser APIs. The build covers the website only.
