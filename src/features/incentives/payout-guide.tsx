import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Pill, type Tone } from "./ui";
import { statusLabel } from "./status";

type Step = {
  label: string;
  status: string;
  tone: Tone;
  who: string;
  /** the viewer holds the permission for this step */
  can?: boolean;
  optional?: boolean;
  todo: ReactNode[];
  checks: ReactNode[];
};

/** On-demand help for the payouts page: one step at a time, opened to the step the viewer can act on. */
export function PayoutGuide({
  can,
  onClose,
}: {
  can: { submit: boolean; decide: boolean; export: boolean; settle: boolean };
  onClose: () => void;
}) {
  const steps: Step[] = [
    {
      label: "Earned",
      status: statusLabel("to_be_paid"),
      tone: "slate",
      who: "Automatic",
      todo: ["Nothing to do. An incentive is created when a lead qualifies.", "It then waits for the Accounts Executive to request payment."],
      checks: [
        "If the lead goes Cold or Lead Lost before approval, the incentive is voided and disappears from every list.",
        "Zero-amount incentives never appear here.",
      ],
    },
    {
      label: "Request",
      status: statusLabel("requested"),
      tone: "amber",
      who: "Accounts Executive",
      can: can.submit,
      todo: [
        <>In <b>Prepare payouts</b>, choose a period and select people, or open a person’s details to select individual incentives.</>,
        "If you need every outstanding incentive for the selected people, explicitly choose that option.",
        <>Click <b>Review payout requests</b>. Check the people, period, and amounts before tax, then add a note and send for approval.</>,
      ],
      checks: [
        "One Payment Request ID is created per user.",
        <>Changed your mind? <b>Withdraw</b> it in <b>Review requests</b>, but only while the whole request is still awaiting approval.</>,
      ],
    },
    {
      label: "Review",
      status: statusLabel("approved"),
      tone: "blue",
      who: "Payment Approver",
      can: can.decide,
      todo: [
        <>In <b>Review requests</b>, open the requests to check their details, then select them.</>,
        <>Click <b>Approve</b> (a comment is required) or <b>Reject</b> (a reason is optional).</>,
      ],
      checks: [
        "You cannot approve or reject a request you submitted yourself, unless your role has the “Approve own payout requests” permission (set in Role Management).",
        "Approval cannot be undone.",
        <>To review a rejection, choose <b>Rejected</b> in <b>Prepare payouts</b> and open the person’s details. Sending it again creates a new request.</>,
      ],
    },
    {
      label: "Send",
      status: statusLabel("payment_waiting"),
      tone: "violet",
      who: "Accounts Executive",
      can: can.export || can.settle,
      optional: true,
      todo: [
        <>In <b>Confirm payments</b>, download the selected requests or explicitly choose <b>Download all eligible payouts</b>. Send the sheet to the payments team.</>,
        <>Then select the approved requests and choose <b>Mark sent for payment</b>.</>,
      ],
      checks: ["Downloading changes nothing by itself.", "You can confirm completed payments without first marking them sent."],
    },
    {
      label: "Pay",
      status: "Partially paid or Paid",
      tone: "emerald",
      who: "Accounts Executive",
      can: can.settle,
      todo: [
        "Use one row per completed bank transfer, with the INR amount actually sent, transfer date and UTR. Include the Payment Request ID if available.",
        <>Click <b>Import payment sheet</b>. Pick the worksheet and map its headers. Save the mapping to reuse it next time.</>,
        "Choose a format for text dates, or use the DD/MM/YYYY default. Use one text date format throughout the sheet. Map the bank status if your report includes it.",
        "Preview the report. If a row has no match, find the correct approved request and enter a reason. Check the employee and balance before selecting and confirming rows.",
      ],
      checks: [
        "A short payment stays Partially paid. Link later transfers to the same request, even in a different month. Record tax only if it was explicitly withheld.",
        "The transfer date cannot be before approval or in the future. Reports count cash on that date.",
        "Exact replays are skipped. Conflicting references, mismatched identities and overpayments must be corrected before they can be recorded.",
        "After confirming, organization-wide Finance can reopen the archived worksheet and remap its original columns without uploading it again.",
      ],
    },
  ];

  const first = steps.findIndex((s) => s.can);
  const [i, setI] = useState(first === -1 ? 0 : first);
  const step = steps[i];

  const onKey = (e: KeyboardEvent) => {
    const next = e.key === "ArrowRight" ? (i + 1) % steps.length
      : e.key === "ArrowLeft" ? (i + steps.length - 1) % steps.length
        : e.key === "Home" ? 0 : e.key === "End" ? steps.length - 1 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setI(next);
    e.currentTarget.querySelector<HTMLButtonElement>(`#guide-tab-${next}`)?.focus();
  };

  return (
    <section id="payout-guide" aria-label="How payouts work" className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">How an incentive gets paid</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Five steps, usually done by different people. Pick a step to see what to do.</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close guide" onClick={onClose}>
          <X />
        </Button>
      </div>

      <div role="tablist" aria-label="Payout steps" onKeyDown={onKey} className="mt-5 flex items-start gap-1 overflow-x-auto pb-1">
        {steps.map((s, n) => (
          <div key={s.label} className="flex min-w-[5.5rem] flex-1 items-start">
            <button
              type="button"
              role="tab"
              id={`guide-tab-${n}`}
              aria-selected={n === i}
              aria-controls="guide-panel"
              tabIndex={n === i ? 0 : -1}
              onClick={() => setI(n)}
              className="group flex w-full flex-col items-center gap-1.5 rounded-lg px-1 py-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border text-sm font-semibold transition-colors",
                  n === i
                    ? "border-primary bg-primary text-primary-foreground"
                    : n < i
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground group-hover:bg-muted/70",
                )}
              >
                {n < i ? <Check className="size-4" aria-hidden="true" /> : n + 1}
              </span>
              <span className={cn("text-xs font-medium", n === i ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
              {s.can && <span className="text-[10px] font-semibold text-primary">You</span>}
            </button>
            {n < steps.length - 1 && <span aria-hidden="true" className={cn("mt-4 h-px w-4 shrink-0 sm:w-6", n < i ? "bg-primary/40" : "bg-border")} />}
          </div>
        ))}
      </div>

      <div id="guide-panel" role="tabpanel" aria-labelledby={`guide-tab-${i}`} className="mt-4 rounded-lg border bg-muted/20 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone={step.tone}>{step.status}</Pill>
          {step.optional && <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">Optional</span>}
          <span className="text-sm text-muted-foreground">Done by <span className="font-medium text-foreground">{step.who}</span></span>
          {step.can && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              <Check className="size-3" aria-hidden="true" /> You can do this
            </span>
          )}
        </div>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What to do</h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm marker:text-muted-foreground">
              {step.todo.map((t, k) => (
                <li key={k}>{t}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Good to know</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm marker:text-muted-foreground">
              {step.checks.map((t, k) => (
                <li key={k}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">From Approved onwards an incentive never changes, even if the lead later goes Cold.</p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" disabled={i === 0} onClick={() => setI(i - 1)}>
            <ChevronLeft /> Back
          </Button>
          <Button variant="outline" size="sm" disabled={i === steps.length - 1} onClick={() => setI(i + 1)}>
            Next <ChevronRight />
          </Button>
        </div>
      </div>
    </section>
  );
}
