import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  confirmPaymentSheet, downloadSettlementArchive, getSettlementArchives, getSettlementMappings, inspectPaymentImport,
  inspectSettlementArchive, paymentImportStatus, previewPaymentSheet, saveSettlementMapping, uploadPaymentImport, waitForPaymentImport,
  searchSettlementRequests, type SettlementColumns, type SettlementDateFormat, type SettlementField, type SettlementLink,
  type SettlementMapping, type SettlementResult, type SettlementReviewRow, type SettlementTarget, type SettlementWorkbook,
} from "@/services/incentive-client";
import { Field, FilterSelect, money, Pill, thCls } from "./ui";

const labels: Record<SettlementField, string> = {
  cash: "Actual paid amount", date: "Transfer date", reference: "UTR / reference",
  requestId: "Payment request ID", userId: "Internal user ID", empId: "Employee ID",
  gross: "Approved gross", deduction: "Deduction / tax", employeeName: "Employee name (context only)",
  transferStatus: "Transfer status (if present)",
};
const fields = Object.keys(labels) as SettlementField[];
const required: SettlementField[] = ["cash", "date", "reference"];
const dateFormats: SettlementDateFormat[] = ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY/MM/DD", "YYYY-MM-DD"];
const statusLabel = {
  ready: "Ready", unmatched: "Needs a match", invalid: "Invalid", recorded: "Already recorded",
  skipped: "Skipped", not_selected: "Not selected",
};
const paise = (n: number | null) => n === null ? "—" : money(n / 100);
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const balance = (t: SettlementTarget) => t.gross - t.cash - t.deduction;
const mappingKey = ["incentive", "settlement-mappings"];
const archiveKey = ["incentive", "settlement-archives"];
const reviewStatuses = ["ready", "unmatched", "invalid", "recorded", "skipped"] as const;
const PAGE_SIZE = 25;
type Review = Awaited<ReturnType<typeof previewPaymentSheet>>;
const stepNames = ["Choose file", "Match columns", "Review & record"] as const;
// dateLabel formats calendar days built with Date.UTC; archivedLabel formats instants in IST
const dateLabel = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const archivedLabel = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const lastImportKey = "incentives.last-payment-import";
function recentImportId() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(lastImportKey) ?? "null") as { id: string; expiresAt: string } | null;
    if (saved && Date.parse(saved.expiresAt) > Date.now()) return saved.id;
  } catch { /* storage may be disabled */ }
  return "";
}

function originalColumns(workbook: SettlementWorkbook): SettlementColumns {
  const mapping = workbook.archivedMapping;
  return mapping ? Object.fromEntries(Object.entries(mapping.columns).map(([field, col]) => [field, col.index])) : workbook.suggested;
}

function interpretDate(sample: string, format: SettlementDateFormat) {
  const [a, b, c] = sample.split(/[/-]/).map(Number);
  const [y, m, d] = format.startsWith("YYYY") ? [a, b, c] : format === "DD/MM/YYYY" ? [c, b, a] : [c, a, b];
  if (!sample.includes(format === "YYYY-MM-DD" ? "-" : "/") || y < 1000) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? dateLabel.format(date) : null;
}

