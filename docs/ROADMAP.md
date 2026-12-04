# Roadmap and release gates

| Milestone | Deliverable and acceptance gate | Dependency or risk |
|---|---|---|
| V1 | Metronome and tuner. Verify timing, synthetic pitch accuracy, persistence, keyboard and touch controls and device lifecycle. | Background throttling, noisy microphone signals and device permissions |
| V1.1 | Installable offline app. Reopen both tools offline after installation and safely upgrade cached assets. | HTTPS, service worker lifecycle, private files excluded |
| V2 | Editable score with undo, engraving, synchronized score and linear views, playback and print. | Extend exact-time model and validate dense polyphonic scores |
| V2.1 | MusicXML 4.0 and SMF 0/1 import/export with documented semantic round trips. | Official schemas, source extensions and diverse fixtures |
| V2.2 | OVE/OVEX research and a verified adapter where feasible. | Documented structures, lawful samples and producer verification |
| V3 | Editable multi-instrument tablature synchronized with notation. | Model strings, capo and positions; evaluate alphaTab and attribution |
| V3.1 | Version-specific Guitar Pro interchange and playback. | Compare real fixture semantics after export and re-import |
| V3.2 | Editable guitar techniques and instrument sounds. | Validate rendered techniques and audible playback |
| V4 | MIDI clips, piano roll, automation, recording and SMF exchange. | Validate hardware timing and device behavior in the field |
| V5 | Audio clips, multitrack mixing, ordered effects and audio export. | Memory limits and offline render consistency |
| V6 | Theory, fretboard and ear/rhythm training. | Validate exercise generation and grading |
| V7 | Analysis, transcription, recognition and optional collaboration. | Benchmark each task, preserve local-only operation |

Motifetti Studio ships an audio and MIDI arrangement, microphone overdubbing, region edits, five reorderable insert effects and stereo WAV mixdown. Practice Room includes a chord and scale explorer, a fretboard and three graded exercises. Studio analysis currently estimates tempo and melody-based key, transcribes monophonic audio, and synchronizes local reference video. Optical score recognition, polyphonic transcription, chord recognition from recordings and collaborative editing remain open. Broader interchange ratings and hardware acceptance still require verified fixtures and physical-device trials.

Review model, storage and compatibility contracts before starting each milestone. Real-device timing and microphone trials are release gates across desktop and mobile browsers.
