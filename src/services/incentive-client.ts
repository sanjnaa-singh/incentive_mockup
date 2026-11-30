// Standalone stateful mock client for the Incentive Payouts mockup.

export type IncentiveStatus =
  | "to_be_paid"
  | "requested"
  | "approved"
  | "rejected"
  | "payment_waiting"
  | "paid";

export type IncentiveFilter = {
  from?: string;
  to?: string;
  date_type?: "lead" | "qualified";
  branch_id?: number;
  status?: string;
  search?: string;
};

export type IncentiveSummary = {
  byStatus: Record<IncentiveStatus, { count: number; amount: number }>;
};

export type IncentiveUserRow = {
  userId: number;
  name: string;
  empId: string | null;
  branches: { id: number; name: string }[];
  total: number;
  status: IncentiveStatus | "mixed";
  categories: {
    submoduleId: number;
    name: string;
    qualifiedCount: number;
    amount: number;
    statusCounts: Partial<Record<IncentiveStatus, number>>;
  }[];
};

export type IncentiveItem = {
  id: number;
  leadId: number;
  vehicleNumber: string | null;
  category: string;
  amount: number;
  status: IncentiveStatus;
  paymentRequestId: string | null;
  leadCreatedAt: string;
  qualifiedAt: string;
  rejectionReason?: string | null;
};

export type IncentiveRequest = {
  paymentRequestId: string;
  userId: number;
  name: string;
  empId: string | null;
  periodFrom: string;
  periodTo: string;
  grossTotal: number;
  submittedBy: number;
  submittedAt: string;
  submitComment: string;
  decisionNote: string | null;
  statuses: IncentiveStatus[];
  byStatus: Partial<IncentiveSummary["byStatus"]>;
  taxAmount: number | null;
  netAmount: number | null;
  settlementStatus: "partially_paid" | "paid" | null;
  cashPaid: number | null;
  deductionRecorded: number | null;
  outstandingAmount: number | null;
  legacySettlement: boolean;
};

export type PreparedRun = {
  id: number;
  runDate: string;
  periodFrom: string;
  periodTo: string;
  eligibleUsers: number;
  eligibleLeads: number;
  eligibleAmount: number;
};

export type SettlementField =
  | "cash"
  | "date"
  | "reference"
  | "requestId"
  | "userId"
  | "empId"
  | "gross"
  | "deduction"
  | "employeeName"
  | "transferStatus";
export type SettlementColumns = Partial<Record<SettlementField, number>>;
export type SettlementMapping = { name: string; headers: Partial<Record<SettlementField, string>> };
export type SettlementArchive = { id: string; sheet: string; archivedAt: string };
export type SettlementMappingSnapshot = {
  dateFormat: SettlementDateFormat;
  columns: Partial<Record<SettlementField, { index: number; letter: string; header: string }>>;
};
export type SettlementWorkbook = {
  sheets: string[];
  sheet: string | null;
  columns: { index: number; letter: string; header: string; samples: string[]; textDateSample?: string }[];
  suggested: SettlementColumns;
  statusColumns?: number[];
  archivedMapping?: SettlementMappingSnapshot;
};
export type SettlementTarget = {
  requestId: string;
  userId: number;
  name: string;
  empId: string | null;
  periodFrom: string;
  periodTo: string;
  gross: number;
  cash: number;
  deduction: number;
  approvedOn: string | null;
};
export type SettlementLink = { rowNumber: number; requestId: string; reason: string };
export type SettlementDateFormat = "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY/MM/DD" | "YYYY-MM-DD";
export type SettlementInput = { sheet: string; columns: SettlementColumns; links: SettlementLink[]; dateFormat?: SettlementDateFormat };
export type SettlementReviewRow = {
  rowNumber: number;
  source: Partial<Record<SettlementField, string>>;
  status: "ready" | "unmatched" | "invalid" | "recorded" | "skipped";
  message: string;
  cash: number | null;
  deduction: number | null;
  date: string;
  reference: string;
  target: SettlementTarget | null;
  manualReason: string | null;
  remainingBefore: number | null;
  remainingAfter: number | null;
};
export type SettlementResult = {
  cashPaise: number;
  recorded: { rowNumber: number; requestId: string; remaining: number }[];
  remaining: { rowNumber: number; status: SettlementReviewRow["status"] | "not_selected"; message: string }[];
};

export type PayoutSelection = {
  user_ids: number[];
  from?: string;
  to?: string;
  all_outstanding?: boolean;
  ledger_ids?: number[];
  date_type: "lead" | "qualified";
  run_id?: number;
  status?: "to_be_paid" | "rejected";
};

export type PayoutReview = {
  reviewToken: string;
  from: string | null;
  to: string | null;
  count: number;
  grossTotal: number;
  people: { userId: number; count: number; grossTotal: number }[];
};

export type PayoutDownload = { scope: "all" } | { scope: "selected"; ids: string[] };

type PaymentImportStatus = {
  id: string;
  status: "queued" | "processing" | "ready" | "failed";
  expiresAt: string;
  workbook?: SettlementWorkbook;
  error?: string;
};