export function PayoutPaymentDialog({ onClose, onConfirmed, restoreFocus }: {
  onClose: () => void; onConfirmed: () => void; restoreFocus: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [importId, setImportId] = useState("");
  const [resumeId, setResumeId] = useState(recentImportId);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [importState, setImportState] = useState("");
  const [importFailure, setImportFailure] = useState("");
  const [archiveId, setArchiveId] = useState("");
  const [showArchives, setShowArchives] = useState(false);
  const [workbook, setWorkbook] = useState<SettlementWorkbook | null>(null);
  const [columns, setColumns] = useState<SettlementColumns>({});
  const [dateFormat, setDateFormat] = useState<SettlementDateFormat | "">("");
  const [mappingName, setMappingName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [mappingNote, setMappingNote] = useState("");
  const [unresolved, setUnresolved] = useState<SettlementField[]>([]);
  const [links, setLinks] = useState<SettlementLink[]>([]);
  const [selected, setSelected] = useState(new Set<number>());
  const [resolving, setResolving] = useState<number | null>(null);
  const [result, setResult] = useState<SettlementResult | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [setupStep, setSetupStep] = useState<0 | 1>(0);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const importAbort = useRef<AbortController | null>(null);
  const source = importId ? { importId } : archiveId ? { archiveId } : null;
  const step = review ? 2 : setupStep;
  const queryClient = useQueryClient();
  const mappings = useQuery({ queryKey: mappingKey, queryFn: getSettlementMappings });
  const archives = useInfiniteQuery({
    queryKey: archiveKey, queryFn: ({ pageParam }) => getSettlementArchives(pageParam ?? undefined),
    initialPageParam: null as string | null, getNextPageParam: (p) => p.nextBefore,
    enabled: showArchives, retry: false, gcTime: 0,
  });
  useEffect(() => { body.current?.scrollTo({ top: 0 }); title.current?.focus(); }, [step, result]);
  useEffect(() => () => importAbort.current?.abort(), []);
  const focusError = () => requestAnimationFrame(() => error.current?.focus());
  const applyImportStatus = (data: Awaited<ReturnType<typeof paymentImportStatus>>) => {
    setImportState(data.status);
    if (data.workbook) { setWorkbook(data.workbook); setColumns(data.workbook.suggested); }
    if (data.status === "failed") {
      setImportFailure(data.error || "Could not read the payment workbook.");
      focusError();
    }
  };
  const watchImport = useMutation({
    mutationFn: ({ id, signal, stream }: { id: string; signal: AbortSignal; stream: boolean }) =>
      stream ? waitForPaymentImport(id, signal, setImportState) : paymentImportStatus(id, signal),
    onSuccess: applyImportStatus,
    onError: focusError,
  });
  const upload = useMutation({
    mutationFn: ({ picked, signal }: { picked: File; signal: AbortSignal }) =>
      uploadPaymentImport(picked, signal, setUploadPercent),
    onSuccess: (data, { signal }) => {
      if (signal.aborted) return;
      setImportId(data.id);
      setImportState(data.status);
      setResumeId(data.id);
      try { sessionStorage.setItem(lastImportKey, JSON.stringify({ id: data.id, expiresAt: data.expiresAt })); }
      catch { /* upload still works without browser storage */ }
      if ((data.status === "ready" && data.workbook) || (data.status === "failed" && data.error)) applyImportStatus(data);
      else watchImport.mutate({ id: data.id, signal, stream: data.status === "queued" || data.status === "processing" });
    },
    onError: focusError,
  });
  const startUpload = (picked: File) => {
    importAbort.current?.abort();
    importAbort.current = new AbortController();
    setUploadPercent(0);
    upload.mutate({ picked, signal: importAbort.current.signal });
  };
  const inspect = useMutation({
    mutationFn: (sheet: string) => inspectPaymentImport(importId, sheet),
    onSuccess: (data) => {
      setWorkbook(data);
      setColumns(data.suggested);
    },
    onError: focusError,
  });
  const openArchive = useMutation({
    mutationFn: inspectSettlementArchive,
    onSuccess: (data, id) => {
      setArchiveId(id);
      setWorkbook(data);
      setDateFormat(data.archivedMapping?.dateFormat ?? "");
      setColumns(originalColumns(data));
    },
    onError: focusError,
  });
  const downloadArchive = useMutation({
    mutationFn: downloadSettlementArchive,
    onSuccess: (blob, id) => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `payment-sheet-${id}.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: focusError,
  });
  const save = useMutation({
    mutationFn: saveSettlementMapping,
    onSuccess: (mapping) => {
      setSavedName(mapping.name);
      setMappingNote(`Saved “${mapping.name}”.`);
      void queryClient.invalidateQueries({ queryKey: mappingKey });
    },
    onError: focusError,
  });
  const preview = useMutation({
    mutationFn: ({ sheet, links }: { sheet: string; links: SettlementLink[] }) =>
      previewPaymentSheet(source!, { sheet, columns, links, dateFormat: dateFormat || undefined }),
    onSuccess: (data, input) => {
      const previousRows = new Map(review?.rows.filter((r) => selected.has(r.rowNumber)).map((r) => [r.rowNumber, r]));
      setSelected(new Set(data.rows.filter((r) => r.status === "ready" && previousRows.has(r.rowNumber) &&
        JSON.stringify(previousRows.get(r.rowNumber)) === JSON.stringify(r)).map((r) => r.rowNumber)));
      setReview(data);
      const changed = input.links.find((link) => !links.includes(link)) ?? links.find((link) => !input.links.includes(link));
      setLinks(input.links);
      setResolving(null);
      if (changed) {
        const sortedIndex = data.rows.findIndex((r) => r.rowNumber === changed.rowNumber);
        setFilter("");
        setPage(Math.max(0, Math.floor(sortedIndex / PAGE_SIZE)));
        requestAnimationFrame(() => document.getElementById(`payment-row-${changed.rowNumber}`)?.focus());
      } else {
        setFilter("");
        setPage(0);
      }
    },
    onError: focusError,
  });
  const confirm = useMutation({
    mutationFn: () => confirmPaymentSheet(source!, {
      sheet: workbook!.sheet!, columns, links, dateFormat: dateFormat || undefined,
      token: review!.token, selectedRows: [...selected],
    }),
    onSuccess: (data) => {
      setResult(data);
      void queryClient.invalidateQueries({ queryKey: archiveKey });
      onConfirmed();
      requestAnimationFrame(() => title.current?.focus());
    },
    onError: focusError,
  });
  const busy = upload.isPending || watchImport.isPending || inspect.isPending || openArchive.isPending || downloadArchive.isPending ||
    save.isPending || preview.isPending || confirm.isPending;
  const canClose = !busy || upload.isPending || watchImport.isPending;
  const clearReview = () => {
    preview.reset();
    confirm.reset();
    setReview(null);
    setLinks([]);
    setSelected(new Set());
    setResolving(null);
  };
  const resetMapping = () => {
    setSavedName(""); setMappingName(""); setMappingNote(""); setUnresolved([]); save.reset(); clearReview();
  };
  const applyMapping = (mapping: SettlementMapping) => {
    clearReview();
    setSavedName(mapping.name);
    setMappingName(mapping.name);
    const changed: SettlementField[] = [];
    const next: SettlementColumns = {};
    for (const field of fields) {
      const name = mapping.headers[field];
      if (!name) continue;
      const matches = workbook?.columns.filter((c) => normalize(c.header) === normalize(name)) ?? [];
      if (matches.length === 1) next[field] = matches[0].index;
      else changed.push(field);
    }
    setColumns(next);
    setUnresolved(changed);
    setMappingNote(changed.length ? "Some saved headers changed. Review the flagged fields below." : "Saved headers matched this worksheet.");
  };
  const saveHeaders = () => {
    const headers: SettlementMapping["headers"] = {};
    for (const field of fields) {
      const col = workbook?.columns.find((c) => c.index === columns[field]);
      if (col) headers[field] = col.header;
    }
    save.mutate({ name: mappingName.trim(), headers });
  };
  const mappedIndexes = Object.values(columns);
  const duplicateColumns = new Set(mappedIndexes.filter((index, i) => mappedIndexes.indexOf(index) !== i));
  const statusColumns = workbook?.statusColumns ?? [];
  const mandatory = statusColumns.length ? [...required, "transferStatus" as const] : required;
  const fieldError = (field: SettlementField) => {
    const index = columns[field];
    if (unresolved.includes(field)) return "Saved header missing or ambiguous. Choose the correct column.";
    if (field === "transferStatus" && statusColumns.length && (index === undefined || !statusColumns.includes(index)))
      return "Select the actual bank status column.";
    if (index !== undefined && duplicateColumns.has(index)) return "This column is already used by another field.";
    if (index === undefined && required.includes(field)) return "Choose a column to continue.";
    return null;
  };
  const needsAttention = fields.filter((f) => fieldError(f));
  const valid = needsAttention.length === 0;
  const reviewRows = review?.rows ?? [];
  const rowCounts = { ready: 0, unmatched: 0, invalid: 0, recorded: 0, skipped: 0 };
  for (const row of reviewRows) rowCounts[row.status]++;
  const ready = reviewRows.filter((r) => r.status === "ready");
  const chosen = ready.filter((r) => selected.has(r.rowNumber));
  const projected = new Map<number, [number, number]>();
  const totals = new Map<string, number>();
  for (const row of chosen) {
    const target = row.target!;
    const before = totals.get(target.requestId) ?? balance(target);
    const after = before - row.cash! - row.deduction!;
    totals.set(target.requestId, after);
    projected.set(row.rowNumber, [before, after]);
  }
  const issue = (confirm.error ?? preview.error ?? inspect.error ?? upload.error ?? watchImport.error ??
    openArchive.error ?? downloadArchive.error ?? save.error)?.message || importFailure;
  const runPreview = (nextLinks = links) => {
    if (!source || !workbook?.sheet) return;
    confirm.reset();
    preview.mutate({ sheet: workbook.sheet, links: nextLinks });
  };
  const resetSource = () => {
    importAbort.current?.abort();
    setImportId("");
    setImportState("");
    setImportFailure("");
    upload.reset();
    watchImport.reset();
    setFile(null);
    setArchiveId("");
    setWorkbook(null);
    setColumns({});
    setDateFormat("");
    inspect.reset();
    openArchive.reset();
    downloadArchive.reset();
    resetMapping();
  };
  const filtered = filter ? reviewRows.filter((r) => r.status === filter) : reviewRows;
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const matchingFields = fields.filter((f) => mandatory.includes(f) || needsAttention.includes(f));
  const optionalFields = fields.filter((f) => !matchingFields.includes(f));
  const dateSample = workbook?.columns.find((c) => c.index === columns.date)?.textDateSample;
  const interpreted = dateSample && interpretDate(dateSample, dateFormat || "DD/MM/YYYY");
  const changeFilter = (value: string) => { setFilter(value); setPage(0); setResolving(null); };
  const mappingField = (field: SettlementField) => {
    const col = workbook?.columns.find((c) => c.index === columns[field]);
    const label = `${labels[field]}${mandatory.includes(field) ? " *" : ""}`;
    const problem = fieldError(field);
    const id = `payment-mapping-${field}`;
    let options = workbook?.columns ?? [];
    if (field === "transferStatus" && statusColumns.length)
      options = options.filter((c) => statusColumns.includes(c.index));
    return <div key={field} className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <FilterSelect id={id} errorId={problem ? `${id}-error` : undefined} allLabel="Not mapped" disabled={busy}
        value={col && options.includes(col) ? String(col.index) : ""}
        options={options.map((c) => ({ value: String(c.index), label: `${c.letter} · ${c.header}` }))}
        onChange={(value) => {
          const next = { ...columns };
          if (value === "") delete next[field]; else next[field] = Number(value);
          setColumns(next);
          setUnresolved((current) => current.filter((item) => item !== field));
          clearReview();
        }} />
      {problem && <p id={`${id}-error`} className="text-sm text-destructive">{problem}</p>}
      {unresolved.includes(field) && !mandatory.includes(field) && <Button size="sm" variant="ghost" disabled={busy}
        onClick={() => setUnresolved((current) => current.filter((item) => item !== field))}>Leave {labels[field]} unmapped</Button>}
      {!!col?.samples.length && <p className="break-words text-xs text-muted-foreground">Examples: {col.samples.join(" · ")}</p>}
    </div>;
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && canClose) onClose(); }}>
      <DialogContent className="max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden gap-0 p-0 sm:max-w-4xl" showCloseButton={canClose}
        onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus(); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}>
        <DialogHeader className="border-b px-4 py-4 pr-10 text-left sm:px-6 sm:pr-12">
          <DialogTitle ref={title} tabIndex={-1}>{result ? "Payment sheet results" : review ? "Review transfers" : "Import payment sheet"}</DialogTitle>
          <DialogDescription>Record completed INR transfers. This does not send money.</DialogDescription>
          {!result && <ol aria-label="Import steps" className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {stepNames.map((label, i) => <li key={label} aria-current={i === step ? "step" : undefined}
              className={`flex items-center gap-1.5 text-xs sm:text-sm ${i === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
              <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border ${i === step ? "border-primary bg-primary text-primary-foreground" : "bg-muted"}`}>{i + 1}</span>
              <span className="sr-only">Step {i + 1}: </span>{label}
            </li>)}
          </ol>}
        </DialogHeader>
        <div ref={body} className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
        {issue && <p ref={error} tabIndex={-1} role="alert" className="rounded-md border p-3 text-sm text-destructive">{issue}</p>}
        {result ? <PaymentResult result={result} /> : review ? (
          <>
            <p className="text-sm text-muted-foreground">{workbook?.sheet} · Text dates: {dateFormat || "DD/MM/YYYY (default)"}</p>
            <div className="flex flex-wrap items-end justify-between gap-2 text-sm">
              <Field label="Show rows" className="w-full max-w-64">
                <FilterSelect ariaLabel="Show rows" allLabel={`All rows (${reviewRows.length})`} value={filter}
                   options={reviewStatuses.map((status) => ({ value: status, label: `${statusLabel[status]} (${rowCounts[status]})` }))}
                  disabled={busy} onChange={changeFilter} />
              </Field>
              <Button size="sm" variant="outline" disabled={busy || !ready.length || resolving !== null}
                onClick={() => setSelected(selected.size === ready.length ? new Set() : new Set(ready.map((r) => r.rowNumber)))}>
                {selected.size === ready.length && ready.length ? "Clear selection" : `Select all ${ready.length} ready`}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">Only checked rows will be recorded. Use “Needs a match” to link a transfer to an approved request.</p>
            {!filtered.length && <p className="rounded-lg border p-4 text-sm">No rows in this view.</p>}
            <ul aria-label="Transfer rows" className="space-y-2">
                {visible.map((r) => {
                  const amount = projected.get(r.rowNumber);
                  return <li key={r.rowNumber} id={`payment-row-${r.rowNumber}`} tabIndex={-1} className="rounded-lg border p-3 text-sm">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold">
                      {r.status === "ready" && <input type="checkbox" aria-label={`Select Excel row ${r.rowNumber}`}
                        disabled={busy || resolving !== null} checked={selected.has(r.rowNumber)} onChange={(e) => {
                          const checked = e.target.checked;
                          setSelected((current) => {
                            const next = new Set(current);
                            if (checked) next.add(r.rowNumber); else next.delete(r.rowNumber);
                            return next;
                          });
                        }} />}
                      Excel row {r.rowNumber}
                      </span>
                      <Pill tone={r.status === "ready" ? "emerald" : r.status === "invalid" ? "red" : r.status === "unmatched" ? "amber" : "slate"}>{statusLabel[r.status]}</Pill>
                    </div>
                    <div className="grid gap-2 break-words sm:grid-cols-3">
                    <div>
                      <strong>{paise(r.cash)}</strong> · {r.date || r.source.date || "—"}
                       <p className="text-muted-foreground">{r.reference || r.source.reference || "No reference"}</p>
                       {r.source.transferStatus && <p>Bank status: {r.source.transferStatus}</p>}
                       {Boolean(r.deduction) && <p>Deduction: {paise(r.deduction)}</p>}
                    </div>
                    <div>
                      {r.target && <TargetInfo target={r.target} />}
                      {r.source.requestId && r.source.requestId !== r.target?.requestId && <p>Sheet request: {r.source.requestId}</p>}
                      {r.source.employeeName && <p>Sheet name: {r.source.employeeName}</p>}
                      {!r.target && r.source.empId && <p>Sheet employee ID: {r.source.empId}</p>}
                      {!r.target && r.source.userId && <p>Sheet user ID: {r.source.userId}</p>}
                      {r.manualReason && <p>Manually linked: {r.manualReason}</p>}
                    </div>
                    <div>
                      {r.target && <>Approved: {paise(r.target.gross)}<br />Cash previously recorded: {paise(r.target.cash)}
                         <br />{amount ? <>Selected balance: {paise(amount[0])} → <strong>{paise(amount[1])}</strong></>
                           : r.status === "ready" ? <>Preview balance: {paise(r.remainingBefore)} → <strong>{paise(r.remainingAfter)}</strong></>
                           : <>Outstanding: {paise(balance(r.target))}</>}</>}
                    </div>
                    </div>
                    {r.message && <p className="mt-2 text-muted-foreground">{r.message}</p>}
                    <div className={r.status === "unmatched" || r.manualReason ? "mt-2" : undefined}>
                      {r.status === "unmatched" && <Button size="sm" variant="outline" disabled={busy}
                        aria-expanded={resolving === r.rowNumber} onClick={() => setResolving(resolving === r.rowNumber ? null : r.rowNumber)}>Find request</Button>}
                      {r.manualReason && <Button size="sm" variant="ghost" disabled={busy}
                        onClick={() => runPreview(links.filter((link) => link.rowNumber !== r.rowNumber))}>Remove link</Button>}
                    </div>
                    {resolving === r.rowNumber && <ManualLink key={r.rowNumber} row={r} busy={busy}
                      onLink={(link) => runPreview([...links.filter((current) => current.rowNumber !== link.rowNumber), link])}
                      onCancel={() => { setResolving(null); requestAnimationFrame(() => document.getElementById(`payment-row-${r.rowNumber}`)?.focus()); }} />}
                  </li>;
                })}
            </ul>
            {pageCount > 1 && <nav aria-label="Transfer pages" className="flex items-center justify-between gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={page === 0 || busy} onClick={() => { setResolving(null); setPage(page - 1); }}>Previous</Button>
              <span aria-live="polite">Page {page + 1} of {pageCount}</span>
              <Button size="sm" variant="outline" disabled={page + 1 >= pageCount || busy} onClick={() => { setResolving(null); setPage(page + 1); }}>Next</Button>
            </nav>}
          </>
        ) : setupStep === 0 ? (
          <>
            <section className="space-y-3 rounded-lg border p-4">
              <Field label="Payment sheet (.xlsx or .xls)">
                <Input ref={fileInput} type="file" accept=".xlsx,.xls" disabled={busy} aria-describedby="payment-sheet-hint" onChange={(e) => {
                const next = e.target.files?.[0] ?? null;
                resetSource();
                setFile(next);
                 if (next) startUpload(next);
                }} />
              </Field>
               <p id="payment-sheet-hint" className="text-sm text-muted-foreground">Use a completed-transfer report in INR, with headers in the first row. Max 25 MiB. If a large upload is interrupted, reselect the same file to resume.</p>
               {file && <p className="break-all text-sm">Selected file: <strong>{file.name}</strong></p>}
               {resumeId && !file && !importId && !archiveId && !busy &&
                 <Button variant="outline" size="sm" onClick={() => {
                   importAbort.current = new AbortController();
                   setImportId(resumeId);
                   watchImport.mutate({ id: resumeId, signal: importAbort.current.signal, stream: false });
                 }}>Resume last upload</Button>}
               {upload.isPending && <div className="space-y-1">
                 <p className="text-sm">{uploadPercent === 100 ? "Saving upload…" : `Uploading workbook… ${uploadPercent}%`}</p>
                 <progress aria-label="Workbook upload progress" value={uploadPercent} max={100} className="w-full" />
               </div>}
               {file && upload.isError && <Button variant="outline" size="sm" disabled={busy}
                 onClick={() => startUpload(file)}>Retry upload</Button>}
               {(watchImport.isPending || inspect.isPending) && <p role="status" className="text-sm">
                 {importState === "queued" ? "Upload received. Waiting to read worksheets…" : "Reading worksheets…"}
               </p>}
               {importId && !workbook && !busy && importState !== "failed" && <div className="space-y-2">
                 <p className="text-sm text-muted-foreground">Live status is unavailable. Check again without uploading the workbook.</p>
                 <Button variant="outline" size="sm" onClick={() => {
                   watchImport.mutate({ id: importId, signal: importAbort.current!.signal, stream: false });
                 }}>Check status</Button>
               </div>}
               {importId && workbook && workbook.sheets.length === 1 && workbook.sheet &&
                 <p className="text-sm">Worksheet: <strong>{workbook.sheet}</strong></p>}
               {importId && workbook && (workbook.sheets.length > 1 || (!workbook.sheet && inspect.isError)) && (
                <Field label="Worksheet">
                  <FilterSelect ariaLabel="Worksheet" value={workbook.sheet ?? ""} placeholder="Choose a worksheet"
                    disabled={busy} options={workbook.sheets.map((sheet) => ({ value: sheet, label: sheet }))}
                    onChange={(sheet) => {
                      setWorkbook({ ...workbook, sheet: null, columns: [], suggested: {} });
                      setColumns({});
                      setDateFormat("");
                      resetMapping();
                       if (sheet) inspect.mutate(sheet);
                    }} />
                </Field>
              )}
            </section>
            <section className="space-y-2 rounded-lg border p-4">
              <Button variant="ghost" className="h-auto p-0" disabled={busy} aria-expanded={showArchives}
                onClick={() => setShowArchives((open) => !open)}>{showArchives ? "Hide archived worksheets" : "Reopen an archived worksheet"}</Button>
              {archiveId && workbook && <p role="status" className="text-sm">Selected: <strong>{workbook.sheet}</strong> (archive #{archiveId})</p>}
              {showArchives && <>
                <p className="text-sm text-muted-foreground">Organization-wide Finance can reuse confirmed sheets without uploading them again.</p>
                {archives.isPending && <p role="status" className="text-sm">Loading archived worksheets…</p>}
                {archives.isError && <p role="alert" className="text-sm text-destructive">{archives.error.message}</p>}
                {archives.data && !archives.data.pages[0].archives.length && <p className="text-sm">No worksheets have been archived yet.</p>}
                <ul className="space-y-2">
                  {archives.data?.pages.flatMap((group) => group.archives).map((archive) => (
                    <li key={archive.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
                      <div className="min-w-0 break-words"><strong>{archive.sheet}</strong> · {archivedLabel.format(new Date(archive.archivedAt))} · #{archive.id}</div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={busy} aria-label={`Open archive ${archive.id}`}
                          onClick={() => {
                            if (fileInput.current) fileInput.current.value = "";
                            resetSource();
                            openArchive.mutate(archive.id);
                          }}>Open</Button>
                        <Button size="sm" variant="ghost" disabled={busy} aria-label={`Download raw rows for archive ${archive.id}`}
                          onClick={() => downloadArchive.mutate(archive.id)}>Download raw rows</Button>
                      </div>
                    </li>
                  ))}
                </ul>
                {archives.hasNextPage && <Button size="sm" variant="outline" loading={archives.isFetchingNextPage}
                  disabled={busy} onClick={() => void archives.fetchNextPage()}>Load older worksheets</Button>}
              </>}
            </section>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground"><strong className="text-foreground">{workbook?.sheet}</strong> · {archiveId ? `Archive #${archiveId}` : file?.name}</p>
            <Field label="Reuse a saved column mapping">
              <FilterSelect ariaLabel="Saved header mapping" allLabel={archiveId ? "Use original archive mapping" : "Use worksheet suggestions"}
                value={savedName} disabled={busy || mappings.isLoading}
                options={(mappings.data ?? []).map(({ name }) => ({ value: name, label: name }))}
                onChange={(name) => {
                  const mapping = mappings.data?.find((m) => m.name === name);
                  if (mapping) applyMapping(mapping);
                  else {
                    resetMapping();
                     if (workbook) setColumns(originalColumns(workbook));
                     if (workbook?.archivedMapping) setDateFormat(workbook.archivedMapping.dateFormat);
                  }
                }} />
            </Field>
            {mappings.isError && <p role="alert" className="text-sm text-destructive">Saved mappings could not be loaded. You can still map this worksheet.</p>}
            {mappingNote && <p role="status" className="text-sm">{mappingNote}</p>}
            {!!needsAttention.length && <div className="rounded-lg border border-destructive/40 p-3 text-sm">
              <p className="font-medium">Check {needsAttention.length} {needsAttention.length === 1 ? "mapping" : "mappings"} before preview</p>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {needsAttention.map((f) => <li key={f}><a href={`#payment-mapping-${f}`} className="text-destructive underline"
                  onClick={(event) => { event.preventDefault(); document.getElementById(`payment-mapping-${f}`)?.focus(); }}>{labels[f]}</a></li>)}
              </ul>
            </div>}
            <p className="text-sm text-muted-foreground">Match each required field (*) to an Excel column. Use the amount actually transferred, not the approval total.</p>
            <div className="grid gap-4 sm:grid-cols-2">{matchingFields.map(mappingField)}</div>
            <div className="space-y-2 rounded-lg border p-3">
              <Field label="Transfer date format (text dates)">
                <FilterSelect ariaLabel="Transfer date format" allLabel="Use default (DD/MM/YYYY)" value={dateFormat}
                  disabled={busy} options={dateFormats.map((value) => ({ value, label: value }))}
                  onChange={(value) => { setDateFormat(dateFormats.find((format) => format === value) ?? ""); clearReview(); }} />
              </Field>
              <p role="status" className="text-sm text-muted-foreground">
                {!dateFormat && <strong>No format selected. Text dates default to DD/MM/YYYY. </strong>}
                {dateSample ? <>Sheet example: <strong>{dateSample}</strong> {interpreted ? <>→ <strong>{interpreted}</strong>.</> : <>does not fit this format.</>}</>
                  : !dateFormat ? "For example, 03/04/2026 means 3 April." : "Use one text date format throughout the sheet."}
                {" "}Date-formatted Excel cells are read directly.
              </p>
            </div>
            {!!optionalFields.length && <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-medium">Optional columns ({optionalFields.filter((f) => columns[f] !== undefined).length} mapped)</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">{optionalFields.map(mappingField)}</div>
            </details>}
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-medium">Save this mapping for future imports</summary>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <Field label="Mapping name">
                  <Input value={mappingName} maxLength={80} disabled={busy} placeholder="e.g. Finance monthly report"
                    onChange={(e) => { setMappingName(e.target.value); setMappingNote(""); }} />
                </Field>
                <Button variant="outline" loading={save.isPending} disabled={busy || !valid || !mappingName.trim()}
                  onClick={saveHeaders}>{mappings.data?.some((m) => m.name === mappingName.trim()) ? "Update saved mapping" : "Save mapping"}</Button>
              </div>
            </details>
          </>
        )}
        </div>
        <DialogFooter className="flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {review && !result && <p role="status" className="text-sm font-medium">
            {chosen.length} selected · {paise(chosen.reduce((sum, r) => sum + r.cash!, 0))} to record
          </p>}
          <div className="ml-auto flex flex-wrap justify-end gap-2">
          {result ? <Button onClick={onClose}>Done</Button> : <>
            {step === 0 && <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>}
            {step === 1 && <Button variant="outline" disabled={busy} onClick={() => { preview.reset(); setSetupStep(0); }}>Back to file</Button>}
            {review ? <>
              <Button variant="outline" disabled={busy} onClick={clearReview}>Edit mapping</Button>
              {confirm.isError && <Button variant="outline" disabled={busy} onClick={() => runPreview()}>Refresh preview</Button>}
              <Button loading={confirm.isPending} disabled={busy || !chosen.length || confirm.isError || resolving !== null}
                onClick={() => confirm.mutate()}>{chosen.length ? `Record ${chosen.length} ${chosen.length === 1 ? "transfer" : "transfers"}` : "Record transfers"}</Button>
            </> : step === 1 ? <Button loading={preview.isPending} disabled={busy || !workbook?.sheet || !valid}
              onClick={() => runPreview()}>Preview transfers</Button>
              : <Button disabled={busy || !workbook?.sheet} onClick={() => setSetupStep(1)}>Continue to column mapping</Button>}
          </>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TargetInfo({ target }: { target: SettlementTarget }) {
  return <>
    <span className="block font-medium">{target.name} · User {target.userId}{target.empId ? ` · Emp ${target.empId}` : ""}</span>
    <span className="block">{target.requestId}</span>
    <span className="block text-xs text-muted-foreground">{target.periodFrom} – {target.periodTo}</span>
  </>;
}

function ManualLink({ row, busy, onLink, onCancel }: {
  row: SettlementReviewRow; busy: boolean; onLink: (link: SettlementLink) => void; onCancel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [requestId, setRequestId] = useState("");
  const [reason, setReason] = useState("");
  const identity = { userId: row.source.userId ? String(Number(row.source.userId)) : undefined, empId: row.source.empId || undefined };
  const canSearch = Boolean(term || identity.userId || identity.empId);
  const results = useQuery({
    queryKey: ["incentive", "settlement-candidates", term, identity],
    queryFn: () => searchSettlementRequests({ q: term, ...identity }),
    enabled: canSearch,
  });
  return <section aria-label={`Manual link for row ${row.rowNumber}`} className="mt-3 space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
    <h3 className="font-semibold">Find the approved request for Excel row {row.rowNumber}</h3>
    <p>{paise(row.cash)} · {row.date} · {row.reference}. Older open requests are included.</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setRequestId(""); setTerm(search.trim()); }}>
      <Field label="Search by request ID, name or employee/user ID">
        <Input autoFocus value={search} maxLength={100} disabled={busy} onChange={(e) => setSearch(e.target.value)} />
      </Field>
      <Button type="submit" size="sm" variant="outline" disabled={busy || (!search.trim() && !identity.userId && !identity.empId)}>Search</Button>
    </form>
    {!canSearch && <p>Enter a name or ID to find the right request.</p>}
    {canSearch && results.isPending && <p role="status">Finding requests…</p>}
    {results.isError && <p role="alert" className="text-destructive">{results.error.message}</p>}
    {results.data && !results.data.requests.length && <p>No eligible requests found. Check the report identifiers and search again.</p>}
    {results.data?.hasMore && <p>Showing the latest 20 matches. Use a narrower search to find older requests.</p>}
    <div className="max-h-48 space-y-1 overflow-auto">
      {results.data?.requests.map((target) => <label key={target.requestId} className="flex cursor-pointer items-start gap-2 rounded border p-2">
        <input type="radio" name={`target-${row.rowNumber}`} className="mt-1" checked={requestId === target.requestId} disabled={busy}
          onChange={() => setRequestId(target.requestId)} />
        <span><TargetInfo target={target} /><span>Approved {paise(target.gross)} · Cash recorded {paise(target.cash)} · Outstanding {paise(balance(target))}</span></span>
      </label>)}
    </div>
    <Field label="Why does this transfer belong to that request?">
      <Input maxLength={500} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />
    </Field>
    <div className="flex gap-2">
      <Button variant="outline" size="sm" disabled={busy} onClick={onCancel}>Cancel link</Button>
      <Button size="sm" loading={busy} disabled={busy || !requestId || !reason.trim()}
        onClick={() => onLink({ rowNumber: row.rowNumber, requestId, reason: reason.trim() })}>Link request</Button>
    </div>
  </section>;
}

function PaymentResult({ result }: { result: SettlementResult }) {
  return <>
    <p role="status" className="text-sm font-semibold">{result.recorded.length} transfers recorded · {paise(result.cashPaise)} cash</p>
    <div className="max-h-[50dvh] overflow-auto rounded-lg border" tabIndex={0} role="region" aria-label="Payment results by Excel row">
      <Table>
        <TableHeader><TableRow><TableHead className={thCls}>Excel row</TableHead><TableHead className={thCls}>Result</TableHead></TableRow></TableHeader>
        <TableBody>
          {result.recorded.map((r) => <TableRow key={r.rowNumber}><TableCell>{r.rowNumber}</TableCell>
            <TableCell>Recorded for {r.requestId} · {r.remaining ? `${paise(r.remaining)} outstanding after this transfer` : "Paid in full"}</TableCell></TableRow>)}
          {result.remaining.map((r) => <TableRow key={r.rowNumber}><TableCell>{r.rowNumber}</TableCell>
            <TableCell className="whitespace-normal">{statusLabel[r.status]}{r.status !== "not_selected" && ` · ${r.message}`}</TableCell></TableRow>)}
        </TableBody>
      </Table>
    </div>
  </>;
}
