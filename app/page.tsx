"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRightLeft,
  Cpu,
  HardDrive,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Server,
  Trash2,
} from "lucide-react";
import type { PlacementPolicy } from "@/lib/nimbus";

interface HostMetric {
  id: string;
  name: string;
  cpuTotal: number;
  ramGbTotal: number;
  storageGbTotal: number;
  status: "ONLINE" | "DRAINING";
  used: { vcpu: number; ramGb: number; storageGb: number };
  maxCpu: number;
}

interface VMItem {
  id: string;
  name: string;
  tenant: string;
  hostId: string;
  vcpu: number;
  ramGb: number;
  storageGb: number;
  state: "RUNNING" | "TERMINATED";
}

interface EventItem {
  id: string;
  timestamp: number;
  type: string;
  tenant: string;
  detail: string;
}

interface InvoiceItem {
  tenant: string;
  vcpuHours: number;
  ramGbHours: number;
  storageGbHours: number;
  totalCost: number;
  eventCount: number;
}

interface Snapshot {
  variant: {
    rollLastTwo: number;
    hostCount: number;
    cpuPerHost: number;
    ramGbPerHost: number;
    overcommitRatio: number;
    rates: { vcpuPerHour: number; ramGbPerHour: number; storageGbPerHour: number };
  };
  policy: PlacementPolicy;
  hostMetrics: HostMetric[];
  vms: VMItem[];
  events: EventItem[];
  invoices: InvoiceItem[];
}

