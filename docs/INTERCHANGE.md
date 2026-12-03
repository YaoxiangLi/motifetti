# Importing and exporting scores

Open **Sheet Music → Import score** to load Motifetti, MusicXML, MIDI, or a supported Overture 5 score. Save a Motifetti copy to keep the source data together with edits. **Download original data** retrieves the original MIDI binary, MusicXML text, or inflated Overture XML. Change **Download format** to export MusicXML, compressed MusicXML, MIDI type 0 or MIDI type 1. The editor asks for confirmation before exporting to a format that can lose information.

| Format | Implementation | Limits |
|---|---|---|
| MusicXML | Partwise read and write, timewise read, and MXL ZIP read and write. Supports multiple parts and voices, linked grand-staff import and export, measure-start clef changes and octave clefs, string/fret and tuning, meter, keys, tempo, pickups, common note values and tuplets, pitch spelling, chords, ties, adjacent slurs, lyrics, dynamics, common articulations, simple repeats and breaks. | Complex layouts, mid-measure attributes, extended symbols, long slurs, custom notation and proprietary fields may differ. Motifetti groups linked grand staves into one part on export. Other independently editable staves export as separate parts. Original source stays attached to the native project. |
| Standard MIDI File | Types 0 and 1. Handles PPQ, channels, velocities, note-on and note-off, time and key signatures, tempo, program changes, controllers and pitch bend. MIDI format 0 merges tracks. | Import quantizes to a 64th-note grid and infers notation by voice. The native project keeps the original MIDI bytes. Controller data passes through to MIDI export. Motifetti's synthesizer plays the editable notes. SMPTE time division and Format 2 are outside the supported profile. |
| Overture 5 OVEX | Direct browser import of the verified zlib-compressed XML score container, including track names, treble, bass and verified octave-clef changes, meters, tempo, and whole through sixteenth-note values verified in samples. | A supported file can contain more Overture data than Motifetti renders. It is retained in the original XML. Unverified clefs display in treble with a notice and retain their sounding pitches. Unverified durations prompt a MusicXML conversion. Native OVEX writing needs a vendor save/reopen validation corpus. |
| Legacy Overture OVE / SCW | Convert locally with Overture or the MuseScore bridge, then open the MusicXML. | MuseScore describes OVE 3/4 import as experimental. Verify the result against the original. Use Overture when the legacy parser cannot read your score. |

## Legacy conversion

In MuseScore, open the OVE or SCW file and export to MusicXML. In Overture, use its MusicXML export. Open the resulting file in Motifetti and compare the parts, pickups, repeats and markings to the source score.

The repository also includes a shell-free CLI bridge for an installed MuseScore executable. It refuses an existing output path.

```sh
npm run convert:ove -- my-score.ove my-score.musicxml
```

Set `MOTIFETTI_MUSESCORE` to the executable path when it is installed under another name. The command runs on the user's computer. The web app has no MuseScore or network dependency.

## Verification and format research

- The acceptance melody round-trips through MusicXML and MXL, including its cross-bar tie. Its MusicXML 4.0 export passed the W3C XSD. [MusicXML specification and schemas](https://www.w3.org/2021/06/musicxml40/)
- Type 0 and Type 1 tests check note count, velocities, tempo, channels and controller data. [Standard MIDI Files specification](https://midi.org/standard-midi-files)
- Direct native import was verified on two Note Change 101 samples with OVEX internal versions 5.98 and 5.99. Each produced 24 noteheads. A two-part Home Work 8 Bars sample produced 46 noteheads in eight measures. Its accompanying exported MusicXML produced 46 noteheads in 24 written measures. The grouping of empty measures differs in the producer's export. The clef fixture added 13 sixteenth notes, explicit rests, and mixed clefs. The text-object fixture opened with 32 measures. Third-party test scores were used only for local verification. [Clef fixture](https://sonicscores.com/forum/viewtopic.php?t=20267) · [Text fixture](https://sonicscores.com/forum/viewtopic.php?t=19985) [Note Change samples](https://sonicscores.com/forum/viewtopic.php?p=81146) · [Home Work samples](https://sonicscores.com/forum/viewtopic.php?f=69&t=20392)
- The local bridge converted MuseScore's public glissando and ending OVE test files using MuseScore 4.7.8. The resulting MusicXML opened in Motifetti. The upstream OVE parser is GPL-3.0-only and stays in the separate desktop application. [MuseScore OVE tests](https://github.com/musescore/MuseScore/tree/main/src/importexport/ove/tests/data) · [MuseScore OVE documentation](https://musescore.org/en/handbook/3/file-formats)
