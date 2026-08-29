export type WorldConfig = {
  biome: 'meadow' | 'alpine' | 'autumn' | 'coastal' | 'moonlit';
  camera: 'diorama' | 'explore';
  density: 'quiet' | 'lush' | 'untamed';
  landform: 'island' | 'highlands' | 'archipelago' | 'riverlands';
  settlement: 'hamlet' | 'railway' | 'sanctuary' | 'wilds';
  size: 'valley' | 'province' | 'realm';
  time: 'day' | 'golden' | 'twilight' | 'night';
  weather: 'clear' | 'fireflies' | 'rain' | 'snow';
};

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
