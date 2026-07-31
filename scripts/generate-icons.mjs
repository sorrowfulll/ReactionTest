import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const crcTable = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function color(hex) {
  const normalized = hex.replace("#", "");
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
    255
  ];
}

function makeIcon(size) {
  const background = color("#111318");
  const green = color("#2ee86f");
  const cream = color("#f7f7f2");
  const inner = color("#111318");
  const data = Buffer.alloc((size * 4 + 1) * size);
  const center = size / 2;
  const outerRadius = size * 0.29;
  const innerRadius = size * 0.145;
  const markWidth = Math.max(10, Math.round(size * 0.055));
  const markLength = size * 0.12;

  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    data[row] = 0;

    for (let x = 0; x < size; x += 1) {
      const offset = row + 1 + x * 4;
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const distance = Math.hypot(dx, dy);
      let pixel = background;

      const inOuterCircle = distance <= outerRadius;
      const inInnerCircle = distance <= innerRadius;
      const inVerticalMark = Math.abs(dx) <= markWidth / 2 && Math.abs(Math.abs(dy) - size * 0.35) <= markLength / 2;
      const inHorizontalMark = Math.abs(dy) <= markWidth / 2 && Math.abs(Math.abs(dx) - size * 0.35) <= markLength / 2;

      if (inOuterCircle) pixel = green;
      if (inInnerCircle) pixel = inner;
      if (inVerticalMark || inHorizontalMark) pixel = cream;

      data.set(pixel, offset);
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(data)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

for (const size of [192, 512]) {
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), makeIcon(size));
}
