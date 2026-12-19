import { NextResponse } from "next/server";
import { chooseHost, LedgerEvent, PlacementPolicy, VirtualMachine } from "@/lib/nimbus";
import { getSnapshot, getStore, resetStore } from "@/lib/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rollParam = searchParams.get("roll");
  const roll = rollParam !== null ? Number(rollParam) : undefined;
  return NextResponse.json(getSnapshot(Number.isFinite(roll) ? roll : undefined));
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const roll = typeof body.roll === "number" ? body.roll : undefined;
    const store = getStore(roll);
    const now = Date.now();

    if (action === "RESET") {
      resetStore(typeof body.roll === "number" ? body.roll : store.variant.rollLastTwo);
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "POLICY") {
      const policy = body.policy as PlacementPolicy;
      if (!["BEST_FIT", "FIRST_FIT", "SPREAD"].includes(policy)) {
        return NextResponse.json({ error: "Invalid placement policy" }, { status: 400 });
      }
      store.policy = policy;
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "PROVISION") {
      const spec = {
        vcpu: Math.max(1, Number(body.vcpu) || 2),
        ramGb: Math.max(2, Number(body.ramGb) || 4),
        storageGb: Math.max(10, Number(body.storageGb) || 40),
      };
      const tenant = String(body.tenant || "acme-labs").trim();
      const name = String(body.name || `vm-${store.vms.length + 1}`).trim();
      const target = chooseHost(store.hosts, store.vms, spec, store.policy, store.variant.overcommitRatio);

      if (!target) {
        return NextResponse.json(
          { error: `No ONLINE host has enough capacity under ${store.policy}` },
          { status: 409 }
        );
      }

      const vm: VirtualMachine = {
        id: `vm-${Date.now().toString(36)}`,
        name,
        tenant,
        hostId: target.id,
        ...spec,
        state: "RUNNING",
        createdAt: now,
      };
      store.vms.push(vm);
      store.events.push({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: now,
        type: "PROVISION",
        tenant,
        vmId: vm.id,
        toHostId: target.id,
        ...spec,
        detail: `Provisioned ${vm.name} on ${target.name} (${store.policy})`,
      });
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "MIGRATE") {
      const vm = store.vms.find((v) => v.id === body.vmId && v.state === "RUNNING");
      if (!vm) return NextResponse.json({ error: "Running VM not found" }, { status: 404 });

      const dest =
        store.hosts.find((h) => h.id === body.targetHostId) ??
        chooseHost(store.hosts, store.vms, vm, store.policy, store.variant.overcommitRatio, vm.hostId);

      if (!dest || dest.id === vm.hostId || dest.status !== "ONLINE") {
        return NextResponse.json({ error: "No valid destination host available" }, { status: 409 });
      }

      const prevHostId = vm.hostId;
      vm.hostId = dest.id;
      store.events.push({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: now,
        type: "MIGRATE",
        tenant: vm.tenant,
        vmId: vm.id,
        fromHostId: prevHostId,
        toHostId: dest.id,
        vcpu: vm.vcpu,
        ramGb: vm.ramGb,
        storageGb: vm.storageGb,
        detail: `Migrated ${vm.name} from ${prevHostId} to ${dest.name}`,
      });
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "DRAIN") {
      const host = store.hosts.find((h) => h.id === body.hostId);
      if (!host) return NextResponse.json({ error: "Host not found" }, { status: 404 });

      host.status = "DRAINING";
      const running = store.vms.filter((v) => v.hostId === host.id && v.state === "RUNNING");
      const failed: string[] = [];

      for (const vm of running) {
        const dest = chooseHost(store.hosts, store.vms, vm, "SPREAD", store.variant.overcommitRatio, host.id);
        if (!dest) {
          failed.push(vm.name);
          continue;
        }
        const prev = vm.hostId;
        vm.hostId = dest.id;
        store.events.push({
          id: `evt-${Date.now().toString(36)}-${vm.id}`,
          timestamp: now,
          type: "MIGRATE",
          tenant: vm.tenant,
          vmId: vm.id,
          fromHostId: prev,
          toHostId: dest.id,
          vcpu: vm.vcpu,
          ramGb: vm.ramGb,
          storageGb: vm.storageGb,
          detail: `Drained ${vm.name} to ${dest.name}`,
        });
      }

      if (failed.length > 0) {
        store.events.push({
          id: `evt-${Date.now().toString(36)}-fail`,
          timestamp: now,
          type: "DRAIN_FAILED",
          tenant: "system",
          fromHostId: host.id,
          vcpu: 0,
          ramGb: 0,
          storageGb: 0,
          detail: `Host ${host.name} drain incomplete; could not fit: ${failed.join(", ")}`,
        });
        return NextResponse.json(
          { ok: false, error: `Drain incomplete: couldn't fit ${failed.join(", ")}`, snapshot: getSnapshot() },
          { status: 409 }
        );
      }

      host.status = "ONLINE";
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "TERMINATE") {
      const vm = store.vms.find((v) => v.id === body.vmId && v.state === "RUNNING");
      if (!vm) return NextResponse.json({ error: "Running VM not found" }, { status: 404 });

      vm.state = "TERMINATED";
      vm.terminatedAt = now;
      store.events.push({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: now,
        type: "TERMINATE",
        tenant: vm.tenant,
        vmId: vm.id,
        fromHostId: vm.hostId,
        vcpu: vm.vcpu,
        ramGb: vm.ramGb,
        storageGb: vm.storageGb,
        detail: `Terminated ${vm.name}`,
      });
      return NextResponse.json({ ok: true, snapshot: getSnapshot() });
    }

    if (action === "BURST_SIM") {
      const burstSpecs = [
        { name: "burst-web-a", tenant: "acme-labs", vcpu: 4, ramGb: 8, storageGb: 40 },
        { name: "burst-api-b", tenant: "fin-core", vcpu: 4, ramGb: 8, storageGb: 40 },
      ];
      let placed = 0;
      for (const spec of burstSpecs) {
        const dest = chooseHost(store.hosts, store.vms, spec, store.policy, store.variant.overcommitRatio);
        if (!dest) continue;
        const vm: VirtualMachine = {
          id: `vm-${Date.now().toString(36)}-${placed}`,
          name: spec.name,
          tenant: spec.tenant,
          hostId: dest.id,
          vcpu: spec.vcpu,
          ramGb: spec.ramGb,
          storageGb: spec.storageGb,
          state: "RUNNING",
          createdAt: now - 3_600_000 * 2,
        };
        store.vms.push(vm);
        const evt: LedgerEvent = {
          id: `evt-${Date.now().toString(36)}-${placed}`,
          timestamp: vm.createdAt,
          type: "PROVISION",
          tenant: vm.tenant,
          vmId: vm.id,
          toHostId: dest.id,
          vcpu: vm.vcpu,
          ramGb: vm.ramGb,
          storageGb: vm.storageGb,
          detail: `Burst auto-scale placed ${vm.name} on ${dest.name}`,
        };
        store.events.push(evt);
        placed++;
      }
      return NextResponse.json({ ok: true, placed, snapshot: getSnapshot() });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}