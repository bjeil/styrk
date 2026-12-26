import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const svgPath = resolve('public/icons/icon.svg');
const svg = await readFile(svgPath);

// 192x192 & 512x512 standard icons
await sharp(svg).resize(192, 192).png().toFile(resolve('public/icons/icon-192.png'));
await sharp(svg).resize(512, 512).png().toFile(resolve('public/icons/icon-512.png'));

// 512x512 maskable icon (80% safe zone on #132436 background)
const inner = await sharp(svg).resize(384, 384).png().toBuffer();
await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 19, g: 36, b: 54, alpha: 1 }
  }
})
  .composite([{ input: inner, top: 64, left: 64 }])
  .png()
  .toFile(resolve('public/icons/icon-512-maskable.png'));

console.log('Generated PWA icons in public/icons/');
