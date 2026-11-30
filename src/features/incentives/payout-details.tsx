import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getIncentiveItems, type IncentiveFilter, type IncentiveRequest } from "@/services/incentive-client";
import { formatPayoutDate, isRequestable, statusLabel } from "./status";
import { EmptyRow, money, Pill, SkeletonRows, STATUS_TONE, tdCls, thCls } from "./ui";
import { CursorPager, useCursorPager } from "./cursor-pager";

export function RequestDetails({ request }: { request: IncentiveRequest }) {
  return (
    <div className="space-y-3">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="font-medium">Request ID</dt><dd>{request.paymentRequestId}</dd></div>
        <div><dt className="font-medium">Submitted on</dt><dd>{formatPayoutDate(request.submittedAt)}</dd></div>
        <div><dt className="font-medium">Full request total (before tax)</dt><dd>{money(request.grossTotal)}</dd></div>
        {request.cashPaid != null && <div><dt className="font-medium">Actual cash recorded</dt><dd>{money(request.cashPaid)}</dd></div>}
        {request.deductionRecorded != null && <div><dt className="font-medium">Deductions recorded</dt><dd>{money(request.deductionRecorded)}</dd></div>}
        {request.outstandingAmount != null && <div><dt className="font-medium">Outstanding balance</dt><dd>{money(request.outstandingAmount)}</dd></div>}
        {request.legacySettlement && <div><dt className="font-medium">Historical payment evidence</dt><dd>Actual transfer amounts and balances are not established by the historical records.</dd></div>}
        <div><dt className="font-medium">Note for approver</dt><dd className="whitespace-pre-wrap break-words">{request.submitComment || "No note provided"}</dd></div>
        <div><dt className="font-medium">Latest decision note</dt><dd className="whitespace-pre-wrap break-words">{request.decisionNote ?? "No note provided"}</dd></div>
      </dl>
      <PayoutItems requestId={request.paymentRequestId} rejectionFallback={request.decisionNote} />
    </div>
  );
}

export function PayoutItems({
  userId, requestId, filter, selection, rejectionFallback,
}: {
  userId?: number;
  requestId?: string;
  filter?: IncentiveFilter;
  selection?: { ids: ReadonlyMap<number, number>; disabled: boolean; toggle: (ids: number[], on: boolean) => void };
  rejectionFallback?: string | null;
}) {
  const pager = useCursorPager<number>(JSON.stringify([userId, requestId, filter]));
  const itemsQ = useQuery({
    queryKey: ["incentive", "items", userId, requestId, filter, pager.cursor],
    queryFn: () => getIncentiveItems({ user_id: userId, payment_request_id: requestId, ...filter, after_id: pager.cursor }),
  });
  const items = itemsQ.data?.items ?? [];
  const next = itemsQ.data?.nextAfterId;
  const selectable = items.filter((i) => isRequestable(i.status));
  const selected = selectable.filter((i) => selection?.ids.has(i.id)).length;
  const showReason = items.some((item) => item.status === "rejected");
  const cols = 6 + Number(Boolean(selection)) + Number(showReason);
  return (
    <div className="min-w-0 rounded-lg border bg-background">
      {itemsQ.isError && (
        <div className="flex flex-wrap items-center gap-3 p-2">
          <p role="alert" className="text-sm text-destructive">Could not load the incentives.</p>
          <Button size="sm" variant="outline" onClick={() => void itemsQ.refetch()}>Try again</Button>
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            {selection && (
              <TableHead className={`${thCls} w-10`}>
                <Checkbox
                  aria-label="Select eligible incentives on this page"
                  disabled={selection.disabled || !selectable.length}
                  checked={selected > 0 && (selected === selectable.length ? true : "indeterminate")}
                  onCheckedChange={(v) => selection.toggle(selectable.map((i) => i.id), v === true)}
                />
              </TableHead>
            )}
            <TableHead className={thCls}>Vehicle</TableHead>
            <TableHead className={thCls}>Category</TableHead>
            <TableHead className={`${thCls} text-right`}>Before tax</TableHead>
            <TableHead className={thCls}>Status</TableHead>
            {showReason && <TableHead className={thCls}>Rejection reason</TableHead>}
            <TableHead className={thCls}>Lead date</TableHead>
            <TableHead className={thCls}>Qualified on</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {itemsQ.isLoading ? <SkeletonRows cols={cols} rows={2} />
            : items.length === 0 ? (itemsQ.isError ? null : <EmptyRow cols={cols} text="No incentives to show on this page." />)
              : items.map((i) => (
                <TableRow key={i.id}>
                  {selection && (
                    <TableCell className={tdCls}>
                      <Checkbox
                        aria-label={`Select ${i.category} incentive${i.vehicleNumber ? ` for ${i.vehicleNumber}` : ""}`}
                        disabled={selection.disabled || !isRequestable(i.status)}
                        checked={selection.ids.has(i.id)}
                        onCheckedChange={(v) => selection.toggle([i.id], v === true)}
                      />
                    </TableCell>
                  )}
                  <TableCell className={tdCls}>{i.vehicleNumber ?? "—"}</TableCell>
                  <TableCell className={tdCls}>{i.category}</TableCell>
                  <TableCell className={`${tdCls} text-right tabular-nums`}>{money(i.amount)}</TableCell>
                  <TableCell className={tdCls}><Pill tone={STATUS_TONE[i.status]}>{statusLabel(i.status)}</Pill></TableCell>
                  {showReason && (
                    <TableCell className={`${tdCls} min-w-40 max-w-80 whitespace-pre-wrap break-words`}>
                      {i.status === "rejected" ? (i.rejectionReason === undefined ? rejectionFallback : i.rejectionReason) ?? "No reason provided" : "—"}
                    </TableCell>
                  )}
                  <TableCell className={tdCls}>{formatPayoutDate(i.leadCreatedAt)}</TableCell>
                  <TableCell className={tdCls}>{formatPayoutDate(i.qualifiedAt)}</TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
      <CursorPager label="Incentive pages" page={pager.page} hasNext={next != null}
        busy={itemsQ.isLoading} previous={pager.previous} next={() => { if (next != null) pager.next(next); }} />
    </div>
  );
}
