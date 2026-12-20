#!/usr/bin/env node
/**
 * generate-icons.mjs — «Кладовая» brand asset pipeline from a single SVG source.
 * Usage: node scripts/generate-icons.mjs
 * Requires: sharp (devDependency).
 *
 * Outputs (public/):
 *  - icons/icon.svg, icon-192/512.png, favicon-96.png, apple-touch-icon.png
 *  - icons/icon-maskable-512.png (80% safe zone)
 *  - icons/icon-monochrome-512.png (white glyph, transparent bg)
 *  - icons/splash-{w}x{h}.png (iOS startup images, 3 device classes)
 *  - og-image.png (1200x630, wordmark via Carlito)
 *  - logo.svg (flat mark)
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const INK = "#27221C";
const MUTED = "#6B625A";
const TERRA_TOP = "#C0724C";
const TERRA_BOTTOM = "#9C5231";
const CREAM = "#F7F6F2";
const PETAL = "#F9E7DC";
const PETAL_VEIN = "#A6512F";

/** The «Кладовая» mark: pantry shelves carrying a jar, a bottle and a box. */
const MARK_GLYPH = `
  <path d="M104 232 h304" stroke="#FFFFFF" stroke-width="20" stroke-linecap="round" opacity="0.95"/>
  <path d="M104 366 h304" stroke="#FFFFFF" stroke-width="20" stroke-linecap="round" opacity="0.7"/>
  <g stroke="#FFFFFF" stroke-width="15" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <rect x="128" y="158" width="62" height="74" rx="14"/>
    <path d="M146 140 h26"/>
    <path d="M140 190 h38" opacity="0.55"/>
    <path d="M258 232 v-30 q0 -20 -14 -26 v-16 h28 v16 q-14 6 -14 26"/>
    <path d="M234 232 v-42 q0 -16 12 -22 v-18 h36 v18 q12 6 12 22 v42 Z" transform="translate(14 0) scale(1 1)"/>
    <g transform="rotate(-6 336 196)">
      <rect x="300" y="152" width="72" height="80" rx="10"/>
      <path d="M300 182 h72" opacity="0.55"/>
    </g>
    <rect x="140" y="292" width="54" height="74" rx="12"/>
    <path d="M148 316 h38" opacity="0.5"/>
    <circle cx="286" cy="326" r="34"/>
    <path d="M286 292 q4 -14 18 -18"/>
  </g>
  <path d="M368 108 c34 -6 54 -28 60 -60 c-34 6 -54 28 -60 60 Z" fill="${PETAL}"/>
  <path d="M374 102 c14 -18 30 -34 48 -44" stroke="${PETAL_VEIN}" stroke-width="10" stroke-linecap="round" fill="none"/>
`;

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${TERRA_TOP}"/>
      <stop offset="1" stop-color="${TERRA_BOTTOM}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  ${MARK_GLYPH}
</svg>`;

const MARK_MASKABLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${TERRA_BOTTOM}"/>
  <g transform="translate(51.2, 51.2) scale(0.8)">${MARK_GLYPH}</g>
</svg>`;

const MARK_MONOCHROME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${MARK_GLYPH.replaceAll("#FFFFFF", "#FFFFFF").replaceAll(PETAL, "#FFFFFF").replaceAll(PETAL_VEIN, "rgba(0,0,0,0)")}
</svg>`;

const OG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${CREAM}"/>
  <circle cx="1080" cy="80" r="220" fill="${TERRA_TOP}" opacity="0.08"/>
  <circle cx="120" cy="600" r="180" fill="${TERRA_TOP}" opacity="0.06"/>
  <g transform="translate(110, 205) scale(0.394)">
    <rect width="512" height="512" rx="112" fill="${TERRA_TOP}"/>
    ${MARK_GLYPH}
  </g>
  <text x="360" y="330" font-family="Carlito" font-weight="700" font-size="104" fill="${INK}">Кладовая</text>
  <text x="362" y="396" font-family="Carlito" font-weight="400" font-size="42" fill="${MUTED}">Домашний склад под контролем</text>
  <text x="362" y="470" font-family="Carlito" font-weight="400" font-size="30" fill="${MUTED}" opacity="0.85">PWA-фронтенд для Grocy</text>
</svg>`;

const splash = (width, height) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${CREAM}"/>
  <circle cx="${width * 0.5}" cy="${height * 0.32}" r="${Math.min(width, height) * 0.42}" fill="${TERRA_TOP}" opacity="0.06"/>
  <g transform="translate(${width / 2 - 140}, ${height * 0.32 - 140}) scale(0.547)">
    <rect width="512" height="512" rx="112" fill="${TERRA_TOP}"/>
    ${MARK_GLYPH}
  </g>
  <text x="${width / 2}" y="${height * 0.32 + 230}" text-anchor="middle" font-family="Carlito" font-weight="700" font-size="72" fill="${INK}">Кладовая</text>
</svg>`;

async function renderPng(svg, width, height, file) {
  await sharp(Buffer.from(svg)).resize(width, height).png({ compressionLevel: 9 }).toFile(file);
  console.log(`generated ${file} (${width}x${height})`);
}

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon.svg", MARK, "utf8");
await writeFile("public/logo.svg", MARK, "utf8");
console.log("generated public/icons/icon.svg + public/logo.svg");

await renderPng(MARK, 192, 192, "public/icons/icon-192.png");
await renderPng(MARK, 512, 512, "public/icons/icon-512.png");
await renderPng(MARK, 180, 180, "public/icons/apple-touch-icon.png");
await renderPng(MARK, 96, 96, "public/icons/favicon-96.png");
await renderPng(MARK_MASKABLE, 512, 512, "public/icons/icon-maskable-512.png");
await renderPng(MARK_MONOCHROME, 512, 512, "public/icons/icon-monochrome-512.png");
await renderPng(OG, 1200, 630, "public/og-image.png");

for (const [w, h] of [
  [2048, 2732],
  [1290, 2796],
  [1170, 2532],
]) {
  await renderPng(splash(w, h), w, h, `public/icons/splash-${w}x${h}.png`);
}
