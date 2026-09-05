import type { BiomeId } from './world-config';
import type { ResourceReward, TownResourceId } from './living-town';

export type TownUnlockKind =
  | 'outfit'
  | 'tool'
  | 'decoration'
  | 'landmark'
  | 'route'
  | 'title';

export type TownUnlockDefinition = {
  id: string;
  kind: TownUnlockKind;
  label: string;
  icon: string;
  detail: string;
};

export type TownBlueprintDefinition = {
  id: string;
  biome: BiomeId;
  name: string;
  icon: string;
  approach: string;
  detail: string;
  cost: readonly ResourceReward[];
  pieces: readonly string[];
  reward: TownUnlockDefinition;
};

export type TownBlueprintState = {
  id: string;
  piecesBuilt: number;
  startedAt: string;
  completedAt?: string;
};

export type ContinentalWorkDefinition = {
  id: string;
  name: string;
  icon: string;
  detail: string;
  biomes: readonly [BiomeId, BiomeId];
  cost: readonly ResourceReward[];
  pieces: readonly string[];
  requiresCompletedBlueprints: number;
  prerequisiteId?: string;
  reward: TownUnlockDefinition;
};

export type ContinentalWorkState = {
  id: string;
  piecesBuilt: number;
  startedAt: string;
  completedAt?: string;
};

export type TownCommissionKind = 'sessions' | 'minutes' | 'blueprint';

export type TownCommissionDefinition = {
  id: string;
  residentId: string;
  biome: BiomeId;
  title: string;
  detail: string;
  kind: TownCommissionKind;
  target: number;
  reward: readonly ResourceReward[];
  unlock: TownUnlockDefinition;
};

export type TownCommissionState = {
  id: string;
  progress: number;
  acceptedAt: string;
  claimed: boolean;
  claimedAt?: string;
};

export type TownHotspotDefinition = {
  id: string;
  biome: BiomeId;
  name: string;
  icon: string;
  location: string;
  action: string;
  result: string;
  unlockStage: number;
  firstReward?: ResourceReward;
};

export type TownHotspotState = {
  id: string;
  visits: number;
  firstVisitedAt: string;
  lastVisitedAt: string;
};

export type TownExpeditionStep = {
  title: string;
  detail: string;
};

export type TownExpeditionDefinition = {
  id: string;
  biome: BiomeId;
  name: string;
  icon: string;
  detail: string;
  unlockStage: number;
  supplyCost: number;
  steps: readonly TownExpeditionStep[];
  reward: TownUnlockDefinition;
};

export type TownExpeditionState = {
  id: string;
  stepsCompleted: number;
  startedAt: string;
  completedAt?: string;
};

const reward = (
  id: string,
  kind: TownUnlockKind,
  label: string,
  icon: string,
  detail: string,
): TownUnlockDefinition => ({ id, kind, label, icon, detail });

const cost = (
  first: TownResourceId,
  firstAmount: number,
  second: TownResourceId,
  secondAmount: number,
): readonly ResourceReward[] => [
  { resource: first, amount: firstAmount },
  { resource: second, amount: secondAmount },
];

export const TOWN_BLUEPRINTS: Readonly<
  Record<BiomeId, readonly TownBlueprintDefinition[]>
