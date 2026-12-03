import { pulseDuration, stepSeconds, position, sounds, audiblePulse } from './rhythm.js';
export function click(context, at, voice, gain, role = 1) {
  const [type, frequency, length] = sounds[voice];
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency * [1.35, 1, .85][role], at);
  osc.frequency.exponentialRampToValueAtTime(frequency * .55, at + length);
  amp.gain.setValueAtTime(.00001, at);
  amp.gain.exponentialRampToValueAtTime(Math.max(.00002, gain * [.32, .23, .14][role]), at + .0015);
  amp.gain.exponentialRampToValueAtTime(.00001, at + length);
  osc.connect(amp).connect(context.destination);
  osc.onended = () => {
    osc.disconnect();
    amp.disconnect();
  };
  osc.start(at);
  osc.stop(at + length + .002);
  return osc;
}
export class Scheduler {
  constructor(context, settings, paint, beforePulse = () => {}) {
    Object.assign(this, {
      context,
      settings,
      paint,
      beforePulse
    });
    this.index = 0;
    this.queue = [];
  }
  start(index = this.index) {
    if (this.running) return;
    this.index = index;
    this.running = true;
    this.next = this.context.currentTime + .045;
    const schedule = () => {
      if (!this.running) return;
      const now = this.context.currentTime;
      if (this.next < now) {
        const interval = pulseDuration(this.settings);
        const skipped = 2 * Math.floor((now - this.next) / (2 * interval));
        this.index += skipped;
        this.next += skipped * interval;
        while (this.next < now) this.next += stepSeconds(this.settings, this.index++);
      }
      while (this.running && this.next < now + .12) {
        if (this.beforePulse(this.next) === false || !this.running) break;
        const {
          beat,
          sub
        } = position(this.index, this.settings);
        const role = audiblePulse(this.index, this.settings);
        const node = !this.settings.muted && role !== null ? click(this.context, this.next, this.settings.voices[role], this.settings.volume, role) : null;
        this.queue.push({
          beat,
          sub,
          node,
          index: this.index,
          at: this.next
        });
        this.next += stepSeconds(this.settings, this.index++);
      }
      this.flush();
      if (this.running) this.timer = setTimeout(schedule, 25);
    };
    const frame = () => {
      if (this.running) {
        this.flush();
        this.frame = requestAnimationFrame(frame);
      }
    };
    this.schedule = schedule;
    schedule();
    frame();
  }
  flush() {
    let event;
    while (this.queue[0]?.at <= this.context.currentTime) event = this.queue.shift();
    if (event) this.paint(event);
  }
  changeTempo(oldBpm, newBpm) {
    if (!this.running || oldBpm === newBpm) return;
    this.flush();
    const now = this.context.currentTime;
    const upcoming = this.queue[0];
    if (upcoming) {
      this.index = upcoming.index;
      this.next = upcoming.at;
      for (const event of this.queue) event.node?.stop();
      this.queue.length = 0;
    }
    this.next = now + Math.max(.005, (this.next - now) * oldBpm / newBpm);
    clearTimeout(this.timer);
    this.schedule();
  }
  pause() {
    this.running = false;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.frame);
    this.flush();
    if (this.queue.length) this.index = this.queue[0].index;
    for (const event of this.queue) event.node?.stop();
    this.queue.length = 0;
  }
  stop() {
    this.pause();
    this.index = 0;
  }
}
