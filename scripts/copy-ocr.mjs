// Copies the receipt text reader (Tesseract) into static/ocr so the app serves it itself; nothing is sent to or loaded from another site.
// Runs after every npm install / npm ci (postinstall in package.json).
import { copyFileSync, mkdirSync } from "node:fs";
const out = "static/ocr/", nm = "node_modules/";
mkdirSync(out, { recursive: true });
for (const f of ["tesseract.js/dist/tesseract.min.js", "tesseract.js/dist/worker.min.js",
  ...["", "-simd", "-relaxedsimd"].map(v => `tesseract.js-core/tesseract-core${v}-lstm.wasm.js`),
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"]) copyFileSync(nm + f, out + f.split("/").pop());
