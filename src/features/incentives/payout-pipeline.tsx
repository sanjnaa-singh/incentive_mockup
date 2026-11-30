import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileCheck2, Send, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { IncentiveSummary } from "@/services/incentive-client";
import type { PayoutCapabilities } from "./status";
import { money } from "./ui";

export type WorkspaceStage = "prepare" | "review" | "bank_ready" | "bank_sent" | "paid" | "rejected";

type StageDef = {
  id: WorkspaceStage;
  step: number;
  label: string;
  cue: string;
  barCls: string;
  dotCls: string;
  activeCls: string;
  icon: typeof Wallet;
  count: number;
  amount: number;
  actionable: boolean;
};

export function PayoutPipeline({
  summary,
  loading,
  stage,
  caps,
  onSelect,
}: {
  summary?: IncentiveSummary;
  loading: boolean;
  stage: WorkspaceStage;
  caps: PayoutCapabilities;
  onSelect: (stage: WorkspaceStage) => void;
}) {
  const s = summary?.byStatus;
  const stages: StageDef[] = [
    {
      id: "prepare",
      step: 1,
      label: "1. Earned",
      cue: "Pick staff to pay",
      barCls: "bg-slate-600",
      dotCls: "bg-slate-600",
      activeCls: "border-slate-800 bg-slate-50/80 shadow-xs",
      icon: Wallet,
      count: s?.to_be_paid.count ?? 0,
      amount: s?.to_be_paid.amount ?? 0,
      actionable: caps.submit,
    },
    {
      id: "review",
      step: 2,
      label: "2. Approval",
      cue: "Sign off requests",
      barCls: "bg-amber-500",
      dotCls: "bg-amber-500",
      activeCls: "border-amber-500 bg-amber-50/70 shadow-xs",
      icon: Clock,
      count: s?.requested.count ?? 0,
      amount: s?.requested.amount ?? 0,
      actionable: caps.decide,
    },
    {
      id: "bank_ready",
      step: 3,
      label: "3. Bank export",
      cue: "Download & send",
      barCls: "bg-blue-600",
      dotCls: "bg-blue-600",
      activeCls: "border-blue-500 bg-blue-50/70 shadow-xs",
      icon: FileCheck2,
      count: s?.approved.count ?? 0,
      amount: s?.approved.amount ?? 0,
      actionable: caps.export || caps.settle,
    },
    {
      id: "bank_sent",
      step: 4,
      label: "4. Confirm UTR",
      cue: "Upload bank proof",
      barCls: "bg-violet-600",
      dotCls: "bg-violet-600",
      activeCls: "border-violet-500 bg-violet-50/70 shadow-xs",
      icon: Send,
      count: s?.payment_waiting.count ?? 0,
      amount: s?.payment_waiting.amount ?? 0,
      actionable: caps.settle,
    },
    {
      id: "paid",
      step: 5,
      label: "5. Paid",
      cue: "Settled in full",
      barCls: "bg-emerald-600",
      dotCls: "bg-emerald-600",
      activeCls: "border-emerald-500 bg-emerald-50/70 shadow-xs",
      icon: CheckCircle2,
      count: s?.paid.count ?? 0,
      amount: s?.paid.amount ?? 0,
      actionable: false,
    },
  ];

  const totalFlow = stages.reduce((sum, st) => sum + st.amount, 0);
  const rejectedCount = s?.rejected.count ?? 0;
  const rejectedAmount = s?.rejected.amount ?? 0;

  return (
    <section aria-label="Payout money flow" className="rounded-2xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-medium text-muted-foreground">Total in payout flow</span>
          <span className="text-lg font-bold tabular-nums text-foreground">
            {loading && !s ? "—" : money(totalFlow)}
          </span>
          <span className="text-xs text-muted-foreground">· Click any stage to work on it</span>
        </div>

        {rejectedCount > 0 && (
          <button
            type="button"
            onClick={() => onSelect("rejected")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
              stage === "rejected"
                ? "border-rose-500 bg-rose-50 text-rose-800"
                : "border-rose-200 bg-rose-50/60 text-rose-700 hover:bg-rose-100/70",
            )}
          >
            <AlertTriangle className="size-3.5" />
            <span>{rejectedCount} rejected ({money(rejectedAmount)}) — needs fix</span>
          </button>
        )}
      </div>

      {/* Proportional money flow bar */}
      <div
        aria-hidden="true"
        className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        {totalFlow > 0 &&
          stages.map((item) => {
            if (item.amount <= 0) return null;
            const widthPct = Math.max(4, (item.amount / totalFlow) * 100);
            return (
              <button
                key={item.id}
                type="button"
                tabIndex={-1}
                onClick={() => onSelect(item.id)}
                style={{ width: `${widthPct}%` }}
                className={cn(
                  "h-full border-r border-card/80 last:border-r-0 transition-opacity hover:opacity-85",
                  item.barCls,
                  stage !== item.id && "opacity-65",
                )}
                title={`${item.label}: ${money(item.amount)}`}
              />
            );
          })}
      </div>

      {/* Clickable stage selector */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {stages.map((item) => {
          const isActive = stage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={cn(
                "group flex flex-col justify-between rounded-xl border border-transparent px-3 py-2 text-left transition-all hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive && item.activeCls,
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <span className={cn("size-2 rounded-full", item.dotCls)} />
                  <span>{item.label}</span>
                </span>
                {item.actionable && item.count > 0 && (
                  <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    Your turn
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{item.cue}</p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2 border-t border-border/50 pt-1.5">
                <span className="text-sm font-bold tabular-nums text-foreground">
                  {loading && !s ? "—" : money(item.amount)}
                </span>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {loading && !s ? "…" : `${item.count} ${item.count === 1 ? "item" : "items"}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const TOUR_STEPS: { stage: WorkspaceStage; title: string; who: string; summary: string; tip: string }[] = [
  {
    stage: "prepare",
    title: "Step 1 · Pick staff & send a payout request",
    who: "Accounts Executive",
    summary: "Qualified vehicle leads automatically appear under Earned. Click + Add on people (or click a person to pick specific vehicles), add a short note on the right, and send for approval.",
    tip: "Need a specific date range or rejected items? Open Filters.",
  },
  {
    stage: "review",
    title: "Step 2 · Approver signs off each request",
    who: "Payment Approver",
    summary: "Review the vehicles and amount on the right card, pick a quick approval note, and click Approve & next to fly through the queue—or Reject with a reason so Accounts can fix it.",
    tip: "For audit safety, you normally cannot approve requests you submitted yourself.",
  },
  {
    stage: "bank_ready",
    title: "Step 3 · Export the approved bank sheet",
    who: "Finance / Accounts",
    summary: "Download the approved requests as an Excel/CSV sheet for your payments team, then click Mark sent once the transfer batch is handed to the bank.",
    tip: "Downloading the sheet alone never changes any status.",
  },
  {
    stage: "bank_sent",
    title: "Step 4 · Upload bank UTR proof to mark Paid",
    who: "Finance / Accounts",
    summary: "Once the bank completes transfers, click Upload payment sheet, match the columns (paid amount, date, UTR), and confirm. Short payments stay Partially paid until the rest arrives.",
    tip: "Once Paid, records are locked even if the lead status changes later.",
  },
];

export function PayoutWalkthrough({
  step,
  onStepChange,
  onJumpStage,
  onClose,
}: {
  step: number;
  onStepChange: (next: number) => void;
  onJumpStage: (stage: WorkspaceStage) => void;
  onClose: () => void;
}) {
  const current = TOUR_STEPS[step] ?? TOUR_STEPS[0];
  return (
    <section
      aria-label="Interactive walkthrough"
      className="rounded-2xl border border-primary/25 bg-primary/[0.03] p-4 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
              Quick tour · {step + 1} of {TOUR_STEPS.length}
            </span>
            <span className="text-xs font-medium text-muted-foreground">Done by {current.who}</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground">{current.title}</h3>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">{current.summary}</p>
          <p className="text-[11px] font-medium text-foreground/80">Tip: {current.tip}</p>
        </div>

        <Button variant="ghost" size="icon-sm" aria-label="Close walkthrough" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-primary/15 pt-3">
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs"
          onClick={() => onJumpStage(current.stage)}
        >
          View this stage <ArrowRight className="size-3.5" />
        </Button>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={step === 0}
            onClick={() => {
              const prev = step - 1;
              onStepChange(prev);
              onJumpStage(TOUR_STEPS[prev].stage);
            }}
          >
            <ChevronLeft className="size-3.5" /> Back
          </Button>
          {step < TOUR_STEPS.length - 1 ? (
            <Button
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                const next = step + 1;
                onStepChange(next);
                onJumpStage(TOUR_STEPS[next].stage);
              }}
            >
              Next step <ChevronRight className="size-3.5" />
            </Button>
          ) : (
            <Button size="sm" className="h-7 px-2.5 text-xs" onClick={onClose}>
              Got it
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

export function FloatingActionDock({
  visible,
  summary,
  hint,
  onClear,
  actions,
}: {
  visible: boolean;
  summary: string;
  hint?: string;
  onClear: () => void;
  actions: ReactNode;
}) {
  if (!visible) return null;
  return (
    <div
      role="region"
      aria-label="Selection actions"
      className="sticky bottom-4 z-30 mx-auto mt-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-card/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{summary}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onClear}
          className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          Clear
        </button>
        {actions}
      </div>
    </div>
  );
}
