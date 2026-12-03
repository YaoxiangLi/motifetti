# Motifetti V2 development plan

## Outcome and release boundaries

A musician can start from a blank score, enter and revise music, hear the written result, close the browser, reopen the score offline and print a legible part. The first development preview proves that workflow for a melody. The V2 release extends it to ensemble scores, synchronized views, mixing and print. The roadmap assigns public MusicXML and Standard MIDI File interchange to V2.1 and Overture native format investigation to V2.2.

Use the following as the first acceptance score, composed for Motifetti. In C major, 4/4, quarter = 96, enter a one-quarter pickup G4. In the next measure enter dotted-quarter C5, eighth D5 and half E5 tied into the following measure. Finish with quarter E5, quarter rest and a half-note C4–E4–G4 chord. The written spans total nine quarter beats. Playback lasts 5.625 seconds, excluding release tails. Both E5 heads highlight in sequence and produce one sustained attack across the tie. Changing the pickup to A4, undoing, saving, reopening and printing should reproduce the original music. This small example exercises more of the architecture than a page of isolated quarter notes.

## What the existing implementation supplies

| Evidence | Reuse | Work required |
|---|---|---|
| `src/music/model/score.js` | Reduced fractions of a whole note and a versioned document envelope | Fraction operations, checked arithmetic, parts, measures, voices, events, relationships, validation and migrations |
| `src/app/app.js` | Hash routing, lazy workspace loading and cleanup | Register Sheet Music, update the dashboard count and navigation, dispose transport and listeners on exit |
| `src/core/audio.js` and metronome scheduler | User-gesture audio unlock and audio-clock scheduling pattern | Score-specific transport with seeking, sustained notes, tempo mapping and cancellation |
| Metronome playlist | IndexedDB transactions and completion handling | Separate project database with per-project records, revisions, schema migration and recovery |
| `src/formats/registry.js` | Adapter detection and exporter discovery | Native document adapter, structured diagnostics and fixtures, followed by interchange adapters |
| `scripts/package-offline.js` | Content-versioned static asset cache | Include renderer, local fonts and editor chunks in both production build paths. Measure extra download size |
| Node tests and Playwright workspaces | Domain tests and a Pages-style subpath harness | Score edit/reopen/playback tests, visual and print comparisons, IndexedDB failure and offline upgrade tests |

Update ARCHITECTURE.md at kickoff. Its PWA paragraph still describes offline caching as future work. Capture a V1.1 regression baseline for both existing tools before adding the notation workspace.

## Information checked and decisions to validate

