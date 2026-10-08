"use client";

import { marked } from "marked";
import { Children, isValidElement, memo, useMemo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { CodeBlock } from "@/components/markdown/code-block";

/** Top-level Markdown blocks (paragraph, list, table, code fence…), as written. While an answer streams only the last
 * block changes, so the others keep their rendering (issue 3.3: no lag on long answers). */
export function splitBlocks(text: string): string[] {
  return marked.lexer(text).map((token) => token.raw);
}

function codeOf(children: ReactNode): { language?: string; code: string } {
  const child = Children.toArray(children)[0];
  if (!isValidElement<{ className?: string; children?: ReactNode }>(child)) return { code: String(children ?? "") };
  const language = /language-([\w+#.-]+)/.exec(child.props.className ?? "")?.[1];
  return { language, code: String(child.props.children ?? "").replace(/\n$/, "") };
}

export const markdownComponents: Components = {
  pre: ({ children }) => <CodeBlock {...codeOf(children)} />,
  code: ({ className, children }) => (
    <code className={className ?? "rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"}>{children}</code>
  ),
  // a wide table scrolls inside its own frame and never widens the chat (issue 3.3)
  table: ({ children }) => (
    <div className="my-3 max-w-full overflow-x-auto rounded-md border" data-table-scroll>
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted">{children}</thead>,
  tr: ({ children }) => <tr className="border-b last:border-b-0 even:bg-muted/40">{children}</tr>,
  th: ({ children, style }) => (
    <th style={style} className="border-r px-3 py-2 text-left font-semibold whitespace-nowrap last:border-r-0">
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border-r px-3 py-2 align-top last:border-r-0">
      {children}
    </td>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
      {children}
    </a>
  ),
  p: ({ children }) => <p className="my-2 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-6">{children}</ol>,
  h1: ({ children }) => <h1 className="mt-4 mb-2 text-xl font-semibold">{children}</h1>,
  h2: ({ children }) => <h2 className="mt-4 mb-2 text-lg font-semibold">{children}</h2>,
  h3: ({ children }) => <h3 className="mt-3 mb-1.5 text-base font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="mt-3 mb-1 font-semibold">{children}</h4>,
  blockquote: ({ children }) => <blockquote className="my-2 border-l-4 pl-3 text-muted-foreground">{children}</blockquote>,
  hr: () => <hr className="my-4" />,
};

const Block = memo(
  function Block({ content, components }: { content: string; components: Components }) {
    return (
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    );
  },
  (a, b) => a.content === b.content && a.components === b.components,
);

/** Renders an answer as GitHub-flavoured Markdown, block by block. `components` overrides elements (citations, 3.4). */
export const Markdown = memo(function Markdown({ text, components = markdownComponents }: { text: string; components?: Components }) {
  const blocks = useMemo(() => splitBlocks(text), [text]);
  return (
    <div className="min-w-0 text-sm">
      {blocks.map((block, i) => (
        <Block key={i} content={block} components={components} />
      ))}
    </div>
  );
});
