import type { IncentiveStatus } from "@/services/incentive-client";

const labels: Record<IncentiveStatus | "mixed", string> = {
  to_be_paid: "Ready to request",
  requested: "Awaiting approval",
  approved: "Approved for payment",
  rejected: "Rejected",
  payment_waiting: "Sent for payment",
  paid: "Paid",
  mixed: "Multiple statuses",
};

export const statusLabel = (status: IncentiveStatus | "mixed"): string => labels[status];

export type PayoutCapabilities = {
  submit: boolean;
  decide: boolean;
  export: boolean;
  settle: boolean;
};

export const PAYOUT_STATUSES: IncentiveStatus[] = ["to_be_paid", "requested", "approved", "payment_waiting", "paid", "rejected"];
export const isRequestable = (s: IncentiveStatus) => s === "to_be_paid" || s === "rejected";
export const isDownloadable = (s: IncentiveStatus) => s === "approved" || s === "payment_waiting";
export type PayoutQueue = "prepare" | "review" | "payments" | "overview";

export function payoutQueues(caps: PayoutCapabilities): PayoutQueue[] {
  return [
    ...(caps.submit ? ["prepare" as const] : []),
    ...(caps.submit || caps.decide ? ["review" as const] : []),
    ...(caps.export || caps.settle ? ["payments" as const] : []),
    "overview",
  ];
}

export function defaultPayoutQueue(caps: PayoutCapabilities): PayoutQueue {
  if (caps.submit) return "prepare";
  if (caps.decide) return "review";
  if (caps.export || caps.settle) return "payments";
  return "overview";
}

export type PeopleStatus = "" | "to_be_paid" | "rejected";
export const submitStatus = (status: string): Exclude<PeopleStatus, ""> | undefined =>
  status === "to_be_paid" || status === "rejected" ? status : undefined;

export function payoutMonth(period: "this" | "last", now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value) - 1 - (period === "last" ? 1 : 0);
  return {
    from: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
    to: new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10),
  };
}

const dateFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
export const formatPayoutDate = (s: string) => dateFormatter.format(new Date(s));
export const formatPayoutPeriod = (from: string, to: string) =>
  from === to ? formatPayoutDate(from) : `${formatPayoutDate(from)} – ${formatPayoutDate(to)}`;

export const settlementReasonLabel: Record<string, string> = {
  missing_payment_request_id: "Payment Req ID is missing",
  unknown_request: "No approved request matches this line",
  unknown_category: "Category not recognised",
  missing_utr: "UTR is missing",
  bad_payout_date: "Payout date is not a valid YYYY-MM-DD date",
  future_payout_date: "Payout date is in the future",
  amount_mismatch: "Gross does not match the approved amount",
  bad_tax: "Tax is not a valid amount for this line",
  bad_utr: "UTR is not valid",
  payout_before_approval: "Payout date is before the approval date",
  missing_gross: "Gross is missing",
  bad_gross: "Gross is not a valid amount",
  duplicate_utr: "UTR is already used for another request",
  already_paid_differently: "Already paid with different details",
};
