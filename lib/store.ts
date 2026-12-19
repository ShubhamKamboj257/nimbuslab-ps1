import { getVariant, VariantConfig } from "@/config/variant";
import {
  calculateInvoices,
  chooseHost,
  Host,
  LedgerEvent,
  PlacementPolicy,
  TenantInvoice,
  usedOnHost,
  VirtualMachine,
} from "./nimbus";

export interface NimbusState {
  variant: VariantConfig;
  policy: PlacementPolicy;
  hosts: Host[];
  vms: VirtualMachine[];
  events: LedgerEvent[];
}

function seedState(rollLastTwo = 0): NimbusState {
  const variant = getVariant(rollLastTwo);
  const now = Date.now();
  const hosts: Host[] = Array.from({ length: variant.hostCount }, (_, i) => ({
    id: `host-${i + 1}`,
    name: `node-${String(variant.rollLastTwo).padStart(2, "0")}-${i + 1}`,
    cpuTotal: variant.cpuPerHost,
    ramGbTotal: variant.ramGbPerHost,
    storageGbTotal: variant.storageGbPerHost,
    status: "ONLINE",
  }));

  const vms: VirtualMachine[] = [];
  const events: LedgerEvent[] = [];
  const seeds = [
    { name: "web-01", tenant: "acme-labs", vcpu: 4, ramGb: 16, storageGb: 80, hoursAgo: 6 },
    { name: "api-01", tenant: "fin-core", vcpu: 4, ramGb: 12, storageGb: 60, hoursAgo: 4 },
    { name: "db-01", tenant: "acme-labs", vcpu: 8, ramGb: 24, storageGb: 140, hoursAgo: 3 },
  ];

  seeds.forEach((s, idx) => {
    const target = chooseHost(hosts, vms, s, "SPREAD", variant.overcommitRatio);
    if (!target) return;
    const createdAt = now - s.hoursAgo * 3_600_000;
    const vm: VirtualMachine = {
      id: `vm-${idx + 1}`,
      name: s.name,
      tenant: s.tenant,
      hostId: target.id,
      vcpu: s.vcpu,
      ramGb: s.ramGb,
      storageGb: s.storageGb,
      state: "RUNNING",
      createdAt,
    };
    vms.push(vm);
    events.push({
      id: `evt-seed-${idx + 1}`,
      timestamp: createdAt,
      type: "PROVISION",
      tenant: vm.tenant,
      vmId: vm.id,
      toHostId: target.id,
      vcpu: vm.vcpu,
      ramGb: vm.ramGb,
      storageGb: vm.storageGb,
      detail: `Seeded ${vm.name} on ${target.name} via SPREAD`,
    });
  });

  return { variant, policy: "BEST_FIT", hosts, vms, events };
}

declare global {
  var __nimbusStore: NimbusState | undefined;
}

export function getStore(rollLastTwo?: number): NimbusState {
  if (!globalThis.__nimbusStore) {
    globalThis.__nimbusStore = seedState(rollLastTwo ?? 0);
  } else if (
    typeof rollLastTwo === "number" &&
    rollLastTwo !== globalThis.__nimbusStore.variant.rollLastTwo
  ) {
    globalThis.__nimbusStore = seedState(rollLastTwo);
  }
  return globalThis.__nimbusStore;
}

export function resetStore(rollLastTwo = 0): NimbusState {
  globalThis.__nimbusStore = seedState(rollLastTwo);
  return globalThis.__nimbusStore;
}

export function getSnapshot(rollLastTwo?: number) {
  const state = getStore(rollLastTwo);
  const hostMetrics = state.hosts.map((h) => ({
    ...h,
    used: usedOnHost(h.id, state.vms),
    maxCpu: Math.floor(h.cpuTotal * state.variant.overcommitRatio),
  }));
  const invoices: TenantInvoice[] = calculateInvoices(state.events, state.variant.rates);
  return { ...state, hostMetrics, invoices };
}