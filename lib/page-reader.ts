import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIPv6, type LookupFunction } from "node:net";
import { pipeline, type Duplex, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { DocumentError } from "./documents/error";
import { readDocument, type DocumentText } from "./documents/read";
import { parseAddress } from "./engine/sources";
import type { Locale } from "./engine/types";

/**
 * Opens the pages and documents a visitor links to. The address comes from a stranger, so the
 * server only ever connects to public machines, on the usual ports, for a limited time and size.
 */

const WAIT = 15_000;
const MAX_BYTES = 20_000_000;
const MAX_REDIRECTS = 5;
/** Less text than this is a login wall, an error or a page drawn by a program, not a page. */
const MIN_PAGE_TEXT = 200;

const reserved = new BlockList();
for (const [start, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  reserved.addSubnet(start, bits, "ipv4");
}
// Public IPv6 addresses all start with 2 or 3. These ones lead elsewhere, or carry an IPv4 one.
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [start, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const) {
  reserved.addSubnet(start, bits, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  return isIPv6(address)
    ? publicV6.check(address, "ipv6") && !reserved.check(address, "ipv6")
    : !reserved.check(address, "ipv4");
}

/**
 * The connection is made to the very address that was checked. Checking the name beforehand would
 * let it point to another machine a moment later.
 */
const lookupPublic: LookupFunction = (name, options, done) => {
  lookup(name, { ...options, all: true }, (error, found) => {
    const allowed = error ? [] : found.filter(({ address }) => isPublicAddress(address));
    if (allowed.length === 0) done(error ?? new Error("private address"), "", 0);
    else if (options.all) done(null, allowed);
    else done(null, allowed[0].address, allowed[0].family);
  });
};

/** Shared documents open in an editor, which holds no text. Each has an address for the file. */
export function fileAddress(url: URL): URL {
  const google = url.pathname.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  if (url.hostname === "docs.google.com" && google) {
    const [, kind, id] = google;
    const file = {
      document: `export?format=docx`,
      spreadsheets: `export?format=xlsx`,
      presentation: `export/pptx`,
    }[kind];
    return new URL(`https://docs.google.com/${kind}/d/${id}/${file}`);
  }
  if (url.hostname === "drive.google.com") {
    const id = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{20,})/)?.[1] ?? url.searchParams.get("id");
    if (id) return new URL(`https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`);
  }
  if (url.hostname === "www.dropbox.com" && url.searchParams.has("dl")) {
    const file = new URL(url);
    file.searchParams.set("dl", "1");
    return file;
  }
  return url;
}

function open(url: URL, locale: Locale, signal: AbortSignal): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const { get } = url.protocol === "https:" ? https : http;
    get(
      url,
      {
        lookup: lookupPublic,
        signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; PageReader/1.0)",
          Accept: "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8",
          "Accept-Language": locale === "fr" ? "fr,en;q=0.7" : "en,fr;q=0.7",
          "Accept-Encoding": "gzip, deflate, br",
        },
      },
      resolve,
    ).on("error", reject);
  });
}

const UNPACK: Record<string, () => Duplex> = {
  gzip: createGunzip,
  br: createBrotliDecompress,
  deflate: createInflate,
};

function unpacked(response: http.IncomingMessage): Readable {
  const unpack = UNPACK[response.headers["content-encoding"] ?? ""]?.();
  // When one side fails, the other is closed too, and the reader is told.
  return unpack ? pipeline(response, unpack, () => {}) : response;
}

async function download(
  address: URL,
  locale: Locale,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const signal = AbortSignal.timeout(WAIT);
  let url = address;
  for (let turn = 0; turn <= MAX_REDIRECTS; turn += 1) {
    const response = await open(url, locale, signal);
    const { statusCode = 0, headers } = response;
    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      response.destroy();
      const next = parseAddress(new URL(headers.location, url).href);
      // A document that is not shared sends the reader to the sign-in page.
      if (!next || next.hostname === "accounts.google.com") throw new DocumentError("refused");
      url = next;
      continue;
    }
    if (statusCode !== 200) {
      response.destroy();
      throw new DocumentError("refused");
    }
    const parts: Buffer[] = [];
    let size = 0;
    // Counted once unpacked: a small answer can hold an enormous page.
    for await (const part of unpacked(response)) {
      size += part.length;
      if (size > MAX_BYTES) {
        response.destroy();
        throw new DocumentError("large");
      }
      parts.push(part);
    }
    return {
      bytes: new Uint8Array(Buffer.concat(parts)),
      contentType: headers["content-type"] ?? "",
    };
  }
  throw new DocumentError("refused");
}

export async function readPage(
  address: string,
  options: { locale: Locale; room: number },
): Promise<DocumentText> {
  const url = parseAddress(address);
  if (!url) throw new DocumentError("address");
  const { bytes, contentType } = await download(fileAddress(url), options.locale).catch(
    (cause: unknown) => {
      throw cause instanceof DocumentError ? cause : new DocumentError("refused");
    },
  );
  const page = await readDocument(bytes, { ...options, contentType });
  if (/html/i.test(contentType) && page.text.length < MIN_PAGE_TEXT) {
    throw new DocumentError("empty");
  }
  return page;
}
