# Motifetti 2.0

The Sheet Music workspace supports creating, editing, saving, playing and printing a score. Workspaces and the Bravura font are available offline after the application caches the release.

| Area | Release behavior |
|---|---|
| Score editing | Enter notes, rests and chords by keyboard, pointer or palette. Edit pitch, spelling, duration and velocity. Drag a note vertically, select a range within one measure and voice, and cut, copy, paste, reorder or transpose it. Undo and redo preserve the written score. |
| Staff and expression | Use multiple parts and voices, a paired grand staff, per-measure key and meter, written transposition, grace notes, dots, tuplets, notehead ties, slurs, lyrics, chord symbols, dynamics, hairpins, rehearsal marks, trills and fermatas. |
| Score structure and print | Use repeats with endings, several barlines, selected-part view, manual page and system breaks, staff spacing, A4 and Letter paper, margins and zoom. |
| Synchronized views | Score, linear, piano-roll and note-data views share events and notehead identity. The inspector edits velocity, performance offset and gate. Align playback removes performance offsets. |
| Playback and mixing | Seek, loop a measure, count in or use the score metronome. Mix individual parts and group levels, route parts to low-pass or echo, and use synthesized percussion. |
| Guitar data | Store string and fret on a notehead. Set open-string pitches and capo per part. The editor checks that a chosen position matches the note. |
| Project files | The local library autosaves in IndexedDB and checks conflicting revisions. Native JSON-based Motifetti files carry the written score and settings. |

## Verification

The automated suite covers exact written timing, a pickup and tie, repeat endings, grace-note timing, mixer routing, native project fidelity, and a generated 128-part score with eight voices per part. The Chromium suite checks keyboard and range editing, undo, persistence, playback, A4 and Letter print generation, offline operation and layout from 320 to 1440 pixels. The 128-part test checks data and playback compilation capacity. The renderer qualifies typical fixtures and uses an original SVG layout engine.

## Current limitations

Range editing operates within one measure and voice. Piano-roll and note-data edits use the shared inspector. Grace timing, fermatas, hairpins, and percussion use synthesized playback approximations. The editor uses fixed notation rules for common symbols. Cross-staff beaming, nested repeats, professional engraving of dense scores, and advanced performance editing remain candidates for further refinement. Firefox completed the preview's offline score and save checks. Safari and physical-device verification still need a compatible device environment.

MusicXML and Standard MIDI Files are tracked under V2.1. Overture native formats are tracked under V2.2.
