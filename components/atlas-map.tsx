'use client';

import { useId } from 'react';

import { BIOME_ATLAS, type BiomeDefinition, type BiomeId } from './world-config';

const VIEW_WIDTH = 1040;
const VIEW_HEIGHT = 680;
const MAP_LEFT = 92;
const MAP_RIGHT = 948;
const MAP_TOP = 54;
const MAP_BOTTOM = 558;
const CHAPTERS_PER_BIOME = 12;

type BiomeProgress = {
  details: number;
  minutes: number;
  sessions: number;
};

type AtlasBiome = BiomeDefinition & {
  mapX: number;
  mapY?: number;
  mapZ?: number;
};

type AtlasPoint = {
  biome: AtlasBiome;
  index: number;
  x: number;
  y: number;
};

export type AtlasMapProps = {
  compact?: boolean;
  onSelect: (id: BiomeId) => void;
  progress: Record<BiomeId, BiomeProgress>;
  selected: BiomeId;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function mapCoordinate(value: number, start: number, end: number, percentageCoordinates = false) {
  const minimum = percentageCoordinates ? 0 : -70;
  const maximum = percentageCoordinates ? 100 : 70;
  return start + ((clamp(value, minimum, maximum) - minimum) / (maximum - minimum)) * (end - start);
}

function hashString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function fallbackCoordinate(index: number, axis: 'x' | 'z') {
  const angle = (index / Math.max(1, BIOME_ATLAS.length)) * Math.PI * 2 - Math.PI / 2;
  return Math.round((axis === 'x' ? Math.cos(angle) : Math.sin(angle)) * 55);
}

function alphaColor(color: string, alpha: number) {
  const normalized = color.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(normalized)) return color;
  const value = Number.parseInt(normalized, 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function makeRegionPath(point: AtlasPoint, compact: boolean) {
  const seed = hashString(point.biome.id);
  const radius = compact ? 35 : 49;
  const vertices = 10;
  const pieces: string[] = [];
  for (let index = 0; index < vertices; index += 1) {
    const angle = (index / vertices) * Math.PI * 2;
    const wobble = 0.8 + (((seed >>> (index % 24)) & 15) / 15) * 0.28;
    const width = radius * (index % 2 ? 1.08 : 0.94) * wobble;
    const height = radius * (index % 3 ? 0.7 : 0.82) * wobble;
    pieces.push(`${index === 0 ? 'M' : 'L'} ${(point.x + Math.cos(angle) * width).toFixed(1)} ${(point.y + Math.sin(angle) * height).toFixed(1)}`);
  }
  return `${pieces.join(' ')} Z`;
}

function minimumSpanningEdges(points: AtlasPoint[]) {
  if (points.length < 2) return [] as Array<[AtlasPoint, AtlasPoint]>;
  const connected = new Set([0]);
  const edges: Array<[AtlasPoint, AtlasPoint]> = [];
  while (connected.size < points.length) {
    let nearest: { distance: number; from: number; to: number } | null = null;
    for (const from of connected) {
      for (let to = 0; to < points.length; to += 1) {
        if (connected.has(to)) continue;
        const distance = Math.hypot(points[from].x - points[to].x, points[from].y - points[to].y);
        if (!nearest || distance < nearest.distance) nearest = { distance, from, to };
      }
    }
    if (!nearest) break;
    connected.add(nearest.to);
    edges.push([points[nearest.from], points[nearest.to]]);
  }
  return edges;
}

function routePath(from: AtlasPoint, to: AtlasPoint) {
  const midpointX = (from.x + to.x) / 2 + (from.y - to.y) * 0.055;
  const midpointY = (from.y + to.y) / 2 + (to.x - from.x) * 0.055;
  return `M ${from.x} ${from.y} Q ${midpointX.toFixed(1)} ${midpointY.toFixed(1)} ${to.x} ${to.y}`;
}

function nameLines(name: string) {
  const words = name.split(' ');
  if (words.length < 2 || name.length <= 16) return [name];
  let bestIndex = 1;
  let smallestDifference = Number.POSITIVE_INFINITY;
  for (let index = 1; index < words.length; index += 1) {
    const first = words.slice(0, index).join(' ');
    const second = words.slice(index).join(' ');
    const difference = Math.abs(first.length - second.length);
    if (difference < smallestDifference) {
      bestIndex = index;
      smallestDifference = difference;
    }
  }
  return [words.slice(0, bestIndex).join(' '), words.slice(bestIndex).join(' ')];
}

function safeProgress(progress: Record<BiomeId, BiomeProgress>, id: BiomeId): BiomeProgress {
  const value = progress[id];
  return {
    details: Math.max(0, Number(value?.details) || 0),
    minutes: Math.max(0, Number(value?.minutes) || 0),
    sessions: Math.max(0, Number(value?.sessions) || 0),
  };
}

export function AtlasMap({ compact = false, onSelect, progress, selected }: AtlasMapProps) {
  const instanceId = useId().replace(/:/g, '');
  const seaPatternId = `atlas-sea-${instanceId}`;
  const paperPatternId = `atlas-paper-${instanceId}`;
  const shadowId = `atlas-shadow-${instanceId}`;
  const glowId = `atlas-glow-${instanceId}`;
  const atlasBiomes = BIOME_ATLAS as readonly AtlasBiome[];
  const points: AtlasPoint[] = atlasBiomes.map((biome, index) => {
    const hasMapZ = typeof biome.mapZ === 'number' && Number.isFinite(biome.mapZ);
    const hasMapY = typeof biome.mapY === 'number' && Number.isFinite(biome.mapY);
    const percentageCoordinates = !hasMapZ && hasMapY;
    const mapX = Number.isFinite(biome.mapX) ? biome.mapX : fallbackCoordinate(index, 'x');
    const mapZ = hasMapZ ? biome.mapZ as number : hasMapY ? biome.mapY as number : fallbackCoordinate(index, 'z');
    return {
      biome,
      index,
      x: mapCoordinate(mapX, MAP_LEFT, MAP_RIGHT, percentageCoordinates),
      y: mapCoordinate(mapZ, MAP_TOP, MAP_BOTTOM, percentageCoordinates),
    };
  });
  const routes = minimumSpanningEdges(points);
  const selectedBiome = atlasBiomes.find((biome) => biome.id === selected) ?? atlasBiomes[0];
  const selectedProgress = selectedBiome ? safeProgress(progress, selectedBiome.id) : { details: 0, minutes: 0, sessions: 0 };

  return (
    <section
      className={compact
        ? 'relative w-full overflow-hidden rounded-2xl border border-white/25 bg-[#183c4b]/88 shadow-[0_12px_32px_rgba(20,49,55,0.2)] backdrop-blur-md'
        : 'relative w-full overflow-hidden rounded-[28px] border border-[#9caf9d] bg-[#d8ece8] shadow-[0_24px_70px_rgba(42,69,62,0.15)]'}
      aria-label={compact ? 'Biome atlas minimap' : 'The complete Moss and Minutes biome atlas'}
    >
      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className={compact ? 'block h-auto max-h-[190px] w-full' : 'block h-auto min-h-[430px] w-full'}
        aria-labelledby={`atlas-title-${instanceId} atlas-description-${instanceId}`}
      >
        <title id={`atlas-title-${instanceId}`}>{compact ? 'Biome atlas minimap' : 'The Moss and Minutes continent'}</title>
        <desc id={`atlas-description-${instanceId}`}>
          {compact
            ? `A compact map of ${atlasBiomes.length} selectable biome regions. ${selectedBiome?.name ?? 'A biome'} is selected.`
            : `A navigable illustrated continent with ${atlasBiomes.length} biome regions, construction chapter progress, roads, and sea routes.`}
        </desc>

        <defs>
          <pattern id={seaPatternId} width="46" height="26" patternUnits="userSpaceOnUse">
            <path d="M-8 16 Q 3 8 14 16 T 36 16 T 58 16" fill="none" stroke="#d9f1ed" strokeWidth="2.4" opacity="0.42" />
            <path d="M8 25 Q 17 19 26 25 T 44 25" fill="none" stroke="#79b7b9" strokeWidth="1.2" opacity="0.28" />
          </pattern>
          <pattern id={paperPatternId} width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="5" r="0.8" fill="#335747" opacity="0.1" />
            <circle cx="14" cy="11" r="0.65" fill="#fffde9" opacity="0.34" />
            <path d="M1 16 L17 2" stroke="#fff" strokeWidth="0.45" opacity="0.11" />
          </pattern>
          <filter id={shadowId} x="-30%" y="-30%" width="160%" height="170%">
            <feDropShadow dx="0" dy={compact ? 4 : 7} stdDeviation={compact ? 4 : 7} floodColor="#173a36" floodOpacity="0.28" />
          </filter>
          <filter id={glowId} x="-70%" y="-70%" width="240%" height="240%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={compact ? '#173d4b' : '#8ec5c5'} />
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={`url(#${seaPatternId})`} />

        {!compact && (
          <g aria-hidden="true" fill="none" stroke="#e9fbf5" opacity="0.3">
            <path d="M22 92 Q132 42 248 78" strokeWidth="2" />
            <path d="M802 75 Q924 45 1022 112" strokeWidth="2" />
            <path d="M18 510 Q120 560 246 536" strokeWidth="2" />
            <path d="M826 548 Q930 578 1028 530" strokeWidth="2" />
          </g>
        )}

        <g filter={`url(#${shadowId})`} aria-hidden="true">
          <path
            d="M122 286 C96 205 151 119 244 105 C320 44 424 73 486 106 C563 61 667 74 716 127 C825 122 917 194 908 278 C962 343 905 438 832 454 C773 542 678 555 604 527 C525 587 418 554 369 521 C276 550 171 510 165 433 C103 405 76 338 122 286 Z"
            fill={compact ? '#87a77a' : '#d8d39d'}
            stroke={compact ? '#d7e8b3' : '#f4edc5'}
            strokeWidth={compact ? 8 : 10}
            strokeLinejoin="round"
          />
          <path
            d="M146 285 C126 215 174 145 257 132 C329 82 419 101 486 133 C563 91 645 95 699 150 C792 145 875 208 872 280 C914 341 866 408 800 427 C747 501 667 516 599 492 C526 544 438 517 383 487 C299 519 207 481 203 416 C145 390 117 332 146 285 Z"
            fill={compact ? '#668a66' : '#b7bc7c'}
            stroke={compact ? '#55795e' : '#9ca86d'}
            strokeWidth="2.5"
          />
          <path
            d="M151 278 C139 211 183 157 262 145 C335 97 418 118 487 145 C556 108 635 111 689 164 C781 158 850 217 849 280 C886 334 844 390 784 409 C731 474 661 487 595 468 C523 512 447 490 389 462 C309 491 228 456 224 402 C170 380 143 329 151 278 Z"
            fill={`url(#${paperPatternId})`}
            opacity="0.78"
          />
        </g>

        <g aria-hidden="true" fill="none" strokeLinecap="round">
          {routes.map(([from, to]) => (
            <g key={`${from.biome.id}-${to.biome.id}`}>
              <path d={routePath(from, to)} stroke={compact ? '#294e49' : '#766e4e'} strokeWidth={compact ? 7 : 10} opacity={compact ? 0.5 : 0.24} />
              <path d={routePath(from, to)} stroke={compact ? '#d6e3b2' : '#f7eec4'} strokeWidth={compact ? 2.4 : 3.5} strokeDasharray={compact ? '3 8' : '5 10'} opacity="0.94" />
            </g>
          ))}
        </g>

        <g aria-hidden="true">
          {points.map((point) => {
            const biomeProgress = safeProgress(progress, point.biome.id);
            const chapterProgress = Math.min(1, biomeProgress.sessions / CHAPTERS_PER_BIOME);
            const selectedRegion = point.biome.id === selected;
            const radius = compact ? 20 : 27;
            const circumference = 2 * Math.PI * (radius + 7);
            const lines = nameLines(point.biome.name);
            const labelAbove = point.y > (MAP_TOP + MAP_BOTTOM) / 2;
            const labelY = point.y + (labelAbove ? -(compact ? 35 : 47) : compact ? 42 : 50);
            return (
              <g key={point.biome.id}>
                <title>{`${point.biome.name}: ${point.biome.signature}`}</title>
                <path
                  d={makeRegionPath(point, compact)}
                  fill={alphaColor(point.biome.accent, selectedRegion ? (compact ? 0.9 : 0.76) : compact ? 0.63 : 0.52)}
                  stroke={selectedRegion ? '#fff5be' : alphaColor(point.biome.accent, 0.9)}
                  strokeWidth={selectedRegion ? (compact ? 5 : 6) : compact ? 2.2 : 2.8}
                  opacity={compact && !selectedRegion ? 0.82 : 1}
                  className="transition-[opacity,stroke-width] duration-200"
                />
                {selectedRegion && (
                  <path
                    d={makeRegionPath(point, compact)}
                    fill="none"
                    stroke="#fff4aa"
                    strokeWidth={compact ? 3 : 4}
                    opacity="0.42"
                    filter={`url(#${glowId})`}
                    transform={`translate(${point.x} ${point.y}) scale(${compact ? 1.17 : 1.13}) translate(${-point.x} ${-point.y})`}
                  />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius + 7}
                  fill={compact ? '#173d4b' : '#f8f3d9'}
                  stroke={compact ? '#173d4b' : '#7f8665'}
                  strokeWidth={compact ? 4 : 5}
                  filter={`url(#${shadowId})`}
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius + 7}
                  fill="none"
                  stroke="#f6d66c"
                  strokeWidth={compact ? 4 : 5}
                  strokeLinecap="round"
                  strokeDasharray={`${circumference * chapterProgress} ${circumference}`}
                  transform={`rotate(-90 ${point.x} ${point.y})`}
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius}
                  fill={selectedRegion ? point.biome.accent : alphaColor(point.biome.accent, compact ? 0.88 : 0.78)}
                  stroke="#fffbea"
                  strokeWidth="2"
                />
                <text
                  x={point.x}
                  y={point.y + (compact ? 7 : 8)}
                  textAnchor="middle"
                  fontSize={compact ? 20 : 25}
                  aria-hidden="true"
                >
                  {point.biome.icon}
                </text>
                {(!compact || selectedRegion) && (
                  <g aria-hidden="true" pointerEvents="none">
                    <text
                      x={point.x}
                      y={labelY}
                      textAnchor="middle"
                      fill={compact ? '#fff9df' : '#263f36'}
                      stroke={compact ? '#173d4b' : '#f7f0d4'}
                      strokeWidth={compact ? 4 : 5}
                      paintOrder="stroke"
                      strokeLinejoin="round"
                      fontSize={compact ? 19 : 17}
                      fontWeight="800"
                      letterSpacing="-0.35"
                    >
                      {lines.map((line, lineIndex) => (
                        <tspan key={line} x={point.x} dy={lineIndex === 0 ? 0 : compact ? 18 : 17}>{line}</tspan>
                      ))}
                    </text>
                    {!compact && (
                      <g transform={`translate(${point.x - 43} ${labelY + (lines.length - 1) * 17 + 10})`}>
                        <rect width="86" height="8" rx="4" fill="#263f36" opacity="0.2" />
                        <rect width={Math.max(4, 86 * chapterProgress)} height="8" rx="4" fill={point.biome.accent} />
                        <text x="43" y="21" textAnchor="middle" fill="#354a3e" stroke="#f7f0d4" strokeWidth="3" paintOrder="stroke" fontSize="10" fontWeight="800">
                          {Math.min(CHAPTERS_PER_BIOME, biomeProgress.sessions)}/{CHAPTERS_PER_BIOME} chapters
                        </text>
                      </g>
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </g>

        <g aria-label="Selectable biome regions">
          {points.map((point) => {
            const biomeProgress = safeProgress(progress, point.biome.id);
            const hitSize = compact ? 72 : 92;
            return (
              <foreignObject
                key={`control-${point.biome.id}`}
                x={point.x - hitSize / 2}
                y={point.y - hitSize / 2}
                width={hitSize}
                height={hitSize}
              >
                <button
                  type="button"
                  aria-pressed={point.biome.id === selected}
                  aria-label={`${point.biome.name}. ${point.biome.signature}. ${biomeProgress.sessions} of ${CHAPTERS_PER_BIOME} chapters, ${biomeProgress.minutes} focused minutes.`}
                  title={`${point.biome.name} · ${point.biome.signature}`}
                  onClick={() => onSelect(point.biome.id)}
                  className="group grid size-full cursor-pointer place-items-center rounded-full border-[3px] border-transparent bg-transparent text-transparent outline-none transition hover:border-white/65 focus-visible:border-[#fff4a8] focus-visible:bg-white/10"
                >
                  <span className="sr-only">Visit {point.biome.name}</span>
                </button>
              </foreignObject>
            );
          })}
        </g>

        {!compact && selectedBiome && (
          <g aria-hidden="true">
            <rect x="158" y="590" width="724" height="72" rx="24" fill="#263f36" opacity="0.96" stroke="#fff1bd" strokeWidth="2" />
            <text x="184" y="623" fontSize="26">{selectedBiome.icon}</text>
            <text x="226" y="616" fill="#fff9e9" fontSize="17" fontWeight="800">{selectedBiome.name}</text>
            <text x="226" y="638" fill="#cbd9c4" fontSize="12" fontWeight="600">{selectedBiome.signature}</text>
            <text x="850" y="615" textAnchor="end" fill="#f6d66c" fontSize="16" fontWeight="800">
              {Math.min(CHAPTERS_PER_BIOME, selectedProgress.sessions)}/{CHAPTERS_PER_BIOME}
            </text>
            <text x="850" y="637" textAnchor="end" fill="#cbd9c4" fontSize="11" fontWeight="700">
              {selectedProgress.minutes} min · {selectedProgress.details} details
            </text>
          </g>
        )}

        {!compact && (
          <g transform="translate(62 574)" aria-hidden="true" fill="#24453f">
            <circle cx="0" cy="0" r="24" fill="#f7efd1" stroke="#58766a" strokeWidth="2" />
            <path d="M0 -17 L5 -3 L0 0 L-5 -3 Z" fill="#9b543c" />
            <path d="M0 17 L5 3 L0 0 L-5 3 Z" fill="#476b5b" />
            <text x="0" y="-29" textAnchor="middle" fontSize="10" fontWeight="900">N</text>
          </g>
        )}
      </svg>

      {compact && selectedBiome && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#122f39]/82 px-2.5 py-1.5 text-white shadow-sm backdrop-blur-sm">
          <span className="min-w-0 truncate text-[9px] font-bold uppercase tracking-[0.1em]">{selectedBiome.icon} {selectedBiome.name}</span>
          <span className="shrink-0 text-[8px] font-semibold text-[#f6d66c]">{Math.min(CHAPTERS_PER_BIOME, selectedProgress.sessions)}/{CHAPTERS_PER_BIOME}</span>
        </div>
      )}
    </section>
  );
}

export default AtlasMap;
