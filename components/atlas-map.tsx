'use client';

import { useId, useMemo } from 'react';

import {
  BIOME_ATLAS,
  type BiomeDefinition,
  type BiomeId,
} from './world-config';

const VIEW_WIDTH = 1040;
const VIEW_HEIGHT = 700;
const MAP_LEFT = 92;
const MAP_RIGHT = 948;
const MAP_TOP = 54;
const MAP_BOTTOM = 558;
const CHAPTERS_PER_BIOME = 12;

const CONTINENT_PATH =
  'M105 288 C75 190 145 93 245 78 C330 25 425 55 500 92 C585 43 700 52 760 108 C860 90 955 165 952 270 C1002 340 976 440 916 482 C900 565 792 595 702 563 C610 620 490 592 410 556 C302 588 188 563 158 492 C82 452 55 355 105 288 Z';
const INNER_CONTINENT_PATH =
  'M132 287 C109 205 169 123 258 108 C337 61 423 82 501 116 C580 72 680 78 739 132 C832 119 919 187 917 274 C956 337 931 414 875 450 C848 526 770 552 695 526 C606 577 511 550 421 523 C328 552 226 528 198 464 C132 431 103 351 132 287 Z';

// These paths intentionally share and slightly overlap borders. The double-stroke
// pass below turns those overlaps into readable political-map boundaries.
const TERRITORY_PATHS: Record<string, string> = {
  alpine:
    'M138 62 L520 45 L586 145 L520 244 L407 260 L315 225 L120 246 L85 162 Z',
  autumn: 'M66 191 L316 173 L407 260 L401 376 L307 431 L116 409 L70 302 Z',
  meadow: 'M407 222 L578 184 L698 252 L671 373 L574 434 L401 376 L407 260 Z',
  coastal: 'M84 356 L307 374 L401 376 L528 473 L432 588 L235 580 L102 495 Z',
  coral: 'M42 430 L234 419 L330 489 L291 625 L87 604 L32 524 Z',
  reef: 'M42 430 L234 419 L330 489 L291 625 L87 604 L32 524 Z',
  moonlit: 'M510 54 L744 55 L803 169 L698 252 L578 184 L520 244 Z',
  volcanic: 'M708 34 L930 72 L1002 184 L803 245 L698 252 L744 55 Z',
  desert: 'M803 210 L1001 178 L1016 384 L850 438 L671 373 L698 252 Z',
  marsh: 'M574 434 L671 373 L850 438 L824 585 L611 619 L528 473 Z',
  crystal: 'M810 367 L1016 348 L1020 594 L817 635 L735 554 L824 585 L850 438 Z',
};

const LABEL_OFFSETS: Record<string, { x: number; y: number }> = {
  alpine: { x: -55, y: -68 },
  autumn: { x: -78, y: -35 },
  meadow: { x: 0, y: -91 },
  coastal: { x: 8, y: -112 },
  coral: { x: 0, y: -108 },
  reef: { x: 0, y: -108 },
  moonlit: { x: 0, y: 40 },
  volcanic: { x: 0, y: 43 },
  desert: { x: 0, y: 34 },
  marsh: { x: -10, y: -112 },
  crystal: { x: -8, y: 42 },
};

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
  disabled?: boolean;
  onSelect: (id: BiomeId) => void;
  playerLocation?: {
    biome: BiomeId;
    location: string;
    x: number;
    z: number;
  } | null;
  progress: Record<BiomeId, BiomeProgress>;
  selected: BiomeId;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function mapCoordinate(
  value: number,
  start: number,
  end: number,
  percentageCoordinates = false,
) {
  const minimum = percentageCoordinates ? 0 : -70;
  const maximum = percentageCoordinates ? 100 : 70;
  return (
    start +
    ((clamp(value, minimum, maximum) - minimum) / (maximum - minimum)) *
      (end - start)
  );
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
  const angle =
    (index / Math.max(1, BIOME_ATLAS.length)) * Math.PI * 2 - Math.PI / 2;
  return Math.round((axis === 'x' ? Math.cos(angle) : Math.sin(angle)) * 55);
}

