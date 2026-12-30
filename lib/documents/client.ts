import type { Locale } from "../engine/types";
import { DocumentError, type Reason } from "./error";
import type { DocumentText, ReadOptions } from "./read";

/** Larger files fill the memory of a phone. */
const MAX_FILE = 100_000_000;

type Options = Pick<ReadOptions, "locale" | "room" | "onScan">;

/** Reads a file chosen by the visitor, on their device. The readers load with the first file. */
export async function readFile(file: File, options: Options): Promise<DocumentText> {
  if (file.size > MAX_FILE) throw new DocumentError("large");
  const [{ readDocument }, { pictureReader }] = await Promise.all([
    import("./read"),
    import("./ocr"),
  ]);
  const pictures = pictureReader();
  try {
    return await readDocument(new Uint8Array(await file.arrayBuffer()), {
      ...options,
      contentType: file.type,
      recognise: pictures.recognise,
    });
  } finally {
    void pictures.close();
  }
}

/** Browsers cannot open other sites themselves, so this site's server does it. */
export async function readLink(
  url: string,
  options: { locale: Locale; room: number },
): Promise<DocumentText> {
  const response = await fetch("/api/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, ...options }),
  });
  if (response.ok) return (await response.json()) as DocumentText;
  if (response.status === 429) throw new Error("rate limited");
  const { reason } = (await response.json().catch(() => ({}))) as { reason?: Reason };
  throw new DocumentError(reason ?? "refused");
}
