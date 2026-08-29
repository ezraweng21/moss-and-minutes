'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createNoise2D } from 'simplex-noise';

import type { WorldConfig } from './world-config';

type InfiniteWorldProps = {
  builtCount: number;
  completed: boolean;
  config: WorldConfig;
  foundSecrets: string[];
  onSecret: (secretId: string) => void;
  progress: number;
  running: boolean;
  seed: string;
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
  id: string;
  revealAt: number;
  rotation: number;
  scale: number;
  x: number;
  y: number;
  z: number;
};

type ChunkRecord = {
  createdAt: number;
  cx: number;
  cz: number;
  flowers: EcoDatum[];
  group: THREE.Group;
  key: string;
  material: THREE.MeshStandardMaterial;
  rocks: EcoDatum[];
  trees: EcoDatum[];
};

type BuildPiece = {
  basePosition: THREE.Vector3;
  baseScale: THREE.Vector3;
  focus: THREE.Vector3;
  object: THREE.Object3D;
  progress: number;
  revealAt: number;
};

type PipRig = {
  armLeft: THREE.Group;
  armRight: THREE.Group;
  eyeLeft: THREE.Mesh;
  eyeRight: THREE.Mesh;
  legLeft: THREE.Group;
  legRight: THREE.Group;
  root: THREE.Group;
};

type BoxCollider = {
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

const CHUNK_SIZE = 14;
const CHUNK_SEGMENTS = 18;
const FIXED_CHUNK_RADIUS = 3;
const MAP_HALF_EXTENT = CHUNK_SIZE * (FIXED_CHUNK_RADIUS + 0.38);
const MAX_TREES = 1800;
const MAX_FLOWERS = 4200;
const MAX_ROCKS = 1400;
const TOWN_CENTER_X = 2;
const TOWN_CENTER_Z = -0.5;
const HERO_CENTER_X = 8.6;
const HERO_CENTER_Z = -0.35;
const SIGNATURE_CENTER_X = -7.2;
const SIGNATURE_CENTER_Z = -5.7;

const PALETTES: Record<WorldConfig['biome'], Palette> = {
  meadow: {
    bark: '#6f4932', bloom: ['#f5cf62', '#e8899b', '#89a8d4'], fog: '#bcd8ce',
    foliage: ['#2f6f49', '#477f4e', '#6f9b58'], grass: ['#547f4f', '#6c9559', '#91ab69'],
    rock: '#72827c', roof: '#a7483b', sky: '#aed4ce', water: '#4e98a3',
  },
  alpine: {
    bark: '#665148', bloom: ['#eee3a2', '#beaad3', '#8eb6d0'], fog: '#d7e2e1',
    foliage: ['#315d50', '#477064', '#748b72'], grass: ['#657963', '#829078', '#a6aa91'],
    rock: '#818a89', roof: '#715d54', sky: '#bed4dc', water: '#5f94ac',
  },
  autumn: {
    bark: '#694332', bloom: ['#efbd54', '#c86450', '#a07eaa'], fog: '#dec9ad',
    foliage: ['#754532', '#9a5938', '#c18143'], grass: ['#727742', '#93874b', '#b99a57'],
    rock: '#807a70', roof: '#804134', sky: '#d9b995', water: '#5f8d8e',
  },
  coastal: {
    bark: '#6c4b39', bloom: ['#f1d985', '#ed9e9b', '#75b7cc'], fog: '#c2dfd9',
    foliage: ['#2d6d60', '#468673', '#78a978'], grass: ['#5d9474', '#79a77a', '#a4bb83'],
    rock: '#718789', roof: '#b35f49', sky: '#9dd5d4', water: '#369ba8',
  },
  moonlit: {
    bark: '#51453e', bloom: ['#e5d77c', '#b492c8', '#839fd0'], fog: '#304a57',
    foliage: ['#244c48', '#35625a', '#607f72'], grass: ['#3f6254', '#587867', '#718b76'],
    rock: '#68737a', roof: '#70444d', sky: '#1d3347', water: '#416f87',
  },
};

const LIGHTING = {
  day: { hemi: '#fff7df', ground: '#587767', intensity: 2.25, sun: '#fff2d1', sunIntensity: 4.1 },
  golden: { hemi: '#ffe7bd', ground: '#5c7564', intensity: 2.05, sun: '#ffd18a', sunIntensity: 4.45 },
  twilight: { hemi: '#b8bbd6', ground: '#3e5b57', intensity: 1.45, sun: '#efad7d', sunIntensity: 2.5 },
  night: { hemi: '#7087aa', ground: '#263f42', intensity: 0.92, sun: '#a5bfdf', sunIntensity: 1.4 },
} as const;

function xmur3(value: string) {
  let hash = 1779033703 ^ value.length;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 3432918353);
    hash = hash << 13 | hash >>> 19;
  }
  return () => {
    hash = Math.imul(hash ^ hash >>> 16, 2246822507);
    hash = Math.imul(hash ^ hash >>> 13, 3266489909);
    return (hash ^= hash >>> 16) >>> 0;
  };
}

