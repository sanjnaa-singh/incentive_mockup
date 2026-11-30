import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { Toaster, toast } from "sonner";
import { CAPABILITY_KEYS } from "@/authorization/capability-contract";
import { CapabilityProvider, useCapabilityAccess, type MockRolePreset } from "@/authorization/capability-context";
import IncentivePayoutsPage from "@/app/routes/app/incentive-payouts";
import { Button } from "@/components/ui/button";
import { resetMockPayoutData } from "@/services/incentive-client";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

const CAP_LABELS: [string, string][] = [
  [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SUBMIT, "Submit"],
  [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_DECIDE, "Decide"],
  [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_EXPORT, "Export"],
  [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SETTLE, "Settle"],
  [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SELF_APPROVE, "Self-approve"],
];

const PRESETS: { id: MockRolePreset; label: string }[] = [
  { id: "super_admin", label: "SuperAdmin (all)" },
  { id: "manager", label: "Manager (Prepare + Review)" },
  { id: "finance", label: "Finance (Export + Settle)" },
  { id: "viewer", label: "Viewer (Overview only)" },
];

function MockupToolbar() {
  const qc = useQueryClient();
  const { contract, preset, setPreset, toggleCapability } = useCapabilityAccess();
  const active = new Set(contract.capabilities);

  const handleReset = () => {
    resetMockPayoutData();
    void qc.invalidateQueries({ queryKey: ["incentive"] });
    toast.success("Mock payout data reset.");
  };

  return (
    <div className="border-b bg-card px-4 py-2.5 text-xs">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-primary/10 px-2 py-0.5 font-semibold text-primary">MOCKUP</span>
          <span className="text-muted-foreground">Role preset:</span>
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={preset === p.id ? "secondary" : "ghost"}
              className="h-7 px-2 text-xs"
              onClick={() => setPreset(p.id)}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {CAP_LABELS.map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-1 rounded border px-2 py-1 select-none">
              <input
                type="checkbox"
                className="accent-primary"
                checked={active.has(key)}
                onChange={() => toggleCapability(key)}
              />
              <span>{label}</span>
            </label>
          ))}
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={handleReset}>
            <RotateCcw className="size-3.5" /> Reset data
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CapabilityProvider>
        <div className="min-h-screen bg-background text-foreground">
          <MockupToolbar />
          <main className="mx-auto max-w-7xl p-4 sm:p-6">
            <IncentivePayoutsPage />
          </main>
        </div>
        <Toaster richColors position="top-right" />
      </CapabilityProvider>
    </QueryClientProvider>
  );
}
