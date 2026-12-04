# Motifetti

**A little something for every musician.** Motifetti is a local-first browser music toolkit. Open the dashboard and select a practice tool. The six planned modules appear on the dashboard with their release status.

### Why Motifetti?

**Motifetti** is a blend of *motif* and *confetti*.

A **motif** is a recurring musical idea or visual pattern, while **confetti** represents color, creativity, and celebration.

Together, Motifetti embodies our vision of a playful collection of tools that brings musical ideas together and makes exploring, practicing, and creating music more joyful.

## Practice tools

- **Metronome.** Start playback, drag the dial vertically, type a tempo, or tap a pulse. Choose 1–16 beats per bar, a beat unit, and up to eight subdivisions. Select the Polyrhythm Practice preset for a three-against-four exercise. Choose a common meter in one tap. In 6/8, select eighth-note or dotted-quarter BPM. Use preset accent groups in 5/8 and 7/8. Use swing on even subdivisions or gap training to silence every second, third, or fifth bar. Click beat numbers to cycle their accents. Assign and preview five synthesized sounds independently for accents, normal beats and subdivisions. Space controls playback, T taps tempo and the arrow keys adjust BPM.
- **Presets.** Play a demonstration preset or save your own tempo, meter, pattern and sound settings. Use the name field and Save changes to rename or update a preset. Duplicate, delete or reorder presets in the local playlist.
- **Practice sessions.** Automator moves between start and end tempos over a duration. Warmup holds each stage for a configured number of seconds. Add an optional one- or two-bar count-in. Pause and resume from the session controls or stop from the main transport.
- **Guitar tuner.** Start tuning and grant microphone permission. Pluck one string at a time. Read the note, frequency and cents, or follow the flat/in-tune/sharp meter. Select a string manually, tune chromatically, or choose a six-string tuning. Eleven supplied tunings and a custom note list support alternate setups. A string held within the selected tolerance for 450 ms earns a checkmark. Adjust A4 from 430 to 450 Hz, switch microphones, or play a reference tone.

## Run locally

Use Node 22.12 or later and npm. From the repository root run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Microphone access requires HTTPS or localhost, a connected input and browser permission. Use a modern browser supporting ES modules, Web Audio, MediaDevices and IndexedDB. A pitch-detection fallback works without module workers.

## Build and check

```sh
npm test
npm run build
npm run preview
npx playwright install chromium
npm run test:browser
```

The production site is in `dist/`. The browser suite serves it at `/motifetti/` and captures workspace screenshots in `test-results/screenshots/`.

## GitHub Pages

Publish a release manually from a dedicated `gh-pages` branch. Copy the **contents** of `dist/`, including the hidden `.nojekyll` file, into the root of that branch and commit them. Select **Settings → Pages → Deploy from a branch → gh-pages → /(root)** and save. Keep development on your usual branch. Publish updates by committing a fresh copy of the release files to the Pages branch.

Open the HTTPS address shown in Pages settings. Check that its metronome starts, the tuner requests microphone permission after tapping Start tuning, and direct links ending in `#tuner` or `#metronome` survive a reload.

## Privacy and offline use

Microphone analysis, synthesized audio and preset storage stay on the device. Motifetti has no account, analytics, uploads or runtime CDN. Clearing site data removes saved settings and presets. After an online visit, wait for **Offline ready** in the header before going offline. Open either tool from the dashboard or add Motifetti to your Home Screen. On iPhone and iPad, use Safari’s Share menu and **Add to Home Screen**. On browsers that expose installation, use the browser’s install menu. Keep microphone permission enabled for tuning. Updates become active after all tabs and installed windows from the previous release close.

## Project guide

| Location | Responsibility |
|---|---|
| `src/app`, `src/art`, `src/styles` | Navigation, dashboard, original illustrations and shared styles |
| `src/core/audio.js` | Gesture-unlocked shared audio context |
| `src/modules/metronome` | Transport, synthesis, rhythm, presets and practice |
| `src/modules/tuner` | Capture, pitch worker, tuning calculations and display |
| `src/music/model`, `src/formats` | Versioned score foundation and adapter discovery |
| `tests` | Local unit and browser checks |

Read the [architecture](docs/ARCHITECTURE.md), [audio implementation](docs/AUDIO_ENGINE.md), [roadmap](docs/ROADMAP.md), [compatibility matrix](docs/FORMAT_COMPATIBILITY.md) and [third-party notices](docs/THIRD_PARTY_NOTICES.md).

### Dependency-free static build

The ES modules also run directly from a static host. When npm installation is unavailable, create an equivalent unbundled distribution from the project root:

```sh
npm run build:static
```

Serve that directory over HTTPS or localhost.

### Sheet Music

Open **Sheet Music** to start a score or choose **Open example** for a pickup, dotted note, cross-bar tie and chord. Use the right-hand note-entry controls, click a staff position, or focus the score and press A–G. The score, linear, piano-roll and note-data views share selection and edits through the inspector. Use **Save** or **Download** to keep a portable native project file. Print uses the score view. Shift-click within a measure and voice to select a range for cut, copy, transpose or moving. Use **Layout and measure markings** for key changes, rehearsal marks, barlines, system and page breaks, margins, and paper size. **Part and mixer** provides group levels, echo and low-pass routes, transposition, tuning and capo. The renderer draws the score in SVG and uses its bundled Bravura font for music symbols.

### Score interchange

Import and export MusicXML, compressed MusicXML and MIDI types 0 and 1 from the Sheet Music workspace. Supported Overture 5 OVEX scores open directly. Convert legacy OVE/SCW through Overture or MuseScore first. See [the format guide](docs/INTERCHANGE.md) for supported features, caveats and the local conversion command.

### Guitar Tabs

Open **Guitar Tabs** and select a string in the tab. Enter a fret and choose **Set fret** to update that event or add a chord tone. Choose **Add next note** to insert another event with the selected rhythm. Use **Assign fingerings** to give existing staff notes a playable string assignment.

Add standard, drop D or DADGAD guitar, 7- and 8-string guitar, or 4-, 5- and 6-string bass. Custom open pitches and capo are under **Part and mixer**. Retuning in the tab view keeps fret positions and updates pitches. Changing tuning in staff view keeps written pitches if all fingerings remain playable.

Switch **View** between Tablature and Score to see the same edits. Both workspaces share the saved score library, accompaniment, playback controls, native files and supported interchange formats. [Guitar Tabs release notes](docs/V3-RELEASE.md)

### Guitar Pro files

Import GP3 through GP8 in Guitar Tabs or Sheet Music. Choose **Guitar Pro 7+ (.gp)** to download an edited score, or **Download original data** to retrieve the imported file. [Guitar Pro compatibility and verification](docs/V3.1-GUITAR-PRO.md)

### Guitar techniques and sounds

In **Guitar Tabs**, select an occupied fret and open **Guitar techniques**. Edit articulations for that string or change the stroke, picking, and envelope for the whole event. Choose a steel-string acoustic, clean electric, overdriven electric, or bass sound per part. [Technique and playback guide](docs/V3.2-GUITAR-TECHNIQUES.md)