export default function NimbusConsolePage() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [rollInput, setRollInput] = useState("00");
  const [vmName, setVmName] = useState("app-node-01");
  const [tenant, setTenant] = useState("acme-labs");
  const [vcpu, setVcpu] = useState(4);
  const [ramGb, setRamGb] = useState(8);
  const [storageGb, setStorageGb] = useState(40);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (roll?: number) => {
    const q = typeof roll === "number" && !Number.isNaN(roll) ? `?roll=${roll}` : "";
    const res = await fetch(`/api/cluster${q}`, { cache: "no-store" });
    const json = (await res.json()) as Snapshot;
    setData(json);
    setRollInput(String(json.variant.rollLastTwo).padStart(2, "0"));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/cluster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.snapshot) setData(json.snapshot);
      if (!res.ok || json.ok === false) {
        setError(json.error || "Action failed");
      } else {
        setMessage(`${String(payload.action)} completed`);
      }
    } catch {
      setError("Network error talking to /api/cluster");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-[#f6f5f2] text-zinc-800 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-zinc-600 text-sm">
          <Activity className="h-4 w-4 animate-spin" />
          Loading NimbusLab Console…
        </div>
      </main>
    );
  }

  const hostNameById = new Map(data.hostMetrics.map((h) => [h.id, h.name]));
  const runningVms = data.vms.filter((v) => v.state === "RUNNING");
  const normalizedRoll = Math.abs(Number(rollInput) || 0) % 100;

  return (
    <main className="min-h-screen bg-[#f6f5f2] text-zinc-900 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#dcd9d2] pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <Server className="h-5 w-5 text-[#0f4c81]" />
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
                NimbusLab
              </h1>
              <span className="text-xs font-medium px-2 py-0.5 rounded border border-[#cfc9be] bg-white text-zinc-700">
                IaaS Cluster Console · PS1
              </span>
            </div>
            <p className="text-sm text-zinc-600 mt-1.5">
              Roll variant{" "}
              <strong className="font-mono text-zinc-900">
                {String(data.variant.rollLastTwo).padStart(2, "0")}
              </strong>{" "}
              · Overcommit {data.variant.overcommitRatio}x · Rates ${data.variant.rates.vcpuPerHour}/vCPU·h, $
              {data.variant.rates.ramGbPerHour}/GB·h
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-zinc-600 mr-1" htmlFor="roll-suffix">
              Roll suffix
            </label>
            <input
              id="roll-suffix"
              type="number"
              min={0}
              max={99}
              value={rollInput}
              onChange={(e) => setRollInput(e.target.value)}
              className="w-20 rounded border border-[#cfc9be] bg-white px-2.5 py-1.5 text-sm font-mono text-zinc-900"
            />
            <button
              disabled={busy}
              onClick={() => runAction({ action: "RESET", roll: normalizedRoll })}
              className="inline-flex items-center gap-1.5 rounded border border-[#cfc9be] bg-white hover:bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Apply & Reset
            </button>
            <button
              disabled={busy}
              onClick={() => runAction({ action: "BURST_SIM" })}
              className="inline-flex items-center gap-1.5 rounded bg-[#0f4c81] hover:bg-[#0c3d68] px-3 py-1.5 text-sm font-medium text-white"
            >
              <Play className="h-3.5 w-3.5" />
              24h Burst Sim
            </button>
          </div>
        </header>

        {(message || error) && (
          <div
            className={`rounded border px-4 py-2.5 text-sm ${
              error
                ? "bg-red-50 border-red-300 text-red-900"
                : "bg-stone-100 border-stone-300 text-zinc-900"
            }`}
          >
            {error ?? message}
          </div>
        )}

        {/* Policy + Provision */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-lg bg-white border border-[#dcd9d2] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Layers className="h-4 w-4 text-[#0f4c81]" />
              Placement Policy
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(["BEST_FIT", "FIRST_FIT", "SPREAD"] as PlacementPolicy[]).map((p) => (
                <button
                  key={p}
                  disabled={busy}
                  onClick={() => runAction({ action: "POLICY", policy: p })}
                  className={`rounded py-2 text-xs font-medium border transition-colors ${
                    data.policy === p
                      ? "bg-[#0f4c81] border-[#0f4c81] text-white"
                      : "bg-[#f6f5f2] border-[#dcd9d2] text-zinc-700 hover:bg-zinc-200/70"
                  }`}
                >
                  {p.replace("_", " ")}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Best-Fit packs tightest; First-Fit takes the first eligible node; Spread preserves headroom.
            </p>
          </div>

          <div className="lg:col-span-2 rounded-lg bg-white border border-[#dcd9d2] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Plus className="h-4 w-4 text-[#0f4c81]" />
              Provision Virtual Machine
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                value={vmName}
                onChange={(e) => setVmName(e.target.value)}
                placeholder="VM name"
                className="col-span-2 rounded border border-[#dcd9d2] bg-[#faf9f7] px-3 py-2 text-sm"
              />
              <select
                value={tenant}
                onChange={(e) => setTenant(e.target.value)}
                className="rounded border border-[#dcd9d2] bg-[#faf9f7] px-2 py-2 text-sm"
              >
                <option value="acme-labs">acme-labs</option>
                <option value="fin-core">fin-core</option>
                <option value="edu-grid">edu-grid</option>
              </select>
              <input
                type="number"
                min={1}
                value={vcpu}
                onChange={(e) => setVcpu(Number(e.target.value))}
                placeholder="vCPU"
                className="rounded border border-[#dcd9d2] bg-[#faf9f7] px-2 py-2 text-sm font-mono"
              />
              <input
                type="number"
                min={2}
                value={ramGb}
                onChange={(e) => setRamGb(Number(e.target.value))}
                placeholder="RAM GB"
                className="rounded border border-[#dcd9d2] bg-[#faf9f7] px-2 py-2 text-sm font-mono"
              />
              <button
                disabled={busy}
                onClick={() =>
                  runAction({
                    action: "PROVISION",
                    name: vmName,
                    tenant,
                    vcpu,
                    ramGb,
                    storageGb,
                  })
                }
                className="rounded bg-zinc-900 hover:bg-zinc-800 text-white px-3 py-2 text-sm font-medium"
              >
                Launch
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs text-zinc-600">
              <HardDrive className="h-3.5 w-3.5" />
              <label className="flex items-center gap-2">
                Disk (GB):
                <input
                  type="number"
                  min={10}
                  value={storageGb}
                  onChange={(e) => setStorageGb(Number(e.target.value))}
                  className="w-20 rounded border border-[#dcd9d2] bg-[#faf9f7] px-2 py-1 font-mono text-zinc-900"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Host Pool */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
            Pooled Hypervisor Hosts ({data.hostMetrics.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.hostMetrics.map((h) => {
              const cpuPct = Math.min(100, Math.round((h.used.vcpu / h.maxCpu) * 100));
              const ramPct = Math.min(100, Math.round((h.used.ramGb / h.ramGbTotal) * 100));
              return (
                <div
                  key={h.id}
                  className="rounded-lg bg-white border border-[#dcd9d2] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-sm flex items-center gap-1.5 text-zinc-900">
                      <Cpu className="h-4 w-4 text-[#0f4c81]" />
                      {h.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border ${
                        h.status === "ONLINE"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-amber-50 border-amber-200 text-amber-800"
                      }`}
                    >
                      {h.status}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-zinc-600">
                      <span>vCPU (overcommit)</span>
                      <span className="font-mono text-zinc-900">
                        {h.used.vcpu} / {h.maxCpu}
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-zinc-200 overflow-hidden">
                      <div className="h-full bg-[#0f4c81]" style={{ width: `${cpuPct}%` }} />
                    </div>
                    <div className="flex justify-between text-zinc-600 pt-1">
                      <span>RAM</span>
                      <span className="font-mono text-zinc-900">
                        {h.used.ramGb} / {h.ramGbTotal} GB
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-zinc-200 overflow-hidden">
                      <div className="h-full bg-zinc-700" style={{ width: `${ramPct}%` }} />
                    </div>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => runAction({ action: "DRAIN", hostId: h.id })}
                    className="w-full rounded border border-[#dcd9d2] bg-[#f6f5f2] hover:bg-zinc-200/70 py-1.5 text-xs font-medium text-zinc-800"
                  >
                    Drain Host (Evacuate)
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* VMs Table */}
        <section className="rounded-lg bg-white border border-[#dcd9d2] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#dcd9d2] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">
              Running Virtual Machines ({runningVms.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#f6f5f2] text-zinc-600 text-xs border-b border-[#dcd9d2]">
                <tr>
                  <th className="px-4 py-2.5">VM</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Host</th>
                  <th className="px-4 py-2.5">Specs</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ece9e2]">
                {runningVms.map((vm) => (
                  <tr key={vm.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-medium text-zinc-900">
                      {vm.name}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-700">{vm.tenant}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#0f4c81]">
                      {hostNameById.get(vm.hostId) ?? vm.hostId}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-600 font-mono text-xs">
                      {vm.vcpu} vCPU · {vm.ramGb} GB · {vm.storageGb} GB
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button
                        disabled={busy}
                        onClick={() => runAction({ action: "MIGRATE", vmId: vm.id })}
                        className="inline-flex items-center gap-1 rounded border border-[#dcd9d2] bg-[#f6f5f2] hover:bg-zinc-200/70 px-2.5 py-1 text-xs text-zinc-800"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Migrate
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => runAction({ action: "TERMINATE", vmId: vm.id })}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 px-2.5 py-1 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Terminate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Invoices + Event Log */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg bg-white border border-[#dcd9d2] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900">
              Tenant Invoices (Event-Sourced)
            </h2>
            <div className="space-y-2">
              {data.invoices.map((inv) => (
                <div
                  key={inv.tenant}
                  className="flex items-center justify-between rounded border border-[#e5e2db] bg-[#faf9f7] px-3 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold text-zinc-900">{inv.tenant}</div>
                    <div className="text-xs text-zinc-600 font-mono">
                      {inv.vcpuHours.toFixed(1)} vCPU·h · {inv.ramGbHours.toFixed(1)} GB·h ·{" "}
                      {inv.eventCount} events
                    </div>
                  </div>
                  <div className="text-base font-semibold font-mono text-zinc-900">
                    ${inv.totalCost.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg bg-white border border-[#dcd9d2] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900">Append-Only Event Ledger</h2>
            <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs font-mono">
              {[...data.events]
                .reverse()
                .slice(0, 25)
                .map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded border border-[#e5e2db] bg-[#faf9f7] px-2.5 py-2 flex items-start justify-between gap-2"
                  >
                    <span className="text-[#0f4c81] shrink-0">[{ev.type}]</span>
                    <span className="text-zinc-800 flex-1">{ev.detail}</span>
                    <span className="text-zinc-500 shrink-0">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}