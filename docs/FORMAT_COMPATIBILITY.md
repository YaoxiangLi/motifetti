# File compatibility

V1 operates on live audio and local settings. The notation development preview can open and download Motifetti native score files.

| Family and target versions | Import | Export | Level / fixtures |
|---|---|---|---|
| Motifetti native score (.motifetti) | Schema 2, empty schema 1 migration | Schema 2 | Acceptance-score semantic round trip |
| MusicXML 4.0 (.musicxml, .xml, .mxl) | Planned | Planned | Unrated |
| Standard MIDI Files 0 and 1 | Planned | Planned | Unrated |
| Overture .ove and .ovex | Research | Research | Unrated |
| Guitar Pro 3, 4, 5, GPX, GP 7/8 | Planned | Research per generation | Unrated |
| ASCII tab, PowerTab, TablEdit | Research | Research | Unrated |
| PDF, SVG, PNG | Outside V1 | Planned engraving output | Unrated |
| WAV, MP3 | Outside V1 | Planned playback render | Unrated |

Level A requires lossless supported semantic round trips. Level B permits documented layout or proprietary losses. Level C covers a named subset. Each rating applies to a specific version, feature set and direction. MIDI cannot convey arbitrary engraving.

Before adding an adapter, gather legal fixtures, test malformed input, validate imports and exports, then compare normalized semantics after re-import. Cover tuplets, polyphony, repeats, lyrics, techniques, percussion, tempo maps and large scores. Preserve source extensions when possible and disclose losses before writing a file. Native Overture work requires verified structures and real producer files. Evaluate alphaTab and its attribution requirements before making any Guitar Pro compatibility commitment.
