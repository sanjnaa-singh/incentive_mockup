import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { reviewIncentiveRequests, submitIncentiveRequests, type PayoutSelection } from "@/services/incentive-client";
import { formatPayoutPeriod } from "./status";
import { Field, money, tdCls, thCls } from "./ui";

export type ReviewSelection = {
  input: PayoutSelection;
  names: ReadonlyMap<number, string>;
};

export function PayoutReviewDialog({
  selection, onClose, onSent, restoreFocus,
}: {
  selection: ReviewSelection;
  onClose: () => void;
  onSent: () => void;
  restoreFocus: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [comment, setComment] = useState("");
  const preview = useQuery({
    queryKey: ["payout-review", selection.input],
    queryFn: () => reviewIncentiveRequests(selection.input),
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const send = useMutation({
    mutationFn: (token: string) => submitIncentiveRequests({ ...selection.input, comment: comment.trim(), review_token: token }),
    onSuccess: ({ requests }) => {
      toast.success(`${requests.length} ${requests.length === 1 ? "request" : "requests"} sent for approval.`);
      onSent();
    },
  });
  const review = preview.data;
  const reload = () => {
    send.reset();
    void preview.refetch();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !send.isPending) onClose(); }}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
        showCloseButton={!send.isPending}
        onOpenAutoFocus={(e) => { e.preventDefault(); titleRef.current?.focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); restoreFocus(); }}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1}>Review payout requests</DialogTitle>
          <DialogDescription>Check who is included and the amounts before sending. Each person gets one request.</DialogDescription>
        </DialogHeader>
        {preview.isFetching ? <p role="status" className="text-sm">Checking the incentives in your selection…</p>
          : preview.isError ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-destructive">{preview.error.message}</p>
              <Button size="sm" variant="outline" onClick={reload}>Check again</Button>
            </div>
          ) : review?.count && review.from && review.to ? (
            <>
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{money(review.grossTotal)} before tax</p>
                <p>{review.people.length} {review.people.length === 1 ? "person" : "people"} · {review.count} {review.count === 1 ? "incentive" : "incentives"}</p>
                <p className="text-muted-foreground">{formatPayoutPeriod(review.from, review.to)} · {selection.input.date_type === "lead" ? "Lead date" : "Date qualified"}</p>
                {selection.input.all_outstanding && <p className="mt-1 font-medium">All outstanding matching the chosen status, across dates.</p>}
              </div>
              {review.people.length < selection.names.size && (
                <p className="text-sm text-muted-foreground">People without matching incentives are not included.</p>
              )}
              <div className="max-h-56 overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="People included in this payout">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead className={thCls}>Person</TableHead><TableHead className={thCls}>Incentives</TableHead>
                    <TableHead className={`${thCls} text-right`}>Before tax</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>{review.people.map((p) => (
                    <TableRow key={p.userId}>
                      <TableCell className={`${tdCls} whitespace-normal`}>{selection.names.get(p.userId) ?? `Employee ${p.userId}`}</TableCell>
                      <TableCell className={tdCls}>{p.count}</TableCell>
                      <TableCell className={`${tdCls} text-right tabular-nums`}>{money(p.grossTotal)}</TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </div>
              <Field label="Note for the approver (required)">
                <textarea
                  className="min-h-16 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="For example, November incentives"
                  maxLength={1000}
                  disabled={send.isPending}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </Field>
            </>
          ) : <p role="status" className="text-sm">No eligible incentives remain in this selection. Go back and refresh the list.</p>}
        {send.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{send.error.message}</p>
            <Button size="sm" variant="outline" onClick={reload}>Review again</Button>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={send.isPending} onClick={onClose}>Cancel</Button>
          <Button disabled={!review?.count || preview.isFetching || preview.isError || send.isError || !comment.trim()} loading={send.isPending} onClick={() => { if (review) send.mutate(review.reviewToken); }}>
            Send for approval
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
