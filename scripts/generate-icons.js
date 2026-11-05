// Pure Node.js script using built-in zlib to generate valid PNG icons for PWA compliance
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createPng(width, height, isMaskable = false) {
  // RGBA buffer
  const stride = width * 4;
  const rawData = Buffer.alloc((stride + 1) * height);

  // Simple gradient and facial shape
  const centerX = width / 2;
  const centerY = height / 2;
  const radius = width * (isMaskable ? 0.35 : 0.42);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (stride + 1);
    rawData[rowOffset] = 0; // Filter type 0 (None)

    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * 4;
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Deep dark cyber background
      let r = Math.floor(10 + (y / height) * 15);
      let g = Math.floor(14 + (x / width) * 20);
      let b = Math.floor(28 + (y / height) * 35);
      let a = 255;

      // Outer ring
      if (Math.abs(dist - radius) < width * 0.035) {
        r = 56;
        g = 189;
        b = 248;
      }

      // Eye positions
      const eyeY = centerY - height * 0.08;
      const leftEyeX = centerX - width * 0.16;
      const rightEyeX = centerX + width * 0.16;
      const eyeRadius = width * 0.07;
      const pupilRadius = width * 0.035;

      const distLeftEye = Math.hypot(x - leftEyeX, y - eyeY);
      const distRightEye = Math.hypot(x - rightEyeX, y - eyeY);

      if (distLeftEye < eyeRadius || distRightEye < eyeRadius) {
        if (distLeftEye < pupilRadius || distRightEye < pupilRadius) {
          r = 255; g = 255; b = 255; // Pupil highlight
        } else {
          r = distLeftEye < eyeRadius ? 56 : 192;
          g = distLeftEye < eyeRadius ? 189 : 132;
          b = 250;
        }
      }

      // Mouth curve
      const mouthY = centerY + height * 0.16;
      const mouthWidth = width * 0.22;
      if (Math.abs(y - mouthY) < width * 0.02 && Math.abs(dx) < mouthWidth) {
        r = 129; g = 140; b = 248;
      }

      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR Chunk
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData.writeUInt8(8, 8); // 8-bit depth
  ihdrData.writeUInt8(6, 9); // RGBA
  ihdrData.writeUInt8(0, 10); // Compression
  ihdrData.writeUInt8(0, 11); // Filter
  ihdrData.writeUInt8(0, 12); // Interlace
  const ihdrChunk = createChunk('IHDR', ihdrData);

  // IDAT Chunk
  const compressed = zlib.deflateSync(rawData);
  const idatChunk = createChunk('IDAT', compressed);

  // IEND Chunk
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function createChunk(type, data) {
  const length = data.length;
  const chunk = Buffer.alloc(8 + length + 4);
  chunk.writeUInt32BE(length, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);

  const crc = crc32(chunk.subarray(4, 8 + length));
  chunk.writeUInt32BE(crc, 8 + length);
  return chunk;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    const byte = buf[i];
    crc ^= byte;
    for (let j = 0; j < 8; j++) {
      if ((crc & 1) !== 0) {
        crc = (crc >>> 1) ^ 0xedb88320;
      } else {
        crc = crc >>> 1;
      }
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const publicDir = path.resolve('public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPng(192, 192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPng(512, 512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPng(512, 512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPng(180, 180, false));

console.log('PWA icons successfully generated in /public!');
