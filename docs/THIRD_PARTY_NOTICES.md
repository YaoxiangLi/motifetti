# Third-party notices

Motifetti's tools run with native browser APIs. The geometric illustrations are original application artwork. Typography uses device fonts. The click sounds and string references are synthesized with Web Audio.

| Direct development tool | Version | License | Use |
|---|---|---|---|
| Vite | 8.1.3 | MIT | Development server and production bundler |
| Playwright | 1.61.1 | Apache-2.0 | Browser automation |

The npm lockfile records exact transitive versions, integrity hashes and licenses, including platform-specific optional packages. The build tools include Rolldown (MIT), Lightning CSS (MPL-2.0) and PostCSS (MIT). Their package distributions carry the full license notices. Chromium is downloaded separately for browser testing.

The sheet-music renderer uses Bravura from Steinberg Media Technologies, pinned to commit 37b194378b710cc40e406ab6c4b07608bb9548ae. Bravura ships under SIL Open Font License 1.1. The original license is included in the release. [Bravura source](https://github.com/steinbergmedia/bravura/tree/37b194378b710cc40e406ab6c4b07608bb9548ae) · [Font license](../public/licenses/Bravura-OFL.txt)

The browser interchange tools bundle fflate 0.8.3 and midi-file 1.2.4. Notation and MIDI Studio share the bundled MIDI parser and writer. fflate uses the upstream browser ES module. midi-file uses the upstream parser and writer bundled as an ES module with esbuild 0.25.12. Both libraries use the MIT license. [fflate license](../public/licenses/fflate.txt) · [midi-file license](../public/licenses/midi-file.txt)

Guitar Pro interchange uses the unmodified alphaTab 1.9.0 core browser module distributed under MPL-2.0. Its module header credits integrated libraries and the attribution is visible for imported Guitar Pro scores. [Corresponding source](https://github.com/CoderLine/alphaTab/tree/v1.9.0) · [License](../public/licenses/alphaTab-MPL-2.0.txt)
