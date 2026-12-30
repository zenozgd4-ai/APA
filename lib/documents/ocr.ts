import type { Worker } from "tesseract.js";
import type { PDFPageProxy } from "unpdf/pdfjs";
import { DocumentError } from "./error";
import type { Recognise } from "./read";

/** Reads the words in a picture, in the visitor's browser: the picture is not sent anywhere. */

/** Long side of the picture, in pixels. Larger ones fill a phone's memory and read no better. */
const LONG_SIDE = 2600;
/** Under this, the words are most likely in another alphabet. Right ones score 80 and more. */
const CONFIDENT = 65;
/** Under this, there are no words to read, only shapes taken for letters. */
const READABLE = 50;

const ALPHABETS = [["fra", "eng"], ["ara"]];

async function drawPicture(picture: Blob): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(picture).catch(() => {
    // Most browsers cannot open every format, such as the iPhone's HEIC.
    throw new DocumentError("image");
  });
  const scale = Math.min(1, LONG_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}

async function drawPage(page: PDFPageProxy): Promise<HTMLCanvasElement> {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: LONG_SIDE / Math.max(width, height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** The files are large, so nothing is downloaded before the first picture. */
export function pictureReader(): { recognise: Recognise; close: () => Promise<void> } {
  const workers = new Map<string, Promise<Worker>>();
  let order = ALPHABETS;

  function worker(languages: string[]): Promise<Worker> {
    const name = languages.join("+");
    const open =
      workers.get(name) ??
      (async () => {
        const { createWorker, OEM, PSM } = await import("tesseract.js");
        const created = await createWorker(languages, OEM.LSTM_ONLY, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr",
          langPath: "/ocr",
        });
        // The mode set by default takes a page for one block, and leaves its tables out.
        await created.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
        return created;
      })();
    workers.set(name, open);
    return open;
  }

  return {
    async recognise(picture) {
      const canvas = await (picture instanceof Blob ? drawPicture(picture) : drawPage(picture));
      let best = { text: "", confidence: -1, languages: order[0] };
      for (const languages of order) {
        const { data } = await (await worker(languages)).recognize(canvas, { rotateAuto: true });
        if (data.confidence > best.confidence) {
          best = { text: data.text.trim(), confidence: data.confidence, languages };
        }
        if (best.confidence >= CONFIDENT) break;
      }
      // The next page is most likely in the same alphabet.
      order = [best.languages, ...ALPHABETS.filter((item) => item !== best.languages)];
      canvas.width = canvas.height = 0;
      return best.confidence >= READABLE ? best.text : "";
    },
    async close() {
      for (const open of workers.values()) await (await open).terminate();
    },
  };
}
