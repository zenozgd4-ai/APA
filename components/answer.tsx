import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

/** Headings sit below the "Result" title. Tables scroll on their own. */
const COMPONENTS: Components = {
  h1: "h4",
  h2: "h4",
  h3: "h5",
  h4: "h6",
  h5: "h6",
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ),
  table: ({ children }) => (
    <div className="answer-table" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
};

/** In "3*4*5" the stars multiply. Read as italics, they would vanish from the sum. */
function keepProducts(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2
        ? part
        : part.replace(/(\d)(\*+)(?=\d)/g, (_, digit: string, stars: string) =>
            digit + stars.replaceAll("*", "\\*"),
          ),
    )
    .join("");
}

/**
 * A model's answer with its bold text, lists and tables. HTML in it stays text,
 * and images are left out, since loading one would contact another site.
 */
export default function Answer({ text }: { text: string }) {
  return (
    <div className="answer" dir="auto">
      <Markdown
        remarkPlugins={[[remarkGfm, { singleTilde: false }], remarkBreaks]}
        components={COMPONENTS}
        disallowedElements={["img"]}
      >
        {keepProducts(text)}
      </Markdown>
    </div>
  );
}
