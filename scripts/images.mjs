// Generates release cover sizes, blurred placeholders and share images from the `cover` masters in
// data/content.mjs. Needs sharp; run with `npm run build:images` after adding or replacing a master,
// then `npm run build` (the placeholders are read from data/image-placeholders.json).
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { releases } from '../data/content.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const local = (path) => join(root, path.replace(/^\//, ''));

const SHARE_W = 1200;
const SHARE_H = 630;
// The cover on the share image, framed like the on-page spotlight: an outer rounded rectangle and the
// cover inset within it, with the inner radius = outer radius − inset so the corners stay concentric.
const SHARE_COVER = 510;
const FRAME_INSET = 14;
const FRAME_RADIUS = 40;

const roundedMask = (size, radius) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#fff"/></svg>`);

const shareImage = async (source, target) => {
  const backdrop = await sharp(source)
    .resize(SHARE_W, SHARE_H, { fit: 'cover' })
    .blur(48)
    .modulate({ saturation: 1.2 })
    .composite([{ input: { create: { width: SHARE_W, height: SHARE_H, channels: 4, background: { r: 16, g: 16, b: 16, alpha: 0.5 } } } }])
    .toBuffer();

  const coverRadius = FRAME_RADIUS - FRAME_INSET;
  const cover = await sharp(source)
    .resize(SHARE_COVER, SHARE_COVER)
    .composite([{ input: roundedMask(SHARE_COVER, coverRadius), blend: 'dest-in' }])
    .png()
    .toBuffer();

  const frameSize = SHARE_COVER + FRAME_INSET * 2;
  const frameX = (SHARE_W - frameSize) / 2;
  const frameY = (SHARE_H - frameSize) / 2;
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_W}" height="${SHARE_H}">
    <rect x="${frameX + 1}" y="${frameY + 1}" width="${frameSize - 2}" height="${frameSize - 2}" rx="${FRAME_RADIUS}"
      fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
  </svg>`);

  await sharp(backdrop)
    .composite([
      { input: frame, top: 0, left: 0 },
      { input: cover, top: frameY + FRAME_INSET, left: frameX + FRAME_INSET },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(local(target));
};

const placeholders = {};

for (const release of releases.filter((r) => r.cover?.source)) {
  const { source, base, widths } = release.cover;
  const master = local(source);
  await mkdir(dirname(local(base)), { recursive: true });

  for (const width of widths) {
    const resized = sharp(master).resize(width, width);
    await resized.clone().avif({ quality: 55, effort: 6 }).toFile(local(`${base}-${width}.avif`));
    await resized.clone().webp({ quality: 80 }).toFile(local(`${base}-${width}.webp`));
    console.log(`wrote ${base}-${width}.avif/.webp`);
  }

  // Tiny enough to inline; shown blurred until the cover loads, and as the spotlight's backdrop.
  const tiny = await sharp(master).resize(32, 32).webp({ quality: 60 }).toBuffer();
  placeholders[release.id] = `data:image/webp;base64,${tiny.toString('base64')}`;

  if (release.shareImage) {
    await shareImage(master, release.shareImage.src);
    console.log(`wrote ${release.shareImage.src}`);
  }
}

await writeFile(join(root, 'data/image-placeholders.json'), `${JSON.stringify(placeholders, null, 2)}\n`);
console.log('wrote data/image-placeholders.json');
