"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { YLoader } from "@/components/ui/y-loader";

const MAX_PENDING_MS = 15000;
const SHOW_DELAY_MS = 100;

function isInternalNavigation(anchor: HTMLAnchorElement): boolean {
  if (!anchor.href) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  const nextUrl = new URL(anchor.href, window.location.href);
  if (nextUrl.origin !== window.location.origin) return false;
  if (
    nextUrl.pathname === window.location.pathname &&
    nextUrl.search === window.location.search
  ) {
    return false;
  }
  return true;
}

export function NavigationLoadingOverlay() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const fallbackTimerRef = useRef<number | null>(null);
  const showDelayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearShowDelay = () => {
      if (showDelayTimerRef.current !== null) {
        window.clearTimeout(showDelayTimerRef.current);
        showDelayTimerRef.current = null;
      }
    };

    const clearFallback = () => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (!isInternalNavigation(anchor)) return;

      clearShowDelay();
      showDelayTimerRef.current = window.setTimeout(() => {
        setVisible(true);
        showDelayTimerRef.current = null;
      }, SHOW_DELAY_MS);
      clearFallback();
      fallbackTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        fallbackTimerRef.current = null;
      }, MAX_PENDING_MS);
    };

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      clearShowDelay();
      clearFallback();
    };
  }, []);

  useEffect(() => {
    setVisible(false);
    if (showDelayTimerRef.current !== null) {
      window.clearTimeout(showDelayTimerRef.current);
      showDelayTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, [pathname, searchParams]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/72 px-4 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
    >
      <YLoader label="页面加载中" />
    </div>
  );
}
