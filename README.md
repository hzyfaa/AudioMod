<p align="center">
  <img src="docs/store/icon-128.png" width="88" height="88" alt="">
</p>

<h1 align="center">AudioMod</h1>

<p align="center">
  Slow a song down, add reverb, or fine-tune the mix as it plays.
  <br>
  <a href="https://audio-mod.vercel.app"><strong>Open the web player</strong></a> ·
  <a href="#chrome-extension">Install the Chrome extension</a> ·
  <a href="https://audio-mod.vercel.app/privacy">Privacy policy</a>
</p>

<p align="center">
  <img src="docs/store/screenshot-1-speed-reverb.png" width="720" alt="AudioMod’s Chrome popup with speed set to 0.85× and reverb to 35%">
</p>

Use the same four controls on local files and browser tabs.

- **Speed** ranges from 0.5× to 2×. Slowing down lowers the pitch, and speeding up raises it.
- **Reverb** adds a sense of space, from a subtle echo to a long tail.
- **[Equalizer](docs/store/screenshot-2-equalizer.png)** lets you boost or cut each of six bands by up to 12 dB.
- **[Volume](docs/store/screenshot-3-volume.png)** ranges from 0% to 200%, with 100% keeping the original level.

## Web player

[Open AudioMod](https://audio-mod.vercel.app), select **Choose an audio file**, then press **Play**. For a slower, more spacious sound, try **0.85× speed** and **35% reverb**.

Files up to 200 MB play directly on your device. AudioMod never uploads them. The website uses Vercel Web Analytics to count page views.

## Chrome extension

Each tab has its own settings. Slow down a song in one tab while a video in another plays at its original speed. The extension processes audio locally, makes no network requests and saves no recordings or settings.

The Chrome Web Store listing is coming soon. You can load the extension directly in **Chrome 116 or later** without installing Node.js.

1. Clone this repository or download and extract the source ZIP.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the [`extension/`](extension/) folder containing `manifest.json`.
4. Play audio in a tab, open AudioMod from the toolbar and press the orb.

Speed applies to every supported player in that tab, including players that start later. Press the orb again to stop and restore each player's original speed.

### Limitations

- Chrome's internal pages and the Chrome Web Store block the extension.
- Some live streams, and players embedded from other sites, keep their own speed. Reverb, equalizer and volume still apply.
- Reloading the page resets speed.

## Development

Use Node.js 22 (see [`.nvmrc`](.nvmrc)). If you use nvm, run `nvm use` in the project folder. The packaging tests also need `zip` and `unzip` on your PATH.

```sh
git clone https://github.com/hzyfaa/AudioMod.git
cd AudioMod
npm ci
npm run dev
```

Open the local URL printed by Vite. The React player lives in [`src/`](src/). It shares the audio effects, EQ curve and orb with the plain JavaScript extension in [`extension/`](extension/). The adjacent `.d.ts` files provide types for the website.

| Command | Result |
| --- | --- |
| `npm test` | Run the website, extension and packaging tests |
| `npm run test:watch` | Rerun affected tests as you edit |
| `npm run lint` | Check source, scripts and tests with ESLint |
| `npm run build` | Type-check the project and build the website into `dist/` |
| `npm run package:extension` | Build `release/audiomod-<version>.zip` using the [manifest version](extension/manifest.json) |

### Test in Chrome

The automated tests mock Chrome and Web Audio. For a playback check, open the [test pages](test-pages/) on the Vite development server. Both the website build and the extension ZIP exclude these pages.

**Multiple tabs and players** (`/test-pages/media-fixture.html`)

1. Open the page in two tabs. Start AudioMod in each and set different speeds.
2. In one tab, click **Load next track** and **Replace this player**. Check that both speed readouts still match that tab's setting.
3. Stop AudioMod in that tab. Its players should return to 1× while the other tab keeps its speed.

**Live and embedded audio** (`/test-pages/edge-cases.html`)

Change speed and check that only the normal player follows it. The page also includes a live stream and loads `frame-player.html` from a different origin.

### Package the extension

Update the [packaging script](scripts/packageExtension.js) when adding or removing runtime files. Run `npm run package:extension`, extract the ZIP into a fresh folder and load that folder unpacked for the final Chrome checks. [Store artwork](docs/store/) is separate from the upload ZIP.

## Credits

AudioMod uses [Inter](https://github.com/rsms/inter) by the Inter Project Authors under the [SIL Open Font License](extension/fonts/Inter-LICENSE.txt).
