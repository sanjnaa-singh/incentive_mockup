import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Same page chrome as Role management / Onboarding: soft gradient, header card with an icon tile. */
export function IncentivePage({
  icon: Icon,
  title,
  description,
  actions,
  children,
  embedded = false,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
  embedded?: boolean;
}) {
  const Container = embedded ? "div" : "main";

  return (
    <Container className={embedded ? "min-w-0 space-y-6" : "min-h-screen bg-gradient-to-br from-slate-50 via-background to-indigo-50/30 p-4 sm:p-6"}>
      <div className={embedded ? "min-w-0 space-y-6" : "mx-auto w-full max-w-7xl space-y-6"}>
        {!embedded && <header className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Icon className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">{title}</h1>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
            </div>
          </div>
          {actions}
        </header>}
        {embedded && actions ? <div className="flex flex-wrap justify-end gap-2">{actions}</div> : null}
        {children}
      </div>
    </Container>
  );
}

export const cardCls = "min-w-0 overflow-hidden border-border/70 shadow-sm";
/** Table head / row styling shared by the three pages. */
export const thCls = "h-10 bg-muted/40 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground";
export const tdCls = "px-3 py-3";

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted-foreground", className)}>
      {label}
      {children}
    </label>
  );
}

/** Radix select with the app's look. `allLabel` adds an "all" choice that maps to "". */
export function FilterSelect({
  value,
  onChange,
  options,
  allLabel,
  placeholder,
  className,
  disabled,
  ariaLabel,
  id,
  errorId,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  allLabel?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  errorId?: string;
}) {
  const ALL = "__all__";
  return (
    <Select
      value={value === "" && allLabel ? ALL : value}
      onValueChange={(v) => onChange(v === ALL ? "" : v)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId} className={cn("w-full text-foreground", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const TONES = {
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  violet: "bg-violet-50 text-violet-700 border-violet-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  red: "bg-red-50 text-red-700 border-red-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
};
export type Tone = keyof typeof TONES;

export const STATUS_TONE: Record<string, Tone> = {
  to_be_paid: "slate",
  requested: "amber",
  approved: "blue",
  payment_waiting: "violet",
  paid: "emerald",
  rejected: "red",
  mixed: "slate",
};

export function Pill({ tone = "slate", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}

export function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={cols} className="py-12 text-center">
        <Inbox className="mx-auto size-8 text-muted-foreground/60" aria-hidden="true" />
        <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      </TableCell>
    </TableRow>
  );
}

export function SkeletonRows({ cols, rows = 4 }: { cols: number; rows?: number }) {
  return Array.from({ length: rows }).map((_, i) => (
    <TableRow key={i} className="hover:bg-transparent">
      {Array.from({ length: cols }).map((__, j) => (
        <TableCell key={j} className={tdCls}>
          <div className="h-4 w-full animate-pulse rounded bg-muted" />
        </TableCell>
      ))}
    </TableRow>
  ));
}

export const money = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR" });