type PersonMeta = {
  userId: number;
  name: string;
  empId: string | null;
  branches: { id: number; name: string }[];
};

type StoredItem = IncentiveItem & {
  userId: number;
  submoduleId: number;
};

type StoredRequest = {
  paymentRequestId: string;
  userId: number;
  periodFrom: string;
  periodTo: string;
  submittedBy: number;
  submittedAt: string;
  submitComment: string;
  decisionNote: string | null;
  approvedOn: string | null;
  cashPaid: number;
  deductionRecorded: number;
};

const ALL_STATUSES: IncentiveStatus[] = [
  "to_be_paid",
  "requested",
  "approved",
  "rejected",
  "payment_waiting",
  "paid",
];

const PEOPLE: PersonMeta[] = [
  { userId: 101, name: "Aarav Sharma", empId: "NT-1042", branches: [{ id: 1, name: "Nandi Toyota Hosur Road" }] },
  { userId: 102, name: "Priya Nair", empId: "NT-1088", branches: [{ id: 20, name: "Nandi Toyota Whitefield" }] },
  { userId: 103, name: "Karthik Rao", empId: "NT-1105", branches: [{ id: 21, name: "Nandi Toyota Bommanahalli" }] },
  { userId: 104, name: "Divya Menon", empId: "NT-1129", branches: [{ id: 1, name: "Nandi Toyota Hosur Road" }, { id: 30, name: "BG Road" }] },
  { userId: 105, name: "Rohan Kulkarni", empId: "NT-1174", branches: [{ id: 24, name: "Nandi Toyota Banaswadi" }] },
  { userId: 106, name: "Sneha Patil", empId: "NT-1203", branches: [{ id: 31, name: "KR Road" }] },
];

