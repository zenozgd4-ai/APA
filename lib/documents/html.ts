import { Tokenizer } from "htmlparser2";
import { TextBuilder } from "./text-builder";

/** Shorter than this, the marked part of a page is a teaser: the whole page is read instead. */
const MIN_ARTICLE = 500;
/** What surrounds a page's own text, or is not text. Some sites put a whole page in one form. */
const SKIPPED = new Set(
  "nav footer aside button select textarea svg iframe noscript template script style".split(" "),
);
const ARTICLE = new Set(["main", "article"]);
const LINES = new Set("div li dt dd tr".split(" "));
const PARAGRAPHS = new Set(
  "p h1 h2 h3 h4 h5 h6 ul ol dl table form blockquote pre section article main header figure figcaption address details summary hr".split(
    " ",
  ),
);

function ignore() {}

/**
 * The words of a web page, without its menus. The page is read tag by tag, without building its
 * tree: a hostile page can nest tags by the million, and a tree of them would block the server.
 */
export function htmlText(html: string): { title: string; text: string } {
  const page = new TextBuilder();
  const article = new TextBuilder();
  let title = "";
  let inTitle = false;
  let skipped = 0;
  let inArticle = 0;
  let preformatted = 0;
  let lastOpened = "";
  /** For each open table, whether one of its cells is open: closing a cell is optional. */
  const tables: boolean[] = [];

  const write = (change: (builder: TextBuilder) => void) => {
    change(page);
    if (inArticle > 0) change(article);
  };
  const closeCell = () => {
    if (!tables.at(-1)) return;
    tables[tables.length - 1] = false;
    write((builder) => builder.closeCell());
  };
  const breakLine = (name: string) => {
    if (LINES.has(name)) write((builder) => builder.startLine());
    if (PARAGRAPHS.has(name)) write((builder) => builder.startLine(true));
  };
  const text = (value: string) => {
    if (inTitle) title += value;
    else if (skipped === 0) {
      write((builder) => (preformatted > 0 ? builder.add(value) : builder.addFlowing(value)));
    }
  };

  const open = (name: string) => {
    lastOpened = name;
    if (name === "title") inTitle = skipped === 0 && !title;
    if (SKIPPED.has(name)) skipped += 1;
    if (skipped > 0) return;
    if (name === "td" || name === "th" || name === "tr") closeCell();
    if (ARTICLE.has(name)) inArticle += 1;
    if (name === "pre") preformatted += 1;
    breakLine(name);
    if (name === "table") tables.push(false);
    if ((name === "td" || name === "th") && tables.length > 0) {
      tables[tables.length - 1] = true;
      write((builder) => builder.openCell());
    }
    if (name === "li") write((builder) => builder.addBullet());
    if (name === "br") write((builder) => builder.endLine());
  };
  const close = (name: string) => {
    if (name === "title") inTitle = false;
    if (SKIPPED.has(name)) {
      skipped = Math.max(0, skipped - 1);
      return;
    }
    if (skipped > 0) return;
    if (name === "td" || name === "th" || name === "tr" || name === "table") closeCell();
    if (name === "table") tables.pop();
    if (name === "tr") write((builder) => builder.endRow());
    else if (name === "li") write((builder) => builder.endItem());
    else breakLine(name);
    if (name === "pre") preformatted = Math.max(0, preformatted - 1);
    if (ARTICLE.has(name)) inArticle = Math.max(0, inArticle - 1);
  };

  const tokenizer = new Tokenizer(
    { decodeEntities: true },
    {
      onopentagname: (start, end) => open(html.slice(start, end).toLowerCase()),
      onclosetag: (start, end) => close(html.slice(start, end).toLowerCase()),
      onselfclosingtag: () => {
        if (lastOpened === "svg") close("svg");
      },
      ontext: (start, end) => text(html.slice(start, end)),
      ontextentity: (code) => text(String.fromCodePoint(code)),
      onopentagend: ignore,
      onattribname: ignore,
      onattribdata: ignore,
      onattribentity: ignore,
      onattribend: ignore,
      oncdata: ignore,
      oncomment: ignore,
      ondeclaration: ignore,
      onprocessinginstruction: ignore,
      onend: ignore,
    },
  );
  tokenizer.write(html);
  tokenizer.end();

  const main = article.toString();
  return {
    title: title.replace(/\s+/g, " ").trim(),
    text: main.length >= MIN_ARTICLE ? main : page.toString(),
  };
}
