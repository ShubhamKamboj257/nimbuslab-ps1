export interface VariantConfig {
  rollLastTwo: number;
  hostCount: number;
  cpuPerHost: number;
  ramGbPerHost: number;
  storageGbPerHost: number;
  overcommitRatio: number;
  rates: {
    vcpuPerHour: number;
    ramGbPerHour: number;
    storageGbPerHour: number;
  };
}

export function getVariant(rollLastTwo = 0): VariantConfig {
  const safe = ((rollLastTwo % 100) + 100) % 100;
  return {
    rollLastTwo: safe,
    hostCount: 3 + (safe % 2), // 3 or 4 simulated hosts
    cpuPerHost: 16 + (safe % 3) * 8, // 16, 24, or 32 vCPUs
    ramGbPerHost: 64 + (safe % 4) * 32, // 64–160 GB
    storageGbPerHost: 500,
    overcommitRatio: 1.5,
    rates: {
      vcpuPerHour: 0.05,
      ramGbPerHour: 0.01,
      storageGbPerHour: 0.002,
    },
  };
}