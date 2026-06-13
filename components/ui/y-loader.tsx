"use client";

import { cn } from "@/lib/utils";

type YLoaderProps = {
  size?: number;
  label?: string;
  className?: string;
};

export function YLoader({
  size = 56,
  label = "页面加载中",
  className,
}: YLoaderProps) {
  return (
    <div
      className={cn("inline-flex flex-col items-center gap-2", className)}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        aria-hidden="true"
        className="drop-shadow-[0_0_14px_rgba(24,24,27,0.14)] dark:drop-shadow-[0_0_14px_rgba(244,244,245,0.14)]"
      >
        <path
          d="M16 14h16l8 14 8-14h16L48 44v22H32V44L16 14Z"
          className="fill-zinc-700/30 dark:fill-zinc-200/35"
        >
          <animate
            attributeName="fill-opacity"
            values="0.24;0.92;0.24"
            keyTimes="0;0.5;1"
            calcMode="spline"
            keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
            dur="3s"
            repeatCount="indefinite"
          />
        </path>
        <path
          d="M16 14h16l8 14 8-14h16L48 44v22H32V44L16 14Z"
          className="fill-zinc-950/95 dark:fill-zinc-50/95"
        >
          <animate
            attributeName="fill-opacity"
            values="0.2;0.82;0.2"
            keyTimes="0;0.5;1"
            calcMode="spline"
            keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
            dur="3s"
            begin="-1.5s"
            repeatCount="indefinite"
          />
        </path>
      </svg>
      <span className="text-xs text-zinc-500">{label}</span>
    </div>
  );
}
