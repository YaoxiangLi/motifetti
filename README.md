# Motifetti

**A little something for every musician.** Motifetti is a local-first browser music toolkit. Open the dashboard to practice, write sheet music and guitar tabs, or compose in Motifetti Studio.

### Why Motifetti?

**Motifetti** is a blend of *motif* and *confetti*.

A **motif** is a recurring musical idea or visual pattern, while **confetti** represents color, creativity, and celebration.

Together, Motifetti embodies our vision of a playful collection of tools that brings musical ideas together and makes exploring, practicing, and creating music more joyful.

## Practice tools

- **Metronome.** Start playback, drag the dial vertically, type a tempo, or tap a pulse. Choose 1–16 beats per bar, a beat unit, and up to eight subdivisions. Select the Polyrhythm Practice preset for a three-against-four exercise. Choose a common meter in one tap. In 6/8, select eighth-note or dotted-quarter BPM. Use preset accent groups in 5/8 and 7/8. Use swing on even subdivisions or gap training to silence every second, third, or fifth bar. Click beat numbers to cycle their accents. Assign and preview five synthesized sounds independently for accents, normal beats and subdivisions. Space controls playback, T taps tempo and the arrow keys adjust BPM.
- **Presets.** Play a demonstration preset or save your own tempo, meter, pattern and sound settings. Use the name field and Save changes to rename or update a preset. Duplicate, delete or reorder presets in the local playlist.
- **Practice sessions.** Automator moves between start and end tempos over a duration. Warmup holds each stage for a configured number of seconds. Add an optional one- or two-bar count-in. Pause and resume from the session controls or stop from the main transport.
- **Guitar tuner.** Start tuning and grant microphone permission. Pluck one string at a time. Read the note, frequency and cents, or follow the flat/in-tune/sharp meter. Select a string manually, tune chromatically, or choose a six-string tuning. Eleven supplied tunings and a custom note list support alternate setups. A string held within the selected tolerance for 450 ms earns a checkmark. Adjust A4 from 430 to 450 Hz, switch microphones, or play a reference tone.

## LilyPond in Sheet Music

Open **Sheet Music → Edit LilyPond** to write source, or choose **Import score** and select a `.ly` file. **Apply to score** displays the result in the visual editor. **Play source** applies the draft and plays it with Motifetti’s instruments. Use **Save** to keep the editable score and its source in the local library, or **Download .ly** to save the text as a file. The library’s **Download original data** preserves the original imported text.

