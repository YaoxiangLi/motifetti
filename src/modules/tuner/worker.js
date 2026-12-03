import { detectPitch } from './pitch.js';

self.onmessage = ({data: {samples, rate}}) => {
  const result = detectPitch(samples, rate);
  self.postMessage({result, samples}, [samples.buffer]);
};
