/** Why a document gives no text. Each reason has its own sentence in `i18n.ts`. */
export type Reason =
  | "address"
  | "damaged"
  | "empty"
  | "full"
  | "image"
  | "large"
  | "legacy"
  | "locked"
  | "refused"
  | "scan"
  | "unsupported";

export class DocumentError extends Error {
  constructor(readonly reason: Reason) {
    super(`document not read: ${reason}`);
  }
}
