import { useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelp, Download, Upload, Wallet } from "lucide-react";
import { toast } from "sonner";
import { CAPABILITY_KEYS } from "@/authorization/capability-contract";
import { useCapabilityAccess } from "@/authorization/capability-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PayoutPaymentDialog } from "@/features/incentives/payout-payment-dialog";
import { PayoutPeople } from "@/features/incentives/payout-people";
import { PayoutPipeline, PayoutWalkthrough, type WorkspaceStage } from "@/features/incentives/payout-pipeline";
import { PayoutRequests } from "@/features/incentives/payout-requests";
import { type PayoutCapabilities } from "@/features/incentives/status";
import { cardCls, IncentivePage } from "@/features/incentives/ui";
import { cn } from "@/lib/utils";
import {
  downloadPayoutExcel,
  downloadSamplePayoutExcel,
  getIncentiveSummary,
  getPreparedRuns,
  type PreparedRun,
} from "@/services/incentive-client";

const payoutKeys = new Set(["summary", "users", "requests", "runs", "items", "report", "payments"]);

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function defaultStageFor(caps: PayoutCapabilities): WorkspaceStage {
  if (caps.submit) return "prepare";
  if (caps.decide) return "review";
  if (caps.export || caps.settle) return "bank_ready";
  return "paid";
}

const stageMeta: Record<WorkspaceStage, { title: string; subtitle: string }> = {
  prepare: {
    title: "1. Earned incentives — build a payout batch",
    subtitle: "Add people to your draft batch on the right, or click a person to pick specific vehicles.",
  },
  rejected: {
    title: "Rejected incentives — fix & resubmit",
    subtitle: "Open a person to read why it was rejected, then add them to a new batch.",
  },
  review: {
    title: "2. Approval queue — review & sign off",
    subtitle: "Check the vehicles on the right and click Approve & next, or select multiple on the left.",
  },
  bank_ready: {
    title: "3. Bank export — download & dispatch",
    subtitle: "Export the approved sheet for your bank, then mark requests as sent.",
  },
  bank_sent: {
    title: "4. Confirm UTR — settle bank transfers",
    subtitle: "Upload a single bank return sheet using Upload payment sheet above to match and settle transfers.",
  },
  paid: {
    title: "5. Paid — completed history",
    subtitle: "Settled payouts with cash paid and tax deducted. Click any row for the receipt.",
  },
};

