"use client";
// The heading of a page that can replace another one: "Not found" and "Not allowed". A new read of a page gives one of them when the
// person's right ended. The control that had the focus is gone, and so is the message of its result. The focus goes to this heading, so
// that a keyboard or screen reader user is told the new state (REQ-UI-01, DEC-146; DEC-248 clause 4).
import { useEffect, useRef, type ReactNode } from "react";

export function ArrivalHeading({ children }: { children: ReactNode }) {
  const at = useRef<HTMLHeadingElement>(null);
  useEffect(() => { at.current?.focus(); }, []);
  return <h1 tabIndex={-1} ref={at}>{children}</h1>;
}
