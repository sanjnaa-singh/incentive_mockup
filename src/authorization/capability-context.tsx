import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { CAPABILITY_KEYS } from "./capability-contract";

export type MockRolePreset = "super_admin" | "manager" | "finance" | "viewer";

type CapabilityContextValue = {
  contract: { capabilities: string[] };
  myId: number;
  preset: MockRolePreset;
  setPreset: (preset: MockRolePreset) => void;
  toggleCapability: (cap: string) => void;
  setMyId: (id: number) => void;
};

const PRESET_CAPS: Record<MockRolePreset, string[]> = {
  super_admin: [
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_READ,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SUBMIT,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_DECIDE,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_EXPORT,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SETTLE,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SELF_APPROVE,
  ],
  manager: [
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_READ,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SUBMIT,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_DECIDE,
  ],
  finance: [
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_READ,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_EXPORT,
    CAPABILITY_KEYS.INCENTIVES_PAYOUTS_SETTLE,
  ],
  viewer: [CAPABILITY_KEYS.INCENTIVES_PAYOUTS_READ],
};

const CapabilityContext = createContext<CapabilityContextValue | null>(null);

export function CapabilityProvider({ children }: { children: ReactNode }) {
  const [preset, setPresetState] = useState<MockRolePreset>("super_admin");
  const [capabilities, setCapabilities] = useState<string[]>(PRESET_CAPS.super_admin);
  const [myId, setMyId] = useState<number>(10);

  const setPreset = (next: MockRolePreset) => {
    setPresetState(next);
    setCapabilities(PRESET_CAPS[next]);
  };

  const toggleCapability = (cap: string) => {
    setCapabilities((prev) => (prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap]));
  };

  const value = useMemo<CapabilityContextValue>(
    () => ({
      contract: { capabilities },
      myId,
      preset,
      setPreset,
      toggleCapability,
      setMyId,
    }),
    [capabilities, myId, preset],
  );

  return <CapabilityContext.Provider value={value}>{children}</CapabilityContext.Provider>;
}

export function useCapabilityAccess() {
  const ctx = useContext(CapabilityContext);
  if (!ctx) throw new Error("useCapabilityAccess must be used inside CapabilityProvider");
  return ctx;
}
