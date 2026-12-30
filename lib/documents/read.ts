import type { PDFPageProxy } from "unpdf/pdfjs";
import { tx } from "../engine/text";
import type { Locale } from "../engine/types";
import { DocumentError } from "./error";
import { tidy } from "./tidy";

/**
 * Turns a document into text, in the browser for the visitor's own files and on the server for
 * links. Any model can then use it, since what it receives is only text.
 */

/** Finds the words in a picture. Only the browser has one: see `ocr.ts`. */
export type Recognise = (picture: Blob | PDFPageProxy) => Promise<string>;

export type ReadOptions = {
  locale: Locale;
  /** Characters that can still be kept. */
  room: number;
  /** What the server said the document is. */
  contentType?: string;
  recognise?: Recognise;
  /** Called before each scanned page: it can take several seconds. */
  onScan?: (page: number, pages: number) => void;
};

export type DocumentText = {
  /** Empty when the document does not name itself. */
  title: string;
  text: string;
  /** The end was left out. */
  cut: boolean;
};

type Found = { title: string; text: string; pages?: number };

/** Reading a scan takes seconds for each page. */
const MAX_SCANS = 20;
/** A page number or a stamp is not the text of a page. */
const MIN_PAGE = 20;

function startsWith(bytes: Uint8Array, signature: string, at = 0): boolean {
  return [...signature].every((letter, index) => bytes[at + index] === letter.charCodeAt(0));
}

function isPicture(bytes: Uint8Array): boolean {
  return (
    startsWith(bytes, "\x89PNG") ||
    startsWith(bytes, "\xff\xd8\xff") ||
    startsWith(bytes, "GIF8") ||
    startsWith(bytes, "BM") ||
    startsWith(bytes, "II*\0") ||
    startsWith(bytes, "MM\0*") ||
    (startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8)) ||
    (startsWith(bytes, "ftyp", 4) && /^(?:hei|hev|mif|msf|avi[fs])/.test(ascii(bytes, 8, 12)))
  );
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to));
}

/** Web pages and old text files are not all in UTF-8. */
export function decodeText(bytes: Uint8Array, contentType = ""): string {
  if (startsWith(bytes, "\xff\xfe")) return new TextDecoder("utf-16le").decode(bytes);
  if (startsWith(bytes, "\xfe\xff")) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const named =
      contentType.match(/charset=["']?([\w-]+)/i)?.[1] ??
      ascii(bytes, 0, 2048).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ??
      "windows-1252";
    try {
      return new TextDecoder(named).decode(bytes);
    } catch {
      return new TextDecoder("windows-1252").decode(bytes);
    }
  }
}

export async function readDocument(
  bytes: Uint8Array,
  options: ReadOptions,
): Promise<DocumentText> {
  const { room, locale } = options;
  if (room <= 0) throw new DocumentError("full");
  const { title, text, pages } = await readAny(bytes, options);
  if (!text.trim()) throw new DocumentError("empty");
  return { title, ...cut(text, room, locale, pages) };
}

async function readAny(bytes: Uint8Array, options: ReadOptions): Promise<Found> {
  const { recognise, locale, contentType = "" } = options;
  const plain = (text: string) => ({ title: "", text });

  if (ascii(bytes, 0, 1024).includes("%PDF-")) return readPdf(bytes, options);
  if (startsWith(bytes, "PK\x03\x04")) return plain((await import("./office")).officeText(bytes, options.room));
  if (startsWith(bytes, "\xd0\xcf\x11\xe0")) {
    // A recent file with a password is wrapped in the old format.
    const wrapped = new TextDecoder("utf-16le").decode(bytes).includes("EncryptedPackage");
    throw new DocumentError(wrapped ? "locked" : "legacy");
  }
  if (startsWith(bytes, "{\\rtf")) throw new DocumentError("legacy");
  if (isPicture(bytes)) {
    if (!recognise) throw new DocumentError("scan");
    options.onScan?.(1, 1);
    const text = await recognise(new Blob([bytes.slice()]));
    return plain(text && `${pictureNote(locale)}\n\n${text}`);
  }

  const utf16 = startsWith(bytes, "\xff\xfe") || startsWith(bytes, "\xfe\xff");
  if (!utf16 && bytes.subarray(0, 4096).includes(0)) throw new DocumentError("unsupported");
  const text = decodeText(bytes, contentType);
  if (/\bx?html\b/i.test(contentType) || /^\s*(?:<\?xml[^>]*>\s*)?<(?:!doctype html|html)\b/i.test(text)) {
    return (await import("./html")).htmlText(text);
  }
  return plain(tidy(text));
}

async function readPdf(bytes: Uint8Array, options: ReadOptions): Promise<Found> {
  const { room, locale, recognise, onScan } = options;
  const { extractText, getDocumentProxy } = await import("unpdf");
  // The reader takes the bytes for itself and leaves the original empty.
  const pdf = await getDocumentProxy(bytes.slice()).catch((cause: unknown) => {
    const name = cause instanceof Error ? cause.name : "";
    throw new DocumentError(name === "PasswordException" ? "locked" : "damaged");
  });

  try {
    const pages: string[] = [];
    const scans: number[] = [];
    let length = 0;
    // A long document is read only as far as it can be kept.
    while (pages.length < pdf.numPages && length <= room) {
      const number = pages.length + 1;
      const { text } = await extractText(pdf, { pages: [number], mergePages: true });
      if (text.trim().length < MIN_PAGE) scans.push(number);
      pages.push(tidy(text));
      length += text.length;
    }
    if (scans.length === pages.length && !recognise) throw new DocumentError("scan");

    const readable = recognise ? scans.slice(0, MAX_SCANS) : [];
    for (const number of readable) {
      onScan?.(readable.indexOf(number) + 1, readable.length);
      const text = await recognise!(await pdf.getPage(number));
      if (text) pages[number - 1] = text;
    }
    if (pages.every((page) => !page)) throw new DocumentError("empty");

    const labelled = pages.map((page, index) =>
      page
        ? `[Page ${index + 1}]\n${page}`
        : tx(
            locale,
            `[Page ${index + 1}: no text read]`,
            `[Page ${index + 1} : aucun texte lu]`,
          ),
    );
    const text = [
      ...(readable.length > 0 ? [pictureNote(locale)] : []),
      ...(pdf.numPages > 1 ? labelled : pages),
    ].join("\n\n");
    return { title: "", text, pages: pdf.numPages };
  } finally {
    await pdf.cleanup();
  }
}

function pictureNote(locale: Locale): string {
  return tx(
    locale,
    "[Text read from a picture: it can hold mistakes, and tables can be missing]",
    "[Texte lu sur une image : il peut contenir des erreurs, et des tableaux peuvent manquer]",
  );
}

/** Says in the text itself that it stops there: the model has to know it too. */
function cut(text: string, room: number, locale: Locale, pages?: number) {
  if (text.length <= room) return { text, cut: false };
  const line = text.lastIndexOf("\n", room);
  const kept = text.slice(0, line > room * 0.8 ? line : room).trimEnd();
  const last = pages && [...kept.matchAll(/^\[Page (\d+)/gm)].at(-1)?.[1];
  const place = last ? tx(locale, ` at page ${last} of ${pages}`, ` à la page ${last} sur ${pages}`) : "";
  return {
    text: `${kept}\n\n${tx(
      locale,
      `[Document cut here${place}: the rest was too long and is not included]`,
      `[Document coupé ici${place} : la suite, trop longue, n'est pas incluse]`,
    )}`,
    cut: true,
  };
}