function seededRandom(seed: string) {
  let state = xmur3(seed)();
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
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

export function InfiniteWorld({ completed, config, foundSecrets, onSecret, progress, running, seed }: InfiniteWorldProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(progress);
  const runningRef = useRef(running);
  const completedRef = useRef(completed);
  const onSecretRef = useRef(onSecret);
  const viewModeRef = useRef<'first' | 'third'>('third');
  const [hoveredSecret, setHoveredSecret] = useState<string | null>(null);
  const [location, setLocation] = useState('Town green · ground level');
  const [travelled, setTravelled] = useState(0);
  const [viewMode, setViewMode] = useState<'first' | 'third'>('third');

  useEffect(() => { progressRef.current = progress; }, [progress]);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { completedRef.current = completed; }, [completed]);
  useEffect(() => { onSecretRef.current = onSecret; }, [onSecret]);
  useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.innerWidth < 760;
    const palette = PALETTES[config.biome];
    const light = LIGHTING[config.time];
    const rootSeed = `${seed}|${config.biome}|${config.landform}|${config.settlement}`;
    const noise = createNoise2D(seededRandom(`${rootSeed}|terrain`));
    const detailNoise = createNoise2D(seededRandom(`${rootSeed}|detail`));
    const moistureNoise = createNoise2D(seededRandom(`${rootSeed}|moisture`));

    function heightAt(x: number, z: number) {
      const warpX = noise(x * 0.011 + 41, z * 0.011 - 17) * 10;
      const warpZ = noise(x * 0.011 - 29, z * 0.011 + 53) * 10;
      const px = x + warpX;
      const pz = z + warpZ;
      const octave = noise(px * 0.025, pz * 0.025) * 1.15
        + noise(px * 0.052 + 17, pz * 0.052 - 31) * 0.52
        + noise(px * 0.108 - 7, pz * 0.108 + 11) * 0.23
        + noise(px * 0.22 + 3, pz * 0.22 - 5) * 0.08;
      const ridge = 1 - Math.abs(noise(px * 0.018 - 13, pz * 0.018 + 23));
      const river = Math.exp(-Math.pow(x - Math.sin(z * 0.038) * 7.5, 2) / 9.5);
      let rawHeight: number;
      if (config.landform === 'highlands') rawHeight = 1.25 + octave * 1.15 + Math.pow(ridge, 3.2) * 4.6;
      else if (config.landform === 'archipelago') {
        const islands = noise(px * 0.018 + 73, pz * 0.018 - 61) + detailNoise(px * 0.04, pz * 0.04) * 0.32;
        rawHeight = -0.2 + Math.max(0, islands + 0.2) * 3.2 + octave * 0.34;
      } else if (config.landform === 'riverlands') rawHeight = 1.05 + octave * 0.78 - river * 1.34;
      else {
        const islandChain = noise(px * 0.012 + 101, pz * 0.012 - 83) * 0.72 + 0.35;
        rawHeight = 0.35 + Math.max(0, islandChain) * 1.45 + octave * 0.62;
      }
      const townDistance = Math.hypot(x - TOWN_CENTER_X, z - TOWN_CENTER_Z);
      const townBlend = 1 - smoothstep(9.5, 15.5, townDistance);
      const townLevel = config.biome === 'alpine' ? 1.42 : config.biome === 'coastal' ? 0.72 : 1.05;
      const townFlattened = THREE.MathUtils.lerp(rawHeight, townLevel, townBlend * 0.92);
      const signatureDistance = Math.hypot(x - SIGNATURE_CENTER_X, z - SIGNATURE_CENTER_Z);
      const signatureBlend = 1 - smoothstep(6.8, 11.8, signatureDistance);
      const flattened = THREE.MathUtils.lerp(townFlattened, townLevel, signatureBlend * 0.96);
      const edgeDistance = Math.max(Math.abs(x), Math.abs(z));
      const edgeDrop = smoothstep(MAP_HALF_EXTENT - 7, MAP_HALF_EXTENT, edgeDistance);
      return THREE.MathUtils.lerp(flattened, config.biome === 'alpine' ? 0.1 : -0.42, edgeDrop);
    }

    function slopeAt(x: number, z: number) {
      const sample = 0.35;
      const dx = heightAt(x + sample, z) - heightAt(x - sample, z);
      const dz = heightAt(x, z + sample) - heightAt(x, z - sample);
      return Math.hypot(dx, dz) / (sample * 2);
    }

    function reservedBuildSite(x: number, z: number) {
      const inTownGreen = Math.hypot(x - TOWN_CENTER_X, z - TOWN_CENTER_Z) < 15.5;
      const inHeroHouse = Math.abs(x - HERO_CENTER_X) < 4.4 && Math.abs(z - HERO_CENTER_Z) < 3.9;
      const inSignatureDistrict = Math.hypot(x - SIGNATURE_CENTER_X, z - SIGNATURE_CENTER_Z) < 8.2;
      return inTownGreen || inHeroHouse || inSignatureDistrict;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.sky);
    scene.fog = new THREE.FogExp2(palette.fog, config.time === 'night' ? 0.0115 : 0.0085);

    const camera = new THREE.PerspectiveCamera(config.camera === 'explore' ? 49 : 40, 1, 0.1, 260);
    camera.position.set(config.camera === 'explore' ? 13 : 17, config.camera === 'explore' ? 9 : 15, config.camera === 'explore' ? 17 : 21);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = config.time === 'night' ? 1.08 : 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', `A finite, explorable ${config.biome} atlas map with a growing detailed town. Use W A S D or arrow keys to walk Pip, drag to orbit, and scroll to zoom.`);
    renderer.domElement.style.touchAction = 'none';
    mount.insertBefore(renderer.domElement, mount.firstChild);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reduceMotion;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minDistance = config.camera === 'explore' ? 6 : 10;
    controls.maxDistance = config.camera === 'explore' ? 42 : 62;
    controls.minPolarAngle = Math.PI * 0.15;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 1.1, 0);

    scene.add(new THREE.HemisphereLight(light.hemi, light.ground, light.intensity));
    const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity);
    sun.position.set(-18, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0002;
    scene.add(sun, sun.target);

    const materials = {
      bark: new THREE.MeshStandardMaterial({ color: palette.bark, roughness: 0.94 }),
      bloom: new THREE.MeshStandardMaterial({ color: palette.bloom[0], roughness: 0.78 }),
      cream: new THREE.MeshStandardMaterial({ color: '#f0e6c9', roughness: 0.91 }),
      copper: new THREE.MeshStandardMaterial({ color: '#9c623c', metalness: 0.42, roughness: 0.55 }),
      crystal: new THREE.MeshStandardMaterial({ color: '#b7a7ef', emissive: '#725bd0', emissiveIntensity: 0.72, roughness: 0.24 }),
      darkWood: new THREE.MeshStandardMaterial({ color: '#4d392d', roughness: 0.93 }),
      foliage: new THREE.MeshStandardMaterial({ color: palette.foliage[1], roughness: 0.96 }),
      foliageDark: new THREE.MeshStandardMaterial({ color: palette.foliage[0], roughness: 0.97 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#bfe4dc', transparent: true, opacity: 0.38, roughness: 0.12, metalness: 0.02, clearcoat: 0.65, side: THREE.DoubleSide }),
      gold: new THREE.MeshStandardMaterial({ color: '#f0c45d', emissive: '#c88727', emissiveIntensity: 0.42, roughness: 0.68 }),
      green: new THREE.MeshStandardMaterial({ color: '#436f43', roughness: 0.94 }),
      iron: new THREE.MeshStandardMaterial({ color: '#4c5552', metalness: 0.42, roughness: 0.58 }),
      pumpkin: new THREE.MeshStandardMaterial({ color: '#c96d2d', roughness: 0.86 }),
      red: new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.88 }),
      rock: new THREE.MeshStandardMaterial({ color: palette.rock, roughness: 1 }),
      sand: new THREE.MeshStandardMaterial({ color: '#cfbd89', roughness: 1 }),
      slate: new THREE.MeshStandardMaterial({ color: '#4d5d60', roughness: 0.92 }),
      snow: new THREE.MeshStandardMaterial({ color: '#eef3ef', roughness: 0.94 }),
      skin: new THREE.MeshStandardMaterial({ color: '#8b5a43', roughness: 0.91 }),
      soil: new THREE.MeshStandardMaterial({ color: '#5a4735', roughness: 1 }),
      white: new THREE.MeshStandardMaterial({ color: '#f8f1dc', roughness: 0.88 }),
      teal: new THREE.MeshStandardMaterial({ color: '#397d79', roughness: 0.86 }),
      violet: new THREE.MeshStandardMaterial({ color: '#4d426c', roughness: 0.86 }),
      window: new THREE.MeshStandardMaterial({ color: '#91c9d8', emissive: '#62a3b3', emissiveIntensity: 0.28, roughness: 0.28 }),
    };

    function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], castShadow = true) {
      const object = new THREE.Mesh(geometry, material);
      object.position.set(...position);
      object.castShadow = castShadow;
      object.receiveShadow = true;
      return object;
    }

    const waterMaterial = new THREE.MeshPhysicalMaterial({
      color: palette.water, transparent: true, opacity: config.time === 'night' ? 0.62 : 0.72,
      roughness: 0.2, metalness: 0.04, clearcoat: 0.35,
    });
    const water = mesh(new THREE.PlaneGeometry(190, 190), waterMaterial, [0, 0, 0], false);
    water.rotation.x = -Math.PI / 2;
    water.receiveShadow = true;
    scene.add(water);

    const trunkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 1, 7), materials.bark, MAX_TREES);
    const crownLowerMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.64, 1.25, 8), materials.foliageDark, MAX_TREES);
    const crownUpperMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.48, 1.05, 8), materials.foliage, MAX_TREES);
    const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0), materials.rock, MAX_ROCKS);
    const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.018, 0.28, 5), materials.green, MAX_FLOWERS);
    const bloomMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), materials.bloom, MAX_FLOWERS);
    [trunkMesh, crownLowerMesh, crownUpperMesh, rockMesh, stemMesh, bloomMesh].forEach((object) => {
      object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      object.frustumCulled = false;
      object.receiveShadow = true;
      scene.add(object);
    });
    trunkMesh.castShadow = true;
    crownLowerMesh.castShadow = true;
    crownUpperMesh.castShadow = true;

    const chunks = new Map<string, ChunkRecord>();
    const chunkQueue: Array<[number, number]> = [];
    let activeTrees: EcoDatum[] = [];
    let activeFlowers: EcoDatum[] = [];
    let activeRocks: EcoDatum[] = [];
    let ecologyDirty = true;

    function chunkKey(cx: number, cz: number) {
      return `${cx},${cz}`;
    }

    function makeChunk(cx: number, cz: number) {
      const key = chunkKey(cx, cz);
      const geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGMENTS, CHUNK_SEGMENTS);
      geometry.rotateX(-Math.PI / 2);
      const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
      const normals = new Float32Array(positions.count * 3);
      const colors = new Float32Array(positions.count * 3);
      const greenA = new THREE.Color(palette.grass[0]);
      const greenB = new THREE.Color(palette.grass[1]);
      const greenC = new THREE.Color(palette.grass[2]);
      const snow = new THREE.Color('#e7ebe4');
      const sand = new THREE.Color('#c6b77e');
      const color = new THREE.Color();
      const normal = new THREE.Vector3();
      const sample = 0.24;
      for (let index = 0; index < positions.count; index += 1) {
        const localX = positions.getX(index);
        const localZ = positions.getZ(index);
        const worldX = cx * CHUNK_SIZE + localX;
        const worldZ = cz * CHUNK_SIZE + localZ;
        const height = heightAt(worldX, worldZ);
        positions.setY(index, height);
        const dx = heightAt(worldX + sample, worldZ) - heightAt(worldX - sample, worldZ);
        const dz = heightAt(worldX, worldZ + sample) - heightAt(worldX, worldZ - sample);
        normal.set(-dx, sample * 2, -dz).normalize();
        normals[index * 3] = normal.x;
        normals[index * 3 + 1] = normal.y;
        normals[index * 3 + 2] = normal.z;
        const moisture = moistureNoise(worldX * 0.045 + 30, worldZ * 0.045 - 50) * 0.5 + 0.5;
        if (height < 0.14) color.copy(sand);
        else if (config.biome === 'alpine' && height > 4.3) color.copy(snow);
        else color.copy(moisture > 0.62 ? greenA : moisture < 0.31 ? greenC : greenB);
        color.offsetHSL(hash01(rootSeed, 'terrain-color', Math.round(worldX * 4), Math.round(worldZ * 4)) * 0.018 - 0.009, 0, (moisture - 0.5) * 0.05);
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
      }
      positions.needsUpdate = true;
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.computeBoundingSphere();
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.97, transparent: true, opacity: 0,
      });
      const terrain = new THREE.Mesh(geometry, material);
      terrain.receiveShadow = true;
      terrain.castShadow = Math.abs(cx) <= 1 && Math.abs(cz) <= 1;
      const group = new THREE.Group();
      group.position.set(cx * CHUNK_SIZE, -0.18, cz * CHUNK_SIZE);
      group.add(terrain);
      scene.add(group);

      const trees: EcoDatum[] = [];
      const flowers: EcoDatum[] = [];
      const rocks: EcoDatum[] = [];
      const density = config.density === 'quiet' ? 0.58 : config.density === 'untamed' ? 1.5 : 1;
      // Generate the final deterministic ecology inventory once. Individual
      // instances reveal across the twelve chapters, so signed-in progress that
      // arrives after mount never changes counts or moves existing landmarks.
      const treeSlots = Math.round(15 * density);
      const flowerSlots = Math.round(34 * density);
      const rockSlots = Math.round(7 * (0.8 + density * 0.25));
        for (let slot = 0; slot < treeSlots; slot += 1) {
          const x = cx * CHUNK_SIZE + (hash01(rootSeed, key, 'tree-x', slot) - 0.5) * (CHUNK_SIZE - 1.1);
          const z = cz * CHUNK_SIZE + (hash01(rootSeed, key, 'tree-z', slot) - 0.5) * (CHUNK_SIZE - 1.1);
          const y = heightAt(x, z);
          if (y < 0.18 || slopeAt(x, z) > 0.86 || reservedBuildSite(x, z)) continue;
          trees.push({
            id: `${key}:tree:${slot}`, revealAt: 0.035 + hash01(rootSeed, key, 'tree-reveal', slot) * 0.92,
            rotation: hash01(rootSeed, key, 'tree-rotation', slot) * Math.PI * 2,
            scale: 0.74 + hash01(rootSeed, key, 'tree-scale', slot) * 0.62, x, y, z,
          });
        }
        for (let slot = 0; slot < flowerSlots; slot += 1) {
          const x = cx * CHUNK_SIZE + (hash01(rootSeed, key, 'flower-x', slot) - 0.5) * (CHUNK_SIZE - 0.6);
          const z = cz * CHUNK_SIZE + (hash01(rootSeed, key, 'flower-z', slot) - 0.5) * (CHUNK_SIZE - 0.6);
          const y = heightAt(x, z);
          if (y < 0.12 || slopeAt(x, z) > 0.48 || reservedBuildSite(x, z)) continue;
          flowers.push({
            id: `${key}:flower:${slot}`, revealAt: 0.06 + hash01(rootSeed, key, 'flower-reveal', slot) * 0.91,
            rotation: hash01(rootSeed, key, 'flower-rotation', slot) * Math.PI * 2,
            scale: 0.72 + hash01(rootSeed, key, 'flower-scale', slot) * 0.55, x, y, z,
          });
        }
        for (let slot = 0; slot < rockSlots; slot += 1) {
          const x = cx * CHUNK_SIZE + (hash01(rootSeed, key, 'rock-x', slot) - 0.5) * (CHUNK_SIZE - 1);
          const z = cz * CHUNK_SIZE + (hash01(rootSeed, key, 'rock-z', slot) - 0.5) * (CHUNK_SIZE - 1);
          const y = heightAt(x, z);
          if (y < 0.08 || slopeAt(x, z) > 1.1 || reservedBuildSite(x, z)) continue;
          rocks.push({
            id: `${key}:rock:${slot}`, revealAt: 0.04 + hash01(rootSeed, key, 'rock-reveal', slot) * 0.92,
            rotation: hash01(rootSeed, key, 'rock-rotation', slot) * Math.PI * 2,
            scale: 0.55 + hash01(rootSeed, key, 'rock-scale', slot) * 1.15, x, y, z,
          });
      }
      const record: ChunkRecord = { createdAt: performance.now(), cx, cz, flowers, group, key, material, rocks, trees };
      chunks.set(key, record);
      ecologyDirty = true;
    }

    function rebuildEcology() {
      activeTrees = [];
      activeFlowers = [];
      activeRocks = [];
      for (const chunk of chunks.values()) {
        activeTrees.push(...chunk.trees);
        activeFlowers.push(...chunk.flowers);
        activeRocks.push(...chunk.rocks);
      }
      activeTrees = activeTrees.slice(0, MAX_TREES);
      activeFlowers = activeFlowers.slice(0, MAX_FLOWERS);
      activeRocks = activeRocks.slice(0, MAX_ROCKS);
      trunkMesh.count = activeTrees.length;
      crownLowerMesh.count = activeTrees.length;
      crownUpperMesh.count = activeTrees.length;
      rockMesh.count = activeRocks.length;
      stemMesh.count = activeFlowers.length;
      bloomMesh.count = activeFlowers.length;
      const bloomColors = palette.bloom.map((value) => new THREE.Color(value));
      activeFlowers.forEach((datum, index) => bloomMesh.setColorAt(index, bloomColors[Math.floor(hash01(rootSeed, datum.id, 'color') * bloomColors.length) % bloomColors.length]));
      if (bloomMesh.instanceColor) bloomMesh.instanceColor.needsUpdate = true;
      ecologyDirty = false;
    }

    const buildPieces: BuildPiece[] = [];
    const clickables: THREE.Object3D[] = [];
    const colliders: BoxCollider[] = [];
    const moving = { signature: null as THREE.Group | null, windmill: null as THREE.Group | null, train: null as THREE.Group | null };
    let heroHouse: HouseInterior | null = null;

    function addPiece(object: THREE.Object3D, revealAt: number, focus?: THREE.Vector3) {
      scene.add(object);
      const baseScale = object.scale.clone();
      const basePosition = object.position.clone();
      object.scale.setScalar(0.001);
      object.position.y -= 0.22;
      buildPieces.push({
        basePosition, baseScale, focus: focus?.clone() ?? basePosition.clone(), object, progress: completedRef.current ? 1 : 0, revealAt,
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

    function addCollider(centerX: number, centerY: number, centerZ: number, width: number, height: number, depth: number, revealAt: number) {
      colliders.push({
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
      const wall = config.biome === 'alpine' ? materials.rock
        : config.biome === 'coastal' ? materials.white
          : config.biome === 'moonlit' ? materials.violet
            : materials.cream;
      const roof = config.biome === 'alpine' ? materials.slate
        : config.biome === 'coastal' ? materials.teal
          : config.biome === 'moonlit' ? materials.violet
            : materials.red;
      const trim = config.biome === 'coastal' ? materials.teal : config.biome === 'moonlit' ? materials.copper : materials.darkWood;
      const accent = config.biome === 'moonlit' ? materials.crystal : config.biome === 'autumn' ? materials.pumpkin : materials.gold;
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
        if (collider) addCollider(position[0], position[1], position[2], size[0], size[1], size[2], revealAt);
        return object;
      };

      // Twenty-eight separate footing stones make the building arrive as a construction, not a single block.
      for (let index = 0; index < 28; index += 1) {
        const alongLongSide = index < 16;
        const local = alongLongSide ? index % 8 : index % 6;
        const side = alongLongSide ? (index < 8 ? -1 : 1) : (index < 22 ? -1 : 1);
        const x = alongLongSide ? centerX - width / 2 + 0.42 + local * ((width - 0.84) / 7) : centerX + side * (width / 2 - 0.2);
        const z = alongLongSide ? centerZ + side * (depth / 2 - 0.2) : centerZ - depth / 2 + 0.45 + local * ((depth - 0.9) / 5);
        const stone = mesh(new THREE.BoxGeometry(0.62, 0.28, 0.55), materials.rock, [x, baseY + 0.14, z]);
        stone.rotation.y = (hash01(rootSeed, 'hall-footing', index) - 0.5) * 0.12;
        addPiece(stone, 0.035 + index * 0.0021, focus);
      }

      // Ground floorboards are individual planks, with a different wood rhythm in every seed.
      for (let index = 0; index < 24; index += 1) {
        const z = centerZ - depth / 2 + 0.16 + index * ((depth - 0.32) / 23);
        const plank = box([width - 0.42, 0.08, 0.18], materials.bark, [centerX, baseY + 0.31, z], 0.07 + index * 0.0015);
        plank.rotation.y = (hash01(rootSeed, 'hall-floor', index) - 0.5) * 0.012;
      }

      const lowerReveal = 0.112;
      const upperReveal = 0.39;
      const lowerCenterY = baseY + 1.42;
      const upperCenterY = baseY + 3.38;
      // Split front wall leaves a real 1.2m doorway.
      box([2.45, 2.28, 0.2], wall, [centerX - 1.83, lowerCenterY, centerZ + depth / 2], lowerReveal, true);
      box([2.45, 2.28, 0.2], wall, [centerX + 1.83, lowerCenterY, centerZ + depth / 2], lowerReveal + 0.012, true);
      box([1.2, 0.42, 0.2], wall, [centerX, baseY + 2.35, centerZ + depth / 2], lowerReveal + 0.024, true);
      box([width, 2.28, 0.2], wall, [centerX, lowerCenterY, centerZ - depth / 2], lowerReveal + 0.036, true);
      box([0.2, 2.28, depth], wall, [centerX - width / 2, lowerCenterY, centerZ], lowerReveal + 0.048, true);
      box([0.2, 2.28, depth], wall, [centerX + width / 2, lowerCenterY, centerZ], lowerReveal + 0.06, true);

      // Exposed timber frame: posts, belt rails, doorway jambs, and lintels all reveal separately.
      const beamPositions = [-width / 2 + 0.12, -width / 4, 0, width / 4, width / 2 - 0.12];
      beamPositions.forEach((offset, index) => {
        box([0.12, 2.42, 0.12], trim, [centerX + offset, baseY + 1.47, centerZ + depth / 2 + 0.13], 0.185 + index * 0.004);
        box([0.12, 2.42, 0.12], trim, [centerX + offset, baseY + 1.47, centerZ - depth / 2 - 0.13], 0.207 + index * 0.004);
      });
      for (const zSide of [-1, 1]) box([width + 0.2, 0.12, 0.14], trim, [centerX, baseY + 0.42, centerZ + zSide * (depth / 2 + 0.12)], 0.232 + (zSide > 0 ? 0.006 : 0));
      box([0.14, 2.35, 0.16], trim, [centerX - 0.69, baseY + 1.47, centerZ + depth / 2 + 0.15], 0.246);
      box([0.14, 2.35, 0.16], trim, [centerX + 0.69, baseY + 1.47, centerZ + depth / 2 + 0.15], 0.251);
      box([1.52, 0.15, 0.16], trim, [centerX, baseY + 2.56, centerZ + depth / 2 + 0.15], 0.257);

      // The door is visibly open from the first explorable build stage.
      const doorPivot = new THREE.Group();
      doorPivot.position.set(centerX - 0.58, baseY + 0.38, centerZ + depth / 2 + 0.16);
      const doorLeaf = mesh(new THREE.BoxGeometry(1.14, 1.88, 0.12), trim, [0.57, 0.94, 0]);
      const doorBrace = mesh(new THREE.BoxGeometry(0.08, 1.22, 0.16), accent, [0.57, 0.94, 0.01], false);
      doorBrace.rotation.z = -0.48;
      const knob = mesh(new THREE.SphereGeometry(0.06, 8, 6), accent, [1.02, 0.95, 0.08], false);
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
        box([0.82, 0.72, 0.06], materials.window, [x, y, z], 0.275 + index * 0.007);
        box([0.92, 0.1, 0.11], trim, [x, y - 0.43, z], 0.279 + index * 0.007);
        box([0.08, 0.78, 0.1], trim, [x, y, z], 0.282 + index * 0.007);
        box([0.88, 0.07, 0.1], trim, [x, y, z], 0.285 + index * 0.007);
      });

      // Staircase: twelve real treads rise through an opening in the second floor.
      for (let step = 0; step < 12; step += 1) {
        const z = centerZ + 1.38 - step * 0.235;
        const height = 0.18 + step * 0.176;
        box([0.92, height, 0.25], materials.bark, [centerX - 1.92, baseY + 0.34 + height / 2, z], 0.315 + step * 0.004);
      }
      for (const side of [-0.49, 0.49]) {
        for (let post = 0; post < 7; post += 1) {
          const z = centerZ + 1.4 - post * 0.47;
          box([0.05, 0.72, 0.05], trim, [centerX - 1.92 + side, baseY + 0.86 + post * 0.176, z], 0.35 + post * 0.003);
        }
      }

      // Split upstairs floorboards leave the stairwell readable and traversable.
      for (let index = 0; index < 18; index += 1) {
        const z = centerZ - depth / 2 + 0.18 + index * ((depth - 0.36) / 17);
        if (z > centerZ - 1.35 && z < centerZ + 1.58) {
          box([3.62, 0.1, 0.2], materials.bark, [centerX + 1.08, baseY + 2.51, z], 0.365 + index * 0.002);
        } else {
          box([width - 0.42, 0.1, 0.2], materials.bark, [centerX, baseY + 2.51, z], 0.365 + index * 0.002);
        }
      }

      box([width, 1.72, 0.2], wall, [centerX, upperCenterY, centerZ + depth / 2], upperReveal, true);
      box([width, 1.72, 0.2], wall, [centerX, upperCenterY, centerZ - depth / 2], upperReveal + 0.012, true);
      box([0.2, 1.72, depth], wall, [centerX - width / 2, upperCenterY, centerZ], upperReveal + 0.024, true);
      box([0.2, 1.72, depth], wall, [centerX + width / 2, upperCenterY, centerZ], upperReveal + 0.036, true);
      for (const x of [centerX - 1.82, centerX, centerX + 1.82]) {
        box([0.72, 0.62, 0.06], materials.window, [x, baseY + 3.42, centerZ + depth / 2 + 0.13], 0.44 + (x - centerX + 2) * 0.006);
        box([0.08, 0.7, 0.1], trim, [x, baseY + 3.42, centerZ + depth / 2 + 0.16], 0.455 + (x - centerX + 2) * 0.006);
        box([0.78, 0.07, 0.1], trim, [x, baseY + 3.42, centerZ + depth / 2 + 0.16], 0.46 + (x - centerX + 2) * 0.006);
      }

      // Ground-floor kitchen, long table, chairs, fireplace, shelves, crockery and lamps.
      box([1.9, 0.12, 0.82], materials.bark, [centerX + 0.55, baseY + 0.95, centerZ + 0.15], 0.49, true);
      for (const dx of [-0.78, 0.78]) for (const dz of [-0.29, 0.29]) box([0.1, 0.78, 0.1], trim, [centerX + 0.55 + dx, baseY + 0.66, centerZ + 0.15 + dz], 0.495 + (dx + dz + 2) * 0.002);
      for (const side of [-1, 1]) {
        for (let chair = 0; chair < 3; chair += 1) {
          const chairX = centerX - 0.18 + chair * 0.74;
          const chairZ = centerZ + 0.15 + side * 0.78;
          box([0.42, 0.1, 0.42], materials.bark, [chairX, baseY + 0.66, chairZ], 0.515 + chair * 0.004 + (side > 0 ? 0.01 : 0));
          box([0.42, 0.62, 0.09], trim, [chairX, baseY + 0.92, chairZ + side * 0.17], 0.52 + chair * 0.004 + (side > 0 ? 0.01 : 0));
        }
      }
      box([1.35, 1.75, 0.4], materials.rock, [centerX + 2.25, baseY + 1.18, centerZ - 2.28], 0.54, true);
      box([0.82, 0.88, 0.16], materials.iron, [centerX + 2.25, baseY + 0.87, centerZ - 2.08], 0.547);
      for (let shelf = 0; shelf < 4; shelf += 1) box([1.42, 0.09, 0.34], trim, [centerX - 0.05, baseY + 0.72 + shelf * 0.39, centerZ - 2.25], 0.555 + shelf * 0.006);
      for (let jar = 0; jar < 10; jar += 1) {
        const jarMesh = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 8), jar % 3 === 0 ? accent : materials.window, [centerX - 0.58 + (jar % 5) * 0.27, baseY + 0.92 + Math.floor(jar / 5) * 0.78, centerZ - 2.02], false);
        addPiece(jarMesh, 0.578 + jar * 0.003, focus);
      }

      // Upstairs bedroom and map room.
      box([1.72, 0.38, 2.05], trim, [centerX + 1.82, baseY + 2.78, centerZ - 0.86], 0.61, true);
      box([1.55, 0.2, 1.76], config.biome === 'moonlit' ? materials.violet : materials.cream, [centerX + 1.82, baseY + 3.02, centerZ - 0.88], 0.618);
      box([1.55, 0.23, 0.45], accent, [centerX + 1.82, baseY + 3.18, centerZ - 1.52], 0.625);
      box([1.35, 0.1, 0.68], materials.bark, [centerX + 1.45, baseY + 3.13, centerZ + 1.45], 0.634, true);
      for (const dx of [-0.54, 0.54]) box([0.09, 0.62, 0.09], trim, [centerX + 1.45 + dx, baseY + 2.82, centerZ + 1.45], 0.639 + (dx > 0 ? 0.005 : 0));
      const mapBoard = box([1.18, 0.76, 0.06], materials.sand, [centerX + 1.45, baseY + 3.52, centerZ + depth / 2 - 0.13], 0.648);
      mapBoard.castShadow = false;
      for (let rail = 0; rail < 8; rail += 1) box([0.07, 0.68, 0.07], trim, [centerX - 1.42 + rail * 0.28, baseY + 2.9, centerZ - 1.45], 0.655 + rail * 0.003);

      // Layered roof and twenty-four shingle rows.
      for (const side of [-1, 1]) {
        const roofPlane = mesh(new THREE.BoxGeometry(3.72, 0.18, depth + 0.58), roof, [centerX + side * 1.47, baseY + 4.7, centerZ]);
        roofPlane.rotation.z = side * 0.53;
        addPiece(roofPlane, 0.69 + (side > 0 ? 0.012 : 0), focus);
        roofs.push(roofPlane);
        for (let row = 0; row < 12; row += 1) {
          const t = row / 11;
          const shingle = mesh(new THREE.BoxGeometry(0.42, 0.055, depth + 0.72), roof, [
            centerX + side * (0.28 + t * 2.95), baseY + 5.55 - t * 1.62, centerZ,
          ]);
          shingle.rotation.z = side * 0.53;
          addPiece(shingle, 0.715 + row * 0.004 + (side > 0 ? 0.002 : 0), focus);
          shingle.userData.heroRoof = true;
          roofs.push(shingle);
        }
      }
      box([0.28, 0.24, depth + 0.78], accent, [centerX, baseY + 5.63, centerZ], 0.77);
      const chimneyMaterial = config.biome === 'alpine' ? materials.rock : config.biome === 'coastal' ? materials.white : materials.red;
      box([0.48, 1.42, 0.48], chimneyMaterial, [centerX + 2.05, baseY + 5.28, centerZ - 1.42], 0.784);

      // Exterior sign, planters, barrels, tools, rain chain and a perch make the threshold feel inhabited.
      box([1.7, 0.48, 0.12], trim, [centerX - 1.65, baseY + 2.38, centerZ + depth / 2 + 0.4], 0.805);
      for (let planter = 0; planter < 4; planter += 1) {
        const x = centerX - 2.4 + planter * 1.58;
        box([0.72, 0.28, 0.34], materials.bark, [x, baseY + 0.48, centerZ + depth / 2 + 0.48], 0.815 + planter * 0.006);
        for (let flower = 0; flower < 5; flower += 1) {
          const stem = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.28, 5), materials.green, [x - 0.24 + flower * 0.12, baseY + 0.74, centerZ + depth / 2 + 0.48], false);
          addPiece(stem, 0.821 + planter * 0.006 + flower * 0.001, focus);
          addPiece(mesh(new THREE.SphereGeometry(0.055, 7, 5), flower % 2 ? materials.bloom : accent, [x - 0.24 + flower * 0.12, baseY + 0.9, centerZ + depth / 2 + 0.48], false), 0.824 + planter * 0.006 + flower * 0.001, focus);
        }
      }
      for (let barrel = 0; barrel < 3; barrel += 1) {
        const barrelMesh = mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.55, 10), materials.bark, [centerX + 2.45 + barrel * 0.38, baseY + 0.6, centerZ + depth / 2 + 0.52]);
        barrelMesh.rotation.z = barrel === 2 ? Math.PI / 2 : 0;
        addPiece(barrelMesh, 0.85 + barrel * 0.008, focus);
      }

      heroHouse = { baseY, centerX, centerZ, depth, name: {
        meadow: 'Hearth & Hedgerow Hall', alpine: 'Cloudstep Expedition Lodge', autumn: 'Copperleaf Library',
        coastal: 'Tideglass Harbor House', moonlit: 'Starfall Astronomers’ House',
      }[config.biome], roofs, width };
    }

    buildHeroHouse();

    function buildBiomeSignature() {
      // Keep the authored civic landmark in the default camera's far-town silhouette.
      // It replaces the meadow's mill district in the other four maps instead of
      // hiding off-axis behind a shared set piece.
      const centerX = SIGNATURE_CENTER_X;
      const centerZ = SIGNATURE_CENTER_Z;
      const baseY = landmarkGround(centerX, centerZ);
      const focus = new THREE.Vector3(centerX, baseY, centerZ);
      const add = (object: THREE.Object3D, revealAt: number) => addPiece(object, revealAt, focus);

      if (config.biome === 'meadow') {
        addCollider(centerX, baseY + 1.45, centerZ, 4.55, 2.9, 2.85, 0.18);
        // A working glasshouse, seed beds and apiary make Mosswick a garden town.
        for (let index = 0; index < 18; index += 1) {
          const onLong = index < 10;
          const local = onLong ? index % 5 : index % 4;
          const side = onLong ? (index < 5 ? -1 : 1) : (index < 14 ? -1 : 1);
          const x = onLong ? centerX - 2.15 + local * 1.08 : centerX + side * 2.2;
          const z = onLong ? centerZ + side * 1.42 : centerZ - 1.2 + local * 0.8;
          add(mesh(new THREE.BoxGeometry(0.74, 0.24, 0.5), materials.rock, [x, baseY + 0.12, z]), 0.09 + index * 0.004);
        }
        for (let post = 0; post < 10; post += 1) {
          const side = post < 5 ? -1 : 1;
          const x = centerX - 2.1 + (post % 5) * 1.05;
          add(mesh(new THREE.BoxGeometry(0.07, 2.05, 0.07), materials.iron, [x, baseY + 1.22, centerZ + side * 1.34]), 0.18 + post * 0.009);
        }
        for (let rib = 0; rib < 7; rib += 1) {
          const x = centerX - 2.1 + rib * 0.7;
          const left = mesh(new THREE.BoxGeometry(0.07, 1.75, 0.07), materials.iron, [x, baseY + 2.17, centerZ - 0.7]);
          left.rotation.x = -0.72;
          add(left, 0.27 + rib * 0.008);
          const right = mesh(new THREE.BoxGeometry(0.07, 1.75, 0.07), materials.iron, [x, baseY + 2.17, centerZ + 0.7]);
          right.rotation.x = 0.72;
          add(right, 0.275 + rib * 0.008);
        }
        const glassPanels = [
          mesh(new THREE.BoxGeometry(4.25, 1.82, 0.035), materials.glass, [centerX, baseY + 1.22, centerZ - 1.31], false),
          mesh(new THREE.BoxGeometry(4.25, 1.82, 0.035), materials.glass, [centerX, baseY + 1.22, centerZ + 1.31], false),
          mesh(new THREE.BoxGeometry(0.035, 1.82, 2.55), materials.glass, [centerX - 2.16, baseY + 1.22, centerZ], false),
          mesh(new THREE.BoxGeometry(0.035, 1.82, 2.55), materials.glass, [centerX + 2.16, baseY + 1.22, centerZ], false),
        ];
        glassPanels.forEach((panel, index) => add(panel, 0.36 + index * 0.014));
        for (let bed = 0; bed < 6; bed += 1) {
          const z = centerZ - 0.95 + (bed % 3) * 0.94;
          const x = centerX - 1.15 + Math.floor(bed / 3) * 2.3;
          add(mesh(new THREE.BoxGeometry(0.82, 0.32, 0.68), materials.bark, [x, baseY + 0.45, z]), 0.45 + bed * 0.008);
          for (let sprout = 0; sprout < 5; sprout += 1) add(mesh(new THREE.SphereGeometry(0.09, 7, 5), sprout % 2 ? materials.foliage : materials.bloom, [x - 0.28 + sprout * 0.14, baseY + 0.72, z], false), 0.48 + bed * 0.008 + sprout * 0.001);
        }
        for (let hive = 0; hive < 5; hive += 1) {
          const hiveX = centerX + 3.35;
          const hiveZ = centerZ - 2.1 + hive * 1.05;
          for (let tier = 0; tier < 3; tier += 1) add(mesh(new THREE.CylinderGeometry(0.3 - tier * 0.025, 0.34 - tier * 0.025, 0.24, 8), materials.gold, [hiveX, baseY + 0.36 + tier * 0.22, hiveZ]), 0.63 + hive * 0.018 + tier * 0.004);
          add(mesh(new THREE.ConeGeometry(0.4, 0.28, 8), materials.red, [hiveX, baseY + 1.02, hiveZ]), 0.66 + hive * 0.018);
        }
        for (let pot = 0; pot < 12; pot += 1) {
          const angle = pot / 12 * Math.PI * 2;
          add(mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.28, 8), materials.red, [centerX + Math.cos(angle) * 3.25, baseY + 0.27, centerZ + Math.sin(angle) * 2.35]), 0.78 + pot * 0.008);
        }
      } else if (config.biome === 'alpine') {
        addCollider(centerX, baseY + 2.7, centerZ, 4.45, 5.4, 4.45, 0.3);
        // A switchback path climbs to an observatory, weather station and steaming spring.
        for (let index = 0; index < 34; index += 1) {
          const t = index / 33;
          const x = centerX - 5.5 + t * 10.5;
          const z = centerZ - 4.8 + t * 4.7 + Math.sin(t * Math.PI * 4) * 1.45;
          const y = landmarkGround(x, z);
          const slab = mesh(new THREE.BoxGeometry(0.62, 0.13, 0.5), materials.rock, [x, y + 0.08, z]);
          slab.rotation.y = Math.sin(t * Math.PI * 4) * 0.38;
          addPiece(slab, 0.07 + index * 0.006, focus);
        }
        for (let tier = 0; tier < 4; tier += 1) {
          add(mesh(new THREE.CylinderGeometry(2.15 - tier * 0.16, 2.34 - tier * 0.14, 0.62, 14), materials.rock, [centerX, baseY + 0.34 + tier * 0.58, centerZ]), 0.3 + tier * 0.026);
          add(mesh(new THREE.CylinderGeometry(2.18 - tier * 0.16, 2.3 - tier * 0.14, 0.08, 14), materials.snow, [centerX, baseY + 0.68 + tier * 0.58, centerZ]), 0.312 + tier * 0.026);
        }
        for (let windowIndex = 0; windowIndex < 6; windowIndex += 1) {
          const angle = windowIndex / 6 * Math.PI * 2;
          const frame = mesh(new THREE.BoxGeometry(0.52, 0.65, 0.08), materials.window, [centerX + Math.sin(angle) * 1.95, baseY + 1.45, centerZ + Math.cos(angle) * 1.95]);
          frame.rotation.y = angle;
          add(frame, 0.43 + windowIndex * 0.012);
        }
        const dome = mesh(new THREE.SphereGeometry(2.05, 18, 11, 0, Math.PI * 2, 0, Math.PI / 2), materials.slate, [centerX, baseY + 2.72, centerZ]);
        add(dome, 0.52);
        const slit = mesh(new THREE.BoxGeometry(0.52, 1.65, 2.1), materials.iron, [centerX, baseY + 3.55, centerZ + 0.82]);
        slit.rotation.x = -0.22;
        add(slit, 0.55);
        const telescope = new THREE.Group();
        telescope.position.set(centerX, baseY + 3.52, centerZ + 1.25);
        const barrel = mesh(new THREE.CylinderGeometry(0.22, 0.29, 2.7, 12), materials.copper, [0, 0.45, 0]);
        barrel.rotation.x = -0.72;
        telescope.add(barrel, mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), materials.iron, [0, 1.44, -0.95]));
        add(telescope, 0.61);
        moving.signature = telescope;
        const spring = mesh(new THREE.CircleGeometry(1.6, 36), waterMaterial.clone(), [centerX - 5.2, baseY + 0.18, centerZ - 0.8], false);
        spring.rotation.x = -Math.PI / 2;
        add(spring, 0.68);
        for (let stone = 0; stone < 22; stone += 1) {
          const angle = stone / 22 * Math.PI * 2;
          add(mesh(new THREE.DodecahedronGeometry(0.25 + hash01(rootSeed, 'spring-stone', stone) * 0.14, 0), materials.rock, [centerX - 5.2 + Math.cos(angle) * 1.55, baseY + 0.29, centerZ - 0.8 + Math.sin(angle) * 1.55]), 0.7 + stone * 0.006);
        }
        for (let pole = 0; pole < 7; pole += 1) {
          const x = centerX - 4.4 + pole * 1.45;
          add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.75, 7), pole % 2 ? materials.red : materials.white, [x, landmarkGround(x, centerZ - 3.4) + 0.88, centerZ - 3.4]), 0.84 + pole * 0.012);
        }
      } else if (config.biome === 'autumn') {
        addCollider(centerX, baseY + 2.8, centerZ, 3.25, 5.6, 3.25, 0.18);
        // Copperleaf Library grows from a hollow ancient tree, surrounded by harvest stalls.
        for (let rootIndex = 0; rootIndex < 12; rootIndex += 1) {
          const angle = rootIndex / 12 * Math.PI * 2;
          const root = mesh(new THREE.CylinderGeometry(0.18, 0.36, 2.4, 7), materials.bark, [centerX + Math.cos(angle) * 1.15, baseY + 0.38, centerZ + Math.sin(angle) * 1.15]);
          root.rotation.z = Math.PI / 2 - 0.24;
          root.rotation.y = -angle;
          add(root, 0.075 + rootIndex * 0.006);
        }
        for (let tier = 0; tier < 6; tier += 1) {
          add(mesh(new THREE.CylinderGeometry(1.38 - tier * 0.09, 1.72 - tier * 0.08, 0.92, 13), materials.bark, [centerX, baseY + 0.48 + tier * 0.84, centerZ]), 0.18 + tier * 0.025);
        }
        const libraryDoor = mesh(new THREE.BoxGeometry(0.95, 1.7, 0.16), materials.darkWood, [centerX, baseY + 1.16, centerZ + 1.48]);
        add(libraryDoor, 0.34);
        for (let shelf = 0; shelf < 8; shelf += 1) {
          const angle = shelf / 8 * Math.PI * 2;
          const shelfMesh = mesh(new THREE.BoxGeometry(0.76, 0.12, 0.22), materials.copper, [centerX + Math.sin(angle) * 1.46, baseY + 1.05 + (shelf % 3) * 0.44, centerZ + Math.cos(angle) * 1.46]);
          shelfMesh.rotation.y = angle;
          add(shelfMesh, 0.37 + shelf * 0.009);
        }
        for (let step = 0; step < 18; step += 1) {
          const angle = step / 18 * Math.PI * 2.35;
          const stair = mesh(new THREE.BoxGeometry(0.8, 0.12, 0.34), materials.bark, [centerX + Math.cos(angle) * 2.05, baseY + 0.42 + step * 0.19, centerZ + Math.sin(angle) * 2.05]);
          stair.rotation.y = -angle;
          add(stair, 0.46 + step * 0.008);
        }
        add(mesh(new THREE.CylinderGeometry(2.35, 2.5, 0.22, 14), materials.bark, [centerX, baseY + 4.08, centerZ]), 0.62);
        for (let branch = 0; branch < 9; branch += 1) {
          const angle = branch / 9 * Math.PI * 2;
          const branchMesh = mesh(new THREE.CylinderGeometry(0.18, 0.32, 3.4, 8), materials.bark, [centerX + Math.cos(angle) * 1.2, baseY + 5.0, centerZ + Math.sin(angle) * 1.2]);
          branchMesh.rotation.z = Math.PI / 2.8;
          branchMesh.rotation.y = -angle;
          add(branchMesh, 0.66 + branch * 0.008);
          add(mesh(new THREE.DodecahedronGeometry(1.25 + (branch % 3) * 0.22, 1), branch % 2 ? materials.foliage : materials.foliageDark, [centerX + Math.cos(angle) * 3.0, baseY + 5.75 + (branch % 2) * 0.5, centerZ + Math.sin(angle) * 3.0]), 0.7 + branch * 0.009);
        }
        for (let pumpkin = 0; pumpkin < 20; pumpkin += 1) {
          const angle = pumpkin / 20 * Math.PI * 2;
          const radius = 3.3 + (pumpkin % 4) * 0.45;
          const body = mesh(new THREE.SphereGeometry(0.22 + (pumpkin % 3) * 0.04, 9, 7), materials.pumpkin, [centerX + Math.cos(angle) * radius, baseY + 0.3, centerZ + Math.sin(angle) * radius]);
          body.scale.y = 0.75;
          add(body, 0.82 + pumpkin * 0.006);
        }
      } else if (config.biome === 'coastal') {
        addCollider(centerX, baseY + 3.65, centerZ, 2.65, 7.3, 2.65, 0.31);
        // The harbor is assembled plank by plank, then the lighthouse begins to shine.
        for (let plank = 0; plank < 30; plank += 1) {
          const z = centerZ - 5.2 + plank * 0.35;
          add(mesh(new THREE.BoxGeometry(2.35, 0.12, 0.29), plank % 3 === 0 ? materials.teal : materials.bark, [centerX - 4.7, baseY + 0.46, z]), 0.065 + plank * 0.006);
          if (plank % 5 === 0) {
            add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.7, 7), materials.darkWood, [centerX - 5.65, baseY - 0.15, z]), 0.075 + plank * 0.006);
            add(mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.7, 7), materials.darkWood, [centerX - 3.75, baseY - 0.15, z]), 0.08 + plank * 0.006);
          }
        }
        for (let tier = 0; tier < 6; tier += 1) {
          add(mesh(new THREE.CylinderGeometry(1.1 - tier * 0.08, 1.28 - tier * 0.08, 0.92, 14), tier % 2 ? materials.red : materials.white, [centerX, baseY + 0.5 + tier * 0.86, centerZ]), 0.31 + tier * 0.035);
        }
        add(mesh(new THREE.CylinderGeometry(1.28, 1.28, 0.15, 16), materials.iron, [centerX, baseY + 5.72, centerZ]), 0.55);
        for (let rail = 0; rail < 20; rail += 1) {
          const angle = rail / 20 * Math.PI * 2;
          add(mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.7, 6), materials.iron, [centerX + Math.cos(angle) * 1.12, baseY + 6.02, centerZ + Math.sin(angle) * 1.12]), 0.565 + rail * 0.004);
        }
        add(mesh(new THREE.CylinderGeometry(0.82, 0.9, 1.22, 14), materials.glass, [centerX, baseY + 6.36, centerZ]), 0.66);
        const beacon = new THREE.Group();
        beacon.position.set(centerX, baseY + 6.38, centerZ);
        beacon.add(mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.8, 8), materials.gold, [0, 0, 0]));
        const beamMaterial = new THREE.MeshBasicMaterial({ color: '#fff0a4', transparent: true, opacity: 0.28, depthWrite: false });
        const beam = mesh(new THREE.ConeGeometry(1.15, 9, 14, 1, true), beamMaterial, [0, 0, -4.3], false);
        beam.rotation.x = Math.PI / 2;
        beacon.add(beam);
        add(beacon, 0.71);
        moving.signature = beacon;
        add(mesh(new THREE.ConeGeometry(1.18, 0.92, 14), materials.teal, [centerX, baseY + 7.3, centerZ]), 0.735);
        const boat = new THREE.Group();
        boat.position.set(centerX - 4.65, baseY + 0.55, centerZ - 2.2);
        const hullLeft = mesh(new THREE.BoxGeometry(0.18, 0.55, 2.55), materials.red, [-0.48, 0, 0]);
        hullLeft.rotation.z = -0.36;
        const hullRight = mesh(new THREE.BoxGeometry(0.18, 0.55, 2.55), materials.red, [0.48, 0, 0]);
        hullRight.rotation.z = 0.36;
        boat.add(hullLeft, hullRight, mesh(new THREE.BoxGeometry(0.92, 0.1, 2.2), materials.bark, [0, 0.05, 0]));
        boat.add(mesh(new THREE.CylinderGeometry(0.04, 0.06, 3.0, 7), materials.darkWood, [0, 1.48, 0]));
        const sail = mesh(new THREE.PlaneGeometry(1.4, 1.95), materials.white, [0.76, 1.55, 0], false);
        sail.rotation.y = Math.PI / 2;
        boat.add(sail);
        add(boat, 0.79);
        for (let buoy = 0; buoy < 10; buoy += 1) add(mesh(new THREE.SphereGeometry(0.16, 8, 6), buoy % 2 ? materials.red : materials.white, [centerX - 2.8 + buoy * 0.55, baseY + 0.38, centerZ - 3.8 + Math.sin(buoy) * 0.32]), 0.86 + buoy * 0.009);
      } else {
        addCollider(centerX, baseY + 0.42, centerZ, 3.45, 0.84, 3.45, 0.26);
        // Starfall's moonwell, crystal garden and armillary give the night map its own silhouette.
        for (let star = 0; star < 30; star += 1) {
          const angle = star / 30 * Math.PI * 2;
          const radius = 2.6 + (star % 3) * 1.1;
          const stone = mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 5), star % 4 === 0 ? materials.crystal : materials.slate, [centerX + Math.cos(angle) * radius, baseY + 0.08, centerZ + Math.sin(angle) * radius]);
          stone.rotation.y = -angle;
          add(stone, 0.055 + star * 0.006);
        }
        const wellWater = mesh(new THREE.CircleGeometry(1.72, 40), new THREE.MeshStandardMaterial({ color: '#6d75cf', emissive: '#423e9c', emissiveIntensity: 0.68, transparent: true, opacity: 0.82 }), [centerX, baseY + 0.2, centerZ], false);
        wellWater.rotation.x = -Math.PI / 2;
        add(wellWater, 0.26);
        for (let stone = 0; stone < 22; stone += 1) {
          const angle = stone / 22 * Math.PI * 2;
          const block = mesh(new THREE.BoxGeometry(0.52, 0.36, 0.42), materials.slate, [centerX + Math.cos(angle) * 1.72, baseY + 0.32, centerZ + Math.sin(angle) * 1.72]);
          block.rotation.y = -angle;
          add(block, 0.285 + stone * 0.007);
        }
        for (let pillar = 0; pillar < 6; pillar += 1) {
          const angle = pillar / 6 * Math.PI * 2;
          const x = centerX + Math.cos(angle) * 2.25;
          const z = centerZ + Math.sin(angle) * 2.25;
          add(mesh(new THREE.CylinderGeometry(0.15, 0.22, 2.25, 8), materials.slate, [x, baseY + 1.36, z]), 0.46 + pillar * 0.014);
          add(mesh(new THREE.SphereGeometry(0.18, 9, 7), materials.crystal, [x, baseY + 2.55, z]), 0.47 + pillar * 0.014);
        }
        for (let cluster = 0; cluster < 14; cluster += 1) {
          const angle = cluster / 14 * Math.PI * 2 + 0.2;
          const radius = 3.2 + (cluster % 4) * 0.75;
          for (let shard = 0; shard < 3; shard += 1) {
            const crystal = mesh(new THREE.ConeGeometry(0.13 + shard * 0.04, 0.7 + shard * 0.34, 5), materials.crystal, [centerX + Math.cos(angle) * radius + shard * 0.16, baseY + 0.4 + shard * 0.15, centerZ + Math.sin(angle) * radius]);
            crystal.rotation.z = (shard - 1) * 0.22;
            add(crystal, 0.56 + cluster * 0.012 + shard * 0.003);
          }
        }
        const armillary = new THREE.Group();
        armillary.position.set(centerX, baseY + 3.25, centerZ);
        const ringMaterial = materials.copper;
        const ringA = mesh(new THREE.TorusGeometry(1.05, 0.055, 8, 28), ringMaterial, [0, 0, 0]);
        const ringB = mesh(new THREE.TorusGeometry(0.8, 0.05, 8, 28), ringMaterial, [0, 0, 0]);
        ringB.rotation.y = Math.PI / 2;
        const ringC = mesh(new THREE.TorusGeometry(0.58, 0.045, 8, 24), ringMaterial, [0, 0, 0]);
        ringC.rotation.x = Math.PI / 2;
        armillary.add(ringA, ringB, ringC, mesh(new THREE.SphereGeometry(0.24, 12, 10), materials.crystal, [0, 0, 0]));
        armillary.add(mesh(new THREE.CylinderGeometry(0.09, 0.15, 2.35, 8), materials.slate, [0, -1.75, 0]));
        add(armillary, 0.77);
        moving.signature = armillary;
        for (let mushroom = 0; mushroom < 18; mushroom += 1) {
          const angle = mushroom / 18 * Math.PI * 2;
          const radius = 5.1 + (mushroom % 3) * 0.45;
          const x = centerX + Math.cos(angle) * radius;
          const z = centerZ + Math.sin(angle) * radius;
          add(mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.42, 7), materials.white, [x, baseY + 0.24, z]), 0.84 + mushroom * 0.007);
          add(mesh(new THREE.SphereGeometry(0.2, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), materials.crystal, [x, baseY + 0.48, z]), 0.845 + mushroom * 0.007);
        }
      }
    }

    buildBiomeSignature();

    const cottageX = 2.8;
    const cottageZ = -2.4;
    const cottageY = landmarkGround(cottageX, cottageZ);
    for (let index = 0; index < 12; index += 1) {
      const side = index % 4;
      const offset = Math.floor(index / 4) - 1;
      const x = side < 2 ? cottageX - 1.25 + side * 2.5 : cottageX + offset * 0.83;
      const z = side < 2 ? cottageZ + offset * 0.75 : cottageZ - 1.08 + (side - 2) * 2.16;
      addPiece(mesh(new THREE.BoxGeometry(0.72, 0.25, 0.58), materials.rock, [x, cottageY + 0.13, z]), 0.04 + index * 0.006);
    }
    const cottageWalls = [
      mesh(new THREE.BoxGeometry(2.75, 1.7, 0.18), materials.cream, [cottageX, cottageY + 1.05, cottageZ - 1.02]),
      mesh(new THREE.BoxGeometry(2.75, 1.7, 0.18), materials.cream, [cottageX, cottageY + 1.05, cottageZ + 1.02]),
      mesh(new THREE.BoxGeometry(0.18, 1.7, 2.05), materials.cream, [cottageX - 1.29, cottageY + 1.05, cottageZ]),
      mesh(new THREE.BoxGeometry(0.18, 1.7, 2.05), materials.cream, [cottageX + 1.29, cottageY + 1.05, cottageZ]),
    ];
    cottageWalls.forEach((wall, index) => addPiece(wall, 0.14 + index * 0.018));
    addCollider(cottageX, cottageY + 1.05, cottageZ, 2.75, 1.7, 2.05, 0.2);
    const roofLeft = mesh(new THREE.BoxGeometry(1.85, 0.16, 2.45), materials.red, [cottageX - 0.68, cottageY + 2.22, cottageZ]);
    roofLeft.rotation.z = -0.56;
    const roofRight = mesh(new THREE.BoxGeometry(1.85, 0.16, 2.45), materials.red, [cottageX + 0.68, cottageY + 2.22, cottageZ]);
    roofRight.rotation.z = 0.56;
    addPiece(roofLeft, 0.23);
    addPiece(roofRight, 0.25);
    const door = addPiece(mesh(new THREE.BoxGeometry(0.55, 1.05, 0.12), materials.darkWood, [cottageX, cottageY + 0.64, cottageZ + 1.13]), 0.28);
    for (const dx of [-0.78, 0.78]) addPiece(mesh(new THREE.BoxGeometry(0.52, 0.48, 0.08), materials.window, [cottageX + dx, cottageY + 1.2, cottageZ + 1.14]), 0.3 + (dx > 0 ? 0.012 : 0));
    const chimney = addPiece(mesh(new THREE.BoxGeometry(0.38, 1.05, 0.38), materials.red, [cottageX + 0.75, cottageY + 2.55, cottageZ - 0.38]), 0.34);
    markSecret(chimney, 'chimney');
    door.userData.decorative = true;
    const mailbox = new THREE.Group();
    mailbox.position.set(cottageX - 2.05, landmarkGround(cottageX - 2.05, cottageZ + 1.5), cottageZ + 1.5);
    mailbox.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 6), materials.darkWood, [0, 0.46, 0]));
    mailbox.add(mesh(new THREE.BoxGeometry(0.48, 0.34, 0.36), materials.red, [0, 0.92, 0]));
    addPiece(mailbox, 0.37);
    markSecret(mailbox, 'mailbox');

    const pathPoints: THREE.Vector3[] = [];
    for (let index = 0; index < 34; index += 1) {
      const t = index / 33;
      const x = -8 + t * 11.2;
      const z = 3.8 - Math.sin(t * Math.PI * 1.15) * 5.3;
      const y = landmarkGround(x, z);
      const stone = mesh(new THREE.CylinderGeometry(0.21 + hash01(rootSeed, 'path', index) * 0.1, 0.24, 0.08, 7), materials.rock, [x, y + 0.05, z]);
      stone.rotation.y = hash01(rootSeed, 'path-rotation', index) * Math.PI;
      addPiece(stone, 0.07 + index * 0.0085);
      pathPoints.push(new THREE.Vector3(x, y, z));
    }

    const bridgeX = -3.6;
    const bridgeZ = 0.4;
    const bridgeY = Math.max(0.72, landmarkGround(bridgeX, bridgeZ) + 0.35);
    for (let index = 0; index < 13; index += 1) {
      const z = bridgeZ - 1.4 + index * 0.23;
      const plank = mesh(new THREE.BoxGeometry(1.85, 0.12, 0.19), materials.bark, [bridgeX, bridgeY + Math.sin(index / 12 * Math.PI) * 0.38, z]);
      plank.rotation.y = (hash01(rootSeed, 'bridge', index) - 0.5) * 0.06;
      addPiece(plank, 0.38 + index * 0.009);
    }
    for (const xOffset of [-0.78, 0.78]) {
      for (const zOffset of [-1.12, 1.12]) {
        addPiece(mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.05, 7), materials.darkWood, [bridgeX + xOffset, bridgeY - 0.18, bridgeZ + zOffset]), 0.355 + (xOffset > 0 ? 0.008 : 0) + (zOffset > 0 ? 0.004 : 0));
      }
    }
    for (const side of [-0.82, 0.82]) {
      for (let index = 0; index < 5; index += 1) {
        const z = bridgeZ - 1.2 + index * 0.6;
        addPiece(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.82, 6), materials.darkWood, [bridgeX + side, bridgeY + 0.55, z]), 0.5 + index * 0.012 + (side > 0 ? 0.006 : 0));
      }
    }

    for (let index = 0; index < 11; index += 1) {
      const point = pathPoints[Math.min(pathPoints.length - 1, index * 3)];
      const lantern = new THREE.Group();
      lantern.position.set(point.x + (index % 2 ? -0.55 : 0.55), point.y, point.z);
      lantern.add(mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 6), materials.iron, [0, 0.45, 0]));
      lantern.add(mesh(new THREE.SphereGeometry(0.11, 9, 7), materials.gold, [0, 0.93, 0]));
      addPiece(lantern, 0.61 + index * 0.014);
    }

    // Mosswick alone keeps an additional mill-and-rail utility district. The
    // other maps reserve those meshes and draw calls for their authored landmark.
    if (config.biome === 'meadow') {
      const windX = -1.5;
      const windZ = -8.8;
      const windY = landmarkGround(windX, windZ);
      addCollider(windX, windY + 1.55, windZ, 1.55, 3.1, 1.55, 0.72);
      for (let index = 0; index < 3; index += 1) {
        addPiece(mesh(new THREE.CylinderGeometry(0.58 - index * 0.08, 0.79 - index * 0.08, 0.92, 10), materials.white, [windX, windY + 0.46 + index * 0.9, windZ]), 0.72 + index * 0.016);
      }
      addPiece(mesh(new THREE.ConeGeometry(0.88, 0.78, 9), materials.red, [windX, windY + 3.08, windZ]), 0.775);
      const blades = new THREE.Group();
      blades.position.set(windX, windY + 2.33, windZ + 0.75);
      for (let index = 0; index < 4; index += 1) {
        const blade = mesh(new THREE.BoxGeometry(0.15, 2.15, 0.08), materials.darkWood, [0, 0.95, 0]);
        blade.rotation.z = index * Math.PI / 2;
        blades.add(blade);
      }
      const hub = mesh(new THREE.SphereGeometry(0.2, 10, 8), materials.gold, [0, 0, 0]);
      blades.add(hub);
      addPiece(blades, 0.81);
      markSecret(hub, 'windmill');
      moving.windmill = blades;

      const pond = mesh(new THREE.CircleGeometry(1.35, 32), waterMaterial.clone(), [-5.6, 0.09, 4.2], false);
      pond.rotation.x = -Math.PI / 2;
      addPiece(pond, 0.54);
      const frog = addPiece(mesh(new THREE.SphereGeometry(0.14, 9, 7), materials.green, [-4.95, 0.25, 4.05]), 0.57);
      markSecret(frog, 'pond');
      for (let reedIndex = 0; reedIndex < 18; reedIndex += 1) {
        const angle = reedIndex / 18 * Math.PI * 2 + hash01(rootSeed, 'reed-angle', reedIndex) * 0.2;
        const radius = 1.05 + hash01(rootSeed, 'reed-radius', reedIndex) * 0.32;
        const reedHeight = 0.38 + hash01(rootSeed, 'reed-height', reedIndex) * 0.34;
        addPiece(mesh(new THREE.CylinderGeometry(0.014, 0.022, reedHeight, 5), materials.green, [
          -5.6 + Math.cos(angle) * radius, 0.1 + reedHeight / 2, 4.2 + Math.sin(angle) * radius,
        ], false), 0.545 + reedIndex * 0.003);
      }

      for (let index = 0; index < 28; index += 1) {
        const x = -8.2 + index * 0.61;
        const railY = landmarkGround(x, 6.2);
        addPiece(mesh(new THREE.BoxGeometry(0.12, 0.08, 1.02), materials.darkWood, [x, railY + 0.1, 6.2]), 0.79 + index * 0.002);
        for (const offset of [-0.36, 0.36]) {
          const rail = addPiece(mesh(new THREE.BoxGeometry(0.64, 0.08, 0.07), materials.iron, [x, railY + 0.16, 6.2 + offset]), 0.83 + index * 0.0018 + (offset > 0 ? 0.0008 : 0));
          rail.castShadow = false;
        }
      }
      const train = new THREE.Group();
      train.position.set(-7, landmarkGround(-7, 6.2) + 0.25, 6.2);
      train.add(mesh(new THREE.BoxGeometry(1.05, 0.58, 0.64), materials.red, [0, 0.35, 0]));
      const boiler = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.82, 10), materials.red, [-0.62, 0.44, 0]);
      boiler.rotation.z = Math.PI / 2;
      train.add(boiler);
      train.add(mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.46, 8), materials.iron, [-0.82, 0.91, 0]));
      addPiece(train, 0.88);
      markSecret(train, 'train');
      moving.train = train;

      const stationX = 3.8;
      const stationZ = 5.35;
      const stationY = landmarkGround(stationX, stationZ);
      addCollider(stationX, stationY + 0.72, stationZ, 2.35, 1.44, 1.5, 0.862);
      addPiece(mesh(new THREE.BoxGeometry(2.35, 0.18, 1.5), materials.rock, [stationX, stationY + 0.09, stationZ]), 0.862);
      addPiece(mesh(new THREE.BoxGeometry(2.08, 1.05, 1.28), materials.cream, [stationX, stationY + 0.68, stationZ]), 0.876);
      const stationRoof = mesh(new THREE.ConeGeometry(1.58, 0.78, 4), materials.red, [stationX, stationY + 1.57, stationZ]);
      stationRoof.rotation.y = Math.PI / 4;
      addPiece(stationRoof, 0.892);
      addPiece(mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), materials.gold, [stationX, stationY + 0.82, stationZ + 0.69]), 0.905);
    }

    const lookoutX = 7.4;
    const lookoutZ = -5.2;
    const lookoutY = landmarkGround(lookoutX, lookoutZ);
    for (const dx of [-0.55, 0.55]) {
      for (const dz of [-0.55, 0.55]) {
        addPiece(mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.3, 7), materials.darkWood, [lookoutX + dx, lookoutY + 1.15, lookoutZ + dz]), 0.905 + (dx > 0 ? 0.007 : 0) + (dz > 0 ? 0.003 : 0));
      }
    }
    addPiece(mesh(new THREE.BoxGeometry(1.65, 0.16, 1.65), materials.bark, [lookoutX, lookoutY + 2.3, lookoutZ]), 0.925);
    const lookoutRoof = mesh(new THREE.ConeGeometry(1.18, 0.78, 4), materials.red, [lookoutX, lookoutY + 2.86, lookoutZ]);
    lookoutRoof.rotation.y = Math.PI / 4;
    addPiece(lookoutRoof, 0.94);

    const mushroom = new THREE.Group();
    mushroom.position.set(6.5, landmarkGround(6.5, 3.2), 3.2);
    mushroom.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.34, 7), materials.white, [0, 0.17, 0]));
    mushroom.add(mesh(new THREE.SphereGeometry(0.2, 9, 7, 0, Math.PI * 2, 0, Math.PI / 2), materials.red, [0, 0.34, 0]));
    addPiece(mushroom, 0.94);
    markSecret(mushroom, 'mushroom');

    // All five deterministic satellite sites are stable from day one; their
    // reveal thresholds, not array length, make the settlement deepen over time.
    const satelliteCount = 5;
    for (let settlementIndex = 0; settlementIndex < satelliteCount; settlementIndex += 1) {
      const angle = settlementIndex / satelliteCount * Math.PI * 2 + 0.72;
      const radius = 10.5 + hash01(rootSeed, 'settlement-radius', settlementIndex) * 3.5;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = landmarkGround(x, z);
      const start = 0.48 + settlementIndex * 0.075;
      if (config.settlement === 'hamlet') {
        addPiece(mesh(new THREE.BoxGeometry(1.5, 0.22, 1.28), materials.rock, [x, y + 0.11, z]), start);
        addPiece(mesh(new THREE.BoxGeometry(1.38, 1.0, 1.16), materials.cream, [x, y + 0.68, z]), start + 0.012);
        const roof = mesh(new THREE.ConeGeometry(1.08, 0.78, 4), materials.red, [x, y + 1.55, z]);
        roof.rotation.y = Math.PI / 4;
        addPiece(roof, start + 0.026);
        addPiece(mesh(new THREE.BoxGeometry(0.3, 0.52, 0.06), materials.darkWood, [x, y + 0.38, z + 0.61]), start + 0.038);
      } else if (config.settlement === 'railway') {
        addPiece(mesh(new THREE.BoxGeometry(1.72, 0.72, 0.9), materials.bark, [x, y + 0.4, z]), start);
        addPiece(mesh(new THREE.BoxGeometry(1.98, 0.12, 1.12), materials.red, [x, y + 0.81, z]), start + 0.014);
        addPiece(mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.65, 7), materials.iron, [x + 1.15, y + 0.82, z]), start + 0.028);
        addPiece(mesh(new THREE.SphereGeometry(0.12, 8, 6), materials.gold, [x + 1.15, y + 1.62, z]), start + 0.04);
      } else if (config.settlement === 'sanctuary') {
        for (let pillar = -1; pillar <= 1; pillar += 1) {
          addPiece(mesh(new THREE.BoxGeometry(0.26, 1.45 + (pillar === 0 ? 0.35 : 0), 0.3), materials.rock, [x + pillar * 0.72, y + 0.82 + (pillar === 0 ? 0.17 : 0), z]), start + (pillar + 1) * 0.012);
        }
        addPiece(mesh(new THREE.BoxGeometry(1.82, 0.24, 0.42), materials.rock, [x, y + 1.68, z]), start + 0.045);
        addPiece(mesh(new THREE.SphereGeometry(0.13, 8, 6), materials.gold, [x, y + 2.02, z]), start + 0.058);
      } else {
        for (let stoneIndex = 0; stoneIndex < 6; stoneIndex += 1) {
          const stoneAngle = stoneIndex / 6 * Math.PI * 2;
          const stone = mesh(new THREE.DodecahedronGeometry(0.25 + hash01(rootSeed, 'wild-stone', settlementIndex, stoneIndex) * 0.18, 0), materials.rock, [
            x + Math.cos(stoneAngle) * 0.95, y + 0.25, z + Math.sin(stoneAngle) * 0.95,
          ]);
          stone.rotation.set(hash01(rootSeed, 'wild-rx', settlementIndex, stoneIndex), hash01(rootSeed, 'wild-ry', settlementIndex, stoneIndex) * Math.PI, 0);
          addPiece(stone, start + stoneIndex * 0.008);
        }
        addPiece(mesh(new THREE.CylinderGeometry(0.12, 0.19, 1.75, 7), materials.darkWood, [x, y + 0.88, z]), start + 0.055);
        addPiece(mesh(new THREE.ConeGeometry(0.72, 1.25, 8), materials.foliageDark, [x, y + 1.82, z]), start + 0.066);
      }
    }

    function createPip(): PipRig {
      const root = new THREE.Group();
      const hips = new THREE.Group();
      hips.position.y = 0.48;
      root.add(hips);
      hips.add(mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.48, 9), materials.gold, [0, 0.2, 0]));
      const scarf = mesh(new THREE.TorusGeometry(0.2, 0.035, 6, 14), materials.red, [0, 0.47, 0]);
      scarf.rotation.x = Math.PI / 2;
      hips.add(scarf);
      const head = mesh(new THREE.SphereGeometry(0.22, 12, 10), materials.skin, [0, 0.72, 0]);
      hips.add(head);
      const hair = mesh(new THREE.SphereGeometry(0.235, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), materials.darkWood, [0, 0.79, -0.015]);
      hips.add(hair);
      const hatBrim = mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.08, 12), materials.green, [0, 0.94, 0]);
      const hatTop = mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 11), materials.green, [0, 1.08, 0]);
      hips.add(hatBrim, hatTop);
      const eyeMaterial = new THREE.MeshStandardMaterial({ color: '#2c211d', roughness: 0.8 });
      const eyeLeft = mesh(new THREE.SphereGeometry(0.026, 7, 6), eyeMaterial, [-0.082, 0.74, 0.205], false);
      const eyeRight = mesh(new THREE.SphereGeometry(0.026, 7, 6), eyeMaterial, [0.082, 0.74, 0.205], false);
      hips.add(eyeLeft, eyeRight);
      const backpack = mesh(new THREE.BoxGeometry(0.38, 0.45, 0.2), materials.bark, [0, 0.28, -0.23]);
      hips.add(backpack);
      const legLeft = new THREE.Group();
      const legRight = new THREE.Group();
      legLeft.position.set(-0.12, 0.48, 0);
      legRight.position.set(0.12, 0.48, 0);
      for (const leg of [legLeft, legRight]) {
        leg.add(mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.36, 7), materials.darkWood, [0, -0.18, 0]));
        leg.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.24), materials.rock, [0, -0.38, 0.04]));
        root.add(leg);
      }
      const armLeft = new THREE.Group();
      const armRight = new THREE.Group();
      armLeft.position.set(-0.27, 0.77, 0);
      armRight.position.set(0.27, 0.77, 0);
      for (const arm of [armLeft, armRight]) {
        arm.add(mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.38, 7), materials.skin, [0, -0.18, 0]));
        root.add(arm);
      }
      const trowel = mesh(new THREE.BoxGeometry(0.06, 0.34, 0.04), materials.darkWood, [0, -0.39, 0]);
      const blade = mesh(new THREE.ConeGeometry(0.09, 0.22, 4), materials.iron, [0, -0.63, 0]);
      armRight.add(trowel, blade);
      root.scale.setScalar(1.08);
      root.traverse((child) => { if (child instanceof THREE.Mesh) child.castShadow = true; });
      return { armLeft, armRight, eyeLeft, eyeRight, legLeft, legRight, root };
    }

    const pip = createPip();
    pip.root.position.set(0, landmarkGround(0, 0), 0);
    scene.add(pip.root);

    const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#f3f0df', transparent: true, opacity: config.time === 'night' ? 0.18 : 0.48, roughness: 1 });
    const clouds = new THREE.Group();
    for (let index = 0; index < 12; index += 1) {
      const puff = mesh(new THREE.DodecahedronGeometry(1.8 + hash01(rootSeed, 'cloud-size', index) * 2.3, 1), cloudMaterial, [
        (hash01(rootSeed, 'cloud-x', index) - 0.5) * 90,
        15 + hash01(rootSeed, 'cloud-y', index) * 8,
        (hash01(rootSeed, 'cloud-z', index) - 0.5) * 90,
      ], false);
      puff.scale.y = 0.38;
      clouds.add(puff);
    }
    scene.add(clouds);

    const particles: THREE.Points[] = [];
    if (config.weather !== 'clear' || config.time === 'night') {
      const count = config.weather === 'rain' ? (mobile ? 420 : 1000) : config.weather === 'snow' ? (mobile ? 260 : 620) : (mobile ? 90 : 180);
      const positions: number[] = [];
      for (let index = 0; index < count; index += 1) {
        positions.push((hash01(rootSeed, 'particle-x', index) - 0.5) * 42, 1 + hash01(rootSeed, 'particle-y', index) * 15, (hash01(rootSeed, 'particle-z', index) - 0.5) * 42);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const material = new THREE.PointsMaterial({
        color: config.weather === 'rain' ? '#a9d1df' : config.weather === 'snow' ? '#f3f7f3' : '#ffe47e',
        opacity: config.weather === 'rain' ? 0.52 : 0.82, size: config.weather === 'rain' ? 0.055 : config.weather === 'snow' ? 0.11 : 0.09,
        transparent: true,
      });
      const points = new THREE.Points(geometry, material);
      points.userData.revealWithBuild = config.weather === 'fireflies' || (config.weather === 'clear' && config.time === 'night');
      points.userData.baseOpacity = material.opacity;
      scene.add(points);
      particles.push(points);
    }

    const inputs = { down: false, left: false, right: false, up: false };
    let manualUntil = 0;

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
      setViewMode((previous) => previous === 'third' ? 'first' : 'third');
    }

    function keyHandler(event: KeyboardEvent, value: boolean) {
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (event.key.toLowerCase() === 'f' && value && !event.repeat) {
        event.preventDefault();
        toggleView();
        return;
      }
      const direction = directionForKey(event.key.toLowerCase());
      if (!direction) return;
      event.preventDefault();
      setInput(direction, value);
    }
    const onKeyDown = (event: KeyboardEvent) => keyHandler(event, true);
    const onKeyUp = (event: KeyboardEvent) => keyHandler(event, false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const dpadButtons = Array.from(mount.querySelectorAll<HTMLButtonElement>('[data-move]'));
    const dpadCleanups: Array<() => void> = [];
    dpadButtons.forEach((button) => {
      const direction = button.dataset.move as keyof typeof inputs;
      const start = (event: PointerEvent) => { event.preventDefault(); event.stopPropagation(); setInput(direction, true); button.setPointerCapture(event.pointerId); };
      const stop = (event: PointerEvent) => { event.preventDefault(); event.stopPropagation(); setInput(direction, false); };
      button.addEventListener('pointerdown', start);
      button.addEventListener('pointerup', stop);
      button.addEventListener('pointercancel', stop);
      dpadCleanups.push(() => { button.removeEventListener('pointerdown', start); button.removeEventListener('pointerup', stop); button.removeEventListener('pointercancel', stop); });
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: [number, number] | null = null;
    let firstYaw = 0;
    let firstPitch = -0.08;
    let lookPointer: [number, number] | null = null;
    function updatePointer(event: PointerEvent) {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    }
    function pickSecret(event: PointerEvent) {
      updatePointer(event);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(clickables, false).find((entry) => entry.object.visible && entry.distance < 70);
      return hit?.object.userData.secretId as string | undefined;
    }
    function onPointerDown(event: PointerEvent) {
      pointerDown = [event.clientX, event.clientY];
      if (viewModeRef.current === 'first') lookPointer = [event.clientX, event.clientY];
    }
    function onPointerUp(event: PointerEvent) {
      if (viewModeRef.current !== 'first' && pointerDown && Math.hypot(event.clientX - pointerDown[0], event.clientY - pointerDown[1]) <= 7) {
        const secretId = pickSecret(event);
        if (secretId) onSecretRef.current(secretId);
      }
      pointerDown = null;
      lookPointer = null;
    }
    function onPointerMove(event: PointerEvent) {
      if (viewModeRef.current === 'first' && event.buttons && lookPointer) {
        firstYaw -= (event.clientX - lookPointer[0]) * 0.0042;
        firstPitch = THREE.MathUtils.clamp(firstPitch - (event.clientY - lookPointer[1]) * 0.0035, -1.05, 0.82);
        lookPointer = [event.clientX, event.clientY];
        renderer.domElement.style.cursor = 'grabbing';
        return;
      }
      if (event.buttons) return;
      const secret = pickSecret(event) ?? null;
      renderer.domElement.style.cursor = secret ? 'help' : 'grab';
      setHoveredSecret(secret);
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    function queueFixedMap() {
      chunkQueue.length = 0;
      for (let radius = 0; radius <= FIXED_CHUNK_RADIUS; radius += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          for (let dx = -radius; dx <= radius; dx += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
            const cx = dx;
            const cz = dz;
            if (!chunks.has(chunkKey(cx, cz))) chunkQueue.push([cx, cz]);
          }
        }
      }
    }

    queueFixedMap();
    for (let index = 0; index < Math.min(9, chunkQueue.length); index += 1) {
      const next = chunkQueue.shift();
      if (next) makeChunk(...next);
    }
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
    const cameraDelta = new THREE.Vector3();
    const lastPipPosition = pip.root.position.clone();
    let houseFloor: 0 | 1 = 0;
    let insideHeroHouse = false;
    let previousViewMode = viewModeRef.current;
    let elapsed = 0;
    let lastFrameAt = performance.now();
    let frame = 0;

    function effectiveProgress() {
      return THREE.MathUtils.clamp(progressRef.current, 0, 1);
    }

    function collidesAt(x: number, z: number, feetY: number, buildProgress: number) {
      const radius = 0.27;
      return colliders.some((collider) => {
        if (buildProgress < collider.revealAt + 0.014 || feetY >= collider.maxY || feetY + 1.28 <= collider.minY) return false;
        const closestX = THREE.MathUtils.clamp(x, collider.minX, collider.maxX);
        const closestZ = THREE.MathUtils.clamp(z, collider.minZ, collider.maxZ);
        return (x - closestX) ** 2 + (z - closestZ) ** 2 < radius ** 2;
      });
    }

    function canStandAt(x: number, z: number, feetY: number, buildProgress: number) {
      // The finite terrain visibly falls into the surrounding water; stop Pip at
      // that shoreline instead of relying on an unexplained square map clamp.
      return heightAt(x, z) >= 0.08 && !collidesAt(x, z, feetY, buildProgress);
    }

    function updateInstances(buildProgress: number, delta: number) {
      const fast = reduceMotion ? 80 : 10;
      activeTrees.forEach((datum, index) => {
        const amount = smoothstep(datum.revealAt, datum.revealAt + 0.016, buildProgress);
        const trunkAmount = THREE.MathUtils.damp(Number(trunkMesh.userData[`p${index}`] ?? 0), amount, fast, delta);
        trunkMesh.userData[`p${index}`] = trunkAmount;
        const lowerAmount = smoothstep(0.2, 0.76, trunkAmount);
        const upperAmount = smoothstep(0.48, 1, trunkAmount);
        const trunkHeight = datum.scale * 1.32;
        matrixPosition.set(datum.x, datum.y + trunkHeight * trunkAmount * 0.5, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(datum.scale, Math.max(0.001, trunkHeight * trunkAmount), datum.scale);
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        trunkMesh.setMatrixAt(index, matrix);
        matrixPosition.set(datum.x, datum.y + trunkHeight * trunkAmount + 0.34 * datum.scale, datum.z);
        matrixScale.setScalar(Math.max(0.001, datum.scale * lowerAmount));
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        crownLowerMesh.setMatrixAt(index, matrix);
        matrixPosition.y += 0.64 * datum.scale;
        matrixScale.setScalar(Math.max(0.001, datum.scale * 0.86 * upperAmount));
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        crownUpperMesh.setMatrixAt(index, matrix);
      });
      activeRocks.forEach((datum, index) => {
        const amount = smoothstep(datum.revealAt, datum.revealAt + 0.012, buildProgress);
        matrixPosition.set(datum.x, datum.y + 0.18 * datum.scale * amount, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(datum.scale, Math.max(0.001, datum.scale * amount), datum.scale * (0.75 + hash01(rootSeed, datum.id, 'shape') * 0.35));
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        rockMesh.setMatrixAt(index, matrix);
      });
      activeFlowers.forEach((datum, index) => {
        const amount = smoothstep(datum.revealAt, datum.revealAt + 0.009, buildProgress);
        const stemHeight = 0.28 * datum.scale * amount;
        matrixPosition.set(datum.x, datum.y + stemHeight * 0.5, datum.z);
        matrixQuaternion.setFromAxisAngle(yAxis, datum.rotation);
        matrixScale.set(datum.scale, Math.max(0.001, datum.scale * amount), datum.scale);
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        stemMesh.setMatrixAt(index, matrix);
        matrixPosition.y = datum.y + stemHeight + 0.025;
        matrixScale.setScalar(Math.max(0.001, datum.scale * smoothstep(0.45, 1, amount)));
        matrix.compose(matrixPosition, matrixQuaternion, matrixScale);
        bloomMesh.setMatrixAt(index, matrix);
      });
      for (const object of [trunkMesh, crownLowerMesh, crownUpperMesh, rockMesh, stemMesh, bloomMesh]) object.instanceMatrix.needsUpdate = true;
    }

    function nextBuildTarget(buildProgress: number) {
      let target: THREE.Vector3 | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const piece of buildPieces) {
        const distance = piece.revealAt >= buildProgress - 0.035 ? piece.revealAt - buildProgress : 1 + buildProgress - piece.revealAt;
        if (distance < best) { best = distance; target = piece.focus; }
      }
      for (const datum of activeTrees) {
        const distance = datum.revealAt >= buildProgress - 0.025 ? datum.revealAt - buildProgress : 1 + buildProgress - datum.revealAt;
        if (distance < best) { best = distance; target = new THREE.Vector3(datum.x, datum.y, datum.z); }
      }
      return target;
    }

    function resize() {
      const width = Math.max(1, mountRef.current?.clientWidth ?? 1);
      const height = Math.max(1, mountRef.current?.clientHeight ?? 1);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    function animate() {
      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
      lastFrameAt = now;
      elapsed += delta;
      const buildProgress = effectiveProgress();

      if (chunkQueue.length > 0 && frame % 2 === 0) {
        const next = chunkQueue.shift();
        if (next && !chunks.has(chunkKey(...next))) makeChunk(...next);
      }
      if (ecologyDirty) rebuildEcology();
      for (const chunk of chunks.values()) {
        const age = Math.min(1, (now - chunk.createdAt) / (reduceMotion ? 1 : 520));
        const fade = smoothstep(0, 1, age);
        chunk.material.opacity = fade;
        chunk.group.position.y = -0.18 * (1 - fade);
      }

      buildPieces.forEach((piece) => {
        const target = smoothstep(piece.revealAt, piece.revealAt + 0.018, buildProgress);
        piece.progress = THREE.MathUtils.damp(piece.progress, target, reduceMotion ? 80 : 7.5, delta);
        piece.object.visible = piece.progress > 0.002;
        piece.object.scale.copy(piece.baseScale).multiplyScalar(Math.max(0.001, piece.progress));
        piece.object.position.copy(piece.basePosition);
        piece.object.position.y -= (1 - piece.progress) * 0.22;
      });
      updateInstances(buildProgress, delta);

      const hasManualInput = inputs.up || inputs.down || inputs.left || inputs.right;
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
      } else if (runningRef.current && now > manualUntil) {
        const target = nextBuildTarget(buildProgress);
        if (target) {
          desired.copy(target).sub(pip.root.position);
          desired.y = 0;
          if (desired.length() < 0.55) desired.set(0, 0, 0);
        }
      }
      if (desired.lengthSq() > 0) desired.normalize().multiplyScalar(hasManualInput ? 3.7 : 2.2);
      velocity.x = THREE.MathUtils.damp(velocity.x, desired.x, hasManualInput ? 8 : 4.5, delta);
      velocity.z = THREE.MathUtils.damp(velocity.z, desired.z, hasManualInput ? 8 : 4.5, delta);
      const candidateX = pip.root.position.x + velocity.x * delta;
      if (canStandAt(candidateX, pip.root.position.z, pip.root.position.y, buildProgress)) pip.root.position.x = candidateX;
      else velocity.x = 0;
      const candidateZ = pip.root.position.z + velocity.z * delta;
      if (canStandAt(pip.root.position.x, candidateZ, pip.root.position.y, buildProgress)) pip.root.position.z = candidateZ;
      else velocity.z = 0;
      pip.root.position.x = THREE.MathUtils.clamp(pip.root.position.x, -MAP_HALF_EXTENT + 1.2, MAP_HALF_EXTENT - 1.2);
      pip.root.position.z = THREE.MathUtils.clamp(pip.root.position.z, -MAP_HALF_EXTENT + 1.2, MAP_HALF_EXTENT - 1.2);
      let targetFeetY = Math.max(0.04, heightAt(pip.root.position.x, pip.root.position.z));
      insideHeroHouse = false;
      if (heroHouse && buildProgress >= 0.07) {
        const localX = pip.root.position.x - heroHouse.centerX;
        const localZ = pip.root.position.z - heroHouse.centerZ;
        insideHeroHouse = Math.abs(localX) < heroHouse.width / 2 - 0.13 && Math.abs(localZ) < heroHouse.depth / 2 - 0.13;
        const onStairs = insideHeroHouse && localX > -2.52 && localX < -1.32 && localZ > -1.42 && localZ < 1.53 && buildProgress >= 0.4;
        if (onStairs) {
          const stairProgress = THREE.MathUtils.clamp((1.42 - localZ) / 2.77, 0, 1);
          targetFeetY = heroHouse.baseY + 0.52 + stairProgress * 2.04;
          if (stairProgress > 0.9) houseFloor = 1;
          else if (stairProgress < 0.1) houseFloor = 0;
        } else if (insideHeroHouse) {
          targetFeetY = heroHouse.baseY + (houseFloor === 1 ? 2.56 : 0.35);
        } else if (houseFloor === 0 || localZ > heroHouse.depth / 2) {
          houseFloor = 0;
        }
        if (insideHeroHouse && viewModeRef.current === 'third') heroHouse.roofs.forEach((roofObject) => { roofObject.visible = false; });
      }
      pip.root.position.y = THREE.MathUtils.damp(pip.root.position.y, targetFeetY, 13, delta);
      const speed = Math.hypot(velocity.x, velocity.z);
      if (speed > 0.05) {
        const targetYaw = Math.atan2(velocity.x, velocity.z);
        let difference = targetYaw - pip.root.rotation.y;
        difference = Math.atan2(Math.sin(difference), Math.cos(difference));
        pip.root.rotation.y += difference * (1 - Math.exp(-delta * 10));
      }
      const stride = Math.sin(elapsed * (5.5 + speed * 2.4)) * Math.min(0.75, speed * 0.3);
      pip.legLeft.rotation.x = stride;
      pip.legRight.rotation.x = -stride;
      pip.armLeft.rotation.x = -stride * 0.7;
      pip.armRight.rotation.x = stride * 0.7 - 0.18;
      pip.root.position.y += reduceMotion ? 0 : Math.abs(Math.sin(elapsed * 8)) * Math.min(0.025, speed * 0.009);
      const blink = Math.sin(elapsed * 0.73 + hash01(rootSeed, 'blink') * 10) > 0.995 ? 0.08 : 1;
      pip.eyeLeft.scale.y = blink;
      pip.eyeRight.scale.y = blink;

      particles.forEach((points) => {
        if (points.userData.revealWithBuild) {
          (points.material as THREE.PointsMaterial).opacity = points.userData.baseOpacity * smoothstep(0.93, 1, buildProgress);
        }
        const attribute = points.geometry.getAttribute('position') as THREE.BufferAttribute;
        const fallSpeed = config.weather === 'rain' ? 5.5 : config.weather === 'snow' ? 0.72 : 0;
        if (fallSpeed > 0) {
          for (let index = 0; index < attribute.count; index += 1) {
            let y = attribute.getY(index) - delta * fallSpeed;
            if (y < 0.4) y = 13 + hash01(rootSeed, 'particle-reset', index, Math.floor(elapsed)) * 4;
            attribute.setY(index, y);
            if (config.weather === 'snow') attribute.setX(index, attribute.getX(index) + Math.sin(elapsed + index) * delta * 0.04);
          }
          attribute.needsUpdate = true;
        } else {
          points.rotation.y += delta * 0.025;
          points.position.y = Math.sin(elapsed * 0.6) * 0.16;
        }
      });
      clouds.position.x = Math.sin(elapsed * 0.015) * 5;
      waterMaterial.opacity = (config.time === 'night' ? 0.6 : 0.7) + Math.sin(elapsed * 0.45) * 0.025;

      if (moving.windmill && buildProgress >= 0.81) moving.windmill.rotation.z -= delta * 0.62;
      if (moving.signature && buildProgress >= 0.61) moving.signature.rotation.y += delta * (config.biome === 'coastal' ? 0.34 : 0.08);
      if (moving.train && buildProgress >= 0.88) {
        moving.train.position.x = -7 + (elapsed * 0.72 % 14);
        moving.train.position.y = landmarkGround(moving.train.position.x, 6.2) + 0.25;
      }

      const currentViewMode = viewModeRef.current;
      if (currentViewMode !== previousViewMode) {
        if (currentViewMode === 'first') {
          firstYaw = pip.root.rotation.y;
          firstPitch = -0.08;
        } else {
          camera.position.set(
            pip.root.position.x - Math.sin(firstYaw) * 8.5,
            pip.root.position.y + 5.4,
            pip.root.position.z - Math.cos(firstYaw) * 8.5,
          );
          controls.target.set(pip.root.position.x, pip.root.position.y + 1.05, pip.root.position.z);
        }
        previousViewMode = currentViewMode;
      }
      if (currentViewMode === 'first') {
        controls.enabled = false;
        pip.root.visible = false;
        camera.rotation.order = 'YXZ';
        camera.position.set(pip.root.position.x, pip.root.position.y + 1.28, pip.root.position.z);
        camera.rotation.set(firstPitch, firstYaw, 0);
      } else {
        controls.enabled = true;
        pip.root.visible = true;
        cameraDelta.copy(pip.root.position).sub(lastPipPosition);
        controls.target.add(cameraDelta);
        camera.position.add(cameraDelta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, pip.root.position.y + 1.05, 5, delta);
      }
      lastPipPosition.copy(pip.root.position);
      sun.position.set(pip.root.position.x - 18, pip.root.position.y + 26, pip.root.position.z + 14);
      sun.target.position.copy(pip.root.position);
      if (completedRef.current) sun.intensity = light.sunIntensity + Math.sin(elapsed * 1.2) * 0.13;
      if (controls.enabled) controls.update();
      renderer.render(scene, camera);
      if (frame % 45 === 0) {
        setTravelled(Math.floor(Math.hypot(pip.root.position.x, pip.root.position.z)));
        setLocation(insideHeroHouse && heroHouse
          ? `${heroHouse.name} · ${houseFloor === 1 ? 'upstairs' : 'ground floor'}`
          : Math.hypot(pip.root.position.x + 10.5, pip.root.position.z - 9.2) < 7
            ? 'Signature district · outdoors'
            : 'Town green · outdoors');
      }
      frame += 1;
    }
    renderer.setAnimationLoop(animate);

    return () => {
      resizeObserver.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dpadCleanups.forEach((cleanup) => cleanup());
      controls.dispose();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Points)) return;
        object.geometry.dispose();
        const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
        objectMaterials.forEach((material) => material.dispose());
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [config, seed]);

  return (
    <div ref={mountRef} className="procedural-world absolute inset-0">
      <button
        type="button"
        onClick={() => setViewMode((previous) => previous === 'third' ? 'first' : 'third')}
        className="absolute right-3 top-[74px] z-30 rounded-full border border-white/35 bg-[#263426]/72 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.12em] text-white shadow-lg backdrop-blur-md transition hover:bg-[#263426]/88 sm:right-5 sm:top-[78px]"
        aria-label={viewMode === 'third' ? 'Enter first-person view' : 'Return to third-person view'}
      >
        {viewMode === 'third' ? 'Enter first person' : 'Show Pip'}
      </button>
      {viewMode === 'first' && <span className="pointer-events-none absolute left-1/2 top-1/2 z-20 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 shadow-[0_0_0_1px_rgba(29,42,29,0.35)]" aria-hidden="true" />}
      <div className="pointer-events-none absolute bottom-[86px] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/35 bg-[#263426]/72 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.13em] text-white/85 shadow-lg backdrop-blur-md sm:text-[10px]">
        {hoveredSecret
          ? foundSecrets.includes(hoveredSecret) ? 'Oddity rediscovered · click it' : 'Something odd is here · click it'
          : `${location} · ${travelled}m from the green`}
      </div>
      <div className="absolute bottom-[116px] right-3 z-30 grid grid-cols-3 gap-1 sm:bottom-[122px] sm:right-5" aria-label="Move Pip">
        <span />
        <button type="button" data-move="up" aria-label="Move Pip forward" className="world-move-button">↑</button>
        <span />
        <button type="button" data-move="left" aria-label="Move Pip left" className="world-move-button">←</button>
        <button type="button" data-move="down" aria-label="Move Pip backward" className="world-move-button">↓</button>
        <button type="button" data-move="right" aria-label="Move Pip right" className="world-move-button">→</button>
      </div>
      <div className="pointer-events-none absolute bottom-[122px] left-4 z-20 hidden rounded-full border border-white/30 bg-[#263426]/60 px-3 py-1.5 text-[9px] font-semibold text-white/75 backdrop-blur sm:block">
        {viewMode === 'first' ? 'WASD to walk · drag to look · F changes camera' : `WASD to explore · ${Math.round(MAP_HALF_EXTENT)}m map edge · F first person`}
      </div>
    </div>
  );
}
