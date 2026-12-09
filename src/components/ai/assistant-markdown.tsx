"use client";

import { memo } from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/components/ui/utils";

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function sanitizeMarkdownHref(rawHref?: string): string {
  if (!rawHref) return "";
  const trimmed = rawHref.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  if (trimmed.startsWith("#")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? trimmed : "";
  } catch {
    return "";
  }
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="text-base font-semibold tracking-tight text-foreground [&:not(:first-child)]:mt-3.5 mb-1.5">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-[15px] font-semibold tracking-tight text-foreground [&:not(:first-child)]:mt-3 mb-1.5">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-sm font-semibold text-foreground [&:not(:first-child)]:mt-2.5 mb-1">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-sm font-medium text-foreground [&:not(:first-child)]:mt-2 mb-1">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="leading-6 text-foreground [&:not(:first-child)]:mt-2">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="my-2 list-disc space-y-1 pl-5 text-foreground">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2 list-decimal space-y-1 pl-5 text-foreground">{children}</ol>
  ),
  li: ({ children }) => (
    <li className="leading-6 [&>p]:mt-0 [&>p]:mb-1">{children}</li>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 border-l-2 border-primary/50 pl-3 text-muted-foreground italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-border" />,
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">{children}</strong>
  ),
  em: ({ children }) => <em className="italic">{children}</em>,
  pre: ({ children }) => (
    <pre className="my-2.5 overflow-x-auto rounded-lg border border-border bg-muted/70 p-3 font-mono text-xs leading-5 text-foreground [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">
      {children}
    </pre>
  ),
  code: ({ className, children }) => (
    <code
      className={cn(
        "rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground",
        className
      )}
    >
      {children}
    </code>
  ),
  a: ({ href, children }) => {
    const safeHref = sanitizeMarkdownHref(href);
    if (!safeHref) {
      return <span>{children}</span>;
    }
    if (safeHref.startsWith("/") || safeHref.startsWith("#")) {
      return (
        <Link
          href={safeHref}
          className="font-medium text-primary underline underline-offset-2 hover:text-primary-hover"
        >
          {children}
        </Link>
      );
    }
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-primary underline underline-offset-2 hover:text-primary-hover"
      >
        {children}
      </a>
    );
  },
  table: ({ children }) => (
    <div className="my-2.5 overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/60">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-b border-border last:border-b-0">{children}</tr>,
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold text-foreground">{children}</th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 text-foreground/90 tabular-nums">{children}</td>
  ),
};

interface AssistantMarkdownProps {
  content: string;
  className?: string;
}

export const AssistantMarkdown = memo(function AssistantMarkdown({
  content,
  className,
}: AssistantMarkdownProps) {
  return (
    <div className={cn("min-w-0 text-sm break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url) => sanitizeMarkdownHref(url)}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
