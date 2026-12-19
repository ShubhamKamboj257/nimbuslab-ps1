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
  const [rollInput, setRollInput] = useState("0");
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
    setRollInput(String(json.variant.rollLastTwo));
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
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-slate-300">
          <Activity className="h-5 w-5 animate-spin" />
          Loading NimbusLab IaaS Console…
        </div>
      </main>
    );
  }

  const hostNameById = new Map(data.hostMetrics.map((h) => [h.id, h.name]));
  const runningVms = data.vms.filter((v) => v.state === "RUNNING");

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Server className="h-6 w-6 text-sky-400" />
              <h1 className="text-2xl font-bold tracking-tight">NimbusLab</h1>
              <span className="text-xs px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                PS1 Mini IaaS Console
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Variant Roll Suffix:{" "}
              <strong className="text-slate-200">
                {String(data.variant.rollLastTwo).padStart(2, "0")}
              </strong>{" "}
              · Overcommit: <strong>{data.variant.overcommitRatio}x</strong> · Rates: $
              {data.variant.rates.vcpuPerHour}/vCPU·h, ${data.variant.rates.ramGbPerHour}/GB·h
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0}
              max={99}
              value={rollInput}
              onChange={(e) => setRollInput(e.target.value)}
              aria-label="Last two digits of roll number"
              className="w-20 rounded bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm"
            />
            <button
              disabled={busy}
              onClick={() =>
                runAction({ action: "RESET", roll: Number(rollInput) || 0 })
              }
              className="inline-flex items-center gap-1.5 rounded bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-sm border border-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              Apply & Reset
            </button>
            <button
              disabled={busy}
              onClick={() => runAction({ action: "BURST_SIM" })}
              className="inline-flex items-center gap-1.5 rounded bg-sky-600 hover:bg-sky-500 px-3 py-1.5 text-sm font-medium"
            >
              <Play className="h-4 w-4" />
              24h Burst Sim
            </button>
          </div>
        </header>

        {(message || error) && (
          <div
            className={`rounded-lg px-4 py-2.5 text-sm border ${
              error
                ? "bg-rose-950/60 border-rose-700 text-rose-200"
                : "bg-emerald-950/60 border-emerald-700 text-emerald-200"
            }`}
          >
            {error ?? message}
          </div>
        )}

        {/* Policy + Provision */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Layers className="h-4 w-4 text-sky-400" />
              Placement Policy
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["BEST_FIT", "FIRST_FIT", "SPREAD"] as PlacementPolicy[]).map((p) => (
                <button
                  key={p}
                  disabled={busy}
                  onClick={() => runAction({ action: "POLICY", policy: p })}
                  className={`rounded-lg py-2 text-xs font-semibold border ${
                    data.policy === p
                      ? "bg-sky-500/20 border-sky-400 text-sky-200"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {p.replace("_", " ")}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              Best-Fit minimizes fragmentation; First-Fit picks first eligible node; Spread
              maximizes headroom.
            </p>
          </div>

          <div className="lg:col-span-2 rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Plus className="h-4 w-4 text-emerald-400" />
              Provision Virtual Machine
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <input
                value={vmName}
                onChange={(e) => setVmName(e.target.value)}
                placeholder="VM name"
                className="col-span-2 rounded bg-slate-950 border border-slate-800 px-3 py-2 text-sm"
              />
              <select
                value={tenant}
                onChange={(e) => setTenant(e.target.value)}
                className="rounded bg-slate-950 border border-slate-800 px-2 py-2 text-sm"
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
                className="rounded bg-slate-950 border border-slate-800 px-2 py-2 text-sm"
              />
              <input
                type="number"
                min={2}
                value={ramGb}
                onChange={(e) => setRamGb(Number(e.target.value))}
                placeholder="RAM GB"
                className="rounded bg-slate-950 border border-slate-800 px-2 py-2 text-sm"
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
                className="rounded bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-sm font-semibold"
              >
                Launch
              </button>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <HardDrive className="h-3.5 w-3.5" />
              <label className="flex items-center gap-2">
                Disk (GB):
                <input
                  type="number"
                  min={10}
                  value={storageGb}
                  onChange={(e) => setStorageGb(Number(e.target.value))}
                  className="w-20 rounded bg-slate-950 border border-slate-800 px-2 py-1 text-slate-200"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Host Pool */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Pooled Hypervisor Hosts ({data.hostMetrics.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.hostMetrics.map((h) => {
              const cpuPct = Math.min(100, Math.round((h.used.vcpu / h.maxCpu) * 100));
              const ramPct = Math.min(100, Math.round((h.used.ramGb / h.ramGbTotal) * 100));
              return (
                <div
                  key={h.id}
                  className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm flex items-center gap-1.5">
                      <Cpu className="h-4 w-4 text-sky-400" />
                      {h.name}
                    </span>
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded ${
                        h.status === "ONLINE"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {h.status}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>vCPU (overcommit)</span>
                      <span>
                        {h.used.vcpu} / {h.maxCpu}
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-slate-800 overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${cpuPct}%` }} />
                    </div>
                    <div className="flex justify-between text-slate-400 pt-1">
                      <span>RAM</span>
                      <span>
                        {h.used.ramGb} / {h.ramGbTotal} GB
                      </span>
                    </div>
                    <div className="h-1.5 rounded bg-slate-800 overflow-hidden">
                      <div className="h-full bg-indigo-400" style={{ width: `${ramPct}%` }} />
                    </div>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => runAction({ action: "DRAIN", hostId: h.id })}
                    className="w-full rounded bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-medium border border-slate-700"
                  >
                    Drain Host (Evacuate)
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* VMs Table */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Running Virtual Machines ({runningVms.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-950/70 text-slate-400 text-xs">
                <tr>
                  <th className="px-4 py-2.5">VM</th>
                  <th className="px-4 py-2.5">Tenant</th>
                  <th className="px-4 py-2.5">Host</th>
                  <th className="px-4 py-2.5">Specs</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {runningVms.map((vm) => (
                  <tr key={vm.id}>
                    <td className="px-4 py-2.5 font-medium">{vm.name}</td>
                    <td className="px-4 py-2.5 text-slate-300">{vm.tenant}</td>
                    <td className="px-4 py-2.5 text-sky-300">
                      {hostNameById.get(vm.hostId) ?? vm.hostId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">
                      {vm.vcpu} vCPU · {vm.ramGb} GB · {vm.storageGb} GB
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button
                        disabled={busy}
                        onClick={() => runAction({ action: "MIGRATE", vmId: vm.id })}
                        className="inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        Migrate
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => runAction({ action: "TERMINATE", vmId: vm.id })}
                        className="inline-flex items-center gap-1 rounded bg-rose-950 hover:bg-rose-900 text-rose-200 px-2.5 py-1 text-xs border border-rose-800"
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
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-semibold">Tenant Invoices (Event-Sourced)</h2>
            <div className="space-y-2">
              {data.invoices.map((inv) => (
                <div
                  key={inv.tenant}
                  className="flex items-center justify-between rounded-lg bg-slate-950 border border-slate-800 px-3 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold">{inv.tenant}</div>
                    <div className="text-xs text-slate-400">
                      {inv.vcpuHours.toFixed(1)} vCPU·h · {inv.ramGbHours.toFixed(1)} GB·h ·{" "}
                      {inv.eventCount} events
                    </div>
                  </div>
                  <div className="text-base font-bold text-emerald-400">
                    ${inv.totalCost.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <h2 className="text-sm font-semibold">Append-Only Event Ledger</h2>
            <div className="max-h-72 overflow-y-auto space-y-1.5 text-xs font-mono">
              {[...data.events]
                .reverse()
                .slice(0, 25)
                .map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded bg-slate-950 border border-slate-800/80 px-2.5 py-2 flex items-start justify-between gap-2"
                  >
                    <span className="text-sky-300 shrink-0">[{ev.type}]</span>
                    <span className="text-slate-300 flex-1">{ev.detail}</span>
                    <span className="text-slate-500 shrink-0">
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