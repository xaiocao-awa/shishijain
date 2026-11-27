import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buffer) => {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length, 0);
  output.write(type, 4);
  data.copy(output, 8);
  output.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])), 8 + data.length);
  return output;
};

function createIcon(size) {
  const pixels = Buffer.alloc((size * 4 + 1) * size);
  const scale = size / 256;
  const put = (x, y, color) => {
    const row = y * (size * 4 + 1);
    const offset = row + 1 + x * 4;
    pixels[offset] = color[0]; pixels[offset + 1] = color[1]; pixels[offset + 2] = color[2]; pixels[offset + 3] = color[3] ?? 255;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x / scale;
      const py = y / scale;
      const corner = 48;
      const nearestX = Math.max(corner, Math.min(256 - corner, px));
      const nearestY = Math.max(corner, Math.min(256 - corner, py));
      if ((px - nearestX) ** 2 + (py - nearestY) ** 2 <= corner ** 2) put(x, y, [169, 102, 50]);
      if (px >= 42 && px <= 214 && py >= 48 && py <= 214) put(x, y, [251, 246, 236]);
      if (px >= 58 && px <= 198 && py >= 64 && py <= 78) put(x, y, [221, 196, 163]);
      const distance = Math.hypot(px - 128, py - 139);
      if (distance >= 43 && distance <= 53) put(x, y, [169, 102, 50]);
      const vertical = px >= 124 && px <= 132 && py >= 103 && py <= 141;
      const diagonal = px >= 128 && px <= 158 && py >= 137 && py <= 153 && Math.abs((py - 140) - (px - 128) * 0.48) < 6;
      if (vertical || diagonal || distance < 8) put(x, y, [169, 102, 50]);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const directory = path.resolve('build');
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'icon.png'), createIcon(256));
console.log('已生成 build/icon.png');