- Sonic Scores documents editing in linear view, MIDI data editing and mixing. Use three concrete comparison tasks during design review: correct a wrong note, adjust its velocity and isolate a part for playback. Keep the same selection and musical position through each view change. [Overture product description](https://sonicscores.com/overture/)
- Evaluate VexFlow first for SVG engraving. Its documented JavaScript API renders staves and voices, and its code uses MIT licensing. The trial must prove hit testing, accidental and chord layout, ties across systems, offline font loading and print. Record the tested release, bundle size and included notices before selecting it. [VexFlow versioned API](https://vexflow.github.io/vexflow-docs/api/5.0.0/index.html)
- Bravura is a candidate music font with SMuFL coverage and an OFL-1.1 license. Inspect the actual renderer distribution for embedded fonts and preserve every applicable notice. Bundle assets locally and wait for fonts before measuring glyphs or printing. [Bravura](https://github.com/steinbergmedia/bravura)
- MusicXML distinguishes timing and notation, including separate representations of sounding and displayed ties. Preserve those distinctions from the first schema. A pickup, dotted quarter and tied pair can each sound simple while requiring different written structures. [MusicXML duration](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/duration/) · [MusicXML 4.0 schema](https://www.w3.org/2021/06/musicxml40/listings/musicxml.xsd/)
- SMF represents timed MIDI events. Build the conversion at the file boundary, with explicit rounding and quantization policy. Keep original performance timing available when showing inferred notation. [MIDI Association SMF specification](https://midi.org/standard-midi-files)

Before committing to a renderer, gather an original piano grand-staff page, a lyric-bearing vocal line and a small transposing ensemble example. A musician should mark the intended beams, visible accidentals and comfortable page turns. Overture workflow screenshots or user-owned example files would help prioritize interactions. Generated fixtures allow the first preview to proceed immediately. Real OVE/OVEX samples become necessary for native compatibility research.

## Implementation sequence

### 1. Prove engraving, packaging and selection

Render the acceptance score plus a two-voice measure with opposing stems, adjacent chord tones and accidentals. Force a narrow system break through a tie. Test fonts, SVG scaling, printing, touch coordinates after scrolling, and selecting a specific chord tone. Measure desktop and tablet layout cost. Try the Vite build and the dependency-free static packaging command. A bare npm import in the editor would break the latter unless the release process includes a browser-ready local bundle.

**Exit evidence.** A renderer decision record, pinned candidate and license inventory, screenshots at two widths, one printed page and a working offline dependency strategy. If the candidate fails a case, estimate the missing layout or hit-testing work before adopting it.

### 2. Implement the score model and edit invariants

- Introduce stable project, part, staff, voice, measure, event and notehead IDs. Separate the instrument definition from part assignment. A piano part can own two staves.
- Represent positions by measure ID and exact local offset. Give measures a nominal meter and actual span for pickups. Derive absolute positions through a measure index. Inserting a measure then preserves references to later notes.
- Store written pitch as step, alteration and octave. Resolve concert pitch from spelling and instrument transposition. For the first preview, treble clef and concert pitch are sufficient. Keep clef display separate from pitch.
- Store written duration as note value, dot count and optional tuplet membership. Compute exact occupied time. Keep velocity, performance offsets and gate length as explicit playback overrides. Tie individual noteheads so one member of a chord can sustain while others reattack.
- Define addition, subtraction, comparison and multiplication for rational times. Check intermediate integer bounds. Reject invalid denominators, missing relation endpoints and overlapping rhythmic events in one voice. Distinguish an explicit rest from an empty region the editor fills for display.
- Add migration from the current empty score envelope. Use versioned fixtures and preserve source extensions throughout editing and native save/load. Support collections sized by the document, with a generated 128-part, eight-voice stress case.

**Exit evidence.** The acceptance score serializes, reloads and validates with the same pitches, durations, IDs and ties. Transposing one chord tone, deleting a tie endpoint and inserting a measure have deterministic outcomes.

### 3. Deliver the first usable editor

Route the workspace at `#notation`. Show a score title, compact transport, entry palette, score surface and contextual inspector. Default to one treble staff. On desktop, keep duration and pitch reachable while the score has keyboard focus. On tablet, use large tap targets and an inspector drawer. On iPhone, prioritize score reading, transport, zoom and selected-note controls. Allow pitch correction in the inspector where adjacent staff positions are too close for reliable touch selection.

Implement an insertion caret distinct from selection. Clicking staff space places the caret. Clicking a notehead selects that head. Provide keyboard pitch entry, note/rest choice, duration and dot controls, chord entry, accidental selection, delete, escape and focus return. Document shortcuts next to the palette and suspend them while typing text. Add a screen-reader description such as “measure two, beat one, E5, quarter, tie ending.”

Every musical edit goes through a command with validation, apply, inverse and affected measure IDs. Group pointer-drag previews into one undo entry. Specify early behavior for operations that exceed remaining measure capacity. For the first slice, offer a split and tie for a note crossing a barline and reject an ambiguous overwrite with an actionable message. Undo must restore exact spelling, relationships and selection.

**Exit evidence.** Enter the acceptance score from blank using the palette, repeat with the keyboard, select a chord tone, change it and undo. The rendered result, event list and caret agree. Later extend to range selection, cut/copy/paste, measure insertion/deletion, duration changes, drag transpose, quantization and track operations.

### 4. Make the project safe to keep

Create a local score library with New, Open, Rename, Duplicate and Delete. Use separate project records in IndexedDB with document schema version and revision number. Save atomically after a short debounce and offer explicit Save. Display saving, saved and failed states based on transaction completion. A failed write must leave the current working score available to download.

Read the last saved revision in the same transaction that writes the next one. If a second tab edited the score, offer to save a separate copy or reopen the newer revision. Keep a last-known-good recovery copy when migrating. Reject an unsupported future schema without rewriting the original. Provide local native project download and open through the format registry. Validate file contents before replacing the open document. Keep drafts, recovery data and imported files in project storage, outside the service-worker cache.

**Exit evidence.** Kill the tab after a confirmed save, reopen offline, restore from a downloaded file in a fresh browser profile, simulate quota failure and edit the same project in two tabs. Each outcome preserves a recoverable copy.

### 5. Play what the musician wrote

Compile score events into a musical timeline, then map exact positions to seconds using tempo segments and explicit tempo beat units. Collapse ties per pitch into sustained playback events. Trigger all chord tones at one onset. Rests advance position silently. Derive the cursor from the same audio clock and map it back to the current written segment of a tied note.

Implement play, pause, stop, rewind, seek, loop selection, count-in and a metronome synchronized to the score transport. Start with a locally synthesized instrument. Track active nodes and a scheduling generation so that seek, loop wrap, route exit or a live edit cancels obsolete sounds. Define how a seek into a sustained note sounds and test it. Add part gain, stereo pan, mute and solo before groups, master output and effect routing. Preserve the musician’s position when switching views.

**Exit evidence.** Offline audio rendering of the acceptance score has the expected attacks, chord alignment, rest and total duration. Repeat with a tempo change, loop through a tie, pause/resume and muted part. Test external interruptions and headphones on real devices.

### 6. Extend the preview into the V2 notation release

| Work package | Required behavior | Release fixture |
|---|---|---|
| Parts, staves and voices | Piano grand staff, multiple voices, clefs, key and meter changes, transposing parts and percussion mappings | Piano passage with independent voices plus clarinet and percussion staves |
| Rhythm and relationships | Whole through 64th notes and rests, double dots, tuplets, grace notes, beaming, ties and slurs | Mixed meter with triplets, chord ties and a cross-system slur |
| Expression and score text | Dynamics, hairpins, articulations, fermatas, ornaments, rehearsal marks, syllabic lyrics and chord symbols | Vocal lead sheet with long lyrics and changing dynamics |
| Score structure | Bar lines, repeats, endings, measure operations and part-specific views | Repeated passage with two endings. Confirm written order and performed order independently |
| Engraving and print | Horizontal spacing, accidental and lyric collisions, staff spacing, page/system breaks, margins, page sizes, zoom and print stylesheet | Letter and A4 multi-page PDFs inspected for clipping, stale selections and awkward turns |
| Synchronized views | Score and continuous linear layouts first, then piano roll and numerical MIDI data inspector. Shared note IDs drive selection and edits | Move a note and change velocity in another view. Verify score, playback, undo and reopen |
| Transport and mixer | Tempo map, count-in, loop, track/master controls, grouping and effect routing with predictable mute/solo behavior | Ensemble loop with two soloed tracks and a group level change |
| Guitar preparation | Pitched notation with linked string/fret positions, tuning and capo in the model | Same pitch on two strings survives save/reopen. Dedicated technique editing and Guitar Pro formats follow V3 |

Ship incrementally to review branches. Keep a feature-level ledger for what is editable, printable, audible and preserved on save. Only promote a preview capability into the public V2 feature list after its fixture passes.

### 7. Establish the V2.1 and V2.2 handoffs

For V2.1, implement MusicXML partwise import/export first, then compressed MXL and additional source structures. Validate against the official XSD and normalize musical semantics for round-trip comparisons. Document direction, feature coverage, representative fixtures and losses. Preserve unsupported extensions where feasible. Show loss warnings before export. For MIDI 0/1, implement tempo maps, channels, tracks, note pairs, controllers, program changes and pitch bend. Record quantization choices when turning performances into notation. Keep every compatibility rating unrated until its specific evidence exists.

For V2.2, collect legitimate Overture-generated files with producer versions, source permissions and matching MusicXML/MIDI exports. Record verified field-level evidence and library licensing. Choose a native adapter only once there is a lawful, testable basis for it.

## Verification, effort and publication

| Gate | Proposed evidence |
|---|---|
| Domain correctness | Exact rhythm arithmetic, tie chains, tuplets, measure edits, pickup duration, transposition, repeat traversal, command/inverse invariants |
| Integration | Model to geometry and hit regions, edits to audio timeline, IndexedDB transaction failure, migration, offline restore and native file round trip |
| End to end | Create → enter → undo → save → close → reopen → play → print the acceptance melody. Repeat after an offline update. Recheck the metronome and tuner |
| Visual and accessible | Compare original fixture pages at desktop and tablet widths and 200% zoom. Review keyboard-only entry, screen-reader navigation, landscape iPhone playback, print and touch hit regions |
| Scale | Benchmark small scores, a 64-measure piano piece and generated 128-part/eight-voice data. Distinguish model capacity, layout cost and simultaneous sounding voices. Record initial load, edit-to-paint, peak memory, playback interruptions and release bundle size |
| Release | Exercise both production build paths, repository-subpath routes, offline renderer/font loading and project migration from the previous release. Publish manually from gh-pages, verify the live HTTPS editor and retain the rollback commit |

Proposed performance targets for the 64-measure piano fixture are under 100 ms at the 95th percentile from an ordinary note edit to visible feedback on the chosen reference laptop, and under 200 ms on the reference tablet. Set large-score budgets after the engraving trial. Cache geometry by measure/system and invalidate through subsequent systems only while breaks or spacing change. Render visible systems first. Test any worker offload against measured bottlenecks.

For one experienced engineer with part-time musician and device review, provision roughly 1–2 weeks for renderer qualification and schema design, 2–4 for model and editing commands, 2–4 for the first interactive staff, and 2–4 for persistence, playback and preview verification. These are preliminary engineering estimates for a single-staff preview. Re-estimate ensemble engraving, advanced notation, synchronized MIDI views and interchange independently after the first two reviews. A calendar commitment for full professional coverage depends on those results.

**First handoff:** an original acceptance fixture, a checked renderer/license/packaging report, an explicit schema and editing-policy sketch, and a reviewable single-staff rendering with selectable chord tones. **First musician-facing preview:** the entire acceptance melody can be entered, corrected, saved, reopened, heard and printed offline.
