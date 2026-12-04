import QRCode from "qrcode";
import { readFile, writeFile } from "node:fs/promises";

const url = "https://wa.me/351963445555";
const qr = QRCode.create(url, { errorCorrectionLevel: "H" });
const n = qr.modules.size;
const cell = 12;
const quiet = 4;
const size = (n + quiet * 2) * cell;
const start = quiet * cell;
const logoCells = 7;
const logoStart = (n - logoCells) / 2;
let path = "";
for (let row = 0; row < n; row++) {
  for (let col = 0; col < n; col++) {
    if (
      row >= logoStart &&
      row < logoStart + logoCells &&
      col >= logoStart &&
      col < logoStart + logoCells
    )
      continue;
    if (qr.modules.get(row, col))
      path += `M${start + col * cell} ${start + row * cell}h${cell}v${cell}h-${cell}z`;
  }
}
const symbol = await readFile(
  new URL("../public/images/brand/header-symbol-official.svg", import.meta.url),
  "utf8",
);
const logo = Buffer.from(symbol).toString("base64");
const center = start + logoStart * cell;
{
  // Only QR modules and the central brand mark are painted. Empty cells and
  // the four-module quiet zone keep their transparency in both themes.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-labelledby="title desc">
<title id="title">ConcretDesign — QR WhatsApp</title><desc id="desc">QR code para ${url}</desc>
<defs><linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5bf86"/><stop offset=".45" stop-color="#e6aa70"/><stop offset=".65" stop-color="#d8d3cb"/><stop offset="1" stop-color="#c2bdb5"/></linearGradient></defs>
<path d="${path}" fill="url(#metal)"/>
<image x="${center + 8}" y="${center + 9}" width="${logoCells * cell - 16}" height="${logoCells * cell - 18}" href="data:image/svg+xml;base64,${logo}"/>
</svg>\n`;
  await writeFile(
    new URL("../public/images/whatsapp-qr-transparent.svg", import.meta.url),
    svg,
  );
}
console.log(`Generated transparent ${n} × ${n} QR: ${url}`);
