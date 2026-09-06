'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  CSS2DObject,
  CSS2DRenderer,
} from 'three/addons/renderers/CSS2DRenderer.js';
import { createNoise2D } from 'simplex-noise';

import {
  BIOME_ATLAS,
  BIOME_BY_ID,
  type BiomeId,
  type WorldConfig,
} from './world-config';
import {
  ALL_TOWN_BLUEPRINTS,
  LIVING_TOWNS,
  TOWN_EXPEDITIONS,
  TOWN_HOTSPOTS,
  type LivingTownVisualState,
} from './living-town';
import {
  TRANSIT_ROUTES,
  WILDLIFE,
  type DecorationPlacement,
  type SeasonId,
  type TransitId,
  type WeatherMemory,
} from './world-systems';
import {
  resolveWorldPerformanceProfile,
  type WorldQualityMode,
} from './world-performance';
import {
  planWorldChunkStream,
  worldToChunkCoordinate,
  type WorldChunkFocus,
} from './world-streaming';
import { lockOrbitRigToAnchor, setPipOrbitAnchor } from './orbit-camera';

export type PipActivity =
  | 'building'
  | 'exploring'
  | 'idle'
  | 'traveling'
  | 'walking-to-site';

type InfiniteWorldProps = {
  activeTransit: TransitId | null;
  builtCount: number;
  cofocusEnabled: boolean;
  completed: boolean;
  config: WorldConfig;
  decorations: DecorationPlacement[];
  foundSecrets: string[];
  livingTownVisualState?: LivingTownVisualState;
  onTransitComplete: () => void;
  onSecret: (secretId: string) => void;
  onWildlifeSighting: (id: string) => void;
  onNearbyResidentChange?: (residentId: string | null) => void;
  onPipActivityChange?: (activity: PipActivity) => void;
  onPipFollowBuildsChange: (enabled: boolean) => void;
  onPlayerLocationChange?: (payload: {
    biome: BiomeId;
    location: string;
    x: number;
    z: number;
  }) => void;
  photoMode: boolean;
  pipFollowsBuilds: boolean;
  progress: number;
  progressByBiome: Record<BiomeId, number>;
  qualityMode: WorldQualityMode;
  replayProgress: number | null;
  running: boolean;
  season: SeasonId;
  seed: string;
  townStages: Record<BiomeId, number>;
  transitNonce: number;
  weatherMemory: WeatherMemory;
};

type Palette = {
  bark: string;
  bloom: [string, string, string];
  fog: string;
  foliage: [string, string, string];
  grass: [string, string, string];
  rock: string;
  roof: string;
  sky: string;
  water: string;
};

type EcoDatum = {
  biome: BiomeId;
  colorIndex: number;
  cx: number;
  cz: number;
  id: string;
  renderRank: number;
  revealAt: number;
  rotation: number;
  scale: number;
  x: number;
  y: number;
  z: number;
};

type ChunkRecord = {
  cx: number;
  cz: number;
  flowers: EcoDatum[];
  group: THREE.Group;
  key: string;
  puddles: ClimateDatum[];
  rocks: EcoDatum[];
  snowPatches: ClimateDatum[];
  trees: EcoDatum[];
};

type BuildPiece = {
  basePosition: THREE.Vector3;
  baseScale: THREE.Vector3;
  biome: BiomeId | null;
  focus: THREE.Vector3;
  object: THREE.Object3D;
  progress: number;
  revealAt: number;
};

type BuildTarget = {
  effectPosition: THREE.Vector3;
  key: string;
  movePosition: THREE.Vector3;
};

type PipRig = {
  armLeft: THREE.Group;
  armRight: THREE.Group;
  carryBlock: THREE.Mesh;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  legLeft: THREE.Group;
  legRight: THREE.Group;
  root: THREE.Group;
  toolTip: THREE.Object3D;
};

type BoxCollider = {
  biome: BiomeId | null;
  maxX: number;
  maxY: number;
  maxZ: number;
  minX: number;
  minY: number;
  minZ: number;
  revealAt: number;
};

type HouseInterior = {
  baseY: number;
  centerX: number;
  centerZ: number;
  depth: number;
  name: string;
  roofs: THREE.Object3D[];
  width: number;
};

type DistrictInterior = {
  baseY: number;
  biome: BiomeId;
  centerX: number;
  centerZ: number;
  depth: number;
  name: string;
  revealAt: number;
  roofs: THREE.Object3D[];
  width: number;
};

type ClimateDatum = {
  biome: BiomeId;
  cx: number;
  cz: number;
  id: string;
  renderRank: number;
  rotation: number;
  scale: number;
  x: number;
  y: number;
  z: number;
};

type NpcRig = {
  biome: BiomeId;
  centerX: number;
  centerZ: number;
  id: string;
  label: HTMLDivElement;
  phase: number;
  root: THREE.Group;
  route: THREE.Vector3[];
  speed: number;
  unlockStage: number;
};

type WildlifeRig = {
  baseY: number;
  centerX: number;
  centerZ: number;
  definition: (typeof WILDLIFE)[number];
  flying: boolean;
  label: HTMLDivElement;
  phase: number;
  radius: number;
  root: THREE.Group;
  speed: number;
};

type TransitRuntime = {
  curve: THREE.CatmullRomCurve3;
  duration: number;
  id: TransitId;
  startedAt: number;
  vehicle: THREE.Group;
};

const CHUNK_SIZE = 24;
const FIXED_CHUNK_RADIUS = 9;
const MAP_HALF_EXTENT = CHUNK_SIZE * (FIXED_CHUNK_RADIUS + 0.38);
const MAX_TREES = 1400;
const MAX_FLOWERS = 2800;
const MAX_ROCKS = 900;
const MAX_SNOW_PATCHES = 300;
const MAX_PUDDLES = 160;
const TOWN_CENTER_X = 2;
const TOWN_CENTER_Z = -0.5;
const HERO_CENTER_X = 8.6;
const HERO_CENTER_Z = -0.35;
const DISTRICT_SCALE_X = 4.65;
const DISTRICT_SCALE_Z = 4.9;
const DAY_CYCLE_SECONDS = 480;
const MAX_LIVING_TOWN_PIECES = 256;
const MAX_LIVING_TOWN_LANDMARKS = 24;
const MAX_LIVING_TOWN_HOTSPOTS = 24;
const EMPTY_LIVING_TOWN_VISUAL_STATE: LivingTownVisualState = {
  projects: [],
  landmarkIds: [],
  visitedHotspotIds: [],
};

function districtWorldPosition(biome: BiomeId) {
  const district = BIOME_BY_ID[biome];
  return {
    x: (district.mapX - 50) * DISTRICT_SCALE_X,
    z: (district.mapY - 50) * DISTRICT_SCALE_Z,
  };
}

const PALETTES: Record<WorldConfig['biome'], Palette> = {
  meadow: {
    bark: '#6f4932',
    bloom: ['#f5cf62', '#e8899b', '#89a8d4'],
    fog: '#bcd8ce',
    foliage: ['#2f6f49', '#477f4e', '#6f9b58'],
    grass: ['#547f4f', '#6c9559', '#91ab69'],
    rock: '#72827c',
    roof: '#a7483b',
    sky: '#aed4ce',
    water: '#4e98a3',
  },
  alpine: {
    bark: '#665148',
    bloom: ['#eee3a2', '#beaad3', '#8eb6d0'],
    fog: '#d7e2e1',
    foliage: ['#315d50', '#477064', '#748b72'],
    grass: ['#657963', '#829078', '#a6aa91'],
    rock: '#818a89',
    roof: '#715d54',
    sky: '#bed4dc',
    water: '#5f94ac',
  },
  autumn: {
    bark: '#694332',
    bloom: ['#efbd54', '#c86450', '#a07eaa'],
    fog: '#dec9ad',
    foliage: ['#754532', '#9a5938', '#c18143'],
    grass: ['#727742', '#93874b', '#b99a57'],
    rock: '#807a70',
    roof: '#804134',
    sky: '#d9b995',
    water: '#5f8d8e',
  },
  coastal: {
    bark: '#6c4b39',
    bloom: ['#f1d985', '#ed9e9b', '#75b7cc'],
    fog: '#c2dfd9',
    foliage: ['#2d6d60', '#468673', '#78a978'],
    grass: ['#5d9474', '#79a77a', '#a4bb83'],
    rock: '#718789',
    roof: '#b35f49',
    sky: '#9dd5d4',
    water: '#369ba8',
  },
  moonlit: {
    bark: '#51453e',
    bloom: ['#e5d77c', '#b492c8', '#839fd0'],
    fog: '#304a57',
    foliage: ['#244c48', '#35625a', '#607f72'],
    grass: ['#3f6254', '#587867', '#718b76'],
    rock: '#68737a',
    roof: '#70444d',
    sky: '#1d3347',
    water: '#416f87',
  },
  coral: {
    bark: '#7b5546',
    bloom: ['#ff8ca0', '#ffcb73', '#83e1d4'],
    fog: '#9bd9d8',
    foliage: ['#197d72', '#29a58f', '#67cba6'],
    grass: ['#3eaa94', '#63c4a8', '#9ad8b5'],
    rock: '#6d8d92',
    roof: '#e37a8e',
    sky: '#85d8dd',
    water: '#168eaa',
  },
  volcanic: {
    bark: '#3a2927',
    bloom: ['#ff8a32', '#e94d27', '#ffc65a'],
    fog: '#533a3b',
    foliage: ['#443d35', '#66543d', '#9a6b3c'],
    grass: ['#493b35', '#5b473d', '#765340'],
    rock: '#40383a',
    roof: '#291f24',
    sky: '#8f5b55',
    water: '#d94a1f',
  },
  desert: {
    bark: '#73513a',
    bloom: ['#e7ad4d', '#d76e48', '#74a986'],
    fog: '#ddc59d',
    foliage: ['#4e704d', '#6f8957', '#98a564'],
    grass: ['#b18452', '#c69a5d', '#d8b674'],
    rock: '#aa7d52',
    roof: '#a65e38',
    sky: '#e8c78f',
    water: '#3d9ca4',
  },
  marsh: {
    bark: '#4d4538',
    bloom: ['#77e0a4', '#d9dc78', '#73c9d5'],
    fog: '#7ca69a',
    foliage: ['#235746', '#34745a', '#5f9168'],
    grass: ['#3c6b54', '#547e61', '#75946b'],
    rock: '#596d66',
    roof: '#5a6146',
    sky: '#7faea3',
    water: '#316e70',
  },
  crystal: {
    bark: '#49405a',
    bloom: ['#bb8cff', '#6fe0ef', '#f0a6ff'],
    fog: '#443f72',
    foliage: ['#334a6f', '#4d6290', '#6e78a8'],
    grass: ['#4a5478', '#62678b', '#7d78a2'],
    rock: '#6d6d91',
    roof: '#55437d',
    sky: '#2a315e',
    water: '#4b5fa4',
  },
};

const LIGHTING = {
  day: {
    hemi: '#fff7df',
    ground: '#587767',
    intensity: 2.25,
    sun: '#fff2d1',
    sunIntensity: 4.1,
  },
  golden: {
    hemi: '#ffe7bd',
    ground: '#5c7564',
    intensity: 2.05,
    sun: '#ffd18a',
    sunIntensity: 4.45,
  },
  twilight: {
    hemi: '#b8bbd6',
    ground: '#3e5b57',
    intensity: 1.45,
    sun: '#efad7d',
    sunIntensity: 2.5,
  },
  night: {
    hemi: '#7087aa',
    ground: '#263f42',
    intensity: 0.92,
    sun: '#a5bfdf',
    sunIntensity: 1.4,
  },
} as const;

function xmur3(value: string) {
  let hash = 1779033703 ^ value.length;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  return () => {
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    return (hash ^= hash >>> 16) >>> 0;
  };
}

function seededRandom(seed: string) {
  let state = xmur3(seed)();
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function hash01(seed: string, ...values: Array<string | number>) {
  return xmur3(`${seed}|${values.join('|')}`)() / 4294967295;
}

function smoothstep(edge0: number, edge1: number, value: number) {
  if (edge0 === edge1) return value >= edge1 ? 1 : 0;
  const amount = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

export function InfiniteWorld({
  activeTransit,
  cofocusEnabled,
  completed,
  config,
  decorations,
  foundSecrets,
  livingTownVisualState,
  onSecret,
  onNearbyResidentChange,
  onPipActivityChange,
  onPipFollowBuildsChange,
  onPlayerLocationChange,
  onTransitComplete,
  onWildlifeSighting,
  photoMode,
  pipFollowsBuilds,
  progress,
  progressByBiome,
  qualityMode,
  replayProgress,
  running,
  season,
  seed,
  townStages,
  transitNonce,
  weatherMemory,
}: InfiniteWorldProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const activeTransitRef = useRef(activeTransit);
  const cofocusEnabledRef = useRef(cofocusEnabled);
  const decorationsRef = useRef(decorations);
  const progressRef = useRef(progress);
  const progressByBiomeRef = useRef(progressByBiome);
  const replayProgressRef = useRef(replayProgress);
  const runningRef = useRef(running);
  const pipFollowsBuildsRef = useRef(pipFollowsBuilds);
  const townStagesRef = useRef(townStages);
  const completedRef = useRef(completed);
  const onSecretRef = useRef(onSecret);
  const onNearbyResidentChangeRef = useRef(onNearbyResidentChange);
  const onPipActivityChangeRef = useRef(onPipActivityChange);
  const onPlayerLocationChangeRef = useRef(onPlayerLocationChange);
  const onTransitCompleteRef = useRef(onTransitComplete);
  const onWildlifeSightingRef = useRef(onWildlifeSighting);
  const photoModeRef = useRef(photoMode);
  const transitNonceRef = useRef(transitNonce);
  const weatherMemoryRef = useRef(weatherMemory);
  const livingTownVisualStateRef = useRef(
    livingTownVisualState ?? EMPTY_LIVING_TOWN_VISUAL_STATE,
  );
  const wildlifeSightingSentRef = useRef(new Set<string>());
  const viewModeRef = useRef<'first' | 'third'>('third');
  const runModeRef = useRef(false);
  const dayCycleAutoRef = useRef(true);
  const [hoveredSecret, setHoveredSecret] = useState<string | null>(null);
  const [location, setLocation] = useState('Town green · ground level');
  const [mouseCaptured, setMouseCaptured] = useState(false);
  const [mouseLookFallback, setMouseLookFallback] = useState(false);
  const [motionReduced, setMotionReduced] = useState(false);
  const [runMode, setRunMode] = useState(false);
  const [dayCycleAuto, setDayCycleAuto] = useState(true);
  const [dayPhaseLabel, setDayPhaseLabel] = useState('Daylight');
  const [travelled, setTravelled] = useState(0);
  const [viewMode, setViewMode] = useState<'first' | 'third'>('third');

  useEffect(() => {
    activeTransitRef.current = activeTransit;
  }, [activeTransit]);
  useEffect(() => {
    cofocusEnabledRef.current = cofocusEnabled;
  }, [cofocusEnabled]);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);
  useEffect(() => {
    progressByBiomeRef.current = progressByBiome;
  }, [progressByBiome]);
  useEffect(() => {
    replayProgressRef.current = replayProgress;
  }, [replayProgress]);
  useEffect(() => {
    runningRef.current = running;
  }, [running]);
  useEffect(() => {
    pipFollowsBuildsRef.current = pipFollowsBuilds;
  }, [pipFollowsBuilds]);
  useEffect(() => {
    townStagesRef.current = townStages;
  }, [townStages]);
  useEffect(() => {
    completedRef.current = completed;
  }, [completed]);
  useEffect(() => {
    decorationsRef.current = decorations;
  }, [decorations]);
  useEffect(() => {
    onSecretRef.current = onSecret;
  }, [onSecret]);
  useEffect(() => {
    onNearbyResidentChangeRef.current = onNearbyResidentChange;
  }, [onNearbyResidentChange]);
  useEffect(() => {
    onPipActivityChangeRef.current = onPipActivityChange;
  }, [onPipActivityChange]);
  useEffect(() => {
    onPlayerLocationChangeRef.current = onPlayerLocationChange;
  }, [onPlayerLocationChange]);
  useEffect(() => {
    onTransitCompleteRef.current = onTransitComplete;
  }, [onTransitComplete]);
  useEffect(() => {
    onWildlifeSightingRef.current = onWildlifeSighting;
  }, [onWildlifeSighting]);
  useEffect(() => {
    photoModeRef.current = photoMode;
  }, [photoMode]);
  useEffect(() => {
    transitNonceRef.current = transitNonce;
  }, [transitNonce]);
  useEffect(() => {
    weatherMemoryRef.current = weatherMemory;
  }, [weatherMemory]);
  useEffect(() => {
    livingTownVisualStateRef.current =
      livingTownVisualState ?? EMPTY_LIVING_TOWN_VISUAL_STATE;
  }, [livingTownVisualState]);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);
  useEffect(() => {
    runModeRef.current = runMode;
  }, [runMode]);
  useEffect(() => {
    dayCycleAutoRef.current = dayCycleAuto;
  }, [dayCycleAuto]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const worldElement: HTMLDivElement = mount;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
    let reduceMotion = motionQuery.matches;
    let buildPieceSignature = '';
    let buildPieceTransitionFrames = 0;
    let instanceSignature = '';
    let instanceTransitionFrames = 0;
    const mobile =
      window.innerWidth < 760 ||
      (coarsePointerQuery.matches && window.innerWidth < 1100);
    const clientNavigator = navigator as Navigator & {
      connection?: { saveData?: boolean };
      deviceMemory?: number;
    };
    const performanceProfile = resolveWorldPerformanceProfile(qualityMode, {
      deviceMemory: clientNavigator.deviceMemory,
      hardwareConcurrency: navigator.hardwareConcurrency,
      mobile,
      pixelRatio: window.devicePixelRatio,
      reducedMotion: reduceMotion,
      saveData: clientNavigator.connection?.saveData,
    });
    worldElement.dataset.qualityMode = qualityMode;
    worldElement.dataset.qualityProfile = performanceProfile.resolved;
    worldElement.dataset.targetFps = String(performanceProfile.targetFps);
    worldElement.dataset.ecologyScale =
      performanceProfile.ecologyScale.toFixed(2);
    const applyMotionPreference = (reduced: boolean) => {
      reduceMotion = reduced;
      setMotionReduced(reduced);
      buildPieceTransitionFrames = 0;
      instanceTransitionFrames = 0;
      if (reduced) {
        dayCycleAutoRef.current = false;
        setDayCycleAuto(false);
      }
    };
    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      applyMotionPreference(event.matches);
    };
    motionQuery.addEventListener('change', onMotionPreferenceChange);
    const motionPreferenceTimer = window.setTimeout(() => {
      applyMotionPreference(motionQuery.matches);
    }, 0);
    if (reduceMotion) dayCycleAutoRef.current = false;
    const palette = PALETTES[config.biome];
    const light = LIGHTING[config.time];
    const rootSeed = `${seed}|continent-v4|${config.density}|${config.size}`;
    const noise = createNoise2D(seededRandom(`${rootSeed}|terrain`));
    const detailNoise = createNoise2D(seededRandom(`${rootSeed}|detail`));
    const moistureNoise = createNoise2D(seededRandom(`${rootSeed}|moisture`));

    const districts = BIOME_ATLAS.map((definition) => ({
      ...definition,
      ...districtWorldPosition(definition.id),
    }));
    const selectedDistrict = districtWorldPosition(config.biome);
    const meadowCenter = districtWorldPosition('meadow');
    const alpineCenter = districtWorldPosition('alpine');
    const autumnCenter = districtWorldPosition('autumn');
    const coastalCenter = districtWorldPosition('coastal');
    const coralCenter = districtWorldPosition('coral');
    const volcanicCenter = districtWorldPosition('volcanic');
    const marshCenter = districtWorldPosition('marsh');
    const crystalCenter = districtWorldPosition('crystal');
    const moonlitCenter = districtWorldPosition('moonlit');
    const mountainPeaks: Array<{
      biome: BiomeId;
      height: number;
      spread: number;
      x: number;
      z: number;
    }> = [
      {
        biome: 'alpine',
        height: 46,
        spread: 980,
        x: alpineCenter.x - 48,
        z: alpineCenter.z - 39,
      },
      {
        biome: 'alpine',
        height: 39,
        spread: 760,
        x: alpineCenter.x - 10,
        z: alpineCenter.z - 51,
      },
      {
        biome: 'alpine',
        height: 34,
        spread: 690,
        x: alpineCenter.x + 35,
        z: alpineCenter.z - 34,
      },
      {
        biome: 'alpine',
        height: 28,
        spread: 620,
        x: alpineCenter.x - 53,
        z: alpineCenter.z + 8,
      },
      {
        biome: 'volcanic',
        height: 38,
        spread: 840,
        x: volcanicCenter.x + 39,
        z: volcanicCenter.z - 34,
      },
      {
        biome: 'volcanic',
        height: 30,
        spread: 700,
        x: volcanicCenter.x - 42,
        z: volcanicCenter.z - 42,
      },
      {
        biome: 'crystal',
        height: 34,
        spread: 720,
        x: crystalCenter.x - 39,
        z: crystalCenter.z + 24,
      },
      {
        biome: 'crystal',
        height: 29,
        spread: 610,
        x: crystalCenter.x + 18,
        z: crystalCenter.z - 24,
      },
      {
        biome: 'moonlit',
        height: 27,
        spread: 720,
        x: moonlitCenter.x + 29,
        z: moonlitCenter.z - 39,
      },
      {
        biome: 'autumn',
        height: 19,
        spread: 820,
        x: autumnCenter.x - 34,
        z: autumnCenter.z - 21,
      },
    ];
    const ridgeChains: Array<{
      biome: BiomeId;
      ax: number;
      az: number;
      bx: number;
      bz: number;
      height: number;
      width: number;
    }> = [
      {
        biome: 'alpine',
        ax: alpineCenter.x - 75,
        az: alpineCenter.z - 42,
        bx: alpineCenter.x + 65,
        bz: alpineCenter.z - 29,
        height: 24,
        width: 17,
      },
      {
        biome: 'alpine',
        ax: alpineCenter.x - 61,
        az: alpineCenter.z - 5,
        bx: moonlitCenter.x + 16,
        bz: moonlitCenter.z - 28,
        height: 14,
        width: 14,
      },
      {
        biome: 'volcanic',
        ax: volcanicCenter.x - 66,
        az: volcanicCenter.z - 45,
        bx: volcanicCenter.x + 62,
        bz: volcanicCenter.z - 18,
        height: 19,
        width: 17,
      },
      {
        biome: 'crystal',
        ax: crystalCenter.x - 61,
        az: crystalCenter.z + 34,
        bx: crystalCenter.x + 23,
        bz: crystalCenter.z - 54,
        height: 18,
        width: 13,
      },
      {
        biome: 'moonlit',
        ax: moonlitCenter.x - 49,
        az: moonlitCenter.z - 35,
        bx: moonlitCenter.x + 64,
        bz: moonlitCenter.z - 13,
        height: 13,
        width: 16,
      },
      {
        biome: 'autumn',
        ax: autumnCenter.x - 66,
        az: autumnCenter.z - 28,
        bx: autumnCenter.x + 48,
        bz: autumnCenter.z - 42,
        height: 10,
        width: 24,
      },
    ];

    function distanceToSegment(
      x: number,
      z: number,
      ax: number,
      az: number,
      bx: number,
      bz: number,
    ) {
      const dx = bx - ax;
      const dz = bz - az;
      const lengthSquared = dx * dx + dz * dz;
      const amount =
        lengthSquared > 0
          ? THREE.MathUtils.clamp(
              ((x - ax) * dx + (z - az) * dz) / lengthSquared,
              0,
              1,
            )
          : 0;
      return Math.hypot(x - (ax + dx * amount), z - (az + dz * amount));
    }

    function nearestDistricts(x: number, z: number) {
      const boundaryWarpX = detailNoise(x * 0.006 + 91, z * 0.006 - 63) * 14;
      const boundaryWarpZ = detailNoise(x * 0.006 - 27, z * 0.006 + 39) * 14;
      let first = districts[0];
      let second = districts[0];
      let third = districts[0];
      let firstDistance = Number.POSITIVE_INFINITY;
      let secondDistance = Number.POSITIVE_INFINITY;
      let thirdDistance = Number.POSITIVE_INFINITY;
      for (const district of districts) {
        const distance = Math.hypot(
          x + boundaryWarpX - district.x,
          z + boundaryWarpZ - district.z,
        );
        if (distance < firstDistance) {
          third = second;
          thirdDistance = secondDistance;
          second = first;
          secondDistance = firstDistance;
          first = district;
          firstDistance = distance;
        } else if (distance < secondDistance) {
          third = second;
          thirdDistance = secondDistance;
          second = district;
          secondDistance = distance;
        } else if (distance < thirdDistance) {
          third = district;
          thirdDistance = distance;
        }
      }
      return [
        { district: first, distance: firstDistance },
        { district: second, distance: secondDistance },
        { district: third, distance: thirdDistance },
      ];
    }

    function terrainBiomeAt(x: number, z: number) {
      return nearestDistricts(x, z)[0].district.id;
    }

    function districtLevel(biome: BiomeId) {
      if (biome === 'alpine') return 7.2;
      if (biome === 'volcanic') return 5.8;
      if (biome === 'crystal') return 4.8;
      if (biome === 'coastal') return 1.35;
      if (biome === 'coral') return 0.48;
      if (biome === 'marsh') return 0.68;
      if (biome === 'desert') return 2.45;
      if (biome === 'moonlit') return 3.2;
      if (biome === 'autumn') return 2.1;
      return 1.55;
    }

    function rawBiomeHeight(
      biome: BiomeId,
      x: number,
      z: number,
      octave: number,
      ridge: number,
    ) {
      const center = districtWorldPosition(biome);
      const localX = x - center.x;
      const localZ = z - center.z;
      const localDistance = Math.hypot(localX, localZ);
      if (biome === 'alpine')
        return 5.4 + octave * 2.6 + Math.pow(ridge, 3.15) * 10.5;
      if (biome === 'volcanic') {
        const craterRim = Math.exp(-Math.pow(localDistance - 31, 2) / 54) * 18;
        const craterBowl = Math.exp(-(localDistance ** 2) / 330) * 10.5;
        const lavaRavine =
          Math.exp(-Math.pow(localX + Math.sin(localZ * 0.045) * 8, 2) / 22) *
          3.8;
        return 4.6 + octave * 1.9 + craterRim - craterBowl - lavaRavine;
      }
      if (biome === 'crystal') {
        const crystallineRidges =
          Math.pow(Math.max(0, ridge - 0.25), 2.05) * 16;
        const chasm =
          Math.exp(-Math.pow(localX + localZ * 0.34 - 8, 2) / 30) * 8.5;
        return 4.1 + octave * 1.9 + crystallineRidges - chasm;
      }
      if (biome === 'desert') {
        const dunes =
          Math.sin(
            (localX + localZ) * 0.085 + noise(x * 0.018, z * 0.018) * 3.4,
          ) * 1.5;
        const crossDunes = Math.sin(localX * 0.13 - localZ * 0.055) * 0.72;
        const mesaNoise = Math.max(
          0,
          detailNoise(x * 0.012 + 44, z * 0.012 - 19) - 0.53,
        );
        const mesa = smoothstep(0.02, 0.27, mesaNoise) * 10.5;
        return 2.1 + octave * 0.82 + dunes + crossDunes + mesa;
      }
      if (biome === 'marsh') {
        const channels = Math.exp(
          -Math.pow(localX - Math.sin(localZ * 0.045) * 13, 2) / 30,
        );
        const basin = Math.exp(
          -((localX + 14) ** 2 + (localZ - 8) ** 2) / 1150,
        );
        return 0.84 + octave * 0.32 - channels * 0.72 - basin * 0.46;
      }
      if (biome === 'coral') {
        const reefShelves = detailNoise(x * 0.028 + 21, z * 0.028 - 18);
        const shelf = 1 - smoothstep(25, 53, localDistance);
        const dropOff = smoothstep(43, 72, localDistance) * 4.2;
        return (
          -0.18 +
          shelf * (1.2 + Math.max(0, reefShelves + 0.18) * 1.4) -
          dropOff +
          octave * 0.18
        );
      }
      if (biome === 'coastal') {
        const islandChain = noise(x * 0.014 + 101, z * 0.014 - 83) * 1.2 + 0.28;
        const cliffBand =
          smoothstep(-12, 8, localZ) * (1 - smoothstep(24, 48, localZ));
        const cove =
          Math.exp(-Math.pow(localX - Math.sin(localZ * 0.04) * 15, 2) / 70) *
          2.8;
        const islets =
          Math.max(0, detailNoise(x * 0.035 - 7, z * 0.035 + 12) - 0.25) * 3.5;
        return (
          0.18 +
          Math.max(0, islandChain) * 1.75 +
          cliffBand * 5.8 +
          islets -
          cove
        );
      }
      if (biome === 'autumn') {
        const foothills =
          Math.sin(localX * 0.045) * 1.2 + Math.cos(localZ * 0.052) * 0.9;
        return 2 + octave * 1.45 + Math.max(0, ridge - 0.5) * 4.2 + foothills;
      }
      if (biome === 'moonlit') {
        const hollow = Math.exp(-(localDistance ** 2) / 520) * 3.2;
        return 3.2 + octave * 1.55 + Math.pow(ridge, 3.1) * 7.5 - hollow;
      }
      const river = Math.exp(
        -Math.pow(localX - Math.sin(localZ * 0.045) * 12, 2) / 26,
      );
      const lake = Math.exp(-((localX + 24) ** 2 + (localZ - 28) ** 2) / 390);
      const upperMeadow = smoothstep(20, 38, -localZ) * 2.4;
      return 1.65 + octave * 1.15 + upperMeadow - river * 1.75 - lake * 1.35;
    }

    function heightAt(x: number, z: number) {
      const warpX = noise(x * 0.0045 + 41, z * 0.0045 - 17) * 21;
      const warpZ = noise(x * 0.0045 - 29, z * 0.0045 + 53) * 21;
      const px = x + warpX;
      const pz = z + warpZ;
      const octave =
        noise(px * 0.009, pz * 0.009) * 1.25 +
        noise(px * 0.021 + 17, pz * 0.021 - 31) * 0.62 +
        noise(px * 0.047 - 7, pz * 0.047 + 11) * 0.28 +
        noise(px * 0.105 + 3, pz * 0.105 - 5) * 0.1;
      const ridge = 1 - Math.abs(noise(px * 0.0075 - 13, pz * 0.0075 + 23));
      const nearest = nearestDistricts(x, z).slice(0, 3);
      const weights = nearest.map(
        ({ distance }) => 1 / Math.pow(distance + 3.5, 1.72),
      );
      const totalWeight = weights.reduce((total, value) => total + value, 0);
      let rawHeight =
        nearest.reduce(
          (total, { district }, index) =>
            total +
            rawBiomeHeight(district.id, px, pz, octave, ridge) * weights[index],
          0,
        ) / totalWeight;
      for (const peak of mountainPeaks) {
        const nearestIndex = nearest.findIndex(
          ({ district }) => district.id === peak.biome,
        );
        if (nearestIndex < 0) continue;
        const regionAffinity = weights[nearestIndex] / totalWeight;
        const distanceSquared = (x - peak.x) ** 2 + (z - peak.z) ** 2;
        rawHeight +=
          Math.exp(-distanceSquared / peak.spread) *
          peak.height *
          Math.min(1, regionAffinity * 2.8);
      }
      for (const chain of ridgeChains) {
        const nearestIndex = nearest.findIndex(
          ({ district }) => district.id === chain.biome,
        );
        if (nearestIndex < 0) continue;
        const regionAffinity = weights[nearestIndex] / totalWeight;
        const distance = distanceToSegment(
          x,
          z,
          chain.ax,
          chain.az,
          chain.bx,
          chain.bz,
        );
        const ribbing = 0.72 + Math.pow(ridge, 2.4) * 0.48;
        rawHeight +=
          Math.exp(-(distance * distance) / (chain.width * chain.width)) *
          chain.height *
          ribbing *
          Math.min(1, regionAffinity * 2.5);
      }
      const townDistance = Math.hypot(x - TOWN_CENTER_X, z - TOWN_CENTER_Z);
      const townBlend = 1 - smoothstep(17, 28, townDistance);
      rawHeight = THREE.MathUtils.lerp(rawHeight, 1.55, townBlend * 0.94);
      for (const district of districts) {
        const signatureDistance = Math.hypot(x - district.x, z - district.z);
        const signatureBlend = 1 - smoothstep(10.5, 19.5, signatureDistance);
        rawHeight = THREE.MathUtils.lerp(
          rawHeight,
          districtLevel(district.id),
          signatureBlend * 0.97,
        );
      }
      const edgeDistance = Math.max(Math.abs(x), Math.abs(z));
      const edgeDrop = smoothstep(
        MAP_HALF_EXTENT - 24,
        MAP_HALF_EXTENT,
        edgeDistance,
      );
      return THREE.MathUtils.lerp(rawHeight, -4.8, edgeDrop);
    }

    function slopeAt(x: number, z: number) {
      const sample = 0.72;
      const dx = heightAt(x + sample, z) - heightAt(x - sample, z);
      const dz = heightAt(x, z + sample) - heightAt(x, z - sample);
      return Math.hypot(dx, dz) / (sample * 2);
    }

    function reservedBuildSite(x: number, z: number) {
      const inTownGreen = Math.hypot(x - TOWN_CENTER_X, z - TOWN_CENTER_Z) < 26;
      const inHeroHouse =
        Math.abs(x - HERO_CENTER_X) < 4.4 && Math.abs(z - HERO_CENTER_Z) < 3.9;
      const inSignatureDistrict = districts.some(
        (district) => Math.hypot(x - district.x, z - district.z) < 11.5,
      );
      const inDistrictResidence = districts.some(
        (district) =>
          Math.abs(x - district.x) < 4.2 &&
          Math.abs(z - (district.z - 14)) < 4.1,
      );
      return (
        inTownGreen || inHeroHouse || inSignatureDistrict || inDistrictResidence
      );
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.sky);
    scene.fog = new THREE.FogExp2(
      palette.fog,
      config.time === 'night' ? 0.0042 : 0.0028,
    );
    const daySky = new THREE.Color(palette.sky);
    const nightSky = new THREE.Color('#13213a');
    const goldenSky = new THREE.Color('#e9a878');
    const dayFog = new THREE.Color(palette.fog);
    const nightFog = new THREE.Color('#26384d');
    const goldenFog = new THREE.Color('#c68b72');
    const dayHemisphere = new THREE.Color(LIGHTING.day.hemi);
    const nightHemisphere = new THREE.Color(LIGHTING.night.hemi);
    const dayGroundLight = new THREE.Color(LIGHTING.day.ground);
    const nightGroundLight = new THREE.Color(LIGHTING.night.ground);
    const daySun = new THREE.Color(LIGHTING.day.sun);
    const goldenSun = new THREE.Color(LIGHTING.golden.sun);
    const nightSun = new THREE.Color(LIGHTING.night.sun);
    const dayWater = new THREE.Color(palette.water);
    const nightWater = new THREE.Color('#244d68');
    const skyColor = new THREE.Color();
    const fogColor = new THREE.Color();
    const lightColor = new THREE.Color();
    let solarPhase =
      config.time === 'night'
        ? 0.03
        : config.time === 'twilight'
          ? 0.22
          : config.time === 'golden'
            ? 0.66
            : 0.5;

    const baseCameraFov = config.camera === 'explore' ? 49 : 40;
    const camera = new THREE.PerspectiveCamera(baseCameraFov, 1, 0.1, 900);
    camera.position.set(
      selectedDistrict.x + (config.camera === 'explore' ? 20 : 28),
      districtLevel(config.biome) + (config.camera === 'explore' ? 12 : 22),
      selectedDistrict.z + (config.camera === 'explore' ? 26 : 36),
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: performanceProfile.resolved === 'high' && !mobile,
      powerPreference:
        performanceProfile.resolved === 'high'
          ? 'high-performance'
          : 'low-power',
      stencil: false,
    });
    let renderDpr = Math.min(
      window.devicePixelRatio,
      performanceProfile.maxDpr,
    );
    renderer.setPixelRatio(renderDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = config.time === 'night' ? 1.08 : 1.02;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      'aria-label',
      `A finite, explorable continent containing ten growing biome districts, currently centered on ${BIOME_BY_ID[config.biome].name}. Click the world, then use W A S D or arrow keys to walk Pip. In third person, Pip stays centered while either mouse button or the left and right bracket keys orbit around him; use the wheel or plus and minus keys to zoom; use Page Up and Page Down to tilt. On touch screens, drag to orbit and pinch to zoom. In first person, click the world to capture the mouse or drag as a fallback; bracket and Page Up or Page Down keys also look around; press Escape to release the mouse.`,
    );
    renderer.domElement.style.touchAction = 'none';
    mount.insertBefore(renderer.domElement, mount.firstChild);
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.domElement.setAttribute('aria-hidden', 'true');
    labelRenderer.domElement.style.position = 'absolute';
    labelRenderer.domElement.style.inset = '0';
    labelRenderer.domElement.style.pointerEvents = 'none';
    labelRenderer.domElement.style.zIndex = '8';
    mount.insertBefore(
      labelRenderer.domElement,
      renderer.domElement.nextSibling,
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reduceMotion;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 1.15;
    controls.cursorStyle = 'grab';
    controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
    controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
    controls.touches.ONE = THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    controls.minDistance = config.camera === 'explore' ? 6 : 10;
    controls.maxDistance = config.camera === 'explore' ? 105 : 145;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(
      selectedDistrict.x,
      districtLevel(config.biome) + 1.1,
      selectedDistrict.z,
    );
    renderer.domElement.dataset.cameraControls =
      'right-drag-orbit left-drag-orbit wheel-zoom touch-drag-pinch';
    renderer.domElement.dataset.cameraGesture = 'idle';
    renderer.domElement.dataset.cameraRevision = '0';
    renderer.domElement.dataset.qualityMode = qualityMode;
    renderer.domElement.dataset.qualityProfile = performanceProfile.resolved;
    renderer.domElement.dataset.targetFps = String(
      performanceProfile.targetFps,
    );
    renderer.domElement.dataset.renderDpr = renderDpr.toFixed(2);
    renderer.domElement.style.cursor = 'grab';
    const publishCameraState = () => {
      renderer.domElement.dataset.cameraAzimuth = controls
        .getAzimuthalAngle()
        .toFixed(4);
      renderer.domElement.dataset.cameraPolar = controls
        .getPolarAngle()
        .toFixed(4);
      renderer.domElement.dataset.cameraDistance = controls
        .getDistance()
        .toFixed(2);
      renderer.domElement.dataset.cameraRevision = String(
        Number(renderer.domElement.dataset.cameraRevision ?? '0') + 1,
      );
    };
    const onOrbitStart = () => {
      if (viewModeRef.current !== 'third') return;
      renderer.domElement.style.cursor = 'grabbing';
      renderer.domElement.dataset.cameraGesture = 'orbit';
    };
    const onOrbitEnd = () => {
      if (viewModeRef.current !== 'third') return;
      renderer.domElement.style.cursor = controls.cursorStyle;
      renderer.domElement.dataset.cameraGesture = 'idle';
      publishCameraState();
    };
    controls.addEventListener('start', onOrbitStart);
    controls.addEventListener('end', onOrbitEnd);
    const normalizeModifiedOrbit = (event: PointerEvent) => {
      if (
        viewModeRef.current !== 'third' ||
        (event.button !== 0 && event.button !== 2) ||
        (!event.shiftKey && !event.ctrlKey && !event.metaKey)
      )
        return;
      const button = event.button === 0 ? 'LEFT' : 'RIGHT';
      const original = controls.mouseButtons[button];
      // OrbitControls normally turns modifier + rotate into a disabled pan.
      // Temporarily invert its mapping so Shift-to-run never blocks orbiting.
      controls.mouseButtons[button] = THREE.MOUSE.PAN;
      queueMicrotask(() => {
        controls.mouseButtons[button] = original;
      });
    };
    renderer.domElement.addEventListener(
      'pointerdown',
      normalizeModifiedOrbit,
      { capture: true },
    );

    const hemisphere = new THREE.HemisphereLight(
      light.hemi,
      light.ground,
      light.intensity,
    );
    scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
    sun.position.set(-18, 26, 14);
    sun.castShadow = false;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = -38;
    sun.shadow.camera.right = 38;
    sun.shadow.camera.top = 38;
    sun.shadow.camera.bottom = -38;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 150;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = mobile ? 0.035 : 0.025;
    scene.add(sun, sun.target);

    function createMaterialKit(biomePalette: Palette) {
      return {
        bark: new THREE.MeshStandardMaterial({
          color: biomePalette.bark,
          roughness: 0.94,
        }),
        bloom: new THREE.MeshStandardMaterial({
          color: biomePalette.bloom[0],
          roughness: 0.78,
        }),
        cream: new THREE.MeshStandardMaterial({
          color: '#f0e6c9',
          roughness: 0.91,
        }),
        copper: new THREE.MeshStandardMaterial({
          color: '#9c623c',
          metalness: 0.42,
          roughness: 0.55,
        }),
        crystal: new THREE.MeshStandardMaterial({
          color: '#b7a7ef',
          emissive: '#725bd0',
          emissiveIntensity: 0.72,
          roughness: 0.24,
        }),
        darkWood: new THREE.MeshStandardMaterial({
          color: '#4d392d',
          roughness: 0.93,
        }),
        foliage: new THREE.MeshStandardMaterial({
          color: biomePalette.foliage[1],
          roughness: 0.96,
        }),
        foliageDark: new THREE.MeshStandardMaterial({
          color: biomePalette.foliage[0],
          roughness: 0.97,
        }),
        glass: new THREE.MeshPhysicalMaterial({
          color: '#bfe4dc',
          transparent: true,
          opacity: 0.38,
          roughness: 0.12,
          metalness: 0.02,
          clearcoat: 0.65,
          side: THREE.DoubleSide,
        }),
        gold: new THREE.MeshStandardMaterial({
          color: '#f0c45d',
          emissive: '#c88727',
          emissiveIntensity: 0.42,
          roughness: 0.68,
        }),
        green: new THREE.MeshStandardMaterial({
          color: '#436f43',
          roughness: 0.94,
        }),
        iron: new THREE.MeshStandardMaterial({
          color: '#4c5552',
          metalness: 0.42,
          roughness: 0.58,
        }),
        lava: new THREE.MeshStandardMaterial({
          color: '#ff5b1f',
          emissive: '#ff2d00',
          emissiveIntensity: 2.2,
          roughness: 0.38,
        }),
        pearl: new THREE.MeshPhysicalMaterial({
          color: '#f6e8dd',
          iridescence: 0.62,
          iridescenceIOR: 1.28,
          roughness: 0.22,
        }),
        pumpkin: new THREE.MeshStandardMaterial({
          color: '#c96d2d',
          roughness: 0.86,
        }),
        red: new THREE.MeshStandardMaterial({
          color: biomePalette.roof,
          roughness: 0.88,
        }),
        rock: new THREE.MeshStandardMaterial({
          color: biomePalette.rock,
          roughness: 1,
        }),
        sand: new THREE.MeshStandardMaterial({
          color: '#cfbd89',
          roughness: 1,
        }),
        slate: new THREE.MeshStandardMaterial({
          color: '#4d5d60',
          roughness: 0.92,
        }),
        snow: new THREE.MeshStandardMaterial({
          color: '#eef3ef',
          roughness: 0.94,
        }),
        skin: new THREE.MeshStandardMaterial({
          color: '#8b5a43',
          roughness: 0.91,
        }),
        soil: new THREE.MeshStandardMaterial({
          color: '#5a4735',
          roughness: 1,
        }),
        white: new THREE.MeshStandardMaterial({
          color: '#f8f1dc',
          roughness: 0.88,
        }),
        teal: new THREE.MeshStandardMaterial({
          color: biomePalette.water,
          roughness: 0.86,
        }),
        violet: new THREE.MeshStandardMaterial({
          color: '#4d426c',
          roughness: 0.86,
        }),
        window: new THREE.MeshStandardMaterial({
          color: '#91c9d8',
          emissive: '#62a3b3',
          emissiveIntensity: 0.28,
          roughness: 0.28,
        }),
      };
    }
    type MaterialKit = ReturnType<typeof createMaterialKit>;
    const materialKits = Object.fromEntries(
      BIOME_ATLAS.map(({ id }) => [id, createMaterialKit(PALETTES[id])]),
    ) as Record<BiomeId, MaterialKit>;
    const materials = materialKits.meadow;
    const terrainColorSets = Object.fromEntries(
      BIOME_ATLAS.map(({ id }) => [
        id,
        {
          a: new THREE.Color(PALETTES[id].grass[0]),
          b: new THREE.Color(PALETTES[id].grass[1]),
          c: new THREE.Color(PALETTES[id].grass[2]),
        },
      ]),
    ) as Record<BiomeId, { a: THREE.Color; b: THREE.Color; c: THREE.Color }>;
    const terrainMapColors = Object.fromEntries(
      BIOME_ATLAS.map(({ id, mapColor }) => [id, new THREE.Color(mapColor)]),
    ) as Record<BiomeId, THREE.Color>;
    const terrainRockColors = Object.fromEntries(
      BIOME_ATLAS.map(({ id }) => [id, new THREE.Color(PALETTES[id].rock)]),
    ) as Record<BiomeId, THREE.Color>;

    function mesh(
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      position: [number, number, number],
      castShadow = true,
    ) {
      const object = new THREE.Mesh(geometry, material);
      object.position.set(...position);
      object.castShadow = castShadow;
      object.receiveShadow = true;
      return object;
    }

    const waterMaterial = new THREE.MeshPhysicalMaterial({
      color: '#2f91a5',
      transparent: true,
      opacity: config.time === 'night' ? 0.62 : 0.72,
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: 0.35,
    });
    const water = mesh(
      new THREE.PlaneGeometry(540, 540),
      waterMaterial,
      [0, -0.08, 0],
      false,
    );
    water.rotation.x = -Math.PI / 2;
    water.receiveShadow = true;
    scene.add(water);

    const borderMaterials = Object.fromEntries(
      BIOME_ATLAS.map((biome) => [
        biome.id,
        new THREE.MeshStandardMaterial({
          color: biome.mapColor,
          emissive: biome.mapColor,
          emissiveIntensity: 0.14,
          roughness: 0.78,
        }),
      ]),
    ) as Record<BiomeId, THREE.MeshStandardMaterial>;
    const boundaryPositions: number[] = [];
    const boundaryColors: number[] = [];
    const selectedBoundaryPositions: number[] = [];
    const boundaryMarkers = new THREE.Group();
    let boundaryCount = 0;
    const boundaryStep = 9.5;

    function recordBoundary(
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      leftBiome: BiomeId,
      rightBiome: BiomeId,
    ) {
      const y1 = Math.max(0.14, heightAt(x1, z1) + 0.18);
      const y2 = Math.max(0.14, heightAt(x2, z2) + 0.18);
      boundaryPositions.push(x1, y1, z1, x2, y2, z2);
      const leftColor = new THREE.Color(BIOME_BY_ID[leftBiome].mapColor);
      const rightColor = new THREE.Color(BIOME_BY_ID[rightBiome].mapColor);
      boundaryColors.push(
        leftColor.r,
        leftColor.g,
        leftColor.b,
        rightColor.r,
        rightColor.g,
        rightColor.b,
      );
      if (leftBiome === config.biome || rightBiome === config.biome) {
        selectedBoundaryPositions.push(x1, y1 + 0.035, z1, x2, y2 + 0.035, z2);
      }
      if (boundaryCount % 4 === 0) {
        const markerX = (x1 + x2) / 2;
        const markerZ = (z1 + z2) / 2;
        const markerY = Math.max(0.14, heightAt(markerX, markerZ));
        const marker = new THREE.Group();
        marker.position.set(markerX, markerY, markerZ);
        marker.add(
          mesh(
            new THREE.CylinderGeometry(0.07, 0.1, 0.86, 7),
            borderMaterials[leftBiome],
            [-0.1, 0.43, 0],
            false,
          ),
        );
        marker.add(
          mesh(
            new THREE.CylinderGeometry(0.07, 0.1, 0.86, 7),
            borderMaterials[rightBiome],
            [0.1, 0.43, 0],
            false,
          ),
        );
        marker.add(
          mesh(
            new THREE.SphereGeometry(0.14, 8, 6),
            leftBiome === config.biome || rightBiome === config.biome
              ? materials.gold
              : materials.white,
            [0, 0.92, 0],
            false,
          ),
        );
        boundaryMarkers.add(marker);
      }
      boundaryCount += 1;
    }

    for (
      let z = -MAP_HALF_EXTENT + boundaryStep;
      z < MAP_HALF_EXTENT - boundaryStep;
      z += boundaryStep
    ) {
      for (
        let x = -MAP_HALF_EXTENT + boundaryStep;
        x < MAP_HALF_EXTENT - boundaryStep;
        x += boundaryStep
      ) {
        const currentBiome = terrainBiomeAt(x, z);
        const eastBiome = terrainBiomeAt(x + boundaryStep, z);
        const southBiome = terrainBiomeAt(x, z + boundaryStep);
        if (currentBiome !== eastBiome)
          recordBoundary(
            x + boundaryStep / 2,
            z - boundaryStep / 2,
            x + boundaryStep / 2,
            z + boundaryStep / 2,
            currentBiome,
            eastBiome,
          );
        if (currentBiome !== southBiome)
          recordBoundary(
            x - boundaryStep / 2,
            z + boundaryStep / 2,
            x + boundaryStep / 2,
            z + boundaryStep / 2,
            currentBiome,
            southBiome,
          );
      }
    }
    const boundaryGeometry = new THREE.BufferGeometry();
    boundaryGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(boundaryPositions, 3),
    );
    boundaryGeometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(boundaryColors, 3),
    );
    const territoryBorders = new THREE.LineSegments(
      boundaryGeometry,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }),
    );
    territoryBorders.renderOrder = 5;
    scene.add(territoryBorders, boundaryMarkers);
    if (selectedBoundaryPositions.length > 0) {
      const selectedGeometry = new THREE.BufferGeometry();
      selectedGeometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(selectedBoundaryPositions, 3),
      );
      const selectedBorders = new THREE.LineSegments(
        selectedGeometry,
        new THREE.LineBasicMaterial({
          color: '#fff2a8',
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
        }),
      );
      selectedBorders.renderOrder = 6;
      scene.add(selectedBorders);
    }

    const districtLabels: Array<{
      biome: BiomeId;
      element: HTMLDivElement;
      object: CSS2DObject;
      x: number;
      z: number;
    }> = [];
    districts.forEach((district, index) => {
      const angle = (index / districts.length) * Math.PI * 2 + 0.32;
      const signX = district.x + Math.cos(angle) * 14.5;
      const signZ = district.z + Math.sin(angle) * 12.5;
      const signY = landmarkGround(signX, signZ);
      const sign = new THREE.Group();
      sign.position.set(signX, signY, signZ);
      sign.add(
        mesh(
          new THREE.CylinderGeometry(0.055, 0.085, 1.65, 7),
          materials.darkWood,
          [-0.62, 0.82, 0],
          false,
        ),
      );
      sign.add(
        mesh(
          new THREE.CylinderGeometry(0.055, 0.085, 1.65, 7),
          materials.darkWood,
          [0.62, 0.82, 0],
          false,
        ),
      );
      sign.add(
        mesh(
          new THREE.BoxGeometry(1.68, 0.64, 0.12),
          borderMaterials[district.id],
          [0, 1.38, 0],
          false,
        ),
      );
      sign.add(
        mesh(
          new THREE.BoxGeometry(1.9, 0.08, 0.18),
          district.id === config.biome ? materials.gold : materials.white,
          [0, 1.73, 0],
          false,
        ),
      );
      scene.add(sign);

      const label = document.createElement('div');
      label.style.cssText = [
        'max-width:210px',
        'border-radius:12px',
        `border:2px solid ${district.id === config.biome ? '#fff2a8' : district.mapColor}`,
        'background:rgba(27,46,42,.88)',
        'box-shadow:0 8px 22px rgba(16,31,28,.24)',
        'color:#fffdf4',
        'padding:7px 10px',
        'text-align:center',
        'font:700 10px/1.25 system-ui,sans-serif',
        'letter-spacing:.035em',
        'transform:translateY(-8px)',
        reduceMotion
          ? 'transition:none'
          : 'transition:opacity 180ms ease,transform 180ms ease',
        'opacity:0',
        'white-space:normal',
      ].join(';');
      const title = document.createElement('strong');
      title.style.display = 'block';
      title.style.fontSize = '11px';
      title.textContent = `${district.icon} ${district.name}`;
      const detail = document.createElement('span');
      detail.style.display = 'block';
      detail.style.marginTop = '3px';
      detail.style.color = '#d8e5d7';
      detail.style.fontSize = '8px';
      detail.style.fontWeight = '600';
      detail.textContent = district.signature;
      label.insertAdjacentElement('beforeend', title);
      label.insertAdjacentElement('beforeend', detail);
      const labelObject = new CSS2DObject(label);
      labelObject.position.set(signX, signY + 2.02, signZ);
      scene.add(labelObject);
      districtLabels.push({
        biome: district.id,
        element: label,
        object: labelObject,
        x: signX,
        z: signZ,
      });
    });

    const maxTreeInstances = Math.max(
      180,
      Math.round((mobile ? 620 : MAX_TREES) * performanceProfile.ecologyScale),
    );
    const maxFlowerInstances = Math.max(
      280,
      Math.round(
        (mobile ? 1100 : MAX_FLOWERS) * performanceProfile.ecologyScale,
      ),
    );
    const maxRockInstances = Math.max(
      120,
      Math.round((mobile ? 380 : MAX_ROCKS) * performanceProfile.ecologyScale),
    );
    const maxSnowPatchInstances = Math.max(
      36,
      Math.round(
        (mobile ? 120 : MAX_SNOW_PATCHES) * performanceProfile.ecologyScale,
      ),
    );
    const maxPuddleInstances = Math.max(
      24,
      Math.round((mobile ? 64 : MAX_PUDDLES) * performanceProfile.ecologyScale),
    );

    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.14, 1, 7),
      materials.bark,
      maxTreeInstances,
    );
    const crownLowerMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.64, 1.25, 8),
      materials.foliageDark,
      maxTreeInstances,
    );
    const crownUpperMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.48, 1.05, 8),
      materials.foliage,
      maxTreeInstances,
    );
    const rockMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.32, 0),
      materials.rock,
      maxRockInstances,
    );
    const stemMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.014, 0.018, 0.28, 5),
      materials.green,
      maxFlowerInstances,
    );
    const bloomMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.075, 0),
      materials.bloom,
      maxFlowerInstances,
    );
    [
      trunkMesh,
      crownLowerMesh,
      crownUpperMesh,
      rockMesh,
      stemMesh,
      bloomMesh,
    ].forEach((object) => {
      object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      object.frustumCulled = false;
      object.receiveShadow = true;
      scene.add(object);
    });
    trunkMesh.castShadow = true;
    crownLowerMesh.castShadow = true;
    crownUpperMesh.castShadow = true;

    const snowGeometry = new THREE.CircleGeometry(1, 12);
    snowGeometry.rotateX(-Math.PI / 2);
    const puddleGeometry = new THREE.CircleGeometry(1, 14);
    puddleGeometry.rotateX(-Math.PI / 2);
    const snowMaterial = new THREE.MeshStandardMaterial({
      color: '#f1f5ef',
      roughness: 0.92,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const puddleMaterial = new THREE.MeshPhysicalMaterial({
      color: '#477f88',
      clearcoat: 0.9,
      metalness: 0.08,
      opacity: 0.58,
      roughness: 0.08,
      transparent: true,
      depthWrite: false,
    });
    const snowPatchMesh = new THREE.InstancedMesh(
      snowGeometry,
      snowMaterial,
      maxSnowPatchInstances,
    );
    const puddleMesh = new THREE.InstancedMesh(
      puddleGeometry,
      puddleMaterial,
      maxPuddleInstances,
    );
    snowPatchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    puddleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    snowPatchMesh.frustumCulled = false;
    puddleMesh.frustumCulled = false;
    snowPatchMesh.renderOrder = 3;
    puddleMesh.renderOrder = 4;
    scene.add(snowPatchMesh, puddleMesh);

    const chunks = new Map<string, ChunkRecord>();
    const chunkQueue: Array<[number, number]> = [];
    let activeTrees: EcoDatum[] = [];
    let activeFlowers: EcoDatum[] = [];
    let activeRocks: EcoDatum[] = [];
    let activeSnowPatches: ClimateDatum[] = [];
    let activePuddles: ClimateDatum[] = [];
    let ecologyDirty = true;
    let loadedChunkRevision = 0;
    let appliedEcologyRevision = -1;
    let lastEcologyRebuildAt = 0;
    const terrainMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.97,
    });
    const coarseTerrainSize = CHUNK_SIZE * (FIXED_CHUNK_RADIUS * 2 + 1);
    const coarseTerrainSegments =
      performanceProfile.resolved === 'battery'
        ? FIXED_CHUNK_RADIUS * 2 + 1
        : (FIXED_CHUNK_RADIUS * 2 + 1) * 2;
    const coarseTerrainGeometry = new THREE.PlaneGeometry(
      coarseTerrainSize,
      coarseTerrainSize,
      coarseTerrainSegments,
      coarseTerrainSegments,
    );
    coarseTerrainGeometry.rotateX(-Math.PI / 2);
    const coarseTerrainPositions = coarseTerrainGeometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const coarseTerrainColors = new Float32Array(
      coarseTerrainPositions.count * 3,
    );
    const coarseTerrainColor = new THREE.Color();
    const coarseSand = new THREE.Color('#c6b77e');
    const coarseReefSand = new THREE.Color('#d8c89b');
    for (let index = 0; index < coarseTerrainPositions.count; index += 1) {
      const worldX = coarseTerrainPositions.getX(index);
      const worldZ = coarseTerrainPositions.getZ(index);
      const height = heightAt(worldX, worldZ);
      const terrainBiome = terrainBiomeAt(worldX, worldZ);
      coarseTerrainPositions.setY(index, height - 0.22);
      if (height < 0.14)
        coarseTerrainColor.copy(
          terrainBiome === 'coral' ? coarseReefSand : coarseSand,
        );
      else if (height > 26)
        coarseTerrainColor.copy(terrainRockColors[terrainBiome]);
      else coarseTerrainColor.copy(terrainColorSets[terrainBiome].b);
      coarseTerrainColors[index * 3] = coarseTerrainColor.r;
      coarseTerrainColors[index * 3 + 1] = coarseTerrainColor.g;
      coarseTerrainColors[index * 3 + 2] = coarseTerrainColor.b;
    }
    coarseTerrainPositions.needsUpdate = true;
    coarseTerrainGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(coarseTerrainColors, 3),
    );
    coarseTerrainGeometry.computeVertexNormals();
    coarseTerrainGeometry.computeBoundingSphere();
    const coarseTerrainMaterial = new THREE.MeshStandardMaterial({
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
      roughness: 0.99,
      vertexColors: true,
    });
    const coarseTerrain = new THREE.Mesh(
      coarseTerrainGeometry,
      coarseTerrainMaterial,
    );
    coarseTerrain.renderOrder = -5;
    coarseTerrain.receiveShadow = false;
    scene.add(coarseTerrain);

    function chunkKey(cx: number, cz: number) {
      return `${cx},${cz}`;
    }

    function makeChunk(cx: number, cz: number) {
      const key = chunkKey(cx, cz);
      if (chunks.has(key)) return;
      const geometry = new THREE.PlaneGeometry(
        CHUNK_SIZE,
        CHUNK_SIZE,
        performanceProfile.terrainSegments,
        performanceProfile.terrainSegments,
      );
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const normals = new Float32Array(positions.count * 3);
      const colors = new Float32Array(positions.count * 3);
      const snow = new THREE.Color('#e7ebe4');
      const sand = new THREE.Color('#c6b77e');
      const lavaStone = new THREE.Color('#3a2b2b');
      const reefSand = new THREE.Color('#d8c89b');
      const crystalStone = new THREE.Color('#655d91');
      const exposedRock = new THREE.Color('#626a68');
      const wetLowland = new THREE.Color('#314f45');
      const dryHeat = new THREE.Color('#b98752');
      const springFresh = new THREE.Color('#73a65b');
      const autumnCopper = new THREE.Color('#a76a3f');
      const winterGround = new THREE.Color('#a8b2a5');
      const color = new THREE.Color();
      const borderTint = new THREE.Color();
      const normal = new THREE.Vector3();
      const sample = 0.62;
      for (let index = 0; index < positions.count; index += 1) {
        const localX = positions.getX(index);
        const localZ = positions.getZ(index);
        const worldX = cx * CHUNK_SIZE + localX;
        const worldZ = cz * CHUNK_SIZE + localZ;
        const height = heightAt(worldX, worldZ);
        positions.setY(index, height);
        const dx =
          heightAt(worldX + sample, worldZ) - heightAt(worldX - sample, worldZ);
        const dz =
          heightAt(worldX, worldZ + sample) - heightAt(worldX, worldZ - sample);
        normal.set(-dx, sample * 2, -dz).normalize();
        normals[index * 3] = normal.x;
        normals[index * 3 + 1] = normal.y;
        normals[index * 3 + 2] = normal.z;
        const moisture =
          moistureNoise(worldX * 0.045 + 30, worldZ * 0.045 - 50) * 0.5 + 0.5;
        const nearestTerrain = nearestDistricts(worldX, worldZ);
        const terrainBiome = nearestTerrain[0].district.id;
        const terrainColors = terrainColorSets[terrainBiome];
        const steepness = Math.hypot(dx, dz) / (sample * 2);
        if (height < 0.14)
          color.copy(terrainBiome === 'coral' ? reefSand : sand);
        else if (
          (terrainBiome === 'alpine' &&
            height > (season === 'winter' ? 8 : 23)) ||
          (season === 'winter' && height > 15)
        )
          color.copy(snow);
        else if (steepness > 0.76 || (height > 26 && terrainBiome !== 'desert'))
          color.copy(exposedRock).lerp(terrainRockColors[terrainBiome], 0.48);
        else if (terrainBiome === 'volcanic')
          color.copy(lavaStone).lerp(terrainColors.b, moisture * 0.18);
        else if (terrainBiome === 'crystal' && height > 2.6)
          color.copy(crystalStone).lerp(terrainColors.c, 0.24);
        else
          color.copy(
            moisture > 0.62
              ? terrainColors.a
              : moisture < 0.31
                ? terrainColors.c
                : terrainColors.b,
          );
        if (
          height > 0.12 &&
          (terrainBiome === 'marsh' || moisture > 0.78) &&
          height < 2.1
        )
          color.lerp(wetLowland, 0.28);
        if (season === 'spring' && height > 0.12)
          color.lerp(
            springFresh,
            terrainBiome === 'desert' || terrainBiome === 'volcanic'
              ? 0.06
              : 0.17,
          );
        if (season === 'summer' && height > 0.12)
          color.lerp(
            dryHeat,
            terrainBiome === 'marsh' || terrainBiome === 'coral' ? 0.05 : 0.13,
          );
        if (season === 'autumn' && height > 0.12)
          color.lerp(autumnCopper, terrainBiome === 'autumn' ? 0.34 : 0.12);
        if (season === 'winter' && height > 0.12)
          color.lerp(winterGround, 0.24);
        const contourBand = Math.floor(Math.max(0, height) / 3.5) % 2;
        if (height > 3 && contourBand === 1) color.offsetHSL(0, -0.015, -0.025);
        const borderStrength =
          1 -
          smoothstep(
            0.45,
            2.35,
            nearestTerrain[1].distance - nearestTerrain[0].distance,
          );
        if (borderStrength > 0.01 && height > 0.08) {
          borderTint
            .copy(terrainMapColors[terrainBiome])
            .lerp(terrainMapColors[nearestTerrain[1].district.id], 0.5);
          color.lerp(borderTint, borderStrength * 0.3);
        }
        color.offsetHSL(
          hash01(
            rootSeed,
            'terrain-color',
            Math.round(worldX * 4),
            Math.round(worldZ * 4),
          ) *
            0.018 -
            0.009,
          0,
          (moisture - 0.5) * 0.05,
        );
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
      }
      positions.needsUpdate = true;
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.computeBoundingSphere();
      const terrain = new THREE.Mesh(geometry, terrainMaterial);
      terrain.receiveShadow = true;
      terrain.castShadow = false;
      const group = new THREE.Group();
      group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      group.add(terrain);
      scene.add(group);

      const trees: EcoDatum[] = [];
      const flowers: EcoDatum[] = [];
      const rocks: EcoDatum[] = [];
      const snowPatches: ClimateDatum[] = [];
      const puddles: ClimateDatum[] = [];
      const density =
        config.density === 'quiet'
          ? 0.58
          : config.density === 'untamed'
            ? 1.5
            : 1;
      // Generate the final deterministic ecology inventory once. Individual
      // instances reveal across the twelve chapters, so signed-in progress that
      // arrives after mount never changes counts or moves existing landmarks.
      const treeSlots = Math.max(
        3,
        Math.round(15 * density * performanceProfile.ecologyScale),
      );
      const flowerSlots = Math.max(
        5,
        Math.round(34 * density * performanceProfile.ecologyScale),
      );
      const rockSlots = Math.max(
        2,
        Math.round(
          7 * (0.8 + density * 0.25) * performanceProfile.ecologyScale,
        ),
      );
      for (let slot = 0; slot < treeSlots; slot += 1) {
        const x =
          cx * CHUNK_SIZE +
          (hash01(rootSeed, key, 'tree-x', slot) - 0.5) * (CHUNK_SIZE - 1.1);
        const z =
          cz * CHUNK_SIZE +
          (hash01(rootSeed, key, 'tree-z', slot) - 0.5) * (CHUNK_SIZE - 1.1);
        const y = heightAt(x, z);
        const treeBiome = terrainBiomeAt(x, z);
        const treeChance =
          treeBiome === 'coral'
            ? 0.04
            : treeBiome === 'desert'
              ? 0.08
              : treeBiome === 'volcanic'
                ? 0.16
                : treeBiome === 'crystal'
                  ? 0.3
                  : treeBiome === 'coastal'
                    ? 0.58
                    : 1;
        if (hash01(rootSeed, key, 'tree-biome-chance', slot) > treeChance)
          continue;
        if (y < 0.18 || slopeAt(x, z) > 0.86 || reservedBuildSite(x, z))
          continue;
        trees.push({
          biome: treeBiome,
          colorIndex: 0,
          cx,
          cz,
          id: `${key}:tree:${slot}`,
          renderRank: hash01(rootSeed, key, 'tree-rank', slot),
          revealAt: 0.035 + hash01(rootSeed, key, 'tree-reveal', slot) * 0.92,
          rotation: hash01(rootSeed, key, 'tree-rotation', slot) * Math.PI * 2,
          scale: 0.74 + hash01(rootSeed, key, 'tree-scale', slot) * 0.62,
          x,
          y,
          z,
        });
      }
      for (let slot = 0; slot < flowerSlots; slot += 1) {
        const x =
          cx * CHUNK_SIZE +
          (hash01(rootSeed, key, 'flower-x', slot) - 0.5) * (CHUNK_SIZE - 0.6);
        const z =
          cz * CHUNK_SIZE +
          (hash01(rootSeed, key, 'flower-z', slot) - 0.5) * (CHUNK_SIZE - 0.6);
        const y = heightAt(x, z);
        const flowerBiome = terrainBiomeAt(x, z);
        const flowerChance =
          flowerBiome === 'volcanic'
            ? 0.08
            : flowerBiome === 'desert'
              ? 0.16
              : flowerBiome === 'coral'
                ? 0.28
                : flowerBiome === 'crystal'
                  ? 0.46
                  : 1;
        if (hash01(rootSeed, key, 'flower-biome-chance', slot) > flowerChance)
          continue;
        if (y < 0.12 || slopeAt(x, z) > 0.48 || reservedBuildSite(x, z))
          continue;
        flowers.push({
          biome: flowerBiome,
          colorIndex: Math.floor(
            hash01(rootSeed, key, 'flower-color', slot) *
              PALETTES[flowerBiome].bloom.length,
          ),
          cx,
          cz,
          id: `${key}:flower:${slot}`,
          renderRank: hash01(rootSeed, key, 'flower-rank', slot),
          revealAt: 0.06 + hash01(rootSeed, key, 'flower-reveal', slot) * 0.91,
          rotation:
            hash01(rootSeed, key, 'flower-rotation', slot) * Math.PI * 2,
          scale: 0.72 + hash01(rootSeed, key, 'flower-scale', slot) * 0.55,
          x,
          y,
          z,
        });
      }
      for (let slot = 0; slot < rockSlots; slot += 1) {
        const x =
          cx * CHUNK_SIZE +
          (hash01(rootSeed, key, 'rock-x', slot) - 0.5) * (CHUNK_SIZE - 1);
        const z =
          cz * CHUNK_SIZE +
          (hash01(rootSeed, key, 'rock-z', slot) - 0.5) * (CHUNK_SIZE - 1);
        const y = heightAt(x, z);
        if (y < 0.08 || slopeAt(x, z) > 1.1 || reservedBuildSite(x, z))
          continue;
        rocks.push({
          biome: terrainBiomeAt(x, z),
          colorIndex: 0,
          cx,
          cz,
          id: `${key}:rock:${slot}`,
          renderRank: hash01(rootSeed, key, 'rock-rank', slot),
          revealAt: 0.04 + hash01(rootSeed, key, 'rock-reveal', slot) * 0.92,
          rotation: hash01(rootSeed, key, 'rock-rotation', slot) * Math.PI * 2,
          scale: 0.55 + hash01(rootSeed, key, 'rock-scale', slot) * 1.15,
          x,
          y,
          z,
        });
      }
      const climateSlots = Math.max(
        2,
        Math.round((mobile ? 3 : 6) * performanceProfile.ecologyScale),
      );
      for (let slot = 0; slot < climateSlots; slot += 1) {
        const x =
          cx * CHUNK_SIZE +
          (hash01(rootSeed, key, 'climate-x', slot) - 0.5) * (CHUNK_SIZE - 2);
        const z =
          cz * CHUNK_SIZE +
          (hash01(rootSeed, key, 'climate-z', slot) - 0.5) * (CHUNK_SIZE - 2);
        const y = heightAt(x, z);
        const climateBiome = terrainBiomeAt(x, z);
        const slope = slopeAt(x, z);
        const datum = {
          biome: climateBiome,
          cx,
          cz,
          id: `${key}:climate:${slot}`,
          renderRank: hash01(rootSeed, key, 'climate-rank', slot),
          rotation: hash01(rootSeed, key, 'climate-r', slot) * Math.PI * 2,
          scale: 0.72 + hash01(rootSeed, key, 'climate-s', slot) * 1.8,
          x,
          y,
          z,
        };
        if (
          y > 0.16 &&
          slope < 0.72 &&
          !reservedBuildSite(x, z) &&
          (y > 8 || climateBiome === 'alpine' || season === 'winter')
        )
          snowPatches.push(datum);
        if (
          y > 0.1 &&
          y < 3.2 &&
          slope < 0.2 &&
          !reservedBuildSite(x, z) &&
          climateBiome !== 'volcanic' &&
          climateBiome !== 'desert'
        )
          puddles.push(datum);
      }
      const record: ChunkRecord = {
        cx,
        cz,
        flowers,
        group,
        key,
        puddles,
        rocks,
        snowPatches,
        trees,
      };
      chunks.set(key, record);
      loadedChunkRevision += 1;
      ecologyDirty = true;
    }

    function unloadChunk(key: string) {
      const chunk = chunks.get(key);
      if (!chunk) return;
      scene.remove(chunk.group);
      chunk.group.traverse((object) => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      chunk.group.clear();
      chunks.delete(key);
      loadedChunkRevision += 1;
      ecologyDirty = true;
    }

    const ecologyColors = Object.fromEntries(
      BIOME_ATLAS.map(({ id }) => {
        const biomePalette = PALETTES[id];
        const lower = new THREE.Color(biomePalette.foliage[0]);
        const upper = new THREE.Color(biomePalette.foliage[1]);
        if (season === 'spring') {
          lower.lerp(new THREE.Color('#4f9656'), 0.3);
          upper.lerp(new THREE.Color('#8abf68'), 0.32);
        }
        if (season === 'summer') {
          lower.offsetHSL(0, 0.04, -0.035);
          upper.offsetHSL(0, 0.03, -0.015);
        }
        if (season === 'autumn') {
          lower.lerp(new THREE.Color('#9a4f2f'), 0.58);
          upper.lerp(new THREE.Color('#d68a3e'), 0.64);
        }
        if (season === 'winter') {
          lower.lerp(new THREE.Color('#87948e'), 0.74);
          upper.lerp(new THREE.Color('#c1c8bf'), 0.76);
        }
        return [
          id,
          {
            bloom: biomePalette.bloom.map((color) => new THREE.Color(color)),
            lower,
            rock: new THREE.Color(biomePalette.rock),
            stem: new THREE.Color(biomePalette.foliage[1]),
            trunk: new THREE.Color(biomePalette.bark),
            upper,
          },
        ];
      }),
    ) as Record<
      BiomeId,
      {
        bloom: THREE.Color[];
        lower: THREE.Color;
        rock: THREE.Color;
        stem: THREE.Color;
        trunk: THREE.Color;
        upper: THREE.Color;
      }
    >;

    function rebuildEcology() {
      if (appliedEcologyRevision === loadedChunkRevision) {
        ecologyDirty = false;
        return;
      }
      const nextTrees: EcoDatum[] = [];
      const nextFlowers: EcoDatum[] = [];
      const nextRocks: EcoDatum[] = [];
      const nextSnowPatches: ClimateDatum[] = [];
      const nextPuddles: ClimateDatum[] = [];
      for (const chunk of chunks.values()) {
        nextTrees.push(...chunk.trees);
        nextFlowers.push(...chunk.flowers);
        nextRocks.push(...chunk.rocks);
        nextSnowPatches.push(...chunk.snowPatches);
        nextPuddles.push(...chunk.puddles);
      }
      const pipCx = worldToChunkCoordinate(pip.root.position.x, CHUNK_SIZE);
      const pipCz = worldToChunkCoordinate(pip.root.position.z, CHUNK_SIZE);
      const deterministicOrder = (
        first: { cx: number; cz: number; id: string; renderRank: number },
        second: { cx: number; cz: number; id: string; renderRank: number },
      ) => {
        const firstRing = Math.max(
          Math.abs(first.cx - pipCx),
          Math.abs(first.cz - pipCz),
        );
        const secondRing = Math.max(
          Math.abs(second.cx - pipCx),
          Math.abs(second.cz - pipCz),
        );
        if (firstRing !== secondRing) return firstRing - secondRing;
        const difference = first.renderRank - second.renderRank;
        return difference === 0
          ? first.id.localeCompare(second.id)
          : difference;
      };
      const deterministicInventory = <
        T extends { cx: number; cz: number; id: string; renderRank: number },
      >(
        candidates: T[],
        limit: number,
      ) => candidates.sort(deterministicOrder).slice(0, limit);
      activeTrees = deterministicInventory(nextTrees, maxTreeInstances);
      activeFlowers = deterministicInventory(nextFlowers, maxFlowerInstances);
      activeRocks = deterministicInventory(nextRocks, maxRockInstances);
      activeSnowPatches = deterministicInventory(
        nextSnowPatches,
        maxSnowPatchInstances,
      );
      activePuddles = deterministicInventory(nextPuddles, maxPuddleInstances);
      trunkMesh.count = activeTrees.length;
      crownLowerMesh.count = activeTrees.length;
      crownUpperMesh.count = activeTrees.length;
      rockMesh.count = activeRocks.length;
      stemMesh.count = activeFlowers.length;
      bloomMesh.count = activeFlowers.length;
      snowPatchMesh.count = activeSnowPatches.length;
      puddleMesh.count = activePuddles.length;
      activeTrees.forEach((datum, index) => {
        const colors = ecologyColors[datum.biome];
        trunkMesh.setColorAt(index, colors.trunk);
        crownLowerMesh.setColorAt(index, colors.lower);
        crownUpperMesh.setColorAt(index, colors.upper);
      });
      activeRocks.forEach((datum, index) =>
        rockMesh.setColorAt(index, ecologyColors[datum.biome].rock),
      );
      activeFlowers.forEach((datum, index) => {
        const colors = ecologyColors[datum.biome];
        stemMesh.setColorAt(index, colors.stem);
        bloomMesh.setColorAt(
          index,
          colors.bloom[datum.colorIndex % colors.bloom.length],
        );
      });
      for (const object of [
        trunkMesh,
        crownLowerMesh,
        crownUpperMesh,
        rockMesh,
        stemMesh,
        bloomMesh,
      ]) {
        if (object.instanceColor) object.instanceColor.needsUpdate = true;
      }
      appliedEcologyRevision = loadedChunkRevision;
      lastEcologyRebuildAt = performance.now();
      ecologyDirty = false;
    }

    const globalBuildGroup = new THREE.Group();
    const biomeBuildGroups = Object.fromEntries(
      BIOME_ATLAS.map(({ id }) => [id, new THREE.Group()]),
    ) as Record<BiomeId, THREE.Group>;
    scene.add(globalBuildGroup, ...Object.values(biomeBuildGroups));
    const buildPieces: BuildPiece[] = [];
    const clickables: THREE.Object3D[] = [];
    const colliders: BoxCollider[] = [];
    const moving = {
      signatures: [] as Array<{
        biome: BiomeId;
        object: THREE.Group;
        revealAt: number;
      }>,
      windmill: null as THREE.Group | null,
      train: null as THREE.Group | null,
    };
    let heroHouse: HouseInterior | null = null;
    const districtInteriors: DistrictInterior[] = [];
    const districtInteriorLights: Array<{
      biome: BiomeId;
      light: THREE.PointLight;
      revealAt: number;
    }> = [];

    function addPiece(
      object: THREE.Object3D,
      revealAt: number,
      focus?: THREE.Vector3,
      biome: BiomeId | null = null,
    ) {
      (biome ? biomeBuildGroups[biome] : globalBuildGroup).add(object);
      const baseScale = object.scale.clone();
      const basePosition = object.position.clone();
      const replay = replayProgressRef.current;
      const initialBuildProgress = THREE.MathUtils.clamp(
        replay ??
          (biome
            ? (progressByBiomeRef.current[biome] ?? 0)
            : Math.max(
                progressRef.current,
                ...Object.values(progressByBiomeRef.current),
              )),
        0,
        1,
      );
      const initialPieceProgress = smoothstep(
        revealAt,
        revealAt + 0.018,
        initialBuildProgress,
      );
      object.scale
        .copy(baseScale)
        .multiplyScalar(Math.max(0.001, initialPieceProgress));
      object.position.y -= (1 - initialPieceProgress) * 0.22;
      object.visible = initialPieceProgress > 0.002;
      buildPieces.push({
        basePosition,
        baseScale,
        biome,
        focus: focus?.clone() ?? basePosition.clone(),
        object,
        progress: initialPieceProgress,
        revealAt,
      });
      return object;
    }

    function markSecret(object: THREE.Object3D, id: string) {
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.userData.secretId = id;
          clickables.push(child);
        }
      });
    }

    function landmarkGround(x: number, z: number) {
      return Math.max(0.08, heightAt(x, z));
    }

    function addCollider(
      centerX: number,
      centerY: number,
      centerZ: number,
      width: number,
      height: number,
      depth: number,
      revealAt: number,
      biome: BiomeId | null = null,
    ) {
      colliders.push({
        biome,
        maxX: centerX + width / 2,
        maxY: centerY + height / 2,
        maxZ: centerZ + depth / 2,
        minX: centerX - width / 2,
        minY: centerY - height / 2,
        minZ: centerZ - depth / 2,
        revealAt,
      });
    }

    function buildHeroHouse() {
      const centerX = HERO_CENTER_X;
      const centerZ = HERO_CENTER_Z;
      const baseY = landmarkGround(centerX, centerZ);
      const width = 6.2;
      const depth = 5.2;
      const wall =
        config.biome === 'alpine'
          ? materials.rock
          : config.biome === 'coastal'
            ? materials.white
            : config.biome === 'moonlit'
              ? materials.violet
              : materials.cream;
      const roof =
        config.biome === 'alpine'
          ? materials.slate
          : config.biome === 'coastal'
            ? materials.teal
            : config.biome === 'moonlit'
              ? materials.violet
              : materials.red;
      const trim =
        config.biome === 'coastal'
          ? materials.teal
          : config.biome === 'moonlit'
            ? materials.copper
            : materials.darkWood;
      const accent =
        config.biome === 'moonlit'
          ? materials.crystal
          : config.biome === 'autumn'
            ? materials.pumpkin
            : materials.gold;
      const roofs: THREE.Object3D[] = [];
      const focus = new THREE.Vector3(centerX, baseY, centerZ);

      const box = (
        size: [number, number, number],
        material: THREE.Material,
        position: [number, number, number],
        revealAt: number,
        collider = false,
      ) => {
        const object = mesh(new THREE.BoxGeometry(...size), material, position);
        addPiece(object, revealAt, focus);
        if (collider)
          addCollider(
            position[0],
            position[1],
            position[2],
            size[0],
            size[1],
            size[2],
            revealAt,
          );
        return object;
      };

      // Twenty-eight separate footing stones make the building arrive as a construction, not a single block.
      for (let index = 0; index < 28; index += 1) {
        const alongLongSide = index < 16;
        const local = alongLongSide ? index % 8 : index % 6;
        const side = alongLongSide ? (index < 8 ? -1 : 1) : index < 22 ? -1 : 1;
        const x = alongLongSide
          ? centerX - width / 2 + 0.42 + local * ((width - 0.84) / 7)
          : centerX + side * (width / 2 - 0.2);
        const z = alongLongSide
          ? centerZ + side * (depth / 2 - 0.2)
          : centerZ - depth / 2 + 0.45 + local * ((depth - 0.9) / 5);
        const stone = mesh(
          new THREE.BoxGeometry(0.62, 0.28, 0.55),
          materials.rock,
          [x, baseY + 0.14, z],
        );
        stone.rotation.y =
          (hash01(rootSeed, 'hall-footing', index) - 0.5) * 0.12;
        addPiece(stone, 0.035 + index * 0.0021, focus);
      }

      // Ground floorboards are individual planks, with a different wood rhythm in every seed.
      for (let index = 0; index < 24; index += 1) {
        const z = centerZ - depth / 2 + 0.16 + index * ((depth - 0.32) / 23);
        const plank = box(
          [width - 0.42, 0.08, 0.18],
          materials.bark,
          [centerX, baseY + 0.31, z],
          0.07 + index * 0.0015,
        );
        plank.rotation.y =
          (hash01(rootSeed, 'hall-floor', index) - 0.5) * 0.012;
      }

      const lowerReveal = 0.112;
      const upperReveal = 0.39;
      const lowerCenterY = baseY + 1.42;
      const upperCenterY = baseY + 3.38;
      // Split front wall leaves a real 1.2m doorway.
      box(
        [2.45, 2.28, 0.2],
        wall,
        [centerX - 1.83, lowerCenterY, centerZ + depth / 2],
        lowerReveal,
        true,
      );
      box(
        [2.45, 2.28, 0.2],
        wall,
        [centerX + 1.83, lowerCenterY, centerZ + depth / 2],
        lowerReveal + 0.012,
        true,
      );
      box(
        [1.2, 0.42, 0.2],
        wall,
        [centerX, baseY + 2.35, centerZ + depth / 2],
        lowerReveal + 0.024,
        true,
      );
      box(
        [width, 2.28, 0.2],
        wall,
        [centerX, lowerCenterY, centerZ - depth / 2],
        lowerReveal + 0.036,
        true,
      );
      box(
        [0.2, 2.28, depth],
        wall,
        [centerX - width / 2, lowerCenterY, centerZ],
        lowerReveal + 0.048,
        true,
      );
      box(
        [0.2, 2.28, depth],
        wall,
        [centerX + width / 2, lowerCenterY, centerZ],
        lowerReveal + 0.06,
        true,
      );

      // Exposed timber frame: posts, belt rails, doorway jambs, and lintels all reveal separately.
      const beamPositions = [
        -width / 2 + 0.12,
        -width / 4,
        0,
        width / 4,
        width / 2 - 0.12,
      ];
      beamPositions.forEach((offset, index) => {
        box(
          [0.12, 2.42, 0.12],
          trim,
          [centerX + offset, baseY + 1.47, centerZ + depth / 2 + 0.13],
          0.185 + index * 0.004,
        );
        box(
          [0.12, 2.42, 0.12],
          trim,
          [centerX + offset, baseY + 1.47, centerZ - depth / 2 - 0.13],
          0.207 + index * 0.004,
        );
      });
      for (const zSide of [-1, 1])
        box(
          [width + 0.2, 0.12, 0.14],
          trim,
          [centerX, baseY + 0.42, centerZ + zSide * (depth / 2 + 0.12)],
          0.232 + (zSide > 0 ? 0.006 : 0),
        );
      box(
        [0.14, 2.35, 0.16],
        trim,
        [centerX - 0.69, baseY + 1.47, centerZ + depth / 2 + 0.15],
        0.246,
      );
      box(
        [0.14, 2.35, 0.16],
        trim,
        [centerX + 0.69, baseY + 1.47, centerZ + depth / 2 + 0.15],
        0.251,
      );
      box(
        [1.52, 0.15, 0.16],
        trim,
        [centerX, baseY + 2.56, centerZ + depth / 2 + 0.15],
        0.257,
      );

      // The door is visibly open from the first explorable build stage.
      const doorPivot = new THREE.Group();
      doorPivot.position.set(
        centerX - 0.58,
        baseY + 0.38,
        centerZ + depth / 2 + 0.16,
      );
      const doorLeaf = mesh(
        new THREE.BoxGeometry(1.14, 1.88, 0.12),
        trim,
        [0.57, 0.94, 0],
      );
      const doorBrace = mesh(
        new THREE.BoxGeometry(0.08, 1.22, 0.16),
        accent,
        [0.57, 0.94, 0.01],
        false,
      );
      doorBrace.rotation.z = -0.48;
      const knob = mesh(
        new THREE.SphereGeometry(0.06, 8, 6),
        accent,
        [1.02, 0.95, 0.08],
        false,
      );
      doorPivot.add(doorLeaf, doorBrace, knob);
      doorPivot.rotation.y = -1.15;
      addPiece(doorPivot, 0.265, focus);

      // Windows are assembled from glass, sill, lintel, and mullions instead of one decal.
      const windowPlaces: Array<[number, number, number, number]> = [
        [centerX - 1.82, baseY + 1.45, centerZ + depth / 2 + 0.13, 0],
        [centerX + 1.82, baseY + 1.45, centerZ + depth / 2 + 0.13, 0],
        [centerX - 1.7, baseY + 1.45, centerZ - depth / 2 - 0.13, Math.PI],
        [centerX + 1.7, baseY + 1.45, centerZ - depth / 2 - 0.13, Math.PI],
      ];
      windowPlaces.forEach(([x, y, z], index) => {
        box(
          [0.82, 0.72, 0.06],
          materials.window,
          [x, y, z],
          0.275 + index * 0.007,
        );
        box([0.92, 0.1, 0.11], trim, [x, y - 0.43, z], 0.279 + index * 0.007);
        box([0.08, 0.78, 0.1], trim, [x, y, z], 0.282 + index * 0.007);
        box([0.88, 0.07, 0.1], trim, [x, y, z], 0.285 + index * 0.007);
      });

      // Staircase: twelve real treads rise through an opening in the second floor.
      for (let step = 0; step < 12; step += 1) {
        const z = centerZ + 1.38 - step * 0.235;
        const height = 0.18 + step * 0.176;
        box(
          [0.92, height, 0.25],
          materials.bark,
          [centerX - 1.92, baseY + 0.34 + height / 2, z],
          0.315 + step * 0.004,
        );
      }
      for (const side of [-0.49, 0.49]) {
        for (let post = 0; post < 7; post += 1) {
          const z = centerZ + 1.4 - post * 0.47;
          box(
            [0.05, 0.72, 0.05],
            trim,
            [centerX - 1.92 + side, baseY + 0.86 + post * 0.176, z],
            0.35 + post * 0.003,
          );
        }
      }

      // Split upstairs floorboards leave the stairwell readable and traversable.
      for (let index = 0; index < 18; index += 1) {
        const z = centerZ - depth / 2 + 0.18 + index * ((depth - 0.36) / 17);
        if (z > centerZ - 1.35 && z < centerZ + 1.58) {
          box(
            [3.62, 0.1, 0.2],
            materials.bark,
            [centerX + 1.08, baseY + 2.51, z],
            0.365 + index * 0.002,
          );
        } else {
          box(
            [width - 0.42, 0.1, 0.2],
            materials.bark,
            [centerX, baseY + 2.51, z],
            0.365 + index * 0.002,
          );
        }
      }

      box(
        [width, 1.72, 0.2],
        wall,
        [centerX, upperCenterY, centerZ + depth / 2],
        upperReveal,
        true,
      );
      box(
        [width, 1.72, 0.2],
        wall,
        [centerX, upperCenterY, centerZ - depth / 2],
        upperReveal + 0.012,
        true,
      );
      box(
        [0.2, 1.72, depth],
        wall,
        [centerX - width / 2, upperCenterY, centerZ],
        upperReveal + 0.024,
        true,
      );
      box(
        [0.2, 1.72, depth],
        wall,
        [centerX + width / 2, upperCenterY, centerZ],
        upperReveal + 0.036,
        true,
      );
      for (const x of [centerX - 1.82, centerX, centerX + 1.82]) {
        box(
          [0.72, 0.62, 0.06],
          materials.window,
          [x, baseY + 3.42, centerZ + depth / 2 + 0.13],
          0.44 + (x - centerX + 2) * 0.006,
        );
        box(
          [0.08, 0.7, 0.1],
          trim,
          [x, baseY + 3.42, centerZ + depth / 2 + 0.16],
          0.455 + (x - centerX + 2) * 0.006,
        );
        box(
          [0.78, 0.07, 0.1],
          trim,
          [x, baseY + 3.42, centerZ + depth / 2 + 0.16],
          0.46 + (x - centerX + 2) * 0.006,
        );
      }

      // Ground-floor kitchen, long table, chairs, fireplace, shelves, crockery and lamps.
      box(
        [1.9, 0.12, 0.82],
        materials.bark,
        [centerX + 0.55, baseY + 0.95, centerZ + 0.15],
        0.49,
        true,
      );
      for (const dx of [-0.78, 0.78])
        for (const dz of [-0.29, 0.29])
          box(
            [0.1, 0.78, 0.1],
            trim,
            [centerX + 0.55 + dx, baseY + 0.66, centerZ + 0.15 + dz],
            0.495 + (dx + dz + 2) * 0.002,
          );
      for (const side of [-1, 1]) {
        for (let chair = 0; chair < 3; chair += 1) {
          const chairX = centerX - 0.18 + chair * 0.74;
          const chairZ = centerZ + 0.15 + side * 0.78;
          box(
            [0.42, 0.1, 0.42],
            materials.bark,
            [chairX, baseY + 0.66, chairZ],
            0.515 + chair * 0.004 + (side > 0 ? 0.01 : 0),
          );
          box(
            [0.42, 0.62, 0.09],
            trim,
            [chairX, baseY + 0.92, chairZ + side * 0.17],
            0.52 + chair * 0.004 + (side > 0 ? 0.01 : 0),
          );
        }
      }
      box(
        [1.35, 1.75, 0.4],
        materials.rock,
        [centerX + 2.25, baseY + 1.18, centerZ - 2.28],
        0.54,
        true,
      );
      box(
        [0.82, 0.88, 0.16],
        materials.iron,
        [centerX + 2.25, baseY + 0.87, centerZ - 2.08],
        0.547,
      );
      for (let shelf = 0; shelf < 4; shelf += 1)
        box(
          [1.42, 0.09, 0.34],
          trim,
          [centerX - 0.05, baseY + 0.72 + shelf * 0.39, centerZ - 2.25],
          0.555 + shelf * 0.006,
        );
      for (let jar = 0; jar < 10; jar += 1) {
        const jarMesh = mesh(
          new THREE.CylinderGeometry(0.08, 0.09, 0.2, 8),
          jar % 3 === 0 ? accent : materials.window,
          [
            centerX - 0.58 + (jar % 5) * 0.27,
            baseY + 0.92 + Math.floor(jar / 5) * 0.78,
            centerZ - 2.02,
          ],
          false,
        );
        addPiece(jarMesh, 0.578 + jar * 0.003, focus);
      }

      // Upstairs bedroom and map room.
      box(
        [1.72, 0.38, 2.05],
        trim,
        [centerX + 1.82, baseY + 2.78, centerZ - 0.86],
        0.61,
        true,
      );
      box(
        [1.55, 0.2, 1.76],
        config.biome === 'moonlit' ? materials.violet : materials.cream,
        [centerX + 1.82, baseY + 3.02, centerZ - 0.88],
        0.618,
      );
      box(
        [1.55, 0.23, 0.45],
        accent,
        [centerX + 1.82, baseY + 3.18, centerZ - 1.52],
        0.625,
      );
      box(
        [1.35, 0.1, 0.68],
        materials.bark,
        [centerX + 1.45, baseY + 3.13, centerZ + 1.45],
        0.634,
        true,
      );
      for (const dx of [-0.54, 0.54])
        box(
          [0.09, 0.62, 0.09],
          trim,
          [centerX + 1.45 + dx, baseY + 2.82, centerZ + 1.45],
          0.639 + (dx > 0 ? 0.005 : 0),
        );
      const mapBoard = box(
        [1.18, 0.76, 0.06],
        materials.sand,
        [centerX + 1.45, baseY + 3.52, centerZ + depth / 2 - 0.13],
        0.648,
      );
      mapBoard.castShadow = false;
      for (let rail = 0; rail < 8; rail += 1)
        box(
          [0.07, 0.68, 0.07],
          trim,
          [centerX - 1.42 + rail * 0.28, baseY + 2.9, centerZ - 1.45],
          0.655 + rail * 0.003,
        );

      // Layered roof and twenty-four shingle rows.
      for (const side of [-1, 1]) {
        const roofPlane = mesh(
          new THREE.BoxGeometry(3.72, 0.18, depth + 0.58),
          roof,
          [centerX + side * 1.47, baseY + 4.7, centerZ],
        );
        roofPlane.rotation.z = side * 0.53;
        addPiece(roofPlane, 0.69 + (side > 0 ? 0.012 : 0), focus);
        roofs.push(roofPlane);
        for (let row = 0; row < 12; row += 1) {
          const t = row / 11;
          const shingle = mesh(
            new THREE.BoxGeometry(0.42, 0.055, depth + 0.72),
            roof,
            [
              centerX + side * (0.28 + t * 2.95),
              baseY + 5.55 - t * 1.62,
              centerZ,
            ],
          );
          shingle.rotation.z = side * 0.53;
          addPiece(
            shingle,
            0.715 + row * 0.004 + (side > 0 ? 0.002 : 0),
            focus,
          );
          shingle.userData.heroRoof = true;
          roofs.push(shingle);
        }
      }
      box(
        [0.28, 0.24, depth + 0.78],
        accent,
        [centerX, baseY + 5.63, centerZ],
        0.77,
      );
      const chimneyMaterial =
        config.biome === 'alpine'
          ? materials.rock
          : config.biome === 'coastal'
            ? materials.white
            : materials.red;
      box(
        [0.48, 1.42, 0.48],
        chimneyMaterial,
        [centerX + 2.05, baseY + 5.28, centerZ - 1.42],
        0.784,
      );

      // Exterior sign, planters, barrels, tools, rain chain and a perch make the threshold feel inhabited.
      box(
        [1.7, 0.48, 0.12],
        trim,
        [centerX - 1.65, baseY + 2.38, centerZ + depth / 2 + 0.4],
        0.805,
      );
      for (let planter = 0; planter < 4; planter += 1) {
        const x = centerX - 2.4 + planter * 1.58;
        box(
          [0.72, 0.28, 0.34],
          materials.bark,
          [x, baseY + 0.48, centerZ + depth / 2 + 0.48],
          0.815 + planter * 0.006,
        );
        for (let flower = 0; flower < 5; flower += 1) {
          const stem = mesh(
            new THREE.CylinderGeometry(0.012, 0.016, 0.28, 5),
            materials.green,
            [
              x - 0.24 + flower * 0.12,
              baseY + 0.74,
              centerZ + depth / 2 + 0.48,
            ],
            false,
          );
          addPiece(stem, 0.821 + planter * 0.006 + flower * 0.001, focus);
          addPiece(
            mesh(
              new THREE.SphereGeometry(0.055, 7, 5),
              flower % 2 ? materials.bloom : accent,
              [
                x - 0.24 + flower * 0.12,
                baseY + 0.9,
                centerZ + depth / 2 + 0.48,
              ],
              false,
            ),
            0.824 + planter * 0.006 + flower * 0.001,
            focus,
          );
        }
      }
      for (let barrel = 0; barrel < 3; barrel += 1) {
        const barrelMesh = mesh(
          new THREE.CylinderGeometry(0.25, 0.28, 0.55, 10),
          materials.bark,
          [
            centerX + 2.45 + barrel * 0.38,
            baseY + 0.6,
            centerZ + depth / 2 + 0.52,
          ],
        );
        barrelMesh.rotation.z = barrel === 2 ? Math.PI / 2 : 0;
        addPiece(barrelMesh, 0.85 + barrel * 0.008, focus);
      }

      heroHouse = {
        baseY,
        centerX,
        centerZ,
        depth,
        name: 'Atlas Hearth Guildhall',
        roofs,
        width,
      };
    }

    buildHeroHouse();

    function buildBiomeSignature(biome: BiomeId) {
      const { x: centerX, z: centerZ } = districtWorldPosition(biome);
      const baseY = landmarkGround(centerX, centerZ);
      const focus = new THREE.Vector3(centerX, baseY, centerZ);
      const materials = materialKits[biome];
      const add = (object: THREE.Object3D, revealAt: number) =>
        addPiece(object, revealAt, focus, biome);
      const collider = (
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
        depth: number,
        revealAt: number,
      ) => addCollider(x, y, z, width, height, depth, revealAt, biome);

      if (biome === 'meadow') {
        collider(centerX, baseY + 1.45, centerZ, 4.55, 2.9, 2.85, 0.18);
        // A working glasshouse, seed beds and apiary make Mosswick a garden town.
        for (let index = 0; index < 18; index += 1) {
          const onLong = index < 10;
          const local = onLong ? index % 5 : index % 4;
          const side = onLong ? (index < 5 ? -1 : 1) : index < 14 ? -1 : 1;
          const x = onLong
            ? centerX - 2.15 + local * 1.08
            : centerX + side * 2.2;
          const z = onLong
            ? centerZ + side * 1.42
            : centerZ - 1.2 + local * 0.8;
          add(
            mesh(new THREE.BoxGeometry(0.74, 0.24, 0.5), materials.rock, [
              x,
              baseY + 0.12,
              z,
            ]),
            0.09 + index * 0.004,
          );
        }
        for (let post = 0; post < 10; post += 1) {
          const side = post < 5 ? -1 : 1;
          const x = centerX - 2.1 + (post % 5) * 1.05;
          add(
            mesh(new THREE.BoxGeometry(0.07, 2.05, 0.07), materials.iron, [
              x,
              baseY + 1.22,
              centerZ + side * 1.34,
            ]),
            0.18 + post * 0.009,
          );
        }
        for (let rib = 0; rib < 7; rib += 1) {
          const x = centerX - 2.1 + rib * 0.7;
          const left = mesh(
            new THREE.BoxGeometry(0.07, 1.75, 0.07),
            materials.iron,
            [x, baseY + 2.17, centerZ - 0.7],
          );
          left.rotation.x = -0.72;
          add(left, 0.27 + rib * 0.008);
          const right = mesh(
            new THREE.BoxGeometry(0.07, 1.75, 0.07),
            materials.iron,
            [x, baseY + 2.17, centerZ + 0.7],
          );
          right.rotation.x = 0.72;
          add(right, 0.275 + rib * 0.008);
        }
        const glassPanels = [
          mesh(
            new THREE.BoxGeometry(4.25, 1.82, 0.035),
            materials.glass,
            [centerX, baseY + 1.22, centerZ - 1.31],
            false,
          ),
          mesh(
            new THREE.BoxGeometry(4.25, 1.82, 0.035),
            materials.glass,
            [centerX, baseY + 1.22, centerZ + 1.31],
            false,
          ),
          mesh(
            new THREE.BoxGeometry(0.035, 1.82, 2.55),
            materials.glass,
            [centerX - 2.16, baseY + 1.22, centerZ],
            false,
          ),
          mesh(
            new THREE.BoxGeometry(0.035, 1.82, 2.55),
            materials.glass,
            [centerX + 2.16, baseY + 1.22, centerZ],
            false,
          ),
        ];
        glassPanels.forEach((panel, index) => add(panel, 0.36 + index * 0.014));
        for (let bed = 0; bed < 6; bed += 1) {
          const z = centerZ - 0.95 + (bed % 3) * 0.94;
          const x = centerX - 1.15 + Math.floor(bed / 3) * 2.3;
          add(
            mesh(new THREE.BoxGeometry(0.82, 0.32, 0.68), materials.bark, [
              x,
              baseY + 0.45,
              z,
            ]),
            0.45 + bed * 0.008,
          );
          for (let sprout = 0; sprout < 5; sprout += 1)
            add(
              mesh(
                new THREE.SphereGeometry(0.09, 7, 5),
                sprout % 2 ? materials.foliage : materials.bloom,
                [x - 0.28 + sprout * 0.14, baseY + 0.72, z],
                false,
              ),
              0.48 + bed * 0.008 + sprout * 0.001,
            );
        }
        for (let hive = 0; hive < 5; hive += 1) {
          const hiveX = centerX + 3.35;
          const hiveZ = centerZ - 2.1 + hive * 1.05;
          for (let tier = 0; tier < 3; tier += 1)
            add(
              mesh(
                new THREE.CylinderGeometry(
                  0.3 - tier * 0.025,
                  0.34 - tier * 0.025,
                  0.24,
                  8,
                ),
                materials.gold,
                [hiveX, baseY + 0.36 + tier * 0.22, hiveZ],
              ),
              0.63 + hive * 0.018 + tier * 0.004,
            );
          add(
            mesh(new THREE.ConeGeometry(0.4, 0.28, 8), materials.red, [
              hiveX,
              baseY + 1.02,
              hiveZ,
            ]),
            0.66 + hive * 0.018,
          );
        }
        for (let pot = 0; pot < 12; pot += 1) {
          const angle = (pot / 12) * Math.PI * 2;
          add(
            mesh(
              new THREE.CylinderGeometry(0.13, 0.18, 0.28, 8),
              materials.red,
              [
                centerX + Math.cos(angle) * 3.25,
                baseY + 0.27,
                centerZ + Math.sin(angle) * 2.35,
              ],
            ),
            0.78 + pot * 0.008,
          );
        }
      } else if (biome === 'alpine') {
        collider(centerX, baseY + 2.7, centerZ, 4.45, 5.4, 4.45, 0.3);
        // A switchback path climbs to an observatory, weather station and steaming spring.
        for (let index = 0; index < 34; index += 1) {
          const t = index / 33;
          const x = centerX - 5.5 + t * 10.5;
          const z = centerZ - 4.8 + t * 4.7 + Math.sin(t * Math.PI * 4) * 1.45;
          const y = landmarkGround(x, z);
          const slab = mesh(
            new THREE.BoxGeometry(0.62, 0.13, 0.5),
            materials.rock,
            [x, y + 0.08, z],
          );
          slab.rotation.y = Math.sin(t * Math.PI * 4) * 0.38;
          add(slab, 0.07 + index * 0.006);
        }
        for (let tier = 0; tier < 4; tier += 1) {
          add(
            mesh(
              new THREE.CylinderGeometry(
                2.15 - tier * 0.16,
                2.34 - tier * 0.14,
                0.62,
                14,
              ),
              materials.rock,
              [centerX, baseY + 0.34 + tier * 0.58, centerZ],
            ),
            0.3 + tier * 0.026,
          );
          add(
            mesh(
              new THREE.CylinderGeometry(
                2.18 - tier * 0.16,
                2.3 - tier * 0.14,
                0.08,
                14,
              ),
              materials.snow,
              [centerX, baseY + 0.68 + tier * 0.58, centerZ],
            ),
            0.312 + tier * 0.026,
          );
        }
        for (let windowIndex = 0; windowIndex < 6; windowIndex += 1) {
          const angle = (windowIndex / 6) * Math.PI * 2;
          const frame = mesh(
            new THREE.BoxGeometry(0.52, 0.65, 0.08),
            materials.window,
            [
              centerX + Math.sin(angle) * 1.95,
              baseY + 1.45,
              centerZ + Math.cos(angle) * 1.95,
            ],
          );
          frame.rotation.y = angle;
          add(frame, 0.43 + windowIndex * 0.012);
        }
        const dome = mesh(
          new THREE.SphereGeometry(
            2.05,
            18,
            11,
            0,
            Math.PI * 2,
            0,
            Math.PI / 2,
          ),
          materials.slate,
          [centerX, baseY + 2.72, centerZ],
        );
        add(dome, 0.52);
        const slit = mesh(
          new THREE.BoxGeometry(0.52, 1.65, 2.1),
          materials.iron,
          [centerX, baseY + 3.55, centerZ + 0.82],
        );
        slit.rotation.x = -0.22;
        add(slit, 0.55);
        const telescope = new THREE.Group();
        telescope.position.set(centerX, baseY + 3.52, centerZ + 1.25);
        const barrel = mesh(
          new THREE.CylinderGeometry(0.22, 0.29, 2.7, 12),
          materials.copper,
          [0, 0.45, 0],
        );
        barrel.rotation.x = -0.72;
        telescope.add(
          barrel,
          mesh(
            new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12),
            materials.iron,
            [0, 1.44, -0.95],
          ),
        );
        add(telescope, 0.61);
        moving.signatures.push({ biome, object: telescope, revealAt: 0.61 });
        const spring = mesh(
          new THREE.CircleGeometry(1.6, 36),
          waterMaterial.clone(),
          [centerX - 5.2, baseY + 0.18, centerZ - 0.8],
          false,
        );
        spring.rotation.x = -Math.PI / 2;
        add(spring, 0.68);
        for (let stone = 0; stone < 22; stone += 1) {
          const angle = (stone / 22) * Math.PI * 2;
          add(
            mesh(
              new THREE.DodecahedronGeometry(
                0.25 + hash01(rootSeed, 'spring-stone', stone) * 0.14,
                0,
              ),
              materials.rock,
              [
                centerX - 5.2 + Math.cos(angle) * 1.55,
                baseY + 0.29,
                centerZ - 0.8 + Math.sin(angle) * 1.55,
              ],
            ),
            0.7 + stone * 0.006,
          );
        }
        for (let pole = 0; pole < 7; pole += 1) {
          const x = centerX - 4.4 + pole * 1.45;
          add(
            mesh(
              new THREE.CylinderGeometry(0.035, 0.05, 1.75, 7),
              pole % 2 ? materials.red : materials.white,
              [x, landmarkGround(x, centerZ - 3.4) + 0.88, centerZ - 3.4],
            ),
            0.84 + pole * 0.012,
          );
        }
      } else if (biome === 'autumn') {
        collider(centerX, baseY + 2.8, centerZ, 3.25, 5.6, 3.25, 0.18);
        // Copperleaf Library grows from a hollow ancient tree, surrounded by harvest stalls.
        for (let rootIndex = 0; rootIndex < 12; rootIndex += 1) {
          const angle = (rootIndex / 12) * Math.PI * 2;
          const root = mesh(
            new THREE.CylinderGeometry(0.18, 0.36, 2.4, 7),
            materials.bark,
            [
              centerX + Math.cos(angle) * 1.15,
              baseY + 0.38,
              centerZ + Math.sin(angle) * 1.15,
            ],
          );
          root.rotation.z = Math.PI / 2 - 0.24;
          root.rotation.y = -angle;
          add(root, 0.075 + rootIndex * 0.006);
        }
        for (let tier = 0; tier < 6; tier += 1) {
          add(
            mesh(
              new THREE.CylinderGeometry(
                1.38 - tier * 0.09,
                1.72 - tier * 0.08,
                0.92,
                13,
              ),
              materials.bark,
              [centerX, baseY + 0.48 + tier * 0.84, centerZ],
            ),
            0.18 + tier * 0.025,
          );
        }
        const libraryDoor = mesh(
          new THREE.BoxGeometry(0.95, 1.7, 0.16),
          materials.darkWood,
          [centerX, baseY + 1.16, centerZ + 1.48],
        );
        add(libraryDoor, 0.34);
        for (let shelf = 0; shelf < 8; shelf += 1) {
          const angle = (shelf / 8) * Math.PI * 2;
          const shelfMesh = mesh(
            new THREE.BoxGeometry(0.76, 0.12, 0.22),
            materials.copper,
            [
              centerX + Math.sin(angle) * 1.46,
              baseY + 1.05 + (shelf % 3) * 0.44,
              centerZ + Math.cos(angle) * 1.46,
            ],
          );
          shelfMesh.rotation.y = angle;
          add(shelfMesh, 0.37 + shelf * 0.009);
        }
        for (let step = 0; step < 18; step += 1) {
          const angle = (step / 18) * Math.PI * 2.35;
          const stair = mesh(
            new THREE.BoxGeometry(0.8, 0.12, 0.34),
            materials.bark,
            [
              centerX + Math.cos(angle) * 2.05,
              baseY + 0.42 + step * 0.19,
              centerZ + Math.sin(angle) * 2.05,
            ],
          );
          stair.rotation.y = -angle;
          add(stair, 0.46 + step * 0.008);
        }
        add(
          mesh(
            new THREE.CylinderGeometry(2.35, 2.5, 0.22, 14),
            materials.bark,
            [centerX, baseY + 4.08, centerZ],
          ),
          0.62,
        );
        for (let branch = 0; branch < 9; branch += 1) {
          const angle = (branch / 9) * Math.PI * 2;
          const branchMesh = mesh(
            new THREE.CylinderGeometry(0.18, 0.32, 3.4, 8),
            materials.bark,
            [
              centerX + Math.cos(angle) * 1.2,
              baseY + 5.0,
              centerZ + Math.sin(angle) * 1.2,
            ],
          );
          branchMesh.rotation.z = Math.PI / 2.8;
          branchMesh.rotation.y = -angle;
          add(branchMesh, 0.66 + branch * 0.008);
          add(
            mesh(
              new THREE.DodecahedronGeometry(1.25 + (branch % 3) * 0.22, 1),
              branch % 2 ? materials.foliage : materials.foliageDark,
              [
                centerX + Math.cos(angle) * 3.0,
                baseY + 5.75 + (branch % 2) * 0.5,
                centerZ + Math.sin(angle) * 3.0,
              ],
            ),
            0.7 + branch * 0.009,
          );
        }
        for (let pumpkin = 0; pumpkin < 20; pumpkin += 1) {
          const angle = (pumpkin / 20) * Math.PI * 2;
          const radius = 3.3 + (pumpkin % 4) * 0.45;
          const body = mesh(
            new THREE.SphereGeometry(0.22 + (pumpkin % 3) * 0.04, 9, 7),
            materials.pumpkin,
            [
              centerX + Math.cos(angle) * radius,
              baseY + 0.3,
              centerZ + Math.sin(angle) * radius,
            ],
          );
          body.scale.y = 0.75;
          add(body, 0.82 + pumpkin * 0.006);
        }
      } else if (biome === 'coastal') {
        collider(centerX, baseY + 3.65, centerZ, 2.65, 7.3, 2.65, 0.31);
        // The harbor is assembled plank by plank, then the lighthouse begins to shine.
        for (let plank = 0; plank < 30; plank += 1) {
          const z = centerZ - 5.2 + plank * 0.35;
          add(
            mesh(
              new THREE.BoxGeometry(2.35, 0.12, 0.29),
              plank % 3 === 0 ? materials.teal : materials.bark,
              [centerX - 4.7, baseY + 0.46, z],
            ),
            0.065 + plank * 0.006,
          );
          if (plank % 5 === 0) {
            add(
              mesh(
                new THREE.CylinderGeometry(0.08, 0.12, 1.7, 7),
                materials.darkWood,
                [centerX - 5.65, baseY - 0.15, z],
              ),
              0.075 + plank * 0.006,
            );
            add(
              mesh(
                new THREE.CylinderGeometry(0.08, 0.12, 1.7, 7),
                materials.darkWood,
                [centerX - 3.75, baseY - 0.15, z],
              ),
              0.08 + plank * 0.006,
            );
          }
        }
        for (let tier = 0; tier < 6; tier += 1) {
          add(
            mesh(
              new THREE.CylinderGeometry(
                1.1 - tier * 0.08,
                1.28 - tier * 0.08,
                0.92,
                14,
              ),
              tier % 2 ? materials.red : materials.white,
              [centerX, baseY + 0.5 + tier * 0.86, centerZ],
            ),
            0.31 + tier * 0.035,
          );
        }
        add(
          mesh(
            new THREE.CylinderGeometry(1.28, 1.28, 0.15, 16),
            materials.iron,
            [centerX, baseY + 5.72, centerZ],
          ),
          0.55,
        );
        for (let rail = 0; rail < 20; rail += 1) {
          const angle = (rail / 20) * Math.PI * 2;
          add(
            mesh(
              new THREE.CylinderGeometry(0.025, 0.035, 0.7, 6),
              materials.iron,
              [
                centerX + Math.cos(angle) * 1.12,
                baseY + 6.02,
                centerZ + Math.sin(angle) * 1.12,
              ],
            ),
            0.565 + rail * 0.004,
          );
        }
        add(
          mesh(
            new THREE.CylinderGeometry(0.82, 0.9, 1.22, 14),
            materials.glass,
            [centerX, baseY + 6.36, centerZ],
          ),
          0.66,
        );
        const beacon = new THREE.Group();
        beacon.position.set(centerX, baseY + 6.38, centerZ);
        beacon.add(
          mesh(
            new THREE.CylinderGeometry(0.1, 0.15, 0.8, 8),
            materials.gold,
            [0, 0, 0],
          ),
        );
        const beamMaterial = new THREE.MeshBasicMaterial({
          color: '#fff0a4',
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        });
        const beam = mesh(
          new THREE.ConeGeometry(1.15, 9, 14, 1, true),
          beamMaterial,
          [0, 0, -4.3],
          false,
        );
        beam.rotation.x = Math.PI / 2;
        beacon.add(beam);
        add(beacon, 0.71);
        moving.signatures.push({ biome, object: beacon, revealAt: 0.71 });
        add(
          mesh(new THREE.ConeGeometry(1.18, 0.92, 14), materials.teal, [
            centerX,
            baseY + 7.3,
            centerZ,
          ]),
          0.735,
        );
        const boat = new THREE.Group();
        boat.position.set(centerX - 4.65, baseY + 0.55, centerZ - 2.2);
        const hullLeft = mesh(
          new THREE.BoxGeometry(0.18, 0.55, 2.55),
          materials.red,
          [-0.48, 0, 0],
        );
        hullLeft.rotation.z = -0.36;
        const hullRight = mesh(
          new THREE.BoxGeometry(0.18, 0.55, 2.55),
          materials.red,
          [0.48, 0, 0],
        );
        hullRight.rotation.z = 0.36;
        boat.add(
          hullLeft,
          hullRight,
          mesh(
            new THREE.BoxGeometry(0.92, 0.1, 2.2),
            materials.bark,
            [0, 0.05, 0],
          ),
        );
        boat.add(
          mesh(
            new THREE.CylinderGeometry(0.04, 0.06, 3.0, 7),
            materials.darkWood,
            [0, 1.48, 0],
          ),
        );
        const sail = mesh(
          new THREE.PlaneGeometry(1.4, 1.95),
          materials.white,
          [0.76, 1.55, 0],
          false,
        );
        sail.rotation.y = Math.PI / 2;
        boat.add(sail);
        add(boat, 0.79);
        for (let buoy = 0; buoy < 10; buoy += 1)
          add(
            mesh(
              new THREE.SphereGeometry(0.16, 8, 6),
              buoy % 2 ? materials.red : materials.white,
              [
                centerX - 2.8 + buoy * 0.55,
                baseY + 0.38,
                centerZ - 3.8 + Math.sin(buoy) * 0.32,
              ],
            ),
            0.86 + buoy * 0.009,
          );
      } else if (biome === 'moonlit') {
        collider(centerX, baseY + 0.42, centerZ, 3.45, 0.84, 3.45, 0.26);
        // Starfall's moonwell, crystal garden and armillary give the night map its own silhouette.
        for (let star = 0; star < 30; star += 1) {
          const angle = (star / 30) * Math.PI * 2;
          const radius = 2.6 + (star % 3) * 1.1;
          const stone = mesh(
            new THREE.CylinderGeometry(0.2, 0.24, 0.1, 5),
            star % 4 === 0 ? materials.crystal : materials.slate,
            [
              centerX + Math.cos(angle) * radius,
              baseY + 0.08,
              centerZ + Math.sin(angle) * radius,
            ],
          );
          stone.rotation.y = -angle;
          add(stone, 0.055 + star * 0.006);
        }
        const wellWater = mesh(
          new THREE.CircleGeometry(1.72, 40),
          new THREE.MeshStandardMaterial({
            color: '#6d75cf',
            emissive: '#423e9c',
            emissiveIntensity: 0.68,
            transparent: true,
            opacity: 0.82,
          }),
          [centerX, baseY + 0.2, centerZ],
          false,
        );
        wellWater.rotation.x = -Math.PI / 2;
        add(wellWater, 0.26);
        for (let stone = 0; stone < 22; stone += 1) {
          const angle = (stone / 22) * Math.PI * 2;
          const block = mesh(
            new THREE.BoxGeometry(0.52, 0.36, 0.42),
            materials.slate,
            [
              centerX + Math.cos(angle) * 1.72,
              baseY + 0.32,
              centerZ + Math.sin(angle) * 1.72,
            ],
          );
          block.rotation.y = -angle;
          add(block, 0.285 + stone * 0.007);
        }
        for (let pillar = 0; pillar < 6; pillar += 1) {
          const angle = (pillar / 6) * Math.PI * 2;
          const x = centerX + Math.cos(angle) * 2.25;
          const z = centerZ + Math.sin(angle) * 2.25;
          add(
            mesh(
              new THREE.CylinderGeometry(0.15, 0.22, 2.25, 8),
              materials.slate,
              [x, baseY + 1.36, z],
            ),
            0.46 + pillar * 0.014,
          );
          add(
            mesh(new THREE.SphereGeometry(0.18, 9, 7), materials.crystal, [
              x,
              baseY + 2.55,
              z,
            ]),
            0.47 + pillar * 0.014,
          );
        }
        for (let cluster = 0; cluster < 14; cluster += 1) {
          const angle = (cluster / 14) * Math.PI * 2 + 0.2;
          const radius = 3.2 + (cluster % 4) * 0.75;
          for (let shard = 0; shard < 3; shard += 1) {
            const crystal = mesh(
              new THREE.ConeGeometry(
                0.13 + shard * 0.04,
                0.7 + shard * 0.34,
                5,
              ),
              materials.crystal,
              [
                centerX + Math.cos(angle) * radius + shard * 0.16,
                baseY + 0.4 + shard * 0.15,
                centerZ + Math.sin(angle) * radius,
              ],
            );
            crystal.rotation.z = (shard - 1) * 0.22;
            add(crystal, 0.56 + cluster * 0.012 + shard * 0.003);
          }
        }
        const armillary = new THREE.Group();
        armillary.position.set(centerX, baseY + 3.25, centerZ);
        const ringMaterial = materials.copper;
        const ringA = mesh(
          new THREE.TorusGeometry(1.05, 0.055, 8, 28),
          ringMaterial,
          [0, 0, 0],
        );
        const ringB = mesh(
          new THREE.TorusGeometry(0.8, 0.05, 8, 28),
          ringMaterial,
          [0, 0, 0],
        );
        ringB.rotation.y = Math.PI / 2;
        const ringC = mesh(
          new THREE.TorusGeometry(0.58, 0.045, 8, 24),
          ringMaterial,
          [0, 0, 0],
        );
        ringC.rotation.x = Math.PI / 2;
        armillary.add(
          ringA,
          ringB,
          ringC,
          mesh(
            new THREE.SphereGeometry(0.24, 12, 10),
            materials.crystal,
            [0, 0, 0],
          ),
        );
        armillary.add(
          mesh(
            new THREE.CylinderGeometry(0.09, 0.15, 2.35, 8),
            materials.slate,
            [0, -1.75, 0],
          ),
        );
        add(armillary, 0.77);
        moving.signatures.push({ biome, object: armillary, revealAt: 0.77 });
        for (let mushroom = 0; mushroom < 18; mushroom += 1) {
          const angle = (mushroom / 18) * Math.PI * 2;
          const radius = 5.1 + (mushroom % 3) * 0.45;
          const x = centerX + Math.cos(angle) * radius;
          const z = centerZ + Math.sin(angle) * radius;
          add(
            mesh(
              new THREE.CylinderGeometry(0.04, 0.07, 0.42, 7),
              materials.white,
              [x, baseY + 0.24, z],
            ),
            0.84 + mushroom * 0.007,
          );
          add(
            mesh(
              new THREE.SphereGeometry(
                0.2,
                9,
                6,
                0,
                Math.PI * 2,
                0,
                Math.PI / 2,
              ),
              materials.crystal,
              [x, baseY + 0.48, z],
            ),
            0.845 + mushroom * 0.007,
          );
        }
      } else if (biome === 'coral') {
        // Pearlwake begins as a glass-bottom pier, then grows living coral, shell homes and a manta ferry.
        const lagoon = mesh(
          new THREE.CircleGeometry(5.7, 48),
          new THREE.MeshPhysicalMaterial({
            color: '#21a7bd',
            transparent: true,
            opacity: 0.76,
            roughness: 0.16,
            clearcoat: 0.72,
          }),
          [centerX, baseY + 0.025, centerZ],
          false,
        );
        lagoon.rotation.x = -Math.PI / 2;
        add(lagoon, 0.035);
        for (let plank = 0; plank < 36; plank += 1) {
          const t = plank / 35;
          const x = centerX - 6.5 + t * 12.5;
          const z = centerZ + Math.sin(t * Math.PI * 2.2) * 0.72;
          const glassBottom = mesh(
            new THREE.BoxGeometry(0.3, 0.08, 1.28),
            plank % 4 === 0 ? materials.glass : materials.bark,
            [x, baseY + 0.46, z],
          );
          glassBottom.rotation.y = Math.cos(t * Math.PI * 2.2) * 0.09;
          add(glassBottom, 0.055 + plank * 0.0045);
          if (plank % 4 === 0)
            add(
              mesh(
                new THREE.CylinderGeometry(0.05, 0.08, 1.25, 7),
                materials.darkWood,
                [x, baseY - 0.08, z],
              ),
              0.06 + plank * 0.0045,
            );
        }
        collider(centerX, baseY + 1.15, centerZ - 2.25, 3.8, 2.3, 3.8, 0.28);
        for (let rib = 0; rib < 14; rib += 1) {
          const angle = (rib / 14) * Math.PI * 2;
          const shellRib = mesh(
            new THREE.TorusGeometry(1.78, 0.055, 7, 24, Math.PI),
            rib % 2 ? materials.pearl : materials.iron,
            [centerX, baseY + 1.08, centerZ - 2.25],
          );
          shellRib.rotation.y = angle;
          shellRib.rotation.z = Math.PI / 2;
          add(shellRib, 0.25 + rib * 0.009);
        }
        const observatory = mesh(
          new THREE.SphereGeometry(
            1.74,
            20,
            12,
            0,
            Math.PI * 2,
            0,
            Math.PI / 2,
          ),
          materials.glass,
          [centerX, baseY + 0.38, centerZ - 2.25],
          false,
        );
        add(observatory, 0.39);
        for (let cluster = 0; cluster < 24; cluster += 1) {
          const angle = (cluster / 24) * Math.PI * 2;
          const radius = 2.5 + (cluster % 5) * 0.72;
          const x = centerX + Math.cos(angle) * radius;
          const z = centerZ + Math.sin(angle) * radius;
          const branches = 2 + (cluster % 4);
          for (let branch = 0; branch < branches; branch += 1) {
            const coral = mesh(
              new THREE.CylinderGeometry(
                0.04 + branch * 0.012,
                0.1,
                0.42 + branch * 0.16,
                6,
              ),
              branch % 3 === 0
                ? materials.gold
                : branch % 2
                  ? materials.red
                  : materials.teal,
              [x + (branch - 1) * 0.12, baseY + 0.26 + branch * 0.08, z],
            );
            coral.rotation.z = (branch - 1.5) * 0.2;
            add(coral, 0.43 + cluster * 0.012 + branch * 0.002);
          }
        }
        for (let kelp = 0; kelp < 28; kelp += 1) {
          const angle = (kelp / 28) * Math.PI * 2 + 0.17;
          const radius = 4.4 + (kelp % 4) * 0.55;
          const blade = mesh(
            new THREE.CylinderGeometry(
              0.025,
              0.07,
              0.75 + (kelp % 3) * 0.23,
              6,
            ),
            materials.foliage,
            [
              centerX + Math.cos(angle) * radius,
              baseY + 0.3,
              centerZ + Math.sin(angle) * radius,
            ],
          );
          blade.rotation.z = Math.sin(kelp) * 0.2;
          add(blade, 0.59 + kelp * 0.008);
        }
        for (let house = 0; house < 5; house += 1) {
          const angle = (house / 5) * Math.PI * 2 + 0.35;
          const x = centerX + Math.cos(angle) * 5.1;
          const z = centerZ + Math.sin(angle) * 4.0;
          add(
            mesh(new THREE.SphereGeometry(0.72, 14, 9), materials.pearl, [
              x,
              baseY + 0.7,
              z,
            ]),
            0.72 + house * 0.024,
          );
          const doorway = mesh(
            new THREE.BoxGeometry(0.3, 0.58, 0.08),
            materials.darkWood,
            [x, baseY + 0.48, z + 0.7],
          );
          doorway.rotation.y = -angle;
          add(doorway, 0.735 + house * 0.024);
          add(
            mesh(
              new THREE.ConeGeometry(0.86, 0.62, 12),
              house % 2 ? materials.red : materials.teal,
              [x, baseY + 1.5, z],
            ),
            0.746 + house * 0.024,
          );
        }
        const manta = new THREE.Group();
        manta.position.set(centerX + 1.8, baseY + 1.55, centerZ + 4.2);
        const leftWing = mesh(
          new THREE.ConeGeometry(1.15, 2.1, 3),
          materials.teal,
          [-0.9, 0, 0],
        );
        const rightWing = mesh(
          new THREE.ConeGeometry(1.15, 2.1, 3),
          materials.teal,
          [0.9, 0, 0],
        );
        leftWing.rotation.z = Math.PI / 2;
        rightWing.rotation.z = -Math.PI / 2;
        manta.add(
          leftWing,
          rightWing,
          mesh(
            new THREE.SphereGeometry(0.42, 12, 8),
            materials.pearl,
            [0, 0, 0],
          ),
        );
        manta.add(
          mesh(
            new THREE.CylinderGeometry(0.035, 0.12, 2.4, 7),
            materials.teal,
            [0, 0, -1.2],
          ),
        );
        add(manta, 0.9);
        moving.signatures.push({ biome, object: manta, revealAt: 0.9 });
      } else if (biome === 'volcanic') {
        // Emberforge is assembled from basalt courses around visible molten canals and a working central forge.
        for (let ring = 0; ring < 4; ring += 1) {
          for (let block = 0; block < 20 - ring * 2; block += 1) {
            const count = 20 - ring * 2;
            const angle = (block / count) * Math.PI * 2;
            const radius = 5.5 - ring * 1.12;
            const stone = mesh(
              new THREE.BoxGeometry(0.82, 0.38, 0.62),
              ring === 3 ? materials.iron : materials.rock,
              [
                centerX + Math.cos(angle) * radius,
                baseY + 0.2 + ring * 0.38,
                centerZ + Math.sin(angle) * radius,
              ],
            );
            stone.rotation.y = -angle;
            add(stone, 0.045 + ring * 0.1 + block * 0.004);
          }
        }
        const lavaRing = mesh(
          new THREE.TorusGeometry(4.25, 0.34, 8, 48),
          materials.lava,
          [centerX, baseY + 0.22, centerZ],
          false,
        );
        lavaRing.rotation.x = Math.PI / 2;
        add(lavaRing, 0.19);
        for (let canal = 0; canal < 6; canal += 1) {
          const angle = (canal / 6) * Math.PI * 2;
          const channel = mesh(
            new THREE.BoxGeometry(0.42, 0.12, 5.2),
            materials.lava,
            [
              centerX + Math.sin(angle) * 2.2,
              baseY + 0.18,
              centerZ + Math.cos(angle) * 2.2,
            ],
            false,
          );
          channel.rotation.y = angle;
          add(channel, 0.24 + canal * 0.012);
        }
        collider(centerX, baseY + 2.3, centerZ, 3.7, 4.6, 3.7, 0.38);
        for (let tier = 0; tier < 5; tier += 1) {
          add(
            mesh(
              new THREE.CylinderGeometry(
                1.25 - tier * 0.09,
                1.58 - tier * 0.08,
                0.72,
                12,
              ),
              tier % 2 ? materials.slate : materials.rock,
              [centerX, baseY + 0.42 + tier * 0.67, centerZ],
            ),
            0.34 + tier * 0.04,
          );
        }
        for (let arch = 0; arch < 8; arch += 1) {
          const angle = (arch / 8) * Math.PI * 2;
          const x = centerX + Math.cos(angle) * 2.9;
          const z = centerZ + Math.sin(angle) * 2.9;
          add(
            mesh(
              new THREE.CylinderGeometry(0.12, 0.18, 2.1, 7),
              materials.iron,
              [x, baseY + 1.15, z],
            ),
            0.53 + arch * 0.012,
          );
          const lintel = mesh(
            new THREE.BoxGeometry(1.3, 0.18, 0.32),
            materials.rock,
            [x, baseY + 2.25, z],
          );
          lintel.rotation.y = -angle;
          add(lintel, 0.54 + arch * 0.012);
        }
        const forgeCore = new THREE.Group();
        forgeCore.position.set(centerX, baseY + 4.1, centerZ);
        forgeCore.add(
          mesh(
            new THREE.SphereGeometry(0.48, 14, 10),
            materials.lava,
            [0, 0, 0],
            false,
          ),
        );
        for (let ring = 0; ring < 3; ring += 1) {
          const orbit = mesh(
            new THREE.TorusGeometry(0.72 + ring * 0.27, 0.055, 7, 28),
            materials.copper,
            [0, 0, 0],
          );
          orbit.rotation.set(ring * 0.72, ring * 0.54, ring * 0.31);
          forgeCore.add(orbit);
        }
        add(forgeCore, 0.68);
        moving.signatures.push({ biome, object: forgeCore, revealAt: 0.68 });
        for (let tool = 0; tool < 18; tool += 1) {
          const angle = (tool / 18) * Math.PI * 2;
          const x = centerX + Math.cos(angle) * 6.4;
          const z = centerZ + Math.sin(angle) * 6.4;
          add(
            mesh(
              new THREE.CylinderGeometry(0.035, 0.06, 1.25, 6),
              materials.iron,
              [x, baseY + 0.7, z],
            ),
            0.73 + tool * 0.009,
          );
          add(
            mesh(
              new THREE.BoxGeometry(0.34, 0.18, 0.2),
              tool % 3 ? materials.copper : materials.rock,
              [x, baseY + 1.34, z],
            ),
            0.735 + tool * 0.009,
          );
        }
        for (let shard = 0; shard < 16; shard += 1) {
          const angle = (shard / 16) * Math.PI * 2;
          add(
            mesh(
              new THREE.ConeGeometry(
                0.22 + (shard % 3) * 0.07,
                1.1 + (shard % 4) * 0.38,
                5,
              ),
              materials.slate,
              [
                centerX + Math.cos(angle) * 7.2,
                baseY + 0.58,
                centerZ + Math.sin(angle) * 7.2,
              ],
            ),
            0.87 + shard * 0.006,
          );
        }
      } else if (biome === 'desert') {
        // The Mirage Archive emerges from excavated ruins, shaded courtyards, wind towers and a working sundial.
        for (let tile = 0; tile < 42; tile += 1) {
          const row = Math.floor(tile / 7);
          const column = tile % 7;
          const slab = mesh(
            new THREE.BoxGeometry(0.86, 0.12, 0.76),
            tile % 5 === 0 ? materials.rock : materials.sand,
            [
              centerX - 2.75 + column * 0.92,
              baseY + 0.08,
              centerZ - 2.05 + row * 0.82,
            ],
          );
          slab.rotation.y =
            (hash01(rootSeed, biome, 'court', tile) - 0.5) * 0.08;
          add(slab, 0.04 + tile * 0.0045);
        }
        collider(centerX, baseY + 1.7, centerZ, 4.2, 3.4, 3.4, 0.24);
        for (let tier = 0; tier < 4; tier += 1) {
          add(
            mesh(
              new THREE.BoxGeometry(4.2 - tier * 0.62, 0.68, 3.4 - tier * 0.5),
              tier % 2 ? materials.cream : materials.sand,
              [centerX, baseY + 0.38 + tier * 0.64, centerZ],
            ),
            0.23 + tier * 0.045,
          );
        }
        for (let alcove = 0; alcove < 10; alcove += 1) {
          const angle = (alcove / 10) * Math.PI * 2;
          const x = centerX + Math.cos(angle) * 2.08;
          const z = centerZ + Math.sin(angle) * 1.68;
          const niche = mesh(
            new THREE.BoxGeometry(0.4, 0.78, 0.08),
            materials.darkWood,
            [x, baseY + 1.12, z],
          );
          niche.rotation.y = -angle;
          add(niche, 0.38 + alcove * 0.008);
        }
        for (let tower = 0; tower < 4; tower += 1) {
          const angle = (tower / 4) * Math.PI * 2 + Math.PI / 4;
          const x = centerX + Math.cos(angle) * 4.25;
          const z = centerZ + Math.sin(angle) * 4.25;
          for (let tier = 0; tier < 5; tier += 1)
            add(
              mesh(
                new THREE.BoxGeometry(
                  0.82 - tier * 0.045,
                  0.72,
                  0.82 - tier * 0.045,
                ),
                materials.sand,
                [x, baseY + 0.4 + tier * 0.68, z],
              ),
              0.46 + tower * 0.05 + tier * 0.007,
            );
          for (let slit = 0; slit < 4; slit += 1) {
            const vane = mesh(
              new THREE.BoxGeometry(0.06, 0.74, 0.52),
              materials.teal,
              [x, baseY + 3.65, z],
            );
            vane.rotation.y = (slit * Math.PI) / 2;
            add(vane, 0.5 + tower * 0.05 + slit * 0.004);
          }
        }
        for (let ray = 0; ray < 24; ray += 1) {
          const angle = (ray / 24) * Math.PI * 2;
          const length = ray % 3 === 0 ? 6.8 : 5.9;
          const marker = mesh(
            new THREE.BoxGeometry(0.1, 0.07, length),
            ray % 3 === 0 ? materials.gold : materials.copper,
            [
              centerX + (Math.sin(angle) * length) / 2,
              baseY + 0.18,
              centerZ + (Math.cos(angle) * length) / 2,
            ],
          );
          marker.rotation.y = angle;
          add(marker, 0.67 + ray * 0.006);
        }
        const gnomon = mesh(
          new THREE.ConeGeometry(0.34, 5.2, 4),
          materials.iron,
          [centerX, baseY + 2.66, centerZ],
        );
        gnomon.rotation.z = -0.38;
        add(gnomon, 0.79);
        const oasisMaterial = new THREE.MeshPhysicalMaterial({
          color: '#3ba2a4',
          transparent: true,
          opacity: 0.82,
          roughness: 0.18,
        });
        const oasis = mesh(
          new THREE.CircleGeometry(2.1, 36),
          oasisMaterial,
          [centerX - 5.3, baseY + 0.13, centerZ + 3.6],
          false,
        );
        oasis.rotation.x = -Math.PI / 2;
        add(oasis, 0.81);
        for (let palm = 0; palm < 9; palm += 1) {
          const angle = (palm / 9) * Math.PI * 2;
          const x = centerX - 5.3 + Math.cos(angle) * 2.5;
          const z = centerZ + 3.6 + Math.sin(angle) * 2.1;
          add(
            mesh(
              new THREE.CylinderGeometry(0.08, 0.15, 2.45, 8),
              materials.bark,
              [x, baseY + 1.25, z],
            ),
            0.83 + palm * 0.012,
          );
          for (let frond = 0; frond < 6; frond += 1) {
            const leaf = mesh(
              new THREE.ConeGeometry(0.16, 1.3, 5),
              materials.foliage,
              [
                x + Math.cos((frond / 6) * Math.PI * 2) * 0.48,
                baseY + 2.63,
                z + Math.sin((frond / 6) * Math.PI * 2) * 0.48,
              ],
            );
            leaf.rotation.z = Math.PI / 2.6;
            leaf.rotation.y = (-frond / 6) * Math.PI * 2;
            add(leaf, 0.84 + palm * 0.012 + frond * 0.001);
          }
        }
      } else if (biome === 'marsh') {
        // Glowfen is built pile by pile above the water, with boardwalks, lily gardens and a root-woven chapel.
        for (let plank = 0; plank < 52; plank += 1) {
          const t = plank / 51;
          const angle = t * Math.PI * 1.55 - 0.72;
          const radius = 2.4 + t * 5.2;
          const x = centerX + Math.cos(angle) * radius;
          const z = centerZ + Math.sin(angle) * radius;
          const board = mesh(
            new THREE.BoxGeometry(0.92, 0.1, 0.28),
            plank % 7 === 0 ? materials.teal : materials.bark,
            [x, baseY + 0.52, z],
          );
          board.rotation.y = -angle + Math.PI / 2;
          add(board, 0.035 + plank * 0.0052);
          if (plank % 3 === 0)
            add(
              mesh(
                new THREE.CylinderGeometry(0.045, 0.08, 1.35, 6),
                materials.darkWood,
                [x, baseY - 0.08, z],
              ),
              0.04 + plank * 0.0052,
            );
        }
        for (let pool = 0; pool < 5; pool += 1) {
          const angle = (pool / 5) * Math.PI * 2 + 0.25;
          const poolMesh = mesh(
            new THREE.CircleGeometry(1.05 + pool * 0.13, 30),
            new THREE.MeshStandardMaterial({
              color: pool % 2 ? '#42a98a' : '#337d82',
              emissive: '#2c856e',
              emissiveIntensity: 0.42,
              transparent: true,
              opacity: 0.78,
            }),
            [
              centerX + Math.cos(angle) * 4.5,
              baseY + 0.08,
              centerZ + Math.sin(angle) * 4.0,
            ],
            false,
          );
          poolMesh.rotation.x = -Math.PI / 2;
          add(poolMesh, 0.31 + pool * 0.02);
        }
        for (let pad = 0; pad < 34; pad += 1) {
          const angle = (pad / 34) * Math.PI * 2;
          const radius = 2.8 + (pad % 6) * 0.75;
          const lily = mesh(
            new THREE.CircleGeometry(0.22 + (pad % 4) * 0.06, 12),
            pad % 5 === 0 ? materials.bloom : materials.foliage,
            [
              centerX + Math.cos(angle) * radius,
              baseY + 0.16,
              centerZ + Math.sin(angle) * radius,
            ],
            false,
          );
          lily.rotation.x = -Math.PI / 2;
          add(lily, 0.37 + pad * 0.008);
        }
        for (let house = 0; house < 6; house += 1) {
          const angle = (house / 6) * Math.PI * 2 + 0.52;
          const x = centerX + Math.cos(angle) * 4.3;
          const z = centerZ + Math.sin(angle) * 3.7;
          for (const dx of [-0.62, 0.62])
            for (const dz of [-0.48, 0.48])
              add(
                mesh(
                  new THREE.CylinderGeometry(0.055, 0.09, 2.0, 6),
                  materials.darkWood,
                  [x + dx, baseY + 0.58, z + dz],
                ),
                0.51 + house * 0.038 + (dx + dz + 2) * 0.002,
              );
          add(
            mesh(new THREE.BoxGeometry(1.65, 0.16, 1.34), materials.bark, [
              x,
              baseY + 1.52,
              z,
            ]),
            0.54 + house * 0.038,
          );
          add(
            mesh(
              new THREE.BoxGeometry(1.48, 1.08, 1.18),
              house % 2 ? materials.cream : materials.teal,
              [x, baseY + 2.12, z],
            ),
            0.55 + house * 0.038,
          );
          add(
            mesh(new THREE.ConeGeometry(1.12, 0.82, 8), materials.foliageDark, [
              x,
              baseY + 3.06,
              z,
            ]),
            0.565 + house * 0.038,
          );
        }
        collider(centerX, baseY + 2.25, centerZ, 3.35, 4.5, 3.35, 0.62);
        for (let root = 0; root < 18; root += 1) {
          const angle = (root / 18) * Math.PI * 2;
          const archRoot = mesh(
            new THREE.CylinderGeometry(0.11, 0.24, 3.4, 7),
            materials.bark,
            [
              centerX + Math.cos(angle) * 1.5,
              baseY + 1.64,
              centerZ + Math.sin(angle) * 1.5,
            ],
          );
          archRoot.rotation.z = 0.55;
          archRoot.rotation.y = -angle;
          add(archRoot, 0.62 + root * 0.012);
        }
        add(
          mesh(new THREE.ConeGeometry(2.25, 1.2, 14), materials.foliageDark, [
            centerX,
            baseY + 4.15,
            centerZ,
          ]),
          0.79,
        );
        for (let lantern = 0; lantern < 24; lantern += 1) {
          const angle = (lantern / 24) * Math.PI * 2;
          const radius = 2.15 + (lantern % 3) * 1.25;
          add(
            mesh(
              new THREE.SphereGeometry(0.09 + (lantern % 2) * 0.035, 8, 6),
              lantern % 3 ? materials.gold : materials.crystal,
              [
                centerX + Math.cos(angle) * radius,
                baseY + 1.2 + (lantern % 5) * 0.34,
                centerZ + Math.sin(angle) * radius,
              ],
              false,
            ),
            0.81 + lantern * 0.007,
          );
        }
      } else if (biome === 'crystal') {
        // Prismfall grows from an impact garden into modular labs, levitating sculptures and a responsive signal spire.
        for (let shard = 0; shard < 48; shard += 1) {
          const angle =
            (shard / 48) * Math.PI * 2 +
            hash01(rootSeed, biome, 'shard-angle', shard) * 0.1;
          const radius = 2.6 + (shard % 8) * 0.73;
          const height =
            0.75 + hash01(rootSeed, biome, 'shard-height', shard) * 2.7;
          const crystal = mesh(
            new THREE.ConeGeometry(0.14 + height * 0.045, height, 5),
            shard % 4 === 0 ? materials.pearl : materials.crystal,
            [
              centerX + Math.cos(angle) * radius,
              baseY + height / 2,
              centerZ + Math.sin(angle) * radius,
            ],
          );
          crystal.rotation.z =
            (hash01(rootSeed, biome, 'shard-lean', shard) - 0.5) * 0.34;
          add(crystal, 0.035 + shard * 0.008);
        }
        for (let pod = 0; pod < 7; pod += 1) {
          const angle = (pod / 7) * Math.PI * 2 + 0.3;
          const x = centerX + Math.cos(angle) * 4.45;
          const z = centerZ + Math.sin(angle) * 3.75;
          add(
            mesh(
              new THREE.CylinderGeometry(0.95, 1.08, 0.32, 10),
              materials.iron,
              [x, baseY + 0.23, z],
            ),
            0.42 + pod * 0.032,
          );
          add(
            mesh(
              new THREE.CylinderGeometry(0.82, 0.94, 1.2, 10),
              pod % 2 ? materials.white : materials.violet,
              [x, baseY + 0.98, z],
            ),
            0.43 + pod * 0.032,
          );
          add(
            mesh(
              new THREE.SphereGeometry(
                0.86,
                14,
                8,
                0,
                Math.PI * 2,
                0,
                Math.PI / 2,
              ),
              materials.glass,
              [x, baseY + 1.6, z],
              false,
            ),
            0.445 + pod * 0.032,
          );
          const airlock = mesh(
            new THREE.BoxGeometry(0.42, 0.7, 0.08),
            materials.teal,
            [x, baseY + 0.78, z + 0.9],
          );
          airlock.rotation.y = -angle;
          add(airlock, 0.452 + pod * 0.032);
        }
        for (let bridge = 0; bridge < 28; bridge += 1) {
          const angle = (bridge / 28) * Math.PI * 2;
          const radius = 2.05;
          const plate = mesh(
            new THREE.BoxGeometry(0.48, 0.1, 0.82),
            bridge % 4 === 0 ? materials.glass : materials.iron,
            [
              centerX + Math.cos(angle) * radius,
              baseY + 0.44,
              centerZ + Math.sin(angle) * radius,
            ],
          );
          plate.rotation.y = -angle;
          add(plate, 0.58 + bridge * 0.006);
        }
        collider(centerX, baseY + 3.4, centerZ, 2.15, 6.8, 2.15, 0.62);
        for (let tier = 0; tier < 7; tier += 1) {
          add(
            mesh(
              new THREE.CylinderGeometry(
                0.48 - tier * 0.035,
                0.7 - tier * 0.04,
                0.82,
                8,
              ),
              tier % 2 ? materials.iron : materials.violet,
              [centerX, baseY + 0.46 + tier * 0.76, centerZ],
            ),
            0.61 + tier * 0.032,
          );
          const ring = mesh(
            new THREE.TorusGeometry(0.84 - tier * 0.04, 0.045, 7, 24),
            tier % 2 ? materials.crystal : materials.copper,
            [centerX, baseY + 0.88 + tier * 0.76, centerZ],
          );
          ring.rotation.x = Math.PI / 2;
          add(ring, 0.622 + tier * 0.032);
        }
        const signal = new THREE.Group();
        signal.position.set(centerX, baseY + 6.05, centerZ);
        signal.add(
          mesh(
            new THREE.SphereGeometry(0.32, 12, 9),
            materials.crystal,
            [0, 0, 0],
            false,
          ),
        );
        for (let orbit = 0; orbit < 3; orbit += 1) {
          const ring = mesh(
            new THREE.TorusGeometry(0.65 + orbit * 0.23, 0.04, 7, 28),
            orbit === 1 ? materials.pearl : materials.copper,
            [0, 0, 0],
          );
          ring.rotation.set(orbit * 0.68, orbit * 0.52, orbit * 0.3);
          signal.add(ring);
        }
        add(signal, 0.84);
        moving.signatures.push({ biome, object: signal, revealAt: 0.84 });
        for (let orb = 0; orb < 18; orb += 1) {
          const angle = (orb / 18) * Math.PI * 2;
          const radius = 2.9 + (orb % 4) * 0.72;
          add(
            mesh(
              new THREE.SphereGeometry(0.12 + (orb % 3) * 0.045, 10, 8),
              orb % 3 ? materials.crystal : materials.pearl,
              [
                centerX + Math.cos(angle) * radius,
                baseY + 1.5 + Math.sin(orb * 1.7) * 0.75,
                centerZ + Math.sin(angle) * radius,
              ],
              false,
            ),
            0.86 + orb * 0.007,
          );
        }
      }
    }

    BIOME_ATLAS.forEach(({ id }) => buildBiomeSignature(id));

    // Every district receives a small, genuinely enterable residence/workshop.
    // The pooled primitives keep the ten detailed interiors affordable while
    // addPiece still lets every plank, wall, furnishing and ornament arrive on
    // its own biome-progress beat.
    const districtUnitBox = new THREE.BoxGeometry(1, 1, 1);
    const districtUnitCylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
    const districtUnitSphere = new THREE.SphereGeometry(1, 9, 7);
    const districtUnitCone = new THREE.ConeGeometry(1, 1, 7);
    const districtUnitRing = new THREE.TorusGeometry(1, 0.16, 6, 16);
    const districtResidenceNames: Record<BiomeId, string> = {
      alpine: 'Cairn & Compass Lodge',
      autumn: 'Copperleaf Bindery',
      coastal: 'Saltglass Boatwright',
      coral: 'Pearlwake Shellwright',
      crystal: 'Prism Signal Lab',
      desert: 'Saffron Wind Atelier',
      marsh: 'Reedlight Apothecary',
      meadow: 'Bramble & Beam Workshop',
      moonlit: 'Lumen Orrery House',
      volcanic: 'Cinderbell Smithy',
    };

    function buildDistrictResidence(biome: BiomeId) {
      const district = districtWorldPosition(biome);
      const centerX = district.x;
      const centerZ = district.z - 14;
      const width = 5.25;
      const depth = 4.55;
      const highDetail = biome === config.biome;
      const sampledGround = [
        [0, 0],
        [-width / 2, -depth / 2],
        [width / 2, -depth / 2],
        [-width / 2, depth / 2],
        [width / 2, depth / 2],
      ].map(([dx, dz]) => landmarkGround(centerX + dx, centerZ + dz));
      const baseY = Math.max(...sampledGround) + 0.04;
      const kit = materialKits[biome];
      const focus = new THREE.Vector3(centerX, baseY + 0.5, centerZ);
      const wall =
        biome === 'alpine' || biome === 'volcanic'
          ? kit.rock
          : biome === 'moonlit' || biome === 'crystal'
            ? kit.violet
            : biome === 'coastal' || biome === 'coral'
              ? kit.white
              : biome === 'desert'
                ? kit.sand
                : kit.cream;
      const roof =
        biome === 'alpine'
          ? kit.slate
          : biome === 'marsh'
            ? kit.foliageDark
            : biome === 'coral'
              ? kit.pearl
              : biome === 'crystal' || biome === 'moonlit'
                ? kit.violet
                : biome === 'volcanic'
                  ? kit.iron
                  : kit.red;
      const trim =
        biome === 'crystal'
          ? kit.copper
          : biome === 'coastal' || biome === 'coral'
            ? kit.teal
            : biome === 'volcanic'
              ? kit.iron
              : kit.darkWood;
      const accent =
        biome === 'volcanic'
          ? kit.lava
          : biome === 'crystal' || biome === 'moonlit'
            ? kit.crystal
            : biome === 'coral'
              ? kit.pearl
              : biome === 'desert' || biome === 'autumn'
                ? kit.pumpkin
                : kit.gold;
      const roofs: THREE.Object3D[] = [];
      const add = (object: THREE.Object3D, revealAt: number) =>
        addPiece(object, revealAt, focus, biome);
      const box = (
        size: [number, number, number],
        material: THREE.Material,
        position: [number, number, number],
        revealAt: number,
        collider = false,
        castShadow = true,
      ) => {
        const object = mesh(districtUnitBox, material, position, castShadow);
        object.scale.set(...size);
        add(object, revealAt);
        if (collider)
          addCollider(
            position[0],
            position[1],
            position[2],
            size[0],
            size[1],
            size[2],
            revealAt,
            biome,
          );
        return object;
      };
      const cylinder = (
        radius: number,
        height: number,
        material: THREE.Material,
        position: [number, number, number],
        revealAt: number,
        castShadow = true,
      ) => {
        const object = mesh(
          districtUnitCylinder,
          material,
          position,
          castShadow,
        );
        object.scale.set(radius, height, radius);
        return add(object, revealAt);
      };
      const sphere = (
        radius: number,
        material: THREE.Material,
        position: [number, number, number],
        revealAt: number,
      ) => {
        const object = mesh(districtUnitSphere, material, position, false);
        object.scale.setScalar(radius);
        return add(object, revealAt);
      };

      // Six individually fitted piers bridge small variations in the terrain.
      for (let pier = 0; pier < 6; pier += 1) {
        const dx = pier % 2 ? width / 2 - 0.42 : -width / 2 + 0.42;
        const dz = -depth / 2 + 0.42 + Math.floor(pier / 2) * 1.82;
        const ground = landmarkGround(centerX + dx, centerZ + dz);
        const pierHeight = Math.max(0.28, baseY + 0.2 - ground);
        box(
          [0.46, pierHeight, 0.46],
          biome === 'marsh' || biome === 'coastal' || biome === 'coral'
            ? trim
            : kit.rock,
          [centerX + dx, ground + pierHeight / 2, centerZ + dz],
          0.035 + pier * 0.006,
        );
      }

      const floorPlanks = highDetail ? 15 : 6;
      for (let plank = 0; plank < floorPlanks; plank += 1) {
        const z = centerZ - depth / 2 + (depth / floorPlanks) * (plank + 0.5);
        box(
          [width - 0.28, 0.1, depth / floorPlanks - 0.025],
          plank % 5 === 0 ? trim : kit.bark,
          [centerX, baseY + 0.25, z],
          0.07 + plank * 0.004,
        );
      }
      const porchPlanks = highDetail ? 7 : 3;
      for (let plank = 0; plank < porchPlanks; plank += 1)
        box(
          [width - 0.72, 0.1, 0.58 / porchPlanks - 0.018],
          kit.bark,
          [
            centerX,
            baseY + 0.24,
            centerZ + depth / 2 + 0.16 + plank * (0.58 / porchPlanks),
          ],
          0.112 + plank * 0.004,
        );
      box(
        [1.45, 0.16, 0.42],
        kit.rock,
        [centerX, baseY + 0.12, centerZ + depth / 2 + 0.78],
        0.145,
      );

      const wallBottom = baseY + 0.3;
      const lowerHeight = 2.24;
      const lowerY = wallBottom + lowerHeight / 2;
      const doorwayWidth = 1.28;
      const frontSegment = (width - doorwayWidth) / 2;
      const frontOffset = doorwayWidth / 2 + frontSegment / 2;
      box(
        [frontSegment, lowerHeight, 0.17],
        wall,
        [centerX - frontOffset, lowerY, centerZ + depth / 2],
        0.19,
        true,
      );
      box(
        [frontSegment, lowerHeight, 0.17],
        wall,
        [centerX + frontOffset, lowerY, centerZ + depth / 2],
        0.205,
        true,
      );
      // The high lintel leaves a full-height, collision-free door gap.
      box(
        [doorwayWidth, 0.34, 0.17],
        wall,
        [centerX, baseY + 2.37, centerZ + depth / 2],
        0.22,
        true,
      );
      box(
        [width, lowerHeight, 0.17],
        wall,
        [centerX, lowerY, centerZ - depth / 2],
        0.235,
        true,
      );
      box(
        [0.17, lowerHeight, depth],
        wall,
        [centerX - width / 2, lowerY, centerZ],
        0.25,
        true,
      );
      box(
        [0.17, lowerHeight, depth],
        wall,
        [centerX + width / 2, lowerY, centerZ],
        0.265,
        true,
      );

      // Exposed posts and rails keep the modular construction legible.
      for (const dx of [-width / 2 + 0.08, 0, width / 2 - 0.08]) {
        box(
          [0.12, 2.44, 0.12],
          trim,
          [centerX + dx, baseY + 1.49, centerZ + depth / 2 + 0.11],
          0.282 + (dx + width / 2) * 0.003,
        );
        if (highDetail)
          box(
            [0.12, 2.44, 0.12],
            trim,
            [centerX + dx, baseY + 1.49, centerZ - depth / 2 - 0.11],
            0.294 + (dx + width / 2) * 0.003,
          );
      }
      box(
        [width + 0.18, 0.12, 0.13],
        trim,
        [centerX, baseY + 0.36, centerZ + depth / 2 + 0.11],
        0.307,
      );
      for (const side of [-1, 1])
        box(
          [0.13, 2.38, 0.14],
          trim,
          [
            centerX + side * (doorwayWidth / 2 + 0.08),
            baseY + 1.48,
            centerZ + depth / 2 + 0.12,
          ],
          0.314 + (side > 0 ? 0.006 : 0),
        );

      // The leaf is permanently propped open, so the doorway reads clearly
      // from outside and never creates a hidden collision plane.
      const doorPivot = new THREE.Group();
      doorPivot.position.set(
        centerX - doorwayWidth / 2,
        baseY + 0.31,
        centerZ + depth / 2 + 0.14,
      );
      const doorLeaf = mesh(districtUnitBox, trim, [doorwayWidth / 2, 0.92, 0]);
      doorLeaf.scale.set(doorwayWidth - 0.09, 1.84, 0.11);
      const doorBrace = mesh(
        districtUnitBox,
        accent,
        [doorwayWidth / 2, 0.92, 0.065],
        false,
      );
      doorBrace.scale.set(0.07, 1.22, 0.06);
      doorBrace.rotation.z = -0.48;
      const doorKnob = mesh(
        districtUnitSphere,
        accent,
        [doorwayWidth - 0.18, 0.92, 0.13],
        false,
      );
      doorKnob.scale.setScalar(0.055);
      doorPivot.add(doorLeaf, doorBrace, doorKnob);
      doorPivot.rotation.y = -1.12;
      add(doorPivot, 0.328);

      const frontWindowX = [-1.66, 1.66];
      frontWindowX.forEach((dx, index) => {
        box(
          [0.72, 0.68, 0.045],
          kit.window,
          [centerX + dx, baseY + 1.48, centerZ + depth / 2 + 0.105],
          0.345 + index * 0.012,
          false,
          false,
        );
        box(
          [0.8, 0.08, 0.09],
          trim,
          [centerX + dx, baseY + 1.09, centerZ + depth / 2 + 0.13],
          0.35 + index * 0.012,
        );
        if (highDetail) {
          box(
            [0.07, 0.72, 0.07],
            trim,
            [centerX + dx, baseY + 1.48, centerZ + depth / 2 + 0.13],
            0.354 + index * 0.012,
          );
          box(
            [0.76, 0.06, 0.07],
            trim,
            [centerX + dx, baseY + 1.48, centerZ + depth / 2 + 0.13],
            0.358 + index * 0.012,
          );
        }
      });
      box(
        [0.045, 0.64, 0.76],
        kit.window,
        [centerX + width / 2 + 0.105, baseY + 1.5, centerZ - 0.82],
        0.378,
        false,
        false,
      );

      // Nine short treads lead to a usable loft and rear landing.
      const stairCount = 9;
      for (let step = 0; step < stairCount; step += 1) {
        const amount = step / (stairCount - 1);
        const height = 0.18 + amount * 1.98;
        box(
          [0.92, height, 0.31],
          step % 3 === 0 ? trim : kit.bark,
          [
            centerX - 1.78,
            baseY + 0.28 + height / 2,
            centerZ + 1.17 - amount * 2.5,
          ],
          0.395 + step * 0.009,
        );
      }
      if (highDetail)
        for (let post = 0; post < 5; post += 1) {
          const amount = post / 4;
          box(
            [0.045, 0.68, 0.045],
            trim,
            [
              centerX - 1.26,
              baseY + 0.88 + amount * 1.65,
              centerZ + 1.16 - amount * 2.48,
            ],
            0.43 + post * 0.008,
          );
        }

      const loftPlanks = highDetail ? 11 : 4;
      for (let plank = 0; plank < loftPlanks; plank += 1) {
        const z =
          centerZ -
          depth / 2 +
          0.18 +
          plank * ((depth - 0.36) / Math.max(1, loftPlanks - 1));
        box(
          [3.25, 0.1, highDetail ? 0.34 : 0.78],
          kit.bark,
          [centerX + 0.76, baseY + 2.43, z],
          0.48 + plank * 0.006,
        );
      }
      box(
        [1.28, 0.1, 0.88],
        kit.bark,
        [centerX - 1.76, baseY + 2.43, centerZ - 1.75],
        0.535,
      );

      // Knee walls contain the upper floor while the stair opening remains free.
      box(
        [width, 0.78, 0.16],
        wall,
        [centerX, baseY + 2.84, centerZ + depth / 2],
        0.55,
        true,
      );
      box(
        [width, 0.78, 0.16],
        wall,
        [centerX, baseY + 2.84, centerZ - depth / 2],
        0.562,
        true,
      );
      box(
        [0.16, 0.78, depth],
        wall,
        [centerX - width / 2, baseY + 2.84, centerZ],
        0.574,
        true,
      );
      box(
        [0.16, 0.78, depth],
        wall,
        [centerX + width / 2, baseY + 2.84, centerZ],
        0.586,
        true,
      );
      box(
        [0.68, 0.46, 0.045],
        kit.window,
        [centerX + 1.25, baseY + 2.88, centerZ + depth / 2 + 0.1],
        0.595,
        false,
        false,
      );

      // A working ground-floor bench, shelf wall, stools and hand tools.
      box(
        [1.78, 0.14, 0.7],
        kit.bark,
        [centerX + 1.08, baseY + 0.91, centerZ - 1.53],
        0.61,
        true,
      );
      for (const dx of [-0.73, 0.73])
        for (const dz of [-0.23, 0.23])
          box(
            [0.09, 0.65, 0.09],
            trim,
            [centerX + 1.08 + dx, baseY + 0.59, centerZ - 1.53 + dz],
            0.616 + (dx + dz + 2) * 0.002,
          );
      for (let shelf = 0; shelf < 3; shelf += 1)
        box(
          [1.55, 0.08, 0.28],
          trim,
          [centerX + 0.85, baseY + 1.28 + shelf * 0.39, centerZ - 2.02],
          0.635 + shelf * 0.008,
        );
      const smallProps = highDetail ? 8 : 2;
      for (let prop = 0; prop < smallProps; prop += 1) {
        cylinder(
          0.055 + (prop % 3) * 0.018,
          0.14 + (prop % 2) * 0.08,
          prop % 3 === 0 ? accent : prop % 3 === 1 ? kit.window : kit.copper,
          [
            centerX + 0.45 + (prop % 4) * 0.31,
            baseY + 1.09 + Math.floor(prop / 4) * 0.78,
            centerZ - 1.5,
          ],
          0.662 + prop * 0.004,
          false,
        );
      }
      box(
        [0.56, 0.09, 0.56],
        kit.bark,
        [centerX + 1.66, baseY + 0.62, centerZ + 0.15],
        0.69,
      );
      for (const dx of [-0.21, 0.21])
        for (const dz of [-0.21, 0.21])
          box(
            [0.06, 0.5, 0.06],
            trim,
            [centerX + 1.66 + dx, baseY + 0.41, centerZ + 0.15 + dz],
            0.694 + (dx + dz + 1) * 0.003,
          );

      // The loft is furnished as a tiny resident room rather than an empty shelf.
      box(
        [1.5, 0.24, 1.72],
        trim,
        [centerX + 1.35, baseY + 2.61, centerZ - 0.92],
        0.715,
        true,
      );
      box(
        [1.38, 0.16, 1.5],
        biome === 'moonlit' || biome === 'crystal' ? kit.violet : kit.cream,
        [centerX + 1.35, baseY + 2.8, centerZ - 0.92],
        0.724,
      );
      box(
        [1.38, 0.18, 0.4],
        accent,
        [centerX + 1.35, baseY + 2.88, centerZ - 1.46],
        0.732,
      );
      box(
        [0.72, 0.46, 0.62],
        kit.bark,
        [centerX + 1.82, baseY + 2.68, centerZ + 1.34],
        0.741,
        true,
      );
      box(
        [0.58, 0.07, 0.48],
        accent,
        [centerX + 1.82, baseY + 2.93, centerZ + 1.34],
        0.748,
      );

      const roofLeft = box(
        [3.2, 0.18, depth + 0.58],
        roof,
        [centerX - 1.2, baseY + 3.49, centerZ],
        0.765,
      );
      roofLeft.rotation.z = -0.53;
      const roofRight = box(
        [3.2, 0.18, depth + 0.58],
        roof,
        [centerX + 1.2, baseY + 3.49, centerZ],
        0.778,
      );
      roofRight.rotation.z = 0.53;
      roofs.push(roofLeft, roofRight);
      const ridge = box(
        [0.22, 0.2, depth + 0.68],
        accent,
        [centerX, baseY + 4.18, centerZ],
        0.793,
      );
      roofs.push(ridge);

      // Hanging sign and threshold lantern identify this as an inhabited place.
      box(
        [1.42, 0.4, 0.1],
        trim,
        [centerX - 1.58, baseY + 2.42, centerZ + depth / 2 + 0.42],
        0.81,
      );
      box(
        [0.06, 0.64, 0.06],
        kit.iron,
        [centerX + 0.9, baseY + 2.2, centerZ + depth / 2 + 0.38],
        0.818,
      );
      sphere(
        0.13,
        kit.gold,
        [centerX + 0.9, baseY + 1.92, centerZ + depth / 2 + 0.38],
        0.826,
      );

      // Each workshop gets one small silhouette and craft vignette unique to
      // its biome, all assembled from the same pooled low-poly primitives.
      if (biome === 'meadow') {
        for (let planter = 0; planter < (highDetail ? 5 : 2); planter += 1) {
          box(
            [0.42, 0.25, 0.34],
            kit.bark,
            [
              centerX - 1.05 + planter * 0.52,
              baseY + 0.4,
              centerZ + depth / 2 + 0.54,
            ],
            0.84 + planter * 0.008,
          );
          sphere(
            0.13,
            planter % 2 ? kit.bloom : kit.foliage,
            [
              centerX - 1.05 + planter * 0.52,
              baseY + 0.67,
              centerZ + depth / 2 + 0.54,
            ],
            0.844 + planter * 0.008,
          );
        }
      } else if (biome === 'alpine') {
        box(
          [0.48, 1.38, 0.48],
          kit.rock,
          [centerX + 1.78, baseY + 4.03, centerZ - 1.18],
          0.85,
        );
        box(
          [0.6, 0.14, 0.6],
          kit.snow,
          [centerX + 1.78, baseY + 4.77, centerZ - 1.18],
          0.862,
        );
      } else if (biome === 'autumn') {
        const books = highDetail ? 9 : 3;
        for (let book = 0; book < books; book += 1)
          box(
            [0.09 + (book % 2) * 0.025, 0.3 + (book % 3) * 0.06, 0.2],
            book % 2 ? kit.pumpkin : kit.red,
            [centerX + 0.05 + book * 0.13, baseY + 1.17, centerZ - 1.48],
            0.84 + book * 0.006,
            false,
            false,
          );
      } else if (biome === 'coastal') {
        const ring = mesh(
          districtUnitRing,
          kit.red,
          [centerX + 1.55, baseY + 1.5, centerZ + depth / 2 + 0.32],
          false,
        );
        ring.scale.setScalar(0.38);
        add(ring, 0.85);
        cylinder(
          0.045,
          2.25,
          kit.darkWood,
          [centerX - 2.15, baseY + 1.42, centerZ + 2.8],
          0.862,
        );
      } else if (biome === 'coral') {
        for (let branch = 0; branch < (highDetail ? 7 : 3); branch += 1) {
          const coral = mesh(
            districtUnitCone,
            branch % 2 ? kit.bloom : kit.pearl,
            [
              centerX - 1.5 + branch * 0.22,
              baseY + 0.66 + (branch % 3) * 0.08,
              centerZ + depth / 2 + 0.55,
            ],
            false,
          );
          coral.scale.set(0.09, 0.48 + (branch % 3) * 0.12, 0.09);
          coral.rotation.z = (branch - 3) * 0.08;
          add(coral, 0.84 + branch * 0.007);
        }
      } else if (biome === 'volcanic') {
        box(
          [1.05, 0.38, 0.75],
          kit.rock,
          [centerX - 0.65, baseY + 0.52, centerZ - 1.55],
          0.842,
          true,
        );
        box(
          [0.72, 0.07, 0.46],
          kit.lava,
          [centerX - 0.65, baseY + 0.75, centerZ - 1.55],
          0.855,
          false,
          false,
        );
        const hood = mesh(districtUnitCone, kit.iron, [
          centerX - 0.65,
          baseY + 1.62,
          centerZ - 1.55,
        ]);
        hood.scale.set(0.72, 0.9, 0.72);
        hood.rotation.z = Math.PI;
        add(hood, 0.87);
      } else if (biome === 'desert') {
        box(
          [3.4, 0.07, 1.25],
          kit.red,
          [centerX, baseY + 2.72, centerZ + depth / 2 + 0.78],
          0.842,
          false,
          false,
        );
        for (const dx of [-1.55, 1.55])
          cylinder(
            0.05,
            2.4,
            trim,
            [centerX + dx, baseY + 1.48, centerZ + depth / 2 + 0.78],
            0.853 + (dx > 0 ? 0.008 : 0),
          );
      } else if (biome === 'marsh') {
        for (let jar = 0; jar < (highDetail ? 7 : 3); jar += 1) {
          cylinder(
            0.08 + (jar % 2) * 0.02,
            0.18 + (jar % 3) * 0.05,
            jar % 2 ? kit.window : kit.bloom,
            [centerX + 0.35 + jar * 0.18, baseY + 1.13, centerZ - 1.5],
            0.84 + jar * 0.007,
            false,
          );
        }
        sphere(
          0.24,
          kit.foliage,
          [centerX - 2.05, baseY + 0.58, centerZ + depth / 2 + 0.68],
          0.89,
        );
      } else if (biome === 'moonlit') {
        const orrery = mesh(
          districtUnitRing,
          kit.copper,
          [centerX - 0.25, baseY + 1.28, centerZ - 1.52],
          false,
        );
        orrery.scale.setScalar(0.36);
        orrery.rotation.x = Math.PI / 2;
        add(orrery, 0.845);
        sphere(
          0.13,
          kit.crystal,
          [centerX - 0.25, baseY + 1.28, centerZ - 1.52],
          0.858,
        );
      } else {
        for (let shard = 0; shard < (highDetail ? 6 : 3); shard += 1) {
          const crystal = mesh(
            districtUnitCone,
            shard % 2 ? kit.crystal : kit.pearl,
            [
              centerX - 1.6 + shard * 0.42,
              baseY + 0.62 + (shard % 2) * 0.12,
              centerZ + depth / 2 + 0.62,
            ],
            false,
          );
          crystal.scale.set(
            0.13 + (shard % 3) * 0.035,
            0.72 + (shard % 3) * 0.18,
            0.13 + (shard % 3) * 0.035,
          );
          crystal.rotation.z = (shard - 2.5) * 0.07;
          add(crystal, 0.84 + shard * 0.008);
        }
      }

      if (!mobile) {
        const warmLight = new THREE.PointLight('#ffd68e', 0, 7.5, 2);
        warmLight.position.set(centerX, baseY + 1.72, centerZ + 0.2);
        scene.add(warmLight);
        districtInteriorLights.push({
          biome,
          light: warmLight,
          revealAt: 0.345,
        });
      }
      districtInteriors.push({
        baseY,
        biome,
        centerX,
        centerZ,
        depth,
        name: districtResidenceNames[biome],
        revealAt: 0.07,
        roofs,
        width,
      });
    }

    BIOME_ATLAS.forEach(({ id }) => buildDistrictResidence(id));

    const cottageX = 2.8;
    const cottageZ = -2.4;
    const cottageY = landmarkGround(cottageX, cottageZ);
    for (let index = 0; index < 12; index += 1) {
      const side = index % 4;
      const offset = Math.floor(index / 4) - 1;
      const x =
        side < 2 ? cottageX - 1.25 + side * 2.5 : cottageX + offset * 0.83;
      const z =
        side < 2
          ? cottageZ + offset * 0.75
          : cottageZ - 1.08 + (side - 2) * 2.16;
      addPiece(
        mesh(new THREE.BoxGeometry(0.72, 0.25, 0.58), materials.rock, [
          x,
          cottageY + 0.13,
          z,
        ]),
        0.04 + index * 0.006,
      );
    }
    const cottageWalls = [
      mesh(new THREE.BoxGeometry(2.75, 1.7, 0.18), materials.cream, [
        cottageX,
        cottageY + 1.05,
        cottageZ - 1.02,
      ]),
      mesh(new THREE.BoxGeometry(2.75, 1.7, 0.18), materials.cream, [
        cottageX,
        cottageY + 1.05,
        cottageZ + 1.02,
      ]),
      mesh(new THREE.BoxGeometry(0.18, 1.7, 2.05), materials.cream, [
        cottageX - 1.29,
        cottageY + 1.05,
        cottageZ,
      ]),
      mesh(new THREE.BoxGeometry(0.18, 1.7, 2.05), materials.cream, [
        cottageX + 1.29,
        cottageY + 1.05,
        cottageZ,
      ]),
    ];
    cottageWalls.forEach((wall, index) => addPiece(wall, 0.14 + index * 0.018));
    addCollider(cottageX, cottageY + 1.05, cottageZ, 2.75, 1.7, 2.05, 0.2);
    const roofLeft = mesh(
      new THREE.BoxGeometry(1.85, 0.16, 2.45),
      materials.red,
      [cottageX - 0.68, cottageY + 2.22, cottageZ],
    );
    roofLeft.rotation.z = -0.56;
    const roofRight = mesh(
      new THREE.BoxGeometry(1.85, 0.16, 2.45),
      materials.red,
      [cottageX + 0.68, cottageY + 2.22, cottageZ],
    );
    roofRight.rotation.z = 0.56;
    addPiece(roofLeft, 0.23);
    addPiece(roofRight, 0.25);
    const door = addPiece(
      mesh(new THREE.BoxGeometry(0.55, 1.05, 0.12), materials.darkWood, [
        cottageX,
        cottageY + 0.64,
        cottageZ + 1.13,
      ]),
      0.28,
    );
    for (const dx of [-0.78, 0.78])
      addPiece(
        mesh(new THREE.BoxGeometry(0.52, 0.48, 0.08), materials.window, [
          cottageX + dx,
          cottageY + 1.2,
          cottageZ + 1.14,
        ]),
        0.3 + (dx > 0 ? 0.012 : 0),
      );
    const chimney = addPiece(
      mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), materials.red, [
        cottageX + 0.75,
        cottageY + 2.55,
        cottageZ - 0.38,
      ]),
      0.34,
    );
    markSecret(chimney, 'chimney');
    door.userData.decorative = true;
    const mailbox = new THREE.Group();
    mailbox.position.set(
      cottageX - 2.05,
      landmarkGround(cottageX - 2.05, cottageZ + 1.5),
      cottageZ + 1.5,
    );
    mailbox.add(
      mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 0.92, 6),
        materials.darkWood,
        [0, 0.46, 0],
      ),
    );
    mailbox.add(
      mesh(
        new THREE.BoxGeometry(0.48, 0.34, 0.36),
        materials.red,
        [0, 0.92, 0],
      ),
    );
    addPiece(mailbox, 0.37);
    markSecret(mailbox, 'mailbox');

    const pathPoints: THREE.Vector3[] = [];
    for (let index = 0; index < 34; index += 1) {
      const t = index / 33;
      const x = -8 + t * 11.2;
      const z = 3.8 - Math.sin(t * Math.PI * 1.15) * 5.3;
      const y = landmarkGround(x, z);
      const stone = mesh(
        new THREE.CylinderGeometry(
          0.21 + hash01(rootSeed, 'path', index) * 0.1,
          0.24,
          0.08,
          7,
        ),
        materials.rock,
        [x, y + 0.05, z],
      );
      stone.rotation.y = hash01(rootSeed, 'path-rotation', index) * Math.PI;
      addPiece(stone, 0.07 + index * 0.0085);
      pathPoints.push(new THREE.Vector3(x, y, z));
    }

    const bridgeX = -3.6;
    const bridgeZ = 0.4;
    const bridgeY = Math.max(0.72, landmarkGround(bridgeX, bridgeZ) + 0.35);
    for (let index = 0; index < 13; index += 1) {
      const z = bridgeZ - 1.4 + index * 0.23;
      const plank = mesh(
        new THREE.BoxGeometry(1.85, 0.12, 0.19),
        materials.bark,
        [bridgeX, bridgeY + Math.sin((index / 12) * Math.PI) * 0.38, z],
      );
      plank.rotation.y = (hash01(rootSeed, 'bridge', index) - 0.5) * 0.06;
      addPiece(plank, 0.38 + index * 0.009);
    }
    for (const xOffset of [-0.78, 0.78]) {
      for (const zOffset of [-1.12, 1.12]) {
        addPiece(
          mesh(
            new THREE.CylinderGeometry(0.07, 0.1, 1.05, 7),
            materials.darkWood,
            [bridgeX + xOffset, bridgeY - 0.18, bridgeZ + zOffset],
          ),
          0.355 + (xOffset > 0 ? 0.008 : 0) + (zOffset > 0 ? 0.004 : 0),
        );
      }
    }
    for (const side of [-0.82, 0.82]) {
      for (let index = 0; index < 5; index += 1) {
        const z = bridgeZ - 1.2 + index * 0.6;
        addPiece(
          mesh(
            new THREE.CylinderGeometry(0.04, 0.05, 0.82, 6),
            materials.darkWood,
            [bridgeX + side, bridgeY + 0.55, z],
          ),
          0.5 + index * 0.012 + (side > 0 ? 0.006 : 0),
        );
      }
    }

    for (let index = 0; index < 11; index += 1) {
      const point = pathPoints[Math.min(pathPoints.length - 1, index * 3)];
      const lantern = new THREE.Group();
      lantern.position.set(
        point.x + (index % 2 ? -0.55 : 0.55),
        point.y,
        point.z,
      );
      lantern.add(
        mesh(
          new THREE.CylinderGeometry(0.025, 0.035, 0.9, 6),
          materials.iron,
          [0, 0.45, 0],
        ),
      );
      lantern.add(
        mesh(
          new THREE.SphereGeometry(0.11, 9, 7),
          materials.gold,
          [0, 0.93, 0],
        ),
      );
      addPiece(lantern, 0.61 + index * 0.014);
    }

    // Mosswick's mill-and-rail quarter remains on the connected continent even
    // while the timer is growing another district.
    {
      const windX = -1.5;
      const windZ = -8.8;
      const windY = landmarkGround(windX, windZ);
      const meadowFocus = new THREE.Vector3(
        districtWorldPosition('meadow').x,
        districtLevel('meadow'),
        districtWorldPosition('meadow').z,
      );
      const addMeadowPiece = (object: THREE.Object3D, revealAt: number) =>
        addPiece(object, revealAt, meadowFocus, 'meadow');
      addCollider(windX, windY + 1.55, windZ, 1.55, 3.1, 1.55, 0.72, 'meadow');
      for (let index = 0; index < 3; index += 1) {
        addMeadowPiece(
          mesh(
            new THREE.CylinderGeometry(
              0.58 - index * 0.08,
              0.79 - index * 0.08,
              0.92,
              10,
            ),
            materials.white,
            [windX, windY + 0.46 + index * 0.9, windZ],
          ),
          0.72 + index * 0.016,
        );
      }
      addMeadowPiece(
        mesh(new THREE.ConeGeometry(0.88, 0.78, 9), materials.red, [
          windX,
          windY + 3.08,
          windZ,
        ]),
        0.775,
      );
      const blades = new THREE.Group();
      blades.position.set(windX, windY + 2.33, windZ + 0.75);
      for (let index = 0; index < 4; index += 1) {
        const blade = mesh(
          new THREE.BoxGeometry(0.15, 2.15, 0.08),
          materials.darkWood,
          [0, 0.95, 0],
        );
        blade.rotation.z = (index * Math.PI) / 2;
        blades.add(blade);
      }
      const hub = mesh(
        new THREE.SphereGeometry(0.2, 10, 8),
        materials.gold,
        [0, 0, 0],
      );
      blades.add(hub);
      addMeadowPiece(blades, 0.81);
      markSecret(hub, 'windmill');
      moving.windmill = blades;

      const pond = mesh(
        new THREE.CircleGeometry(1.35, 32),
        waterMaterial.clone(),
        [-5.6, 0.09, 4.2],
        false,
      );
      pond.rotation.x = -Math.PI / 2;
      addMeadowPiece(pond, 0.54);
      const frog = addMeadowPiece(
        mesh(
          new THREE.SphereGeometry(0.14, 9, 7),
          materials.green,
          [-4.95, 0.25, 4.05],
        ),
        0.57,
      );
      markSecret(frog, 'pond');
      for (let reedIndex = 0; reedIndex < 18; reedIndex += 1) {
        const angle =
          (reedIndex / 18) * Math.PI * 2 +
          hash01(rootSeed, 'reed-angle', reedIndex) * 0.2;
        const radius = 1.05 + hash01(rootSeed, 'reed-radius', reedIndex) * 0.32;
        const reedHeight =
          0.38 + hash01(rootSeed, 'reed-height', reedIndex) * 0.34;
        addMeadowPiece(
          mesh(
            new THREE.CylinderGeometry(0.014, 0.022, reedHeight, 5),
            materials.green,
            [
              -5.6 + Math.cos(angle) * radius,
              0.1 + reedHeight / 2,
              4.2 + Math.sin(angle) * radius,
            ],
            false,
          ),
          0.545 + reedIndex * 0.003,
        );
      }

      for (let index = 0; index < 28; index += 1) {
        const x = -8.2 + index * 0.61;
        const railY = landmarkGround(x, 6.2);
        addMeadowPiece(
          mesh(new THREE.BoxGeometry(0.12, 0.08, 1.02), materials.darkWood, [
            x,
            railY + 0.1,
            6.2,
          ]),
          0.79 + index * 0.002,
        );
        for (const offset of [-0.36, 0.36]) {
          const rail = addMeadowPiece(
            mesh(new THREE.BoxGeometry(0.64, 0.08, 0.07), materials.iron, [
              x,
              railY + 0.16,
              6.2 + offset,
            ]),
            0.83 + index * 0.0018 + (offset > 0 ? 0.0008 : 0),
          );
          rail.castShadow = false;
        }
      }
      const train = new THREE.Group();
      train.position.set(-7, landmarkGround(-7, 6.2) + 0.25, 6.2);
      train.add(
        mesh(
          new THREE.BoxGeometry(1.05, 0.58, 0.64),
          materials.red,
          [0, 0.35, 0],
        ),
      );
      const boiler = mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.82, 10),
        materials.red,
        [-0.62, 0.44, 0],
      );
      boiler.rotation.z = Math.PI / 2;
      train.add(boiler);
      train.add(
        mesh(
          new THREE.CylinderGeometry(0.09, 0.14, 0.46, 8),
          materials.iron,
          [-0.82, 0.91, 0],
        ),
      );
      addMeadowPiece(train, 0.88);
      markSecret(train, 'train');
      moving.train = train;

      const stationX = 3.8;
      const stationZ = 5.35;
      const stationY = landmarkGround(stationX, stationZ);
      addCollider(
        stationX,
        stationY + 0.72,
        stationZ,
        2.35,
        1.44,
        1.5,
        0.862,
        'meadow',
      );
      addMeadowPiece(
        mesh(new THREE.BoxGeometry(2.35, 0.18, 1.5), materials.rock, [
          stationX,
          stationY + 0.09,
          stationZ,
        ]),
        0.862,
      );
      addMeadowPiece(
        mesh(new THREE.BoxGeometry(2.08, 1.05, 1.28), materials.cream, [
          stationX,
          stationY + 0.68,
          stationZ,
        ]),
        0.876,
      );
      const stationRoof = mesh(
        new THREE.ConeGeometry(1.58, 0.78, 4),
        materials.red,
        [stationX, stationY + 1.57, stationZ],
      );
      stationRoof.rotation.y = Math.PI / 4;
      addMeadowPiece(stationRoof, 0.892);
      addMeadowPiece(
        mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), materials.gold, [
          stationX,
          stationY + 0.82,
          stationZ + 0.69,
        ]),
        0.905,
      );
    }

    const lookoutX = 7.4;
    const lookoutZ = -5.2;
    const lookoutY = landmarkGround(lookoutX, lookoutZ);
    for (const dx of [-0.55, 0.55]) {
      for (const dz of [-0.55, 0.55]) {
        addPiece(
          mesh(
            new THREE.CylinderGeometry(0.06, 0.09, 2.3, 7),
            materials.darkWood,
            [lookoutX + dx, lookoutY + 1.15, lookoutZ + dz],
          ),
          0.905 + (dx > 0 ? 0.007 : 0) + (dz > 0 ? 0.003 : 0),
        );
      }
    }
    addPiece(
      mesh(new THREE.BoxGeometry(1.65, 0.16, 1.65), materials.bark, [
        lookoutX,
        lookoutY + 2.3,
        lookoutZ,
      ]),
      0.925,
    );
    const lookoutRoof = mesh(
      new THREE.ConeGeometry(1.18, 0.78, 4),
      materials.red,
      [lookoutX, lookoutY + 2.86, lookoutZ],
    );
    lookoutRoof.rotation.y = Math.PI / 4;
    addPiece(lookoutRoof, 0.94);

    const mushroom = new THREE.Group();
    mushroom.position.set(6.5, landmarkGround(6.5, 3.2), 3.2);
    mushroom.add(
      mesh(
        new THREE.CylinderGeometry(0.05, 0.07, 0.34, 7),
        materials.white,
        [0, 0.17, 0],
      ),
    );
    mushroom.add(
      mesh(
        new THREE.SphereGeometry(0.2, 9, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        materials.red,
        [0, 0.34, 0],
      ),
    );
    addPiece(mushroom, 0.94);
    markSecret(mushroom, 'mushroom');

    // All five deterministic satellite sites are stable from day one; their
    // reveal thresholds, not array length, make the settlement deepen over time.
    const satelliteCount = 5;
    for (
      let settlementIndex = 0;
      settlementIndex < satelliteCount;
      settlementIndex += 1
    ) {
      const angle = (settlementIndex / satelliteCount) * Math.PI * 2 + 0.72;
      const radius =
        10.5 + hash01(rootSeed, 'settlement-radius', settlementIndex) * 3.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = landmarkGround(x, z);
      const start = 0.48 + settlementIndex * 0.075;
      const settlementKind = (
        ['hamlet', 'railway', 'sanctuary', 'wilds'] as const
      )[settlementIndex % 4];
      if (settlementKind === 'hamlet') {
        addPiece(
          mesh(new THREE.BoxGeometry(1.5, 0.22, 1.28), materials.rock, [
            x,
            y + 0.11,
            z,
          ]),
          start,
        );
        addPiece(
          mesh(new THREE.BoxGeometry(1.38, 1.0, 1.16), materials.cream, [
            x,
            y + 0.68,
            z,
          ]),
          start + 0.012,
        );
        const roof = mesh(
          new THREE.ConeGeometry(1.08, 0.78, 4),
          materials.red,
          [x, y + 1.55, z],
        );
        roof.rotation.y = Math.PI / 4;
        addPiece(roof, start + 0.026);
        addPiece(
          mesh(new THREE.BoxGeometry(0.3, 0.52, 0.06), materials.darkWood, [
            x,
            y + 0.38,
            z + 0.61,
          ]),
          start + 0.038,
        );
      } else if (settlementKind === 'railway') {
        addPiece(
          mesh(new THREE.BoxGeometry(1.72, 0.72, 0.9), materials.bark, [
            x,
            y + 0.4,
            z,
          ]),
          start,
        );
        addPiece(
          mesh(new THREE.BoxGeometry(1.98, 0.12, 1.12), materials.red, [
            x,
            y + 0.81,
            z,
          ]),
          start + 0.014,
        );
        addPiece(
          mesh(
            new THREE.CylinderGeometry(0.045, 0.06, 1.65, 7),
            materials.iron,
            [x + 1.15, y + 0.82, z],
          ),
          start + 0.028,
        );
        addPiece(
          mesh(new THREE.SphereGeometry(0.12, 8, 6), materials.gold, [
            x + 1.15,
            y + 1.62,
            z,
          ]),
          start + 0.04,
        );
      } else if (settlementKind === 'sanctuary') {
        for (let pillar = -1; pillar <= 1; pillar += 1) {
          addPiece(
            mesh(
              new THREE.BoxGeometry(
                0.26,
                1.45 + (pillar === 0 ? 0.35 : 0),
                0.3,
              ),
              materials.rock,
              [x + pillar * 0.72, y + 0.82 + (pillar === 0 ? 0.17 : 0), z],
            ),
            start + (pillar + 1) * 0.012,
          );
        }
        addPiece(
          mesh(new THREE.BoxGeometry(1.82, 0.24, 0.42), materials.rock, [
            x,
            y + 1.68,
            z,
          ]),
          start + 0.045,
        );
        addPiece(
          mesh(new THREE.SphereGeometry(0.13, 8, 6), materials.gold, [
            x,
            y + 2.02,
            z,
          ]),
          start + 0.058,
        );
      } else {
        for (let stoneIndex = 0; stoneIndex < 6; stoneIndex += 1) {
          const stoneAngle = (stoneIndex / 6) * Math.PI * 2;
          const stone = mesh(
            new THREE.DodecahedronGeometry(
              0.25 +
                hash01(rootSeed, 'wild-stone', settlementIndex, stoneIndex) *
                  0.18,
              0,
            ),
            materials.rock,
            [
              x + Math.cos(stoneAngle) * 0.95,
              y + 0.25,
              z + Math.sin(stoneAngle) * 0.95,
            ],
          );
          stone.rotation.set(
            hash01(rootSeed, 'wild-rx', settlementIndex, stoneIndex),
            hash01(rootSeed, 'wild-ry', settlementIndex, stoneIndex) * Math.PI,
            0,
          );
          addPiece(stone, start + stoneIndex * 0.008);
        }
        addPiece(
          mesh(
            new THREE.CylinderGeometry(0.12, 0.19, 1.75, 7),
            materials.darkWood,
            [x, y + 0.88, z],
          ),
          start + 0.055,
        );
        addPiece(
          mesh(new THREE.ConeGeometry(0.72, 1.25, 8), materials.foliageDark, [
            x,
            y + 1.82,
            z,
          ]),
          start + 0.066,
        );
      }
    }

    function createPip(): PipRig {
      const root = new THREE.Group();
      const hips = new THREE.Group();
      hips.position.y = 0.48;
      root.add(hips);
      hips.add(
        mesh(
          new THREE.CylinderGeometry(0.22, 0.27, 0.48, 9),
          materials.gold,
          [0, 0.2, 0],
        ),
      );
      const scarf = mesh(
        new THREE.TorusGeometry(0.2, 0.035, 6, 14),
        materials.red,
        [0, 0.47, 0],
      );
      scarf.rotation.x = Math.PI / 2;
      hips.add(scarf);
      const head = mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        materials.skin,
        [0, 0.72, 0],
      );
      hips.add(head);
      const hair = mesh(
        new THREE.SphereGeometry(
          0.235,
          12,
          8,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.52,
        ),
        materials.darkWood,
        [0, 0.79, -0.015],
      );
      hips.add(hair);
      const hatBrim = mesh(
        new THREE.CylinderGeometry(0.31, 0.34, 0.08, 12),
        materials.green,
        [0, 0.94, 0],
      );
      const hatTop = mesh(
        new THREE.CylinderGeometry(0.2, 0.24, 0.24, 11),
        materials.green,
        [0, 1.08, 0],
      );
      hips.add(hatBrim, hatTop);
      const eyeMaterial = new THREE.MeshStandardMaterial({
        color: '#2c211d',
        roughness: 0.8,
      });
      const eyeLeft = mesh(
        new THREE.SphereGeometry(0.026, 7, 6),
        eyeMaterial,
        [-0.082, 0.74, 0.205],
        false,
      );
      const eyeRight = mesh(
        new THREE.SphereGeometry(0.026, 7, 6),
        eyeMaterial,
        [0.082, 0.74, 0.205],
        false,
      );
      hips.add(eyeLeft, eyeRight);
      const backpack = mesh(
        new THREE.BoxGeometry(0.38, 0.45, 0.2),
        materials.bark,
        [0, 0.28, -0.23],
      );
      hips.add(backpack);
      const legLeft = new THREE.Group();
      const legRight = new THREE.Group();
      legLeft.position.set(-0.12, 0.48, 0);
      legRight.position.set(0.12, 0.48, 0);
      for (const leg of [legLeft, legRight]) {
        leg.add(
          mesh(
            new THREE.CylinderGeometry(0.055, 0.065, 0.36, 7),
            materials.darkWood,
            [0, -0.18, 0],
          ),
        );
        leg.add(
          mesh(
            new THREE.BoxGeometry(0.15, 0.1, 0.24),
            materials.rock,
            [0, -0.38, 0.04],
          ),
        );
        root.add(leg);
      }
      const armLeft = new THREE.Group();
      const armRight = new THREE.Group();
      armLeft.position.set(-0.27, 0.77, 0);
      armRight.position.set(0.27, 0.77, 0);
      for (const arm of [armLeft, armRight]) {
        arm.add(
          mesh(
            new THREE.CylinderGeometry(0.045, 0.055, 0.38, 7),
            materials.skin,
            [0, -0.18, 0],
          ),
        );
        root.add(arm);
      }
      const trowel = mesh(
        new THREE.BoxGeometry(0.06, 0.34, 0.04),
        materials.darkWood,
        [0, -0.39, 0],
      );
      const blade = mesh(
        new THREE.ConeGeometry(0.09, 0.22, 4),
        materials.iron,
        [0, -0.63, 0],
      );
      armRight.add(trowel, blade);
      const carryBlock = mesh(
        new THREE.BoxGeometry(0.16, 0.11, 0.19),
        materialKits[config.biome].rock,
        [0, -0.43, 0.11],
        false,
      );
      carryBlock.visible = false;
      armLeft.add(carryBlock);
      root.scale.setScalar(1.08);
      root.traverse((child) => {
        if (child instanceof THREE.Mesh) child.castShadow = true;
      });
      return {
        armLeft,
        armRight,
        carryBlock,
        eyeLeft,
        eyeRight,
        legLeft,
        legRight,
        root,
        toolTip: blade,
      };
    }

    const pip = createPip();
    const spawnX = selectedDistrict.x + 7.4;
    const spawnZ = selectedDistrict.z + 5.6;
    pip.root.position.set(spawnX, landmarkGround(spawnX, spawnZ), spawnZ);
    scene.add(pip.root);

    // One pooled draw call makes Pip's work legible without adding a new
    // particle system or allocating objects while the timer is running.
    const workChipCount = Math.max(
      2,
      Math.round(
        (mobile ? 4 : 7) * Math.max(0.5, performanceProfile.particleScale),
      ),
    );
    const workChipMaterial = new THREE.MeshStandardMaterial({
      color: PALETTES[config.biome].bloom[0],
      emissive: PALETTES[config.biome].bloom[0],
      emissiveIntensity: 0.24,
      roughness: 0.78,
    });
    const workChips = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.25),
      workChipMaterial,
      workChipCount,
    );
    workChips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    workChips.castShadow = false;
    workChips.receiveShadow = false;
    workChips.frustumCulled = false;
    workChips.visible = false;
    scene.add(workChips);

    type LivingTownPieceRender = {
      biome: BiomeId;
      key: string;
      rotation: number;
      shape: 0 | 1 | 2;
      x: number;
      y: number;
      z: number;
    };
    const livingTownPieceGeometry = [
      new THREE.BoxGeometry(0.72, 0.34, 0.72),
      new THREE.CylinderGeometry(0.13, 0.2, 1, 6),
      new THREE.ConeGeometry(0.48, 0.58, 4),
    ] as const;
    const livingTownPieceMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.03,
      roughness: 0.82,
      vertexColors: true,
    });
    const livingTownPieceMeshes = livingTownPieceGeometry.map((geometry) => {
      const object = new THREE.InstancedMesh(
        geometry,
        livingTownPieceMaterial,
        MAX_LIVING_TOWN_PIECES,
      );
      object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      object.castShadow = false;
      object.receiveShadow = true;
      object.frustumCulled = false;
      object.count = 0;
      scene.add(object);
      return object;
    });
    const livingTownLandmarks = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.58, 0),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#7f6ba7',
        emissiveIntensity: 0.26,
        roughness: 0.64,
        vertexColors: true,
      }),
      MAX_LIVING_TOWN_LANDMARKS,
    );
    const livingTownHotspots = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.33, 0.07, 5, 10),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#d5ad55',
        emissiveIntensity: 0.2,
        roughness: 0.72,
        vertexColors: true,
      }),
      MAX_LIVING_TOWN_HOTSPOTS,
    );
    livingTownLandmarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    livingTownHotspots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    livingTownLandmarks.frustumCulled = false;
    livingTownHotspots.frustumCulled = false;
    livingTownLandmarks.count = 0;
    livingTownHotspots.count = 0;
    scene.add(livingTownLandmarks, livingTownHotspots);

    const livingTownColors = Object.fromEntries(
      BIOME_ATLAS.map((district) => [
        district.id,
        new THREE.Color(district.mapColor).lerp(
          new THREE.Color(district.accent),
          0.32,
        ),
      ]),
    ) as Record<BiomeId, THREE.Color>;
    const livingTownPieceInventory: LivingTownPieceRender[] = [];
    const livingTownDummy = new THREE.Object3D();
    let livingTownVisualSignature = '';
    let livingTownVisualInitialized = false;
    let newestLivingTownPieceKey = '';
    let newestLivingTownPieceStartedAt = 0;
    let livingTownVisualNeedsFinalFrame = false;
    let previousLivingTownPieceCounts = new Map<string, number>();

    function currentLivingTownVisualSignature() {
      const state = livingTownVisualStateRef.current;
      return [
        ...state.projects.map(
          (project) =>
            `${project.id}:${project.piecesBuilt}:${project.totalPieces}`,
        ),
        `landmarks:${state.landmarkIds.join(',')}`,
        `hotspots:${state.visitedHotspotIds.join(',')}`,
      ].join('|');
    }

    function rebuildLivingTownVisualInventory(now: number) {
      const state = livingTownVisualStateRef.current;
      const nextPieceCounts = new Map<string, number>();
      let newestKey = '';
      for (const project of state.projects) {
        const piecesBuilt = Math.min(
          project.totalPieces,
          Math.max(0, Math.floor(project.piecesBuilt)),
        );
        const previousCount =
          previousLivingTownPieceCounts.get(project.id) ?? 0;
        if (livingTownVisualInitialized && piecesBuilt > previousCount)
          newestKey = `${project.id}:${piecesBuilt - 1}`;
        nextPieceCounts.set(project.id, piecesBuilt);
      }
      previousLivingTownPieceCounts = nextPieceCounts;
      newestLivingTownPieceKey = newestKey;
      newestLivingTownPieceStartedAt = now;
      livingTownVisualNeedsFinalFrame = Boolean(newestKey);
      livingTownPieceInventory.length = 0;

      for (const project of state.projects) {
        const firstBiome = project.biomes[0];
        const secondBiome = project.biomes[1] ?? firstBiome;
        const firstCenter = districtWorldPosition(firstBiome);
        const secondCenter = districtWorldPosition(secondBiome);
        const piecesBuilt = Math.min(
          project.totalPieces,
          Math.max(0, Math.floor(project.piecesBuilt)),
        );
        const siteAngle =
          hash01(rootSeed, 'living-town-site-angle', project.id) * Math.PI * 2;
        const siteRadius =
          10.5 + hash01(rootSeed, 'living-town-site-radius', project.id) * 4;
        const siteX = firstCenter.x + Math.cos(siteAngle) * siteRadius;
        const siteZ = firstCenter.z + Math.sin(siteAngle) * siteRadius;
        const columns = Math.min(
          4,
          Math.max(2, Math.ceil(Math.sqrt(project.totalPieces))),
        );
        const rows = Math.ceil(project.totalPieces / columns);

        for (let index = 0; index < piecesBuilt; index += 1) {
          if (livingTownPieceInventory.length >= MAX_LIVING_TOWN_PIECES) break;
          let x = siteX;
          let z = siteZ;
          let rotation = siteAngle;
          let biome = firstBiome;
          if (project.kind === 'continental') {
            const amount = (index + 1) / (project.totalPieces + 1);
            const directionX = secondCenter.x - firstCenter.x;
            const directionZ = secondCenter.z - firstCenter.z;
            const distance = Math.max(1, Math.hypot(directionX, directionZ));
            const bendDirection =
              hash01(rootSeed, 'living-town-route-bend', project.id) < 0.5
                ? -1
                : 1;
            const bend = Math.sin(amount * Math.PI) * 2.1 * bendDirection;
            x =
              THREE.MathUtils.lerp(firstCenter.x, secondCenter.x, amount) +
              (-directionZ / distance) * bend;
            z =
              THREE.MathUtils.lerp(firstCenter.z, secondCenter.z, amount) +
              (directionX / distance) * bend;
            rotation = Math.atan2(directionX, directionZ);
            biome = amount < 0.5 ? firstBiome : secondBiome;
          } else {
            const localX = ((index % columns) - (columns - 1) / 2) * 0.9;
            const localZ = (Math.floor(index / columns) - (rows - 1) / 2) * 0.9;
            const cosine = Math.cos(siteAngle);
            const sine = Math.sin(siteAngle);
            x += localX * cosine - localZ * sine;
            z += localX * sine + localZ * cosine;
            rotation +=
              (hash01(
                rootSeed,
                'living-town-piece-rotation',
                project.id,
                index,
              ) -
                0.5) *
              0.32;
          }
          const shape = (
            project.kind === 'continental' ? index % 2 : index % 3
          ) as 0 | 1 | 2;
          const heightOffset = shape === 0 ? 0.17 : shape === 1 ? 0.5 : 0.29;
          livingTownPieceInventory.push({
            biome,
            key: `${project.id}:${index}`,
            rotation,
            shape,
            x,
            y: heightAt(x, z) + heightOffset,
            z,
          });
        }
      }

      let landmarkCount = 0;
      for (const landmarkId of state.landmarkIds) {
        if (landmarkCount >= MAX_LIVING_TOWN_LANDMARKS) break;
        const blueprint = ALL_TOWN_BLUEPRINTS.find(
          (definition) => definition.reward.id === landmarkId,
        );
        const expedition = TOWN_EXPEDITIONS.find(
          (definition) => definition.reward.id === landmarkId,
        );
        const landmarkBiome = blueprint?.biome ?? expedition?.biome;
        if (!landmarkBiome) continue;
        const center = districtWorldPosition(landmarkBiome);
        const angle =
          hash01(rootSeed, 'living-town-landmark-angle', landmarkId) *
          Math.PI *
          2;
        const radius =
          16 + hash01(rootSeed, 'living-town-landmark-radius', landmarkId) * 4;
        const x = center.x + Math.cos(angle) * radius;
        const z = center.z + Math.sin(angle) * radius;
        livingTownDummy.position.set(x, heightAt(x, z) + 0.78, z);
        livingTownDummy.rotation.set(0, angle + Math.PI / 4, 0);
        livingTownDummy.scale.setScalar(1);
        livingTownDummy.updateMatrix();
        livingTownLandmarks.setMatrixAt(landmarkCount, livingTownDummy.matrix);
        livingTownLandmarks.setColorAt(
          landmarkCount,
          livingTownColors[landmarkBiome],
        );
        landmarkCount += 1;
      }
      livingTownLandmarks.count = landmarkCount;
      livingTownLandmarks.instanceMatrix.needsUpdate = true;
      if (livingTownLandmarks.instanceColor)
        livingTownLandmarks.instanceColor.needsUpdate = true;

      let hotspotCount = 0;
      for (const hotspotId of state.visitedHotspotIds) {
        if (hotspotCount >= MAX_LIVING_TOWN_HOTSPOTS) break;
        const hotspot = TOWN_HOTSPOTS.find(
          (definition) => definition.id === hotspotId,
        );
        if (!hotspot) continue;
        const center = districtWorldPosition(hotspot.biome);
        const angle =
          hash01(rootSeed, 'living-town-hotspot-angle', hotspotId) *
          Math.PI *
          2;
        const radius =
          7 + hash01(rootSeed, 'living-town-hotspot-radius', hotspotId) * 8;
        const x = center.x + Math.cos(angle) * radius;
        const z = center.z + Math.sin(angle) * radius;
        livingTownDummy.position.set(x, heightAt(x, z) + 0.12, z);
        livingTownDummy.rotation.set(Math.PI / 2, 0, angle);
        livingTownDummy.scale.setScalar(1);
        livingTownDummy.updateMatrix();
        livingTownHotspots.setMatrixAt(hotspotCount, livingTownDummy.matrix);
        livingTownHotspots.setColorAt(
          hotspotCount,
          livingTownColors[hotspot.biome],
        );
        hotspotCount += 1;
      }
      livingTownHotspots.count = hotspotCount;
      livingTownHotspots.instanceMatrix.needsUpdate = true;
      if (livingTownHotspots.instanceColor)
        livingTownHotspots.instanceColor.needsUpdate = true;
      worldElement.dataset.livingTownLandmarks = String(landmarkCount);
      worldElement.dataset.livingTownHotspots = String(hotspotCount);
      livingTownVisualInitialized = true;
    }

    function applyLivingTownPieceMatrices(now: number) {
      const counts = [0, 0, 0];
      const elapsedSinceNewest = now - newestLivingTownPieceStartedAt;
      const newestProgress = reduceMotion
        ? 1
        : THREE.MathUtils.clamp(elapsedSinceNewest / 850, 0, 1);
      const easedNewestProgress = 1 - (1 - newestProgress) ** 3;
      for (const piece of livingTownPieceInventory) {
        const object = livingTownPieceMeshes[piece.shape];
        const instanceIndex = counts[piece.shape];
        if (instanceIndex >= MAX_LIVING_TOWN_PIECES) continue;
        counts[piece.shape] += 1;
        const newest = piece.key === newestLivingTownPieceKey;
        const reveal = newest ? easedNewestProgress : 1;
        const pulse =
          newest && !reduceMotion
            ? Math.sin(newestProgress * Math.PI) * 0.12
            : 0;
        livingTownDummy.position.set(
          piece.x,
          piece.y - (1 - reveal) * 0.62,
          piece.z,
        );
        livingTownDummy.rotation.set(0, piece.rotation, 0);
        livingTownDummy.scale.setScalar(
          newest ? 0.08 + reveal * 0.92 + pulse : 1,
        );
        livingTownDummy.updateMatrix();
        object.setMatrixAt(instanceIndex, livingTownDummy.matrix);
        object.setColorAt(instanceIndex, livingTownColors[piece.biome]);
      }
      livingTownPieceMeshes.forEach((object, index) => {
        object.count = counts[index];
        object.instanceMatrix.needsUpdate = true;
        if (object.instanceColor) object.instanceColor.needsUpdate = true;
      });
      worldElement.dataset.livingTownPieces = String(
        livingTownPieceInventory.length,
      );
    }

    function syncLivingTownVisuals(now: number, force = false) {
      const nextSignature = currentLivingTownVisualSignature();
      const changed = nextSignature !== livingTownVisualSignature;
      if (changed) {
        livingTownVisualSignature = nextSignature;
        rebuildLivingTownVisualInventory(now);
      }
      const animating =
        Boolean(newestLivingTownPieceKey) &&
        !reduceMotion &&
        now - newestLivingTownPieceStartedAt < 850;
      if (force || changed || animating || livingTownVisualNeedsFinalFrame) {
        applyLivingTownPieceMatrices(now);
        if (!animating) livingTownVisualNeedsFinalFrame = false;
      }
    }

    syncLivingTownVisuals(performance.now(), true);

    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: '#f3f0df',
      transparent: true,
      opacity: config.time === 'night' ? 0.18 : 0.48,
      roughness: 1,
    });
    const clouds = new THREE.Group();
    const cloudCount = Math.max(
      4,
      Math.round(
        (mobile ? 6 : 10) * Math.max(0.55, performanceProfile.ecologyScale),
      ),
    );
    for (let index = 0; index < cloudCount; index += 1) {
      const puff = mesh(
        new THREE.DodecahedronGeometry(
          3.2 + hash01(rootSeed, 'cloud-size', index) * 5.2,
          1,
        ),
        cloudMaterial,
        [
          (hash01(rootSeed, 'cloud-x', index) - 0.5) * 420,
          56 + hash01(rootSeed, 'cloud-y', index) * 28,
          (hash01(rootSeed, 'cloud-z', index) - 0.5) * 420,
        ],
        false,
      );
      puff.scale.y = 0.38;
      clouds.add(puff);
    }
    scene.add(clouds);

    const starPositions: number[] = [];
    const starCount = Math.max(
      50,
      Math.round((mobile ? 100 : 180) * performanceProfile.particleScale),
    );
    for (let index = 0; index < starCount; index += 1) {
      const angle = hash01(rootSeed, 'star-angle', index) * Math.PI * 2;
      const radius = 170 + hash01(rootSeed, 'star-radius', index) * 290;
      starPositions.push(
        Math.cos(angle) * radius,
        105 + hash01(rootSeed, 'star-height', index) * 170,
        Math.sin(angle) * radius,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(starPositions, 3),
    );
    const starMaterial = new THREE.PointsMaterial({
      color: '#e9f3ff',
      depthWrite: false,
      opacity: 0,
      size: mobile ? 0.14 : 0.18,
      sizeAttenuation: true,
      transparent: true,
    });
    const stars = new THREE.Points(starGeometry, starMaterial);
    scene.add(stars);

    const sunDiscMaterial = new THREE.MeshBasicMaterial({
      color: '#fff2c7',
      opacity: 0.92,
      transparent: true,
    });
    const sunDisc = mesh(
      new THREE.SphereGeometry(1.05, 18, 12),
      sunDiscMaterial,
      [0, 40, 0],
      false,
    );
    const moonMaterial = new THREE.MeshBasicMaterial({
      color: '#dce8ff',
      opacity: 0,
      transparent: true,
    });
    const moon = mesh(
      new THREE.SphereGeometry(0.86, 18, 12),
      moonMaterial,
      [0, 40, 0],
      false,
    );
    scene.add(sunDisc, moon);

    const particles: THREE.Points[] = [];
    if (config.weather !== 'clear' || config.time === 'night') {
      const baseParticleCount =
        config.weather === 'rain'
          ? mobile
            ? 160
            : 420
          : config.weather === 'snow'
            ? mobile
              ? 100
              : 220
            : mobile
              ? 35
              : 70;
      const count = Math.max(
        12,
        Math.round(baseParticleCount * performanceProfile.particleScale),
      );
      worldElement.dataset.weatherParticles = String(count);
      renderer.domElement.dataset.weatherParticles = String(count);
      const positions: number[] = [];
      for (let index = 0; index < count; index += 1) {
        positions.push(
          (hash01(rootSeed, 'particle-x', index) - 0.5) * 42,
          1 + hash01(rootSeed, 'particle-y', index) * 15,
          (hash01(rootSeed, 'particle-z', index) - 0.5) * 42,
        );
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3),
      );
      const material = new THREE.PointsMaterial({
        color:
          config.weather === 'rain'
            ? '#a9d1df'
            : config.weather === 'snow'
              ? '#f3f7f3'
              : '#ffe47e',
        opacity: config.weather === 'rain' ? 0.52 : 0.82,
        size:
          config.weather === 'rain'
            ? 0.055
            : config.weather === 'snow'
              ? 0.11
              : 0.09,
        transparent: true,
      });
      const points = new THREE.Points(geometry, material);
      points.userData.revealWithBuild =
        config.weather === 'fireflies' ||
        (config.weather === 'clear' && config.time === 'night');
      points.userData.baseOpacity = material.opacity;
      scene.add(points);
      particles.push(points);
    }
    if (particles.length === 0) {
      worldElement.dataset.weatherParticles = '0';
      renderer.domElement.dataset.weatherParticles = '0';
    }

    function makeProximityLabel(
      titleText: string,
      detailText: string,
      accent: string,
    ) {
      const label = document.createElement('div');
      label.style.cssText = [
        'border-radius:10px',
        `border:1px solid ${accent}`,
        'background:rgba(24,42,38,.88)',
        'box-shadow:0 5px 16px rgba(10,24,20,.2)',
        'color:#fffdf2',
        'padding:5px 8px',
        'max-width:220px',
        'text-align:center',
        'font:700 9px/1.25 system-ui,sans-serif',
        'opacity:0',
        'visibility:hidden',
        reduceMotion ? 'transition:none' : 'transition:opacity 160ms ease',
        'white-space:normal',
      ].join(';');
      const title = document.createElement('strong');
      title.style.display = 'block';
      title.style.fontSize = '10px';
      title.textContent = titleText;
      const detail = document.createElement('span');
      detail.style.color = '#cdddcf';
      detail.style.fontSize = '8px';
      detail.textContent = detailText;
      label.insertAdjacentElement('beforeend', title);
      label.insertAdjacentElement('beforeend', detail);
      return label;
    }

    // Four open-sided community rooms provide readable destinations for NPC
    // routines without pretending every existing exterior landmark is enterable.
    const shelterSites: Array<{ biome: BiomeId; x: number; z: number }> = [
      { biome: 'meadow', x: meadowCenter.x + 15, z: meadowCenter.z + 6 },
      { biome: 'autumn', x: autumnCenter.x - 14, z: autumnCenter.z + 7 },
      { biome: 'coastal', x: coastalCenter.x + 14, z: coastalCenter.z - 6 },
      { biome: 'marsh', x: marshCenter.x - 13, z: marshCenter.z - 6 },
    ];
    shelterSites.forEach((site, shelterIndex) => {
      const kit = materialKits[site.biome];
      const y = landmarkGround(site.x, site.z);
      const focus = new THREE.Vector3(site.x, y, site.z);
      const addShelterPiece = (object: THREE.Object3D, revealAt: number) =>
        addPiece(object, revealAt, focus, site.biome);
      addShelterPiece(
        mesh(new THREE.BoxGeometry(4.4, 0.18, 3.3), kit.rock, [
          site.x,
          y + 0.09,
          site.z,
        ]),
        0.32 + shelterIndex * 0.015,
      );
      for (const dx of [-1.82, 1.82])
        for (const dz of [-1.28, 1.28]) {
          addShelterPiece(
            mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.8, 7), kit.darkWood, [
              site.x + dx,
              y + 1.48,
              site.z + dz,
            ]),
            0.35 + shelterIndex * 0.015,
          );
        }
      const roof = mesh(
        new THREE.ConeGeometry(3.25, 1.2, 4),
        site.biome === 'marsh' ? kit.foliageDark : kit.red,
        [site.x, y + 3.15, site.z],
      );
      roof.rotation.y = Math.PI / 4;
      addShelterPiece(roof, 0.39 + shelterIndex * 0.015);
      addShelterPiece(
        mesh(new THREE.BoxGeometry(2.15, 0.12, 0.75), kit.bark, [
          site.x,
          y + 0.78,
          site.z,
        ]),
        0.43 + shelterIndex * 0.015,
      );
      for (const dx of [-0.82, 0.82])
        addShelterPiece(
          mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.72, 7), kit.darkWood, [
            site.x + dx,
            y + 0.4,
            site.z,
          ]),
          0.44 + shelterIndex * 0.015,
        );
      for (const dz of [-1.05, 1.05])
        addShelterPiece(
          mesh(new THREE.BoxGeometry(2.8, 0.16, 0.48), kit.bark, [
            site.x,
            y + 0.47,
            site.z + dz,
          ]),
          0.46 + shelterIndex * 0.015,
        );
      addShelterPiece(
        mesh(
          new THREE.SphereGeometry(0.15, 9, 7),
          kit.gold,
          [site.x, y + 2.35, site.z],
          false,
        ),
        0.49 + shelterIndex * 0.015,
      );
    });

    // Residents share a small geometry kit. This keeps all thirty authored
    // townsfolk visually readable without uploading duplicate geometry for
    // every unlocked character.
    const residentTorsoGeometry = new THREE.CylinderGeometry(
      0.18,
      0.24,
      0.62,
      8,
    );
    const residentHeadGeometry = new THREE.SphereGeometry(0.2, 10, 8);
    const residentHatGeometry = new THREE.ConeGeometry(0.27, 0.3, 8);
    const residentLimbGeometry = new THREE.CylinderGeometry(
      0.045,
      0.055,
      0.5,
      6,
    );
    const residentEyeGeometry = new THREE.SphereGeometry(0.022, 6, 5);
    const residentPackGeometry = new THREE.BoxGeometry(0.3, 0.38, 0.15);
    const residentDefinitions: Array<{
      biome: BiomeId;
      id: string;
      name: string;
      role: string;
      routeAngle: number;
      routeRadius: number;
      unlockStage: number;
    }> = BIOME_ATLAS.flatMap(({ id: biome }, biomeIndex) =>
      LIVING_TOWNS[biome].residents.map((resident, residentIndex) => {
        const routeAngle =
          (biomeIndex / BIOME_ATLAS.length) * Math.PI * 2 +
          residentIndex * 2.08 +
          0.4;
        return {
          biome,
          id: resident.id,
          name: resident.name,
          role: resident.role,
          routeAngle,
          routeRadius: 10.2 + residentIndex * 1.4,
          unlockStage: resident.unlockStage,
        };
      }),
    );
    const npcRigs: NpcRig[] = residentDefinitions.map((resident, index) => {
      const center = districtWorldPosition(resident.biome);
      const kit = materialKits[resident.biome];
      const root = new THREE.Group();
      root.scale.setScalar(
        0.92 + hash01(rootSeed, 'resident-scale', index) * 0.12,
      );
      root.add(
        mesh(
          residentTorsoGeometry,
          index % 3 === 0 ? kit.gold : index % 3 === 1 ? kit.teal : kit.red,
          [0, 0.66, 0],
        ),
      );
      root.add(mesh(residentHeadGeometry, kit.skin, [0, 1.08, 0]));
      const hat = mesh(
        residentHatGeometry,
        index % 2 ? kit.green : kit.violet,
        [0, 1.34, 0],
      );
      root.add(hat);
      for (const dx of [-0.13, 0.13])
        root.add(mesh(residentLimbGeometry, kit.darkWood, [dx, 0.25, 0]));
      for (const dx of [-0.25, 0.25]) {
        const arm = mesh(residentLimbGeometry, kit.skin, [dx, 0.66, 0]);
        arm.scale.y = 0.78;
        arm.rotation.z = dx < 0 ? -0.13 : 0.13;
        root.add(arm);
      }
      for (const dx of [-0.075, 0.075])
        root.add(
          mesh(residentEyeGeometry, kit.darkWood, [dx, 1.1, 0.185], false),
        );
      const pack = mesh(
        residentPackGeometry,
        index % 2 ? kit.bark : kit.copper,
        [0, 0.69, -0.19],
      );
      pack.rotation.z = (hash01(rootSeed, 'resident-pack', index) - 0.5) * 0.1;
      root.add(pack);
      const label = makeProximityLabel(
        resident.name,
        resident.role,
        BIOME_BY_ID[resident.biome].accent,
      );
      const labelObject = new CSS2DObject(label);
      labelObject.position.set(0, 1.72, 0);
      root.add(labelObject);
      // An eight-stop perimeter walk keeps routines out of signature
      // buildings while still circulating residents through the district.
      const route = Array.from({ length: 8 }, (_, routeIndex) => {
        const angle = resident.routeAngle + (routeIndex / 8) * Math.PI * 2;
        const radius =
          resident.routeRadius +
          (hash01(rootSeed, resident.id, 'route-radius', routeIndex) - 0.5) *
            1.1;
        return new THREE.Vector3(
          center.x + Math.cos(angle) * radius,
          0,
          center.z + Math.sin(angle) * radius * 0.82,
        );
      });
      route.forEach((point) => {
        point.y = landmarkGround(point.x, point.z);
      });
      root.position.copy(route[0]);
      root.visible =
        townStagesRef.current[resident.biome] >= resident.unlockStage;
      scene.add(root);
      return {
        biome: resident.biome,
        centerX: center.x,
        centerZ: center.z,
        id: resident.id,
        label,
        phase: hash01(rootSeed, 'resident-phase', index) * route.length,
        root,
        route,
        speed: 0.065 + hash01(rootSeed, 'resident-speed', index) * 0.035,
        unlockStage: resident.unlockStage,
      };
    });

    const animalWarm = new THREE.MeshStandardMaterial({
      color: '#c87542',
      roughness: 0.9,
    });
    const animalPale = new THREE.MeshStandardMaterial({
      color: '#d8d0b9',
      roughness: 0.9,
    });
    const animalDark = new THREE.MeshStandardMaterial({
      color: '#4a4039',
      roughness: 0.94,
    });
    const animalGold = new THREE.MeshStandardMaterial({
      color: '#e0b64f',
      emissive: '#9a6b18',
      emissiveIntensity: 0.22,
      roughness: 0.72,
    });
    const animalGlow = new THREE.MeshStandardMaterial({
      color: '#91ddeb',
      emissive: '#5a82dc',
      emissiveIntensity: 0.8,
      roughness: 0.35,
      transparent: true,
      opacity: 0.88,
    });
    function createWildlifeBody(id: string) {
      const root = new THREE.Group();
      const addLegs = (spreadX: number, spreadZ: number, height: number) => {
        for (const dx of [-spreadX, spreadX])
          for (const dz of [-spreadZ, spreadZ])
            root.add(
              mesh(
                new THREE.CylinderGeometry(0.035, 0.045, height, 5),
                animalDark,
                [dx, height / 2, dz],
              ),
            );
      };
      if (id.includes('bee')) {
        const body = mesh(
          new THREE.SphereGeometry(0.28, 10, 8),
          animalGold,
          [0, 0.45, 0],
        );
        body.scale.set(1.35, 0.72, 0.72);
        root.add(body);
        for (const side of [-1, 1]) {
          const wing = mesh(
            new THREE.SphereGeometry(0.22, 9, 6),
            materials.glass,
            [side * 0.2, 0.63, 0],
            false,
          );
          wing.scale.set(0.55, 0.2, 1.2);
          root.add(wing);
        }
      } else if (id.includes('owl')) {
        const body = mesh(
          new THREE.SphereGeometry(0.36, 11, 9),
          animalPale,
          [0, 0.52, 0],
        );
        body.scale.set(0.85, 1.2, 0.8);
        root.add(body);
        for (const side of [-1, 1]) {
          const wing = mesh(new THREE.ConeGeometry(0.22, 0.65, 6), animalDark, [
            side * 0.32,
            0.5,
            0,
          ]);
          wing.rotation.z = side * 0.35;
          root.add(wing);
        }
        for (const dx of [-0.1, 0.1])
          root.add(
            mesh(
              new THREE.SphereGeometry(0.045, 7, 5),
              animalGold,
              [dx, 0.68, 0.3],
              false,
            ),
          );
      } else if (id.includes('manta') || id.includes('crystal-ray')) {
        const body = mesh(
          new THREE.ConeGeometry(0.78, 0.12, 4),
          id.includes('crystal') ? animalGlow : materialKits.coral.teal,
          [0, 0.5, 0],
        );
        body.rotation.y = Math.PI / 4;
        root.add(body);
        const tail = mesh(
          new THREE.CylinderGeometry(0.025, 0.045, 1.15, 5),
          animalDark,
          [0, 0.48, -0.75],
        );
        tail.rotation.x = Math.PI / 2;
        root.add(tail);
      } else if (id.includes('moth')) {
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.045, 0.07, 0.46, 7),
            animalGlow,
            [0, 0.48, 0],
          ),
        );
        for (const side of [-1, 1])
          for (const dz of [-0.14, 0.16]) {
            const wing = mesh(
              new THREE.SphereGeometry(0.26, 9, 6),
              animalGlow,
              [side * 0.24, 0.5, dz],
              false,
            );
            wing.scale.set(0.8, 0.16, 1.25);
            root.add(wing);
          }
      } else if (id.includes('frog')) {
        const body = mesh(
          new THREE.SphereGeometry(0.32, 10, 8),
          materialKits.marsh.foliage,
          [0, 0.28, 0],
        );
        body.scale.set(1.2, 0.65, 1);
        root.add(body);
        for (const dx of [-0.15, 0.15])
          root.add(
            mesh(
              new THREE.SphereGeometry(0.08, 8, 6),
              animalGold,
              [dx, 0.52, 0.2],
              false,
            ),
          );
      } else if (id.includes('lizard')) {
        const body = mesh(
          new THREE.SphereGeometry(0.24, 9, 7),
          materialKits.volcanic.pumpkin,
          [0, 0.22, 0],
        );
        body.scale.set(1.7, 0.55, 0.72);
        root.add(body);
        const tail = mesh(
          new THREE.ConeGeometry(0.09, 0.9, 7),
          animalWarm,
          [0, 0.2, -0.68],
        );
        tail.rotation.x = -Math.PI / 2;
        root.add(tail);
      } else {
        const isDeer = id.includes('deer');
        const isGoat = id.includes('goat');
        const isOtter = id.includes('otter');
        const bodyMaterial = isGoat
          ? animalPale
          : isOtter
            ? animalDark
            : animalWarm;
        const body = mesh(new THREE.SphereGeometry(0.34, 10, 8), bodyMaterial, [
          0,
          isDeer || isGoat ? 0.62 : 0.42,
          0,
        ]);
        body.scale.set(isDeer ? 1.55 : 1.35, isOtter ? 0.62 : 0.82, 0.78);
        root.add(body);
        root.add(
          mesh(
            new THREE.SphereGeometry(isDeer || isGoat ? 0.2 : 0.23, 9, 7),
            bodyMaterial,
            [0, isDeer || isGoat ? 0.88 : 0.58, 0.47],
          ),
        );
        addLegs(
          isDeer || isGoat ? 0.22 : 0.18,
          0.18,
          isDeer || isGoat ? 0.58 : 0.3,
        );
        const tail = mesh(
          new THREE.ConeGeometry(
            isOtter ? 0.1 : 0.16,
            isOtter ? 0.75 : 0.55,
            6,
          ),
          bodyMaterial,
          [0, isOtter ? 0.3 : 0.52, -0.52],
        );
        tail.rotation.x = -Math.PI / 2.3;
        root.add(tail);
        if (isDeer || isGoat)
          for (const side of [-1, 1]) {
            const horn = mesh(
              new THREE.ConeGeometry(0.035, isDeer ? 0.45 : 0.3, 5),
              animalDark,
              [side * 0.12, 1.13, 0.45],
            );
            horn.rotation.z = side * 0.2;
            root.add(horn);
          }
        if (id.includes('fox') || id.includes('fennec'))
          for (const side of [-1, 1])
            root.add(
              mesh(
                new THREE.ConeGeometry(
                  id.includes('fennec') ? 0.17 : 0.12,
                  0.32,
                  5,
                ),
                bodyMaterial,
                [side * 0.13, 0.82, 0.46],
              ),
            );
      }
      root.traverse((object) => {
        if (object instanceof THREE.Mesh) object.castShadow = true;
      });
      return root;
    }

    const wildlifeRigs: WildlifeRig[] = WILDLIFE.map((definition, index) => {
      const center = districtWorldPosition(definition.biome);
      const angle =
        hash01(rootSeed, 'wildlife-angle', definition.id) * Math.PI * 2;
      const radius =
        8.5 + hash01(rootSeed, 'wildlife-radius', definition.id) * 5.5;
      const root = createWildlifeBody(definition.id);
      const flying =
        definition.id.includes('bee') ||
        definition.id.includes('owl') ||
        definition.id.includes('manta') ||
        definition.id.includes('moth') ||
        definition.id.includes('ray');
      const baseY = landmarkGround(center.x, center.z) + (flying ? 1.6 : 0);
      root.position.set(
        center.x + Math.cos(angle) * radius,
        baseY,
        center.z + Math.sin(angle) * radius,
      );
      const label = makeProximityLabel(
        `${definition.icon} ${definition.name}`,
        definition.detail,
        BIOME_BY_ID[definition.biome].accent,
      );
      const labelObject = new CSS2DObject(label);
      labelObject.position.set(0, flying ? 1.15 : 1.55, 0);
      root.add(labelObject);
      scene.add(root);
      return {
        baseY,
        centerX: center.x,
        centerZ: center.z,
        definition,
        flying,
        label,
        phase: hash01(rootSeed, 'wildlife-phase', index) * Math.PI * 2,
        radius,
        root,
        speed: 0.12 + hash01(rootSeed, 'wildlife-speed', index) * 0.12,
      };
    });
    const sightedWildlife = wildlifeSightingSentRef.current;

    const spiritMaterial = new THREE.MeshStandardMaterial({
      color: '#b9f4d2',
      emissive: '#6fc6b6',
      emissiveIntensity: 0.72,
      opacity: 0.26,
      transparent: true,
      depthWrite: false,
    });
    const spiritRoutes = [
      [meadowCenter, autumnCenter, alpineCenter],
      [coastalCenter, coralCenter, marshCenter],
      [moonlitCenter, crystalCenter, volcanicCenter],
    ];
    const spirits = spiritRoutes.map((route, index) => {
      const root = new THREE.Group();
      root.add(
        mesh(
          new THREE.CylinderGeometry(0.16, 0.23, 0.64, 8),
          spiritMaterial,
          [0, 0.62, 0],
          false,
        ),
      );
      root.add(
        mesh(
          new THREE.SphereGeometry(0.19, 9, 7),
          spiritMaterial,
          [0, 1.06, 0],
          false,
        ),
      );
      root.add(
        mesh(
          new THREE.ConeGeometry(0.26, 0.3, 7),
          spiritMaterial,
          [0, 1.34, 0],
          false,
        ),
      );
      root.position.set(
        route[0].x,
        landmarkGround(route[0].x, route[0].z),
        route[0].z,
      );
      scene.add(root);
      return { index, root, route };
    });

    const decorationGroup = new THREE.Group();
    scene.add(decorationGroup);
    const decorationObjects = new Map<string, THREE.Group>();
    let decorationSignature = '';
    function createDecoration(placement: DecorationPlacement) {
      const root = new THREE.Group();
      const kit = materialKits[placement.biome];
      if (placement.kind === 'lantern') {
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.035, 0.055, 1.25, 6),
            kit.iron,
            [0, 0.62, 0],
          ),
        );
        root.add(
          mesh(
            new THREE.SphereGeometry(0.15, 9, 7),
            kit.gold,
            [0, 1.3, 0],
            false,
          ),
        );
      } else if (placement.kind === 'bench') {
        root.add(
          mesh(new THREE.BoxGeometry(1.45, 0.16, 0.48), kit.bark, [0, 0.48, 0]),
        );
        root.add(
          mesh(
            new THREE.BoxGeometry(1.45, 0.58, 0.13),
            kit.bark,
            [0, 0.78, -0.22],
          ),
        );
        for (const dx of [-0.55, 0.55])
          root.add(
            mesh(new THREE.BoxGeometry(0.12, 0.55, 0.36), kit.darkWood, [
              dx,
              0.26,
              0,
            ]),
          );
      } else if (placement.kind === 'flower-box') {
        root.add(
          mesh(new THREE.BoxGeometry(1.25, 0.38, 0.52), kit.bark, [0, 0.22, 0]),
        );
        for (let bloom = 0; bloom < 7; bloom += 1)
          root.add(
            mesh(
              new THREE.SphereGeometry(0.1, 7, 5),
              bloom % 2 ? kit.bloom : kit.gold,
              [-0.48 + bloom * 0.16, 0.52 + (bloom % 2) * 0.08, 0],
              false,
            ),
          );
      } else if (placement.kind === 'birdhouse') {
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.035, 0.055, 1.45, 6),
            kit.darkWood,
            [0, 0.72, 0],
          ),
        );
        root.add(
          mesh(
            new THREE.BoxGeometry(0.55, 0.58, 0.48),
            kit.cream,
            [0, 1.43, 0],
          ),
        );
        const roof = mesh(
          new THREE.ConeGeometry(0.48, 0.34, 4),
          kit.red,
          [0, 1.88, 0],
        );
        roof.rotation.y = Math.PI / 4;
        root.add(roof);
      } else if (placement.kind === 'campfire') {
        for (let stone = 0; stone < 9; stone += 1) {
          const angle = (stone / 9) * Math.PI * 2;
          root.add(
            mesh(new THREE.DodecahedronGeometry(0.12, 0), kit.rock, [
              Math.cos(angle) * 0.42,
              0.12,
              Math.sin(angle) * 0.42,
            ]),
          );
        }
        root.add(
          mesh(
            new THREE.ConeGeometry(0.25, 0.62, 7),
            kit.lava,
            [0, 0.45, 0],
            false,
          ),
        );
      } else {
        root.add(
          mesh(new THREE.DodecahedronGeometry(0.48, 1), kit.rock, [0, 0.56, 0]),
        );
        root.add(
          mesh(
            new THREE.ConeGeometry(0.18, 0.48, 5),
            kit.crystal,
            [0, 1.04, 0],
            false,
          ),
        );
      }
      const district = districtWorldPosition(placement.biome);
      const angle =
        (placement.slot / 12) * Math.PI * 2 +
        hash01(rootSeed, placement.biome, 'plot-rotation') * 0.35;
      const radius = 13.5 + (placement.slot % 3) * 1.8;
      const x = district.x + Math.cos(angle) * radius;
      const z = district.z + Math.sin(angle) * radius;
      root.position.set(x, landmarkGround(x, z), z);
      root.rotation.y = -angle + Math.PI / 2;
      root.userData.placementKey = `${placement.biome}:${placement.kind}:${placement.slot}`;
      return root;
    }
    function syncDecorations() {
      const placements = decorationsRef.current;
      const nextSignature = placements
        .map((item) => `${item.id}:${item.biome}:${item.kind}:${item.slot}`)
        .sort()
        .join('|');
      if (nextSignature === decorationSignature) return;
      decorationSignature = nextSignature;
      const wanted = new Set(placements.map((item) => item.id));
      for (const [id, object] of decorationObjects) {
        const placement = placements.find((item) => item.id === id);
        const placementKey = placement
          ? `${placement.biome}:${placement.kind}:${placement.slot}`
          : '';
        if (wanted.has(id) && object.userData.placementKey === placementKey)
          continue;
        decorationGroup.remove(object);
        object.traverse((child) => {
          if (child instanceof THREE.Mesh) child.geometry.dispose();
        });
        decorationObjects.delete(id);
      }
      for (const placement of placements) {
        if (decorationObjects.has(placement.id)) continue;
        const object = createDecoration(placement);
        decorationObjects.set(placement.id, object);
        decorationGroup.add(object);
      }
    }
    syncDecorations();

    function transitCurveFor(id: TransitId) {
      const definition =
        TRANSIT_ROUTES.find((route) => route.id === id) ?? TRANSIT_ROUTES[0];
      const from = districtWorldPosition(definition.from);
      const to = districtWorldPosition(definition.to);
      const points: THREE.Vector3[] = [];
      for (let index = 0; index <= 6; index += 1) {
        const amount = index / 6;
        const x = THREE.MathUtils.lerp(from.x, to.x, amount);
        const z = THREE.MathUtils.lerp(from.z, to.z, amount);
        const arc = Math.sin(amount * Math.PI);
        const routeY =
          id === 'manta-ferry'
            ? 2.2 + arc * 1.4
            : id === 'ridge-lift'
              ? Math.max(
                  landmarkGround(x, z) + 4,
                  THREE.MathUtils.lerp(
                    districtLevel(definition.from),
                    districtLevel(definition.to),
                    amount,
                  ) +
                    arc * 24,
                )
              : landmarkGround(x, z) +
                0.75 +
                arc * (id === 'sand-skiff' ? 1.3 : 0.25);
        points.push(new THREE.Vector3(x, routeY, z));
      }
      return new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.3);
    }
    function createTransitVehicle(id: TransitId) {
      const root = new THREE.Group();
      if (id === 'meadow-rail') {
        root.add(
          mesh(
            new THREE.BoxGeometry(1.8, 0.75, 0.95),
            materials.red,
            [0, 0.55, 0],
          ),
        );
        const boiler = mesh(
          new THREE.CylinderGeometry(0.38, 0.38, 1.3, 10),
          materials.red,
          [0, 0.72, -0.78],
        );
        boiler.rotation.x = Math.PI / 2;
        root.add(boiler);
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.12, 0.18, 0.65, 8),
            materials.iron,
            [0, 1.25, -0.85],
          ),
        );
      } else if (id === 'manta-ferry') {
        const wing = mesh(
          new THREE.ConeGeometry(1.7, 0.18, 4),
          materialKits.coral.teal,
          [0, 0.55, 0],
          false,
        );
        wing.rotation.y = Math.PI / 4;
        root.add(wing);
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.04, 0.08, 2.1, 6),
            materials.darkWood,
            [0, 0.5, -1.25],
            false,
          ),
        );
      } else if (id === 'ridge-lift') {
        root.add(
          mesh(
            new THREE.BoxGeometry(1.45, 1.35, 1.45),
            materials.glass,
            [0, 0.72, 0],
            false,
          ),
        );
        root.add(
          mesh(
            new THREE.BoxGeometry(1.65, 0.12, 1.65),
            materials.iron,
            [0, 1.48, 0],
          ),
        );
        root.add(
          mesh(
            new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6),
            materials.iron,
            [0, 2.2, 0],
          ),
        );
      } else {
        const hull = mesh(
          new THREE.ConeGeometry(0.82, 2.2, 5),
          materialKits.desert.red,
          [0, 0.55, 0],
        );
        hull.rotation.x = Math.PI / 2;
        root.add(hull);
        root.add(
          mesh(
            new THREE.BoxGeometry(0.08, 2.1, 0.08),
            materials.darkWood,
            [0, 1.45, 0],
          ),
        );
        const sail = mesh(
          new THREE.ConeGeometry(0.9, 1.9, 3),
          materials.cream,
          [0.5, 1.55, 0],
          false,
        );
        sail.rotation.z = -Math.PI / 2;
        root.add(sail);
      }
      return root;
    }
    const transitSystems = Object.fromEntries(
      TRANSIT_ROUTES.map((definition) => {
        const curve = transitCurveFor(definition.id);
        const routeGeometry = new THREE.BufferGeometry().setFromPoints(
          curve.getPoints(72),
        );
        const routeMaterial = new THREE.LineBasicMaterial({
          color: BIOME_BY_ID[definition.from].accent,
          opacity: 0.62,
          transparent: true,
          depthWrite: false,
        });
        const line = new THREE.Line(routeGeometry, routeMaterial);
        line.renderOrder = 4;
        scene.add(line);
        const vehicle = createTransitVehicle(definition.id);
        vehicle.position.copy(curve.getPointAt(0));
        scene.add(vehicle);
        return [definition.id, { curve, vehicle }];
      }),
    ) as Record<
      TransitId,
      { curve: THREE.CatmullRomCurve3; vehicle: THREE.Group }
    >;
    let transitRuntime: TransitRuntime | null = null;
    let lastTransitKey = '';

    let seasonalLeaves: THREE.Points | null = null;
    if (season === 'autumn') {
      const positions: number[] = [];
      for (let index = 0; index < (mobile ? 180 : 360); index += 1)
        positions.push(
          (hash01(rootSeed, 'leaf-x', index) - 0.5) * 58,
          1 + hash01(rootSeed, 'leaf-y', index) * 13,
          (hash01(rootSeed, 'leaf-z', index) - 0.5) * 58,
        );
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(positions, 3),
      );
      seasonalLeaves = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: '#c66f35',
          opacity: 0.76,
          size: 0.13,
          transparent: true,
          depthWrite: false,
        }),
      );
      scene.add(seasonalLeaves);
    }

    const inputs = { down: false, left: false, right: false, up: false };
    let manualUntil = 0;
    let shiftRunning = false;

    function setInput(direction: keyof typeof inputs, value: boolean) {
      inputs[direction] = value;
      if (value) manualUntil = performance.now() + 4000;
    }

    function directionForKey(key: string): keyof typeof inputs | null {
      if (key === 'w' || key === 'arrowup') return 'up';
      if (key === 's' || key === 'arrowdown') return 'down';
      if (key === 'a' || key === 'arrowleft') return 'left';
      if (key === 'd' || key === 'arrowright') return 'right';
      return null;
    }

    function toggleView() {
      if (
        viewModeRef.current === 'first' &&
        document.pointerLockElement === renderer.domElement
      )
        document.exitPointerLock();
      setViewMode((previous) => (previous === 'third' ? 'first' : 'third'));
    }

    function keyHandler(event: KeyboardEvent, value: boolean) {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      const hasInteractiveFocus = Boolean(
        target?.closest(
          'button, a, [role="button"], [role="dialog"], [role="menu"], [role="menuitem"]',
        ),
      );
      const modalOpen = Boolean(
        document.querySelector(
          '[data-slot="dialog-content"], [data-completion-dialog]',
        ),
      );
      const sceneHasKeyboardFocus =
        document.activeElement === renderer.domElement ||
        document.pointerLockElement === renderer.domElement;
      if (event.key === 'Shift') {
        if (!value) shiftRunning = false;
        else if (
          sceneHasKeyboardFocus &&
          !event.defaultPrevented &&
          !isTyping &&
          !hasInteractiveFocus &&
          !modalOpen
        )
          shiftRunning = true;
        return;
      }
      if (
        event.defaultPrevented ||
        !sceneHasKeyboardFocus ||
        isTyping ||
        hasInteractiveFocus ||
        modalOpen
      )
        return;
      if (
        event.key === 'Escape' &&
        value &&
        !event.repeat &&
        viewModeRef.current === 'first'
      ) {
        event.preventDefault();
        if (document.pointerLockElement === renderer.domElement)
          document.exitPointerLock();
        else setViewMode('third');
        return;
      }
      if (event.key.toLowerCase() === 'f' && value && !event.repeat) {
        event.preventDefault();
        toggleView();
        return;
      }
      if (
        value &&
        !event.repeat &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        const cameraKey = event.key.toLowerCase();
        if (viewModeRef.current === 'first') {
          let lookChanged = true;
          if (cameraKey === '[') updateFirstPersonLook(-58, 0);
          else if (cameraKey === ']') updateFirstPersonLook(58, 0);
          else if (cameraKey === 'pageup') updateFirstPersonLook(0, -48);
          else if (cameraKey === 'pagedown') updateFirstPersonLook(0, 48);
          else lookChanged = false;
          if (lookChanged) {
            event.preventDefault();
            renderer.domElement.dataset.firstPersonLookRevision = String(
              Number(
                renderer.domElement.dataset.firstPersonLookRevision ?? '0',
              ) + 1,
            );
            return;
          }
        }
        if (viewModeRef.current === 'third') {
          let cameraChanged = true;
          if (cameraKey === '[') controls.rotateLeft(Math.PI / 24);
          else if (cameraKey === ']') controls.rotateLeft(-Math.PI / 24);
          else if (cameraKey === 'pageup') controls.rotateUp(Math.PI / 32);
          else if (cameraKey === 'pagedown') controls.rotateUp(-Math.PI / 32);
          else if (cameraKey === '+' || cameraKey === '=')
            controls.dollyIn(0.88);
          else if (cameraKey === '-' || cameraKey === '_')
            controls.dollyOut(0.88);
          else cameraChanged = false;
          if (cameraChanged) {
            event.preventDefault();
            controls.update();
            publishCameraState();
            return;
          }
        }
      }
      const direction = directionForKey(event.key.toLowerCase());
      if (!direction) return;
      event.preventDefault();
      setInput(direction, value);
    }
    const onKeyDown = (event: KeyboardEvent) => keyHandler(event, true);
    const onKeyUp = (event: KeyboardEvent) => keyHandler(event, false);
    const onWindowBlur = () => {
      inputs.up = false;
      inputs.down = false;
      inputs.left = false;
      inputs.right = false;
      shiftRunning = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    const dpadPulseTimers = new Map<keyof typeof inputs, number>();
    const dpadButton = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const button = target.closest<HTMLButtonElement>('[data-move]');
      return button && mount.contains(button) ? button : null;
    };
    const dpadDirection = (
      button: HTMLButtonElement,
    ): keyof typeof inputs | null => {
      const direction = button.dataset.move;
      return direction === 'up' ||
        direction === 'down' ||
        direction === 'left' ||
        direction === 'right'
        ? direction
        : null;
    };
    const onDpadPointerDown = (event: PointerEvent) => {
      const button = dpadButton(event.target);
      if (!button || !event.isPrimary) return;
      const direction = dpadDirection(button);
      if (!direction) return;
      event.preventDefault();
      event.stopPropagation();
      setInput(direction, true);
      button.setPointerCapture(event.pointerId);
    };
    const onDpadPointerStop = (event: PointerEvent) => {
      const button = dpadButton(event.target);
      if (!button) return;
      const direction = dpadDirection(button);
      if (!direction) return;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      setInput(direction, false);
    };
    const onDpadKeyboardClick = (event: MouseEvent) => {
      if (event.detail !== 0) return;
      const button = dpadButton(event.target);
      if (!button) return;
      const direction = dpadDirection(button);
      if (!direction) return;
      event.preventDefault();
      const existing = dpadPulseTimers.get(direction);
      if (existing) window.clearTimeout(existing);
      setInput(direction, true);
      dpadPulseTimers.set(
        direction,
        window.setTimeout(() => {
          setInput(direction, false);
          dpadPulseTimers.delete(direction);
        }, 180),
      );
    };
    mount.addEventListener('pointerdown', onDpadPointerDown);
    mount.addEventListener('pointerup', onDpadPointerStop);
    mount.addEventListener('pointercancel', onDpadPointerStop);
    mount.addEventListener('lostpointercapture', onDpadPointerStop);
    mount.addEventListener('click', onDpadKeyboardClick);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: [number, number] | null = null;
    let firstYaw = 0;
    let firstPitch = -0.08;
    let lookPointer: [number, number] | null = null;
    let pointerLockUnavailable = false;
    const supportsPointerLock =
      typeof renderer.domElement.requestPointerLock === 'function';
    function updateFirstPersonLook(movementX: number, movementY: number) {
      firstYaw -= movementX * 0.00225;
      firstPitch = THREE.MathUtils.clamp(
        firstPitch - movementY * 0.002,
        -1.05,
        0.82,
      );
    }
    function onPointerLockChange() {
      const captured = document.pointerLockElement === renderer.domElement;
      setMouseCaptured(captured);
      if (captured) setMouseLookFallback(false);
      renderer.domElement.style.cursor = captured
        ? 'none'
        : viewModeRef.current === 'first'
          ? 'crosshair'
          : 'grab';
    }
    function onPointerLockError() {
      pointerLockUnavailable = true;
      setMouseCaptured(false);
      setMouseLookFallback(true);
      lookPointer = pointerDown;
      if (viewModeRef.current === 'first')
        renderer.domElement.style.cursor = 'crosshair';
    }
    function onLockedMouseMove(event: MouseEvent) {
      if (
        viewModeRef.current !== 'first' ||
        document.pointerLockElement !== renderer.domElement
      )
        return;
      updateFirstPersonLook(event.movementX, event.movementY);
    }
    function updatePointer(event: PointerEvent) {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    }
    function pickSecret(event: PointerEvent) {
      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster
        .intersectObjects(clickables, false)
        .find((entry) => entry.object.visible && entry.distance < 70);
      return hit?.object.userData.secretId as string | undefined;
    }
    function onPointerDown(event: PointerEvent) {
      if (!event.isPrimary) return;
      renderer.domElement.focus({ preventScroll: true });
      if (viewModeRef.current !== 'first') {
        if (event.button === 0) pointerDown = [event.clientX, event.clientY];
        if (event.button === 0 || event.button === 2) setHoveredSecret(null);
        return;
      }
      if (event.button !== 0 && event.button !== 2) return;
      setHoveredSecret(null);
      if (event.button === 2 || photoModeRef.current) {
        event.preventDefault();
        lookPointer = [event.clientX, event.clientY];
        renderer.domElement.setPointerCapture(event.pointerId);
        return;
      }
      pointerDown = [event.clientX, event.clientY];
      if (
        event.pointerType === 'mouse' &&
        supportsPointerLock &&
        !pointerLockUnavailable
      ) {
        lookPointer = null;
        if (document.pointerLockElement !== renderer.domElement) {
          event.preventDefault();
          try {
            const lockRequest = renderer.domElement.requestPointerLock();
            if (lockRequest && typeof lockRequest.catch === 'function')
              void lockRequest.catch(onPointerLockError);
          } catch {
            onPointerLockError();
          }
        }
        return;
      }
      lookPointer = [event.clientX, event.clientY];
      renderer.domElement.setPointerCapture(event.pointerId);
    }
    function onPointerUp(event: PointerEvent) {
      if (
        viewModeRef.current !== 'first' &&
        event.button === 0 &&
        pointerDown &&
        Math.hypot(
          event.clientX - pointerDown[0],
          event.clientY - pointerDown[1],
        ) <= 7
      ) {
        const secretId = pickSecret(event);
        if (secretId) onSecretRef.current(secretId);
      }
      pointerDown = null;
      lookPointer = null;
      if (renderer.domElement.hasPointerCapture(event.pointerId))
        renderer.domElement.releasePointerCapture(event.pointerId);
    }
    function onPointerCancel(event: PointerEvent) {
      pointerDown = null;
      lookPointer = null;
      if (renderer.domElement.hasPointerCapture(event.pointerId))
        renderer.domElement.releasePointerCapture(event.pointerId);
    }
    function onPointerMove(event: PointerEvent) {
      if (document.pointerLockElement === renderer.domElement) return;
      if (viewModeRef.current === 'first' && event.buttons && lookPointer) {
        updateFirstPersonLook(
          (event.clientX - lookPointer[0]) * 1.85,
          (event.clientY - lookPointer[1]) * 1.75,
        );
        lookPointer = [event.clientX, event.clientY];
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }
      if (viewModeRef.current === 'first') {
        renderer.domElement.style.cursor = 'crosshair';
        return;
      }
      if (event.buttons) return;
      const secret = pickSecret(event) ?? null;
      renderer.domElement.style.cursor = secret ? 'help' : 'grab';
      setHoveredSecret(secret);
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    const preventWorldContextMenu = (event: MouseEvent) =>
      event.preventDefault();
    renderer.domElement.addEventListener(
      'contextmenu',
      preventWorldContextMenu,
    );
    const onCaptureWorld = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          receivePhoto?: (blob: Blob | null) => void;
        }>
      ).detail;
      if (typeof detail?.receivePhoto !== 'function') return;
      renderer.render(scene, camera);
      renderer.domElement.toBlob(detail.receivePhoto, 'image/png');
    };
    renderer.domElement.addEventListener(
      'moss-minutes:capture-world',
      onCaptureWorld,
    );
    document.addEventListener('mousemove', onLockedMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    const onVisibilityChange = () => {
      if (!document.hidden) return;
      onWindowBlur();
      pointerDown = null;
      lookPointer = null;
      renderer.domElement.style.cursor = controls.cursorStyle;
      renderer.domElement.dataset.cameraGesture = 'idle';
      if (document.pointerLockElement === renderer.domElement)
        document.exitPointerLock();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const streamBuildRadius =
      performanceProfile.resolved === 'high'
        ? 5
        : performanceProfile.resolved === 'balanced'
          ? 4
          : 3;
    const streamCameraRadius = Math.max(2, streamBuildRadius - 1);
    const streamMidpointRadius = Math.max(1, streamCameraRadius - 1);
    let lastTerrainStreamSignature = '';

    function currentTerrainFocuses(): WorldChunkFocus[] {
      const pipCx = worldToChunkCoordinate(pip.root.position.x, CHUNK_SIZE);
      const pipCz = worldToChunkCoordinate(pip.root.position.z, CHUNK_SIZE);
      const cameraCx = worldToChunkCoordinate(camera.position.x, CHUNK_SIZE);
      const cameraCz = worldToChunkCoordinate(camera.position.z, CHUNK_SIZE);
      const midpointCx = Math.round((pipCx + cameraCx) / 2);
      const midpointCz = Math.round((pipCz + cameraCz) / 2);
      return [
        {
          buildRadius: streamBuildRadius,
          cx: pipCx,
          cz: pipCz,
          priority: 0,
          retainRadius: streamBuildRadius + 1,
        },
        {
          buildRadius: streamCameraRadius,
          cx: cameraCx,
          cz: cameraCz,
          priority: 0.2,
          retainRadius: streamCameraRadius + 1,
        },
        {
          buildRadius: streamMidpointRadius,
          cx: midpointCx,
          cz: midpointCz,
          priority: 0.45,
          retainRadius: streamMidpointRadius + 1,
        },
        {
          buildRadius: 1,
          cx: worldToChunkCoordinate(selectedDistrict.x, CHUNK_SIZE),
          cz: worldToChunkCoordinate(selectedDistrict.z, CHUNK_SIZE),
          priority: 0.8,
          retainRadius: 2,
        },
      ];
    }

    function updateTerrainDiagnostics() {
      worldElement.dataset.loadedChunks = String(chunks.size);
      worldElement.dataset.queuedChunks = String(chunkQueue.length);
      renderer.domElement.dataset.loadedChunks = String(chunks.size);
      renderer.domElement.dataset.queuedChunks = String(chunkQueue.length);
    }

    function refreshTerrainStream(force = false) {
      const focuses = currentTerrainFocuses();
      const signature = focuses.map(({ cx, cz }) => `${cx},${cz}`).join('|');
      if (!force && signature === lastTerrainStreamSignature) return false;
      lastTerrainStreamSignature = signature;
      const revisionBefore = loadedChunkRevision;

      // Keep a fully rendered 3x3 floor under Pip, plus the camera's own chunk,
      // before releasing the previous area's hysteresis ring. This makes train
      // and ferry arrivals safe even when they cross the continent in one frame.
      const criticalPlan = planWorldChunkStream({
        focuses: [
          { ...focuses[0], buildRadius: 1, retainRadius: 1 },
          { ...focuses[1], buildRadius: 0, retainRadius: 0 },
        ],
        loadedKeys: chunks.keys(),
        mapRadius: FIXED_CHUNK_RADIUS,
      });
      criticalPlan.toBuild.forEach(({ cx, cz }) => makeChunk(cx, cz));

      const plan = planWorldChunkStream({
        focuses,
        loadedKeys: chunks.keys(),
        mapRadius: FIXED_CHUNK_RADIUS,
      });
      plan.toUnload.forEach(unloadChunk);
      chunkQueue.length = 0;
      plan.toBuild.forEach(({ cx, cz }) => chunkQueue.push([cx, cz]));
      updateTerrainDiagnostics();
      return loadedChunkRevision !== revisionBefore;
    }

    refreshTerrainStream(true);
    for (
      let index = 0;
      index < Math.min(performanceProfile.initialChunkCount, chunkQueue.length);
      index += 1
    ) {
      const next = chunkQueue.shift();
      if (next) makeChunk(...next);
    }
    updateTerrainDiagnostics();
    rebuildEcology();

    const matrix = new THREE.Matrix4();
    const matrixPosition = new THREE.Vector3();
    const matrixQuaternion = new THREE.Quaternion();
    const matrixScale = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const velocity = new THREE.Vector3();
    const desired = new THREE.Vector3();
    const cameraForward = new THREE.Vector3();
    const cameraRight = new THREE.Vector3();
    const orbitAnchor = new THREE.Vector3();
    const orbitScreenPosition = new THREE.Vector3();
    const lockThirdPersonOrbitToPip = (translateCamera = true) => {
      setPipOrbitAnchor(orbitAnchor, pip.root.position);
      lockOrbitRigToAnchor(
        camera.position,
        controls.target,
        orbitAnchor,
        translateCamera,
      );
    };
    // The old opening shot targeted the district center while Pip spawned several
    // metres away. Translate the whole camera rig once so the initial view is
    // already a true Pip-centered orbit rather than requiring a manual reset.
    lockThirdPersonOrbitToPip();
    controls.update();
    renderer.domElement.dataset.cameraSubject = 'pip';
    const onCenterCamera = () => {
      if (viewModeRef.current !== 'third') return;
      const closeView = config.camera === 'explore';
      camera.position.set(
        pip.root.position.x + (closeView ? 12 : 18),
        pip.root.position.y + (closeView ? 8 : 12),
        pip.root.position.z + (closeView ? 15 : 23),
      );
      lockThirdPersonOrbitToPip(false);
      controls.update();
      renderer.domElement.dataset.cameraGesture = 'reset';
      publishCameraState();
    };
    mount.addEventListener('moss-minutes:center-camera', onCenterCamera);
    const workEffectPosition = new THREE.Vector3();
    const workToolPosition = new THREE.Vector3();
    let houseFloor: 0 | 1 = 0;
    let districtHouseFloor: 0 | 1 = 0;
    let insideHeroHouse = false;
    let activeDistrictInterior: DistrictInterior | null = null;
    let nearbyResidentInitialized = false;
    let lastNearbyResidentId: string | null = null;
    let lastLocationCallbackAt = 0;
    let previousViewMode = viewModeRef.current;
    let elapsed = 0;
    let workBlend = 0;
    let previousWorkTargetKey = '';
    const targetFrameDuration = 1000 / performanceProfile.targetFps;
    let lastFrameAt = performance.now() - targetFrameDuration;
    let frame = 0;
    let diagnosticFrames = 0;
    let diagnosticWindowStartedAt = performance.now();
    let healthyDiagnosticWindows = 0;
    const terrainWeatherTint = new THREE.Color('#ffffff');
    const terrainWetTint = new THREE.Color('#91aaa2');
    const terrainHeatTint = new THREE.Color('#e2b36f');
    const terrainSnowTint = new THREE.Color('#edf3ed');

    function showLabel(label: HTMLDivElement, visible: boolean) {
      const visibility = visible ? 'visible' : 'hidden';
      if (label.style.visibility === visibility) return;
      label.style.visibility = visibility;
      label.style.opacity = visible ? '1' : '0';
    }

    function playerLocationSnapshot() {
      const nearest = nearestDistricts(
        pip.root.position.x,
        pip.root.position.z,
      )[0].district;
      const locationLabel =
        insideHeroHouse && heroHouse
          ? `${heroHouse.name} · ${houseFloor === 1 ? 'upstairs' : 'ground floor'}`
          : activeDistrictInterior
            ? `${activeDistrictInterior.name} · ${districtHouseFloor === 1 ? 'loft' : 'workshop floor'}`
            : `${nearest.name} · outdoors`;
      return {
        biome: activeDistrictInterior?.biome ?? nearest.id,
        location: locationLabel,
        x: pip.root.position.x,
        z: pip.root.position.z,
      };
    }

    const labelsEnabled = performanceProfile.labels && !mobile;
    const detailRadiusScale = performanceProfile.detailRadiusScale;
    const normalDetailRadiusSquared =
      ((mobile ? 72 : 100) * detailRadiusScale) ** 2;
    const photoDetailRadiusSquared =
      ((mobile ? 90 : 135) * Math.max(0.82, detailRadiusScale)) ** 2;
    const normalCameraDetailRadiusSquared =
      ((mobile ? 105 : 150) * detailRadiusScale) ** 2;
    const photoCameraDetailRadiusSquared =
      ((mobile ? 135 : 215) * Math.max(0.82, detailRadiusScale)) ** 2;
    function updateBiomeDetailVisibility() {
      const photoActive = photoModeRef.current;
      const radiusSquared = photoActive
        ? photoDetailRadiusSquared
        : normalDetailRadiusSquared;
      const cameraRadiusSquared = photoActive
        ? photoCameraDetailRadiusSquared
        : normalCameraDetailRadiusSquared;
      for (const { id } of BIOME_ATLAS) {
        const center = districtWorldPosition(id);
        const dx = pip.root.position.x - center.x;
        const dz = pip.root.position.z - center.z;
        const cameraDx = camera.position.x - center.x;
        const cameraDz = camera.position.z - center.z;
        const group = biomeBuildGroups[id];
        const nextVisible =
          dx * dx + dz * dz <= radiusSquared ||
          cameraDx * cameraDx + cameraDz * cameraDz <= cameraRadiusSquared;
        if (!group.visible && nextVisible) buildPieceTransitionFrames = 0;
        group.visible = nextVisible;
      }
    }
    updateBiomeDetailVisibility();

    function updateResidents() {
      let nearestResidentId: string | null = null;
      let nearestResidentDistance = 6.5;
      for (const resident of npcRigs) {
        const unlocked =
          townStagesRef.current[resident.biome] >= resident.unlockStage;
        const districtDx = pip.root.position.x - resident.centerX;
        const districtDz = pip.root.position.z - resident.centerZ;
        const cameraDx = camera.position.x - resident.centerX;
        const cameraDz = camera.position.z - resident.centerZ;
        const districtNearby =
          districtDx * districtDx + districtDz * districtDz <
            ((mobile ? 58 : 78) * detailRadiusScale) ** 2 ||
          cameraDx * cameraDx + cameraDz * cameraDz <
            ((photoModeRef.current ? (mobile ? 115 : 180) : mobile ? 78 : 110) *
              Math.max(0.78, detailRadiusScale)) **
              2;
        resident.root.visible = unlocked && districtNearby;
        if (!resident.root.visible) {
          showLabel(resident.label, false);
          continue;
        }
        if (!reduceMotion) {
          const routePosition =
            (elapsed * resident.speed + resident.phase) % resident.route.length;
          const routeIndex = Math.floor(routePosition);
          const amount = smoothstep(0, 1, routePosition - routeIndex);
          const from = resident.route[routeIndex];
          const to = resident.route[(routeIndex + 1) % resident.route.length];
          const previousX = resident.root.position.x;
          const previousZ = resident.root.position.z;
          resident.root.position.lerpVectors(from, to, amount);
          resident.root.position.y =
            landmarkGround(resident.root.position.x, resident.root.position.z) +
            Math.abs(Math.sin(elapsed * 5 + resident.phase)) * 0.035;
          resident.root.rotation.y = Math.atan2(
            resident.root.position.x - previousX,
            resident.root.position.z - previousZ,
          );
        }
        const distance = resident.root.position.distanceTo(pip.root.position);
        const near = distance < 16;
        showLabel(
          resident.label,
          labelsEnabled && near && !photoModeRef.current,
        );
        if (distance < nearestResidentDistance) {
          nearestResidentDistance = distance;
          nearestResidentId = resident.id;
        }
      }
      if (
        !nearbyResidentInitialized ||
        nearestResidentId !== lastNearbyResidentId
      ) {
        nearbyResidentInitialized = true;
        lastNearbyResidentId = nearestResidentId;
        onNearbyResidentChangeRef.current?.(nearestResidentId);
      }
    }

    function updateWildlife() {
      for (const animal of wildlifeRigs) {
        const districtDx = pip.root.position.x - animal.centerX;
        const districtDz = pip.root.position.z - animal.centerZ;
        const cameraDx = camera.position.x - animal.centerX;
        const cameraDz = camera.position.z - animal.centerZ;
        const districtNearby =
          districtDx * districtDx + districtDz * districtDz <
            ((mobile ? 62 : 84) * detailRadiusScale) ** 2 ||
          cameraDx * cameraDx + cameraDz * cameraDz <
            ((photoModeRef.current ? (mobile ? 115 : 180) : mobile ? 82 : 115) *
              Math.max(0.78, detailRadiusScale)) **
              2;
        animal.root.visible = districtNearby;
        if (!districtNearby) {
          showLabel(animal.label, false);
          continue;
        }
        if (!reduceMotion) {
          const angle = elapsed * animal.speed + animal.phase;
          const previousX = animal.root.position.x;
          const previousZ = animal.root.position.z;
          animal.root.position.x =
            animal.centerX + Math.cos(angle) * animal.radius;
          animal.root.position.z =
            animal.centerZ + Math.sin(angle * 0.91) * animal.radius * 0.72;
          const ground = landmarkGround(
            animal.root.position.x,
            animal.root.position.z,
          );
          animal.root.position.y =
            ground +
            (animal.flying
              ? 1.35 + Math.sin(angle * 2.4) * 0.55
              : Math.abs(Math.sin(angle * 4.8)) * 0.06);
          animal.root.rotation.y = Math.atan2(
            animal.root.position.x - previousX,
            animal.root.position.z - previousZ,
          );
          if (
            animal.definition.id.includes('moth') ||
            animal.definition.id.includes('bee')
          )
            animal.root.rotation.z = Math.sin(angle * 8) * 0.08;
        }
        const distance = animal.root.position.distanceTo(pip.root.position);
        showLabel(
          animal.label,
          labelsEnabled && distance < 13 && !photoModeRef.current,
        );
        if (distance < 4.8 && !sightedWildlife.has(animal.definition.id)) {
          sightedWildlife.add(animal.definition.id);
          onWildlifeSightingRef.current(animal.definition.id);
        }
      }
    }

    function updateSpirits() {
      spirits.forEach((spirit) => {
        spirit.root.visible = cofocusEnabledRef.current;
        if (!spirit.root.visible || reduceMotion) return;
        const routePosition =
          (elapsed * (0.045 + spirit.index * 0.009) + spirit.index * 0.81) %
          spirit.route.length;
        const routeIndex = Math.floor(routePosition);
        const amount = smoothstep(0, 1, routePosition - routeIndex);
        const from = spirit.route[routeIndex];
        const to = spirit.route[(routeIndex + 1) % spirit.route.length];
        spirit.root.position.x = THREE.MathUtils.lerp(from.x, to.x, amount);
        spirit.root.position.z = THREE.MathUtils.lerp(from.z, to.z, amount);
        spirit.root.position.y =
          landmarkGround(spirit.root.position.x, spirit.root.position.z) +
          Math.sin(elapsed * 1.7 + spirit.index) * 0.12;
        spirit.root.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      });
    }

    function updateTransit(now: number) {
      const requested = activeTransitRef.current;
      if (requested) {
        const key = `${requested}:${transitNonceRef.current}`;
        if (key !== lastTransitKey) {
          lastTransitKey = key;
          const system = transitSystems[requested];
          const routeDistance = system.curve.getLength();
          transitRuntime = {
            curve: system.curve,
            duration: reduceMotion
              ? 0.08
              : THREE.MathUtils.clamp(routeDistance / 13, 7.5, 16),
            id: requested,
            startedAt: now,
            vehicle: system.vehicle,
          };
          velocity.set(0, 0, 0);
        }
      }
      if (!transitRuntime) return false;
      const amount = THREE.MathUtils.clamp(
        (now - transitRuntime.startedAt) / (transitRuntime.duration * 1000),
        0,
        1,
      );
      const eased = smoothstep(0, 1, amount);
      const point = transitRuntime.curve.getPointAt(eased);
      const tangent = transitRuntime.curve.getTangentAt(Math.min(0.999, eased));
      transitRuntime.vehicle.position.copy(point);
      transitRuntime.vehicle.rotation.y = Math.atan2(tangent.x, tangent.z);
      pip.root.position.set(point.x, point.y + 0.42, point.z);
      pip.root.rotation.y = transitRuntime.vehicle.rotation.y;
      if (amount < 1) return true;
      const definition = TRANSIT_ROUTES.find(
        (route) => route.id === transitRuntime?.id,
      );
      if (definition) {
        const destination = districtWorldPosition(definition.to);
        pip.root.position.set(
          destination.x + 5.4,
          landmarkGround(destination.x + 5.4, destination.z + 3.8),
          destination.z + 3.8,
        );
      }
      transitRuntime = null;
      onTransitCompleteRef.current();
      return false;
    }

    function effectiveProgress() {
      const replay = replayProgressRef.current;
      return THREE.MathUtils.clamp(
        replay === null ? progressRef.current : replay,
        0,
        1,
      );
    }

    function progressForBiome(biome: BiomeId) {
      const replay = replayProgressRef.current;
      if (replay !== null) return THREE.MathUtils.clamp(replay, 0, 1);
      return THREE.MathUtils.clamp(
        progressByBiomeRef.current[biome] ?? 0,
        0,
        1,
      );
    }

    function effectiveGlobalProgress() {
      return Math.max(
        effectiveProgress(),
        ...BIOME_ATLAS.map(({ id }) => progressForBiome(id)),
      );
    }

    function collidesAt(
      x: number,
      z: number,
      feetY: number,
      buildProgress: number,
    ) {
      const radius = 0.27;
      return colliders.some((collider) => {
        const colliderProgress = collider.biome
          ? progressForBiome(collider.biome)
          : buildProgress;
        if (
          colliderProgress < collider.revealAt + 0.014 ||
          feetY >= collider.maxY ||
          feetY + 1.28 <= collider.minY
        )
          return false;
        const closestX = THREE.MathUtils.clamp(x, collider.minX, collider.maxX);
        const closestZ = THREE.MathUtils.clamp(z, collider.minZ, collider.maxZ);
        return (x - closestX) ** 2 + (z - closestZ) ** 2 < radius ** 2;
      });
    }

    function canStandAt(
      x: number,
      z: number,
      feetY: number,
      buildProgress: number,
    ) {
      // The finite terrain visibly falls into the surrounding water; stop Pip at
      // that shoreline instead of relying on an unexplained square map clamp.
      const nextGround = heightAt(x, z);
      if (nextGround < 0.08) return false;
      // Sample terrain-to-terrain height rather than Pip's damped visual Y so
      // steep cliff faces cannot be climbed simply by running into them. The
      // authored indoor stairs use their own floor interpolation and therefore
      // remain fully walkable.
      if (!insideHeroHouse && !activeDistrictInterior) {
        const currentGround = heightAt(
          pip.root.position.x,
          pip.root.position.z,
        );
        const terrainStep = nextGround - currentGround;
        if (terrainStep > 0.72 || terrainStep < -1.15) return false;
      }
      return !collidesAt(x, z, feetY, buildProgress);
    }

    function updateInstances(delta: number) {
      const fast = reduceMotion ? 80 : 10;
      activeTrees.forEach((datum, index) => {
        const ecologyProgress = 0.22 + progressForBiome(datum.biome) * 0.78;
        const amount = smoothstep(
          datum.revealAt,
          datum.revealAt + 0.016,
          ecologyProgress,
        );
        const trunkAmount = reduceMotion
          ? amount
          : THREE.MathUtils.damp(
              Number(trunkMesh.userData[`p${index}`] ?? 0),
              amount,
              fast,
              delta,
            );
        trunkMesh.userData[`p${index}`] = trunkAmount;
        const lowerAmount = smoothstep(0.2, 0.76, trunkAmount);
        const upperAmount = smoothstep(0.48, 1, trunkAmount);
        const broadCrown =
          datum.biome === 'meadow' ||
          datum.biome === 'autumn' ||
          datum.biome === 'marsh' ||
          datum.biome === 'coastal';
        const crownSeasonScale =
          season === 'winter'
            ? 0.34
            : season === 'autumn'
              ? 0.86
              : season === 'spring'
                ? 1.08
                : 1;
        const trunkHeight = datum.scale * 1.32;
        matrixPosition.set(
          datum.x,
          datum.y + trunkHeight * trunkAmount * 0.5,
          datum.z,
        );
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(
          datum.scale,
          Math.max(0.001, trunkHeight * trunkAmount),
          datum.scale,
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        trunkMesh.setMatrixAt(index, matrix);
        matrixPosition.set(
          datum.x,
          datum.y + trunkHeight * trunkAmount + 0.34 * datum.scale,
          datum.z,
        );
        const lowerScale = Math.max(
          0.001,
          datum.scale * lowerAmount * crownSeasonScale,
        );
        matrixScale.set(
          lowerScale * (broadCrown ? 1.3 : 1),
          lowerScale * (broadCrown ? 0.68 : 1),
          lowerScale * (broadCrown ? 1.3 : 1),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        crownLowerMesh.setMatrixAt(index, matrix);
        matrixPosition.y += 0.64 * datum.scale;
        const upperScale = Math.max(
          0.001,
          datum.scale * 0.86 * upperAmount * crownSeasonScale,
        );
        matrixScale.set(
          upperScale * (broadCrown ? 1.14 : 1),
          upperScale * (broadCrown ? 0.62 : 1),
          upperScale * (broadCrown ? 1.14 : 1),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        crownUpperMesh.setMatrixAt(index, matrix);
      });
      activeRocks.forEach((datum, index) => {
        const ecologyProgress = 0.22 + progressForBiome(datum.biome) * 0.78;
        const amount = smoothstep(
          datum.revealAt,
          datum.revealAt + 0.012,
          ecologyProgress,
        );
        matrixPosition.set(
          datum.x,
          datum.y + 0.18 * datum.scale * amount,
          datum.z,
        );
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(
          datum.scale,
          Math.max(0.001, datum.scale * amount),
          datum.scale * (0.75 + hash01(rootSeed, datum.id, 'shape') * 0.35),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        rockMesh.setMatrixAt(index, matrix);
      });
      activeFlowers.forEach((datum, index) => {
        const ecologyProgress = 0.22 + progressForBiome(datum.biome) * 0.78;
        const amount = smoothstep(
          datum.revealAt,
          datum.revealAt + 0.009,
          ecologyProgress,
        );
        const flowerSeasonScale =
          season === 'winter'
            ? 0.12
            : season === 'autumn'
              ? 0.58
              : season === 'spring'
                ? 1.28
                : 1;
        const stemHeight = 0.28 * datum.scale * amount * flowerSeasonScale;
        matrixPosition.set(datum.x, datum.y + stemHeight * 0.5, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(
          datum.scale * flowerSeasonScale,
          Math.max(0.001, datum.scale * amount * flowerSeasonScale),
          datum.scale * flowerSeasonScale,
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        stemMesh.setMatrixAt(index, matrix);
        matrixPosition.y = datum.y + stemHeight + 0.025;
        matrixScale.setScalar(
          Math.max(
            0.001,
            datum.scale * flowerSeasonScale * smoothstep(0.45, 1, amount),
          ),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        bloomMesh.setMatrixAt(index, matrix);
      });
      const memory = weatherMemoryRef.current;
      const snowAmount = THREE.MathUtils.clamp(
        memory.snow +
          (season === 'winter' ? 0.55 : season === 'spring' ? 0.08 : 0),
        0,
        1,
      );
      const rainAmount = THREE.MathUtils.clamp(
        memory.rain + (season === 'spring' ? 0.12 : 0),
        0,
        1,
      );
      activeSnowPatches.forEach((datum, index) => {
        const amount = snowAmount * (datum.biome === 'alpine' ? 1 : 0.78);
        matrixPosition.set(datum.x, datum.y + 0.035, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(
          datum.scale * Math.max(0.001, amount),
          datum.scale * Math.max(0.001, amount),
          datum.scale * Math.max(0.001, amount),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        snowPatchMesh.setMatrixAt(index, matrix);
      });
      activePuddles.forEach((datum, index) => {
        const amount = rainAmount * (datum.biome === 'marsh' ? 1 : 0.72);
        matrixPosition.set(datum.x, datum.y + 0.045, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(
          datum.scale * Math.max(0.001, amount),
          datum.scale * Math.max(0.001, amount),
          datum.scale * Math.max(0.001, amount),
        );
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        puddleMesh.setMatrixAt(index, matrix);
      });
      snowMaterial.opacity = 0.9 * snowAmount;
      puddleMaterial.opacity = 0.58 * rainAmount;
      for (const object of [
        trunkMesh,
        crownLowerMesh,
        crownUpperMesh,
        rockMesh,
        stemMesh,
        bloomMesh,
        snowPatchMesh,
        puddleMesh,
      ])
        object.instanceMatrix.needsUpdate = true;
    }

    let cachedBuildTargetSignature = '';
    let cachedBuildTargetUntil = 0;
    let cachedBuildTarget: BuildTarget | null = null;
    const mutableBuildTarget: BuildTarget = {
      effectPosition: new THREE.Vector3(),
      key: '',
      movePosition: new THREE.Vector3(),
    };
    function nextBuildTarget(buildProgress: number, now: number) {
      const signature = `${config.biome}:${Math.round(buildProgress * 1000)}`;
      if (signature === cachedBuildTargetSignature) return cachedBuildTarget;
      // Fast previews advance through reveal thresholds every second. Give Pip
      // enough time to reach a site and visibly work before choosing another.
      if (cachedBuildTarget && now < cachedBuildTargetUntil)
        return cachedBuildTarget;
      let targetPiece: BuildPiece | null = null;
      let targetTree: EcoDatum | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const piece of buildPieces) {
        if (piece.biome && piece.biome !== config.biome) continue;
        const pieceProgress = piece.biome
          ? progressForBiome(piece.biome)
          : effectiveGlobalProgress();
        const revealDistance =
          piece.revealAt >= pieceProgress - 0.035
            ? piece.revealAt - pieceProgress
            : 1 + pieceProgress - piece.revealAt;
        const travelDistance = Math.hypot(
          piece.focus.x - pip.root.position.x,
          piece.focus.z - pip.root.position.z,
        );
        const score = revealDistance + Math.min(0.22, travelDistance * 0.006);
        if (score < best) {
          best = score;
          targetPiece = piece;
          targetTree = null;
        }
      }
      for (const datum of activeTrees) {
        if (datum.biome !== config.biome) continue;
        const revealDistance =
          datum.revealAt >= buildProgress - 0.025
            ? datum.revealAt - buildProgress
            : 1 + buildProgress - datum.revealAt;
        const travelDistance = Math.hypot(
          datum.x - pip.root.position.x,
          datum.z - pip.root.position.z,
        );
        const score = revealDistance + Math.min(0.22, travelDistance * 0.006);
        if (score < best) {
          best = score;
          targetPiece = null;
          targetTree = datum;
        }
      }
      cachedBuildTargetSignature = signature;
      cachedBuildTargetUntil = now + 18_000;
      if (targetPiece) {
        mutableBuildTarget.movePosition.copy(targetPiece.focus);
        mutableBuildTarget.effectPosition.copy(targetPiece.basePosition);
        mutableBuildTarget.key = `piece-${targetPiece.object.id}`;
        cachedBuildTarget = mutableBuildTarget;
      } else if (targetTree) {
        mutableBuildTarget.movePosition.set(
          targetTree.x,
          targetTree.y,
          targetTree.z,
        );
        mutableBuildTarget.effectPosition.set(
          targetTree.x,
          targetTree.y + 0.1,
          targetTree.z,
        );
        mutableBuildTarget.key = `tree-${targetTree.id}`;
        cachedBuildTarget = mutableBuildTarget;
      } else {
        cachedBuildTarget = null;
      }
      return cachedBuildTarget;
    }

    function resize() {
      const width = Math.max(1, mountRef.current?.clientWidth ?? 1);
      const height = Math.max(1, mountRef.current?.clientHeight ?? 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      labelRenderer.setSize(width, height);
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    function animate() {
      const now = performance.now();
      if (document.hidden) {
        lastFrameAt = now;
        return;
      }
      const frameElapsed = now - lastFrameAt;
      if (frameElapsed < targetFrameDuration) return;
      const delta = Math.min(0.05, Math.max(0.001, frameElapsed / 1000));
      lastFrameAt = now - (frameElapsed % targetFrameDuration);
      elapsed += delta;
      if (dayCycleAutoRef.current && !reduceMotion)
        solarPhase = (solarPhase + delta / DAY_CYCLE_SECONDS) % 1;
      const solarAngle = solarPhase * Math.PI * 2 - Math.PI / 2;
      const sunHeight = Math.sin(solarAngle);
      const daylight = smoothstep(-0.18, 0.23, sunHeight);
      const goldenMix = Math.exp(-Math.pow(sunHeight / 0.24, 2));
      skyColor
        .copy(nightSky)
        .lerp(daySky, daylight)
        .lerp(goldenSky, goldenMix * 0.42);
      fogColor
        .copy(nightFog)
        .lerp(dayFog, daylight)
        .lerp(goldenFog, goldenMix * 0.28);
      if (scene.background instanceof THREE.Color)
        scene.background.copy(skyColor);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(fogColor);
        scene.fog.density = THREE.MathUtils.lerp(0.0043, 0.00265, daylight);
      }
      hemisphere.color.copy(nightHemisphere).lerp(dayHemisphere, daylight);
      hemisphere.groundColor
        .copy(nightGroundLight)
        .lerp(dayGroundLight, daylight);
      hemisphere.intensity =
        THREE.MathUtils.lerp(0.86, 2.22, daylight) + goldenMix * 0.08;
      lightColor
        .copy(nightSun)
        .lerp(daySun, daylight)
        .lerp(goldenSun, goldenMix * 0.52);
      sun.color.copy(lightColor);
      sun.intensity =
        THREE.MathUtils.lerp(0.46, 4.05, daylight) + goldenMix * 0.3;
      renderer.toneMappingExposure = THREE.MathUtils.lerp(0.9, 1.03, daylight);
      starMaterial.opacity = (1 - daylight) * 0.9;
      sunDiscMaterial.opacity = smoothstep(-0.02, 0.16, sunHeight) * 0.92;
      moonMaterial.opacity = (1 - daylight) * 0.88;
      waterMaterial.color.copy(nightWater).lerp(dayWater, daylight);
      cloudMaterial.opacity = THREE.MathUtils.lerp(0.16, 0.48, daylight);
      for (const kit of Object.values(materialKits))
        kit.window.emissiveIntensity = THREE.MathUtils.lerp(
          1.18,
          0.24,
          daylight,
        );
      for (const interiorLight of districtInteriorLights) {
        const lightDx = pip.root.position.x - interiorLight.light.position.x;
        const lightDz = pip.root.position.z - interiorLight.light.position.z;
        const cameraLightDx =
          camera.position.x - interiorLight.light.position.x;
        const cameraLightDz =
          camera.position.z - interiorLight.light.position.z;
        const lightNearby =
          lightDx * lightDx + lightDz * lightDz < 42 ** 2 ||
          cameraLightDx * cameraLightDx + cameraLightDz * cameraLightDz <
            (photoModeRef.current ? 90 : 58) ** 2;
        interiorLight.light.visible = lightNearby;
        if (!lightNearby) continue;
        const reveal = smoothstep(
          interiorLight.revealAt,
          interiorLight.revealAt + 0.025,
          progressForBiome(interiorLight.biome),
        );
        interiorLight.light.intensity =
          reveal * THREE.MathUtils.lerp(0.82, 0.08, daylight);
      }
      const buildProgress = effectiveProgress();
      const globalBuildProgress = effectiveGlobalProgress();
      const rememberedWeather = weatherMemoryRef.current;
      terrainWeatherTint.set('#ffffff');
      terrainWeatherTint.lerp(terrainHeatTint, rememberedWeather.heat * 0.16);
      terrainWeatherTint.lerp(terrainWetTint, rememberedWeather.rain * 0.18);
      terrainWeatherTint.lerp(terrainSnowTint, rememberedWeather.snow * 0.2);
      const terrainMaterialSignature = `${rememberedWeather.heat.toFixed(3)}:${rememberedWeather.rain.toFixed(3)}:${rememberedWeather.snow.toFixed(3)}`;

      if (
        terrainMaterial.userData.weatherSignature !== terrainMaterialSignature
      ) {
        terrainMaterial.userData.weatherSignature = terrainMaterialSignature;
        terrainMaterial.color.copy(terrainWeatherTint);
        terrainMaterial.roughness = THREE.MathUtils.lerp(
          0.97,
          0.63,
          rememberedWeather.rain * 0.65,
        );
        terrainMaterial.metalness = rememberedWeather.rain * 0.055;
        coarseTerrainMaterial.color.copy(terrainWeatherTint);
        coarseTerrainMaterial.roughness = THREE.MathUtils.lerp(
          0.99,
          0.72,
          rememberedWeather.rain * 0.5,
        );
        coarseTerrainMaterial.metalness = rememberedWeather.rain * 0.025;
      }
      if (frame % 30 === 0) syncDecorations();
      syncLivingTownVisuals(now);

      const nextBuildPieceSignature = [
        Math.round(buildProgress * 1000),
        ...BIOME_ATLAS.map(({ id }) => Math.round(progressForBiome(id) * 1000)),
      ].join(':');
      if (nextBuildPieceSignature !== buildPieceSignature) {
        buildPieceSignature = nextBuildPieceSignature;
        buildPieceTransitionFrames = 0;
      }
      if (
        buildPieceTransitionFrames < (reduceMotion ? 1 : 18) ||
        frame % 180 === 0
      ) {
        buildPieces.forEach((piece) => {
          if (piece.biome && !biomeBuildGroups[piece.biome].visible) return;
          const pieceBuildProgress = piece.biome
            ? progressForBiome(piece.biome)
            : globalBuildProgress;
          const target = smoothstep(
            piece.revealAt,
            piece.revealAt + 0.018,
            pieceBuildProgress,
          );
          piece.progress = reduceMotion
            ? target
            : THREE.MathUtils.damp(piece.progress, target, 7.5, delta);
          piece.object.visible = piece.progress > 0.002;
          piece.object.scale
            .copy(piece.baseScale)
            .multiplyScalar(Math.max(0.001, piece.progress));
          piece.object.position.copy(piece.basePosition);
          piece.object.position.y -= (1 - piece.progress) * 0.22;
        });
        buildPieceTransitionFrames += 1;
      }
      const nextInstanceSignature = [
        nextBuildPieceSignature,
        Math.round(rememberedWeather.rain * 100),
        Math.round(rememberedWeather.snow * 100),
      ].join(':');
      if (nextInstanceSignature !== instanceSignature) {
        instanceSignature = nextInstanceSignature;
        instanceTransitionFrames = 0;
      }
      if (
        instanceTransitionFrames < (reduceMotion ? 1 : 14) ||
        frame % 120 === 0
      ) {
        updateInstances(delta);
        instanceTransitionFrames += 1;
      }

      const hasManualInput =
        inputs.up || inputs.down || inputs.left || inputs.right;
      let automaticBuildTarget: BuildTarget | null = null;
      desired.set(0, 0, 0);
      if (hasManualInput) {
        camera.getWorldDirection(cameraForward);
        cameraForward.y = 0;
        cameraForward.normalize();
        cameraRight.crossVectors(cameraForward, yAxis).normalize();
        if (inputs.up) desired.add(cameraForward);
        if (inputs.down) desired.sub(cameraForward);
        if (inputs.right) desired.add(cameraRight);
        if (inputs.left) desired.sub(cameraRight);
      } else if (
        runningRef.current &&
        pipFollowsBuildsRef.current &&
        viewModeRef.current === 'third' &&
        !reduceMotion &&
        now > manualUntil
      ) {
        automaticBuildTarget = nextBuildTarget(buildProgress, now);
        if (automaticBuildTarget) {
          desired
            .copy(automaticBuildTarget.movePosition)
            .sub(pip.root.position);
          desired.y = 0;
          if (desired.length() < 0.95) desired.set(0, 0, 0);
        }
      }
      const sprinting = hasManualInput && (runModeRef.current || shiftRunning);
      if (desired.lengthSq() > 0)
        desired
          .normalize()
          .multiplyScalar(hasManualInput ? (sprinting ? 6.15 : 3.7) : 2.2);
      velocity.x = THREE.MathUtils.damp(
        velocity.x,
        desired.x,
        hasManualInput ? (sprinting ? 10 : 8) : 4.5,
        delta,
      );
      velocity.z = THREE.MathUtils.damp(
        velocity.z,
        desired.z,
        hasManualInput ? (sprinting ? 10 : 8) : 4.5,
        delta,
      );
      const candidateX = pip.root.position.x + velocity.x * delta;
      if (
        canStandAt(
          candidateX,
          pip.root.position.z,
          pip.root.position.y,
          buildProgress,
        )
      )
        pip.root.position.x = candidateX;
      else velocity.x = 0;
      const candidateZ = pip.root.position.z + velocity.z * delta;
      if (
        canStandAt(
          pip.root.position.x,
          candidateZ,
          pip.root.position.y,
          buildProgress,
        )
      )
        pip.root.position.z = candidateZ;
      else velocity.z = 0;
      pip.root.position.x = THREE.MathUtils.clamp(
        pip.root.position.x,
        -MAP_HALF_EXTENT + 1.2,
        MAP_HALF_EXTENT - 1.2,
      );
      pip.root.position.z = THREE.MathUtils.clamp(
        pip.root.position.z,
        -MAP_HALF_EXTENT + 1.2,
        MAP_HALF_EXTENT - 1.2,
      );
      let targetFeetY = Math.max(
        0.04,
        heightAt(pip.root.position.x, pip.root.position.z),
      );
      insideHeroHouse = false;
      activeDistrictInterior = null;
      if (heroHouse && globalBuildProgress >= 0.07) {
        const localX = pip.root.position.x - heroHouse.centerX;
        const localZ = pip.root.position.z - heroHouse.centerZ;
        insideHeroHouse =
          Math.abs(localX) < heroHouse.width / 2 - 0.13 &&
          Math.abs(localZ) < heroHouse.depth / 2 - 0.13;
        const onStairs =
          insideHeroHouse &&
          localX > -2.52 &&
          localX < -1.32 &&
          localZ > -1.42 &&
          localZ < 1.53 &&
          globalBuildProgress >= 0.4;
        if (onStairs) {
          const stairProgress = THREE.MathUtils.clamp(
            (1.42 - localZ) / 2.77,
            0,
            1,
          );
          targetFeetY = heroHouse.baseY + 0.52 + stairProgress * 2.04;
          if (stairProgress > 0.9) houseFloor = 1;
          else if (stairProgress < 0.1) houseFloor = 0;
        } else if (insideHeroHouse) {
          targetFeetY = heroHouse.baseY + (houseFloor === 1 ? 2.56 : 0.35);
        } else if (houseFloor === 0 || localZ > heroHouse.depth / 2) {
          houseFloor = 0;
        }
        if (insideHeroHouse && viewModeRef.current === 'third')
          heroHouse.roofs.forEach((roofObject) => {
            roofObject.visible = false;
          });
      }
      if (!insideHeroHouse) {
        for (const interior of districtInteriors) {
          if (progressForBiome(interior.biome) < interior.revealAt) continue;
          const localX = pip.root.position.x - interior.centerX;
          const localZ = pip.root.position.z - interior.centerZ;
          if (
            Math.abs(localX) < interior.width / 2 - 0.13 &&
            Math.abs(localZ) < interior.depth / 2 - 0.13
          ) {
            activeDistrictInterior = interior;
            break;
          }
        }
      }
      if (activeDistrictInterior) {
        const localX = pip.root.position.x - activeDistrictInterior.centerX;
        const localZ = pip.root.position.z - activeDistrictInterior.centerZ;
        const onStairs =
          localX > -2.32 &&
          localX < -1.18 &&
          localZ > -1.48 &&
          localZ < 1.38 &&
          progressForBiome(activeDistrictInterior.biome) >= 0.48;
        if (onStairs) {
          const stairProgress = THREE.MathUtils.clamp(
            (1.17 - localZ) / 2.5,
            0,
            1,
          );
          targetFeetY =
            activeDistrictInterior.baseY + 0.3 + stairProgress * 2.18;
          if (stairProgress > 0.9) districtHouseFloor = 1;
          else if (stairProgress < 0.1) districtHouseFloor = 0;
        } else {
          targetFeetY =
            activeDistrictInterior.baseY +
            (districtHouseFloor === 1 ? 2.49 : 0.31);
        }
        if (viewModeRef.current === 'third')
          activeDistrictInterior.roofs.forEach((roofObject) => {
            roofObject.visible = false;
          });
      } else {
        districtHouseFloor = 0;
      }
      pip.root.position.y = THREE.MathUtils.damp(
        pip.root.position.y,
        targetFeetY,
        13,
        delta,
      );
      const transitMoving = updateTransit(now);
      const terrainStreamChanged = refreshTerrainStream();
      if (
        chunkQueue.length > 0 &&
        frame % performanceProfile.chunkBuildStride === 0
      ) {
        const next = chunkQueue.shift();
        if (next && !chunks.has(chunkKey(...next))) makeChunk(...next);
        updateTerrainDiagnostics();
      }
      if (
        ecologyDirty &&
        (terrainStreamChanged ||
          chunkQueue.length === 0 ||
          now - lastEcologyRebuildAt >= 650)
      ) {
        rebuildEcology();
        cachedBuildTargetSignature = '';
        cachedBuildTargetUntil = 0;
        instanceTransitionFrames = 0;
      }
      if (frame % Math.max(4, performanceProfile.actorUpdateStride * 4) === 0)
        updateBiomeDetailVisibility();
      const speed = transitMoving ? 4.8 : Math.hypot(velocity.x, velocity.z);
      const targetDistance = automaticBuildTarget
        ? Math.hypot(
            automaticBuildTarget.movePosition.x - pip.root.position.x,
            automaticBuildTarget.movePosition.z - pip.root.position.z,
          )
        : Number.POSITIVE_INFINITY;
      const isWorking = Boolean(
        automaticBuildTarget &&
        runningRef.current &&
        !hasManualInput &&
        now > manualUntil &&
        !transitMoving &&
        (targetDistance < 1.18 || (targetDistance < 3 && speed < 0.35)),
      );
      const pipActivity = transitMoving
        ? 'traveling'
        : hasManualInput
          ? 'exploring'
          : isWorking
            ? 'building'
            : runningRef.current && automaticBuildTarget
              ? 'walking-to-site'
              : 'idle';
      if (worldElement.dataset.pipActivity !== pipActivity) {
        worldElement.dataset.pipActivity = pipActivity;
        onPipActivityChangeRef.current?.(pipActivity);
      }
      const buildTargetKey = automaticBuildTarget?.key ?? '';
      if (worldElement.dataset.buildTarget !== buildTargetKey)
        worldElement.dataset.buildTarget = buildTargetKey;
      if (automaticBuildTarget?.key !== previousWorkTargetKey) {
        previousWorkTargetKey = automaticBuildTarget?.key ?? '';
        workBlend = 0;
      }
      workBlend = reduceMotion
        ? Number(isWorking)
        : THREE.MathUtils.damp(workBlend, isWorking ? 1 : 0, 8.5, delta);
      if (!transitMoving && speed > 0.05) {
        const targetYaw = Math.atan2(velocity.x, velocity.z);
        let difference = targetYaw - pip.root.rotation.y;
        difference = Math.atan2(Math.sin(difference), Math.cos(difference));
        pip.root.rotation.y += difference * (1 - Math.exp(-delta * 10));
      } else if (automaticBuildTarget && workBlend > 0.04) {
        const targetYaw = Math.atan2(
          automaticBuildTarget.effectPosition.x - pip.root.position.x,
          automaticBuildTarget.effectPosition.z - pip.root.position.z,
        );
        let difference = targetYaw - pip.root.rotation.y;
        difference = Math.atan2(Math.sin(difference), Math.cos(difference));
        pip.root.rotation.y += difference * (1 - Math.exp(-delta * 8));
      }
      const stride =
        Math.sin(elapsed * (5.5 + speed * 2.4)) * Math.min(0.75, speed * 0.3);
      pip.legLeft.rotation.x = stride;
      pip.legRight.rotation.x = -stride;
      const toolStroke = reduceMotion
        ? 0.45
        : 0.5 + Math.sin(elapsed * 9.2) * 0.5;
      pip.armLeft.rotation.x = THREE.MathUtils.lerp(
        -stride * 0.7,
        -0.92,
        workBlend,
      );
      pip.armRight.rotation.x = THREE.MathUtils.lerp(
        stride * 0.7 - 0.18,
        -0.58 - toolStroke * 0.78,
        workBlend,
      );
      pip.armLeft.rotation.z = THREE.MathUtils.damp(
        pip.armLeft.rotation.z,
        workBlend * -0.14,
        10,
        delta,
      );
      pip.armRight.rotation.z = THREE.MathUtils.damp(
        pip.armRight.rotation.z,
        workBlend * 0.12,
        10,
        delta,
      );
      pip.carryBlock.visible = workBlend > 0.05;
      pip.carryBlock.scale.setScalar(Math.max(0.001, workBlend));

      const showWorkChips = Boolean(
        automaticBuildTarget && workBlend > 0.05 && !reduceMotion,
      );
      workChips.visible = showWorkChips;
      if (showWorkChips && automaticBuildTarget) {
        pip.toolTip.getWorldPosition(workToolPosition);
        workEffectPosition.copy(automaticBuildTarget.effectPosition);
        workEffectPosition.y = Math.max(
          workEffectPosition.y + 0.12,
          heightAt(workEffectPosition.x, workEffectPosition.z) + 0.12,
        );
        for (let index = 0; index < workChipCount; index += 1) {
          let phase = (elapsed * 0.82 + index / workChipCount) % 1;
          if (viewModeRef.current === 'first') phase = 0.32 + phase * 0.68;
          matrixPosition.lerpVectors(
            workToolPosition,
            workEffectPosition,
            phase,
          );
          const arc = Math.sin(phase * Math.PI);
          matrixPosition.y += arc * (0.42 + (index % 3) * 0.08);
          matrixPosition.x +=
            Math.sin(index * 2.13 + elapsed * 2.1) * arc * 0.07;
          matrixPosition.z +=
            Math.cos(index * 1.73 + elapsed * 1.8) * arc * 0.07;
          matrixQuaternion.setFromAxisAngle(
            yAxis,
            elapsed * 3.2 + index * 0.84,
          );
          const settle = phase > 0.88 ? Math.max(0.05, (1 - phase) / 0.12) : 1;
          matrixScale.setScalar((0.55 + arc * 0.45) * settle * workBlend);
          matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
          workChips.setMatrixAt(index, matrix);
        }
        workChips.instanceMatrix.needsUpdate = true;
      }
      pip.root.position.y += reduceMotion
        ? 0
        : Math.abs(Math.sin(elapsed * 8)) * Math.min(0.025, speed * 0.009);
      const blink =
        Math.sin(elapsed * 0.73 + hash01(rootSeed, 'blink') * 10) > 0.995
          ? 0.08
          : 1;
      pip.eyeLeft.scale.y = blink;
      pip.eyeRight.scale.y = blink;
      if (frame % performanceProfile.actorUpdateStride === 0) {
        updateResidents();
        updateWildlife();
        updateSpirits();
      }

      particles.forEach((points) => {
        if (points.userData.revealWithBuild) {
          (points.material as THREE.PointsMaterial).opacity =
            points.userData.baseOpacity * smoothstep(0.93, 1, buildProgress);
        }
        const attribute = points.geometry.getAttribute(
          'position',
        ) as THREE.BufferAttribute;
        const fallSpeed =
          config.weather === 'rain'
            ? 5.5
            : config.weather === 'snow'
              ? 0.72
              : 0;
        points.position.x = pip.root.position.x;
        points.position.z = pip.root.position.z;
        if (
          fallSpeed > 0 &&
          !reduceMotion &&
          frame % performanceProfile.particleUpdateStride === 0
        ) {
          for (let index = 0; index < attribute.count; index += 1) {
            let y =
              attribute.getY(index) -
              delta * fallSpeed * performanceProfile.particleUpdateStride;
            if (y < 0.4)
              y =
                13 +
                hash01(rootSeed, 'particle-reset', index, Math.floor(elapsed)) *
                  4;
            attribute.setY(index, y);
            if (config.weather === 'snow')
              attribute.setX(
                index,
                attribute.getX(index) +
                  Math.sin(elapsed + index) * delta * 0.04,
              );
          }
          attribute.needsUpdate = true;
        } else if (
          fallSpeed === 0 &&
          !reduceMotion &&
          frame % performanceProfile.particleUpdateStride === 0
        ) {
          points.rotation.y += delta * 0.025;
          points.position.y = Math.sin(elapsed * 0.6) * 0.16;
        }
      });
      if (seasonalLeaves) {
        seasonalLeaves.position.set(
          pip.root.position.x,
          pip.root.position.y,
          pip.root.position.z,
        );
        if (!reduceMotion) seasonalLeaves.rotation.y += delta * 0.035;
      }
      if (!reduceMotion) clouds.position.x = Math.sin(elapsed * 0.015) * 12;
      waterMaterial.opacity =
        THREE.MathUtils.lerp(0.61, 0.72, daylight) +
        rememberedWeather.rain * 0.04 +
        (reduceMotion ? 0 : Math.sin(elapsed * 0.45) * 0.025);
      waterMaterial.roughness = THREE.MathUtils.lerp(
        0.2,
        0.08,
        rememberedWeather.rain,
      );

      if (
        !reduceMotion &&
        moving.windmill &&
        progressForBiome('meadow') >= 0.81
      )
        moving.windmill.rotation.z -= delta * 0.62;
      moving.signatures.forEach(({ biome, object, revealAt }) => {
        if (!reduceMotion && progressForBiome(biome) >= revealAt)
          object.rotation.y +=
            delta * (biome === 'coastal' || biome === 'coral' ? 0.34 : 0.08);
      });
      if (!reduceMotion && moving.train && progressForBiome('meadow') >= 0.88) {
        moving.train.position.x = -7 + ((elapsed * 0.72) % 14);
        moving.train.position.y =
          landmarkGround(moving.train.position.x, 6.2) + 0.25;
      }

      const currentViewMode = viewModeRef.current;
      const photoActive = photoModeRef.current;
      if (photoActive && document.pointerLockElement === renderer.domElement)
        document.exitPointerLock();
      const targetFov = photoActive
        ? currentViewMode === 'first'
          ? 62
          : Math.max(54, baseCameraFov + 8)
        : baseCameraFov;
      const nextFov = THREE.MathUtils.damp(
        camera.fov,
        targetFov,
        reduceMotion ? 80 : 7,
        delta,
      );
      if (Math.abs(nextFov - camera.fov) > 0.001) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      controls.maxDistance = photoActive
        ? 190
        : config.camera === 'explore'
          ? 105
          : 145;
      labelRenderer.domElement.style.display =
        photoActive || !labelsEnabled ? 'none' : 'block';
      if (currentViewMode !== previousViewMode) {
        if (currentViewMode === 'first') {
          // Three.js cameras look down local -Z while Pip's modeled face looks
          // down local +Z. Offset by PI so first person begins in the same
          // direction Pip was visibly facing.
          firstYaw = pip.root.rotation.y + Math.PI;
          firstPitch = -0.08;
        } else {
          if (document.pointerLockElement === renderer.domElement)
            document.exitPointerLock();
          camera.position.set(
            pip.root.position.x + Math.sin(firstYaw) * 8.5,
            pip.root.position.y + 5.4,
            pip.root.position.z + Math.cos(firstYaw) * 8.5,
          );
          lockThirdPersonOrbitToPip(false);
        }
        previousViewMode = currentViewMode;
      }
      if (currentViewMode === 'first') {
        controls.enabled = false;
        pip.root.visible = false;
        camera.rotation.order = 'YXZ';
        camera.position.set(
          pip.root.position.x,
          pip.root.position.y + 1.28,
          pip.root.position.z,
        );
        camera.rotation.set(firstPitch, firstYaw, 0);
      } else {
        controls.enabled = true;
        pip.root.visible = true;
        // Translate the camera by the anchor's movement, then overwrite the
        // target exactly. This preserves the user's orbit/zoom while preventing
        // target drift during manual walking, build-following, transit, or stairs.
        lockThirdPersonOrbitToPip();
      }
      const celestialX = Math.cos(solarAngle) * 175;
      const celestialY = 34 + Math.max(-0.08, sunHeight) * 135;
      const celestialZ = Math.sin(solarAngle * 0.42) * 92;
      sun.position.set(
        pip.root.position.x + celestialX,
        pip.root.position.y + Math.max(34, celestialY),
        pip.root.position.z + celestialZ,
      );
      sun.target.position.copy(pip.root.position);
      sunDisc.position.set(
        pip.root.position.x + celestialX,
        pip.root.position.y + celestialY,
        pip.root.position.z + celestialZ,
      );
      moon.position.set(
        pip.root.position.x - celestialX,
        pip.root.position.y + 56 + Math.max(0, -sunHeight) * 96,
        pip.root.position.z - celestialZ,
      );
      if (completedRef.current && !reduceMotion)
        sun.intensity += Math.sin(elapsed * 1.2) * 0.1;
      let nearestLabel = districtLabels[0];
      let nearestLabelDistance = Number.POSITIVE_INFINITY;
      for (const label of districtLabels) {
        const distanceSquared =
          (pip.root.position.x - label.x) ** 2 +
          (pip.root.position.z - label.z) ** 2;
        if (distanceSquared < nearestLabelDistance) {
          nearestLabel = label;
          nearestLabelDistance = distanceSquared;
        }
      }
      for (const label of districtLabels) {
        const distanceSquared =
          (pip.root.position.x - label.x) ** 2 +
          (pip.root.position.z - label.z) ** 2;
        const shouldShow =
          labelsEnabled &&
          !photoActive &&
          ((label === nearestLabel && distanceSquared < 46 ** 2) ||
            (label.biome === config.biome && distanceSquared < 28 ** 2));
        showLabel(label.element, shouldShow);
      }
      if (now - lastLocationCallbackAt >= 1_000) {
        lastLocationCallbackAt = now;
        onPlayerLocationChangeRef.current?.(playerLocationSnapshot());
      }
      if (controls.enabled) controls.update();
      renderer.render(scene, camera);
      if (controls.enabled && diagnosticFrames === 0) {
        orbitScreenPosition.copy(orbitAnchor).project(camera);
        renderer.domElement.dataset.orbitPivotScreenX = (
          (orbitScreenPosition.x + 1) /
          2
        ).toFixed(4);
        renderer.domElement.dataset.orbitPivotScreenY = (
          (1 - orbitScreenPosition.y) /
          2
        ).toFixed(4);
        renderer.domElement.dataset.orbitTargetError = controls.target
          .distanceTo(orbitAnchor)
          .toFixed(4);
      }
      if (labelsEnabled && frame % performanceProfile.labelFrameStride === 0)
        labelRenderer.render(scene, camera);
      diagnosticFrames += 1;
      const diagnosticElapsed = now - diagnosticWindowStartedAt;
      if (diagnosticElapsed >= 2_500) {
        const measuredFps = (diagnosticFrames * 1_000) / diagnosticElapsed;
        const fpsValue = measuredFps.toFixed(0);
        worldElement.dataset.renderFps = fpsValue;
        worldElement.dataset.renderDpr = renderDpr.toFixed(2);
        worldElement.dataset.renderCalls = String(renderer.info.render.calls);
        worldElement.dataset.renderTriangles = String(
          renderer.info.render.triangles,
        );
        renderer.domElement.dataset.renderFps = fpsValue;
        renderer.domElement.dataset.renderDpr = renderDpr.toFixed(2);
        renderer.domElement.dataset.renderCalls = String(
          renderer.info.render.calls,
        );
        renderer.domElement.dataset.renderTriangles = String(
          renderer.info.render.triangles,
        );

        if (qualityMode === 'auto') {
          if (
            measuredFps < performanceProfile.targetFps * 0.78 &&
            renderDpr > performanceProfile.minDpr + 0.04
          ) {
            renderDpr = Math.max(performanceProfile.minDpr, renderDpr - 0.15);
            renderer.setPixelRatio(renderDpr);
            resize();
            healthyDiagnosticWindows = 0;
            worldElement.dataset.adaptiveStatus = 'reduced-resolution';
            renderer.domElement.dataset.adaptiveStatus = 'reduced-resolution';
          } else if (
            measuredFps >= performanceProfile.targetFps * 0.94 &&
            renderDpr <
              Math.min(window.devicePixelRatio, performanceProfile.maxDpr) -
                0.04
          ) {
            healthyDiagnosticWindows += 1;
            if (healthyDiagnosticWindows >= 4) {
              renderDpr = Math.min(
                window.devicePixelRatio,
                performanceProfile.maxDpr,
                renderDpr + 0.1,
              );
              renderer.setPixelRatio(renderDpr);
              resize();
              healthyDiagnosticWindows = 0;
              worldElement.dataset.adaptiveStatus = 'restored-resolution';
              renderer.domElement.dataset.adaptiveStatus =
                'restored-resolution';
            }
          } else {
            healthyDiagnosticWindows = 0;
            worldElement.dataset.adaptiveStatus = 'steady';
            renderer.domElement.dataset.adaptiveStatus = 'steady';
          }
        } else {
          worldElement.dataset.adaptiveStatus = 'fixed';
          renderer.domElement.dataset.adaptiveStatus = 'fixed';
        }
        diagnosticFrames = 0;
        diagnosticWindowStartedAt = now;
      }
      if (frame % 45 === 0) {
        const locationSnapshot = playerLocationSnapshot();
        const nextPhaseLabel =
          solarPhase < 0.18 || solarPhase >= 0.9
            ? 'Night'
            : solarPhase < 0.34
              ? 'Dawn'
              : solarPhase < 0.66
                ? 'Daylight'
                : solarPhase < 0.82
                  ? 'Golden hour'
                  : 'Twilight';
        setDayPhaseLabel(nextPhaseLabel);
        setTravelled(
          Math.floor(
            Math.hypot(
              pip.root.position.x - selectedDistrict.x,
              pip.root.position.z - selectedDistrict.z,
            ),
          ),
        );
        setLocation(locationSnapshot.location);
      }
      frame += 1;
    }
    renderer.setAnimationLoop(animate);

    return () => {
      window.clearTimeout(motionPreferenceTimer);
      motionQuery.removeEventListener('change', onMotionPreferenceChange);
      resizeObserver.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener(
        'pointerdown',
        normalizeModifiedOrbit,
        { capture: true },
      );
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener(
        'contextmenu',
        preventWorldContextMenu,
      );
      renderer.domElement.removeEventListener(
        'moss-minutes:capture-world',
        onCaptureWorld,
      );
      if (document.pointerLockElement === renderer.domElement)
        document.exitPointerLock();
      document.removeEventListener('mousemove', onLockedMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      mount.removeEventListener('pointerdown', onDpadPointerDown);
      mount.removeEventListener('pointerup', onDpadPointerStop);
      mount.removeEventListener('pointercancel', onDpadPointerStop);
      mount.removeEventListener('lostpointercapture', onDpadPointerStop);
      mount.removeEventListener('click', onDpadKeyboardClick);
      dpadPulseTimers.forEach((timer) => window.clearTimeout(timer));
      mount.removeEventListener('moss-minutes:center-camera', onCenterCamera);
      if (lastNearbyResidentId !== null)
        onNearbyResidentChangeRef.current?.(null);
      controls.removeEventListener('start', onOrbitStart);
      controls.removeEventListener('end', onOrbitEnd);
      controls.dispose();
      scene.traverse((object) => {
        if (
          !(object instanceof THREE.Mesh) &&
          !(object instanceof THREE.Points) &&
          !(object instanceof THREE.Line)
        )
          return;
        object.geometry.dispose();
        const objectMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        objectMaterials.forEach((material) => material.dispose());
      });
      scene.clear();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
      setMouseCaptured(false);
      setMouseLookFallback(false);
    };
  }, [config, qualityMode, season, seed]);

  return (
    <div ref={mountRef} className="procedural-world absolute inset-0">
      {!photoMode && (
        <div className="pointer-events-none absolute inset-0">
          <button
            type="button"
            onClick={() =>
              setViewMode((previous) =>
                previous === 'third' ? 'first' : 'third',
              )
            }
            className="pointer-events-auto absolute right-3 top-[74px] z-30 min-h-11 rounded-lg border border-white/35 bg-[#263426]/78 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.12em] text-white shadow-lg backdrop-blur-md transition-colors hover:bg-[#263426]/92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370] sm:right-5 sm:top-[78px]"
            aria-label={
              viewMode === 'third'
                ? 'Enter first-person view. Click the world to look around.'
                : 'Return to third-person view. Drag to orbit.'
            }
            aria-keyshortcuts="F"
          >
            <span className="sm:hidden">
              {viewMode === 'third' ? 'First person' : 'Show Pip'}
            </span>
            <span className="hidden sm:inline">
              {viewMode === 'third' ? 'Enter first person' : 'Show Pip'}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setDayCycleAuto((previous) => {
                const next = !previous;
                dayCycleAutoRef.current = next;
                return next;
              })
            }
            disabled={motionReduced}
            aria-pressed={dayCycleAuto}
            aria-label={
              motionReduced
                ? 'Automatic day and night is paused by reduced motion settings'
                : `${dayCycleAuto ? 'Pause' : 'Resume'} the automatic day and night cycle. Current phase: ${dayPhaseLabel}`
            }
            className="pointer-events-auto absolute right-3 top-[122px] z-30 min-h-11 rounded-lg border border-white/35 bg-[#263426]/78 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-white shadow-lg backdrop-blur-md transition-colors hover:bg-[#263426]/92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370] disabled:cursor-not-allowed disabled:opacity-70 sm:right-5 sm:top-[126px]"
            title={
              motionReduced
                ? 'Paused for reduced motion'
                : dayCycleAuto
                  ? 'Pause Day & Night'
                  : 'Resume Day & Night'
            }
          >
            <span className="sm:hidden">
              {motionReduced
                ? '◐ Static'
                : dayCycleAuto
                  ? '◐ Auto sky'
                  : '◐ Paused'}
            </span>
            <span className="hidden sm:inline">
              {motionReduced
                ? '◐ Static sky'
                : dayCycleAuto
                  ? `◐ ${dayPhaseLabel} · auto`
                  : `◐ ${dayPhaseLabel} · paused`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onPipFollowBuildsChange(!pipFollowsBuilds)}
            aria-pressed={pipFollowsBuilds}
            aria-label={
              pipFollowsBuilds
                ? 'Park Pip. The timer will keep growing the world.'
                : 'Let Pip follow active build sites while the timer runs.'
            }
            className={`pointer-events-auto absolute right-3 top-[170px] z-30 min-h-11 rounded-lg border px-3 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-white shadow-lg backdrop-blur-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370] sm:right-5 sm:top-[174px] ${
              pipFollowsBuilds
                ? 'border-[#f5d370]/55 bg-[#36583f]/92 hover:bg-[#3f6849]'
                : 'border-white/35 bg-[#263426]/78 hover:bg-[#263426]/92'
            }`}
            title={pipFollowsBuilds ? 'Park Pip' : 'Follow Build Sites'}
          >
            <span className="sm:hidden">
              {pipFollowsBuilds ? 'Pip · follow' : 'Pip · parked'}
            </span>
            <span className="hidden sm:inline">
              {pipFollowsBuilds
                ? 'Pip follows builds · on'
                : 'Pip parked · off'}
            </span>
          </button>
          {viewMode === 'third' && (
            <button
              type="button"
              onClick={() =>
                mountRef.current?.dispatchEvent(
                  new Event('moss-minutes:center-camera'),
                )
              }
              className="pointer-events-auto absolute right-3 top-[218px] z-30 min-h-11 rounded-lg border border-white/35 bg-[#263426]/78 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.1em] text-white shadow-lg backdrop-blur-md transition-colors hover:bg-[#263426]/92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370] sm:right-5 sm:top-[222px]"
              aria-label="Reset the third-person camera angle around Pip"
              title="Reset View Around Pip"
            >
              <span className="sm:hidden">◎ Reset</span>
              <span className="hidden sm:inline">◎ Reset view</span>
            </button>
          )}
          {viewMode === 'first' && (
            <span
              className="pointer-events-none absolute left-1/2 top-1/2 z-20 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 shadow-[0_0_0_1px_rgba(29,42,29,0.35)]"
              aria-hidden="true"
            />
          )}
          {viewMode === 'first' && (
            <output
              aria-live="polite"
              className="pointer-events-none absolute right-3 top-[220px] z-30 rounded-md border border-white/30 bg-[#263426]/68 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-white/85 shadow-lg backdrop-blur-md sm:right-5 sm:top-[224px] sm:text-[11px]"
            >
              {mouseCaptured
                ? 'Mouse look on · Esc releases cursor'
                : mouseLookFallback
                  ? 'Drag anywhere to look'
                  : 'Click world for mouse look'}
            </output>
          )}
          <div className="pointer-events-none absolute bottom-[86px] left-1/2 z-20 w-max max-w-[calc(100%_-_1rem)] -translate-x-1/2 whitespace-normal rounded-md border border-white/35 bg-[#263426]/72 px-3 py-1.5 text-center text-[9px] font-bold uppercase leading-4 tracking-[0.13em] text-white/85 shadow-lg backdrop-blur-md sm:whitespace-nowrap sm:text-[10px]">
            {hoveredSecret
              ? foundSecrets.includes(hoveredSecret)
                ? 'Oddity rediscovered · click it'
                : 'Something odd is here · click it'
              : `${location} · ${travelled}m from arrival`}
          </div>
          <fieldset
            className="pointer-events-auto absolute bottom-[116px] right-3 z-30 m-0 grid min-w-0 grid-cols-3 gap-1 border-0 p-0 sm:bottom-[122px] sm:right-5"
            aria-label="Move Pip"
          >
            <button
              type="button"
              aria-pressed={runMode}
              onClick={() =>
                setRunMode((previous) => {
                  const next = !previous;
                  runModeRef.current = next;
                  return next;
                })
              }
              className="col-span-3 min-h-11 rounded-xl border border-white/40 bg-[#263426]/80 px-2 text-[9px] font-bold uppercase tracking-[0.1em] text-white shadow-lg backdrop-blur-md transition-colors hover:bg-[#375134]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370]"
              title="Toggle Running. You Can Also Hold Shift"
            >
              {runMode ? '⚡ Run on' : '🚶 Walk'}{' '}
              <span className="opacity-65">· Shift</span>
            </button>
            <span />
            <button
              type="button"
              data-move="up"
              aria-label="Move Pip forward"
              className="world-move-button"
            >
              ↑
            </button>
            <span />
            <button
              type="button"
              data-move="left"
              aria-label="Move Pip left"
              className="world-move-button"
            >
              ←
            </button>
            <button
              type="button"
              data-move="down"
              aria-label="Move Pip backward"
              className="world-move-button"
            >
              ↓
            </button>
            <button
              type="button"
              data-move="right"
              aria-label="Move Pip right"
              className="world-move-button"
            >
              →
            </button>
          </fieldset>
        </div>
      )}
    </div>
  );
}