function alphaColor(color: string, alpha: number) {
  const normalized = color.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(normalized)) return color;
  const value = Number.parseInt(normalized, 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function fallbackTerritoryPath(point: AtlasPoint) {
  const seed = hashString(point.biome.id);
  const pieces: string[] = [];
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2;
    const wobble = 0.82 + (((seed >>> (index % 24)) & 15) / 15) * 0.28;
    const width = 104 * wobble;
    const height = 82 * wobble;
    pieces.push(
      `${index === 0 ? 'M' : 'L'} ${(point.x + Math.cos(angle) * width).toFixed(1)} ${(point.y + Math.sin(angle) * height).toFixed(1)}`,
    );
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
        const distance = Math.hypot(
          points[from].x - points[to].x,
          points[from].y - points[to].y,
        );
        if (!nearest || distance < nearest.distance)
          nearest = { distance, from, to };
      }
    }
    if (!nearest) break;
    connected.add(nearest.to);
    edges.push([points[nearest.from], points[nearest.to]]);
  }
  return edges;
}

const ATLAS_BIOMES = BIOME_ATLAS as readonly AtlasBiome[];
const ATLAS_POINTS: AtlasPoint[] = ATLAS_BIOMES.map((biome, index) => {
  const hasMapZ = typeof biome.mapZ === 'number' && Number.isFinite(biome.mapZ);
  const hasMapY = typeof biome.mapY === 'number' && Number.isFinite(biome.mapY);
  const percentageCoordinates = !hasMapZ && hasMapY;
  const mapX = Number.isFinite(biome.mapX)
    ? biome.mapX
    : fallbackCoordinate(index, 'x');
  const mapZ = hasMapZ
    ? (biome.mapZ as number)
    : hasMapY
      ? (biome.mapY as number)
      : fallbackCoordinate(index, 'z');
  return {
    biome,
    index,
    x: mapCoordinate(mapX, MAP_LEFT, MAP_RIGHT, percentageCoordinates),
    y: mapCoordinate(mapZ, MAP_TOP, MAP_BOTTOM, percentageCoordinates),
  };
});
const ATLAS_ROUTES = minimumSpanningEdges(ATLAS_POINTS);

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
  return [
    words.slice(0, bestIndex).join(' '),
    words.slice(bestIndex).join(' '),
  ];
}

function shortName(name: string) {
  return name.split(' ')[0];
}

function safeProgress(
  progress: Record<BiomeId, BiomeProgress>,
  id: BiomeId,
): BiomeProgress {
  const value = progress[id];
  return {
    details: Math.max(0, Number(value?.details) || 0),
    minutes: Math.max(0, Number(value?.minutes) || 0),
    sessions: Math.max(0, Number(value?.sessions) || 0),
  };
}

