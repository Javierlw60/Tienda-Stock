import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function crc(buffer) {
  let c = ~0;
  for (const byte of buffer) {
    c ^= byte;
    for (let i = 0; i < 8; i += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(tipo, datos) {
  const nombre = Buffer.from(tipo);
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const suma = Buffer.alloc(4);
  suma.writeUInt32BE(crc(Buffer.concat([nombre, datos])));
  return Buffer.concat([largo, nombre, datos, suma]);
}

function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const fila = y * (size * 4 + 1);
    raw[fila] = 0;
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const gancho = Math.hypot(nx - 0.56, ny - 0.3) < 0.055 && nx > 0.5 && ny < 0.34;
      const cuello = Math.abs(nx - 0.5) < 0.018 && ny > 0.3 && ny < 0.42;
      const hombro = 0.42 + Math.abs(nx - 0.5) * 0.62;
      const enHombro = Math.abs(nx - 0.5) < 0.27 && Math.abs(ny - hombro) < 0.028 && ny < 0.6;
      const barra = Math.abs(nx - 0.5) < 0.3 && ny > 0.56 && ny < 0.62;
      const marca = gancho || cuello || enHombro || barra;
      const color = marca ? [0x16, 0x7d, 0x68, 255] : [0x18, 0x23, 0x22, 255];
      raw.set(color, fila + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(new URL('../public/icon-192.png', import.meta.url), png(192));
writeFileSync(new URL('../public/icon-512.png', import.meta.url), png(512));
writeFileSync(new URL('../public/apple-touch-icon.png', import.meta.url), png(180));
