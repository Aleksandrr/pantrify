#!/usr/bin/env node
/**
 * generate-icons.mjs — Pantrify PWA icons from a single SVG source.
 * Usage: node scripts/generate-icons.mjs
 * Requires: sharp (already in devDependencies of the scaffold).
 */
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#1F7A4D"/>
  <path d="M136 216 h240 l-24 168 a24 24 0 0 1 -24 20 H184 a24 24 0 0 1 -24 -20 Z"
        fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linejoin="round"/>
  <path d="M196 216 L236 128 h40 l40 88"
        fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M158 282 h196" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round"/>
  <circle cx="256" cy="360" r="14" fill="#FFFFFF"/>
</svg>`;

/** Maskable: content scaled into the 80% safe zone on a full-bleed background. */
const MASKABLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1F7A4D"/>
  <g transform="translate(51.2, 51.2) scale(0.8)">
    <path d="M136 216 h240 l-24 168 a24 24 0 0 1 -24 20 H184 a24 24 0 0 1 -24 -20 Z"
          fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linejoin="round"/>
    <path d="M196 216 L236 128 h40 l40 88"
          fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M158 282 h196" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round"/>
    <circle cx="256" cy="360" r="14" fill="#FFFFFF"/>
  </g>
</svg>`;

async function render(svg, size, file) {
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
  console.log(`generated ${file} (${size}x${size})`);
}

await mkdir("public/icons", { recursive: true });
await writeFile("public/icons/icon.svg", SVG, "utf8");
console.log("generated public/icons/icon.svg");
await render(SVG, 192, "public/icons/icon-192.png");
await render(SVG, 512, "public/icons/icon-512.png");
await render(SVG, 180, "public/icons/apple-touch-icon.png");
await render(MASKABLE, 512, "public/icons/icon-maskable-512.png");
await render(SVG, 96, "public/icons/favicon-96.png");
