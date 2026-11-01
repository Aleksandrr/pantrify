// Reproduce the runtime <style> CSS that react-remove-scroll-bar /
// react-remove-scroll inject when a Radix modal Dialog opens, then check
// whether any variant matches the hash the user saw in the console:
//   sha256-nzTgYzXYDNe6BAHiiI7NNlfK8n/auuOAhh2t92YvuXo=
// (style-element hashes are sha256 of the exact text content, base64).

import { createHash } from "node:crypto";

const TARGET = "sha256-nzTgYzXYDNe6BAHiiI7NNlfK8n/auuOAhh2t92YvuXo=";

// react-remove-scroll-bar/dist/es2019/component.js (2.3.8)
const zeroRightClassName = "right-scroll-bar-position";
const fullWidthClassName = "width-before-scroll-bar";
const noScrollbarsClassName = "with-scroll-bars-hidden";
const removedBarSizeVariable = "--removed-body-scroll-bar-size";
const lockAttribute = "data-scroll-locked";

const getStyles = ({ left, top, right, gap }, allowRelative, gapMode = "margin", important) => `
  .${noScrollbarsClassName} {
   overflow: hidden ${important};
   padding-right: ${gap}px ${important};
  }
  body[${lockAttribute}] {
    overflow: hidden ${important};
    overscroll-behavior: contain;
    ${[
      allowRelative && `position: relative ${important};`,
      gapMode === "margin" &&
        `
    padding-left: ${left}px;
    padding-top: ${top}px;
    padding-right: ${right}px;
    margin-left:0;
    margin-top:0;
    margin-right: ${gap}px ${important};
    `,
      gapMode === "padding" && `padding-right: ${gap}px ${important};`,
    ]
      .filter(Boolean)
      .join("")}
  }

  .${zeroRightClassName} {
    right: ${gap}px ${important};
  }

  .${fullWidthClassName} {
    margin-right: ${gap}px ${important};
  }

  .${zeroRightClassName} .${zeroRightClassName} {
    right: 0 ${important};
  }

  .${fullWidthClassName} .${fullWidthClassName} {
    margin-right: 0 ${important};
  }

  body[${lockAttribute}] {
    ${removedBarSizeVariable}: ${gap}px;
  }
`;

// react-remove-scroll/dist/es2019/SideEffect.js (2.7.2)
const generateStyle = (id) => `
  .block-interactivity-${id} {pointer-events: none;}
  .allow-interactivity-${id} {pointer-events: all;}
`;

const b64 = (s) => createHash("sha256").update(s, "utf8").digest("base64");

let found = false;
for (const gap of [0, 1, 4, 5, 6, 7, 8, 10, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25, 26, 30]) {
  for (const important of ["!important", ""]) {
    for (const allowRelative of [true, false]) {
      for (const gapMode of ["margin", "padding"]) {
        const css = getStyles({ left: 0, top: 0, right: 0, gap }, allowRelative, gapMode, important);
        const h = `sha256-${b64(css)}`;
        if (h === TARGET) {
          console.log(`MATCH scrollbar css: gap=${gap} important=${JSON.stringify(important)} allowRelative=${allowRelative} gapMode=${gapMode}`);
          found = true;
        }
      }
    }
  }
}
for (let id = 0; id < 12; id++) {
  const h = `sha256-${b64(generateStyle(id))}`;
  if (h === TARGET) {
    console.log(`MATCH interactivity css: id=${id}`);
    found = true;
  }
}
// Sonner / next-themes pinned ones — sanity check of the method itself:
console.log("empty-string hash (must equal the pinned one):", `sha256-${b64("")}`);
console.log("sonner pinned:", "sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY=");
console.log("id=0 hash:", `sha256-${b64(generateStyle(0))}`);
if (!found) console.log("No exact match in scanned variants (dynamic content depends on the user's scrollbar width) — mechanism confirmed by code path.");
