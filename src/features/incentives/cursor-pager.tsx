import { useState } from "react";
import { Button } from "@/components/ui/button";

// Only previously visited cursors are needed for Previous. Requests never use page numbers.
export function useCursorPager<T extends string | number>(scope = "") {
  const [history, setHistory] = useState<{ scope: string; cursors: T[] }>({ scope, cursors: [] });
  const cursors = history.scope === scope ? history.cursors : [];
  return {
    cursor: cursors.at(-1),
    page: cursors.length + 1,
    reset: () => setHistory({ scope, cursors: [] }),
    previous: () => setHistory({ scope, cursors: cursors.slice(0, -1) }),
    next: (cursor: T) => setHistory({ scope, cursors: [...cursors, cursor] }),
  };
}

export function CursorPager({ label, page, hasNext, busy, previous, next }: {
  label: string;
  page: number;
  hasNext: boolean;
  busy: boolean;
  previous: () => void;
  next: () => void;
}) {
  if (page === 1 && !hasNext && !busy) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-end gap-2 border-t p-2">
      <Button size="sm" variant="outline" disabled={page === 1} onClick={previous}>Previous</Button>
      <span className="px-1 text-sm text-muted-foreground" role="status">
        {busy ? `Loading page ${page}…` : `Page ${page}`}
      </span>
      <Button size="sm" variant="outline" disabled={!hasNext || busy} onClick={next}>Next</Button>
    </nav>
  );
}
