import { strFromU8, unzipSync, type Unzipped } from "fflate";
import { DocumentError } from "./error";
import { htmlText } from "./html";
import { TextBuilder } from "./text-builder";
import { tidy } from "./tidy";

/**
 * Word, Excel, PowerPoint, OpenDocument and EPUB files are zip archives of XML. Only their text is
 * wanted, so the XML is read in one pass, without building a tree.
 */

/** A small archive can hold an enormous file. */
const MAX_UNPACKED = 80_000_000;
/** The most a cell can hold in Excel. */
const MAX_CELL = 32_767;

type Visitor = {
  open?: (tag: string, attributes: string) => void;
  close?: (tag: string) => void;
  text?: (value: string) => void;
};

function walk(xml: string, { open, close, text }: Visitor) {
  // Each part of the pattern ends where the next one starts, so a broken file is not read twice.
  for (const match of xml.matchAll(/<(\/?)([\w:.-]+)(?=[\s/>])([^<>]*?)(\/?)>|[^<]+/g)) {
    const [token, closing, tag, attributes, single] = match;
    if (!tag) text?.(decode(token));
    else if (closing) close?.(tag);
    else {
      open?.(tag, attributes);
      if (single) close?.(tag);
    }
  }
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
    if (name) return NAMED[name] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function attribute(attributes: string, name: string): string {
  return decode(attributes.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ?? "");
}

type Layout = {
  /** Tags that hold the words. */
  words: string[];
  paragraphs: string[];
  cell: string;
  row: string;
  breaks: string[];
  tabs: string[];
  items: string[];
  skip: string[];
};

const WORD: Layout = {
  words: ["w:t"],
  paragraphs: ["w:p"],
  cell: "w:tc",
  row: "w:tr",
  breaks: ["w:br", "w:cr"],
  tabs: ["w:tab"],
  items: ["w:numPr"],
  // A text box is stored twice, the second time for old versions. Tab stops are not tabs.
  skip: ["mc:Fallback", "w:tabs"],
};
const SLIDE: Layout = {
  words: ["a:t"],
  paragraphs: ["a:p"],
  cell: "a:tc",
  row: "a:tr",
  breaks: ["a:br"],
  tabs: [],
  items: [],
  skip: ["mc:Fallback"],
};
const OPEN: Layout = {
  words: ["text:p", "text:h"],
  paragraphs: ["text:p", "text:h"],
  cell: "table:table-cell",
  row: "table:table-row",
  breaks: ["text:line-break"],
  tabs: ["text:tab"],
  items: ["text:list-item"],
  skip: ["office:annotation", "text:tracked-changes"],
};

function flow(xml: string, layout: Layout): string {
  const out = new TextBuilder();
  let reading = 0;
  let skipping = 0;
  walk(xml, {
    open(tag, attributes) {
      if (layout.skip.includes(tag)) skipping += 1;
      if (skipping) return;
      if (layout.words.includes(tag)) reading += 1;
      if (tag === layout.cell) out.openCell();
      if (layout.items.includes(tag) && !out.inTable) out.addBullet();
      if (layout.tabs.includes(tag)) out.add("\t");
      if (layout.breaks.includes(tag)) out.endLine();
      if (tag === "text:s") {
        out.add(" ".repeat(Math.min(Number(attribute(attributes, "text:c")) || 1, 20)));
      }
      if (tag === "draw:page") {
        out.endLine();
        out.endLine();
      }
    },
    close(tag) {
      if (layout.skip.includes(tag)) {
        skipping -= 1;
        return;
      }
      if (skipping) return;
      if (layout.words.includes(tag)) reading -= 1;
      if (layout.paragraphs.includes(tag)) out.endLine();
      if (tag === layout.cell) out.closeCell();
      if (tag === layout.row) out.endRow();
    },
    text(value) {
      if (reading && !skipping) out.add(value);
    },
  });
  return out.toString();
}

/** Formats that show a number as a date or a time. */
function isDateFormat(id: number, code: string | undefined): boolean {
  if (code === undefined) return (id >= 14 && id <= 22) || (id >= 45 && id <= 47);
  return /[dmyhs]/i.test(code.replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "").replace(/general/i, ""));
}

