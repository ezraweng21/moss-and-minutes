import { BIOME_BY_ID, type BiomeId } from './world-config';
import {
  createDefaultLivingTownState,
  normalizeLivingTownState,
  type LivingTownState,
} from './living-town';

export type { LivingTownState } from './living-town';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type DecorationKind =
  | 'lantern'
  | 'bench'
  | 'flower-box'
  | 'birdhouse'
  | 'campfire'
  | 'waystone';
export type TransitId =
  | 'meadow-rail'
  | 'manta-ferry'
  | 'ridge-lift'
  | 'sand-skiff';

export type WeatherMemory = {
  heat: number;
  rain: number;
  snow: number;
};

export type DecorationPlacement = {
  biome: BiomeId;
  id: string;
  kind: DecorationKind;
  placedAt: string;
  slot: number;
};

export type WorldSystemState = {
  cofocusEnabled: boolean;
  decorations: DecorationPlacement[];
  livingTown: LivingTownState;
  season: SeasonId;
  weatherMemory: WeatherMemory;
  wildlifeSeen: string[];
};

export type WildlifeDefinition = {
  biome: BiomeId;
  detail: string;
  icon: string;
  id: string;
  name: string;
};

export type TransitDefinition = {
  detail: string;
  from: BiomeId;
  icon: string;
  id: TransitId;
  name: string;
  to: BiomeId;
};

export const SEASONS: ReadonlyArray<{
  id: SeasonId;
  icon: string;
  label: string;
  detail: string;
}> = [
  {
    id: 'spring',
    icon: '🌱',
    label: 'Spring',
    detail: 'Rain-fed creeks, blossoms, fresh moss, and busy nesting wildlife',
  },
  {
    id: 'summer',
    icon: '☀️',
    label: 'Summer',
    detail: 'Long green light, low water, fireflies, and warm stone paths',
  },
  {
    id: 'autumn',
    icon: '🍁',
    label: 'Autumn',
    detail: 'Copper canopies, drifting leaves, harvest plots, and cooler fog',
  },
  {
    id: 'winter',
    icon: '❄️',
    label: 'Winter',
    detail:
      'Accumulating snow, frozen shallows, bare branches, and bright windows',
  },
] as const;

export const DECORATIONS: ReadonlyArray<{
  id: DecorationKind;
  icon: string;
  label: string;
  detail: string;
}> = [
  {
    id: 'lantern',
    icon: '🏮',
    label: 'Path Lantern',
    detail: 'A warm light for district paths after dusk',
  },
  {
    id: 'bench',
    icon: '🪑',
    label: 'Story Bench',
    detail: 'A tiny resting place facing the nearest landmark',
  },
  {
    id: 'flower-box',
    icon: '🌼',
    label: 'Flower Box',
    detail: 'Seasonal color chosen by the local biome',
  },
  {
    id: 'birdhouse',
    icon: '🐦',
    label: 'Birdhouse',
    detail: 'Invites one more small resident to the district',
  },
  {
    id: 'campfire',
    icon: '🔥',
    label: 'Campfire',
    detail: 'A safe ring of glowing stones and sparks',
  },
  {
    id: 'waystone',
    icon: '🗿',
    label: 'Waystone',
    detail: 'Marks a personal place in the connected world',
  },
] as const;

export const WILDLIFE: readonly WildlifeDefinition[] = [
  {
    id: 'meadow-fox',
    biome: 'meadow',
    icon: '🦊',
    name: 'Thimble Fox',
    detail: 'Patrols the hedgerows just before dusk.',
  },
  {
    id: 'meadow-bee',
    biome: 'meadow',
    icon: '🐝',
    name: 'Guild Bee',
    detail: 'Returns to the painted apiary after every long loop.',
  },
  {
    id: 'alpine-goat',
    biome: 'alpine',
    icon: '🐐',
    name: 'Cloudstep Ibex',
    detail: 'Balances on the highest safe ledges.',
  },
  {
    id: 'alpine-owl',
    biome: 'alpine',
    icon: '🦉',
    name: 'Snowglass Owl',
    detail: 'Watches the observatory route at night.',
  },
  {
    id: 'autumn-deer',
    biome: 'autumn',
    icon: '🦌',
    name: 'Copperleaf Deer',
    detail: 'Moves quietly between the library roots.',
  },
  {
    id: 'coastal-otter',
    biome: 'coastal',
    icon: '🦦',
    name: 'Pier Otter',
    detail: 'Collects smooth stones beside the harbor.',
  },
  {
    id: 'coral-manta',
    biome: 'coral',
    icon: '🐟',
    name: 'Lantern Manta',
    detail: 'Glides around the shell observatory.',
  },
  {
    id: 'volcanic-lizard',
    biome: 'volcanic',
    icon: '🦎',
    name: 'Ember Skink',
    detail: 'Basks beside warm basalt without touching lava.',
  },
  {
    id: 'desert-fennec',
    biome: 'desert',
    icon: '🐕',
    name: 'Sundial Fennec',
    detail: 'Appears where the archive shadow is longest.',
  },
  {
    id: 'marsh-frog',
    biome: 'marsh',
    icon: '🐸',
    name: 'Lanternroot Frog',
    detail: 'Conducts the extremely unofficial bog choir.',
  },
  {
    id: 'moonlit-moth',
    biome: 'moonlit',
    icon: '🦋',
    name: 'Star Moth',
    detail: 'Orbits the moonwell and glowing fungi.',
  },
  {
    id: 'crystal-ray',
    biome: 'crystal',
    icon: '🛸',
    name: 'Prism Ray',
    detail: 'Floats through the gravity garden like a living kite.',
  },
] as const;

