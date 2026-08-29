export type BiomeId =
  | 'meadow'
  | 'alpine'
  | 'autumn'
  | 'coastal'
  | 'moonlit'
  | 'coral'
  | 'volcanic'
  | 'desert'
  | 'marsh'
  | 'crystal';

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
  mapColor: string;
  mapX: number;
  mapY: number;
  name: string;
  settlement: WorldConfig['settlement'];
  signature: string;
  time: WorldConfig['time'];
  weather: WorldConfig['weather'];
};

export const BIOME_ATLAS: readonly BiomeDefinition[] = [
  {
    id: 'meadow', icon: '🌿', name: 'Mosswick Meadow', accent: '#668c55',
    mapColor: '#7fa866', mapX: 44, mapY: 52,
    base: 'Hearth & Hedgerow Hall', signature: 'Timber village · greenhouse · apiary',
    description: 'A river meadow where Pip raises a two-storey guild hall, glasshouse beds, five painted apiaries, a footbridge, windmill, and pocket railway.',
    landform: 'riverlands', settlement: 'hamlet', time: 'golden', weather: 'fireflies',
  },
  {
    id: 'alpine', icon: '🏔️', name: 'Cloudstep Peaks', accent: '#718b8f',
    mapColor: '#9aaeb0', mapX: 34, mapY: 16,
    base: 'Cloudstep Expedition Lodge', signature: 'Stone lodge · observatory · hot spring',
    description: 'A snowy basin with a stone lodge, thirty-four-step switchback, tiered observatory, brass telescope, hot spring, and route poles.',
    landform: 'highlands', settlement: 'sanctuary', time: 'day', weather: 'snow',
  },
  {
    id: 'autumn', icon: '🍂', name: 'Ambervale Wood', accent: '#a7663f',
    mapColor: '#b77447', mapX: 19, mapY: 43,
    base: 'Copperleaf Library', signature: 'Hollow tree library · spiral stair · pumpkins',
    description: 'A copper forest settlement centered on a six-tier hollow library, circular bookshelves, an eighteen-step stair, canopy deck, and pumpkin ring.',
    landform: 'island', settlement: 'hamlet', time: 'golden', weather: 'clear',
  },
  {
    id: 'coastal', icon: '🌊', name: 'Tideglass Coast', accent: '#398f9c',
    mapColor: '#58a9ae', mapX: 28, mapY: 78,
    base: 'Tideglass Harbor House', signature: 'Lighthouse · timber pier · sailboat',
    description: 'A sheltered cove with a two-storey harbor house, thirty-plank pier, striped lighthouse, glazed lantern room, turning beam, sailboat, and buoys.',
    landform: 'archipelago', settlement: 'railway', time: 'day', weather: 'clear',
  },
  {
    id: 'moonlit', icon: '🌙', name: 'Starfall Hollow', accent: '#705e9e',
    mapColor: '#7669a6', mapX: 65, mapY: 28,
    base: 'Starfall Astronomers’ House', signature: 'Moonwell · crystal garden · armillary',
    description: 'A luminous night hollow where an astronomers’ house grows beside a ringed moonwell, forty-two crystals, a copper armillary, and glowing fungi.',
    landform: 'highlands', settlement: 'sanctuary', time: 'night', weather: 'fireflies',
  },
  {
    id: 'coral', icon: '🪸', name: 'Pearlwake Reef', accent: '#e36f83',
    mapColor: '#36b8bd', mapX: 10, mapY: 90,
    base: 'Pelagic Lantern Port', signature: 'Living reef · shell observatory · manta ferry',
    description: 'An offshore ocean district of coral shelves, glass-bottom walkways, shell homes, kelp gardens, a submerged viewing dome, and a lantern port above deep blue water.',
    landform: 'archipelago', settlement: 'wilds', time: 'day', weather: 'clear',
  },
  {
    id: 'volcanic', icon: '🌋', name: 'Cinderheart Caldera', accent: '#dc5a35',
    mapColor: '#7b352d', mapX: 84, mapY: 16,
    base: 'Emberforge Citadel', signature: 'Lava canals · basalt forge · obsidian crown',
    description: 'A black-rock caldera where Pip raises heat-shielded homes, glowing lava channels, an enormous communal forge, ash gardens, and an obsidian watchtower over the crater.',
    landform: 'highlands', settlement: 'sanctuary', time: 'twilight', weather: 'clear',
  },
  {
    id: 'desert', icon: '🏜️', name: 'Sundial Expanse', accent: '#c7873f',
    mapColor: '#d9aa61', mapX: 88, mapY: 52,
    base: 'Mirage Archive', signature: 'Buried ruins · wind towers · caravan court',
    description: 'A sunlit desert district built through half-buried ruins, shaded courtyards, cooling wind towers, date gardens, a caravanserai, and a vast working sundial.',
    landform: 'island', settlement: 'hamlet', time: 'golden', weather: 'clear',
  },
  {
    id: 'marsh', icon: '🪷', name: 'Glowfen Marsh', accent: '#42a875',
    mapColor: '#397760', mapX: 67, mapY: 80,
    base: 'Lanternroot Commons', signature: 'Stilt village · luminous bog · firefly chapel',
    description: 'A misty wetland of stilt houses, crooked boardwalks, giant lily pads, bioluminescent pools, reed workshops, and a root-woven chapel alive with fireflies.',
    landform: 'riverlands', settlement: 'hamlet', time: 'twilight', weather: 'fireflies',
  },
  {
    id: 'crystal', icon: '💎', name: 'Prismfall Frontier', accent: '#a578dc',
    mapColor: '#6356b6', mapX: 92, mapY: 87,
    base: 'Xenolith Research Colony', signature: 'Crystal canyons · gravity garden · signal spire',
    description: 'An alien impact district where prismatic cliffs surround modular research homes, a low-gravity sculpture garden, strange glass flora, and a signal spire that answers the stars.',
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
