export type BiomeId = 'meadow' | 'alpine' | 'autumn' | 'coastal' | 'moonlit';

export type WorldConfig = {
  biome: BiomeId;
  camera: 'diorama' | 'explore';
  density: 'quiet' | 'lush' | 'untamed';
  landform: 'island' | 'highlands' | 'archipelago' | 'riverlands';
  settlement: 'hamlet' | 'railway' | 'sanctuary' | 'wilds';
  size: 'valley' | 'province' | 'realm';
  time: 'day' | 'golden' | 'twilight' | 'night';
  weather: 'clear' | 'fireflies' | 'rain' | 'snow';
};

export type BiomeDefinition = {
  accent: string;
  base: string;
  description: string;
  icon: string;
  id: BiomeId;
  landform: WorldConfig['landform'];
  name: string;
  settlement: WorldConfig['settlement'];
  signature: string;
  time: WorldConfig['time'];
  weather: WorldConfig['weather'];
};

export const BIOME_ATLAS: readonly BiomeDefinition[] = [
  {
    id: 'meadow', icon: '🌿', name: 'Mosswick Meadow', accent: '#668c55',
    base: 'Hearth & Hedgerow Hall', signature: 'Timber village · greenhouse · apiary',
    description: 'A river meadow where Pip raises a two-storey guild hall, glasshouse beds, five painted apiaries, a footbridge, windmill, and pocket railway.',
    landform: 'riverlands', settlement: 'hamlet', time: 'golden', weather: 'fireflies',
  },
  {
    id: 'alpine', icon: '🏔️', name: 'Cloudstep Peaks', accent: '#718b8f',
    base: 'Cloudstep Expedition Lodge', signature: 'Stone lodge · observatory · hot spring',
    description: 'A snowy basin with a stone lodge, thirty-four-step switchback, tiered observatory, brass telescope, hot spring, and route poles.',
    landform: 'highlands', settlement: 'sanctuary', time: 'day', weather: 'snow',
  },
  {
    id: 'autumn', icon: '🍂', name: 'Ambervale Wood', accent: '#a7663f',
    base: 'Copperleaf Library', signature: 'Hollow tree library · spiral stair · pumpkins',
    description: 'A copper forest settlement centered on a six-tier hollow library, circular bookshelves, an eighteen-step stair, canopy deck, and pumpkin ring.',
    landform: 'island', settlement: 'hamlet', time: 'golden', weather: 'clear',
  },
  {
    id: 'coastal', icon: '🌊', name: 'Tideglass Coast', accent: '#398f9c',
    base: 'Tideglass Harbor House', signature: 'Lighthouse · timber pier · sailboat',
    description: 'A sheltered cove with a two-storey harbor house, thirty-plank pier, striped lighthouse, glazed lantern room, turning beam, sailboat, and buoys.',
    landform: 'archipelago', settlement: 'railway', time: 'day', weather: 'clear',
  },
  {
    id: 'moonlit', icon: '🌙', name: 'Starfall Hollow', accent: '#705e9e',
    base: 'Starfall Astronomers’ House', signature: 'Moonwell · crystal garden · armillary',
    description: 'A luminous night hollow where an astronomers’ house grows beside a ringed moonwell, forty-two crystals, a copper armillary, and glowing fungi.',
    landform: 'highlands', settlement: 'sanctuary', time: 'night', weather: 'fireflies',
  },
] as const;

export const BIOME_BY_ID = Object.fromEntries(BIOME_ATLAS.map((biome) => [biome.id, biome])) as Record<BiomeId, BiomeDefinition>;

export function configForBiome(biome: BiomeId, current: WorldConfig): WorldConfig {
  const definition = BIOME_BY_ID[biome];
  return {
    ...current,
    biome,
    landform: definition.landform,
    settlement: definition.settlement,
    time: definition.time,
    weather: definition.weather,
  };
}

export const DEFAULT_WORLD_CONFIG: WorldConfig = {
  biome: 'meadow',
  camera: 'explore',
  density: 'lush',
  landform: 'riverlands',
  settlement: 'hamlet',
  size: 'province',
  time: 'golden',
  weather: 'fireflies',
};
