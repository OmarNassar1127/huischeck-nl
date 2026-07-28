import type { ReactNode } from "react";
import { cx } from "@/lib/format";

/**
 * Minimal Markdown renderer for LLM-generated prose — e.g. the Gemini
 * erfpacht cross-check, which arrives as real Markdown (bullet lists, bold,
 * links) and otherwise renders as a wall of literal `**` and `[](...)`.
 *
 * Deliberately tiny and dependency-free: it covers only what the model
 * actually emits — paragraphs, `* ` / `- ` bullets, `**bold**`, `*italic*`
 * and `[label](url)` links. Anything fancier is not worth a parser.
 */

/** Render `**bold**`, `*italic*` and `[label](url)` within one line of text. */
function renderInline(text: string): ReactNode[] {
  // Fresh regex per call — a shared /g/ regex carries lastIndex between calls.
  const inline = /\*\*([^*]+)\*\*|\*([^*\n]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;

  while ((m = inline.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push(
        <strong key={key++} className="font-semibold text-ink">
          {m[1]}
        </strong>,
      );
    } else if (m[2] !== undefined) {
      out.push(<em key={key++}>{m[2]}</em>);
    } else if (m[3] !== undefined && m[4] !== undefined) {
      // Never trust an LLM-provided URL — only http(s) becomes a link.
      const href = /^https?:\/\//i.test(m[4]) ? m[4] : null;
      out.push(
        href ? (
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-accent hover:underline"
          >
            {m[3]}
          </a>
        ) : (
          m[3]
        ),
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  let key = 0;

  const flushPara = () => {
    if (para.length > 0) {
      blocks.push(<p key={key++}>{renderInline(para.join(" "))}</p>);
      para = [];
    }
  };
  const flushList = () => {
    if (list.length > 0) {
      const items = list;
      blocks.push(
        <ul key={key++} className="flex flex-col gap-1.5">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2">
              <span
                aria-hidden
                className="mt-[0.5rem] h-1 w-1 shrink-0 rounded-full bg-brand-400"
              />
              <span className="min-w-0">{renderInline(item)}</span>
            </li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = /^[*-]\s+(.+)$/.exec(line);
    if (bullet) {
      flushPara();
      list.push(bullet[1] ?? "");
    } else if (line === "") {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();

  return (
    <div className={cx("flex flex-col gap-2.5 leading-relaxed", className)}>
      {blocks}
    </div>
  );
}