> = {
  meadow: [
    {
      id: 'meadow-orchard-close',
      biome: 'meadow',
      name: 'Orchard Close',
      icon: '🍎',
      approach: 'Food & gathering',
      detail:
        'A shared orchard neighborhood wrapped around an open harvest table.',
      cost: cost('timber', 18, 'provisions', 12),
      pieces: [
        'Drainage rill',
        'Pear-tree row',
        'Apple-tree row',
        'Bee wall',
        'Cider shed frame',
        'Long harvest table',
        'Lantern gate',
        'Fox-gap hedge',
      ],
      reward: reward(
        'unlock-meadow-orchard',
        'landmark',
        'The Long Harvest Table',
        '🍏',
        'A permanent orchard gathering place in Mosswick.',
      ),
    },
    {
      id: 'meadow-watermill-row',
      biome: 'meadow',
      name: 'Watermill Row',
      icon: '⚙️',
      approach: 'Craft & river power',
      detail:
        'Low workshops use the river current without blocking fish or floodwater.',
      cost: cost('stone', 14, 'timber', 20),
      pieces: [
        'Fish-safe millrace',
        'Stone wheel cradle',
        'Oak waterwheel',
        'Flour loft',
        'Joiner bay',
        'Covered footbridge',
        'Tool balcony',
        'Mill bell',
      ],
      reward: reward(
        'unlock-meadow-watermill',
        'tool',
        'Pocket Mill Key',
        '🗝️',
        'Opens the wheel room and its tiny mechanical flour lift.',
      ),
    },
    {
      id: 'meadow-willow-court',
      biome: 'meadow',
      name: 'Willow Court',
      icon: '🧺',
      approach: 'Homes & quiet gardens',
      detail:
        'A sheltered court of reed-roof homes, rain gardens, and woven porches.',
      cost: cost('timber', 16, 'lore', 10),
      pieces: [
        'Willow foundation ring',
        'Three cottage frames',
        'Reed roof bundles',
        'Woven porch screens',
        'Rain-garden basin',
        'Stepping-stone circle',
        'Shared wash line',
        'Courtyard lantern',
      ],
      reward: reward(
        'unlock-meadow-willow',
        'decoration',
        'Woven Willow Porch',
        '🧺',
        'Unlocks a living woven porch style for the meadow district.',
      ),
    },
  ],
  alpine: [
    {
      id: 'alpine-avalanche-terrace',
      biome: 'alpine',
      name: 'Avalanche Terrace',
      icon: '🏔️',
      approach: 'Safety & shelter',
      detail:
        'A stepped refuge quarter tucked behind snow-splitting stone ribs.',
      cost: cost('stone', 22, 'provisions', 10),
      pieces: [
        'Snow-depth markers',
        'First deflection rib',
        'Second deflection rib',
        'Heated stair',
        'Emergency pantry',
        'Rope-drying room',
        'Storm shutters',
        'Beacon brazier',
      ],
      reward: reward(
        'unlock-alpine-beacon',
        'landmark',
        'Northwind Beacon',
        '🔥',
        'A high refuge light visible through mountain weather.',
      ),
    },
    {
      id: 'alpine-cloudgarden',
      biome: 'alpine',
      name: 'Cloudgarden Cloister',
      icon: '🌿',
      approach: 'Warmth & alpine botany',
      detail:
        'Geothermal beds and glass screens protect a tiny high-altitude garden.',
      cost: cost('stone', 16, 'lore', 14),
      pieces: [
        'Warm-water channel',
        'Terraced soil beds',
        'Cedar wind screens',
        'Glass seed house',
        'Juniper nursery',
        'Herb-drying rafters',
        'Steam bench',
        'Weather-vane finial',
      ],
      reward: reward(
        'unlock-alpine-seedcase',
        'tool',
        'Cloudseed Case',
        '🌱',
        'A field case containing hardy seeds for high places.',
      ),
    },
    {
      id: 'alpine-ropeway-quarter',
      biome: 'alpine',
      name: 'Ropeway Quarter',
      icon: '🚡',
      approach: 'Travel & engineering',
      detail:
        'A compact cable district moves people and supplies above the switchbacks.',
      cost: cost('stone', 18, 'timber', 18),
      pieces: [
        'Lower anchor house',
        'First cedar pylon',
        'Second cedar pylon',
        'Counterweight vault',
        'Passenger gondola',
        'Cargo basket',
        'Upper platform',
        'Brass departure bell',
      ],
      reward: reward(
        'unlock-alpine-gondola',
        'route',
        'Cloudstep Gondola',
        '🚡',
        'A permanent neighborhood ropeway circles the alpine basin.',
      ),
    },
  ],
  autumn: [
    {
      id: 'autumn-printmakers-lane',
      biome: 'autumn',
      name: 'Printmakers’ Lane',
      icon: '🖋️',
      approach: 'Books & craft',
      detail:
        'Tiny presses, binders, and paper gardens fill a root-curved lane.',
      cost: cost('lore', 18, 'timber', 14),
      pieces: [
        'Leaf-paper vat',
        'Type-casting desk',
        'Hand press',
        'Binder window',
        'Ink-herb garden',
        'Drying line',
        'Story kiosk',
        'Copper lane sign',
      ],
      reward: reward(
        'unlock-autumn-press',
        'tool',
        'Pocket Story Press',
        '🖨️',
        'A working miniature press for town notices and expedition maps.',
      ),
    },
    {
      id: 'autumn-acorn-theatre',
      biome: 'autumn',
      name: 'Acorn Theatre Court',
      icon: '🎭',
      approach: 'Stories & festivals',
      detail:
        'A woodland stage grows between roots with seats beneath the canopy.',
      cost: cost('timber', 20, 'glow', 8),
      pieces: [
        'Root-safe stage pins',
        'Acorn-shell footlights',
        'Leaf curtain rail',
        'Puppet bridge',
        'Mushroom seat ring',
        'Costume cupboard',
        'Rain canopy',
        'Backstage mouse door',
      ],
      reward: reward(
        'unlock-autumn-theatre',
        'landmark',
        'Acorn Moonstage',
        '🎭',
        'A permanent evening stage with rotating resident performances.',
      ),
    },
    {
      id: 'autumn-mapmakers-canopy',
      biome: 'autumn',
      name: 'Mapmakers’ Canopy',
      icon: '🗺️',
      approach: 'Exploration & archives',
      detail:
        'Suspended studios chart every district from one windproof canopy deck.',
      cost: cost('lore', 20, 'stone', 10),
      pieces: [
        'Four tree-safe collars',
        'Suspension bridge',
        'Survey balcony',
        'Atlas cabinets',
        'Windproof ink desk',
        'Compass rose floor',
        'Rain hood',
        'Cartographer lantern',
      ],
      reward: reward(
        'unlock-autumn-cloak',
        'outfit',
        'Copperleaf Map Cloak',
        '🧥',
        'A leaf-lined explorer cloak earned from the canopy guild.',
      ),
    },
  ],
  coastal: [
    {
      id: 'coastal-tidepool-market',
      biome: 'coastal',
      name: 'Tidepool Market',
      icon: '🦀',
      approach: 'Trade & shoreline life',
      detail:
        'Stalls follow the tide line while leaving every living pool connected.',
      cost: cost('timber', 18, 'provisions', 14),
      pieces: [
        'Raised market deck',
        'Crab-safe channels',
        'Shellfish stall',
        'Net-mending table',
        'Salt herb boxes',
        'Canvas awnings',
        'Tide clock',
        'Otter wash step',
      ],
      reward: reward(
        'unlock-coastal-tideclock',
        'landmark',
        'Harbor Tide Clock',
        '🕰️',
        'A mechanical tide clock that changes with the living shoreline.',
      ),
    },
    {
      id: 'coastal-boatlighters-row',
      biome: 'coastal',
      name: 'Boatlighters’ Row',
      icon: '⛵',
      approach: 'Boats & workshops',
      detail:
        'A row of narrow sheds shapes skiffs, sails, and lanterns by hand.',
      cost: cost('timber', 22, 'stone', 10),
      pieces: [
        'Slipway stones',
        'Keel jig',
        'Skiff ribs',
        'Sail loft',
        'Ropewalk',
        'Paint shed',
        'Launch rollers',
        'Blue harbor pennant',
      ],
      reward: reward(
        'unlock-coastal-skiff',
        'route',
        'Bluebell Skiff',
        '⛵',
        'A small permanent harbor boat for neighborhood crossings.',
      ),
    },
    {
      id: 'coastal-stormwatch',
      biome: 'coastal',
      name: 'Stormwatch Crescent',
      icon: '🌩️',
      approach: 'Weather & rescue',
      detail:
        'Curved houses shelter a rescue station and a rooftop weather room.',
      cost: cost('stone', 18, 'lore', 12),
      pieces: [
        'Sea-wall curve',
        'Rescue boathouse',
        'Signal mast',
        'Weather instruments',
        'Storm pantry',
        'Rooftop lookout',
        'Fog bell',
        'Red rescue lantern',
      ],
      reward: reward(
        'unlock-coastal-coat',
        'outfit',
        'Stormwatch Oilskin',
        '🧥',
        'A bright weather coat worn by Tideglass rescuers.',
      ),
    },
  ],
  moonlit: [
    {
      id: 'moonlit-mothgarden',
      biome: 'moonlit',
      name: 'Mothgarden Ward',
      icon: '🦋',
      approach: 'Night ecology',
      detail:
        'Moonflowers, soft lamps, and dark paths protect the hollow’s star moths.',
      cost: cost('glow', 12, 'provisions', 14),
      pieces: [
        'Dark-sky path',
        'Moonflower beds',
        'Moth shelter wall',
        'Nectar basin',
        'Low amber lamps',
        'Night gardener hut',
        'Wing-pattern gate',
        'Silent observation bench',
      ],
      reward: reward(
        'unlock-moonlit-mothlamp',
        'decoration',
        'Star-Moth Lamp',
        '🦋',
        'A low warm lamp that attracts harmless star moths after dusk.',
      ),
    },
    {
      id: 'moonlit-dreamers-steps',
      biome: 'moonlit',
      name: 'Dreamers’ Steps',
      icon: '🌙',
      approach: 'Homes & reflection',
      detail:
        'Small sleeping houses climb toward a quiet communal moon terrace.',
      cost: cost('stone', 14, 'glow', 12),
      pieces: [
        'Silver step path',
        'First dream house',
        'Second dream house',
        'Shared blanket loft',
        'Moon-mirror basin',
        'Whisper chimney',
        'Cloud rail',
        'Crescent terrace bell',
      ],
      reward: reward(
        'unlock-moonlit-hood',
        'outfit',
        'Hollow Night Hood',
        '🌙',
        'A deep-blue hood stitched with a changing crescent.',
      ),
    },
    {
      id: 'moonlit-orrery-yard',
      biome: 'moonlit',
      name: 'Orrery Yard',
      icon: '🪐',
      approach: 'Astronomy & mechanisms',
      detail:
        'Open-air instrument makers assemble a moving model of the local sky.',
      cost: cost('lore', 18, 'stone', 14),
      pieces: [
        'Level star plinth',
        'Brass central spindle',
        'First orbit ring',
        'Second orbit ring',
        'Moon carriage',
        'Comet counterweight',
        'Observation rail',
        'Hand-crank canopy',
      ],
      reward: reward(
        'unlock-moonlit-orrery',
        'landmark',
        'Walking Orrery',
        '🪐',
        'A permanent hand-powered model whose shadows track the sky.',
      ),
    },
  ],
  coral: [
    {
      id: 'coral-seagrass-village',
      biome: 'coral',
      name: 'Seagrass Village',
      icon: '🌾',
      approach: 'Habitat & homes',
      detail:
        'Buoyant homes sway above restored seagrass without touching the nursery floor.',
      cost: cost('provisions', 18, 'glow', 10),
      pieces: [
        'Nursery boundary buoys',
        'Seagrass transplant rows',
        'First float home',
        'Second float home',
        'Bubble walkway',
        'Fish shelter baskets',
        'Tide nursery desk',
        'Kelp ribbon arch',
      ],
      reward: reward(
        'unlock-coral-nursery',
        'landmark',
        'Lanternfish Nursery',
        '🐠',
        'A permanent nursery where young reef creatures gather.',
      ),
    },
    {
      id: 'coral-shellwright-docks',
      biome: 'coral',
      name: 'Shellwright Docks',
      icon: '🐚',
      approach: 'Craft & travel',
      detail:
        'Shell-safe workshops shape gliders, diving bells, and current sails.',
      cost: cost('stone', 14, 'timber', 18),
      pieces: [
        'Coral-safe dock feet',
        'Shell shaping bench',
        'Current-sail loom',
        'Diving bell frame',
        'Air hose reel',
        'Manta saddle stand',
        'Pearl signal line',
        'Launching bubble gate',
      ],
      reward: reward(
        'unlock-coral-helmet',
        'outfit',
        'Pearlwake Bubble Helm',
        '🫧',
        'A glassy explorer helm used around the reef observatory.',
      ),
    },
    {
      id: 'coral-current-library',
      biome: 'coral',
      name: 'Current Library',
      icon: '📚',
      approach: 'Lore & ocean science',
      detail:
        'Waterproof scroll rooms translate current, whale song, and reef growth.',
      cost: cost('lore', 20, 'glow', 8),
      pieces: [
        'Dry archive bell',
        'Tide-script shelves',
        'Whale-song horn',
        'Current map table',
        'Specimen window',
        'Translation alcove',
        'Pressure door',
        'Blue reading lamp',
      ],
      reward: reward(
        'unlock-coral-conch',
        'tool',
        'Listening Conch',
        '🐚',
        'A tuned conch that reveals quiet reef soundscapes.',
      ),
    },
  ],
  volcanic: [
    {
      id: 'volcanic-glassblowers-ring',
      biome: 'volcanic',
      name: 'Glassblowers’ Ring',
      icon: '🏺',
      approach: 'Craft & cooled lava',
      detail:
        'A circular workshop turns safe residual heat into colored town glass.',
      cost: cost('stone', 22, 'glow', 8),
      pieces: [
        'Basalt cooling floor',
        'Heat channel gate',
        'Annealing oven',
        'Blowing bench',
        'Color-sand bins',
        'Glass garden wall',
        'Cooling fountain',
        'Prismatic chimney cap',
      ],
      reward: reward(
        'unlock-volcanic-lantern',
        'decoration',
        'Emberglass Lantern',
        '🏮',
        'A many-colored lantern made with safely cooled volcanic glass.',
      ),
    },
    {
      id: 'volcanic-ashgarden',
      biome: 'volcanic',
      name: 'Ashgarden Terraces',
      icon: '🌱',
      approach: 'Regrowth & food',
      detail:
        'Mineral-rich terraces cool into orchards, kitchens, and shaded rest places.',
      cost: cost('provisions', 20, 'stone', 16),
      pieces: [
        'Temperature survey posts',
        'Cooling-water trench',
        'First soil terrace',
        'Second soil terrace',
        'Fig-tree row',
        'Shade pergola',
        'Community oven',
        'Green terrace flag',
      ],
      reward: reward(
        'unlock-volcanic-fig',
        'landmark',
        'First Ember Fig',
        '🌳',
        'A permanent fruit tree marking patient regrowth in Cinderheart.',
      ),
    },
    {
      id: 'volcanic-forgebridge',
      biome: 'volcanic',
      name: 'Forgebridge Quarter',
      icon: '🔨',
      approach: 'Masonry & crossings',
      detail:
        'A workshop street spans a cooled ravine on a heat-shielded bridge.',
      cost: cost('stone', 24, 'timber', 12),
      pieces: [
        'Ravine anchor survey',
        'West basalt pier',
        'East basalt pier',
        'Heat shield plates',
        'Bridge arch',
        'Forge workshop',
        'Quench cistern',
        'Hammer-sign gantry',
      ],
      reward: reward(
        'unlock-volcanic-hammer',
        'tool',
        'Cinderheart Detail Hammer',
        '🔨',
        'A balanced masonry hammer stamped with the bridge mark.',
      ),
    },
  ],
  desert: [
    {
      id: 'desert-nightmarket',
      biome: 'desert',
      name: 'Moonshade Night Market',
      icon: '🏮',
      approach: 'Trade & cool evenings',
      detail:
        'Foldaway stalls open after sunset beneath a broad woven shade street.',
      cost: cost('timber', 16, 'provisions', 16),
      pieces: [
        'Stone market markers',
        'Shade mast row',
        'Woven roof panels',
        'Spice stall',
        'Water counter',
        'Foldaway tea tables',
        'Star lantern line',
        'Night-market clock',
      ],
      reward: reward(
        'unlock-desert-sash',
        'outfit',
        'Moonshade Market Sash',
        '🧣',
        'A cooling indigo sash worn by Sundial night merchants.',
      ),
    },
    {
      id: 'desert-windcatcher-court',
      biome: 'desert',
      name: 'Windcatcher Court',
      icon: '🌬️',
      approach: 'Homes & passive cooling',
      detail: 'Courtyard homes use tall wind towers and shaded water channels.',
      cost: cost('stone', 20, 'lore', 10),
      pieces: [
        'Sunken court',
        'North wind tower',
        'South wind tower',
        'Cooling channel',
        'Three shaded doorways',
        'Roof sleeping deck',
        'Date-palm screen',
        'Courtyard fountain',
      ],
      reward: reward(
        'unlock-desert-windcourt',
        'landmark',
        'Singing Wind Court',
        '🌬️',
        'A permanent courtyard whose towers make soft chords.',
      ),
    },
    {
      id: 'desert-starcaravanserai',
      biome: 'desert',
      name: 'Star Caravanserai',
      icon: '🐪',
      approach: 'Travel & astronomy',
      detail:
        'A protected traveler’s court aligns its gates with seasonal stars.',
      cost: cost('stone', 18, 'lore', 16),
      pieces: [
        'East traveler gate',
        'West traveler gate',
        'Camel-water trough',
        'Map room',
        'Rooftop star deck',
        'Guest alcoves',
        'Supply vault',
        'Constellation door studs',
      ],
      reward: reward(
        'unlock-desert-astrolabe',
        'tool',
        'Sundial Astrolabe',
        '🧭',
        'A brass travel instrument calibrated to the Expanse.',
      ),
    },
  ],
  marsh: [
    {
      id: 'marsh-reedmusic-row',
      biome: 'marsh',
      name: 'Reedmusic Row',
      icon: '🎵',
      approach: 'Music & gathering',
      detail:
        'Instrument makers tune wind, frogs, and dripping water into a neighborhood.',
      cost: cost('timber', 16, 'glow', 10),
      pieces: [
        'Raised sound deck',
        'Reed-flute bench',
        'Rain-drum roof',
        'Frog-safe chorus pools',
        'String workshop',
        'Listening bridge',
        'Firefly screen',
        'Evening conductor lamp',
      ],
      reward: reward(
        'unlock-marsh-flute',
        'tool',
        'Glowfen Reed Flute',
        '🪈',
        'A playable flute with notes borrowed from the wetland choir.',
      ),
    },
    {
      id: 'marsh-heron-hospital',
      biome: 'marsh',
      name: 'Heron’s Rest',
      icon: '🪶',
      approach: 'Wildlife & care',
      detail:
        'A floating care station shelters injured birds without closing waterways.',
      cost: cost('provisions', 20, 'timber', 14),
      pieces: [
        'Quiet-water boundary',
        'Floating clinic deck',
        'Warm recovery hut',
        'Fish pantry',
        'Wing exercise rail',
        'Observation blind',
        'Release platform',
        'White feather weather-vane',
      ],
      reward: reward(
        'unlock-marsh-heron',
        'landmark',
        'Heron Release Platform',
        '🪶',
        'A permanent sanctuary platform visited by migrating birds.',
      ),
    },
    {
      id: 'marsh-lanternroot-labs',
      biome: 'marsh',
      name: 'Lanternroot Labs',
      icon: '🔬',
      approach: 'Wetland science',
      detail:
        'Tiny field labs study clean water, glowing fungi, and peat restoration.',
      cost: cost('lore', 18, 'stone', 12),
      pieces: [
        'Water-test dock',
        'Peat sample room',
        'Fungi darkroom',
        'Microscope desk',
        'Root observation window',
        'Clean boot porch',
        'Specimen lift',
        'Green signal lamp',
      ],
      reward: reward(
        'unlock-marsh-fieldkit',
        'tool',
        'Lanternroot Field Kit',
        '🔬',
        'A wetland science kit for identifying tiny discoveries.',
      ),
    },
  ],
  crystal: [
    {
      id: 'crystal-resonance-garden',
      biome: 'crystal',
      name: 'Resonance Garden',
      icon: '🎶',
      approach: 'Sound & crystals',
      detail:
        'Tuned paths let visitors play the frontier softly without harming its spires.',
      cost: cost('glow', 14, 'stone', 16),
      pieces: [
        'Silent foundation pads',
        'Low crystal chime',
        'High crystal chime',
        'Echo wall',
        'Resonance stepping path',
        'Listening arbor',
        'Dampening curtains',
        'Conductor prism',
      ],
      reward: reward(
        'unlock-crystal-chimes',
        'landmark',
        'Prismfall Chime Garden',
        '🎶',
        'A permanent musical garden with changing weather harmonies.',
      ),
    },
    {
      id: 'crystal-gravity-terrace',
      biome: 'crystal',
      name: 'Gravity Terrace',
      icon: '🪐',
      approach: 'Play & strange physics',
      detail:
        'Anchored gardens make safe use of the frontier’s gentle gravity eddies.',
      cost: cost('stone', 18, 'lore', 14),
      pieces: [
        'Gravity survey flags',
        'Anchor rail',
        'Floating soil beds',
        'Tethered fruit trees',
        'Low-gravity steps',
        'Drift-ball court',
        'Safety net canopy',
        'Upward fountain',
      ],
      reward: reward(
        'unlock-crystal-boots',
        'outfit',
        'Anchorstep Boots',
        '🥾',
        'Weighted explorer boots for safe movement near gravity gardens.',
      ),
    },
    {
      id: 'crystal-lightwright-arcade',
      biome: 'crystal',
      name: 'Lightwright Arcade',
      icon: '🌈',
      approach: 'Optics & craft',
      detail:
        'Lens makers turn split sunlight into signs, tools, and public art.',
      cost: cost('lore', 18, 'glow', 12),
      pieces: [
        'Shaded optics bench',
        'Lens-grinding wheel',
        'Mirror gallery',
        'Rainbow signworks',
        'Sun-tracking roof',
        'Dark calibration room',
        'Public light mural',
        'Arcade prism clock',
      ],
      reward: reward(
        'unlock-crystal-lens',
        'tool',
        'Pocket Spectrum Lens',
        '🔍',
        'A tiny lens that reveals hidden color marks in expedition clues.',
      ),
    },
  ],
};

