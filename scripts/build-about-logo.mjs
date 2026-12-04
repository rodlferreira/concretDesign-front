import { readFile, writeFile } from "node:fs/promises";

// Both themes share the client's exact artwork, lettering and canvas.
// A clipped SVG filter only changes the dark lettering to white for dark mode.
const root = new URL("../", import.meta.url);
const source = await readFile(
  new URL("public/images/brand/official-colour-dark-text.png", root),
);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2406 1576" width="2406" height="1576">
  <title>ConcretDesign — Revestimentos decorativos — Microcimento · Texturas · Acabamentos</title>
  <defs>
    <image id="artwork" href="data:image/png;base64,${source.toString("base64")}" width="2406" height="1576"/>
    <clipPath id="lettering"><rect x="0" y="970" width="1400" height="202"/><rect x="0" y="1400" width="2406" height="50"/></clipPath>
    <filter id="white" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/>
    </filter>
  </defs>
  <use href="#artwork"/>
  <g clip-path="url(#lettering)"><use href="#artwork" filter="url(#white)"/></g>
</svg>\n`;
await writeFile(
  new URL("public/images/brand/official-colour-light-text-matched.svg", root),
  svg,
);
