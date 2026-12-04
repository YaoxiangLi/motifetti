# Architecture

The browser loads a static HTML shell. A small registry in `src/app/app.js` supplies dashboard cards and lazy workspace imports. Hash navigation works on static hosts, including repository subpaths. Each workspace mounts into the shared main element and returns a cleanup function. A navigation revision guards against out-of-order module loads.

A user gesture unlocks one shared AudioContext. Each workspace owns its sources and transport state. The metronome schedules synthesized pulses on the audio timeline. The tuner analyzes microphone samples without routing microphone input to the speakers. Its reference oscillator uses the same context. See [audio implementation](AUDIO_ENGINE.md).

Lightweight settings use browser preferences. Preset collections use IndexedDB. Browser origin and profile determine which local data is available. A future project store will need explicit schema migrations and local backup/export before it holds scores.

The score foundation in `src/music/model` versions each document and represents durations as reduced integer fractions of a whole note. Layout and source extensions have separate fields. V2 should represent pitches with spelling and octave, use stable event IDs across views, and attach tab techniques to note events. Rendering and undoable editor commands will consume those semantics.

The format registry in `src/formats` detects registered importers using their file probes and lists exporters. No adapters ship in V1. Each future adapter will map between its source structure and the canonical score, returning feature-level diagnostics, source extensions and a loss report before export.

Vanilla modules keep V1 free of runtime package dependencies. Vite packages local assets and the pitch worker. Playwright exercises the production application. The service worker precaches versioned build assets. The notation preview is bundled into the same offline release. The canonical score, engraving, project storage and audio timeline live in separate modules.


## MIDI Studio

The versioned sequencer project stores integer 480-PPQ ticks, separate tempo and meter maps, tracks, clips, notes and track automation. Clip notes use relative ticks so moving a clip preserves its contents. Integer ticks make editing and Standard MIDI exchange independent of display scale and playback tempo. The meter map drives the transport display. The tempo map converts ticks to and from audio time. This model holds performance data independently of the notation model and avoids interpreting performance timing as engraving semantics.

The piano roll and numeric inspector edit the same clip. The workspace mounts through the existing router and shares the notation transport and revision-aware IndexedDB library, with distinct project listings. A local project export retains editing state. The dedicated sequencer adapter in `src/formats/midi-sequence.js` uses the existing vendored MIDI parser and keeps unsupported imported events as source metadata in project files.

Built-in playback uses the shared Web Audio transport. Hardware playback schedules timestamped Web MIDI messages from the same compiled timeline using the browser’s monotonic clock, independently of audio output availability. The input router handles notes and automation on the currently selected track’s channel. Input and output are chosen explicitly after browser permission, and the workspace releases handlers and stops pending notes when closed. Computer and touchscreen note entry remains available on browsers without Web MIDI.

[Web MIDI specification](https://www.w3.org/TR/webmidi/)


## LilyPond source

The LilyPond adapter tokenizes bounded input and builds the existing versioned score model. Pitch and rhythm state stay in the adapter, and exact rational spacers preserve timing in parallel voices. The source draft stays independent of the committed score until it parses and validates. The score library stores both the canonical score and the synchronized source. Graphical edits regenerate source on demand and keep the original import accessible. The browser bundles no GNU LilyPond executable and treats input as score data without executing Scheme or fetching includes.

## Shared score playback and Studio audio

Sheet Music and Guitar Tabs share one alphaTab renderer and SoundFont player per mounted workspace. The editor keeps its editable surface while the same player supplies audio. WAV transfer renders stereo PCM from the score synthesizer, stores a Studio project in IndexedDB, and navigates to that project. Studio retains the existing MIDI project discriminator for backwards compatibility. Optional audio regions store source bytes in the project, time in seconds for source trims, and ticks for arrangement placement. Live playback and offline bounce share the same region envelope, effect chain, instrument voices and master routing.

Theory exercises can use the existing Web Audio context and pitch calculations independently of a score. Analysis of an imported audio region belongs in a worker. Its output should become an editable MIDI clip only after the musician explicitly requests transcription. Recognition of printed scores and polyphonic audio needs a separate benchmark and fixture corpus.