export const ALL_TOWN_BLUEPRINTS = Object.values(TOWN_BLUEPRINTS).flat();

export const CONTINENTAL_WORKS: readonly ContinentalWorkDefinition[] = [
  {
    id: 'works-greenway',
    name: 'Mossline Greenway',
    icon: '🚂',
    detail:
      'A slow rail-and-footpath link joins Mosswick’s gardens to Copperleaf’s libraries.',
    biomes: ['meadow', 'autumn'],
    requiresCompletedBlueprints: 1,
    cost: cost('timber', 28, 'stone', 18),
    pieces: [
      'Meadow survey stakes',
      'River abutment',
      'Willow bridge span',
      'First rail bed',
      'Hedgerow halt',
      'Forest rail bed',
      'Root-safe trestle',
      'Copperleaf platform',
      'Signal lanterns',
      'Opening timetable',
    ],
    reward: reward(
      'unlock-route-greenway',
      'route',
      'Mossline Greenway',
      '🚂',
      'Unlocks the finished meadow-to-library greenway in the continental record.',
    ),
  },
  {
    id: 'works-manta-ferry',
    name: 'Manta Ferry Circuit',
    icon: '🪁',
    detail:
      'Tideglass and Pearlwake coordinate a surface-to-reef ferry with protected wildlife lanes.',
    biomes: ['coastal', 'coral'],
    requiresCompletedBlueprints: 2,
    prerequisiteId: 'works-greenway',
    cost: cost('timber', 26, 'provisions', 24),
    pieces: [
      'Harbor ticket hut',
      'Weather mast',
      'Surface boarding float',
      'Reef-safe moorings',
      'Current marker one',
      'Current marker two',
      'Manta shelter',
      'Glass-bottom cabin',
      'Pearlwake bubble dock',
      'Rescue cache',
      'Blue route pennants',
    ],
    reward: reward(
      'unlock-route-manta',
      'route',
      'Manta Ferry Circuit',
      '🪁',
      'Unlocks a finished protected ferry circuit between coast and reef.',
    ),
  },
  {
    id: 'works-skyline-lift',
    name: 'Skyline Funicular',
    icon: '🚡',
    detail:
      'A moonlit valley station and an alpine ridge house share a counterweighted lift.',
    biomes: ['moonlit', 'alpine'],
    requiresCompletedBlueprints: 3,
    prerequisiteId: 'works-manta-ferry',
    cost: cost('stone', 32, 'lore', 22),
    pieces: [
      'Hollow survey lamp',
      'Lower station',
      'Valley cable anchor',
      'First support tower',
      'Passing loop',
      'Second support tower',
      'Ridge cable anchor',
      'Counterweight room',
      'Two passenger cars',
      'Upper weather porch',
      'Night signal system',
    ],
    reward: reward(
      'unlock-route-skyline',
      'route',
      'Skyline Funicular',
      '🚡',
      'Unlocks the completed lift between Starfall and Cloudstep.',
    ),
  },
  {
    id: 'works-ember-aqueduct',
    name: 'Emberwind Aqueduct',
    icon: '🏛️',
    detail:
      'A covered water route connects Sundial cisterns to Cinderheart’s cooling gardens.',
    biomes: ['desert', 'volcanic'],
    requiresCompletedBlueprints: 5,
    prerequisiteId: 'works-skyline-lift',
    cost: cost('stone', 38, 'provisions', 26),
    pieces: [
      'Desert source gate',
      'First shaded channel',
      'Dune inspection stair',
      'Windblown crossing',
      'Second shaded channel',
      'Ash filter house',
      'Basalt pressure bridge',
      'Cooling reservoir',
      'Garden distribution gate',
      'Maintenance walk',
      'Waterkeeper bell',
      'Opening spillway',
    ],
    reward: reward(
      'unlock-route-aqueduct',
      'route',
      'Emberwind Aqueduct',
      '🏛️',
      'Unlocks the completed life-giving route across desert and caldera.',
    ),
  },
  {
    id: 'works-prism-causeway',
    name: 'Prismfen Causeway',
    icon: '🌉',
    detail:
      'A low-impact boardwalk threads Glowfen’s open water toward Prismfall’s stable stone.',
    biomes: ['marsh', 'crystal'],
    requiresCompletedBlueprints: 7,
    prerequisiteId: 'works-ember-aqueduct',
    cost: cost('timber', 34, 'glow', 24),
    pieces: [
      'Wetland route ribbons',
      'Floating start deck',
      'Reed-channel bridge',
      'Frog passage',
      'Deep-water pontoon',
      'Fog refuge',
      'Crystal transition joint',
      'Resonance-damped span',
      'Frontier overlook',
      'Guide-light prisms',
      'Wildlife gates',
      'Final map stone',
    ],
    reward: reward(
      'unlock-route-prismfen',
      'route',
      'Prismfen Causeway',
      '🌉',
      'Completes the continent-spanning network with a marsh-to-frontier route.',
    ),
  },
] as const;

