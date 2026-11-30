import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, ChevronRight, Clock, Download, Filter, Search, Send, Upload, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  decideIncentiveRequests,
  getIncentiveItems,
  getIncentiveRequests,
  markIncentivesSent,
  withdrawIncentiveRequest,
  type IncentiveRequest,
  type IncentiveStatus,
  type PayoutDownload,
} from "@/services/incentive-client";
import { PayoutDrawer } from "./payout-drawer";
import { FloatingActionDock, type WorkspaceStage } from "./payout-pipeline";
import { formatPayoutDate, formatPayoutPeriod, isDownloadable, PAYOUT_STATUSES, statusLabel, type PayoutCapabilities } from "./status";
import { EmptyRow, Field, FilterSelect, money, Pill, SkeletonRows, STATUS_TONE, tdCls, thCls } from "./ui";

type Action = "approve" | "reject" | "withdraw" | "sent";
type RequestStatus = IncentiveStatus | "partially_paid" | "";

const requestStatusLabel = (status: IncentiveStatus | "mixed" | "partially_paid") =>
  status === "partially_paid" ? "Partially paid" : statusLabel(status);

const actionText: Record<Action, string> = {
  approve: "Approve",
  reject: "Reject",
  withdraw: "Withdraw",
  sent: "Mark sent to bank",
};