function createInitialData() {
  const items: StoredItem[] = [
    // Aarav Sharma — ready to request + requested
    { id: 1001, userId: 101, leadId: 91001, vehicleNumber: "KA01AB4521", submoduleId: 1, category: "Insurance", amount: 1200, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-04T09:15:00Z", qualifiedAt: "2026-11-05T14:20:00Z" },
    { id: 1002, userId: 101, leadId: 91002, vehicleNumber: "KA01CD8832", submoduleId: 2, category: "Dent", amount: 850, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-07T11:30:00Z", qualifiedAt: "2026-11-08T10:10:00Z" },
    { id: 1003, userId: 101, leadId: 91003, vehicleNumber: "KA03EF1190", submoduleId: 3, category: "Battery", amount: 600, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-12T16:00:00Z", qualifiedAt: "2026-11-13T09:45:00Z" },
    { id: 1004, userId: 101, leadId: 91004, vehicleNumber: "KA05GH7720", submoduleId: 1, category: "Insurance", amount: 1500, status: "approved", paymentRequestId: "PR-2026-0041", leadCreatedAt: "2026-10-18T10:00:00Z", qualifiedAt: "2026-10-20T12:00:00Z" },
    { id: 1005, userId: 101, leadId: 91005, vehicleNumber: "KA01JK3014", submoduleId: 6, category: "Extended Warranty", amount: 950, status: "approved", paymentRequestId: "PR-2026-0041", leadCreatedAt: "2026-10-22T13:15:00Z", qualifiedAt: "2026-10-24T17:30:00Z" },

    // Priya Nair — ready + requested (submitted by userId 10, so non-self-approve testing works)
    { id: 1006, userId: 102, leadId: 91006, vehicleNumber: "KA53LM9901", submoduleId: 1, category: "Insurance", amount: 1400, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-06T08:40:00Z", qualifiedAt: "2026-11-07T11:10:00Z" },
    { id: 1007, userId: 102, leadId: 91007, vehicleNumber: "KA53NP2210", submoduleId: 4, category: "Emission", amount: 450, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-11T15:05:00Z", qualifiedAt: "2026-11-12T16:25:00Z" },
    { id: 1008, userId: 102, leadId: 91008, vehicleNumber: "KA03QR5412", submoduleId: 1, category: "Insurance", amount: 1800, status: "requested", paymentRequestId: "PR-2026-0042", leadCreatedAt: "2026-10-25T10:15:00Z", qualifiedAt: "2026-10-27T14:50:00Z" },
    { id: 1009, userId: 102, leadId: 91009, vehicleNumber: "KA03ST6702", submoduleId: 2, category: "Dent", amount: 1100, status: "requested", paymentRequestId: "PR-2026-0042", leadCreatedAt: "2026-10-28T09:00:00Z", qualifiedAt: "2026-10-29T12:10:00Z" },

    // Karthik Rao — requested (by another manager id 22) + payment_waiting
    { id: 1010, userId: 103, leadId: 91010, vehicleNumber: "KA51UV3381", submoduleId: 5, category: "FC", amount: 750, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-14T11:20:00Z", qualifiedAt: "2026-11-15T15:00:00Z" },
    { id: 1011, userId: 103, leadId: 91011, vehicleNumber: "KA51WX8910", submoduleId: 1, category: "Insurance", amount: 1650, status: "requested", paymentRequestId: "PR-2026-0043", leadCreatedAt: "2026-11-01T09:00:00Z", qualifiedAt: "2026-11-02T11:45:00Z" },
    { id: 1012, userId: 103, leadId: 91012, vehicleNumber: "KA01YZ4409", submoduleId: 3, category: "Battery", amount: 900, status: "payment_waiting", paymentRequestId: "PR-2026-0039", leadCreatedAt: "2026-10-10T10:00:00Z", qualifiedAt: "2026-10-11T13:30:00Z" },
    { id: 1013, userId: 103, leadId: 91013, vehicleNumber: "KA01AA1209", submoduleId: 1, category: "Insurance", amount: 1300, status: "payment_waiting", paymentRequestId: "PR-2026-0039", leadCreatedAt: "2026-10-12T14:10:00Z", qualifiedAt: "2026-10-14T16:00:00Z" },

    // Divya Menon — rejected + paid
    { id: 1014, userId: 104, leadId: 91014, vehicleNumber: "KA05BB7811", submoduleId: 2, category: "Dent", amount: 1150, status: "rejected", paymentRequestId: null, leadCreatedAt: "2026-10-19T12:00:00Z", qualifiedAt: "2026-10-21T10:30:00Z", rejectionReason: "Duplicate dent claim — verify job card number before resubmitting." },
    { id: 1015, userId: 104, leadId: 91015, vehicleNumber: "KA05CC9042", submoduleId: 1, category: "Insurance", amount: 1250, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-16T09:50:00Z", qualifiedAt: "2026-11-18T11:15:00Z" },
    { id: 1016, userId: 104, leadId: 91016, vehicleNumber: "KA05DD1103", submoduleId: 6, category: "Extended Warranty", amount: 2200, status: "paid", paymentRequestId: "PR-2026-0035", leadCreatedAt: "2026-09-14T09:00:00Z", qualifiedAt: "2026-09-16T15:40:00Z" },

    // Rohan Kulkarni — ready + approved
    { id: 1017, userId: 105, leadId: 91017, vehicleNumber: "KA04EE5521", submoduleId: 1, category: "Insurance", amount: 1350, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-19T10:25:00Z", qualifiedAt: "2026-11-20T14:00:00Z" },
    { id: 1018, userId: 105, leadId: 91018, vehicleNumber: "KA04FF6719", submoduleId: 4, category: "Emission", amount: 500, status: "approved", paymentRequestId: "PR-2026-0044", leadCreatedAt: "2026-10-26T11:00:00Z", qualifiedAt: "2026-10-28T16:20:00Z" },

    // Sneha Patil — partially paid + ready
    { id: 1019, userId: 106, leadId: 91019, vehicleNumber: "KA02GG8004", submoduleId: 1, category: "Insurance", amount: 2000, status: "payment_waiting", paymentRequestId: "PR-2026-0040", leadCreatedAt: "2026-10-08T09:30:00Z", qualifiedAt: "2026-10-09T13:15:00Z" },
    { id: 1020, userId: 106, leadId: 91020, vehicleNumber: "KA02HH3392", submoduleId: 2, category: "Dent", amount: 950, status: "to_be_paid", paymentRequestId: null, leadCreatedAt: "2026-11-21T15:45:00Z", qualifiedAt: "2026-11-22T10:30:00Z" },
  ];

  const requests: StoredRequest[] = [
    {
      paymentRequestId: "PR-2026-0035",
      userId: 104,
      periodFrom: "2026-09-01",
      periodTo: "2026-09-30",
      submittedBy: 22,
      submittedAt: "2026-10-02T10:00:00Z",
      submitComment: "September Extended Warranty payout",
      decisionNote: "Verified against policy register",
      approvedOn: "2026-10-04",
      cashPaid: 1980,
      deductionRecorded: 220,
    },
    {
      paymentRequestId: "PR-2026-0039",
      userId: 103,
      periodFrom: "2026-10-01",
      periodTo: "2026-10-15",
      submittedBy: 22,
      submittedAt: "2026-10-16T09:30:00Z",
      submitComment: "October first half incentives",
      decisionNote: "Approved for batch transfer",
      approvedOn: "2026-10-17",
      cashPaid: 0,
      deductionRecorded: 0,
    },
    {
      paymentRequestId: "PR-2026-0040",
      userId: 106,
      periodFrom: "2026-10-01",
      periodTo: "2026-10-15",
      submittedBy: 22,
      submittedAt: "2026-10-16T10:15:00Z",
      submitComment: "October insurance conversion",
      decisionNote: "Approved; partial advance released",
      approvedOn: "2026-10-18",
      cashPaid: 1000,
      deductionRecorded: 100,
    },
    {
      paymentRequestId: "PR-2026-0041",
      userId: 101,
      periodFrom: "2026-10-16",
      periodTo: "2026-10-31",
      submittedBy: 22,
      submittedAt: "2026-11-01T11:00:00Z",
      submitComment: "October second half incentives",
      decisionNote: "Approved by branch head",
      approvedOn: "2026-11-02",
      cashPaid: 0,
      deductionRecorded: 0,
    },
    {
      paymentRequestId: "PR-2026-0042",
      userId: 102,
      periodFrom: "2026-10-16",
      periodTo: "2026-10-31",
      submittedBy: 10,
      submittedAt: "2026-11-03T12:20:00Z",
      submitComment: "Whitefield SA October incentives",
      decisionNote: null,
      approvedOn: null,
      cashPaid: 0,
      deductionRecorded: 0,
    },
    {
      paymentRequestId: "PR-2026-0043",
      userId: 103,
      periodFrom: "2026-11-01",
      periodTo: "2026-11-15",
      submittedBy: 22,
      submittedAt: "2026-11-16T09:10:00Z",
      submitComment: "Bommanahalli Insurance payout",
      decisionNote: null,
      approvedOn: null,
      cashPaid: 0,
      deductionRecorded: 0,
    },
    {
      paymentRequestId: "PR-2026-0044",
      userId: 105,
      periodFrom: "2026-10-16",
      periodTo: "2026-10-31",
      submittedBy: 22,
      submittedAt: "2026-11-02T16:40:00Z",
      submitComment: "Banaswadi emission incentives",
      decisionNote: "Approved",
      approvedOn: "2026-11-03",
      cashPaid: 0,
      deductionRecorded: 0,
    },
  ];

  const runs: PreparedRun[] = [
    {
      id: 12,
      runDate: "2026-11-16",
      periodFrom: "2026-11-01",
      periodTo: "2026-11-15",
      eligibleUsers: 3,
      eligibleLeads: 5,
      eligibleAmount: 4750,
    },
  ];

  const mappings: SettlementMapping[] = [
    {
      name: "HDFC NEFT Payout Return",
      headers: {
        requestId: "Request ID",
        employeeName: "Employee Name",
        empId: "Emp Code",
        cash: "Paid Amount",
        deduction: "TDS",
        date: "Value Date",
        reference: "UTR Number",
      },
    },
  ];

  const archives: SettlementArchive[] = [
    { id: "arch-oct-01", sheet: "Oct_Transfers", archivedAt: "2026-10-20T11:30:00Z" },
  ];

  return {
    items,
    requests,
    runs,
    mappings,
    archives,
    nextReqSeq: 45,
    reviews: new Map<string, { input: PayoutSelection; from: string; to: string; items: StoredItem[] }>(),
    imports: new Map<string, { fileName: string; workbook: SettlementWorkbook }>(),
    previewTokens: new Map<string, SettlementReviewRow[]>(),
  };
}

let store = createInitialData();

export function resetMockPayoutData() {
  store = createInitialData();
}

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const personOf = (userId: number) =>
  PEOPLE.find((p) => p.userId === userId) ?? { userId, name: `Employee ${userId}`, empId: null, branches: [] };

function matchesItemFilter(item: StoredItem, f: IncentiveFilter) {
  if (f.status) {
    const allowed = f.status.split(",");
    if (!allowed.includes(item.status)) return false;
  }
  const dateField = f.date_type === "qualified" ? item.qualifiedAt : item.leadCreatedAt;
  const day = dateField.slice(0, 10);
  if (f.from && day < f.from) return false;
  if (f.to && day > f.to) return false;
  if (f.search) {
    const q = f.search.trim().toLowerCase();
    const person = personOf(item.userId);
    const hay = `${person.name} ${person.empId ?? ""} ${item.vehicleNumber ?? ""} ${item.category}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function hydrateRequest(req: StoredRequest): IncentiveRequest {
  const person = personOf(req.userId);
  const reqItems = store.items.filter((i) => i.paymentRequestId === req.paymentRequestId);
  const grossTotal = reqItems.reduce((sum, i) => sum + i.amount, 0);
  const byStatus: Partial<IncentiveSummary["byStatus"]> = {};
  const statuses: IncentiveStatus[] = [];
  for (const i of reqItems) {
    if (!byStatus[i.status]) {
      byStatus[i.status] = { count: 0, amount: 0 };
      statuses.push(i.status);
    }
    byStatus[i.status]!.count += 1;
    byStatus[i.status]!.amount += i.amount;
  }
  const settled = req.cashPaid + req.deductionRecorded;
  const outstanding = Math.max(0, grossTotal - settled);
  const settlementStatus: IncentiveRequest["settlementStatus"] =
    statuses.every((s) => s === "paid")
      ? "paid"
      : settled > 0 && outstanding > 0
        ? "partially_paid"
        : null;

  return {
    paymentRequestId: req.paymentRequestId,
    userId: req.userId,
    name: person.name,
    empId: person.empId,
    periodFrom: req.periodFrom,
    periodTo: req.periodTo,
    grossTotal,
    submittedBy: req.submittedBy,
    submittedAt: req.submittedAt,
    submitComment: req.submitComment,
    decisionNote: req.decisionNote,
    statuses,
    byStatus,
    taxAmount: req.deductionRecorded > 0 ? req.deductionRecorded : null,
    netAmount: req.cashPaid > 0 ? req.cashPaid : null,
    settlementStatus,
    cashPaid: req.cashPaid > 0 ? req.cashPaid : null,
    deductionRecorded: req.deductionRecorded > 0 ? req.deductionRecorded : null,
    outstandingAmount: settled > 0 ? outstanding : null,
    legacySettlement: false,
  };
}

export async function getIncentiveSummary(f: IncentiveFilter): Promise<IncentiveSummary> {
  await delay();
  const byStatus = Object.fromEntries(ALL_STATUSES.map((s) => [s, { count: 0, amount: 0 }])) as IncentiveSummary["byStatus"];
  for (const item of store.items) {
    if (!matchesItemFilter(item, f)) continue;
    byStatus[item.status].count += 1;
    byStatus[item.status].amount += item.amount;
  }
  return { byStatus };
}

export async function getIncentiveUsers(f: IncentiveFilter & { after_user_id?: number }) {
  await delay();
  const matching = store.items.filter((i) => matchesItemFilter(i, f));
  const users: IncentiveUserRow[] = [];

  for (const person of PEOPLE) {
    if (f.after_user_id && person.userId <= f.after_user_id) continue;
    const rows = matching.filter((i) => i.userId === person.userId);
    if (rows.length === 0) continue;

    const catMap = new Map<number, IncentiveUserRow["categories"][number]>();
    const statuses = new Set<IncentiveStatus>();
    let total = 0;

    for (const r of rows) {
      total += r.amount;
      statuses.add(r.status);
      let cat = catMap.get(r.submoduleId);
      if (!cat) {
        cat = { submoduleId: r.submoduleId, name: r.category, qualifiedCount: 0, amount: 0, statusCounts: {} };
        catMap.set(r.submoduleId, cat);
      }
      cat.qualifiedCount += 1;
      cat.amount += r.amount;
      cat.statusCounts[r.status] = (cat.statusCounts[r.status] ?? 0) + 1;
    }

    users.push({
      userId: person.userId,
      name: person.name,
      empId: person.empId,
      branches: person.branches,
      total,
      status: statuses.size === 1 ? [...statuses][0] : "mixed",
      categories: [...catMap.values()],
    });
  }

  return { users, nextAfterUserId: null };
}

export async function getIncentiveItems(
  p: { user_id?: number; payment_request_id?: string; after_id?: number } & IncentiveFilter,
) {
  await delay();
  const filtered = store.items.filter((item) => {
    if (p.user_id !== undefined && item.userId !== p.user_id) return false;
    if (p.payment_request_id !== undefined && item.paymentRequestId !== p.payment_request_id) return false;
    if (p.after_id !== undefined && item.id <= p.after_id) return false;
    return matchesItemFilter(item, p);
  });
  return {
    items: filtered.map(({ userId: _u, submoduleId: _s, ...item }) => item),
    nextAfterId: null,
  };
}

export async function getIncentiveRequests(status?: string, afterId?: string) {
  await delay();
  const hydrated = store.requests
    .map(hydrateRequest)
    .filter((r) => r.statuses.length > 0)
    .filter((r) => {
      if (!status) return true;
      if (status === "partially_paid") return r.settlementStatus === "partially_paid";
      return r.statuses.includes(status as IncentiveStatus);
    })
    .sort((a, b) => b.paymentRequestId.localeCompare(a.paymentRequestId));

  const startIdx = afterId ? hydrated.findIndex((r) => r.paymentRequestId === afterId) + 1 : 0;
  return { requests: hydrated.slice(startIdx), nextAfterId: null };
}

export async function getPreparedRuns(_cursor?: string) {
  await delay();
  return { rows: [...store.runs], cursor: null };
}

export async function dismissPreparedRun(id: number) {
  await delay();
  store.runs = store.runs.filter((r) => r.id !== id);
  return null;
}

export async function reviewIncentiveRequests(input: PayoutSelection): Promise<PayoutReview> {
  await delay(160);
  const targetStatus: IncentiveStatus = input.status ?? "to_be_paid";
  const pickedIds = input.ledger_ids ? new Set(input.ledger_ids) : null;
  const userSet = new Set(input.user_ids);

  const selected = store.items.filter((i) => {
    if (!userSet.has(i.userId)) return false;
    if (i.status !== targetStatus) return false;
    if (pickedIds) return pickedIds.has(i.id);
    if (input.all_outstanding) return true;
    const day = (input.date_type === "qualified" ? i.qualifiedAt : i.leadCreatedAt).slice(0, 10);
    if (input.from && day < input.from) return false;
    if (input.to && day > input.to) return false;
    return true;
  });

  const days = selected
    .map((i) => (input.date_type === "qualified" ? i.qualifiedAt : i.leadCreatedAt).slice(0, 10))
    .sort();
  const from = input.from ?? days[0] ?? null;
  const to = input.to ?? days[days.length - 1] ?? null;

  const byPerson = new Map<number, { userId: number; count: number; grossTotal: number }>();
  for (const item of selected) {
    const entry = byPerson.get(item.userId) ?? { userId: item.userId, count: 0, grossTotal: 0 };
    entry.count += 1;
    entry.grossTotal += item.amount;
    byPerson.set(item.userId, entry);
  }

  const reviewToken = `rev-${Date.now()}`;
  if (from && to) {
    store.reviews.set(reviewToken, { input, from, to, items: selected });
  }

  return {
    reviewToken,
    from,
    to,
    count: selected.length,
    grossTotal: selected.reduce((sum, i) => sum + i.amount, 0),
    people: [...byPerson.values()],
  };
}

export async function submitIncentiveRequests(
  input: PayoutSelection & { comment: string; review_token: string },
) {
  await delay(180);
  const cached = store.reviews.get(input.review_token);
  if (!cached) throw new Error("Selection expired. Please review again.");

  const created: { paymentRequestId: string; userId: number; grossTotal: number }[] = [];
  const byUser = new Map<number, StoredItem[]>();
  for (const item of cached.items) {
    const list = byUser.get(item.userId) ?? [];
    list.push(item);
    byUser.set(item.userId, list);
  }

  const now = new Date().toISOString();
  for (const [userId, items] of byUser.entries()) {
    const reqId = `PR-2026-${String(store.nextReqSeq++).padStart(4, "0")}`;
    let grossTotal = 0;
    for (const item of items) {
      item.status = "requested";
      item.paymentRequestId = reqId;
      item.rejectionReason = null;
      grossTotal += item.amount;
    }
    store.requests.push({
      paymentRequestId: reqId,
      userId,
      periodFrom: cached.from,
      periodTo: cached.to,
      submittedBy: 10,
      submittedAt: now,
      submitComment: input.comment,
      decisionNote: null,
      approvedOn: null,
      cashPaid: 0,
      deductionRecorded: 0,
    });
    created.push({ paymentRequestId: reqId, userId, grossTotal });
  }

  store.reviews.delete(input.review_token);
  return { requests: created };
}

export async function withdrawIncentiveRequest(id: string) {
  await delay(140);
  for (const item of store.items) {
    if (item.paymentRequestId === id && item.status === "requested") {
      item.status = "to_be_paid";
      item.paymentRequestId = null;
    }
  }
  store.requests = store.requests.filter((r) => r.paymentRequestId !== id);
  return { withdrawn: true };
}

export async function decideIncentiveRequests(input: {
  payment_request_ids: string[];
  action: "approve" | "reject";
  note?: string;
}) {
  await delay(160);
  const idSet = new Set(input.payment_request_ids);
  const today = new Date().toISOString().slice(0, 10);

  for (const req of store.requests) {
    if (!idSet.has(req.paymentRequestId)) continue;
    req.decisionNote = input.note?.trim() || (input.action === "approve" ? "Approved" : "Rejected");
    if (input.action === "approve") req.approvedOn = today;
  }

  for (const item of store.items) {
    if (!item.paymentRequestId || !idSet.has(item.paymentRequestId)) continue;
    if (item.status !== "requested") continue;
    if (input.action === "approve") {
      item.status = "approved";
    } else {
      item.status = "rejected";
      item.rejectionReason = input.note?.trim() || "Rejected during review";
    }
  }

  return { updated: input.payment_request_ids.length };
}

export async function markIncentivesSent(payment_request_ids: string[]) {
  await delay(140);
  const idSet = new Set(payment_request_ids);
  for (const item of store.items) {
    if (item.paymentRequestId && idSet.has(item.paymentRequestId) && item.status === "approved") {
      item.status = "payment_waiting";
    }
  }
  return { updated: payment_request_ids.length };
}

export async function downloadPayoutExcel(target: PayoutDownload): Promise<Blob> {
  await delay(150);
  const eligible = store.requests
    .map(hydrateRequest)
    .filter((r) => r.statuses.some((s) => s === "approved" || s === "payment_waiting"))
    .filter((r) => (target.scope === "all" ? true : target.ids.includes(r.paymentRequestId)));

  if (!eligible.length) throw new Error("No eligible approved or sent-for-payment requests found");

  const lines = [
    ["Request ID", "Employee Name", "Emp Code", "Period From", "Period To", "Gross (INR)", "Outstanding (INR)"].join(","),
    ...eligible.map((r) =>
      [
        r.paymentRequestId,
        `"${r.name}"`,
        r.empId ?? "",
        r.periodFrom,
        r.periodTo,
        r.grossTotal,
        r.outstandingAmount ?? r.grossTotal,
      ].join(","),
    ),
  ];
  return new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
}

export async function downloadSamplePayoutExcel(): Promise<Blob> {
  await delay(100);
  const csv = [
    "Request ID,Employee Name,Emp Code,Paid Amount,TDS,Value Date,UTR Number",
    "PR-2026-0041,Aarav Sharma,NT-1042,2205,245,18/11/2026,UTR2611180041",
    "PR-2026-0039,Karthik Rao,NT-1105,1980,220,18/11/2026,UTR2611180039",
  ].join("\n");
  return new Blob([csv], { type: "text/csv;charset=utf-8" });
}

function buildMockWorkbook(sheet = "Bank_Payouts"): SettlementWorkbook {
  const candidates = store.requests
    .map(hydrateRequest)
    .filter((r) => r.statuses.some((s) => s === "approved" || s === "payment_waiting"));
  const first = candidates[0];
  const second = candidates[1];

  return {
    sheets: ["Bank_Payouts", "Summary"],
    sheet,
    columns: [
      { index: 0, letter: "A", header: "Request ID", samples: [first?.paymentRequestId ?? "PR-2026-0041", second?.paymentRequestId ?? "PR-2026-0039"] },
      { index: 1, letter: "B", header: "Employee Name", samples: [first?.name ?? "Aarav Sharma", second?.name ?? "Karthik Rao"] },
      { index: 2, letter: "C", header: "Emp Code", samples: [first?.empId ?? "NT-1042", second?.empId ?? "NT-1105"] },
      { index: 3, letter: "D", header: "Paid Amount", samples: [String(first ? Math.round((first.outstandingAmount ?? first.grossTotal) * 0.9) : 2205), String(second ? Math.round((second.outstandingAmount ?? second.grossTotal) * 0.9) : 1980)] },
      { index: 4, letter: "E", header: "TDS", samples: [String(first ? Math.round((first.outstandingAmount ?? first.grossTotal) * 0.1) : 245), String(second ? Math.round((second.outstandingAmount ?? second.grossTotal) * 0.1) : 220)] },
      { index: 5, letter: "F", header: "Value Date", samples: ["28/11/2026", "28/11/2026"], textDateSample: "28/11/2026" },
      { index: 6, letter: "G", header: "UTR Number", samples: ["UTR2026112801", "UTR2026112802"] },
    ],
    suggested: { requestId: 0, employeeName: 1, empId: 2, cash: 3, deduction: 4, date: 5, reference: 6 },
    statusColumns: [],
  };
}

export async function uploadPaymentImport(
  file: File,
  _signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<PaymentImportStatus> {
  progress(40);
  await delay(120);
  progress(100);
  const id = `imp-${Date.now()}`;
  const workbook = buildMockWorkbook();
  store.imports.set(id, { fileName: file.name, workbook });
  return {
    id,
    status: "ready",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    workbook,
  };
}

export async function paymentImportStatus(id: string, _signal: AbortSignal): Promise<PaymentImportStatus> {
  await delay(80);
  const found = store.imports.get(id);
  if (!found) throw new Error("Import session expired");
  return { id, status: "ready", expiresAt: new Date(Date.now() + 3600_000).toISOString(), workbook: found.workbook };
}

export async function waitForPaymentImport(
  id: string,
  signal: AbortSignal,
  onStatus: (status: PaymentImportStatus["status"]) => void,
) {
  onStatus("ready");
  return paymentImportStatus(id, signal);
}

export async function inspectPaymentImport(id: string, sheet: string): Promise<SettlementWorkbook> {
  await delay(80);
  const found = store.imports.get(id);
  const wb = buildMockWorkbook(sheet);
  if (found) found.workbook = wb;
  return wb;
}

export async function getSettlementArchives(_before?: string) {
  await delay(80);
  return { archives: [...store.archives], nextBefore: null };
}

export async function inspectSettlementArchive(_id: string): Promise<SettlementWorkbook> {
  await delay(100);
  return {
    ...buildMockWorkbook("Oct_Transfers"),
    archivedMapping: {
      dateFormat: "DD/MM/YYYY",
      columns: {
        requestId: { index: 0, letter: "A", header: "Request ID" },
        employeeName: { index: 1, letter: "B", header: "Employee Name" },
        empId: { index: 2, letter: "C", header: "Emp Code" },
        cash: { index: 3, letter: "D", header: "Paid Amount" },
        deduction: { index: 4, letter: "E", header: "TDS" },
        date: { index: 5, letter: "F", header: "Value Date" },
        reference: { index: 6, letter: "G", header: "UTR Number" },
      },
    },
  };
}

export async function downloadSettlementArchive(id: string): Promise<Blob> {
  await delay(80);
  return new Blob([JSON.stringify({ archiveId: id, sample: true }, null, 2)], { type: "application/json" });
}

export async function getSettlementMappings(): Promise<SettlementMapping[]> {
  await delay(60);
  return [...store.mappings];
}

export async function saveSettlementMapping(input: SettlementMapping): Promise<SettlementMapping> {
  await delay(80);
  store.mappings = [input, ...store.mappings.filter((m) => m.name !== input.name)];
  return input;
}

export async function searchSettlementRequests(params: { q: string; userId?: string; empId?: string }) {
  await delay(80);
  const q = params.q.trim().toLowerCase();
  const requests: SettlementTarget[] = store.requests
    .map((raw) => {
      const r = hydrateRequest(raw);
      return { raw, r };
    })
    .filter(({ r }) => r.statuses.some((s) => s === "approved" || s === "payment_waiting"))
    .filter(({ r }) => !q || `${r.paymentRequestId} ${r.name} ${r.empId ?? ""}`.toLowerCase().includes(q))
    .map(({ raw, r }) => ({
      requestId: r.paymentRequestId,
      userId: r.userId,
      name: r.name,
      empId: r.empId,
      periodFrom: r.periodFrom,
      periodTo: r.periodTo,
      gross: r.grossTotal * 100,
      cash: raw.cashPaid * 100,
      deduction: raw.deductionRecorded * 100,
      approvedOn: raw.approvedOn,
    }));
  return { requests, hasMore: false };
}

type SettlementSource = { importId: string } | { archiveId: string };

export async function previewPaymentSheet(
  _source: SettlementSource,
  input: SettlementInput,
): Promise<{ rows: SettlementReviewRow[]; token: string }> {
  await delay(140);
  const candidates = store.requests
    .map((raw) => ({ raw, h: hydrateRequest(raw) }))
    .filter(({ h }) => h.statuses.some((s) => s === "approved" || s === "payment_waiting"));

  const linksByRow = new Map(input.links.map((l) => [l.rowNumber, l]));
  const rows: SettlementReviewRow[] = candidates.slice(0, 3).map(({ raw, h }, idx) => {
    const rowNumber = idx + 2;
    const link = linksByRow.get(rowNumber);
    const matched = link
      ? store.requests.find((r) => r.paymentRequestId === link.requestId)
      : raw;
    const matchedHydrated = matched ? hydrateRequest(matched) : h;
    const beforePaise = Math.max(0, (matchedHydrated.grossTotal - (matched?.cashPaid ?? 0) - (matched?.deductionRecorded ?? 0)) * 100);
    const cashPaise = Math.round(beforePaise * 0.9);
    const dedPaise = beforePaise - cashPaise;

    return {
      rowNumber,
      source: {
        requestId: matchedHydrated.paymentRequestId,
        employeeName: matchedHydrated.name,
        empId: matchedHydrated.empId ?? "",
        cash: String(cashPaise / 100),
        deduction: String(dedPaise / 100),
        date: "2026-11-28",
        reference: `UTR2611280${rowNumber}`,
      },
      status: beforePaise > 0 ? "ready" : "recorded",
      message: beforePaise > 0 ? "Matched to approved request" : "Already settled",
      cash: cashPaise,
      deduction: dedPaise,
      date: "2026-11-28",
      reference: `UTR2611280${rowNumber}`,
      target: {
        requestId: matchedHydrated.paymentRequestId,
        userId: matchedHydrated.userId,
        name: matchedHydrated.name,
        empId: matchedHydrated.empId,
        periodFrom: matchedHydrated.periodFrom,
        periodTo: matchedHydrated.periodTo,
        gross: matchedHydrated.grossTotal * 100,
        cash: (matched?.cashPaid ?? 0) * 100,
        deduction: (matched?.deductionRecorded ?? 0) * 100,
        approvedOn: matched?.approvedOn ?? null,
      },
      manualReason: link?.reason ?? null,
      remainingBefore: beforePaise,
      remainingAfter: Math.max(0, beforePaise - cashPaise - dedPaise),
    };
  });

  const token = `settle-${Date.now()}`;
  store.previewTokens.set(token, rows);
  return { rows, token };
}

export async function confirmPaymentSheet(
  _source: SettlementSource,
  input: SettlementInput & { token: string; selectedRows: number[] },
): Promise<SettlementResult> {
  await delay(180);
  const rows = store.previewTokens.get(input.token) ?? [];
  const selected = new Set(input.selectedRows);
  let cashPaise = 0;
  const recorded: SettlementResult["recorded"] = [];
  const remaining: SettlementResult["remaining"] = [];

  for (const row of rows) {
    if (!selected.has(row.rowNumber) || !row.target) {
      remaining.push({ rowNumber: row.rowNumber, status: "not_selected", message: "Not selected" });
      continue;
    }
    const req = store.requests.find((r) => r.paymentRequestId === row.target!.requestId);
    if (!req) continue;
    const cashInr = Math.round((row.cash ?? 0) / 100);
    const dedInr = Math.round((row.deduction ?? 0) / 100);
    req.cashPaid += cashInr;
    req.deductionRecorded += dedInr;
    cashPaise += row.cash ?? 0;

    const reqItems = store.items.filter((i) => i.paymentRequestId === req.paymentRequestId);
    const gross = reqItems.reduce((s, i) => s + i.amount, 0);
    const rem = Math.max(0, gross - req.cashPaid - req.deductionRecorded);
    if (rem === 0) {
      for (const item of reqItems) item.status = "paid";
    }
    recorded.push({ rowNumber: row.rowNumber, requestId: req.paymentRequestId, remaining: rem * 100 });
  }

  store.previewTokens.delete(input.token);
  return { cashPaise, recorded, remaining };
}