export const TOWN_COMMISSIONS: readonly TownCommissionDefinition[] = [
  {
    id: 'commission-mara-field-atlas',
    residentId: 'meadow-mara',
    biome: 'meadow',
    title: 'Mara’s Pocket Field Atlas',
    detail:
      'Complete two meadow sessions while Mara redraws the flood-safe footpaths.',
    kind: 'sessions',
    target: 2,
    reward: cost('lore', 10, 'provisions', 6),
    unlock: reward(
      'unlock-atlas-ribbon',
      'tool',
      'Mara’s Map Ribbon',
      '🎗️',
      'Marks explored routes and future expedition clues.',
    ),
  },
  {
    id: 'commission-oren-cairn-kit',
    residentId: 'alpine-oren',
    biome: 'alpine',
    title: 'Oren’s Safe Cairn Kit',
    detail:
      'Focus for 50 minutes in Cloudstep to prepare numbered trail stones.',
    kind: 'minutes',
    target: 50,
    reward: cost('stone', 12, 'lore', 5),
    unlock: reward(
      'unlock-cairn-kit',
      'tool',
      'Numbered Cairn Kit',
      '🪨',
      'A trail-safety tool from Cloudstep’s mason.',
    ),
  },
  {
    id: 'commission-ada-travel-shelf',
    residentId: 'autumn-ada',
    biome: 'autumn',
    title: 'Ada’s Traveling Shelf',
    detail:
      'Finish one neighborhood blueprint so Ada can catalogue its first stories.',
    kind: 'blueprint',
    target: 1,
    reward: cost('lore', 14, 'timber', 6),
    unlock: reward(
      'unlock-travel-shelf',
      'decoration',
      'Traveling Book Shelf',
      '📚',
      'A portable shelf stocked by Copperleaf residents.',
    ),
  },
  {
    id: 'commission-ivo-rescue-flags',
    residentId: 'coastal-ivo',
    biome: 'coastal',
    title: 'Ivo’s Rescue Flag Set',
    detail:
      'Complete two coastal focus sessions to stitch a full harbor signal set.',
    kind: 'sessions',
    target: 2,
    reward: cost('provisions', 12, 'timber', 6),
    unlock: reward(
      'unlock-rescue-flags',
      'decoration',
      'Harbor Rescue Flags',
      '🚩',
      'Working signal flags for Tideglass weather changes.',
    ),
  },
  {
    id: 'commission-noa-shadow-chart',
    residentId: 'moonlit-noa',
    biome: 'moonlit',
    title: 'Noa’s Moving Shadow Chart',
    detail:
      'Focus for 45 minutes while Noa records the moonwell’s changing light.',
    kind: 'minutes',
    target: 45,
    reward: cost('lore', 12, 'glow', 5),
    unlock: reward(
      'unlock-shadow-chart',
      'tool',
      'Moving Shadow Chart',
      '🌒',
      'A layered chart that changes under moonlight.',
    ),
  },
  {
    id: 'commission-kai-current-charms',
    residentId: 'coral-kai',
    biome: 'coral',
    title: 'Kai’s Current Charms',
    detail: 'Complete two reef sessions to map safe current changes.',
    kind: 'sessions',
    target: 2,
    reward: cost('provisions', 10, 'glow', 6),
    unlock: reward(
      'unlock-current-charms',
      'outfit',
      'Current-Guide Charms',
      '🪸',
      'Small shell markers worn by Pearlwake guides.',
    ),
  },
  {
    id: 'commission-runa-cooling-tongs',
    residentId: 'volcanic-runa',
    biome: 'volcanic',
    title: 'Runa’s Cooling Tongs',
    detail:
      'Finish a Cinderheart neighborhood so Runa can test every new stone joint.',
    kind: 'blueprint',
    target: 1,
    reward: cost('stone', 14, 'glow', 4),
    unlock: reward(
      'unlock-cooling-tongs',
      'tool',
      'Emberglass Tongs',
      '🗜️',
      'Heat-safe detail tongs from the caldera workshops.',
    ),
  },
  {
    id: 'commission-zahra-water-ledger',
    residentId: 'desert-zahra',
    biome: 'desert',
    title: 'Zahra’s Water Ledger',
    detail:
      'Focus for 50 desert minutes to audit every cistern and garden line.',
    kind: 'minutes',
    target: 50,
    reward: cost('provisions', 14, 'lore', 6),
    unlock: reward(
      'unlock-water-ledger',
      'tool',
      'Blue Water Ledger',
      '📘',
      'A precise record of Sundial’s shared water system.',
    ),
  },
  {
    id: 'commission-fen-choir-lantern',
    residentId: 'marsh-fen',
    biome: 'marsh',
    title: 'Fen’s Choir Lantern',
    detail:
      'Complete two Glowfen sessions while Fen tunes the evening chorus route.',
    kind: 'sessions',
    target: 2,
    reward: cost('glow', 8, 'timber', 8),
    unlock: reward(
      'unlock-choir-lantern',
      'decoration',
      'Bog-Choir Lantern',
      '🏮',
      'A lantern that pulses gently with the marsh chorus.',
    ),
  },
  {
    id: 'commission-io-spectrum-badge',
    residentId: 'crystal-io',
    biome: 'crystal',
    title: 'Io’s Spectrum Badge',
    detail:
      'Finish a Prismfall neighborhood to calibrate the frontier color scale.',
    kind: 'blueprint',
    target: 1,
    reward: cost('lore', 12, 'glow', 6),
    unlock: reward(
      'unlock-spectrum-badge',
      'title',
      'Prismfall Lightwright',
      '🌈',
      'A permanent Lightwright title and spectrum badge.',
    ),
  },
] as const;