function TerrainPattern({ biome, id }: { biome: AtlasBiome; id: string }) {
  const pale = '#fff7d5';
  const ink = '#173d38';
  switch (biome.id) {
    case 'meadow':
      return (
        <pattern id={id} width="38" height="34" patternUnits="userSpaceOnUse">
          <path
            d="M3 29 Q12 17 21 29 T39 29"
            fill="none"
            stroke={pale}
            strokeWidth="2"
            opacity="0.36"
          />
          <circle cx="11" cy="11" r="3.2" fill={pale} opacity="0.4" />
          <path
            d="M11 14 L11 24"
            stroke={ink}
            strokeWidth="1.4"
            opacity="0.28"
          />
        </pattern>
      );
    case 'alpine':
      return (
        <pattern id={id} width="58" height="42" patternUnits="userSpaceOnUse">
          <path
            d="M-5 39 L14 10 L30 39 M19 39 L41 4 L64 39"
            fill="none"
            stroke={pale}
            strokeWidth="3"
            opacity="0.5"
          />
          <path d="M34 14 L41 4 L49 16" fill={pale} opacity="0.4" />
        </pattern>
      );
    case 'autumn':
      return (
        <pattern id={id} width="42" height="38" patternUnits="userSpaceOnUse">
          <path
            d="M8 23 C5 13 14 5 24 9 C25 20 19 27 8 23 Z M8 23 L26 7"
            fill={pale}
            stroke={ink}
            strokeWidth="1.2"
            opacity="0.38"
          />
          <path
            d="M31 32 C26 26 31 19 38 21 C40 28 37 32 31 32 Z"
            fill={pale}
            opacity="0.28"
          />
        </pattern>
      );
    case 'coastal':
      return (
        <pattern id={id} width="52" height="30" patternUnits="userSpaceOnUse">
          <path
            d="M-8 12 Q5 2 18 12 T44 12 T70 12 M5 25 Q16 17 27 25 T49 25"
            fill="none"
            stroke={pale}
            strokeWidth="2.8"
            opacity="0.48"
          />
        </pattern>
      );
    case 'coral':
    case 'reef' as BiomeId:
      return (
        <pattern id={id} width="46" height="46" patternUnits="userSpaceOnUse">
          <path
            d="M23 44 V21 M23 28 L11 17 M23 34 L35 22 M11 17 L7 9 M11 17 L15 8 M35 22 L40 13"
            fill="none"
            stroke={pale}
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.48"
          />
          <circle
            cx="8"
            cy="34"
            r="3"
            fill="none"
            stroke={pale}
            strokeWidth="1.5"
            opacity="0.38"
          />
        </pattern>
      );
    case 'moonlit':
      return (
        <pattern id={id} width="48" height="44" patternUnits="userSpaceOnUse">
          <path
            d="M15 9 A9 9 0 1 0 25 23 A7 7 0 1 1 15 9 Z"
            fill={pale}
            opacity="0.4"
          />
          <path
            d="M37 8 L39 13 L44 15 L39 17 L37 22 L35 17 L30 15 L35 13 Z"
            fill={pale}
            opacity="0.48"
          />
        </pattern>
      );
    case 'volcanic':
      return (
        <pattern id={id} width="54" height="44" patternUnits="userSpaceOnUse">
          <path
            d="M-4 15 L12 20 L19 11 L29 27 L40 19 L58 24 M14 20 L10 39 M29 27 L34 43"
            fill="none"
            stroke="#ffca76"
            strokeWidth="3"
            opacity="0.46"
          />
          <path
            d="M5 42 L20 13 L36 42"
            fill="none"
            stroke={ink}
            strokeWidth="2"
            opacity="0.34"
          />
        </pattern>
      );
    case 'desert':
      return (
        <pattern id={id} width="62" height="38" patternUnits="userSpaceOnUse">
          <path
            d="M-9 31 Q7 9 25 28 Q41 8 70 29"
            fill="none"
            stroke={pale}
            strokeWidth="3.2"
            opacity="0.46"
          />
          <circle cx="47" cy="9" r="4" fill={pale} opacity="0.36" />
        </pattern>
      );
    case 'marsh':
      return (
        <pattern id={id} width="48" height="44" patternUnits="userSpaceOnUse">
          <path
            d="M8 42 Q9 24 5 11 M17 42 Q14 23 19 7 M37 42 Q31 26 35 14"
            fill="none"
            stroke={pale}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.46"
          />
          <ellipse
            cx="29"
            cy="28"
            rx="8"
            ry="4"
            fill="none"
            stroke={pale}
            strokeWidth="1.8"
            opacity="0.34"
          />
        </pattern>
      );
    case 'crystal':
      return (
        <pattern id={id} width="52" height="52" patternUnits="userSpaceOnUse">
          <path
            d="M8 31 L18 6 L29 29 L18 45 Z M31 23 L39 9 L47 25 L40 39 Z"
            fill={alphaColor(pale, 0.32)}
            stroke={pale}
            strokeWidth="1.8"
            opacity="0.52"
          />
          <path
            d="M18 6 V45 M39 9 L40 39"
            stroke={ink}
            strokeWidth="1.1"
            opacity="0.24"
          />
        </pattern>
      );
    default:
      return (
        <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="2.5" fill={pale} opacity="0.34" />
          <circle cx="22" cy="20" r="1.7" fill={ink} opacity="0.24" />
        </pattern>
      );
  }
}