export default function IncentivePayoutsPage() {
  const qc = useQueryClient();
  const { contract, myId } = useCapabilityAccess();
  const has = new Set(contract?.capabilities ?? []);
  const caps: PayoutCapabilities = {
    submit: has.has(CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SUBMIT),
    decide: has.has(CAPABILITY_KEYS.INCENTIVES_PAYOUTS_DECIDE),
    export: has.has(CAPABILITY_KEYS.INCENTIVES_PAYOUTS_EXPORT),
    settle: has.has(CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SETTLE),
  };
  const selfApprove = has.has(CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SELF_APPROVE);

  const [chosenStage, setChosenStage] = useState<WorkspaceStage | null>(null);
  const stage = chosenStage ?? defaultStageFor(caps);
  const [run, setRun] = useState<PreparedRun>();
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const guideTrigger = useRef<HTMLButtonElement>(null);
  const uploadTrigger = useRef<HTMLButtonElement>(null);
  const listTitle = useRef<HTMLHeadingElement>(null);

  const summary = useQuery({ queryKey: ["incentive", "summary", "all"], queryFn: () => getIncentiveSummary({}) });
  const prepared = useInfiniteQuery({
    queryKey: ["incentive", "runs"],
    queryFn: ({ pageParam }) => getPreparedRuns(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor ?? undefined,
    enabled: stage === "prepare",
  });

  const refresh = () => {
    void qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] === "incentive" && payoutKeys.has(String(q.queryKey[1])),
    });
  };
  const focusList = () => listTitle.current?.focus();

  const download = useMutation({
    mutationFn: downloadPayoutExcel,
    onSuccess: (blob) => {
      saveBlob(blob, "incentive-payouts.csv");
      toast.success("Payout sheet downloaded.");
    },
    onError: (e) => toast.error(e.message),
  });
  const sample = useMutation({
    mutationFn: downloadSamplePayoutExcel,
    onSuccess: (blob) => saveBlob(blob, "incentive-payout-example.csv"),
    onError: (e) => toast.error(e.message),
  });

  const byStatus = summary.data?.byStatus;
  const approvedCount = byStatus?.approved.count ?? 0;
  const sentCount = byStatus?.payment_waiting.count ?? 0;
  const preparedRuns = prepared.data?.pages.flatMap((batch) => batch.rows) ?? [];
  const meta = stageMeta[stage];
  const isPeopleStage = stage === "prepare" || stage === "rejected";
  const isBankStage = stage === "bank_ready" || stage === "bank_sent";

  const goToStage = (next: WorkspaceStage) => {
    setChosenStage(next);
    setRun(undefined);
  };

  return (
    <IncentivePage
      icon={Wallet}
      title="Incentive payouts"
      description="Follow money from earned leads to bank settlement. All amounts shown are before tax unless noted."
      actions={
        <div className="flex items-center gap-2">
          {isBankStage && caps.export && (approvedCount > 0 || sentCount > 0) && (
            <Button
              variant="outline"
              size="sm"
              loading={download.isPending}
              onClick={() => download.mutate({ scope: "all" })}
            >
              <Download /> Export sheet
            </Button>
          )}
          {isBankStage && caps.settle && (
            <Button ref={uploadTrigger} size="sm" onClick={() => setUploadOpen(true)}>
              <Upload /> Upload payment sheet
            </Button>
          )}
          <Button
            ref={guideTrigger}
            variant={tourOpen ? "secondary" : "outline"}
            size="sm"
            aria-expanded={tourOpen}
            onClick={() => {
              setTourStep(0);
              setTourOpen((open) => !open);
            }}
          >
            <CircleHelp className="size-4" /> {tourOpen ? "Hide tour" : "How it works"}
          </Button>
        </div>
      }
    >
      {tourOpen && (
        <PayoutWalkthrough
          step={tourStep}
          onStepChange={setTourStep}
          onJumpStage={goToStage}
          onClose={() => {
            setTourOpen(false);
            guideTrigger.current?.focus();
          }}
        />
      )}

      <PayoutPipeline
        summary={summary.data}
        loading={summary.isLoading}
        stage={stage}
        caps={caps}
        onSelect={goToStage}
      />

      <Card className={cn(cardCls, "overflow-visible gap-0 py-0")}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5">
          <div>
            <h2
              ref={listTitle}
              tabIndex={-1}
              className="w-fit scroll-mt-4 rounded-sm text-base font-semibold focus-visible:ring-2 focus-visible:ring-ring"
            >
              {meta.title}
            </h2>
            <p className="text-xs text-muted-foreground">{meta.subtitle}</p>
          </div>
          {isBankStage && (
            <Button size="sm" variant="ghost" className="text-xs" loading={sample.isPending} onClick={() => sample.mutate()}>
              Example sheet
            </Button>
          )}
        </div>

        {isPeopleStage ? (
          <PayoutPeople
            key={`${stage}:${run?.id ?? ""}:${caps.submit}`}
            prepare={caps.submit}
            initialStatus={stage === "rejected" ? "rejected" : ""}
            run={stage === "prepare" ? run : undefined}
            runs={stage === "prepare" ? preparedRuns : []}
            onSelectRun={(entry) => {
              setRun(entry);
              focusList();
            }}
            onGoToStage={goToStage}
            refresh={refresh}
            focusList={focusList}
            onClearRun={() => setRun(undefined)}
          />
        ) : (
          <PayoutRequests
            key={`${stage}:${caps.decide}:${caps.settle}:${caps.export}`}
            mode={stage}
            caps={caps}
            myId={myId}
            selfApprove={selfApprove}
            download={download.mutate}
            downloading={download.isPending}
            refresh={refresh}
            focusList={focusList}
            onOpenSettlement={() => setUploadOpen(true)}
            onGoToStage={goToStage}
          />
        )}
      </Card>

      {uploadOpen && caps.settle && (
        <PayoutPaymentDialog
          onClose={() => setUploadOpen(false)}
          onConfirmed={refresh}
          restoreFocus={() => (uploadTrigger.current ? uploadTrigger.current.focus() : focusList())}
        />
      )}
    </IncentivePage>
  );
}