export const TOWN_HOTSPOTS: readonly TownHotspotDefinition[] = [
  {
    id: 'hotspot-meadow-bakehouse',
    biome: 'meadow',
    name: 'Bakehouse Hearth',
    icon: '🥖',
    location: 'Inside Hearth Hall',
    action: 'Light the bread oven',
    result: 'Warm windowlight and the smell of oat loaves fill the lower lane.',
    unlockStage: 2,
    firstReward: { resource: 'provisions', amount: 3 },
  },
  {
    id: 'hotspot-meadow-survey',
    biome: 'meadow',
    name: 'River Survey Table',
    icon: '🗺️',
    location: 'Blue-shutter map room',
    action: 'Unroll the flood map',
    result: 'Tiny ink marks reveal a fox-safe shortcut beside the river.',
    unlockStage: 1,
    firstReward: { resource: 'lore', amount: 2 },
  },
  {
    id: 'hotspot-alpine-telescope',
    biome: 'alpine',
    name: 'Summit Telescope',
    icon: '🔭',
    location: 'Observatory dome',
    action: 'Turn the brass wheel',
    result: 'The dome opens and the telescope settles on a cold blue star.',
    unlockStage: 4,
    firstReward: { resource: 'lore', amount: 3 },
  },
  {
    id: 'hotspot-alpine-stove',
    biome: 'alpine',
    name: 'Lodge Stove',
    icon: '🔥',
    location: 'Expedition lodge',
    action: 'Add one cedar split',
    result: 'Boots begin to dry while Tuck’s soup starts to simmer.',
    unlockStage: 3,
    firstReward: { resource: 'provisions', amount: 3 },
  },
  {
    id: 'hotspot-autumn-ladder',
    biome: 'autumn',
    name: 'Rolling Library Ladder',
    icon: '🪜',
    location: 'Hollow-tree vault',
    action: 'Roll to the hidden shelf',
    result: 'A repaired field journal waits behind the atlas folios.',
    unlockStage: 2,
    firstReward: { resource: 'lore', amount: 3 },
  },
  {
    id: 'hotspot-autumn-puppet',
    biome: 'autumn',
    name: 'Puppet Stage Lever',
    icon: '🎭',
    location: 'Harvest court',
    action: 'Raise the leaf curtain',
    result: 'A six-second acorn-knight performance begins for passing mice.',
    unlockStage: 4,
    firstReward: { resource: 'glow', amount: 2 },
  },
  {
    id: 'hotspot-coastal-lantern',
    biome: 'coastal',
    name: 'Lighthouse Reflector',
    icon: '💡',
    location: 'Lantern room',
    action: 'Wind the turning lens',
    result: 'A clean beam sweeps the cove and every buoy answers once.',
    unlockStage: 4,
    firstReward: { resource: 'glow', amount: 2 },
  },
  {
    id: 'hotspot-coastal-shutters',
    biome: 'coastal',
    name: 'Harbor Storm Shutters',
    icon: '🪟',
    location: 'Harbor House balcony',
    action: 'Open the sea shutters',
    result: 'Salt air rolls through the chart room and lifts the map corners.',
    unlockStage: 3,
    firstReward: { resource: 'lore', amount: 2 },
  },
  {
    id: 'hotspot-moonlit-armillary',
    biome: 'moonlit',
    name: 'Moonwell Armillary',
    icon: '🌌',
    location: 'Starhouse roof',
    action: 'Align the silver rings',
    result:
      'Three orbit lines meet and the moonwell answers with a soft chord.',
    unlockStage: 3,
    firstReward: { resource: 'glow', amount: 3 },
  },
  {
    id: 'hotspot-moonlit-fungi',
    biome: 'moonlit',
    name: 'Listening Fungi',
    icon: '🍄',
    location: 'Moonwell grotto',
    action: 'Tap the smallest cap',
    result: 'A ring of mushrooms repeats the rhythm in descending notes.',
    unlockStage: 1,
    firstReward: { resource: 'lore', amount: 2 },
  },
  {
    id: 'hotspot-coral-observatory',
    biome: 'coral',
    name: 'Reef Observatory Dial',
    icon: '🐠',
    location: 'Shell observatory',
    action: 'Rotate the current dial',
    result: 'The glass floor highlights a passing school of lanternfish.',
    unlockStage: 3,
    firstReward: { resource: 'lore', amount: 3 },
  },
  {
    id: 'hotspot-coral-bubblelift',
    biome: 'coral',
    name: 'Bubble Lift',
    icon: '🫧',
    location: 'Pearl tower',
    action: 'Pull the kelp cord',
    result: 'A chair-sized bubble carries you gently to the upper gallery.',
    unlockStage: 4,
    firstReward: { resource: 'glow', amount: 2 },
  },
  {
    id: 'hotspot-volcanic-forgebell',
    biome: 'volcanic',
    name: 'Forge Shift Bell',
    icon: '🔔',
    location: 'Basalt workshop',
    action: 'Ring the cooled iron bell',
    result:
      'Hammers pause, then answer in a perfectly timed three-beat rhythm.',
    unlockStage: 2,
    firstReward: { resource: 'stone', amount: 3 },
  },
  {
    id: 'hotspot-volcanic-flowgate',
    biome: 'volcanic',
    name: 'Cooling Flow Gate',
    icon: '🚰',
    location: 'Terrace channel room',
    action: 'Ease open the blue valve',
    result: 'Water traces a safe silver path across the warm garden stones.',
    unlockStage: 3,
    firstReward: { resource: 'provisions', amount: 3 },
  },
  {
    id: 'hotspot-desert-roof',
    biome: 'desert',
    name: 'Star Archive Roof',
    icon: '✨',
    location: 'Upper archive',
    action: 'Open the constellation screen',
    result: 'Pinned light maps the season’s route across the floor.',
    unlockStage: 3,
    firstReward: { resource: 'lore', amount: 3 },
  },
  {
    id: 'hotspot-desert-windtower',
    biome: 'desert',
    name: 'Windcatcher Louvers',
    icon: '🌬️',
    location: 'Courtyard tower',
    action: 'Turn the cedar handle',
    result: 'Cool air spills down into the reading room without a machine.',
    unlockStage: 2,
    firstReward: { resource: 'provisions', amount: 2 },
  },
  {
    id: 'hotspot-marsh-chapel',
    biome: 'marsh',
    name: 'Reed Chapel Pipes',
    icon: '🎵',
    location: 'Open-water chapel',
    action: 'Press the rain bellows',
    result: 'Reed pipes trade a short melody with the nearest frogs.',
    unlockStage: 3,
    firstReward: { resource: 'glow', amount: 2 },
  },
  {
    id: 'hotspot-marsh-waterwheel',
    biome: 'marsh',
    name: 'Clean-Water Wheel',
    icon: '💧',
    location: 'Boardwalk filter house',
    action: 'Clear the leaf gate',
    result: 'The small wheel turns again and clear water threads the roots.',
    unlockStage: 2,
    firstReward: { resource: 'provisions', amount: 3 },
  },
  {
    id: 'hotspot-crystal-gravity',
    biome: 'crystal',
    name: 'Gravity Garden Anchor',
    icon: '🪐',
    location: 'Floating garden',
    action: 'Release one safety notch',
    result: 'Three flower beds rise a handspan and orbit their anchor slowly.',
    unlockStage: 3,
    firstReward: { resource: 'glow', amount: 3 },
  },
  {
    id: 'hotspot-crystal-prism',
    biome: 'crystal',
    name: 'Great Prism Shutter',
    icon: '🌈',
    location: 'Lightwright hall',
    action: 'Open the noon shutter',
    result: 'A careful rainbow crosses every workshop door in sequence.',
    unlockStage: 2,
    firstReward: { resource: 'lore', amount: 3 },
  },
] as const;

