import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, Download, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  getIncentiveItems,
  type IncentiveFilter,
  type IncentiveRequest,
  type IncentiveUserRow,
  type PayoutDownload,
} from "@/services/incentive-client";
import { CursorPager, useCursorPager } from "./cursor-pager";
import { formatPayoutDate, formatPayoutPeriod, isRequestable, statusLabel, type PayoutCapabilities } from "./status";
import { EmptyRow, money, Pill, SkeletonRows, STATUS_TONE, tdCls, thCls } from "./ui";

export type InspectorTarget =
  | { kind: "person"; row: IncentiveUserRow; filter: IncentiveFilter }
  | { kind: "request"; request: IncentiveRequest };

function RequestLifecycleStepper({ request }: { request: IncentiveRequest }) {
  const isRejected = request.statuses.includes("rejected");
  const isPaid = request.statuses.every((s) => s === "paid");
  const isSent = request.statuses.includes("payment_waiting") || request.settlementStatus === "partially_paid" || isPaid;
  const isApproved = request.statuses.includes("approved") || isSent;

  const steps = [
    { label: "Submitted", done: true, active: !isApproved && !isRejected, date: formatPayoutDate(request.submittedAt) },
    {
      label: isRejected ? "Rejected" : "Approved",
      done: isApproved,
      active: isRejected,
      rejected: isRejected,
      date: request.decisionNote ? (isApproved ? "Signed off" : "Needs rework") : "Pending",
    },
    { label: "Sent to bank", done: isSent, active: isApproved && !isSent, date: isSent ? "In batch" : "Waiting export" },
    {
      label: request.settlementStatus === "partially_paid" ? "Partial paid" : "Paid",
      done: isPaid,
      active: request.settlementStatus === "partially_paid",
      date: isPaid ? "Settled" : request.outstandingAmount ? `${money(request.outstandingAmount)} left` : "Pending",
    },
  ];

  return (
    <div className="rounded-xl border bg-muted/20 p-3.5">
      <div className="grid grid-cols-4 gap-2">
        {steps.map((step, i) => (
          <div key={step.label} className="relative flex flex-col items-center text-center">
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-1/2 top-3.5 h-0.5 w-full",
                  step.done ? "bg-emerald-500/50" : "bg-border",
                )}
              />
            )}
            <span
              className={cn(
                "relative z-10 flex size-7 items-center justify-center rounded-full border text-xs font-semibold",
                step.rejected
                  ? "border-rose-500 bg-rose-50 text-rose-700"
                  : step.done
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : step.active
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-muted-foreground",
              )}
            >
              {step.rejected ? <X className="size-3.5" /> : step.done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className="mt-1.5 text-xs font-semibold text-foreground">{step.label}</span>
            <span className="text-[11px] text-muted-foreground">{step.date}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PayoutDrawer({
  target,
  onClose,
  prepareSelection,
  onRequestPerson,
  requestActions,
}: {
  target: InspectorTarget | null;
  onClose: () => void;
  prepareSelection?: {
    ids: ReadonlyMap<number, number>;
    disabled: boolean;
    toggle: (ids: number[], on: boolean, userId: number) => void;
  };
  onRequestPerson?: (userId: number, name: string) => void;
  requestActions?: {
    caps: PayoutCapabilities;
    myId: number;
    selfApprove: boolean;
    onAction: (action: "approve" | "reject" | "withdraw" | "sent", req: IncentiveRequest) => void;
    onDownload: (target: PayoutDownload) => void;
    onOpenSettlement: () => void;
  };
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!target) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target, onClose]);

  const userId = target?.kind === "person" ? target.row.userId : undefined;
  const requestId = target?.kind === "request" ? target.request.paymentRequestId : undefined;
  const filter = target?.kind === "person" ? target.filter : undefined;

  const pager = useCursorPager<number>(JSON.stringify([userId, requestId, filter]));
  const itemsQ = useQuery({
    queryKey: ["incentive", "drawer-items", userId, requestId, filter, pager.cursor],
    queryFn: () => getIncentiveItems({ user_id: userId, payment_request_id: requestId, ...filter, after_id: pager.cursor }),
    enabled: Boolean(target),
  });

  if (!target) return null;

  const items = itemsQ.data?.items ?? [];
  const next = itemsQ.data?.nextAfterId;
  const rejectedItems = items.filter((i) => i.status === "rejected");

  const isPerson = target.kind === "person";
  const req = target.kind === "request" ? target.request : null;
  const person = target.kind === "person" ? target.row : null;

  const selectable = items.filter((i) => isRequestable(i.status));
  const selectedForThisPerson = person
    ? selectable.filter((i) => prepareSelection?.ids.has(i.id))
    : [];

  const canDecide =
    req &&
    requestActions?.caps.decide &&
    req.statuses.includes("requested") &&
    (requestActions.selfApprove || req.submittedBy !== requestActions.myId);
  const canWithdraw =
    req && requestActions?.caps.submit && req.statuses.length === 1 && req.statuses[0] === "requested";
  const canSend = req && requestActions?.caps.settle && req.statuses.includes("approved");
  const canDownload =
    req &&
    requestActions?.caps.export &&
    req.statuses.some((s) => s === "approved" || s === "payment_waiting") &&
    (req.outstandingAmount ?? req.grossTotal) > 0;
  const canSettle =
    req &&
    requestActions?.caps.settle &&
    req.statuses.some((s) => s === "approved" || s === "payment_waiting");

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isPerson ? `${person!.name} incentives` : `Request ${req!.paymentRequestId}`}
        className="flex h-full w-full max-w-2xl flex-col border-l bg-background shadow-2xl animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">
                {isPerson ? person!.name : req!.name}
              </h2>
              {isPerson ? (
                <Pill tone={STATUS_TONE[person!.status]}>{statusLabel(person!.status)}</Pill>
              ) : (
                <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                  {req!.paymentRequestId}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isPerson
                ? [person!.empId, ...person!.branches.map((b) => b.name)].filter(Boolean).join(" · ")
                : `${req!.empId ?? "No emp ID"} · Period ${formatPayoutPeriod(req!.periodFrom, req!.periodTo)}`}
            </p>
          </div>
          <Button ref={closeRef} variant="ghost" size="icon-sm" aria-label="Close details" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {isPerson && person && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-4">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total shown (before tax)</p>
                  <p className="mt-0.5 text-2xl font-bold tabular-nums">{money(person.total)}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {person.categories.map((c) => (
                    <span key={c.submoduleId} className="rounded-full border bg-background px-2.5 py-1 text-xs font-medium">
                      {c.name}: <b>{money(c.amount)}</b> ({c.qualifiedCount})
                    </span>
                  ))}
                </div>
              </div>

              {prepareSelection?.disabled && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  People-level selection is active in the main list. Clear it if you want to pick individual leads here.
                </p>
              )}
            </>
          )}

          {req && (
            <>
              <RequestLifecycleStepper request={req} />

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Gross total</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">{money(req.grossTotal)}</p>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Cash paid</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-700">
                    {req.cashPaid != null ? money(req.cashPaid) : "—"}
                  </p>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">TDS / deduction</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">
                    {req.deductionRecorded != null ? money(req.deductionRecorded) : "—"}
                  </p>
                </div>
                <div className="rounded-lg border bg-card p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Remaining</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">
                    {req.outstandingAmount != null ? money(req.outstandingAmount) : money(req.grossTotal)}
                  </p>
                </div>
              </div>

              <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-xs sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-foreground">Submitter note: </span>
                  <span className="text-muted-foreground">{req.submitComment || "None"}</span>
                </div>
                <div>
                  <span className="font-semibold text-foreground">Decision note: </span>
                  <span className="text-muted-foreground">{req.decisionNote || "Pending review"}</span>
                </div>
              </div>
            </>
          )}

          {rejectedItems.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">Rejection feedback</p>
                <p className="mt-0.5">
                  {rejectedItems[0].rejectionReason || req?.decisionNote || "Check details before re-requesting."}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Included lead incentives
              </h3>
              {isPerson && prepareSelection && !prepareSelection.disabled && selectable.length > 0 && (
                <span className="text-xs text-muted-foreground">
                  {selectedForThisPerson.length} of {selectable.length} eligible picked
                </span>
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  {isPerson && prepareSelection && (
                    <TableHead className={`${thCls} w-10`}>
                      <Checkbox
                        aria-label="Select all eligible incentives in drawer"
                        disabled={prepareSelection.disabled || selectable.length === 0}
                        checked={
                          selectedForThisPerson.length > 0 &&
                          (selectedForThisPerson.length === selectable.length ? true : "indeterminate")
                        }
                        onCheckedChange={(v) =>
                          prepareSelection.toggle(
                            selectable.map((i) => i.id),
                            v === true,
                            person!.userId,
                          )
                        }
                      />
                    </TableHead>
                  )}
                  <TableHead className={thCls}>Vehicle</TableHead>
                  <TableHead className={thCls}>Category</TableHead>
                  <TableHead className={`${thCls} text-right`}>Amount</TableHead>
                  <TableHead className={thCls}>Status</TableHead>
                  <TableHead className={thCls}>Qualified</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itemsQ.isLoading ? (
                  <SkeletonRows cols={isPerson && prepareSelection ? 6 : 5} rows={3} />
                ) : items.length === 0 ? (
                  <EmptyRow cols={isPerson && prepareSelection ? 6 : 5} text="No matching incentives." />
                ) : (
                  items.map((item) => (
                    <TableRow key={item.id}>
                      {isPerson && prepareSelection && (
                        <TableCell className={tdCls}>
                          <Checkbox
                            aria-label={`Select ${item.vehicleNumber ?? item.id}`}
                            disabled={prepareSelection.disabled || !isRequestable(item.status)}
                            checked={prepareSelection.ids.has(item.id)}
                            onCheckedChange={(v) => prepareSelection.toggle([item.id], v === true, person!.userId)}
                          />
                        </TableCell>
                      )}
                      <TableCell className={`${tdCls} font-mono text-xs`}>{item.vehicleNumber ?? "—"}</TableCell>
                      <TableCell className={tdCls}>{item.category}</TableCell>
                      <TableCell className={`${tdCls} text-right font-medium tabular-nums`}>{money(item.amount)}</TableCell>
                      <TableCell className={tdCls}>
                        <Pill tone={STATUS_TONE[item.status]}>{statusLabel(item.status)}</Pill>
                      </TableCell>
                      <TableCell className={`${tdCls} text-xs text-muted-foreground`}>
                        {formatPayoutDate(item.qualifiedAt)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            <CursorPager
              label="Drawer pages"
              page={pager.page}
              hasNext={next != null}
              busy={itemsQ.isLoading}
              previous={pager.previous}
              next={() => {
                if (next != null) pager.next(next);
              }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-5 py-3">
          {isPerson && person && onRequestPerson ? (
            <>
              <span className="text-xs text-muted-foreground">
                {selectedForThisPerson.length > 0
                  ? `${selectedForThisPerson.length} selected (${money(selectedForThisPerson.reduce((s, i) => s + i.amount, 0))})`
                  : `${selectable.length} eligible to request`}
              </span>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={onClose}>
                  Close
                </Button>
                {selectable.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => {
                      onRequestPerson(person.userId, person.name);
                      onClose();
                    }}
                  >
                    {selectedForThisPerson.length > 0 ? "Review picked items" : "Request all for person"}
                    <ArrowRight />
                  </Button>
                )}
              </div>
            </>
          ) : req && requestActions ? (
            <>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5" />
                {req.statuses.includes("requested") && requestActions.caps.decide && !requestActions.selfApprove && req.submittedBy === requestActions.myId
                  ? "You submitted this — another approver must decide."
                  : `Request ${req.paymentRequestId}`}
              </span>
              <div className="flex flex-wrap gap-2">
                {canWithdraw && (
                  <Button size="sm" variant="outline" onClick={() => requestActions.onAction("withdraw", req)}>
                    Withdraw
                  </Button>
                )}
                {canDecide && (
                  <>
                    <Button size="sm" variant="destructiveOutline" onClick={() => requestActions.onAction("reject", req)}>
                      Reject
                    </Button>
                    <Button size="sm" onClick={() => requestActions.onAction("approve", req)}>
                      <CheckCircle2 /> Approve
                    </Button>
                  </>
                )}
                {canDownload && (
                  <Button size="sm" variant="outline" onClick={() => requestActions.onDownload({ scope: "selected", ids: [req.paymentRequestId] })}>
                    <Download /> Bank Excel
                  </Button>
                )}
                {canSend && (
                  <Button size="sm" variant="outline" onClick={() => requestActions.onAction("sent", req)}>
                    <Send /> Mark sent
                  </Button>
                )}
                {canSettle && (
                  <Button size="sm" onClick={() => { onClose(); requestActions.onOpenSettlement(); }}>
                    Upload return sheet
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={onClose}>
                  Close
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