export const TRANSIT_ROUTES: readonly TransitDefinition[] = [
  {
    id: 'meadow-rail',
    icon: '🚂',
    name: 'Mossline Railway',
    detail: 'Ride from Mosswick to the autumn library.',
    from: 'meadow',
    to: 'autumn',
  },
  {
    id: 'manta-ferry',
    icon: '🪁',
    name: 'Lantern Manta Ferry',
    detail: 'Cross the southern water from Tideglass to Pearlwake.',
    from: 'coastal',
    to: 'coral',
  },
  {
    id: 'ridge-lift',
    icon: '🚡',
    name: 'Cloudstep Ridge Lift',
    detail: 'Climb from Starfall Hollow to the alpine basin.',
    from: 'moonlit',
    to: 'alpine',
  },
  {
    id: 'sand-skiff',
    icon: '⛵',
    name: 'Emberwind Sand Skiff',
    detail: 'Sail the dry route between Sundial and Cinderheart.',
    from: 'desert',
    to: 'volcanic',
  },
] as const;

export function seasonForDate(date = new Date()): SeasonId {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

export function createDefaultWorldSystemState(): WorldSystemState {
  return {
    cofocusEnabled: false,
    decorations: [],
    livingTown: createDefaultLivingTownState(),
    season: seasonForDate(),
    weatherMemory: { heat: 0.16, rain: 0.18, snow: 0 },
    wildlifeSeen: [],
  };
}

function boundedMeter(value: unknown) {
  return Math.min(1, Math.max(0, Number(value) || 0));
}

function normalizeStableId(value: unknown) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return id.length <= 100 && /^[a-z0-9][a-z0-9:_-]*$/i.test(id) ? id : null;
}

function normalizeIsoDate(value: unknown) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function normalizeWorldSystemState(value: unknown): WorldSystemState {
  const fallback = createDefaultWorldSystemState();
  if (!value || typeof value !== 'object') return fallback;
  const candidate = value as Partial<WorldSystemState>;
  const season = SEASONS.some((entry) => entry.id === candidate.season)
    ? (candidate.season as SeasonId)
    : fallback.season;
  const seen = Array.isArray(candidate.wildlifeSeen)
    ? [
        ...new Set(
          candidate.wildlifeSeen.filter(
            (id): id is string =>
              typeof id === 'string' &&
              WILDLIFE.some((animal) => animal.id === id),
          ),
        ),
      ].slice(0, WILDLIFE.length)
    : [];
  const decorationIds = new Set<string>();
  const decorationPlots = new Set<string>();
  const decorations = Array.isArray(candidate.decorations)
    ? candidate.decorations
        .flatMap((item): DecorationPlacement[] => {
          const id = normalizeStableId(item?.id);
          const placedAt = normalizeIsoDate(item?.placedAt);
          if (
            !item ||
            !id ||
            !placedAt ||
            !Number.isInteger(item.slot) ||
            item.slot < 0 ||
            item.slot >= 12 ||
            !DECORATIONS.some((entry) => entry.id === item.kind) ||
            typeof item.biome !== 'string' ||
            !Object.hasOwn(BIOME_BY_ID, item.biome)
          )
            return [];
          const plotKey = `${item.biome}:${item.slot}`;
          if (decorationIds.has(id) || decorationPlots.has(plotKey)) return [];
          decorationIds.add(id);
          decorationPlots.add(plotKey);
          return [
            {
              biome: item.biome,
              id,
              kind: item.kind,
              placedAt,
              slot: item.slot,
            },
          ];
        })
        .slice(0, 120)
    : [];
  const weather = candidate.weatherMemory ?? fallback.weatherMemory;
  return {
    cofocusEnabled: candidate.cofocusEnabled === true,
    decorations,
    livingTown: normalizeLivingTownState(candidate.livingTown),
    season,
    weatherMemory: {
      heat: boundedMeter(weather.heat),
      rain: boundedMeter(weather.rain),
      snow: boundedMeter(weather.snow),
    },
    wildlifeSeen: seen,
  };
}

export function weatherAfterSession(
  state: WeatherMemory,
  weather: string,
  season: SeasonId,
): WeatherMemory {
  const rainGain = weather === 'rain' ? 0.22 : 0;
  const snowGain =
    weather === 'snow' || (season === 'winter' && weather === 'rain') ? 0.2 : 0;
  const heatGain = weather === 'clear' && season === 'summer' ? 0.17 : 0;
  return {
    rain: boundedMeter(state.rain * 0.88 + rainGain),
    snow: boundedMeter(
      state.snow * (season === 'summer' ? 0.48 : 0.9) + snowGain,
    ),
    heat: boundedMeter(
      state.heat * (season === 'winter' ? 0.55 : 0.9) + heatGain,
    ),
  };
}