export const TOWN_EXPEDITIONS: readonly TownExpeditionDefinition[] = [
  {
    id: 'expedition-meadow-kingfisher',
    biome: 'meadow',
    name: 'Kingfisher Bend',
    icon: '🐦',
    detail: 'Follow Mara’s three-piece river map beyond the willow path.',
    unlockStage: 1,
    supplyCost: 5,
    steps: [
      {
        title: 'Waxed river fragment',
        detail: 'A blue feather marks the first bend.',
      },
      {
        title: 'Flood-stone rubbing',
        detail: 'Old water lines reveal a dry ledge.',
      },
      {
        title: 'Willow compass mark',
        detail: 'The final mark points beneath two leaning willows.',
      },
    ],
    reward: reward(
      'landmark-kingfisher-bend',
      'landmark',
      'Kingfisher Lookout',
      '🐦',
      'A tiny permanent riverside hide appears beyond Mosswick.',
    ),
  },
  {
    id: 'expedition-alpine-echo',
    biome: 'alpine',
    name: 'The Thirteenth Echo',
    icon: '📣',
    detail: 'Trace a lost survey route by counting its returning echoes.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Ridge whistle note',
        detail: 'A route note records twelve ordinary echoes.',
      },
      {
        title: 'Blue-ice marker',
        detail: 'A frozen marker points toward a hidden cleft.',
      },
      {
        title: 'Thirteenth echo',
        detail: 'One echo returns from behind the mapped ridge.',
      },
    ],
    reward: reward(
      'landmark-thirteenth-echo',
      'landmark',
      'Echo Cleft Shrine',
      '🔔',
      'A small tuned shrine appears in a sheltered alpine cleft.',
    ),
  },
  {
    id: 'expedition-autumn-foxglove',
    biome: 'autumn',
    name: 'Foxglove Footnotes',
    icon: '🦊',
    detail: 'Reassemble Ada’s margin notes along a forgotten root trail.',
    unlockStage: 1,
    supplyCost: 5,
    steps: [
      {
        title: 'Pressed-leaf index',
        detail: 'A numbered leaf matches a path marker.',
      },
      {
        title: 'Root-library footnote',
        detail: 'A penciled note describes a door no longer shown.',
      },
      {
        title: 'Foxglove bookmark',
        detail: 'A flowered ribbon completes the trail key.',
      },
    ],
    reward: reward(
      'landmark-foxglove-nook',
      'landmark',
      'Foxglove Reading Nook',
      '📖',
      'A secret permanent reading nook appears between old roots.',
    ),
  },
  {
    id: 'expedition-coastal-whalebell',
    biome: 'coastal',
    name: 'The Sunken Whale Bell',
    icon: '🐋',
    detail: 'Match three tide fragments to a bell heard only at low water.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Low-tide timetable',
        detail: 'A hand mark circles the quietest tide.',
      },
      {
        title: 'Kelp-line bearing',
        detail: 'Green knots point past the safe cove.',
      },
      {
        title: 'Bell-metal rubbing',
        detail: 'The final rubbing identifies the submerged arch.',
      },
    ],
    reward: reward(
      'landmark-whale-bell',
      'landmark',
      'Whale Bell Arch',
      '🔔',
      'A small tide-washed bell arch permanently appears offshore.',
    ),
  },
  {
    id: 'expedition-moonlit-comet',
    biome: 'moonlit',
    name: 'Cometseed Trail',
    icon: '☄️',
    detail:
      'Follow three fallen sparks through the darkest part of the hollow.',
    unlockStage: 1,
    supplyCost: 5,
    steps: [
      {
        title: 'Silver scorch mark',
        detail: 'A cold mark glows beside the moonwell.',
      },
      {
        title: 'Moth-wing bearing',
        detail: 'Star moths repeat the comet’s direction.',
      },
      {
        title: 'Cometseed shell',
        detail: 'A tiny shell hums at the trail’s end.',
      },
    ],
    reward: reward(
      'landmark-cometseed-grove',
      'landmark',
      'Cometseed Grove',
      '☄️',
      'A permanent grove of faintly glowing seed-pods appears in Starfall.',
    ),
  },
  {
    id: 'expedition-coral-song',
    biome: 'coral',
    name: 'The Sleeping Reef Song',
    icon: '🎼',
    detail: 'Collect three waterproof score strips carried by the current.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Whale-song bar',
        detail: 'A low musical phrase is etched into shell.',
      },
      {
        title: 'Current harmony',
        detail: 'Bubble marks supply the missing notes.',
      },
      {
        title: 'Manta refrain',
        detail: 'A lantern manta completes the returning melody.',
      },
    ],
    reward: reward(
      'landmark-singing-coral',
      'landmark',
      'Singing Coral Arch',
      '🎶',
      'A gentle permanent coral arch sings when currents pass.',
    ),
  },
  {
    id: 'expedition-volcanic-emberflower',
    biome: 'volcanic',
    name: 'Emberflower Traverse',
    icon: '🌺',
    detail:
      'Use three cooling maps to find a flower growing beyond the glass field.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Heat-safe route card',
        detail: 'Blue ink marks cooled basalt.',
      },
      {
        title: 'Glass-field reflection',
        detail: 'A reflected notch reveals the second turn.',
      },
      {
        title: 'Ash-pollen sample',
        detail: 'Bright pollen points to a protected hollow.',
      },
    ],
    reward: reward(
      'landmark-emberflower',
      'landmark',
      'Emberflower Hollow',
      '🌺',
      'A permanent protected flower hollow appears beyond Cinderheart.',
    ),
  },
  {
    id: 'expedition-desert-rainclock',
    biome: 'desert',
    name: 'The Buried Rain Clock',
    icon: '⏳',
    detail:
      'Combine three caravan fragments to locate an ancient water marker.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Caravan tally shard',
        detail: 'Notches count days since the last rain.',
      },
      {
        title: 'Dune-shadow measure',
        detail: 'A blue thread matches the sundial at evening.',
      },
      {
        title: 'Cistern key glyph',
        detail: 'The last glyph points beneath a quiet arch.',
      },
    ],
    reward: reward(
      'landmark-rain-clock',
      'landmark',
      'Rain Clock Ruin',
      '⏳',
      'A tiny restored rain clock permanently appears in Sundial.',
    ),
  },
  {
    id: 'expedition-marsh-firefly',
    biome: 'marsh',
    name: 'Firefly Post Road',
    icon: '✨',
    detail: 'Decode three blinking route fragments across the open fen.',
    unlockStage: 1,
    supplyCost: 5,
    steps: [
      {
        title: 'Lanternroot pulse',
        detail: 'A root flashes the first part of the route.',
      },
      {
        title: 'Frog-choir pause',
        detail: 'A sudden silence marks the deep-water turn.',
      },
      {
        title: 'Firefly post code',
        detail: 'Three lights settle on an old boundary post.',
      },
    ],
    reward: reward(
      'landmark-firefly-post',
      'landmark',
      'Firefly Post House',
      '✨',
      'A tiny permanent night shelter appears on the Glowfen route.',
    ),
  },
  {
    id: 'expedition-crystal-rainbow',
    biome: 'crystal',
    name: 'The Ninth Rainbow',
    icon: '🌈',
    detail:
      'Align three spectrum fragments to reveal a color hidden from the atlas.',
    unlockStage: 1,
    supplyCost: 6,
    steps: [
      {
        title: 'Broken lens edge',
        detail: 'A spare lens shows seven familiar bands.',
      },
      {
        title: 'Echo-spectrum note',
        detail: 'A sound pulse reveals an eighth band.',
      },
      {
        title: 'Gravity-prism angle',
        detail: 'A floating prism bends light toward a ninth path.',
      },
    ],
    reward: reward(
      'landmark-ninth-rainbow',
      'landmark',
      'Ninth-Rainbow Cairn',
      '🌈',
      'A permanent impossible-color cairn appears at Prismfall’s edge.',
    ),
  },
] as const;

