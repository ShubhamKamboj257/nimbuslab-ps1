export type PlacementPolicy = "BEST_FIT" | "FIRST_FIT" | "SPREAD";
export type HostStatus = "ONLINE" | "DRAINING";
export type EventType = "PROVISION" | "MIGRATE" | "TERMINATE" | "DRAIN_FAILED";

export interface Host {
  id: string;
  name: string;
  cpuTotal: number;
  ramGbTotal: number;
  storageGbTotal: number;
  status: HostStatus;
}

export interface VirtualMachine {
  id: string;
  name: string;
  tenant: string;
  hostId: string;
  vcpu: number;
  ramGb: number;
  storageGb: number;
  state: "RUNNING" | "TERMINATED";
  createdAt: number;
  terminatedAt?: number;
}

export interface LedgerEvent {
  id: string;
  timestamp: number;
  type: EventType;
  tenant: string;
  vmId?: string;
  fromHostId?: string;
  toHostId?: string;
  vcpu: number;
  ramGb: number;
  storageGb: number;
  detail: string;
}

export interface TenantInvoice {
  tenant: string;
  vcpuHours: number;
  ramGbHours: number;
  storageGbHours: number;
  totalCost: number;
  eventCount: number;
}

export function usedOnHost(hostId: string, vms: VirtualMachine[]) {
  return vms
    .filter((vm) => vm.hostId === hostId && vm.state === "RUNNING")
    .reduce(
      (acc, vm) => ({
        vcpu: acc.vcpu + vm.vcpu,
        ramGb: acc.ramGb + vm.ramGb,
        storageGb: acc.storageGb + vm.storageGb,
      }),
      { vcpu: 0, ramGb: 0, storageGb: 0 }
    );
}

export function canFitOnHost(
  host: Host,
  vms: VirtualMachine[],
  spec: { vcpu: number; ramGb: number; storageGb: number },
  overcommitRatio: number
) {
  if (host.status !== "ONLINE") return false;
  const used = usedOnHost(host.id, vms);
  return (
    used.vcpu + spec.vcpu <= Math.floor(host.cpuTotal * overcommitRatio) &&
    used.ramGb + spec.ramGb <= host.ramGbTotal &&
    used.storageGb + spec.storageGb <= host.storageGbTotal
  );
}

export function chooseHost(
  hosts: Host[],
  vms: VirtualMachine[],
  spec: { vcpu: number; ramGb: number; storageGb: number },
  policy: PlacementPolicy,
  overcommitRatio: number,
  excludeHostId?: string
): Host | null {
  const candidates = hosts.filter(
    (h) => h.id !== excludeHostId && canFitOnHost(h, vms, spec, overcommitRatio)
  );
  if (candidates.length === 0) return null;

  if (policy === "FIRST_FIT") return candidates[0];

  if (policy === "BEST_FIT") {
    return [...candidates].sort((a, b) => {
      const remA = a.cpuTotal * overcommitRatio - usedOnHost(a.id, vms).vcpu;
      const remB = b.cpuTotal * overcommitRatio - usedOnHost(b.id, vms).vcpu;
      return remA - remB;
    })[0];
  }

  return [...candidates].sort((a, b) => {
    const uA = usedOnHost(a.id, vms);
    const uB = usedOnHost(b.id, vms);
    return uA.vcpu - uB.vcpu || uA.ramGb - uB.ramGb;
  })[0];
}

export function calculateInvoices(
  events: LedgerEvent[],
  rates: { vcpuPerHour: number; ramGbPerHour: number; storageGbPerHour: number },
  now = Date.now()
): TenantInvoice[] {
  const spans = new Map<
    string,
    { tenant: string; vcpu: number; ramGb: number; storageGb: number; start: number; end: number }
  >();
  const eventCounts = new Map<string, number>();

  for (const ev of [...events].sort((a, b) => a.timestamp - b.timestamp)) {
    eventCounts.set(ev.tenant, (eventCounts.get(ev.tenant) ?? 0) + 1);
    if (ev.type === "PROVISION" && ev.vmId) {
      spans.set(ev.vmId, {
        tenant: ev.tenant,
        vcpu: ev.vcpu,
        ramGb: ev.ramGb,
        storageGb: ev.storageGb,
        start: ev.timestamp,
        end: now,
      });
    } else if (ev.type === "TERMINATE" && ev.vmId) {
      const span = spans.get(ev.vmId);
      if (span) span.end = ev.timestamp;
    }
  }

  const totals = new Map<string, TenantInvoice>();
  for (const span of spans.values()) {
    const hours = Math.max(0.05, (span.end - span.start) / 3_600_000);
    const vcpuHours = span.vcpu * hours;
    const ramGbHours = span.ramGb * hours;
    const storageGbHours = span.storageGb * hours;
    const cost =
      vcpuHours * rates.vcpuPerHour +
      ramGbHours * rates.ramGbPerHour +
      storageGbHours * rates.storageGbPerHour;

    const current = totals.get(span.tenant) ?? {
      tenant: span.tenant,
      vcpuHours: 0,
      ramGbHours: 0,
      storageGbHours: 0,
      totalCost: 0,
      eventCount: eventCounts.get(span.tenant) ?? 0,
    };
    current.vcpuHours += vcpuHours;
    current.ramGbHours += ramGbHours;
    current.storageGbHours += storageGbHours;
    current.totalCost += cost;
    totals.set(span.tenant, current);
  }

  return Array.from(totals.values()).sort((a, b) => b.totalCost - a.totalCost);
}