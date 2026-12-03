# V2.0.0-preview.1

The Sheet Music workspace provides editable notes, rests and chords, exact written rhythm, separate pitch spellings, individual chord-tone ties, simple slurs, eight voices per part and a linked treble/bass grand-staff display. The score, linear, piano-roll and note-data views use the same selection and edit inspector. The local library supports autosave, conflict detection, saved copies and native project import/export.

The notation renderer uses SVG geometry with a bundled Bravura font. It displays accidentals, ledger lines, automatic beaming, lyrics, chord symbols and basic expression markings. Playback follows pickups, written tempo changes, simple repeats with first and second endings, and ties. It includes seek, a count-in, measure looping, master volume and per-part volume, pan, mute and solo.

Both production build paths bundle the workspace for offline use. The Chromium workflow checks keyboard entry, undo, save and reopen, playback highlighting, the piano roll, and viewport widths from 320 to 1440 pixels. A Firefox smoke test also passed opening and reopening a score offline at phone width. Firefox audio could not be verified on the headless host, and WebKit requires host libraries. The Chromium workflow saves A4 and Letter PDFs in the local test-results directory. Tuner capture tests supply a synthesized media stream to the real pitch analyser. They do not measure a physical microphone.

The score fixtures cover a 5.625-second example with a pickup and a cross-bar tie, tempo restoration in repeats, and timeline compilation for 128 parts with eight voices each. The large fixture checks model and timeline capacity. Engraving and simultaneous audio performance for large scores still need profiling.

The professional release plan still includes engraving review on real devices and printed scores, advanced page and cross-staff layout, additional score symbols and editorial operations, mixer groups and effect routing. MusicXML and MIDI interoperability remain V2.1 work. Overture native formats require verified files and belong to V2.2.
