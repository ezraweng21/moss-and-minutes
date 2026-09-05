export type WorldQualityMode = 'auto' | 'high' | 'battery';

export type WorldPerformanceEnvironment = {
  deviceMemory?: number;
  hardwareConcurrency?: number;
  mobile: boolean;
  pixelRatio: number;
  reducedMotion: boolean;
  saveData?: boolean;
};

export type WorldPerformanceProfile = {
  actorUpdateStride: number;
  chunkBuildStride: number;
  detailRadiusScale: number;
  ecologyScale: number;
  initialChunkCount: number;
  labelFrameStride: number;
  labels: boolean;
  maxDpr: number;
  minDpr: number;
  particleScale: number;
  particleUpdateStride: number;
  resolved: 'high' | 'balanced' | 'battery';
  targetFps: number;
  terrainSegments: number;
};

export const WORLD_QUALITY_STORAGE_KEY = 'moss-minutes-world-quality-v1';

export const WORLD_QUALITY_OPTIONS: ReadonlyArray<{
  description: string;
  label: string;
  value: WorldQualityMode;
}> = [
  {
    value: 'auto',
    label: 'Auto',
    description: 'Balances detail and smoothness for this device.',
  },
  {
    value: 'high',
    label: 'High',
    description: 'Sharper scenery, denser ecology, and fuller animation.',
  },
  {
    value: 'battery',
    label: 'Saver',
    description: 'Lighter scenery and fewer updates for cooler, longer use.',
  },
] as const;

export function normalizeWorldQualityMode(
  value: string | null | undefined,
): WorldQualityMode {
  return value === 'high' || value === 'battery' ? value : 'auto';
}

function highProfile(mobile: boolean): WorldPerformanceProfile {
  return {
    actorUpdateStride: 1,
    chunkBuildStride: 1,
    detailRadiusScale: 1.08,
    ecologyScale: 1,
    initialChunkCount: 12,
    labelFrameStride: 1,
    labels: !mobile,
    maxDpr: mobile ? 1.2 : 1.5,
    minDpr: mobile ? 0.9 : 1,
    particleScale: 1,
    particleUpdateStride: 1,
    resolved: 'high',
    targetFps: mobile ? 30 : 60,
    terrainSegments: 17,
  };
}

function balancedProfile(mobile: boolean): WorldPerformanceProfile {
  return {
    actorUpdateStride: 1,
    chunkBuildStride: 3,
    detailRadiusScale: 0.88,
    ecologyScale: mobile ? 0.68 : 0.82,
    initialChunkCount: mobile ? 5 : 8,
    labelFrameStride: 2,
    labels: !mobile,
    maxDpr: mobile ? 0.95 : 1.2,
    minDpr: mobile ? 0.7 : 0.8,
    particleScale: mobile ? 0.5 : 0.72,
    particleUpdateStride: mobile ? 2 : 1,
    resolved: 'balanced',
    targetFps: 30,
    terrainSegments: mobile ? 11 : 13,
  };
}

function batteryProfile(mobile: boolean): WorldPerformanceProfile {
  return {
    actorUpdateStride: 2,
    chunkBuildStride: 6,
    detailRadiusScale: 0.65,
    ecologyScale: mobile ? 0.42 : 0.5,
    initialChunkCount: 4,
    labelFrameStride: 4,
    labels: false,
    maxDpr: mobile ? 0.72 : 0.85,
    minDpr: 0.6,
    particleScale: 0.25,
    particleUpdateStride: 3,
    resolved: 'battery',
    targetFps: 20,
    terrainSegments: 9,
  };
}

export function resolveWorldPerformanceProfile(
  mode: WorldQualityMode,
  environment: WorldPerformanceEnvironment,
): WorldPerformanceProfile {
  if (mode === 'high') return highProfile(environment.mobile);
  if (mode === 'battery') return batteryProfile(environment.mobile);

  const memoryConstrained =
    typeof environment.deviceMemory === 'number' &&
    environment.deviceMemory <= 4;
  const cpuConstrained =
    typeof environment.hardwareConcurrency === 'number' &&
    environment.hardwareConcurrency <= 4;
  const displayConstrained =
    environment.mobile && environment.pixelRatio >= 2.5;

  if (
    environment.reducedMotion ||
    environment.saveData ||
    memoryConstrained ||
    cpuConstrained ||
    displayConstrained
  ) {
    return batteryProfile(environment.mobile);
  }

  return environment.mobile ? balancedProfile(true) : balancedProfile(false);
}