export function AtlasMap({
  compact = false,
  disabled = false,
  onSelect,
  playerLocation = null,
  progress,
  selected,
}: AtlasMapProps) {
  const instanceId = useId().replace(/:/g, '');
  const seaPatternId = `atlas-sea-${instanceId}`;
  const paperPatternId = `atlas-paper-${instanceId}`;
  const continentClipId = `atlas-continent-${instanceId}`;
  const shadowId = `atlas-shadow-${instanceId}`;
  const glowId = `atlas-glow-${instanceId}`;
  const legendId = `atlas-legend-${instanceId}`;
  const atlasBiomes = ATLAS_BIOMES;
  const points = ATLAS_POINTS;
  const routes = ATLAS_ROUTES;
  const selectedBiome =
    atlasBiomes.find((biome) => biome.id === selected) ?? atlasBiomes[0];
  const selectedProgress = selectedBiome
    ? safeProgress(progress, selectedBiome.id)
    : { details: 0, minutes: 0, sessions: 0 };
  const pipPoint = playerLocation
    ? {
        x: mapCoordinate(
          playerLocation.x / 4.65 + 50,
          MAP_LEFT,
          MAP_RIGHT,
          true,
        ),
        y: mapCoordinate(
          playerLocation.z / 4.9 + 50,
          MAP_TOP,
          MAP_BOTTOM,
          true,
        ),
      }
    : null;
  const territoryPoints = useMemo(
    () =>
      [...ATLAS_POINTS].sort(
        (first, second) =>
          Number(first.biome.id === selected) -
          Number(second.biome.id === selected),
      ),
    [selected],
  );
  const pathFor = (point: AtlasPoint) =>
    TERRITORY_PATHS[point.biome.id] ?? fallbackTerritoryPath(point);
  const patternFor = (biome: AtlasBiome) =>
    `atlas-terrain-${instanceId}-${biome.id}`;

  return (
    <section
      className={
        compact
          ? 'relative isolate w-full overflow-hidden rounded-2xl border border-white/25 bg-[#183c4b]'
          : 'relative isolate w-full overflow-hidden rounded-[28px] border border-[#9caf9d] bg-[#d8ece8] shadow-[0_24px_70px_rgba(42,69,62,0.15)]'
      }
      aria-label={
        compact
          ? `Biome atlas minimap${disabled ? '. Travel is unavailable while the timer is running.' : ''}`
          : `The complete Moss and Minutes biome atlas${disabled ? '. Travel is unavailable while the timer is running.' : ''}`
      }
      aria-describedby={legendId}
    >
      <div
        id={legendId}
        className={
          compact
            ? 'sr-only'
            : 'pointer-events-none absolute left-3 top-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-white/45 bg-[#f8f1d9]/92 px-3 py-2 text-[11px] font-bold text-[#31483f] shadow-md backdrop-blur-sm sm:left-4 sm:top-4'
        }
      >
        <span className="flex items-center gap-1.5">
          <i
            className="size-3 rounded-[4px] border-[3px] border-[#f3cb58] bg-[#6a8061]"
            aria-hidden="true"
          />{' '}
          Gold boundary: selected biome
        </span>
        <span className="flex items-center gap-1.5">
          <i
            className="h-0.5 w-4 rounded bg-[#31483f] ring-2 ring-[#f8f1d9]"
            aria-hidden="true"
          />{' '}
          Dark line: territory border
        </span>
        <span className="flex items-center gap-1.5">
          <i
            className="size-3 rounded-full border-[3px] border-[#f3cb58]"
            aria-hidden="true"
          />{' '}
          Gold ring: 12-chapter progress
        </span>
        <span className="flex items-center gap-1.5">
          <i
            className="size-3 rounded-full border-2 border-white bg-[#d5523f] shadow-[0_0_0_2px_#263f36]"
            aria-hidden="true"
          />{' '}
          Red marker: Pip’s live position
        </span>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className={
          compact
            ? 'block h-auto max-h-[220px] w-full'
            : 'block h-auto min-h-[430px] w-full'
        }
        aria-labelledby={`atlas-title-${instanceId} atlas-description-${instanceId}`}
      >
        <title id={`atlas-title-${instanceId}`}>
          {compact ? 'Biome atlas minimap' : 'The Moss and Minutes continent'}
        </title>
        <desc id={`atlas-description-${instanceId}`}>
          {compact
            ? `A compact map of ${atlasBiomes.length} labeled biome territories. ${selectedBiome?.name ?? 'A biome'} has the gold selected border.${disabled ? ' Territory selection is unavailable while the timer is running.' : ' Select a territory to travel there.'}${playerLocation ? ` Pip’s live marker is at ${playerLocation.location}.` : ''}`
            : `A navigable illustrated continent partitioned into ${atlasBiomes.length} labeled biome territories. Dark lines divide territories, a gold border marks the selected biome, and gold town-marker rings show construction progress.${disabled ? ' Territory selection is unavailable while the timer is running.' : ''}${playerLocation ? ` Pip’s live marker is at ${playerLocation.location}.` : ''}`}
        </desc>

        <defs>
          <clipPath id={continentClipId}>
            <path d={CONTINENT_PATH} />
          </clipPath>
          {!compact && (
            <>
              <pattern
                id={seaPatternId}
                width="46"
                height="26"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M-8 16 Q3 8 14 16 T36 16 T58 16"
                  fill="none"
                  stroke="#d9f1ed"
                  strokeWidth="2.4"
                  opacity="0.42"
                />
                <path
                  d="M8 25 Q17 19 26 25 T44 25"
                  fill="none"
                  stroke="#79b7b9"
                  strokeWidth="1.2"
                  opacity="0.28"
                />
              </pattern>
              <pattern
                id={paperPatternId}
                width="18"
                height="18"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="3" cy="5" r="0.8" fill="#335747" opacity="0.1" />
                <circle
                  cx="14"
                  cy="11"
                  r="0.65"
                  fill="#fffde9"
                  opacity="0.34"
                />
                <path
                  d="M1 16 L17 2"
                  stroke="#fff"
                  strokeWidth="0.45"
                  opacity="0.11"
                />
              </pattern>
              {atlasBiomes.map((biome) => (
                <TerrainPattern
                  key={biome.id}
                  biome={biome}
                  id={patternFor(biome)}
                />
              ))}
              <filter
                id={shadowId}
                x="-30%"
                y="-30%"
                width="160%"
                height="170%"
              >
                <feDropShadow
                  dx="0"
                  dy="7"
                  stdDeviation="7"
                  floodColor="#173a36"
                  floodOpacity="0.28"
                />
              </filter>
              <filter id={glowId} x="-70%" y="-70%" width="240%" height="240%">
                <feGaussianBlur stdDeviation="7" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </>
          )}
        </defs>

        <rect
          width={VIEW_WIDTH}
          height={VIEW_HEIGHT}
          fill={compact ? '#173d4b' : '#8ec5c5'}
        />
        {!compact && (
          <rect
            width={VIEW_WIDTH}
            height={VIEW_HEIGHT}
            fill={`url(#${seaPatternId})`}
          />
        )}

        {!compact && (
          <g aria-hidden="true" fill="none" stroke="#e9fbf5" opacity="0.3">
            <path d="M22 92 Q132 42 248 78" strokeWidth="2" />
            <path d="M802 75 Q924 45 1022 112" strokeWidth="2" />
            <path d="M18 528 Q120 578 246 554" strokeWidth="2" />
            <path d="M826 568 Q930 598 1028 550" strokeWidth="2" />
          </g>
        )}

        <g
          filter={compact ? undefined : `url(#${shadowId})`}
          aria-hidden="true"
        >
          <path
            d={CONTINENT_PATH}
            fill={compact ? '#779471' : '#d8d39d'}
            stroke={compact ? '#e8f1c0' : '#f7efca'}
            strokeWidth={compact ? 11 : 13}
            strokeLinejoin="round"
          />
          <path
            d={INNER_CONTINENT_PATH}
            fill={compact ? '#668365' : '#b7bc7c'}
            stroke={compact ? '#54735c' : '#9ca86d'}
            strokeWidth="2.5"
          />
          {!compact && (
            <path
              d={INNER_CONTINENT_PATH}
              fill={`url(#${paperPatternId})`}
              opacity="0.7"
            />
          )}
        </g>

        <g clipPath={`url(#${continentClipId})`} aria-hidden="true">
          {territoryPoints.map((point) => (
            <path
              key={`fill-${point.biome.id}`}
              d={pathFor(point)}
              fill={alphaColor(
                point.biome.accent,
                point.biome.id === selected ? 0.98 : compact ? 0.86 : 0.9,
              )}
            />
          ))}
          {!compact &&
            territoryPoints.map((point) => (
              <path
                key={`motif-${point.biome.id}`}
                d={pathFor(point)}
                fill={`url(#${patternFor(point.biome)})`}
                opacity={point.biome.id === selected ? 1 : 0.86}
              />
            ))}
          {points.map((point) => (
            <path
              key={`border-under-${point.biome.id}`}
              d={pathFor(point)}
              fill="none"
              stroke={point.biome.id === selected ? '#263f36' : '#fff8da'}
              strokeWidth={point.biome.id === selected ? 15 : compact ? 7 : 8}
              strokeLinejoin="round"
              opacity={point.biome.id === selected ? 0.88 : 0.92}
            />
          ))}
          {points.map((point) => (
            <path
              key={`border-${point.biome.id}`}
              d={pathFor(point)}
              fill="none"
              stroke={point.biome.id === selected ? '#f3cb58' : '#31483f'}
              strokeWidth={
                point.biome.id === selected
                  ? compact
                    ? 8
                    : 9
                  : compact
                    ? 3.2
                    : 3.8
              }
              strokeLinejoin="round"
              filter={
                !compact && point.biome.id === selected
                  ? `url(#${glowId})`
                  : undefined
              }
            />
          ))}
        </g>

        <path
          d={CONTINENT_PATH}
          fill="none"
          stroke={compact ? '#e8f1c0' : '#fff3c9'}
          strokeWidth={compact ? 9 : 11}
          strokeLinejoin="round"
          aria-hidden="true"
        />
        <path
          d={CONTINENT_PATH}
          fill="none"
          stroke="#31483f"
          strokeWidth={compact ? 3 : 3.5}
          strokeLinejoin="round"
          opacity="0.72"
          aria-hidden="true"
        />

        <g aria-hidden="true" fill="none" strokeLinecap="round">
          {routes.map(([from, to]) =>
            compact ? (
              <path
                key={`${from.biome.id}-${to.biome.id}`}
                d={routePath(from, to)}
                stroke="#fff1b6"
                strokeWidth="3"
                strokeDasharray="3 9"
                opacity="0.86"
              />
            ) : (
              <g key={`${from.biome.id}-${to.biome.id}`}>
                <path
                  d={routePath(from, to)}
                  stroke="#263f36"
                  strokeWidth="10"
                  opacity="0.34"
                />
                <path
                  d={routePath(from, to)}
                  stroke="#fff1b6"
                  strokeWidth="3.5"
                  strokeDasharray="5 10"
                  opacity="0.96"
                />
              </g>
            ),
          )}
        </g>

        <g aria-hidden="true">
          {points.map((point) => {
            const biomeProgress = safeProgress(progress, point.biome.id);
            const chapterProgress = Math.min(
              1,
              biomeProgress.sessions / CHAPTERS_PER_BIOME,
            );
            const selectedRegion = point.biome.id === selected;
            const radius = compact ? 28 : 27;
            const circumference = 2 * Math.PI * (radius + 8);
            const lines = nameLines(point.biome.name);
            const placement = LABEL_OFFSETS[point.biome.id] ?? {
              x: 0,
              y: point.y > 306 ? -92 : 38,
            };
            const cardWidth = 166;
            const cardHeight = lines.length > 1 ? 70 : 56;
            const cardX = clamp(
              point.x + placement.x - cardWidth / 2,
              18,
              VIEW_WIDTH - cardWidth - 18,
            );
            const cardY = clamp(point.y + placement.y, 66, 602 - cardHeight);
            const cardCenterX = cardX + cardWidth / 2;
            const leaderY = cardY > point.y ? cardY : cardY + cardHeight;
            const compactLabelY = point.y > 306 ? point.y - 49 : point.y + 55;
            return (
              <g key={point.biome.id}>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius + 8}
                  fill={compact ? '#173d4b' : '#f8f3d9'}
                  stroke="#263f36"
                  strokeWidth={compact ? 5 : 5.5}
                  filter={compact ? undefined : `url(#${shadowId})`}
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius + 8}
                  fill="none"
                  stroke="#f6d66c"
                  strokeWidth={compact ? 5.5 : 5}
                  strokeLinecap="round"
                  strokeDasharray={`${circumference * chapterProgress} ${circumference}`}
                  transform={`rotate(-90 ${point.x} ${point.y})`}
                />
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius}
                  fill={point.biome.accent}
                  stroke={selectedRegion ? '#fff3a5' : '#fffbea'}
                  strokeWidth={selectedRegion ? 4 : 2.5}
                />
                <text
                  x={point.x}
                  y={point.y + (compact ? 10 : 8)}
                  textAnchor="middle"
                  fontSize={compact ? 28 : 25}
                >
                  {point.biome.icon}
                </text>

                {compact ? (
                  <text
                    x={point.x}
                    y={compactLabelY}
                    textAnchor="middle"
                    fill="#fff9df"
                    stroke="#173d4b"
                    strokeWidth="5"
                    paintOrder="stroke"
                    strokeLinejoin="round"
                    fontSize="17"
                    fontWeight="900"
                    letterSpacing="-0.3"
                  >
                    {shortName(point.biome.name)}
                  </text>
                ) : (
                  <g>
                    <path
                      d={`M ${point.x} ${point.y} L ${cardCenterX} ${leaderY}`}
                      stroke="#31483f"
                      strokeWidth="2.2"
                      strokeDasharray="3 4"
                      opacity="0.78"
                    />
                    <rect
                      x={cardX}
                      y={cardY}
                      width={cardWidth}
                      height={cardHeight}
                      rx="14"
                      fill="#fbf4dc"
                      stroke={selectedRegion ? '#f3cb58' : '#31483f'}
                      strokeWidth={selectedRegion ? 4 : 2.3}
                      opacity="0.97"
                    />
                    <text
                      x={cardCenterX}
                      y={cardY + 21}
                      textAnchor="middle"
                      fill="#263f36"
                      fontSize="15"
                      fontWeight="900"
                      letterSpacing="-0.25"
                    >
                      {lines.map((line, lineIndex) => (
                        <tspan
                          key={line}
                          x={cardCenterX}
                          dy={lineIndex === 0 ? 0 : 15}
                        >
                          {line}
                        </tspan>
                      ))}
                    </text>
                    <g
                      transform={`translate(${cardX + 24} ${cardY + cardHeight - 20})`}
                    >
                      <rect
                        width="118"
                        height="8"
                        rx="4"
                        fill="#263f36"
                        opacity="0.18"
                      />
                      <rect
                        width={Math.max(5, 118 * chapterProgress)}
                        height="8"
                        rx="4"
                        fill={point.biome.accent}
                      />
                      <text
                        x="59"
                        y="19"
                        textAnchor="middle"
                        fill="#4b5d50"
                        fontSize="9.5"
                        fontWeight="800"
                      >
                        {Math.min(CHAPTERS_PER_BIOME, biomeProgress.sessions)}/
                        {CHAPTERS_PER_BIOME} chapters
                      </text>
                    </g>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        <g aria-label="Selectable biome territories">
          {points.map((point) => {
            const biomeProgress = safeProgress(progress, point.biome.id);
            const hitSize = compact ? 180 : 140;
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
                  aria-current={
                    point.biome.id === playerLocation?.biome
                      ? 'location'
                      : undefined
                  }
                  aria-describedby={legendId}
                  aria-label={`${point.biome.name}. ${point.biome.signature}. ${biomeProgress.sessions} of ${CHAPTERS_PER_BIOME} construction chapters, ${biomeProgress.minutes} focused minutes. ${disabled ? 'Travel is unavailable while the timer is running.' : 'Select this territory.'}`}
                  title={`${point.biome.name} · ${point.biome.signature}`}
                  disabled={disabled}
                  onClick={() => onSelect(point.biome.id)}
                  className="grid size-full cursor-pointer place-items-center rounded-full border-4 border-transparent bg-transparent text-transparent outline-none transition-colors duration-150 hover:border-white/75 hover:bg-white/5 focus-visible:border-[#fff4a8] focus-visible:bg-white/15 focus-visible:shadow-[inset_0_0_0_4px_rgba(38,63,54,.8)] disabled:cursor-not-allowed disabled:hover:border-transparent disabled:hover:bg-transparent motion-reduce:transition-none"
                >
                  <span className="sr-only">
                    {disabled
                      ? `${point.biome.name}. Travel is unavailable while the timer is running.`
                      : `Select ${point.biome.name}`}
                  </span>
                </button>
              </foreignObject>
            );
          })}
        </g>

        {pipPoint && playerLocation && (
          <g aria-hidden="true" className="pointer-events-none">
            <circle
              cx={pipPoint.x}
              cy={pipPoint.y}
              r={compact ? 20 : 18}
              fill="#d5523f"
              opacity="0.24"
              className={
                compact ? undefined : 'animate-pulse motion-reduce:animate-none'
              }
            />
            <circle
              cx={pipPoint.x}
              cy={pipPoint.y}
              r={compact ? 10 : 9}
              fill="#d5523f"
              stroke="#fff8dc"
              strokeWidth="4"
              filter={compact ? undefined : `url(#${shadowId})`}
            />
            <circle
              cx={pipPoint.x}
              cy={pipPoint.y}
              r={compact ? 3.2 : 3}
              fill="#263f36"
            />
          </g>
        )}

        {!compact && selectedBiome && (
          <g aria-hidden="true">
            <rect
              x="158"
              y="617"
              width="724"
              height="66"
              rx="22"
              fill="#263f36"
              opacity="0.97"
              stroke="#fff1bd"
              strokeWidth="2"
            />
            <text x="184" y="653" fontSize="27">
              {selectedBiome.icon}
            </text>
            <text x="226" y="646" fill="#fff9e9" fontSize="17" fontWeight="900">
              {selectedBiome.name}
            </text>
            <text x="226" y="667" fill="#cbd9c4" fontSize="12" fontWeight="600">
              {selectedBiome.signature}
            </text>
            <text
              x="850"
              y="645"
              textAnchor="end"
              fill="#f6d66c"
              fontSize="16"
              fontWeight="900"
            >
              {Math.min(CHAPTERS_PER_BIOME, selectedProgress.sessions)}/
              {CHAPTERS_PER_BIOME}
            </text>
            <text
              x="850"
              y="666"
              textAnchor="end"
              fill="#cbd9c4"
              fontSize="11"
              fontWeight="700"
            >
              {selectedProgress.minutes} min · {selectedProgress.details}{' '}
              details
            </text>
          </g>
        )}

        {!compact && (
          <g transform="translate(62 609)" aria-hidden="true" fill="#24453f">
            <circle
              cx="0"
              cy="0"
              r="24"
              fill="#f7efd1"
              stroke="#58766a"
              strokeWidth="2"
            />
            <path d="M0 -17 L5 -3 L0 0 L-5 -3 Z" fill="#9b543c" />
            <path d="M0 17 L5 3 L0 0 L-5 3 Z" fill="#476b5b" />
            <text
              x="0"
              y="-29"
              textAnchor="middle"
              fontSize="10"
              fontWeight="900"
            >
              N
            </text>
          </g>
        )}
      </svg>

      {compact && selectedBiome && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-[#122f39]/96 px-3 py-2 text-white shadow-sm">
          <span className="min-w-0 truncate text-[11px] font-extrabold tracking-[-0.01em]">
            {selectedBiome.icon} {selectedBiome.name}
          </span>
          <span className="shrink-0 rounded-full bg-[#f6d66c]/15 px-2 py-1 text-[11px] font-bold text-[#f6d66c]">
            {Math.min(CHAPTERS_PER_BIOME, selectedProgress.sessions)}/
            {CHAPTERS_PER_BIOME} chapters
          </span>
        </div>
      )}
    </section>
  );
}

export default AtlasMap;