Visual edits regenerate LilyPond from the supported score data. Motifetti keeps the exact applied text, including comments and user-defined music variables, until the visual score changes. Unsupported commands show a diagnostic, and the editor keeps the last valid score. See the [compatibility matrix](docs/FORMAT_COMPATIBILITY.md) for the supported subset and [LilyPond’s note entry reference](https://lilypond.org/doc/v2.24/Documentation/notation/writing-pitches) for syntax.

## Built-in music

Choose **Built-in music** and select an illustrated song card in Guitar Tabs, Sheet Music, or Motifetti Studio. Each selection opens an editable copy. Save it locally to keep your arrangement. The featured record on the dashboard opens the mountain accompaniment directly in Studio.

- **I Love the Mountains** is a sing-along backing in C at 104 BPM. Press Play and listen for four beats of guitar. Start singing on bar 2, repeat on bars 10 and 18, and land on the final chord at bar 26. Studio gives the guitar, upright bass, and shaker independent mixer controls. The score and tab show the guitar accompaniment and chord changes.
- **Twinkle, Twinkle, Little Star** and **Frère Jacques** include a playable guitar melody and a separate fingerpicked accompaniment. In Studio, mute **Melody guide** when the singers are ready to carry the tune.
- **Mary Had a Little Lamb**, **London Bridge Is Falling Down**, **Ode to Joy**, **Hot Cross Buns**, **Lightly Row**, and **Old MacDonald Had a Farm** have two to four verses, each with a two-bar guitar introduction before the first verse and a two-bar ending. The Studio melody guides include flute, clarinet, piano, marimba, vibraphone, and accordion.

Search by title or browse the song cards for tempo, length, and verse count. Studio’s section buttons above the timeline stop playback at the chosen cue and turn off looping. Press **Play** to rehearse from there. Each track has independent mute, solo, volume, and pan controls.

The guitar parts, bass line, and percussion were arranged for Motifetti. The camp song uses the C–Am–Dm–G7 changes printed in the [camp songbook](https://www.churchofjesuschrist.org/music/bc/music/pdf/camp-songs/I-Love-the-Mountains.pdf). All nine arrangements are bundled with the app for offline use.

![Built-in music library](docs/screenshots/music-library.webp)

### 思念 · Studio

[Open 思念 in Studio](https://yaoxiangli.github.io/motifetti/#studio?piece=sinian). The four-bar guitar and piano intro leads into the first vocal entry at bar 5. The second pass begins at bar 52. Use the section buttons to rehearse or mute 长笛副旋律 to remove the flute responses. This original backing follows the F major, 4/4, 108 BPM setting of the song by 谷建芬 and 乔羽, performed by 毛阿敏. [Score reference by 亮戈](https://www.cangqiang.com.cn/bofang/138094.html)

### 歌词跟唱

Studio 曲库的十首歌均自带逐句时间点，播放栏下方直接显示当前句和下一句。轻点歌词进入大字跟唱。《思念》和 I Love the Mountains 采用 Motifetti 原创跟唱词，其余曲目使用传统或古典歌词。要更换歌词可进入编辑，导入 LRC 或逐行粘贴。《思念》还可导入参考谱保存的 HTML 网页，或粘贴保留两个编号的“歌词段落”。时间点按本版伴奏估算。点击某句可跳到该句，播放时点「标记第几句」可调整起唱时间。「保存工程」保存在本机，跨设备使用「导出 LRC」。网页文件在本机读取。

## Motifetti Studio

Open **Motifetti Studio** to arrange audio and MIDI on one timeline. Start with the eight-bar *Night train* session or create a project. Drag a region to move it, or select it to edit its start beat. **Record audio** captures a microphone take alongside a non-looping arrangement. **Finish take** adds its waveform to the timeline. Audio regions support trimming, splitting, fades, normalization, mute, solo, volume, pan and ordered effects. **Export WAV** renders a stereo mix. Local project saves include audio sources.

In **Sheet Music** or **Guitar Tabs**, choose **File & library → Open in Studio** to start a project with the rendered score as a backing track. Both workspaces offer SVG, PNG and stereo WAV exports. **Edit notation** keeps the same SoundFont player as the engraved reader.

**Add phrase** creates an editable chord progression, bass line, melody or drum pattern. **Melody to MIDI** estimates notes from a single instrument or voice. The original audio remains in the project. **Video reference** synchronizes a local video with the playhead for the current session.

Open **Practice Room** to explore chords, inversions and scales on a playable fretboard, change tuning or capo, and practice interval recognition, chord quality and rhythm imitation. Exercise results stay on this device.

Add tracks and clips, then draw notes on the piano roll. Drag a note to move it, drag its right edge to resize it, or edit pitch, position, length and velocity in the inspector. Shift-click to select multiple notes. Choose a snap value, set loop boundaries, add tempo and meter changes, or process the selected notes with quantization, transposition, velocity scaling, humanization, an arpeggio or chord generation.

Use the on-screen piano or the keyboard row **A W S E D F T G Y H U J** on any supported browser. To use an external keyboard or instrument, open **MIDI devices & recording**, connect devices and choose an input or output. Select real-time recording for held note lengths and controller capture, or step entry to advance one grid division per note. Input follows the active track’s channel. The MIDI automation panel edits control changes, pitch bends and program changes.

Save locally or export a versioned project for backup. MIDI Formats 0 and 1 are available for exchange. Project files preserve clip boundaries and mixer settings. Mobile users can scroll the piano roll independently, and all note edits are also available through the inspector.

![Motifetti Studio desktop workspace](docs/screenshots/midi-studio.webp)

[Motifetti Studio on a phone](docs/screenshots/midi-studio-phone.webp)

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

Open the HTTPS address shown in Pages settings. Check that its metronome starts, the tuner requests microphone permission after tapping Start tuning, and direct links ending in `#tuner`, `#metronome` or `#midi` survive a reload.

## Privacy and offline use

Microphone analysis, synthesized audio and preset storage stay on the device. Motifetti has no account, analytics, uploads or runtime CDN. Clearing site data removes saved settings and presets. After an online visit, wait for **Offline ready** in the header before going offline. Open either tool from the dashboard or add Motifetti to your Home Screen. On iPhone and iPad, use Safari’s Share menu and **Add to Home Screen**. On browsers that expose installation, use the browser’s install menu. Keep microphone permission enabled for tuning. Updates become active after all tabs and installed windows from the previous release close.

## Project guide

| Location | Responsibility |
|---|---|
| `src/app`, `src/art`, `src/styles` | Navigation, dashboard, original illustrations and shared styles |
| `src/core/audio.js` | Gesture-unlocked shared audio context |
| `src/modules/metronome` | Transport, synthesis, rhythm, presets and practice |
| `src/modules/tuner` | Capture, pitch worker, tuning calculations and display |
| `src/modules/midi` | Clip editing, recording, automation and MIDI playback |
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

Open **Sheet Music** to read and play the example. Choose **New** for a blank score or **Edit notation** to change the current piece. Use the right-hand note-entry controls, click a staff position, or focus the score and press A–G. The score, linear, piano-roll and note-data views share selection and edits through the inspector. Use **Save** or **Download** to keep a portable native project file. Print uses the score view. Shift-click within a measure and voice to select a range for cut, copy, transpose or moving. Use **Layout and measure markings** for key changes, rehearsal marks, barlines, system and page breaks, margins, and paper size. **Part and mixer** provides group levels, echo and low-pass routes, transposition, tuning and capo. The renderer draws the score in SVG and uses its bundled Bravura font for music symbols.

### Score interchange

Import and export MusicXML, compressed MusicXML and MIDI types 0 and 1 from the Sheet Music workspace. Supported Overture 5 OVEX scores open directly. Convert legacy OVE/SCW through Overture or MuseScore first. See [the format guide](docs/INTERCHANGE.md) for supported features, caveats and the local conversion command.

### Guitar Tabs

Open **Guitar Tabs**, choose **Edit notation**, and select a string in the tab. Enter a fret and choose **Set fret** to update that event or add a chord tone. Choose **Add next note** to insert another event with the selected rhythm. Use **Assign fingerings** to give existing staff notes a playable string assignment.

Add standard, drop D or DADGAD guitar, 7- and 8-string guitar, or 4-, 5- and 6-string bass. Custom open pitches and capo are under **Part and mixer**. Retuning in the tab view keeps fret positions and updates pitches. Changing tuning in staff view keeps written pitches if all fingerings remain playable.

Use the rhythm palette to change the selected note’s duration. Switch with **Score**, **Tab**, and **Score + tab** above the page. Measures share each system and wrap with the available width. In the combined view, staff notes and fret numbers share the same horizontal position. Use **View options** for zoom, track visibility and alternate views. Opened scores use alphaTab engraving. **Edit notation** switches to the fret-editing surface, and **Engraved view** switches back. Guitar playback uses locally bundled nylon, steel-string, electric and bass samples. Click a track or measure in **Arrangement** to navigate, and use **M** or **S** for mute or solo. The toolbar can collapse **Edit tools**, **Inspector**, and **Arrangement** for more room. Use **File & library** for saved scores and format downloads. Choose **Use current score as example** to make **Open example** load a score from your device. **Restore built-in example** switches back. Both workspaces share the score library, playback, native files and supported interchange formats. [Guitar Tabs release notes](docs/V3-RELEASE.md)

### Guitar Pro files

Import GP3 through GP8 in Guitar Tabs or Sheet Music. Choose **Guitar Pro 7+ (.gp)** under **File & library** in Guitar Tabs to download an edited score, or **Download original data** to retrieve the imported file. [Guitar Pro compatibility and verification](docs/V3.1-GUITAR-PRO.md)

### Guitar techniques and sounds

In **Guitar Tabs**, select an occupied fret and open **Guitar techniques** in the inspector. Edit articulations for that string or change the stroke, picking, and envelope for the whole event. Choose a steel-string acoustic, clean electric, overdriven electric, or bass sound per part. [Technique and playback guide](docs/V3.2-GUITAR-TECHNIQUES.md)

Guitar Tabs opens an eight-bar nylon-guitar study in Score + tab. Its engraved player uses alphaTab and a bundled General MIDI SoundFont for articulation, instrument changes and beat-following playback. Import a GP file and choose **File & library → Use current score as example** to open your own piece on subsequent visits. **Edit notation** opens the fret editor.
