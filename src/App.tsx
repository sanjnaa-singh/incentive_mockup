import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { CapabilityProvider } from "@/authorization/capability-context";
import IncentivePayoutsPage from "@/app/routes/app/incentive-payouts";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CapabilityProvider>
        <IncentivePayoutsPage />
        <Toaster richColors position="top-right" />
      </CapabilityProvider>
    </QueryClientProvider>
  );
}