function dateStyles(xml: string): boolean[] {
  const codes = new Map<number, string>();
  const styles: boolean[] = [];
  let inCells = false;
  walk(xml, {
    open(tag, attributes) {
      if (tag === "numFmt") {
        codes.set(Number(attribute(attributes, "numFmtId")), attribute(attributes, "formatCode"));
      }
      if (tag === "cellXfs") inCells = true;
      if (tag === "xf" && inCells) {
        const id = Number(attribute(attributes, "numFmtId"));
        styles.push(isDateFormat(id, codes.get(id)));
      }
    },
    close(tag) {
      if (tag === "cellXfs") inCells = false;
    },
  });
  return styles;
}

/** Excel counts days: 46054.5 is noon on 1 February 2026. */
function showDate(days: number, from1904: boolean): string {
  const date = new Date(Math.round((days + (from1904 ? 1462 : 0) - 25569) * 86_400) * 1000);
  if (Number.isNaN(date.getTime())) return String(days);
  const [day, time] = date.toISOString().split("T");
  if (days < 1) return time.slice(0, 5);
  return days % 1 ? `${day} ${time.slice(0, 5)}` : day;
}

function columnOf(reference: string): number {
  return [...(reference.match(/^[A-Z]{1,3}/)?.[0] ?? "")].reduce(
    (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
    0,
  );
}

type Workbook = { shared: string[]; dates: boolean[]; from1904: boolean };

/** Reads the rows until `room` characters are found. */
function sheetText(xml: string, { shared, dates, from1904 }: Workbook, room: number): string {
  const rows: string[] = [];
  let length = 0;
  let row: string[] = [];
  let column = 0;
  let type = "";
  let isDate = false;
  let value = "";
  let formula = "";
  let inside = "";
  walk(xml, {
    open(tag, attributes) {
      if (tag === "row") {
        row = [];
        column = 0;
      }
      if (tag === "c") {
        column = columnOf(attribute(attributes, "r")) || column + 1;
        type = attribute(attributes, "t");
        isDate = dates[Number(attribute(attributes, "s"))] ?? false;
        value = formula = "";
      }
      if (tag === "v" || tag === "t" || tag === "f") inside = tag;
    },
    text(part) {
      if (inside === "f") formula += part;
      else if (inside) value += part;
    },
    close(tag) {
      if (tag === inside) inside = "";
      if (length > room) return;
      if (tag === "c" && column <= 16_384) {
        const number = type === "" || type === "n" ? Number(value) : NaN;
        const text =
          value === ""
            ? // Not worked out yet: the formula says more than an empty cell.
              formula && `=${formula}`
            : type === "s"
              ? (shared[Number(value)] ?? "")
              : type === "b"
                ? value === "1"
                  ? "TRUE"
                  : "FALSE"
                : Number.isNaN(number)
                  ? value
                  : isDate
                    ? showDate(number, from1904)
                    : String(Number(number.toPrecision(15)));
        // Many sheets are formatted far beyond their last value.
        if (text) row[column - 1] = text.slice(0, MAX_CELL);
        length += Math.min(text.length, MAX_CELL);
      }
      if (tag === "row") {
        const cells = Array.from(row, (text) => (text ?? "").replace(/\s+/g, " ").trim());
        if (cells.some(Boolean)) {
          rows.push(cells.join(" | "));
          length += cells.length * 3;
        }
      }
    },
  });
  return rows.join("\n");
}

function sharedTexts(xml: string): string[] {
  const texts: string[] = [];
  let current = "";
  let reading = false;
  let phonetic = false;
  walk(xml, {
    open(tag) {
      if (tag === "si") current = "";
      if (tag === "rPh") phonetic = true;
      if (tag === "t") reading = !phonetic;
    },
    close(tag) {
      if (tag === "t") reading = false;
      if (tag === "rPh") phonetic = false;
      if (tag === "si") texts.push(current);
    },
    text(value) {
      if (reading) current += value;
    },
  });
  return texts;
}

/** Where each part named by a relationship file is kept. */
function targets(xml: string, folder: string): Map<string, string> {
  const found = new Map<string, string>();
  walk(xml, {
    open(tag, attributes) {
      if (tag !== "Relationship") return;
      const target = attribute(attributes, "Target");
      found.set(
        attribute(attributes, "Id"),
        target.startsWith("/") ? target.slice(1) : `${folder}/${target}`,
      );
    },
  });
  return found;
}

/** A damaged file can name the same part thousands of times. */
function onceEach(read: Archive["read"], places: Map<string, string>): (id: string) => string {
  return (id) => {
    const place = places.get(id) ?? "";
    places.delete(id);
    return read(place);
  };
}

type Archive = { names: string[]; read: (name: string) => string };

function openArchive(bytes: Uint8Array): Archive {
  const names: string[] = [];
  let files: Unzipped;
  try {
    let size = 0;
    files = unzipSync(bytes, {
      filter({ name, originalSize }) {
        names.push(name);
        // Pictures, sounds and fonts hold no text.
        if (!/(?:\.(?:xml|rels|opf|x?html?)|^mimetype)$/i.test(name)) return false;
        size += originalSize;
        if (size > MAX_UNPACKED) throw new DocumentError("large");
        return true;
      },
    });
  } catch (cause) {
    throw cause instanceof DocumentError ? cause : new DocumentError("damaged");
  }
  return { names, read: (name) => (files[name] ? strFromU8(files[name]) : "") };
}

function workbookText({ read }: Archive, room: number): string {
  const book = read("xl/workbook.xml");
  const readOnce = onceEach(read, targets(read("xl/_rels/workbook.xml.rels"), "xl"));
  const workbook = {
    shared: sharedTexts(read("xl/sharedStrings.xml")),
    dates: dateStyles(read("xl/styles.xml")),
    from1904: false,
  };
  const sheets: string[] = [];
  let left = room;
  walk(book, {
    open(tag, attributes) {
      if (tag === "workbookPr") {
        workbook.from1904 = /^(?:1|true)$/.test(attribute(attributes, "date1904"));
      }
      if (tag !== "sheet" || left < 0) return;
      const text = sheetText(readOnce(attribute(attributes, "r:id")), workbook, left);
      left -= text.length;
      if (text) sheets.push(`[${attribute(attributes, "name")}]\n${text}`);
    },
  });
  return sheets.join("\n\n");
}

/** The slides in the order they are shown, which is not always the order of their file names. */
function slidesText({ read }: Archive): string {
  const readOnce = onceEach(read, targets(read("ppt/_rels/presentation.xml.rels"), "ppt"));
  const slides: string[] = [];
  walk(read("ppt/presentation.xml"), {
    open(tag, attributes) {
      if (tag !== "p:sldId") return;
      slides.push(flow(readOnce(attribute(attributes, "r:id")), SLIDE));
    },
  });
  if (!slides.some(Boolean)) return "";
  return slides.map((text, index) => `[Page ${index + 1}]\n${text}`).join("\n\n");
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function bookText({ read }: Archive): string {
  const index = read("META-INF/container.xml").match(/full-path="([^"]+)"/)?.[1] ?? "";
  const folder = index.includes("/") ? index.replace(/[^/]*$/, "") : "";
  const files = new Map<string, string>();
  const readOnce = onceEach(read, files);
  const chapters: string[] = [];
  walk(read(index), {
    open(tag, attributes) {
      const name = tag.replace(/^opf:/, "");
      if (name === "item") {
        const file = folder + decodePath(attribute(attributes, "href"));
        files.set(attribute(attributes, "id"), file);
      }
      if (name === "itemref") {
        chapters.push(htmlText(readOnce(attribute(attributes, "idref"))).text);
      }
    },
  });
  return chapters.filter(Boolean).join("\n\n");
}

export function officeText(bytes: Uint8Array, room: number): string {
  const archive = openArchive(bytes);
  const has = (name: string) => archive.names.includes(name);
  if (has("word/document.xml")) {
    return tidy(
      [archive.read("word/document.xml"), archive.read("word/footnotes.xml")]
        .map((xml) => flow(xml, WORD))
        .join("\n\n"),
    );
  }
  if (has("xl/workbook.xml")) return workbookText(archive, room);
  if (has("ppt/presentation.xml")) return slidesText(archive);
  if (has("META-INF/container.xml")) return bookText(archive);
  if (has("content.xml")) return flow(archive.read("content.xml"), OPEN);
  throw new DocumentError("unsupported");
}
