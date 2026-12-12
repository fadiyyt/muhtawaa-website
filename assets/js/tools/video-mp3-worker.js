importScripts('/assets/vendor/lame.min.js');

let encoder = null;
let pendingLeft = new Float32Array(0);
let pendingRight = new Float32Array(0);
let channelCount = 2;

function toPcm(values) {
  const output = new Int16Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const value = Math.max(-1, Math.min(1, Number(values[index]) || 0));
    output[index] = value < 0 ? Math.round(value * 32768) : Math.round(value * 32767);
  }
  return output;
}

function emit(bytes) {
  if (!bytes || !bytes.length) return;
  const data = new Uint8Array(bytes.length);
  for (let index = 0; index < bytes.length; index += 1) data[index] = bytes[index];
  postMessage({ type: 'data', buffer: data.buffer }, [data.buffer]);
}

function encode(left, right) {
  let combinedLeft = new Float32Array(pendingLeft.length + left.length);
  combinedLeft.set(pendingLeft);
  combinedLeft.set(left, pendingLeft.length);
  let combinedRight = new Float32Array(pendingRight.length + right.length);
  combinedRight.set(pendingRight);
  combinedRight.set(right, pendingRight.length);
  const blockSize = 1152;
  let offset = 0;
  while (offset + blockSize <= combinedLeft.length) {
    emit(encoder.encodeBuffer(toPcm(combinedLeft.subarray(offset, offset + blockSize)), toPcm(combinedRight.subarray(offset, offset + blockSize))));
    offset += blockSize;
  }
  pendingLeft = combinedLeft.slice(offset);
  pendingRight = combinedRight.slice(offset);
}

onmessage = event => {
  const message = event.data || {};
  try {
    if (message.type === 'init') {
      if (!self.lamejs?.Mp3Encoder) throw new Error('مكتبة ترميز MP3 المحلية غير متاحة.');
      channelCount = message.channels === 1 ? 1 : 2;
      encoder = new self.lamejs.Mp3Encoder(channelCount, message.sampleRate, message.bitrate || 128);
      postMessage({ type: 'ready' });
      return;
    }
    if (message.type === 'chunk') {
      if (!encoder) throw new Error('لم يبدأ ترميز MP3 بعد.');
      const left = new Float32Array(message.left);
      const right = channelCount === 1 ? left : new Float32Array(message.right);
      encode(left, right);
      return;
    }
    if (message.type === 'finish') {
      if (!encoder) throw new Error('لم يبدأ ترميز MP3 بعد.');
      if (pendingLeft.length) emit(encoder.encodeBuffer(toPcm(pendingLeft), toPcm(pendingRight)));
      emit(encoder.flush());
      encoder = null;
      postMessage({ type: 'done' });
    }
  } catch (error) {
    postMessage({ type: 'error', message: error instanceof Error ? error.message : 'تعذر ترميز الصوت.' });
  }
};
