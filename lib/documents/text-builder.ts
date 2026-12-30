import { tidy } from "./tidy";

/** A longer cell with several lines is a piece of the layout, not a value in a table. */
const MAX_CELL = 200;

/** Collects the words of a document in reading order, and writes table rows as "a | b | c". */
export class TextBuilder {
  private lines: string[] = [];
  private row: string[] = [];
  private current = "";
  private cells = 0;
  /** The current line holds words. */
  private started = false;
  /** Kept apart, because looking at the end of a long text again and again is slow. */
  private endsWithSpace = true;
  /** An empty line is due before the next words. */
  private gap = false;
  /** A bullet is due before the next words. An item without words leaves no trace. */
  private bullet = false;

  add(text: string) {
    if (!text) return;
    if (!this.started && /\S/.test(text)) {
      this.started = true;
      this.addGap();
      if (this.bullet) this.current += "- ";
      this.bullet = false;
    }
    this.current += text;
    this.endsWithSpace = /\s/.test(text[text.length - 1]);
  }

  /** Same as `add`, with spaces and line breaks counting for one space, as on a web page. */
  addFlowing(text: string) {
    const flat = text.replace(/\s+/g, " ");
    this.add(this.endsWithSpace ? flat.trimStart() : flat);
  }

  addBullet() {
    this.startLine();
    this.gap = false;
    this.bullet = true;
  }

  endItem() {
    this.startLine();
    this.bullet = false;
  }

  /** Moves to a new line, unless nothing is written on this one. */
  startLine(gap = false) {
    if (this.started || this.row.length > 0) this.endLine();
    // The words that follow a bullet stay next to it.
    else if (this.bullet) return;
    this.gap ||= gap;
  }

  endLine() {
    if (this.cells === 0) this.flush();
    else {
      this.current += "\n";
      this.restart();
    }
  }

  openCell() {
    if (this.row.length === 0) this.addGap();
    this.cells += 1;
  }

  closeCell() {
    this.cells = Math.max(0, this.cells - 1);
    const text = this.current.trim();
    this.current = "";
    this.gap = false;
    this.restart();
    if (text.length > MAX_CELL && text.includes("\n")) {
      this.flush();
      this.lines.push(text);
    } else {
      this.row.push(text.replace(/\s+/g, " "));
    }
  }

  endRow() {
    this.flush();
  }

  get inTable(): boolean {
    return this.cells > 0;
  }

  toString(): string {
    this.flush();
    return tidy(this.lines.join("\n"));
  }

  private flush() {
    const row = [...this.row, this.current.trimEnd()];
    while (row.length > 1 && !row[row.length - 1]) row.pop();
    this.lines.push(row.join(" | "));
    this.row = [];
    this.current = "";
    this.restart();
  }

  private addGap() {
    if (!this.gap) return;
    this.gap = false;
    if (this.cells > 0) this.current += "\n";
    else this.lines.push("");
  }

  private restart() {
    this.started = false;
    this.endsWithSpace = true;
    this.bullet = false;
  }
}
