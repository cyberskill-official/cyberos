"use client";

import { FileText } from "lucide-react";
import { useState } from "react";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { getSpecCard, type SpecCard } from "@/lib/api";

/** A citation `[Tên tài liệu](SPEC_ID)` as an inline pill (issue 3.4); hovering, focusing, tapping or clicking it
 * shows the spec's card, fetched the first time it opens. */
export function CitationBadge({ specId, title }: { specId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<SpecCard | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next || card) return;
    setFailure(null);
    getSpecCard(specId).then(setCard, (e) => setFailure(e instanceof Error ? e.message : String(e)));
  };

  return (
    <HoverCard open={open} onOpenChange={toggle}>
      <HoverCardTrigger
        delay={150}
        render={<button type="button" onClick={() => toggle(!open)} />}
        aria-label={`Tài liệu ${specId}: ${title}`}
        className="mx-0.5 inline-flex max-w-[18rem] items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 align-[0.05em] text-xs leading-4 font-medium text-blue-700 shadow-xs hover:bg-blue-100 focus-visible:ring-2 focus-visible:ring-blue-400/50 focus-visible:outline-none dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300"
      >
        <FileText className="size-3 shrink-0" />
        <span className="truncate">{title || specId}</span>
        <span className="shrink-0 font-mono text-[0.7rem] opacity-70">{specId}</span>
      </HoverCardTrigger>
      <HoverCardContent className="w-72">
        <SpecCardBody specId={specId} card={card} failure={failure} />
      </HoverCardContent>
    </HoverCard>
  );
}

export function SpecCardBody({ specId, card, failure }: { specId: string; card: SpecCard | null; failure: string | null }) {
  if (failure) return <p className="text-xs text-destructive">Không tải được {specId}: {failure}</p>;
  if (!card) return <p className="animate-pulse text-xs text-muted-foreground">Đang tải {specId}…</p>;
  const approved = card.status.toUpperCase() === "APPROVED";
  return (
    <dl className="space-y-1.5 text-xs">
      <div>
        <dt className="sr-only">Tên spec</dt>
        <dd className="text-sm font-semibold">{card.title}</dd>
        <dd className="font-mono text-muted-foreground">{card.spec_id}</dd>
      </div>
      <div className="flex gap-2">
        <dt className="text-muted-foreground">Người tạo:</dt>
        <dd>{card.owner ?? "—"}</dd>
      </div>
      <div className="flex items-center gap-2">
        <dt className="text-muted-foreground">Trạng thái:</dt>
        <dd>
          <span
            className={
              approved
                ? "rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800"
                : "rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800"
            }
          >
            {approved ? "Approved" : card.status}
          </span>
        </dd>
      </div>
    </dl>
  );
}
