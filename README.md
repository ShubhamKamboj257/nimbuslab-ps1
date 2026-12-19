# NimbusLab (PS1) — Mini IaaS Cluster Console

A Next.js App Router control plane for simulating VM placement, host lifecycle management, event-sourced billing, and 24-hour burst workloads.

- **Live Console:** https://nimbuslab-ps1.vercel.app
- **Health Endpoint:** https://nimbuslab-ps1.vercel.app/api/health
- **Problem Statement:** PS1 (Variant 25)
- **Authentication:** None required (publicly accessible for evaluation)

## Architecture Diagram & Work Pipeline

![Architecture Diagram](docs/architecture-diagram.png)

## Cloud Layers & Stack

| Layer | Service / Tech | Platform |
| :--- | :--- | :--- |
| **Frontend** | Next.js App Router, React, TypeScript, Tailwind CSS | Vercel |
| **Backend** | Next.js Route Handlers (`/api/cluster`, `/api/health`) | Vercel Serverless Functions |
| **Database & Storage** | Ephemeral in-memory state store (`globalThis` / RAM) with append-only event ledger | Serverless Runtime Memory |
| **CI/CD & Hosting** | GitHub (`main` branch auto-deploy) | Vercel |

## Key Features
- **Placement Policies:** `FIRST_FIT`, `BEST_FIT`, and `SPREAD` scheduling with CPU/RAM overcommit checks.
- **VM & Host Lifecycle:** Provision, migrate, drain, and terminate VMs across cluster nodes.
- **Event-Sourced Billing:** 24-hour burst simulator with dynamic tenant invoice derivation from an immutable audit ledger.
- **Liveness Probe:** `/api/health` returning live status, `roll_no`, `problem`, `commit` SHA, and `timestamp`.

## Local Development

```bash
npm install
npm run dev