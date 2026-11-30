import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Filter, Plus, Receipt, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  getIncentiveUsers,
  reviewIncentiveRequests,
  submitIncentiveRequests,
  type IncentiveFilter,
  type IncentiveUserRow,
  type PayoutSelection,
  type PreparedRun,
} from "@/services/incentive-client";
import { PayoutDrawer, type InspectorTarget } from "./payout-drawer";
import type { WorkspaceStage } from "./payout-pipeline";
import { formatPayoutPeriod, isRequestable, payoutMonth, statusLabel, submitStatus } from "./status";
import { FilterSelect, money, Pill, STATUS_TONE } from "./ui";

type Period = "any" | "this" | "last" | "custom";
const maxPeople = 500;
const maxItems = 5000;

const CAT_COLORS = ["bg-blue-500", "bg-amber-500", "bg-emerald-500", "bg-violet-500", "bg-rose-500"];

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function PayoutPeople({
  prepare,
  initialStatus = "",
  run,
  runs = [],
  onSelectRun,
  onGoToStage,
  refresh,
  onClearRun,
}: {
  prepare: boolean;
  initialStatus?: string;
  run?: PreparedRun;
  runs?: PreparedRun[];
  onSelectRun?: (run: PreparedRun) => void;
  onGoToStage?: (stage: WorkspaceStage) => void;
  refresh: () => void;
  focusList: () => void;
  onClearRun?: () => void;
}) {
  const [status, setStatus] = useState(run ? "to_be_paid" : initialStatus);
  const [period, setPeriod] = useState<Period>(run ? "custom" : "any");
  const [from, setFrom] = useState(run?.periodFrom ?? "");
  const [to, setTo] = useState(run?.periodTo ?? "");
  const [dateType, setDateType] = useState<"lead" | "qualified">(run ? "qualified" : "lead");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const [people, setPeople] = useState(new Map<number, string>());
  const [items, setItems] = useState(new Map<number, number>());
  const [comment, setComment] = useState("");
  const [lastSent, setLastSent] = useState<{ count: number; total: number } | null>(null);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [selectingAll, setSelectingAll] = useState(false);
  const generation = useRef(0);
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

  function clearSelection() {
    generation.current++;
    setSelectingAll(false);
    setPeople(new Map());
    setItems(new Map());
    setComment("");
  }

  function changeFilter(update: () => void) {
    clearSelection();
    setInspector(null);
    update();
  }

  const validRange = Boolean(from && to && from <= to);
  const invalidRange = period !== "any" && !validRange;
  const waitingForSearch = search !== searchInput.trim();
  const filter: IncentiveFilter = {
    ...(period !== "any" && validRange ? { from, to, date_type: dateType } : {}),
    ...(status ? { status } : prepare ? { status: "to_be_paid,rejected" } : {}),
    ...(search ? { search } : {}),
  };

  const usersQ = useInfiniteQuery({
    queryKey: ["incentive", "users", filter],
    queryFn: ({ pageParam }) => getIncentiveUsers({ ...filter, after_user_id: pageParam }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextAfterUserId ?? undefined,
    enabled: !invalidRange && !waitingForSearch,
  });

  const rows = invalidRange || waitingForSearch ? [] : (usersQ.data?.pages.flatMap((page) => page.users) ?? []);
  const visible = rows.filter((row) => row.status === "mixed" || isRequestable(row.status));
  const hasSelection = items.size > 0 || people.size > 0;
  const source = submitStatus(status);

  const selectionInput: PayoutSelection | null = useMemo(() => {
    if (!hasSelection || invalidRange || waitingForSearch) return null;
    const itemUsers = new Set(items.values());
    const userIds = items.size ? [...itemUsers] : [...people.keys()];
    if (!userIds.length || userIds.length > maxPeople || items.size > maxItems) return null;
    const useAllOutstanding = period === "any" && !items.size;
    return {
      user_ids: userIds,
      date_type: dateType,
      status: source,
      ...(validRange ? { from, to } : {}),
      ...(items.size ? { ledger_ids: [...items.keys()] } : {}),
      ...(useAllOutstanding ? { all_outstanding: true } : {}),
      ...(!items.size &&
      run &&
      source === "to_be_paid" &&
      dateType === "qualified" &&
      from === run.periodFrom &&
      to === run.periodTo
        ? { run_id: run.id }
        : {}),
    };
  }, [hasSelection, invalidRange, waitingForSearch, items, people, period, dateType, source, validRange, from, to, run]);

  const previewQ = useQuery({
    queryKey: ["incentive", "batch-preview", selectionInput],
    queryFn: () => reviewIncentiveRequests(selectionInput!),
    enabled: Boolean(prepare && selectionInput),
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  const sendBatch = useMutation({
    mutationFn: (token: string) =>
      submitIncentiveRequests({ ...selectionInput!, comment: comment.trim(), review_token: token }),
    onSuccess: ({ requests }) => {
      const total = requests.reduce((sum, r) => sum + r.grossTotal, 0);
      setLastSent({ count: requests.length, total });
      toast.success(`${requests.length} payout ${requests.length === 1 ? "request" : "requests"} sent for approval.`);
      clearSelection();
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  function togglePerson(id: number, name: string) {
    if (items.size > 0) {
      toast.info("Clear individual lead picks first, or keep picking leads in the drawer.");
      return;
    }
    setLastSent(null);
    setPeople((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, name);
      return next;
    });
  }

  function selectPeriod(nextPeriod: Period) {
    changeFilter(() => {
      onClearRun?.();
      setPeriod(nextPeriod);
      if (nextPeriod === "this" || nextPeriod === "last") {
        const range = payoutMonth(nextPeriod);
        setFrom(range.from);
        setTo(range.to);
      } else if (nextPeriod === "any") {
        setFrom("");
        setTo("");
      }
    });
  }

  async function selectAllEligible() {
    const token = ++generation.current;
    setSelectingAll(true);
    try {
      const matching = new Map<number, string>();
      let after: number | undefined;
      do {
        const page = await getIncentiveUsers({ ...filter, after_user_id: after });
        if (token !== generation.current) return;
        for (const row of page.users) {
          if (row.status === "mixed" || isRequestable(row.status)) matching.set(row.userId, row.name);
        }
        after = page.nextAfterUserId ?? undefined;
        if (matching.size >= maxPeople && (matching.size > maxPeople || after !== undefined)) {
          toast.error("More than 500 people match. Narrow the filters first.");
          return;
        }
      } while (after !== undefined);
      setItems(new Map());
      setPeople(matching);
    } catch {
      if (token === generation.current) toast.error("Could not select everyone. Try again.");
    } finally {
      if (token === generation.current) setSelectingAll(false);
    }
  }

  const activeFilterCount =
    Number(period !== "any") +
    Number(status !== "" && status !== initialStatus) +
    Number(Boolean(run));

  const activePersonRow = inspector?.kind === "person"
    ? rows.find((r) => r.userId === inspector.row.userId) ?? inspector.row
    : null;

  const preview = previewQ.data;
  const nameMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const r of rows) m.set(r.userId, r.name);
    for (const [id, name] of people) m.set(id, name);
    return m;
  }, [rows, people]);

  return (
    <div className={cn("grid min-w-0", prepare && "lg:grid-cols-[1fr_360px]")}>
      {/* Left: People & Search + Filters */}
      <div className={cn("min-w-0", prepare && "lg:border-r")}>
        <div className="space-y-2.5 border-b px-4 py-3 sm:px-5">
          {initialStatus === "rejected" && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-900">
              <AlertTriangle className="size-3.5 shrink-0 text-rose-600" />
              <span>Click a person to read rejection feedback, then add them to your batch to resubmit.</span>
            </div>
          )}

          <div ref={filterBoxRef} className="relative flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[13rem] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                className="h-9 pl-9 text-sm"
                placeholder="Search person or employee ID…"
                maxLength={100}
                value={searchInput}
                onChange={(e) => changeFilter(() => setSearchInput(e.target.value))}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {period !== "any" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  {run ? `Batch: ${formatPayoutPeriod(run.periodFrom, run.periodTo)}`
                    : period === "this" ? "This month"
                      : period === "last" ? "Last month"
                        : validRange ? formatPayoutPeriod(from, to) : "Custom"}
                  <button
                    type="button"
                    aria-label="Clear period filter"
                    className="rounded-full p-0.5 hover:bg-background"
                    onClick={() => selectPeriod("any")}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              )}
              {prepare && status && status !== initialStatus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  {statusLabel(status as "to_be_paid" | "rejected")}
                  <button
                    type="button"
                    aria-label="Clear status filter"
                    className="rounded-full p-0.5 hover:bg-background"
                    onClick={() => changeFilter(() => setStatus(initialStatus))}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              )}

              <Button
                size="sm"
                variant={filtersOpen || activeFilterCount > 0 ? "secondary" : "outline"}
                className="h-9 gap-1.5"
                onClick={() => setFiltersOpen((v) => !v)}
              >
                <Filter className="size-3.5" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </div>

            {filtersOpen && (
              <div className="absolute right-0 top-11 z-40 w-full max-w-sm rounded-xl border bg-popover p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Filter incentives</h3>
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => {
                      changeFilter(() => {
                        onClearRun?.();
                        setPeriod("any");
                        setFrom("");
                        setTo("");
                        setStatus(initialStatus);
                      });
                    }}
                  >
                    Reset all
                  </button>
                </div>

                <div className="space-y-3">
                  <label className="grid gap-1 text-xs font-medium">
                    Period
                    <FilterSelect
                      ariaLabel="Period"
                      value={period}
                      onChange={(v) => selectPeriod(v as Period)}
                      options={[
                        { value: "any", label: "All unpaid dates" },
                        { value: "this", label: "This month" },
                        { value: "last", label: "Last month" },
                        { value: "custom", label: "Custom dates" },
                      ]}
                    />
                  </label>

                  {period !== "any" && (
                    <div className="grid gap-2 rounded-lg border bg-muted/20 p-2.5">
                      {period === "custom" && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="grid gap-1 text-[11px] font-medium">
                            From
                            <Input type="date" className="h-8 text-xs" value={from} max={to || undefined} onChange={(e) => changeFilter(() => setFrom(e.target.value))} />
                          </label>
                          <label className="grid gap-1 text-[11px] font-medium">
                            To
                            <Input type="date" className="h-8 text-xs" value={to} min={from || undefined} onChange={(e) => changeFilter(() => setTo(e.target.value))} />
                          </label>
                        </div>
                      )}
                      <label className="grid gap-1 text-[11px] font-medium">
                        Date applies to
                        <FilterSelect
                          ariaLabel="Dates refer to"
                          value={dateType}
                          onChange={(v) => changeFilter(() => setDateType(v as typeof dateType))}
                          options={[
                            { value: "lead", label: "Date lead was created" },
                            { value: "qualified", label: "Date lead qualified" },
                          ]}
                        />
                      </label>
                    </div>
                  )}

                  {prepare && (
                    <label className="grid gap-1 text-xs font-medium">
                      Status
                      <FilterSelect
                        ariaLabel="Incentive status"
                        value={status}
                        allLabel="All eligible (Ready & Rejected)"
                        onChange={(v) => changeFilter(() => setStatus(v))}
                        options={[
                          { value: "to_be_paid", label: "Ready to request" },
                          { value: "rejected", label: "Rejected" },
                        ]}
                      />
                    </label>
                  )}

                  {prepare && runs.length > 0 && onSelectRun && (
                    <div className="space-y-1.5 border-t pt-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Scheduled batches
                      </p>
                      {runs.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => {
                            onSelectRun(entry);
                            setFiltersOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs hover:bg-muted/50"
                        >
                          <div>
                            <div className="font-medium">{formatPayoutPeriod(entry.periodFrom, entry.periodTo)}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {entry.eligibleUsers} people · {money(entry.eligibleAmount)}
                            </div>
                          </div>
                          <span className="font-medium text-primary">Apply</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <Button size="sm" onClick={() => setFiltersOpen(false)}>Done</Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {invalidRange && (
            <p role="status" className="text-xs text-destructive">
              Choose both start and end dates, with start on or before end.
            </p>
          )}
        </div>

        {/* Tactile Employee Cards List */}
        <div className="divide-y">
          {invalidRange ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Select a valid period in Filters.</p>
          ) : waitingForSearch || usersQ.isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((k) => (
                <div key={k} className="h-16 animate-pulse rounded-xl bg-muted/60" />
              ))}
            </div>
          ) : usersQ.isError && !rows.length ? (
            <div className="space-y-2 p-8 text-center">
              <p role="alert" className="text-sm text-destructive">Could not load people.</p>
              <Button size="sm" variant="outline" onClick={() => void usersQ.refetch()}>Try again</Button>
            </div>
          ) : !rows.length ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No incentives match these filters.</p>
          ) : (
            rows.map((row: IncentiveUserRow) => {
              const isAddedByPerson = people.has(row.userId);
              const pickedLeadCount = [...items.values()].filter((uid) => uid === row.userId).length;
              const isSelected = isAddedByPerson || pickedLeadCount > 0;
              const totalCount = row.categories.reduce((s, c) => s + c.qualifiedCount, 0);

              return (
                <div
                  key={row.userId}
                  onClick={() => setInspector({ kind: "person", row, filter })}
                  className={cn(
                    "group flex cursor-pointer items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/35 sm:px-5",
                    isSelected && "bg-primary/[0.04]",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-muted/50 text-foreground",
                      )}
                    >
                      {isSelected ? <Check className="size-4" /> : initials(row.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground group-hover:text-primary">{row.name}</span>
                        <Pill tone={STATUS_TONE[row.status]}>{statusLabel(row.status)}</Pill>
                        {pickedLeadCount > 0 && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            {pickedLeadCount} picked
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {[row.empId, ...row.branches.map((b) => b.name)].filter(Boolean).join(" · ")}
                      </p>

                      {/* Micro proportional category mix bar with color legend */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <div className="flex h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted">
                          {row.categories.map((c, idx) => (
                            <span
                              key={c.submoduleId}
                              style={{ width: `${row.total > 0 ? Math.max(12, (c.amount / row.total) * 100) : 100}%` }}
                              className={CAT_COLORS[idx % CAT_COLORS.length]}
                              title={`${c.name}: ${money(c.amount)}`}
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {row.categories.map((c, idx) => (
                            <span key={c.submoduleId} className="inline-flex items-center gap-1">
                              <span className={cn("size-1.5 rounded-full", CAT_COLORS[idx % CAT_COLORS.length])} />
                              <span>{c.name} ×{c.qualifiedCount}</span>
                            </span>
                          ))}
                          <span className="hidden text-primary/80 group-hover:inline">· Click to inspect vehicles</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="text-sm font-bold tabular-nums text-foreground">{money(row.total)}</div>
                      <div className="text-[11px] text-muted-foreground">{totalCount} {totalCount === 1 ? "lead" : "leads"}</div>
                    </div>

                    {prepare && (
                      <Button
                        size="sm"
                        variant={isAddedByPerson ? "secondary" : "outline"}
                        className="h-8 gap-1 px-2.5 text-xs"
                        disabled={selectingAll || items.size > 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePerson(row.userId, row.name);
                        }}
                      >
                        {isAddedByPerson ? <><Check className="size-3.5" /> Added</> : <><Plus className="size-3.5" /> Add</>}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {!invalidRange && !waitingForSearch && (usersQ.hasNextPage || usersQ.isFetchNextPageError) && (
          <div className="border-t p-3 text-center">
            {usersQ.isFetchNextPageError && <p role="alert" className="text-sm text-destructive">Could not load more people.</p>}
            <Button size="sm" variant="outline" loading={usersQ.isFetchingNextPage} onClick={() => void usersQ.fetchNextPage()}>
              Show more people
            </Button>
          </div>
        )}
      </div>

      {/* Right: Sticky Live Draft Payout Batch Receipt */}
      {prepare && (
        <aside aria-label="Draft payout batch" className="flex flex-col justify-between bg-muted/15 p-4 sm:p-5">
          <div className="space-y-4 lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="size-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Draft payout batch</h3>
              </div>
              {hasSelection && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>

            {!hasSelection ? (
              lastSent ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-center">
                  <CheckCircle2 className="mx-auto size-7 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-950">
                      Sent {lastSent.count} {lastSent.count === 1 ? "request" : "requests"} ({money(lastSent.total)})
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-800/80">
                      Moved to <b>2. Approval</b>. An approver can now sign off on them.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {onGoToStage && (
                      <Button size="sm" className="w-full text-xs" onClick={() => onGoToStage("review")}>
                        Go to 2. Approval <ArrowRight className="size-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="w-full text-xs" onClick={() => setLastSent(null)}>
                      Prepare another batch
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-dashed bg-background p-4 text-center">
                  <p className="text-xs text-muted-foreground">
                    Click <b>+ Add</b> on employees to assemble a payout batch, or click any person to pick specific vehicles.
                  </p>
                  <div className="flex flex-col gap-2">
                    {visible.length > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        loading={selectingAll}
                        onClick={() => void selectAllEligible()}
                      >
                        <Plus className="size-3.5" /> Add all {visible.length} eligible people
                      </Button>
                    )}
                    {runs.length > 0 && onSelectRun && !run && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="w-full text-xs text-primary"
                        onClick={() => onSelectRun(runs[0])}
                      >
                        <Sparkles className="size-3.5" /> Load scheduled batch ({money(runs[0].eligibleAmount)})
                      </Button>
                    )}
                  </div>
                </div>
              )
            ) : previewQ.isFetching ? (
              <div className="rounded-xl border bg-background p-4 text-center text-xs text-muted-foreground">
                Calculating batch totals…
              </div>
            ) : previewQ.isError ? (
              <div className="space-y-2 rounded-xl border border-destructive/30 bg-background p-4">
                <p className="text-xs text-destructive">{previewQ.error.message}</p>
                <Button size="sm" variant="outline" onClick={() => void previewQ.refetch()}>
                  Retry
                </Button>
              </div>
            ) : preview && preview.count > 0 && preview.from && preview.to ? (
              <div className="space-y-3 animate-in fade-in slide-in-from-right-2 duration-200">
                {/* Perforated Payout Voucher Ticket */}
                <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-background shadow-sm">
                  <div className="bg-gradient-to-br from-indigo-50/90 via-background to-slate-50 px-4 pt-4 pb-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                        <span className="size-1.5 rounded-full bg-indigo-600" />
                        Payout Voucher
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {preview.people.length} {preview.people.length === 1 ? "person" : "people"} · {preview.count} {preview.count === 1 ? "lead" : "leads"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                        {money(preview.grossTotal)}
                      </p>
                      <span className="text-[11px] text-muted-foreground">before tax</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Period: {formatPayoutPeriod(preview.from, preview.to)}
                    </p>

                    {/* Pool share meter */}
                    {(() => {
                      const poolTotal = rows.reduce((sum, r) => sum + r.total, 0);
                      const sharePct = poolTotal > 0 ? Math.min(100, Math.round((preview.grossTotal / poolTotal) * 100)) : 0;
                      return poolTotal > 0 ? (
                        <div className="mt-3 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-medium text-muted-foreground">
                            <span>Selected share of list</span>
                            <span className="tabular-nums text-foreground">{sharePct}% ({money(poolTotal)} total)</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                              style={{ width: `${Math.max(6, sharePct)}%` }}
                            />
                          </div>
                        </div>
                      ) : null;
                    })()}
                  </div>

                  {/* Perforated tear line with side notches */}
                  <div className="relative flex items-center">
                    <span aria-hidden="true" className="-ml-2 size-4 rounded-full border bg-muted/40" />
                    <div className="h-px flex-1 border-t border-dashed border-border" />
                    <span aria-hidden="true" className="-mr-2 size-4 rounded-full border bg-muted/40" />
                  </div>

                  {/* Interactive employee breakdown inside voucher */}
                  <div className="max-h-52 divide-y overflow-y-auto px-3 py-1.5">
                    {preview.people.map((p) => {
                      const personName = nameMap.get(p.userId) ?? `Employee ${p.userId}`;
                      const personRow = rows.find((r) => r.userId === p.userId);
                      return (
                        <div
                          key={p.userId}
                          className="group flex items-center justify-between gap-2 py-2 animate-in fade-in duration-150"
                        >
                          <button
                            type="button"
                            onClick={() => personRow && setInspector({ kind: "person", row: personRow, filter })}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-700">
                              {initials(personName)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
                                {personName}
                              </p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {p.count} {p.count === 1 ? "vehicle" : "vehicles"}
                                {personRow ? ` · ${personRow.categories.map((c) => c.name).join(", ")}` : ""}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="text-xs font-bold tabular-nums text-foreground">{money(p.grossTotal)}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${personName}`}
                              onClick={() => {
                                if (items.size > 0) {
                                  setItems((prev) => {
                                    const next = new Map(prev);
                                    for (const [lid, uid] of next) if (uid === p.userId) next.delete(lid);
                                    return next;
                                  });
                                } else {
                                  setPeople((prev) => {
                                    const next = new Map(prev);
                                    next.delete(p.userId);
                                    return next;
                                  });
                                }
                              }}
                              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              <X className="size-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Destination preview strip */}
                  <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
                    <span>Creates {preview.people.length} {preview.people.length === 1 ? "request" : "requests"}</span>
                    <span className="font-medium text-amber-700">Next → 2. Approval</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <label htmlFor="batch-note" className="text-xs font-medium text-foreground">
                      Note for approver
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {["Monthly payout", "Incentive batch", "Verified leads"].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setComment(preset)}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
                            comment === preset
                              ? "border-primary bg-primary/10 text-primary"
                              : "bg-background text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    id="batch-note"
                    rows={2}
                    maxLength={1000}
                    disabled={sendBatch.isPending}
                    placeholder="Pick a quick note above or write your own…"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <Button
                  className="w-full shadow-xs"
                  disabled={!comment.trim() || sendBatch.isPending}
                  loading={sendBatch.isPending}
                  onClick={() => sendBatch.mutate(preview.reviewToken)}
                >
                  Send {preview.people.length} {preview.people.length === 1 ? "request" : "requests"} for approval
                  <ArrowRight />
                </Button>
              </div>
            ) : (
              <div className="rounded-xl border bg-background p-4 text-xs text-muted-foreground">
                No eligible incentives match the current selection.
              </div>
            )}
          </div>
        </aside>
      )}

      <PayoutDrawer
        target={activePersonRow ? { kind: "person", row: activePersonRow, filter } : null}
        onClose={() => setInspector(null)}
        prepareSelection={
          prepare
            ? {
                ids: items,
                disabled: people.size > 0 || selectingAll,
                toggle: (ids, on, userId) =>
                  setItems((prev) => {
                    const next = new Map(prev);
                    for (const id of ids) {
                      if (on) next.set(id, userId);
                      else next.delete(id);
                    }
                    return next;
                  }),
              }
            : undefined
        }
        onRequestPerson={
          prepare
            ? (uid, uname) => {
                if (items.size === 0) setPeople(new Map([[uid, uname]]));
              }
            : undefined
        }
      />
    </div>
  );
}
