# File compatibility

Notation and Motifetti Studio use separate native project schemas. They also offer Standard MIDI File exchange.

| Family and target versions | Import | Export | Level / fixtures |
|---|---|---|---|
| Motifetti native score (.motifetti) | Schema 2, empty schema 1 migration | Schema 2 | Acceptance-score semantic round trip |
| MusicXML 4.0 (.musicxml, .xml, .mxl) | Partwise, timewise and MXL | Partwise and MXL | Level C, tested notation subset |
| LilyPond source (.ly) | Staff notation subset with Dutch and English pitch names | Exact applied source or regenerated LilyPond 2.24 syntax | Level C, semantic and browser round trips |
| Standard MIDI Files 0 and 1 | PPQ performance data to notation | Types 0 and 1 with performance data | Level C, quantized notation and MIDI event tests |
| Standard MIDI Files 0 and 1 in Motifetti Studio | PPQ notes, velocities, channel programs, CC, pitch bend, tempo and meter | Formats 0 and 1 at 480 PPQ | Level C, semantic round trips and production-browser import/export |
| Motifetti Studio project (.motifetti-midi.json) | Schema 1 | Schema 1 | Level A for project data, tested local persistence |
| Overture 5 .ovex | Verified subset of native compressed XML | MusicXML/MIDI interchange | Level C for native read |
| Legacy Overture .ove and .scw | Local desktop conversion to MusicXML | MusicXML interchange | Conversion verified with two upstream OVE fixtures |
| Guitar Pro 3, 4, 5, GPX, GP 7/8 | Editable subset via alphaTab | GP7+ only | Level C, tested notation subset |
| ASCII tab, PowerTab, TablEdit | Research | Research | Unrated |
| PDF, SVG, PNG | — | Browser print to PDF, full engraved SVG with embedded font, rasterized PNG | Output only |
| Audio files | Browser-supported audio decoding in Studio | Stereo PCM WAV from scores or the Studio mix | WAV export and re-import tested. MP3 encoding remains planned |

Level A requires lossless supported semantic round trips. Level B permits documented layout or proprietary losses. Level C covers a named subset. Each rating applies to a specific version, feature set and direction. MIDI cannot convey arbitrary engraving.

Before adding an adapter, gather legal fixtures, test malformed input, validate imports and exports, then compare normalized semantics after re-import. Cover tuplets, polyphony, repeats, lyrics, techniques, percussion, tempo maps and large scores. Preserve source extensions when possible and disclose losses before writing a file. Native Overture work requires verified structures and real producer files. Evaluate alphaTab and its attribution requirements before making any Guitar Pro compatibility commitment.

See [interchange instructions and verification](INTERCHANGE.md).


Motifetti Studio flattens clips for both MIDI formats. Format 0 merges tracks by channel. Import rounds source PPQ positions to 480 PPQ, splits source tracks by channel, and does not support SMPTE time division. MIDI files do not store Studio clip boundaries, mixer settings, solo, mute or undo history. Unsupported incoming MIDI events such as aftertouch, SysEx and text metadata stay in native project backups and are omitted from Standard MIDI exports. The built-in instrument uses the bundled SONiVOX instrument bank. External MIDI devices receive the supported automation messages according to their own configuration and capabilities.


## LilyPond source

The adapter supports sequential music, named music expressions, parallel staves and voices, absolute, relative and fixed pitch, spelled accidentals, rests and spacers, chords, dotted durations, tuplets, pickups, common clefs, major and minor key signatures, measure-boundary tempo and meter changes, adjacent ties, same-voice multi-note slurs, first-voice syllables using `\addlyrics`, and two-pass volta alternatives. Supported articulations, dynamics and grace notes transfer into the score. Motifetti renders and plays the score using its visual editor and local audio engine.

The browser reads source as data. Scheme, external includes, custom engraving settings, multiple lyric stanzas, percussion input and nested volta repeats fall outside this version’s editable subset. Some supported commands, such as explicit beam brackets and forced accidentals, retain their text in the original source while the workspace renders automatic engraving. Generated LilyPond uses the canonical staff model and omits project-only mixer settings, guitar techniques and unsupported visual details. Original text is kept separately through visual edits, and the exact current source is available while it remains synchronized with the score.

Round-trip tests cover pitch spelling, note durations, pickups, tuplets, staves, voices, ties and playback. Browser coverage includes import, playback after source edits, malformed-source recovery, library reopening and file download.
