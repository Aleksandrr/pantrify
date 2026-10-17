#!/usr/bin/env node
/**
 * generate-icons.mjs — Pantrify brand asset pipeline from a single SVG source.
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

const INK = "#1C2B26";
const MUTED = "#5A6B63";
const EMERALD_TOP = "#248A59";
const EMERALD_BOTTOM = "#1B6B43";
const CREAM = "#F7F6F2";
const LEAF = "#DFF3E6";
const LEAF_VEIN = "#1F7A4D";

/** The Pantrify mark: a pantry shelf carrying a basket with a fresh leaf. */
const MARK_GLYPH = `
  <path d="M120 372 h272" stroke="#FFFFFF" stroke-width="22" stroke-linecap="round" opacity="0.9"/>
  <path d="M176 214 h160 l-22 128 a20 20 0 0 1 -20 16 h-76 a20 20 0 0 1 -20 -16 Z"
        fill="none" stroke="#FFFFFF" stroke-width="24" stroke-linejoin="round"/>
  <path d="M216 214 L244 148 h24 l28 66"
        fill="none" stroke="#FFFFFF" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M192 262 h128" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" opacity="0.75"/>
  <path d="M188 304 h136" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" opacity="0.55"/>
  <path d="M356 136 c36 -6 58 -30 64 -66 c-36 6 -58 30 -64 66 Z" fill="${LEAF}"/>
  <path d="M362 128 c14 -18 32 -36 52 -46" stroke="${LEAF_VEIN}" stroke-width="10" stroke-linecap="round" fill="none"/>
`;

const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${EMERALD_TOP}"/>
      <stop offset="1" stop-color="${EMERALD_BOTTOM}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  ${MARK_GLYPH}
</svg>`;

const MARK_MASKABLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${EMERALD_BOTTOM}"/>
  <g transform="translate(51.2, 51.2) scale(0.8)">${MARK_GLYPH}</g>
</svg>`;

const MARK_MONOCHROME = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${MARK_GLYPH.replaceAll("#FFFFFF", "#FFFFFF").replaceAll(LEAF, "#FFFFFF").replaceAll(LEAF_VEIN, "rgba(0,0,0,0)")}
</svg>`;

const OG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${CREAM}"/>
  <circle cx="1080" cy="80" r="220" fill="${EMERALD_TOP}" opacity="0.08"/>
  <circle cx="120" cy="600" r="180" fill="${EMERALD_TOP}" opacity="0.06"/>
  <g transform="translate(110, 205) scale(0.394)">
    <rect width="512" height="512" rx="112" fill="${EMERALD_TOP}"/>
    ${MARK_GLYPH}
  </g>
  <text x="360" y="330" font-family="Carlito" font-weight="700" font-size="104" fill="${INK}">Pantrify</text>
  <text x="362" y="396" font-family="Carlito" font-weight="400" font-size="42" fill="${MUTED}">Home stock, made simple</text>
  <text x="362" y="470" font-family="Carlito" font-weight="400" font-size="30" fill="${MUTED}" opacity="0.85">A PWA frontend for Grocy</text>
</svg>`;

const splash = (width, height) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${CREAM}"/>
  <circle cx="${width * 0.5}" cy="${height * 0.32}" r="${Math.min(width, height) * 0.42}" fill="${EMERALD_TOP}" opacity="0.06"/>
  <g transform="translate(${width / 2 - 140}, ${height * 0.32 - 140}) scale(0.547)">
    <rect width="512" height="512" rx="112" fill="${EMERALD_TOP}"/>
    ${MARK_GLYPH}
  </g>
  <text x="${width / 2}" y="${height * 0.32 + 230}" text-anchor="middle" font-family="Carlito" font-weight="700" font-size="72" fill="${INK}">Pantrify</text>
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
