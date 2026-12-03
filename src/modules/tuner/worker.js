import { detectPitch } from './pitch.js';
self.onmessage = ({
  data
}) => self.postMessage(detectPitch(data.samples, data.rate));