export const ALL_EXPANSION_UNLOCKS: readonly TownUnlockDefinition[] = [
  ...ALL_TOWN_BLUEPRINTS.map((definition) => definition.reward),
  ...CONTINENTAL_WORKS.map((definition) => definition.reward),
  ...TOWN_COMMISSIONS.map((definition) => definition.unlock),
  ...TOWN_EXPEDITIONS.map((definition) => definition.reward),
];

export const BLUEPRINT_BY_ID = new Map(
  ALL_TOWN_BLUEPRINTS.map((definition) => [definition.id, definition]),
);
export const CONTINENTAL_WORK_BY_ID = new Map(
  CONTINENTAL_WORKS.map((definition) => [definition.id, definition]),
);
export const COMMISSION_BY_ID = new Map(
  TOWN_COMMISSIONS.map((definition) => [definition.id, definition]),
);
export const HOTSPOT_BY_ID = new Map(
  TOWN_HOTSPOTS.map((definition) => [definition.id, definition]),
);
export const EXPEDITION_BY_ID = new Map(
  TOWN_EXPEDITIONS.map((definition) => [definition.id, definition]),
);
export const EXPANSION_UNLOCK_BY_ID = new Map(
  ALL_EXPANSION_UNLOCKS.map((definition) => [definition.id, definition]),
);