function ApprovalFocusDeck({
  rows,
  loading,
  caps,
  myId,
  selfApprove,
  picked,
  setPicked,
  onConfirm,
  onGoToStage,
  refresh,
}: {
  rows: IncentiveRequest[];
  loading: boolean;
  caps: PayoutCapabilities;
  myId: number;
  selfApprove: boolean;
  picked: Set<string>;
  setPicked: React.Dispatch<React.SetStateAction<Set<string>>>;
  onConfirm: (action: Action, targets: IncentiveRequest[]) => void;
  onGoToStage?: (stage: WorkspaceStage) => void;
  refresh: () => void;
}) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const active = rows.find((r) => r.paymentRequestId === focusedId) ?? rows[0] ?? null;

  useEffect(() => {
    setNote("");
  }, [active?.paymentRequestId]);

  const itemsQ = useQuery({
    queryKey: ["incentive", "deck-items", active?.paymentRequestId],
    queryFn: () => getIncentiveItems({ payment_request_id: active!.paymentRequestId }),
    enabled: Boolean(active),
  });

  const quickDecide = useMutation({
    mutationFn: async ({ action, req }: { action: "approve" | "reject" | "withdraw"; req: IncentiveRequest }) => {
      if (action === "withdraw") await withdrawIncentiveRequest(req.paymentRequestId);
      else await decideIncentiveRequests({ payment_request_ids: [req.paymentRequestId], action, note: note.trim() || undefined });
      return action;
    },
    onSuccess: (action) => {
      const idx = rows.findIndex((r) => r.paymentRequestId === active?.paymentRequestId);
      const next = rows[idx + 1] ?? rows[idx - 1] ?? null;
      setFocusedId(next?.paymentRequestId ?? null);
      toast.success(`Request ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "withdrawn"}.`);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  const canDecide = (r: IncentiveRequest) =>
    caps.decide && r.statuses.includes("requested") && (selfApprove || r.submittedBy !== myId);
  const canWithdraw = (r: IncentiveRequest) =>
    caps.submit && r.statuses.length === 1 && r.statuses[0] === "requested";

  const selectable = rows.filter((r) => canDecide(r) || canWithdraw(r));
  const selected = selectable.filter((r) => picked.has(r.paymentRequestId));
  const pending = selected.filter(canDecide);
  const withdrawable = selected.filter(canWithdraw);

  if (loading) {
    return (
      <div className="grid gap-4 p-4 lg:grid-cols-[340px_1fr]">
        <div className="h-64 animate-pulse rounded-xl bg-muted/60" />
        <div className="h-64 animate-pulse rounded-xl bg-muted/40" />
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="space-y-3 p-10 text-center">
        <CheckCircle2 className="mx-auto size-8 text-emerald-600" />
        <div>
          <p className="text-sm font-semibold">All caught up</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            No requests are waiting for approval. Approved payouts move to <b>3. Bank export</b>.
          </p>
        </div>
        {onGoToStage && (caps.export || caps.settle) && (
          <Button size="sm" variant="outline" onClick={() => onGoToStage("bank_ready")}>
            Open 3. Bank export <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>
    );
  }

  const activeCanDecide = active ? canDecide(active) : false;
  const activeCanWithdraw = active ? canWithdraw(active) : false;
  const selfSubmittedBlocked =
    active && caps.decide && !selfApprove && active.submittedBy === myId && active.statuses.includes("requested");

  return (
    <>
      <div className="grid min-w-0 lg:grid-cols-[340px_1fr]">
        {/* Left: Queue list */}
        <div className="divide-y border-b lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
            <span>{rows.length} waiting in queue</span>
            {selectable.length > 0 && (
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() =>
                  setPicked(
                    selected.length === selectable.length
                      ? new Set()
                      : new Set(selectable.map((r) => r.paymentRequestId)),
                  )
                }
              >
                {selected.length === selectable.length ? "Clear all" : "Select all"}
              </button>
            )}
          </div>

          {rows.map((r) => {
            const isFocused = active?.paymentRequestId === r.paymentRequestId;
            const canSelect = canDecide(r) || canWithdraw(r);
            return (
              <div
                key={r.paymentRequestId}
                onClick={() => setFocusedId(r.paymentRequestId)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/35",
                  isFocused && "bg-primary/[0.06] ring-inset ring-1 ring-primary/25",
                )}
              >
                <div onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`Select ${r.paymentRequestId}`}
                    disabled={!canSelect}
                    checked={picked.has(r.paymentRequestId) && canSelect}
                    onCheckedChange={(v) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (v === true) next.add(r.paymentRequestId);
                        else next.delete(r.paymentRequestId);
                        return next;
                      })
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-foreground">{r.name}</span>
                    <span className="text-sm font-bold tabular-nums">{money(r.grossTotal)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-mono">{r.paymentRequestId}</span>
                    <span>{formatPayoutDate(r.submittedAt)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Live Focus Review Card */}
        {active && (
          <div className="flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold text-foreground">{active.name}</h3>
                    <span className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                      {active.paymentRequestId}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {active.empId ?? "No emp ID"} · Period {formatPayoutPeriod(active.periodFrom, active.periodTo)}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-muted-foreground">Requested (before tax)</span>
                  <p className="text-2xl font-bold tabular-nums text-foreground">{money(active.grossTotal)}</p>
                </div>
              </div>

              <div className="rounded-xl border bg-muted/20 p-3 text-xs">
                <span className="font-semibold text-foreground">Submitter note: </span>
                <span className="text-muted-foreground">{active.submitComment || "No note provided"}</span>
              </div>

              {selfSubmittedBlocked && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                  <Clock className="size-4 shrink-0 text-amber-700" />
                  <span>You submitted this request — another approver must decide unless Self-approve is enabled.</span>
                </div>
              )}

              <div className="rounded-xl border bg-card">
                <div className="border-b px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Included incentives ({itemsQ.data?.items.length ?? "…"})
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className={thCls}>Vehicle</TableHead>
                      <TableHead className={thCls}>Category</TableHead>
                      <TableHead className={`${thCls} text-right`}>Amount</TableHead>
                      <TableHead className={thCls}>Qualified</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {itemsQ.isLoading ? (
                      <SkeletonRows cols={4} rows={2} />
                    ) : (
                      (itemsQ.data?.items ?? []).map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className={`${tdCls} font-mono text-xs`}>{item.vehicleNumber ?? "—"}</TableCell>
                          <TableCell className={tdCls}>{item.category}</TableCell>
                          <TableCell className={`${tdCls} text-right font-medium tabular-nums`}>{money(item.amount)}</TableCell>
                          <TableCell className={`${tdCls} text-xs text-muted-foreground`}>{formatPayoutDate(item.qualifiedAt)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {(activeCanDecide || activeCanWithdraw) && (
              <div className="mt-5 space-y-3 border-t pt-4">
                {activeCanDecide && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="deck-decision-note" className="text-xs font-medium text-foreground">
                        Decision note (required to approve)
                      </label>
                      <div className="flex gap-1">
                        {["Verified", "Approved for payout"].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setNote(preset)}
                            className="rounded-full border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Input
                      id="deck-decision-note"
                      placeholder="Add an approval note or rejection reason…"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {activeCanWithdraw && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={quickDecide.isPending}
                        onClick={() => quickDecide.mutate({ action: "withdraw", req: active })}
                      >
                        Withdraw request
                      </Button>
                    )}
                  </div>
                  {activeCanDecide && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="destructiveOutline"
                        disabled={quickDecide.isPending}
                        onClick={() => quickDecide.mutate({ action: "reject", req: active })}
                      >
                        <XCircle className="size-4" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        disabled={!note.trim() || quickDecide.isPending}
                        loading={quickDecide.isPending && quickDecide.variables?.action === "approve"}
                        onClick={() => quickDecide.mutate({ action: "approve", req: active })}
                      >
                        <CheckCircle2 className="size-4" /> Approve &amp; next
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <FloatingActionDock
        visible={selected.length > 0}
        summary={`${selected.length} ${selected.length === 1 ? "request" : "requests"} selected for batch decision`}
        onClear={() => setPicked(new Set())}
        actions={
          <>
            {pending.length > 0 && (
              <>
                <Button size="sm" variant="destructiveOutline" onClick={() => onConfirm("reject", pending)}>
                  Reject {pending.length}
                </Button>
                <Button size="sm" onClick={() => onConfirm("approve", pending)}>
                  Approve {pending.length}
                </Button>
              </>
            )}
            {withdrawable.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => onConfirm("withdraw", withdrawable)}>
                Withdraw {withdrawable.length}
              </Button>
            )}
          </>
        }
      />
    </>
  );
}

export function PayoutRequests({
  mode,
  caps,
  myId,
  selfApprove,
  download,
  downloading,
  refresh,
  focusList,
  onOpenSettlement,
  onGoToStage,
}: {
  mode: "review" | "bank_ready" | "bank_sent" | "paid";
  caps: PayoutCapabilities;
  myId: number;
  selfApprove: boolean;
  download: (target: PayoutDownload) => void;
  downloading: boolean;
  refresh: () => void;
  focusList: () => void;
  onOpenSettlement: () => void;
  onGoToStage?: (stage: WorkspaceStage) => void;
}) {
  const defaultStatus: RequestStatus =
    mode === "review" ? "requested" : mode === "bank_ready" ? "approved" : mode === "bank_sent" ? "payment_waiting" : "paid";
  const [status, setStatus] = useState<RequestStatus>(defaultStatus);
  const [searchQuery, setSearchQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [picked, setPicked] = useState(new Set<string>());
  const [inspected, setInspected] = useState<IncentiveRequest | null>(null);
  const [confirmation, setConfirmation] = useState<{ action: Action; rows: IncentiveRequest[]; selectedCount: number } | null>(null);
  const [note, setNote] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const filterBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-slot="select-content"]')) return;
      if (filterBoxRef.current && !filterBoxRef.current.contains(target)) {
        setFiltersOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

  const requests = useInfiniteQuery({
    queryKey: ["incentive", "requests", status],
    queryFn: ({ pageParam }) => getIncentiveRequests(status || undefined, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextAfterId ?? undefined,
  });

  const allRows = requests.data?.pages.flatMap((page) => page.requests) ?? [];
  const q = searchQuery.trim().toLowerCase();
  const rows = q
    ? allRows.filter((r) => `${r.name} ${r.paymentRequestId} ${r.empId ?? ""}`.toLowerCase().includes(q))
    : allRows;

  const canDecide = (r: IncentiveRequest) =>
    mode === "review" && caps.decide && r.statuses.includes("requested") && (selfApprove || r.submittedBy !== myId);
  const canWithdraw = (r: IncentiveRequest) =>
    mode === "review" && caps.submit && r.statuses.length === 1 && r.statuses[0] === "requested";
  const canSend = (r: IncentiveRequest) =>
    (mode === "bank_ready" || mode === "bank_sent") && caps.settle && r.statuses.includes("approved");
  const canDownload = (r: IncentiveRequest) =>
    (mode === "bank_ready" || mode === "bank_sent") &&
    caps.export &&
    r.statuses.some(isDownloadable) &&
    (r.outstandingAmount ?? r.grossTotal) > 0 &&
    !r.legacySettlement;

  const selectable = rows.filter((r) => canDecide(r) || canWithdraw(r) || canSend(r) || canDownload(r));
  const selected = selectable.filter((r) => picked.has(r.paymentRequestId));
  const sendable = selected.filter(canSend);
  const exportable = selected.filter(canDownload);
  const showSelection = mode !== "paid";
  const cols = showSelection ? 6 : 5;

  const apply = useMutation({
    mutationFn: async ({ action, rows: targets }: NonNullable<typeof confirmation>) => {
      const ids = targets.map((r) => r.paymentRequestId);
      if (action === "sent") await markIncentivesSent(ids);
      else if (action !== "withdraw") await decideIncentiveRequests({ payment_request_ids: ids, action, note: note.trim() || undefined });
      else {
        for (const id of ids) await withdrawIncentiveRequest(id);
      }
      return { action, count: ids.length };
    },
    onSuccess: ({ action, count }) => {
      const label = { approve: "approved", reject: "rejected", withdraw: "withdrawn", sent: "marked sent to bank" }[action];
      toast.success(`${count} ${count === 1 ? "request" : "requests"} ${label}.`);
      setConfirmation(null);
      setInspected(null);
      setPicked(new Set());
      refresh();
    },
    onError: refresh,
  });

  function confirm(action: Action, targets: IncentiveRequest[], button?: HTMLButtonElement | null) {
    if (!targets.length || targets.length > 500) return;
    trigger.current = button ?? null;
    apply.reset();
    setNote("");
    setConfirmation({ action, rows: targets, selectedCount: Math.max(selected.length, targets.length) });
  }

  const confirmRows = confirmation?.rows ?? [];
  const actionStatus = confirmation?.action === "sent" ? "approved" : "requested";
  const batches = confirmRows.map((r) => r.byStatus?.[actionStatus]);
  const confirmTotal =
    batches.length && batches.every(Boolean)
      ? money(batches.reduce((cents, batch) => cents + Math.round((batch?.amount ?? 0) * 100), 0) / 100)
      : null;
  const allSelected = selectable.length > 0 && selected.length === selectable.length;

  const liveInspected = inspected
    ? rows.find((r) => r.paymentRequestId === inspected.paymentRequestId) ?? inspected
    : null;

  const showFilterPopover = mode === "bank_ready" || mode === "bank_sent";
  const hasNonDefaultFilter = showFilterPopover && status !== defaultStatus;

  return (
    <>
      <div className="border-b px-4 py-3 sm:px-5">
        <div ref={filterBoxRef} className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[14rem] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              className="h-9 pl-9 text-sm"
              placeholder="Search person or request ID…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {showFilterPopover && (
            <div className="flex items-center gap-2">
              {hasNonDefaultFilter && status && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  {requestStatusLabel(status)}
                  <button
                    type="button"
                    aria-label="Reset request filter"
                    className="rounded-full p-0.5 hover:bg-background"
                    onClick={() => {
                      setPicked(new Set());
                      setStatus(defaultStatus);
                    }}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              )}
              <Button
                size="sm"
                variant={filtersOpen || hasNonDefaultFilter ? "secondary" : "outline"}
                className="h-9 gap-1.5"
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <Filter className="size-3.5" />
                <span>Filters</span>
                {hasNonDefaultFilter && (
                  <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                    1
                  </span>
                )}
              </Button>
            </div>
          )}

          {filtersOpen && showFilterPopover && (
            <div className="absolute right-0 top-11 z-40 w-72 rounded-xl border bg-popover p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Filter requests</h3>
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() => {
                    setPicked(new Set());
                    setStatus(defaultStatus);
                  }}
                >
                  Reset
                </button>
              </div>
              <label className="grid gap-1 text-xs font-medium">
                Payment state
                <FilterSelect
                  ariaLabel="Payment state"
                  value={status}
                  onChange={(v) => {
                    setPicked(new Set());
                    setInspected(null);
                    setStatus(v as RequestStatus);
                  }}
                  options={[
                    { value: "approved", label: "Ready for bank" },
                    { value: "payment_waiting", label: "Sent to bank" },
                    { value: "partially_paid", label: "Partially paid" },
                    { value: "paid", label: "Paid" },
                  ]}
                />
              </label>
              <div className="mt-3 flex justify-end">
                <Button size="sm" onClick={() => setFiltersOpen(false)}>Done</Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {mode === "review" ? (
        <ApprovalFocusDeck
          rows={rows}
          loading={requests.isLoading}
          caps={caps}
          myId={myId}
          selfApprove={selfApprove}
          picked={picked}
          setPicked={setPicked}
          onConfirm={(action, targets) => confirm(action, targets)}
          onGoToStage={onGoToStage}
          refresh={refresh}
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                {showSelection && (
                  <TableHead className={`${thCls} w-10`}>
                    <Checkbox
                      aria-label="Select eligible requests shown"
                      disabled={!selectable.length}
                      checked={allSelected ? true : selected.length > 0 ? "indeterminate" : false}
                      onCheckedChange={(v) => setPicked(v === true ? new Set(selectable.map((r) => r.paymentRequestId)) : new Set())}
                    />
                  </TableHead>
                )}
                <TableHead className={thCls}>Person</TableHead>
                <TableHead className={thCls}>Period</TableHead>
                <TableHead className={thCls}>Settlement progress</TableHead>
                <TableHead className={`${thCls} text-right`}>
                  {mode === "bank_ready" || mode === "bank_sent" ? "Balance" : "Total"}
                </TableHead>
                <TableHead className={`${thCls} text-right`}>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.isLoading ? (
                <SkeletonRows cols={cols} />
              ) : requests.isError && !rows.length ? (
                <TableRow>
                  <TableCell colSpan={cols} className="space-y-2 p-5 text-center">
                    <p role="alert" className="text-destructive">Could not load requests.</p>
                    <Button size="sm" variant="outline" onClick={() => void requests.refetch()}>Try again</Button>
                  </TableCell>
                </TableRow>
              ) : !rows.length ? (
                <EmptyRow cols={cols} text="No payment requests in this stage." />
              ) : (
                rows.map((r) => {
                  const id = r.paymentRequestId;
                  const stageAmount =
                    mode === "bank_ready" || mode === "bank_sent" || status === "partially_paid"
                      ? r.outstandingAmount ?? r.grossTotal
                      : status
                        ? r.byStatus?.[status as IncentiveStatus]?.amount ?? r.grossTotal
                        : r.grossTotal;
                  const canSelect = canSend(r) || canDownload(r);
                  const settled = (r.cashPaid ?? 0) + (r.deductionRecorded ?? 0);
                  const pct = r.grossTotal > 0 ? Math.min(100, Math.round((settled / r.grossTotal) * 100)) : 0;

                  return (
                    <TableRow
                      key={id}
                      data-state={picked.has(id) ? "selected" : undefined}
                      className="group cursor-pointer hover:bg-muted/40"
                      onClick={() => setInspected(r)}
                    >
                      {showSelection && (
                        <TableCell className={tdCls} onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            aria-label={`Select request for ${r.name}, ${id}`}
                            checked={picked.has(id) && canSelect}
                            disabled={!canSelect}
                            onCheckedChange={(v) =>
                              setPicked((prev) => {
                                const next = new Set(prev);
                                if (v === true) next.add(id);
                                else next.delete(id);
                                return next;
                              })
                            }
                          />
                        </TableCell>
                      )}
                      <TableCell className={`${tdCls} min-w-44 whitespace-normal`}>
                        <div className="font-semibold text-foreground group-hover:text-primary">{r.name}</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          <span className="font-mono">{id}</span> · {formatPayoutDate(r.submittedAt)}
                        </div>
                      </TableCell>
                      <TableCell className={`${tdCls} max-w-xs whitespace-normal`}>
                        <div className="text-xs font-medium text-foreground">{formatPayoutPeriod(r.periodFrom, r.periodTo)}</div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground" title={r.submitComment}>
                          {r.submitComment || "No note"}
                        </p>
                      </TableCell>
                      <TableCell className={tdCls}>
                        <div className="flex flex-wrap gap-1">
                          {r.settlementStatus === "partially_paid" && <Pill tone="amber">Partially paid</Pill>}
                          {PAYOUT_STATUSES.filter((s) => r.statuses.includes(s)).map((s) => (
                            <Pill key={s} tone={STATUS_TONE[s]}>
                              {statusLabel(s)}
                            </Pill>
                          ))}
                        </div>
                        {settled > 0 ? (
                          <div className="mt-1.5 w-36">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {money(settled)} paid · {money(Math.max(0, r.grossTotal - settled))} left
                            </p>
                          </div>
                        ) : (
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {r.statuses.includes("approved")
                              ? "Ready to export & mark sent"
                              : r.statuses.includes("payment_waiting")
                                ? "Waiting for bank UTR upload"
                                : ""}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className={`${tdCls} text-right font-semibold tabular-nums`}>
                        {money(stageAmount)}
                      </TableCell>
                      <TableCell className={`${tdCls} text-right`} onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-1">
                          {canSend(r) && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              onClick={(e) => confirm("sent", [r], e.currentTarget)}
                            >
                              <Send className="size-3.5" /> Mark sent
                            </Button>
                          )}
                          {(mode === "bank_sent" || status === "partially_paid") && caps.settle && r.statuses.includes("payment_waiting") && (
                            <Button size="sm" className="h-8 px-2.5 text-xs" onClick={onOpenSettlement}>
                              <Upload className="size-3.5" /> Settle
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" aria-label={`Details for ${id}`} className="h-8 px-2" onClick={() => setInspected(r)}>
                            <ChevronRight className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <FloatingActionDock
            visible={showSelection && selected.length > 0}
            summary={`${selected.length} ${selected.length === 1 ? "request" : "requests"} selected`}
            hint={exportable.length > 0 ? "Downloads include gross and remaining balance." : undefined}
            onClear={() => setPicked(new Set())}
            actions={
              <>
                {exportable.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={downloading}
                    onClick={() => download({ scope: "selected", ids: exportable.map((r) => r.paymentRequestId) })}
                  >
                    <Download /> Download {exportable.length}
                  </Button>
                )}
                {sendable.length > 0 && (
                  <Button size="sm" onClick={(e) => confirm("sent", sendable, e.currentTarget)}>
                    <Send /> Mark {sendable.length} sent
                  </Button>
                )}
              </>
            }
          />
        </>
      )}

      {(requests.hasNextPage || requests.isFetchNextPageError) && (
        <div className="border-t p-3 text-center">
          {requests.isFetchNextPageError && <p role="alert" className="text-sm text-destructive">Could not load more requests.</p>}
          <Button size="sm" variant="outline" loading={requests.isFetchingNextPage} onClick={() => void requests.fetchNextPage()}>
            Show more requests
          </Button>
        </div>
      )}

      <PayoutDrawer
        target={liveInspected ? { kind: "request", request: liveInspected } : null}
        onClose={() => setInspected(null)}
        requestActions={{
          caps,
          myId,
          selfApprove,
          onAction: (action, req) => confirm(action, [req]),
          onDownload: download,
          onOpenSettlement,
        }}
      />

      {confirmation && (
        <Dialog open onOpenChange={(open) => { if (!open && !apply.isPending) setConfirmation(null); }}>
          <DialogContent
            className="max-h-[90dvh] overflow-y-auto"
            showCloseButton={!apply.isPending}
            onOpenAutoFocus={(e) => { e.preventDefault(); title.current?.focus(); }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (trigger.current?.isConnected) trigger.current.focus();
              else focusList();
            }}
          >
            <DialogHeader>
              <DialogTitle ref={title} tabIndex={-1}>{actionText[confirmation.action]}?</DialogTitle>
              <DialogDescription>
                {confirmation.action === "approve"
                  ? "Only incentives awaiting approval will be approved. Approval cannot be undone."
                  : confirmation.action === "reject"
                    ? "Rejected incentives return to Accounts with your feedback."
                    : confirmation.action === "withdraw"
                      ? "The incentives will return to Ready to request."
                      : "Marks approved requests as sent to the bank."}
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="font-semibold">
                {confirmRows.length} {confirmRows.length === 1 ? "request" : "requests"}
                {confirmTotal ? ` · ${confirmTotal} before tax` : ""}
              </p>
              <div className="mt-1 max-h-32 overflow-auto break-words text-muted-foreground" tabIndex={0} role="region" aria-label="People affected">
                {confirmRows.map((r) => `${r.name} (${r.paymentRequestId})`).join(", ")}
              </div>
            </div>
            {(confirmation.action === "approve" || confirmation.action === "reject") && (
              <Field label={confirmation.action === "approve" ? "Approval note (required)" : "Rejection reason (optional)"}>
                <Input
                  maxLength={1000}
                  disabled={apply.isPending}
                  placeholder={confirmation.action === "approve" ? "e.g. Verified against October log" : "e.g. Duplicate claim"}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            )}
            {apply.isError && (
              <p role="alert" className="text-sm text-destructive">
                {apply.error.message} Close this dialog and retry.
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" disabled={apply.isPending} onClick={() => setConfirmation(null)}>
                {apply.isError ? "Close" : "Cancel"}
              </Button>
              <Button
                variant={confirmation.action === "reject" ? "destructive" : "default"}
                disabled={apply.isError || (confirmation.action === "approve" && !note.trim())}
                loading={apply.isPending}
                onClick={() => apply.mutate(confirmation)}
              >
                {actionText[confirmation.action]}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
