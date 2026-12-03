# Architecture

The browser loads a static HTML shell. A small registry in `src/app/app.js` supplies dashboard cards and lazy workspace imports. Hash navigation works on static hosts, including repository subpaths. Each workspace mounts into the shared main element and returns a cleanup function. A navigation revision guards against out-of-order module loads.

A user gesture unlocks one shared AudioContext. Each workspace owns its sources and transport state. The metronome schedules synthesized pulses on the audio timeline. The tuner analyzes microphone samples without routing microphone input to the speakers. Its reference oscillator uses the same context. See [audio implementation](AUDIO_ENGINE.md).

Lightweight settings use browser preferences. Preset collections use IndexedDB. Browser origin and profile determine which local data is available. A future project store will need explicit schema migrations and local backup/export before it holds scores.

The score foundation in `src/music/model` versions each document and represents durations as reduced integer fractions of a whole note. Layout and source extensions have separate fields. V2 should represent pitches with spelling and octave, use stable event IDs across views, and attach tab techniques to note events. Rendering and undoable editor commands will consume those semantics.

The format registry in `src/formats` detects registered importers using their file probes and lists exporters. No adapters ship in V1. Each future adapter will map between its source structure and the canonical score, returning feature-level diagnostics, source extensions and a loss report before export.

Vanilla modules keep V1 free of runtime package dependencies. Vite packages local assets and the pitch worker. Playwright exercises the production application. The service worker precaches versioned build assets. The notation preview is bundled into the same offline release. The canonical score, engraving, project storage and audio timeline live in separate modules.
