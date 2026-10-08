"use client";

import { useCallback, useEffect, useRef } from "react";

export const NEAR_BOTTOM_PX = 48;

export function isNearBottom(el: { scrollTop: number; scrollHeight: number; clientHeight: number }): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX;
}

/** Follows the newest text only while the user stays at the bottom (issue 3.2): scrolling up, even slightly, stops
 * it at once; coming back to the bottom resumes it. `viewport` scrolls, `content` is what grows inside it. */
export function useAutoScroll() {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  useEffect(() => {
    const el = viewport.current;
    const inner = content.current;
    if (!el || !inner) return;
    let touchY = 0;
    // a scroll event comes only from the user or from our own jump to the bottom: content growth moves nothing
    const onScroll = () => {
      following.current = isNearBottom(el);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) following.current = false;
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      if ((e.touches[0]?.clientY ?? 0) > touchY) following.current = false; // finger down: reading upwards
    };
    const observer = new ResizeObserver(() => {
      if (following.current) el.scrollTop = el.scrollHeight;
    });
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    observer.observe(inner);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      observer.disconnect();
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    following.current = true;
    const el = viewport.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  return { viewport, content, scrollToBottom };
}
