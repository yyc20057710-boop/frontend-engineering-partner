"use client";

import React, { memo, useMemo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

const REMARK_PLUGINS = [remarkGfm];

function plainTextFromNode(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(plainTextFromNode).join("");
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return plainTextFromNode(props.children);
  }
  return "";
}

function PreWithCopy({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = useMemo(
    () => plainTextFromNode(children).replace(/\n$/, ""),
    [children],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="group relative my-2">
      <button
        type="button"
        onClick={() => void handleCopy()}
        className={cn(
          "absolute right-2 top-2 z-10 inline-flex h-8 items-center gap-1 rounded-md border border-zinc-300 bg-white/90 px-2 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur-sm",
          "opacity-100 transition-opacity hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
          "sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
          "dark:border-zinc-600 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800",
        )}
        aria-label={copied ? "已复制" : "复制代码"}
      >
        {copied ? (
          <>
            <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            已复制
          </>
        ) : (
          <>
            <Copy className="size-3.5 shrink-0" />
            复制
          </>
        )}
      </button>
      <pre className="overflow-x-auto rounded-lg bg-zinc-100 p-3 pb-3 pr-14 pt-10 text-xs dark:bg-zinc-900">
        {children}
      </pre>
    </div>
  );
}

const markdownComponents: Components = {
  pre({ children }) {
    return <PreWithCopy>{children}</PreWithCopy>;
  },
  code({ className, children, ...props }) {
    const match = /language-(\w+)/.exec(className || "");
    const isBlock = match;
    return isBlock ? (
      <code className={className} {...props}>
        {children}
      </code>
    ) : (
      <code
        className="rounded bg-zinc-200 px-1 py-0.5 text-xs dark:bg-zinc-800"
        {...props}
      >
        {children}
      </code>
    );
  },
};

const wrapperClass =
  "max-w-none space-y-2 text-sm leading-relaxed [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:ml-4 [&_h1]:text-base [&_h2]:text-sm [&_h3]:text-sm";

function MarkdownBodyImpl({ content }: { content: string }) {
  return (
    <div className={wrapperClass}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export const MarkdownBody = memo(
  MarkdownBodyImpl,
  (prev, next) => prev.content === next.content,
);

MarkdownBody.displayName = "MarkdownBody";
