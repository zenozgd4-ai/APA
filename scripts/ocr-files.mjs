// Puts the text recognition files in public/ocr, so that visitors get them from this site and not
// from a third party. They are only downloaded when a picture or a scan has to be read.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const modules = join(import.meta.dirname, "..", "node_modules");
const target = join(import.meta.dirname, "..", "public", "ocr");

const files = [
  "tesseract.js/dist/worker.min.js",
  // One of the three is used, depending on the browser.
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  ...["fra", "eng", "ara"].map(
    (language) =>
      `@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`,
  ),
];

mkdirSync(target, { recursive: true });
for (const file of files) copyFileSync(join(modules, file), join(target, file.split("/").pop()));
