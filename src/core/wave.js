export function waveHeader(channels,rate,length) {
  const bytes=new ArrayBuffer(44), view=new DataView(bytes);
  const label=(pos,s)=>[...s].forEach((c,i)=>view.setUint8(pos+i,c.charCodeAt(0)));
  label(0,'RIFF');view.setUint32(4,length+36,true);label(8,'WAVE');label(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);
  view.setUint16(32,channels*2,true);view.setUint16(34,16,true);label(36,'data');view.setUint32(40,length,true);
  return bytes;
}

export function encodeWave(buffer) {
  const channels=buffer.numberOfChannels, length=buffer.length*channels*2;
  const bytes=new ArrayBuffer(44+length);
  new Uint8Array(bytes).set(new Uint8Array(waveHeader(channels,buffer.sampleRate,length)));
  const view=new DataView(bytes);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  let offset=44;
  for(let i=0;i<buffer.length;i++) for(const channel of data) {
    const value=Math.max(-1,Math.min(1,channel[i]));
    view.setInt16(offset,Math.round(value*(value<0?32768:32767)),true);
    offset+=2;
  }
  return bytes;
}
