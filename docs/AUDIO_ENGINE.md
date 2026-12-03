# Audio and timing

Both workspaces obtain a shared AudioContext from a user gesture. Metronome pulses use short oscillators with frequency and gain envelopes. A timer wakes the scheduler about every 25 ms to fill the next 120 ms on the AudioContext timeline. The next deadline advances from its previous audio deadline. A delayed callback skips elapsed pulses, avoiding a burst of catch-up clicks. The visual queue compares scheduled timestamps against the same audio clock.

BPM counts the chosen denominator unit. For example, 6/8 counts six eighth-note beats per measure. Subdivisions divide each such beat evenly. Accent controls change the first pulse of each beat. Pause cancels pending events and retains the next pulse index. Stop resets the transport. Hiding the tab or suspending its audio context pauses playback. Resume explicitly to continue.

The tuner captures one microphone stream into an analyser. A module worker calculates a normalized time-domain difference curve, checks energy and periodicity and refines the lag by parabolic interpolation. The detector returns frequency and confidence. A short median filter stabilizes the display. Worker failure selects a lower-rate main-thread fallback. The cents display compares measured pitch against the selected target using 1200 × log₂(measured / target). In chromatic mode the target is the nearest equal-tempered note.

Start tuning requests permission. Stop, cancelled permission requests, disconnected devices and route changes release microphone resources. Reference playback stops listening to avoid the microphone tuning to the app's own output.

Run `npm test` for the scheduler integration and synthetic pitch benchmarks. The pitch fixture spans the six standard strings, three detunings, two amplitudes and three sample rates, with harmonics and seeded noise. Each accepted estimate must fall within one cent. Physical microphone accuracy also depends on string attack, noise, input processing and the instrument.

Even subdivisions can use swing. The scheduler redistributes each pair of pulse intervals while preserving its total beat duration. Gap training skips sound generation on the selected rest bars and keeps the visual pulse running. The tuner transfers a reusable capture buffer between the analyser and its worker. Pitch interpolation retains three successive difference values and avoids allocating a lag table for each frame.

The 6/8 tempo pulse can count eighth notes or dotted quarters. Dotted-quarter timing fits three written eighth notes inside one tempo pulse. Live structural edits restart from beat one and cancel scheduled future clicks. Practice sessions hold the configured meter. Their optional count-in uses the opening tempo and its own pulse indices before the first practice downbeat.
