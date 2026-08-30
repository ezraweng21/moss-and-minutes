import { BIOME_ATLAS, type BiomeId } from './world-config';

export type TownResourceId =
  | 'timber'
  | 'stone'
  | 'provisions'
  | 'lore'
  | 'glow';

export type TownResourceDefinition = {
  id: TownResourceId;
  label: string;
  icon: string;
  detail: string;
  color: string;
};

export type ResourceReward = {
  resource: TownResourceId;
  amount: number;
};

export type TownProjectStageDefinition = {
  id: string;
  name: string;
  detail: string;
  workRequired: number;
  unlocks: readonly string[];
};

export type TownResidentDefinition = {
  id: string;
  biome: BiomeId;
  name: string;
  icon: string;
  role: string;
  detail: string;
  home: string;
  unlockStage: number;
};

export type TownQuestKind =
  | 'sessions'
  | 'minutes'
  | 'settlement'
  | 'ecology'
  | 'bond';

export type TownQuestDefinition = {
  id: string;
  biome: BiomeId;
  title: string;
  detail: string;
  kind: TownQuestKind;
  target: number;
  reward: readonly ResourceReward[];
  unlockStage: number;
  residentId?: string;
};

export type LivingTownDefinition = {
  biome: BiomeId;
  name: string;
  tagline: string;
  resourceAffinity: readonly [TownResourceId, TownResourceId];
  stages: readonly TownProjectStageDefinition[];
  residents: readonly TownResidentDefinition[];
  quests: readonly TownQuestDefinition[];
};

export type TownSettlementState = {
  biome: BiomeId;
  stage: number;
  progress: number;
  sessions: number;
  minutes: number;
};

export type ResidentBondState = {
  id: string;
  xp: number;
  lastTalkAt?: string;
};

export type TownQuestState = {
  id: string;
  progress: number;
  pinned: boolean;
  claimed: boolean;
};

export type TownEcologyState = {
  biome: BiomeId;
  flora: number;
  fauna: number;
  harmony: number;
};

export type TownChronicleKind =
  | 'session'
  | 'project'
  | 'quest'
  | 'resident'
  | 'festival'
  | 'ecology';

export type TownChronicleEntry = {
  id: string;
  at: string;
  biome: BiomeId;
  kind: TownChronicleKind;
  title: string;
  detail: string;
};

export type LivingTownState = {
  version: 1;
  resources: Record<TownResourceId, number>;
  settlements: TownSettlementState[];
  bonds: ResidentBondState[];
  quests: TownQuestState[];
  ecology: TownEcologyState[];
  chronicle: TownChronicleEntry[];
  recentSessionIds: string[];
};

export type LivingTownSessionInput = {
  biome: BiomeId;
  minutes: number;
  sessionId?: string;
  completedAt?: Date | string;
  taskTitle?: string;
};

export type LivingTownAdvanceResult = {
  state: LivingTownState;
  summary: string;
  rewards: ResourceReward[];
  completedProjectIds: string[];
  advancedQuestIds: string[];
  residentId: string | null;
  chronicleEntry: TownChronicleEntry | null;
  duplicate: boolean;
};

export type TalkToResidentResult = {
  state: LivingTownState;
  talked: boolean;
  summary: string;
  residentId: string;
  bond: ResidentBondState;
  chronicleEntry?: TownChronicleEntry;
};

export type TownQuestPinResult = {
  state: LivingTownState;
  pinnedQuestId: string | null;
  summary: string;
};

export type TownQuestClaimResult = {
  state: LivingTownState;
  claimed: boolean;
  summary: string;
  rewards: ResourceReward[];
  chronicleEntry?: TownChronicleEntry;
};

export type TownEventKind = 'festival' | 'world-event';

export type TownEventDefinition = {
  id: string;
  kind: TownEventKind;
  title: string;
  detail: string;
  icon: string;
  durationDays: number;
  biomes?: readonly BiomeId[];
  reward: ResourceReward;
};

export type CurrentTownEvent = TownEventDefinition & {
  instanceId: string;
  biome: BiomeId;
  startsAt: string;
  endsAt: string;
};

const RESOURCE_CAP = 9_999;
const BOND_XP_CAP = 999;
const SESSION_COUNT_CAP = 100_000;
const MINUTE_COUNT_CAP = 10_000_000;
const ECOLOGY_CAP = 100;
const CHRONICLE_CAP = 48;
const RECENT_SESSION_CAP = 64;
const TEXT_CAP = 140;
const TASK_TITLE_CAP = 72;
const EVENT_SLOT_DAYS = 4;
const DAY_MS = 86_400_000;
const EVENT_EPOCH_MS = Date.UTC(2025, 0, 1);

const BIOME_IDS = BIOME_ATLAS.map((biome) => biome.id);

export const TOWN_RESOURCES: readonly TownResourceDefinition[] = [
  {
    id: 'timber',
    label: 'Heartwood',
    icon: '🪵',
    detail: 'Beams, bridges, furniture, boats, scaffolds, and warm interiors.',
    color: '#7f5a3a',
  },
  {
    id: 'stone',
    label: 'Foundry Stone',
    icon: '🪨',
    detail: 'Foundations, paths, retaining walls, towers, and careful masonry.',
    color: '#6f7772',
  },
  {
    id: 'provisions',
    label: 'Provisions',
    icon: '🥕',
    detail: 'Seeds, meals, medicine, trade bundles, and expedition supplies.',
    color: '#bf7b38',
  },
  {
    id: 'lore',
    label: 'Town Lore',
    icon: '📜',
    detail: 'Maps, recipes, field notes, stories, blueprints, and discoveries.',
    color: '#526c8a',
  },
  {
    id: 'glow',
    label: 'Wonderlight',
    icon: '✨',
    detail:
      'Rare living light used for festivals, unusual machines, and magic.',
    color: '#9a6abd',
  },
] as const;

export const LIVING_TOWNS: Readonly<Record<BiomeId, LivingTownDefinition>> = {
  meadow: {
    biome: 'meadow',
    name: 'Mosswick Commons',
    tagline: 'A patient riverside town stitched together hedge by hedge.',
    resourceAffinity: ['timber', 'provisions'],
    stages: [
      {
        id: 'meadow-survey-stakes',
        name: 'River Survey & Seed Beds',
        detail:
          'Pip measures the flood line, plants willow stakes, and marks the first kitchen gardens without disturbing the fox trails.',
        workRequired: 28,
        unlocks: ['Garden plots', 'Survey table', 'Willow footpath'],
      },
      {
        id: 'meadow-hearth-foundations',
        name: 'Hearth Hall Foundations',
        detail:
          'Individual river stones become dry foundations, a bakehouse hearth, and a cellar above the spring waterline.',
        workRequired: 48,
        unlocks: ['Bakehouse', 'Root cellar', 'Bramble’s workshop'],
      },
      {
        id: 'meadow-guildhall-frame',
        name: 'Timber Guildhall',
        detail:
          'Oak posts, pegged rafters, stairs, shutters, and two furnished storeys rise one carried beam at a time.',
        workRequired: 72,
        unlocks: ['Enterable guildhall', 'Council loft', 'Guest rooms'],
      },
      {
        id: 'meadow-market-lanes',
        name: 'Market Lanes & Pocket Railway',
        detail:
          'Cobble lanes connect tiny shopfronts while a narrow railway curls past the apiary and river landing.',
        workRequired: 98,
        unlocks: ['Weekly market', 'Mossline platform', 'Apiary lane'],
      },
      {
        id: 'meadow-glasshouse-quarter',
        name: 'Great Glasshouse Quarter',
        detail:
          'Hand-set panes enclose citrus beds, seed archives, rain barrels, and a lantern-lit winter garden.',
        workRequired: 138,
        unlocks: ['Glasshouse interior', 'Winter harvest', 'Founders’ green'],
      },
    ],
    residents: [
      {
        id: 'meadow-mara',
        biome: 'meadow',
        name: 'Mara Reed',
        icon: '🧭',
        role: 'River cartographer',
        detail:
          'Draws maps on waxed linen and quietly reroutes every path around nesting places.',
        home: 'The blue-shutter map room',
        unlockStage: 0,
      },
      {
        id: 'meadow-bramble',
        biome: 'meadow',
        name: 'Bramble Holt',
        icon: '🪚',
        role: 'Joiner and stair builder',
        detail:
          'Numbers every timber joint and hides a tiny carved mouse in each finished room.',
        home: 'Workshop beneath Hearth Hall',
        unlockStage: 1,
      },
      {
        id: 'meadow-nell',
        biome: 'meadow',
        name: 'Nell Honeyweather',
        icon: '🐝',
        role: 'Beekeeper and seed keeper',
        detail:
          'Knows which flowers opened that morning by the color of pollen on the guild bees.',
        home: 'Apiary cottage',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'meadow-hedge-by-hedge',
        biome: 'meadow',
        title: 'Hedge by Hedge',
        detail:
          'Complete three Mosswick sessions to connect the first gardens.',
        kind: 'sessions',
        target: 3,
        reward: [{ resource: 'timber', amount: 18 }],
        unlockStage: 0,
        residentId: 'meadow-mara',
      },
      {
        id: 'meadow-living-river',
        biome: 'meadow',
        title: 'A River That Still Belongs to Itself',
        detail:
          'Raise Mosswick’s ecology harmony to 42 without paving its banks.',
        kind: 'ecology',
        target: 42,
        reward: [
          { resource: 'provisions', amount: 24 },
          { resource: 'lore', amount: 8 },
        ],
        unlockStage: 1,
        residentId: 'meadow-nell',
      },
      {
        id: 'meadow-compass-stories',
        biome: 'meadow',
        title: 'Mara’s Brass Compass',
        detail:
          'Build 18 bond XP with Mara and hear why her compass points upriver.',
        kind: 'bond',
        target: 18,
        reward: [{ resource: 'lore', amount: 26 }],
        unlockStage: 2,
        residentId: 'meadow-mara',
      },
    ],
  },
  alpine: {
    biome: 'alpine',
    name: 'Cloudstep Station',
    tagline: 'A mountain refuge built into the weather, never against it.',
    resourceAffinity: ['stone', 'lore'],
    stages: [
      {
        id: 'alpine-base-camp',
        name: 'Windbreak Base Camp',
        detail:
          'Low stone walls, bright route flags, and a canvas cook shelter establish a safe basin camp.',
        workRequired: 30,
        unlocks: ['Weather mast', 'Cook tent', 'Emergency cache'],
      },
      {
        id: 'alpine-switchback',
        name: 'Thirty-Four-Step Switchback',
        detail:
          'Masons pin each tread into the slope and add hand ropes, snow poles, and tiny resting ledges.',
        workRequired: 52,
        unlocks: ['Upper trail', 'Ridge overlook', 'Supply winch'],
      },
      {
        id: 'alpine-hot-spring',
        name: 'Cloudglass Hot Spring',
        detail:
          'A sheltered bathing house channels naturally warm water through carved stone and cedar screens.',
        workRequired: 76,
        unlocks: ['Bathhouse interior', 'Steam garden', 'Recovery room'],
      },
      {
        id: 'alpine-expedition-lodge',
        name: 'Expedition Lodge',
        detail:
          'A storm-braced lodge gains bunks, a map room, drying loft, climbing library, and roaring stove.',
        workRequired: 104,
        unlocks: ['Enterable lodge', 'Climbers’ loft', 'Ridge lift stop'],
      },
      {
        id: 'alpine-observatory',
        name: 'Summit Observatory',
        detail:
          'A rotating copper dome and brass telescope crown the ridge above a warm astronomical study.',
        workRequired: 146,
        unlocks: ['Telescope controls', 'Aurora log', 'Summit festival'],
      },
    ],
    residents: [
      {
        id: 'alpine-oren',
        biome: 'alpine',
        name: 'Oren Cairn',
        icon: '⛏️',
        role: 'Trail mason',
        detail:
          'Can read last night’s wind from a thumbprint of snow on a stone.',
        home: 'Switchback keeper’s room',
        unlockStage: 0,
      },
      {
        id: 'alpine-suri',
        biome: 'alpine',
        name: 'Suri Vale',
        icon: '🔭',
        role: 'Aurora astronomer',
        detail:
          'Labels new stars after small acts of courage witnessed around town.',
        home: 'Observatory study',
        unlockStage: 2,
      },
      {
        id: 'alpine-tuck',
        biome: 'alpine',
        name: 'Tuck Juniper',
        icon: '🥣',
        role: 'Expedition cook',
        detail:
          'Keeps a different soup simmering for every kind of mountain weather.',
        home: 'Lodge kitchen loft',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'alpine-safe-ascent',
        biome: 'alpine',
        title: 'Every Step a Safe Step',
        detail:
          'Focus for 75 minutes to finish the switchback’s safety markers.',
        kind: 'minutes',
        target: 75,
        reward: [{ resource: 'stone', amount: 24 }],
        unlockStage: 0,
        residentId: 'alpine-oren',
      },
      {
        id: 'alpine-winter-refuge',
        biome: 'alpine',
        title: 'Refuge Above the Clouds',
        detail: 'Bring Cloudstep Station to settlement stage three.',
        kind: 'settlement',
        target: 3,
        reward: [
          { resource: 'provisions', amount: 22 },
          { resource: 'stone', amount: 14 },
        ],
        unlockStage: 1,
        residentId: 'alpine-tuck',
      },
      {
        id: 'alpine-aurora-notes',
        biome: 'alpine',
        title: 'Suri’s Aurora Notes',
        detail:
          'Reach 20 bond XP with Suri to complete an illustrated sky record.',
        kind: 'bond',
        target: 20,
        reward: [
          { resource: 'lore', amount: 24 },
          { resource: 'glow', amount: 8 },
        ],
        unlockStage: 2,
        residentId: 'alpine-suri',
      },
    ],
  },
  autumn: {
    biome: 'autumn',
    name: 'Copperleaf Borough',
    tagline: 'A library town whose streets curl through living roots.',
    resourceAffinity: ['lore', 'timber'],
    stages: [
      {
        id: 'autumn-root-clearing',
        name: 'Root-Circle Reading Green',
        detail:
          'Fallen branches become seats while lantern hooks and leaf drains shape an outdoor reading room.',
        workRequired: 28,
        unlocks: ['Reading green', 'Leaf press', 'Story post'],
      },
      {
        id: 'autumn-book-vault',
        name: 'Hollow-Tree Book Vault',
        detail:
          'Dry shelves, bark-safe braces, and rolling ladders turn an ancient hollow into a protected archive.',
        workRequired: 50,
        unlocks: ['Library interior', 'Rolling ladder', 'Restoration desk'],
      },
      {
        id: 'autumn-spiral-stair',
        name: 'Eighteen-Step Spiral Stair',
        detail:
          'Each curved tread is fitted around the trunk without a single nail entering living wood.',
        workRequired: 74,
        unlocks: ['Upper stacks', 'Canopy route', 'Hidden reading nook'],
      },
      {
        id: 'autumn-canopy-archive',
        name: 'Canopy Archive Deck',
        detail:
          'Suspension walks join map cabinets, quiet studies, and a copper-roofed weather balcony.',
        workRequired: 100,
        unlocks: ['Canopy studies', 'Map cabinets', 'Mossline platform'],
      },
      {
        id: 'autumn-harvest-court',
        name: 'Harvest & Story Court',
        detail:
          'Pumpkin gardens, a cider kitchen, puppet stage, and circular firepit complete the borough square.',
        workRequired: 140,
        unlocks: ['Harvest festival', 'Puppet theatre', 'Cider kitchen'],
      },
    ],
    residents: [
      {
        id: 'autumn-ada',
        biome: 'autumn',
        name: 'Ada Bracken',
        icon: '📚',
        role: 'Root librarian',
        detail:
          'Can find the correct book from the sound a question makes when asked.',
        home: 'Keeper’s nook behind the atlas shelves',
        unlockStage: 0,
      },
      {
        id: 'autumn-finch',
        biome: 'autumn',
        name: 'Finch Copperpot',
        icon: '🫖',
        role: 'Cider cook and storyteller',
        detail: 'Tells a story exactly as long as the kettle needs to sing.',
        home: 'The round-door cider kitchen',
        unlockStage: 2,
      },
      {
        id: 'autumn-wren',
        biome: 'autumn',
        name: 'Wren Quill',
        icon: '🪶',
        role: 'Book restorer',
        detail:
          'Repairs torn maps with translucent paper made from fallen leaves.',
        home: 'Canopy restoration studio',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'autumn-quiet-chapters',
        biome: 'autumn',
        title: 'Three Quiet Chapters',
        detail: 'Complete three focus sessions among the copper leaves.',
        kind: 'sessions',
        target: 3,
        reward: [{ resource: 'lore', amount: 20 }],
        unlockStage: 0,
        residentId: 'autumn-ada',
      },
      {
        id: 'autumn-living-archive',
        biome: 'autumn',
        title: 'A Living Archive',
        detail: 'Raise Copperleaf’s ecology harmony to 45.',
        kind: 'ecology',
        target: 45,
        reward: [
          { resource: 'timber', amount: 18 },
          { resource: 'lore', amount: 14 },
        ],
        unlockStage: 1,
        residentId: 'autumn-wren',
      },
      {
        id: 'autumn-canopy-catalogue',
        biome: 'autumn',
        title: 'The Canopy Catalogue',
        detail: 'Reach settlement stage four and catalogue the upper forest.',
        kind: 'settlement',
        target: 4,
        reward: [{ resource: 'glow', amount: 16 }],
        unlockStage: 2,
        residentId: 'autumn-ada',
      },
    ],
  },
  coastal: {
    biome: 'coastal',
    name: 'Tideglass Harbor',
    tagline: 'A salt-bright port timed by tides, bells, and returning boats.',
    resourceAffinity: ['provisions', 'timber'],
    stages: [
      {
        id: 'coastal-breakwater',
        name: 'Tidepool Breakwater',
        detail:
          'Rounded stone pockets calm the cove while preserving little channels for crabs and anemones.',
        workRequired: 30,
        unlocks: ['Safe cove', 'Tide gauge', 'Otter steps'],
      },
      {
        id: 'coastal-pier',
        name: 'Thirty-Plank Timber Pier',
        detail:
          'Pip carries every numbered plank into place, adding rope rails, ladders, buoys, and fish baskets.',
        workRequired: 52,
        unlocks: ['Fishing pier', 'Boat ladder', 'Cargo crane'],
      },
      {
        id: 'coastal-harbor-house',
        name: 'Harbor House',
        detail:
          'Two snug storeys gain chart rooms, bunks, a galley, storm shutters, and a balcony over the cove.',
        workRequired: 78,
        unlocks: ['Enterable harbor house', 'Chart room', 'Sailor bunks'],
      },
      {
        id: 'coastal-lighthouse',
        name: 'Striped Lighthouse',
        detail:
          'A spiral stair reaches a glazed lantern room with a slowly turning brass reflector.',
        workRequired: 108,
        unlocks: ['Lighthouse interior', 'Turning beam', 'Clifftop signal'],
      },
      {
        id: 'coastal-boatyard',
        name: 'Sailmaker’s Boatyard',
        detail:
          'A slipway, sail loft, dry dock, painted sheds, and ferry landing complete the working harbor.',
        workRequired: 148,
        unlocks: ['Custom sailboat', 'Manta ferry', 'Harbor regatta'],
      },
    ],
    residents: [
      {
        id: 'coastal-ivo',
        biome: 'coastal',
        name: 'Ivo Salt',
        icon: '⚓',
        role: 'Harbor keeper',
        detail:
          'Records every tide and every interesting object the sea returns.',
        home: 'Harbor House chart room',
        unlockStage: 0,
      },
      {
        id: 'coastal-luma',
        biome: 'coastal',
        name: 'Luma Bell',
        icon: '🔔',
        role: 'Lighthouse engineer',
        detail: 'Tunes the fog bell by ear and polishes lenses during storms.',
        home: 'Lighthouse keeper’s floor',
        unlockStage: 2,
      },
      {
        id: 'coastal-skip',
        biome: 'coastal',
        name: 'Skip Marlow',
        icon: '⛵',
        role: 'Sailmaker',
        detail:
          'Sews weather maps into sail hems so no voyage loses its way home.',
        home: 'Blue boatyard loft',
        unlockStage: 4,
      },
    ],
    quests: [
      {
        id: 'coastal-tide-table',
        biome: 'coastal',
        title: 'The Patient Tide Table',
        detail: 'Focus for 90 minutes while Ivo completes a full tide record.',
        kind: 'minutes',
        target: 90,
        reward: [{ resource: 'provisions', amount: 24 }],
        unlockStage: 0,
        residentId: 'coastal-ivo',
      },
      {
        id: 'coastal-clear-water',
        biome: 'coastal',
        title: 'Clear Water, Busy Harbor',
        detail: 'Raise Tideglass ecology harmony to 44.',
        kind: 'ecology',
        target: 44,
        reward: [
          { resource: 'lore', amount: 14 },
          { resource: 'provisions', amount: 18 },
        ],
        unlockStage: 1,
        residentId: 'coastal-ivo',
      },
      {
        id: 'coastal-lightkeeper',
        biome: 'coastal',
        title: 'The Lightkeeper’s Promise',
        detail: 'Build 20 bond XP with Luma and relight the old storm lens.',
        kind: 'bond',
        target: 20,
        reward: [{ resource: 'glow', amount: 18 }],
        unlockStage: 2,
        residentId: 'coastal-luma',
      },
    ],
  },
  moonlit: {
    biome: 'moonlit',
    name: 'Starfall Enclave',
    tagline: 'A nocturnal settlement that gardens with moonlight.',
    resourceAffinity: ['glow', 'lore'],
    stages: [
      {
        id: 'moonlit-fungal-paths',
        name: 'Luminous Fungal Paths',
        detail:
          'Low stepping stones weave around glowing caps, dew gardens, and sleeping moth habitats.',
        workRequired: 30,
        unlocks: ['Glow paths', 'Moth nursery', 'Dew collectors'],
      },
      {
        id: 'moonlit-moonwell',
        name: 'Ringed Moonwell',
        detail:
          'Concentric stone rings collect reflected starlight and feed silent channels through the hollow.',
        workRequired: 54,
        unlocks: ['Moonwell court', 'Reflection channel', 'Night garden'],
      },
      {
        id: 'moonlit-starhouse',
        name: 'Astronomers’ Starhouse',
        detail:
          'An enterable house gains hinged roof panels, sleeping alcoves, a darkroom, and chart drawers.',
        workRequired: 80,
        unlocks: ['Starhouse interior', 'Darkroom', 'Hinged roof'],
      },
      {
        id: 'moonlit-armillary',
        name: 'Copper Armillary Court',
        detail:
          'Nested engraved rings turn above forty-two catalogued crystals and a whispering gravity clock.',
        workRequired: 110,
        unlocks: ['Working armillary', 'Crystal catalogue', 'Gravity clock'],
      },
      {
        id: 'moonlit-night-market',
        name: 'Midnight Lantern Market',
        detail:
          'Fold-out observatories, tea stalls, moth-silk awnings, and music balconies fill the hollow.',
        workRequired: 150,
        unlocks: ['Night market', 'Music balcony', 'Moonwake festival'],
      },
    ],
    residents: [
      {
        id: 'moonlit-noa',
        biome: 'moonlit',
        name: 'Noa Vesper',
        icon: '🌙',
        role: 'Moonwell gardener',
        detail: 'Waters pale flowers only with dew gathered before sunrise.',
        home: 'Moonwell garden room',
        unlockStage: 0,
      },
      {
        id: 'moonlit-orbit',
        biome: 'moonlit',
        name: 'Orbit Pell',
        icon: '🪐',
        role: 'Mechanical astronomer',
        detail:
          'Builds tiny planets from discarded clockwork and insists each needs weather.',
        home: 'Starhouse roof loft',
        unlockStage: 2,
      },
      {
        id: 'moonlit-miette',
        biome: 'moonlit',
        name: 'Miette Dusk',
        icon: '🦋',
        role: 'Moth keeper and musician',
        detail:
          'Composes songs with pauses long enough for moth wings to answer.',
        home: 'Lantern market music balcony',
        unlockStage: 4,
      },
    ],
    quests: [
      {
        id: 'moonlit-small-constellations',
        biome: 'moonlit',
        title: 'Small Constellations',
        detail: 'Complete three night-hollow focus sessions.',
        kind: 'sessions',
        target: 3,
        reward: [{ resource: 'glow', amount: 20 }],
        unlockStage: 0,
        residentId: 'moonlit-noa',
      },
      {
        id: 'moonlit-forty-two-lights',
        biome: 'moonlit',
        title: 'Forty-Two Living Lights',
        detail: 'Raise Starfall ecology harmony to 42.',
        kind: 'ecology',
        target: 42,
        reward: [
          { resource: 'glow', amount: 18 },
          { resource: 'lore', amount: 12 },
        ],
        unlockStage: 1,
        residentId: 'moonlit-noa',
      },
      {
        id: 'moonlit-clockwork-sky',
        biome: 'moonlit',
        title: 'Orbit’s Clockwork Sky',
        detail: 'Reach 20 bond XP with Orbit to set the armillary in motion.',
        kind: 'bond',
        target: 20,
        reward: [
          { resource: 'lore', amount: 18 },
          { resource: 'stone', amount: 10 },
        ],
        unlockStage: 2,
        residentId: 'moonlit-orbit',
      },
    ],
  },
  coral: {
    biome: 'coral',
    name: 'Pearlwake Reefstead',
    tagline: 'A floating neighborhood grown around a living, breathing reef.',
    resourceAffinity: ['provisions', 'glow'],
    stages: [
      {
        id: 'coral-reef-nursery',
        name: 'Living Reef Nursery',
        detail:
          'Small coral frames, current flags, and floating shade gardens give damaged reef branches room to regrow.',
        workRequired: 32,
        unlocks: ['Coral nursery', 'Current flags', 'Kelp cradle'],
      },
      {
        id: 'coral-glass-walk',
        name: 'Glass-Bottom Walkways',
        detail:
          'Buoyant paths link tide platforms with windows positioned above the reef’s busiest neighborhoods.',
        workRequired: 56,
        unlocks: ['Reef walk', 'Viewing windows', 'Dive ladder'],
      },
      {
        id: 'coral-shell-homes',
        name: 'Spiral Shell Homes',
        detail:
          'Curved rooms, dry sleeping lofts, sea gardens, and wave-powered fans form the first reefstead homes.',
        workRequired: 82,
        unlocks: ['Enterable shell home', 'Sea kitchen', 'Wave fan'],
      },
      {
        id: 'coral-viewing-dome',
        name: 'Submerged Viewing Dome',
        detail:
          'A sealed stair descends into a clear observatory surrounded by fish, kelp, and soft coral light.',
        workRequired: 112,
        unlocks: [
          'Underwater interior',
          'Reef laboratory',
          'Listening hydrophone',
        ],
      },
      {
        id: 'coral-manta-port',
        name: 'Pelagic Lantern Port',
        detail:
          'Floating gardens and beacon arches welcome the giant lantern mantas on their seasonal migration.',
        workRequired: 154,
        unlocks: ['Manta ferry', 'Floating gardens', 'Reeflight celebration'],
      },
    ],
    residents: [
      {
        id: 'coral-kai',
        biome: 'coral',
        name: 'Kai Current',
        icon: '🤿',
        role: 'Reef gardener',
        detail:
          'Recognizes individual coral colonies by the shape of their newest branches.',
        home: 'Green shell house',
        unlockStage: 0,
      },
      {
        id: 'coral-pearl',
        biome: 'coral',
        name: 'Pearl Nacre',
        icon: '🐚',
        role: 'Shell architect',
        detail: 'Designs rooms around the sound waves make inside their walls.',
        home: 'Spiral drafting chamber',
        unlockStage: 2,
      },
      {
        id: 'coral-mori',
        biome: 'coral',
        name: 'Mori Blue',
        icon: '🎧',
        role: 'Deep-water listener',
        detail:
          'Maps whale songs and distant storms through a brass hydrophone.',
        home: 'Viewing dome signal nook',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'coral-gentle-current',
        biome: 'coral',
        title: 'Work with the Current',
        detail: 'Focus for 80 minutes while the nursery frames settle.',
        kind: 'minutes',
        target: 80,
        reward: [{ resource: 'provisions', amount: 24 }],
        unlockStage: 0,
        residentId: 'coral-kai',
      },
      {
        id: 'coral-reef-returns',
        biome: 'coral',
        title: 'The Reef Returns',
        detail: 'Raise Pearlwake ecology harmony to 48.',
        kind: 'ecology',
        target: 48,
        reward: [
          { resource: 'glow', amount: 20 },
          { resource: 'provisions', amount: 16 },
        ],
        unlockStage: 1,
        residentId: 'coral-kai',
      },
      {
        id: 'coral-deep-song',
        biome: 'coral',
        title: 'Mori’s Deep Song',
        detail:
          'Build 22 bond XP with Mori and identify the voice beyond the shelf.',
        kind: 'bond',
        target: 22,
        reward: [
          { resource: 'lore', amount: 20 },
          { resource: 'glow', amount: 10 },
        ],
        unlockStage: 3,
        residentId: 'coral-mori',
      },
    ],
  },
  volcanic: {
    biome: 'volcanic',
    name: 'Cinderheart Ward',
    tagline: 'A basalt town where dangerous heat becomes shared warmth.',
    resourceAffinity: ['stone', 'glow'],
    stages: [
      {
        id: 'volcanic-heat-channels',
        name: 'Cooled Basalt Heat Channels',
        detail:
          'Covered channels carry manageable warmth beneath marked paths while vents release pressure safely.',
        workRequired: 34,
        unlocks: ['Warm paths', 'Safety vents', 'Heat gauges'],
      },
      {
        id: 'volcanic-basalt-homes',
        name: 'Heat-Shielded Basalt Homes',
        detail:
          'Thick walls, cool courtyards, ceramic shutters, and stone sleeping platforms form the first dwellings.',
        workRequired: 58,
        unlocks: ['Enterable basalt home', 'Cool cellar', 'Ceramic kitchen'],
      },
      {
        id: 'volcanic-great-forge',
        name: 'Emberforge Commons',
        detail:
          'A communal forge gains bellows, casting floor, quench channels, tool racks, and an apprentices’ gallery.',
        workRequired: 86,
        unlocks: ['Working forge', 'Tool crafting', 'Apprentice gallery'],
      },
      {
        id: 'volcanic-ash-garden',
        name: 'Silver Ash Gardens',
        detail:
          'Mineral beds, shade cloth, steam irrigation, and fireproof fruit trees soften the caldera streets.',
        workRequired: 116,
        unlocks: ['Ash orchard', 'Steam irrigation', 'Cooling pavilion'],
      },
      {
        id: 'volcanic-obsidian-crown',
        name: 'Obsidian Crown Watchtower',
        detail:
          'Dark glass stairs spiral to a crater watch room, signal mirrors, and a safe lava-viewing balcony.',
        workRequired: 158,
        unlocks: [
          'Watchtower interior',
          'Crater signals',
          'Emberglass festival',
        ],
      },
    ],
    residents: [
      {
        id: 'volcanic-runa',
        biome: 'volcanic',
        name: 'Runa Kiln',
        icon: '🏺',
        role: 'Ceramic engineer',
        detail:
          'Tests every heat tile by brewing tea on it before approving a roof.',
        home: 'Cool-court ceramic house',
        unlockStage: 0,
      },
      {
        id: 'volcanic-bex',
        biome: 'volcanic',
        name: 'Bex Anvil',
        icon: '⚒️',
        role: 'Communal forgekeeper',
        detail:
          'Makes tools to fit the worker, including a comically small hammer for Pip.',
        home: 'Forgekeeper’s stone loft',
        unlockStage: 2,
      },
      {
        id: 'volcanic-ash',
        biome: 'volcanic',
        name: 'Ash Caldera',
        icon: '🌱',
        role: 'Volcanic horticulturist',
        detail:
          'Coaxes silver-leaf orchards from soil everyone else calls impossible.',
        home: 'Steam garden pavilion',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'volcanic-cool-headed',
        biome: 'volcanic',
        title: 'Cool Heads, Warm Streets',
        detail: 'Complete three focused construction sessions in Cinderheart.',
        kind: 'sessions',
        target: 3,
        reward: [{ resource: 'stone', amount: 22 }],
        unlockStage: 0,
        residentId: 'volcanic-runa',
      },
      {
        id: 'volcanic-green-caldera',
        biome: 'volcanic',
        title: 'A Green Caldera',
        detail: 'Raise Cinderheart ecology harmony to 40.',
        kind: 'ecology',
        target: 40,
        reward: [
          { resource: 'provisions', amount: 24 },
          { resource: 'glow', amount: 10 },
        ],
        unlockStage: 2,
        residentId: 'volcanic-ash',
      },
      {
        id: 'volcanic-forge-song',
        biome: 'volcanic',
        title: 'The Forge Has a Song',
        detail:
          'Build 20 bond XP with Bex and learn the rhythm of the great bellows.',
        kind: 'bond',
        target: 20,
        reward: [
          { resource: 'stone', amount: 16 },
          { resource: 'lore', amount: 14 },
        ],
        unlockStage: 2,
        residentId: 'volcanic-bex',
      },
    ],
  },
  desert: {
    biome: 'desert',
    name: 'Sundial Caravan City',
    tagline:
      'A shaded city rediscovered courtyard by courtyard beneath the dunes.',
    resourceAffinity: ['stone', 'provisions'],
    stages: [
      {
        id: 'desert-well-court',
        name: 'Hidden Well Courtyard',
        detail:
          'Sand is brushed from an old cistern before shade trees, drinking basins, and tiled seats return.',
        workRequired: 32,
        unlocks: ['Freshwater well', 'Date saplings', 'Shaded rest court'],
      },
      {
        id: 'desert-wind-towers',
        name: 'Cooling Wind Towers',
        detail:
          'Carved vents catch high desert air and guide it into buried rooms through blue ceramic ducts.',
        workRequired: 56,
        unlocks: ['Passive cooling', 'Blue-tile rooms', 'Rooftop windwalk'],
      },
      {
        id: 'desert-mirage-archive',
        name: 'Mirage Archive',
        detail:
          'Excavated reading rooms gain dust locks, map drawers, lamp niches, and an underground story hall.',
        workRequired: 82,
        unlocks: ['Enterable archive', 'Map vault', 'Story hall'],
      },
      {
        id: 'desert-caravan-court',
        name: 'Moonshade Caravan Court',
        detail:
          'Fabric roofs, animal gardens, repair stalls, kitchens, and guest chambers welcome long-road travelers.',
        workRequired: 112,
        unlocks: ['Caravanserai rooms', 'Night market', 'Sand-skiff dock'],
      },
      {
        id: 'desert-great-sundial',
        name: 'Great Working Sundial',
        detail:
          'A monumental gnomon casts time across an engraved civic plaza and aligns with distant landmarks.',
        workRequired: 152,
        unlocks: ['Solar calendar', 'Equinox festival', 'Landmark alignment'],
      },
    ],
    residents: [
      {
        id: 'desert-zahra',
        biome: 'desert',
        name: 'Zahra Wells',
        icon: '💧',
        role: 'Water steward',
        detail: 'Can hear a leaking pipe through two rooms and a sandstorm.',
        home: 'Well courtyard keeper’s room',
        unlockStage: 0,
      },
      {
        id: 'desert-nim',
        biome: 'desert',
        name: 'Nim Shade',
        icon: '🏺',
        role: 'Wind-tower architect',
        detail:
          'Carries ribbons everywhere to make invisible air currents visible.',
        home: 'West wind-tower apartment',
        unlockStage: 1,
      },
      {
        id: 'desert-safi',
        biome: 'desert',
        name: 'Safi Meridian',
        icon: '☀️',
        role: 'Solar historian',
        detail:
          'Reads old civic records by matching their shadows to the present sky.',
        home: 'Archive meridian room',
        unlockStage: 2,
      },
    ],
    quests: [
      {
        id: 'desert-water-ledger',
        biome: 'desert',
        title: 'Every Drop Has a Name',
        detail: 'Focus for 75 minutes while Zahra maps the restored cistern.',
        kind: 'minutes',
        target: 75,
        reward: [{ resource: 'provisions', amount: 24 }],
        unlockStage: 0,
        residentId: 'desert-zahra',
      },
      {
        id: 'desert-city-in-shadow',
        biome: 'desert',
        title: 'A City Made of Shade',
        detail: 'Reach settlement stage three to open the buried archive.',
        kind: 'settlement',
        target: 3,
        reward: [
          { resource: 'stone', amount: 18 },
          { resource: 'lore', amount: 14 },
        ],
        unlockStage: 1,
        residentId: 'desert-nim',
      },
      {
        id: 'desert-solar-memory',
        biome: 'desert',
        title: 'Safi’s Solar Memory',
        detail:
          'Build 20 bond XP with Safi and decode the sundial’s oldest ring.',
        kind: 'bond',
        target: 20,
        reward: [
          { resource: 'lore', amount: 22 },
          { resource: 'glow', amount: 8 },
        ],
        unlockStage: 2,
        residentId: 'desert-safi',
      },
    ],
  },
  marsh: {
    biome: 'marsh',
    name: 'Lanternroot Village',
    tagline: 'A floating green village held gently above luminous water.',
    resourceAffinity: ['timber', 'glow'],
    stages: [
      {
        id: 'marsh-pilings',
        name: 'Root-Safe Village Pilings',
        detail:
          'Raised platforms thread between old roots, deep pools, and frog nurseries without draining the fen.',
        workRequired: 30,
        unlocks: ['Dry platforms', 'Canoe tie-ups', 'Frog nursery'],
      },
      {
        id: 'marsh-boardwalk',
        name: 'Crooked Lantern Boardwalk',
        detail:
          'Short timber sections and rope rails bend around reeds, lilies, and the brightest glowing pools.',
        workRequired: 54,
        unlocks: ['Boardwalk routes', 'Pool overlooks', 'Reed lanterns'],
      },
      {
        id: 'marsh-stilt-homes',
        name: 'Stilt-House Cluster',
        detail:
          'Five connected homes gain ladders, sleeping lofts, canoe porches, rain roofs, and warm kitchens.',
        workRequired: 80,
        unlocks: ['Enterable stilt home', 'Canoe porches', 'Rain kitchens'],
      },
      {
        id: 'marsh-reed-workshops',
        name: 'Reedcraft Workshops',
        detail:
          'Basket rooms, paper vats, drying bridges, and a communal dye deck create a careful local industry.',
        workRequired: 108,
        unlocks: ['Reed paper', 'Basket workshop', 'Dye deck'],
      },
      {
        id: 'marsh-firefly-chapel',
        name: 'Root-Woven Firefly Chapel',
        detail:
          'Living willow arches enclose a quiet gathering room lit entirely by protected firefly gardens.',
        workRequired: 148,
        unlocks: ['Chapel interior', 'Firefly choir', 'Glowfen procession'],
      },
    ],
    residents: [
      {
        id: 'marsh-fen',
        biome: 'marsh',
        name: 'Fen Alder',
        icon: '🛶',
        role: 'Boardwalk keeper',
        detail:
          'Moves loose planks before anyone notices and knows every shortcut by water level.',
        home: 'First stilt house',
        unlockStage: 0,
      },
      {
        id: 'marsh-lio',
        biome: 'marsh',
        name: 'Lio Reed',
        icon: '🧺',
        role: 'Reedcraft teacher',
        detail:
          'Weaves baskets sturdy enough to carry water for exactly three surprising seconds.',
        home: 'Paper workshop loft',
        unlockStage: 2,
      },
      {
        id: 'marsh-bell',
        biome: 'marsh',
        name: 'Bell Bogsong',
        icon: '🐸',
        role: 'Wetland naturalist',
        detail:
          'Conducts the frog choir and claims the frogs have excellent artistic differences.',
        home: 'Chapel garden room',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'marsh-dry-feet',
        biome: 'marsh',
        title: 'Dry Feet, Wet Fen',
        detail:
          'Complete three sessions without asking the village to drain its marsh.',
        kind: 'sessions',
        target: 3,
        reward: [{ resource: 'timber', amount: 22 }],
        unlockStage: 0,
        residentId: 'marsh-fen',
      },
      {
        id: 'marsh-frog-census',
        biome: 'marsh',
        title: 'The Extremely Official Frog Census',
        detail: 'Raise Lanternroot ecology harmony to 46.',
        kind: 'ecology',
        target: 46,
        reward: [
          { resource: 'lore', amount: 16 },
          { resource: 'glow', amount: 14 },
        ],
        unlockStage: 1,
        residentId: 'marsh-bell',
      },
      {
        id: 'marsh-bogsong',
        biome: 'marsh',
        title: 'Bell’s Bog Symphony',
        detail: 'Build 20 bond XP with Bell and rehearse the whole frog choir.',
        kind: 'bond',
        target: 20,
        reward: [
          { resource: 'glow', amount: 18 },
          { resource: 'provisions', amount: 12 },
        ],
        unlockStage: 3,
        residentId: 'marsh-bell',
      },
    ],
  },
  crystal: {
    biome: 'crystal',
    name: 'Prismfall Research Colony',
    tagline: 'A curious frontier learning how to live beside impossible stone.',
    resourceAffinity: ['lore', 'glow'],
    stages: [
      {
        id: 'crystal-survey-array',
        name: 'Prismatic Survey Array',
        detail:
          'Calibrated flags, shade screens, and listening posts map crystal growth and pockets of altered gravity.',
        workRequired: 34,
        unlocks: ['Survey instruments', 'Safe paths', 'Sample lockbox'],
      },
      {
        id: 'crystal-habitat',
        name: 'Modular Research Habitat',
        detail:
          'Sealed rooms unfold into a kitchen, bunks, laboratory, decontamination hall, and glass flora porch.',
        workRequired: 60,
        unlocks: ['Enterable habitat', 'Research kitchen', 'Sample laboratory'],
      },
      {
        id: 'crystal-gravity-garden',
        name: 'Low-Gravity Sculpture Garden',
        detail:
          'Anchored stones, floating paths, and slow-falling fountains turn a strange field into a public park.',
        workRequired: 88,
        unlocks: ['Gravity garden', 'Floating path', 'Slow fountain'],
      },
      {
        id: 'crystal-signal-lab',
        name: 'Resonance Signal Laboratory',
        detail:
          'Shielded listening rooms translate crystal harmonics into maps, music, and a repeating signal.',
        workRequired: 120,
        unlocks: ['Signal controls', 'Resonance archive', 'Harmonic studio'],
      },
      {
        id: 'crystal-signal-spire',
        name: 'Star-Answering Signal Spire',
        detail:
          'A jointed beacon rises above the canyon and finally sends a careful answer into the night sky.',
        workRequired: 164,
        unlocks: ['Signal spire interior', 'Sky reply', 'Prism convergence'],
      },
    ],
    residents: [
      {
        id: 'crystal-io',
        biome: 'crystal',
        name: 'Io Glass',
        icon: '🔬',
        role: 'Xenogeologist',
        detail:
          'Names crystal specimens after the first sound they make at sunrise.',
        home: 'Habitat sample room',
        unlockStage: 0,
      },
      {
        id: 'crystal-pax',
        biome: 'crystal',
        name: 'Pax Vector',
        icon: '🪁',
        role: 'Gravity gardener',
        detail:
          'Prunes floating glass vines from a chair that never quite touches the ground.',
        home: 'Gravity garden anchor house',
        unlockStage: 2,
      },
      {
        id: 'crystal-echo',
        biome: 'crystal',
        name: 'Echo Signal',
        icon: '📡',
        role: 'Resonance linguist',
        detail:
          'Believes the repeating signal is either a greeting or a very patient recipe.',
        home: 'Signal laboratory listening cell',
        unlockStage: 3,
      },
    ],
    quests: [
      {
        id: 'crystal-careful-science',
        biome: 'crystal',
        title: 'Careful Science',
        detail: 'Focus for 90 minutes while Io maps the safe crystal paths.',
        kind: 'minutes',
        target: 90,
        reward: [{ resource: 'lore', amount: 24 }],
        unlockStage: 0,
        residentId: 'crystal-io',
      },
      {
        id: 'crystal-alien-garden',
        biome: 'crystal',
        title: 'An Alien Garden Is Still a Garden',
        detail: 'Raise Prismfall ecology harmony to 44.',
        kind: 'ecology',
        target: 44,
        reward: [
          { resource: 'glow', amount: 20 },
          { resource: 'provisions', amount: 14 },
        ],
        unlockStage: 2,
        residentId: 'crystal-pax',
      },
      {
        id: 'crystal-patient-reply',
        biome: 'crystal',
        title: 'A Patient Reply',
        detail: 'Reach settlement stage five and answer the signal.',
        kind: 'settlement',
        target: 5,
        reward: [
          { resource: 'glow', amount: 28 },
          { resource: 'lore', amount: 20 },
        ],
        unlockStage: 3,
        residentId: 'crystal-echo',
      },
    ],
  },
} as const;

export const ALL_TOWN_RESIDENTS: readonly TownResidentDefinition[] =
  BIOME_IDS.flatMap((biome) => LIVING_TOWNS[biome].residents);

export const ALL_TOWN_QUESTS: readonly TownQuestDefinition[] =
  BIOME_IDS.flatMap((biome) => LIVING_TOWNS[biome].quests);

export const TOWN_EVENTS: readonly TownEventDefinition[] = [
  {
    id: 'founders-lanternwalk',
    kind: 'festival',
    title: 'Founders’ Lanternwalk',
    detail:
      'Residents carry tiny handmade lanterns from Mosswick’s river gate to Copperleaf’s reading green, leaving one light at every completed project.',
    icon: '🏮',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['meadow', 'autumn'],
    reward: { resource: 'timber', amount: 6 },
  },
  {
    id: 'lantern-manta-migration',
    kind: 'world-event',
    title: 'Lantern Manta Migration',
    detail:
      'Great glowing mantas cross the southern water; observatories dim their lights while ferry keepers hang blue navigation ribbons.',
    icon: '🪁',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['coastal', 'coral'],
    reward: { resource: 'glow', amount: 6 },
  },
  {
    id: 'emberglass-bloom',
    kind: 'world-event',
    title: 'Emberglass Bloom',
    detail:
      'A cooled lava field opens into fragile glass flowers, and the ward carefully builds raised paths around every new stem.',
    icon: '🌋',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['volcanic'],
    reward: { resource: 'stone', amount: 7 },
  },
  {
    id: 'moonwell-convergence',
    kind: 'world-event',
    title: 'Moonwell Convergence',
    detail:
      'The moonwell and Prismfall crystals hum the same three notes, turning both districts’ fountains briefly weightless.',
    icon: '🌌',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['moonlit', 'crystal'],
    reward: { resource: 'lore', amount: 7 },
  },
  {
    id: 'high-snow-chorus',
    kind: 'festival',
    title: 'High Snow Chorus',
    detail:
      'Cloudstep residents ring tuned ice bells along the switchback as the snowglass owls answer from the ridge.',
    icon: '❄️',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['alpine'],
    reward: { resource: 'provisions', amount: 7 },
  },
  {
    id: 'sundial-equinox',
    kind: 'festival',
    title: 'Sundial Equinox Fair',
    detail:
      'For one long golden line, the great sundial points through every caravan arch and opens the archive’s calendar room.',
    icon: '☀️',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['desert'],
    reward: { resource: 'lore', amount: 7 },
  },
  {
    id: 'glowfen-choir-night',
    kind: 'festival',
    title: 'Glowfen Choir Night',
    detail:
      'Frogs, reed flutes, and thousands of fireflies perform a complicated wetland symphony from the chapel pools.',
    icon: '🐸',
    durationDays: EVENT_SLOT_DAYS,
    biomes: ['marsh'],
    reward: { resource: 'glow', amount: 7 },
  },
  {
    id: 'great-mapmakers-fair',
    kind: 'festival',
    title: 'Great Mapmakers’ Fair',
    detail:
      'Every settlement adds one hand-drawn neighborhood to a continent-wide atlas, including shortcuts known only to wildlife.',
    icon: '🗺️',
    durationDays: EVENT_SLOT_DAYS,
    reward: { resource: 'lore', amount: 6 },
  },
  {
    id: 'silver-seed-rain',
    kind: 'world-event',
    title: 'Silver Seed Rain',
    detail:
      'Windborne seeds drift across the continent; gardeners trade notes before planting only those suited to each biome.',
    icon: '🌱',
    durationDays: EVENT_SLOT_DAYS,
    reward: { resource: 'provisions', amount: 6 },
  },
  {
    id: 'travelling-tiny-theatre',
    kind: 'festival',
    title: 'Travelling Tiny Theatre',
    detail:
      'A folding puppet stage arrives by rail, ferry, lift, and skiff with a new play about the town’s most recent construction.',
    icon: '🎭',
    durationDays: EVENT_SLOT_DAYS,
    reward: { resource: 'timber', amount: 6 },
  },
] as const;

const RESOURCE_IDS = new Set(TOWN_RESOURCES.map((resource) => resource.id));
const RESIDENT_BY_ID = new Map(
  ALL_TOWN_RESIDENTS.map((resident) => [resident.id, resident]),
);
const QUEST_BY_ID = new Map(ALL_TOWN_QUESTS.map((quest) => [quest.id, quest]));
const CHRONICLE_KINDS = new Set<TownChronicleKind>([
  'session',
  'project',
  'quest',
  'resident',
  'festival',
  'ecology',
]);

function clampNumber(value: unknown, minimum: number, maximum: number) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return minimum;
  return Math.min(maximum, Math.max(minimum, number));
}

function clampInteger(value: unknown, minimum: number, maximum: number) {
  return Math.round(clampNumber(value, minimum, maximum));
}

function isBiomeId(value: unknown): value is BiomeId {
  return typeof value === 'string' && BIOME_IDS.includes(value as BiomeId);
}

function safeText(value: unknown, maximum = TEXT_CAP) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, ' ')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximum);
}

export function sanitizeTownTaskTitle(value: unknown) {
  return safeText(value, TASK_TITLE_CAP);
}

function validStableId(value: unknown) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 100 &&
    /^[a-z0-9][a-z0-9:_-]*$/i.test(value)
  );
}

function safeDate(value?: Date | string) {
  const date =
    value instanceof Date
      ? new Date(value.getTime())
      : new Date(value ?? Date.now());
  return Number.isFinite(date.getTime()) ? date : new Date();
}

function normalizeIsoDate(value: unknown) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function defaultSettlement(biome: BiomeId): TownSettlementState {
  return { biome, stage: 0, progress: 0, sessions: 0, minutes: 0 };
}

function defaultEcology(biome: BiomeId): TownEcologyState {
  const offset = BIOME_IDS.indexOf(biome) % 4;
  return {
    biome,
    flora: 10 + offset,
    fauna: 8 + offset,
    harmony: 10,
  };
}

export function createDefaultLivingTownState(): LivingTownState {
  return {
    version: 1,
    resources: {
      timber: 0,
      stone: 0,
      provisions: 0,
      lore: 0,
      glow: 0,
    },
    settlements: BIOME_IDS.map(defaultSettlement),
    bonds: [],
    quests: [],
    ecology: BIOME_IDS.map(defaultEcology),
    chronicle: [],
    recentSessionIds: [],
  };
}

function normalizeSettlements(value: unknown): TownSettlementState[] {
  const candidates = Array.isArray(value) ? value : [];
  const byBiome = new Map<BiomeId, TownSettlementState>();
  for (const item of candidates.slice(0, BIOME_IDS.length * 3)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TownSettlementState>;
    if (!isBiomeId(candidate.biome) || byBiome.has(candidate.biome)) continue;
    const definition = LIVING_TOWNS[candidate.biome];
    const stage = clampInteger(candidate.stage, 0, definition.stages.length);
    const project = definition.stages[stage];
    byBiome.set(candidate.biome, {
      biome: candidate.biome,
      stage,
      progress: project
        ? clampInteger(candidate.progress, 0, project.workRequired - 1)
        : 0,
      sessions: clampInteger(candidate.sessions, 0, SESSION_COUNT_CAP),
      minutes: clampInteger(candidate.minutes, 0, MINUTE_COUNT_CAP),
    });
  }
  return BIOME_IDS.map(
    (biome) => byBiome.get(biome) ?? defaultSettlement(biome),
  );
}

function normalizeBonds(value: unknown): ResidentBondState[] {
  const candidates = Array.isArray(value) ? value : [];
  const byId = new Map<string, ResidentBondState>();
  for (const item of candidates.slice(0, ALL_TOWN_RESIDENTS.length * 3)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<ResidentBondState>;
    if (typeof candidate.id !== 'string' || !RESIDENT_BY_ID.has(candidate.id))
      continue;
    const xp = clampInteger(candidate.xp, 0, BOND_XP_CAP);
    const lastTalkAt = normalizeIsoDate(candidate.lastTalkAt);
    const existing = byId.get(candidate.id);
    const newestTalk =
      lastTalkAt && (!existing?.lastTalkAt || lastTalkAt > existing.lastTalkAt)
        ? lastTalkAt
        : existing?.lastTalkAt;
    byId.set(candidate.id, {
      id: candidate.id,
      xp: Math.max(xp, existing?.xp ?? 0),
      ...(newestTalk ? { lastTalkAt: newestTalk } : {}),
    });
  }
  return [...byId.values()].filter((bond) => bond.xp > 0);
}

function normalizeQuests(value: unknown): TownQuestState[] {
  const candidates = Array.isArray(value) ? value : [];
  const byId = new Map<string, TownQuestState>();
  for (const item of candidates.slice(0, ALL_TOWN_QUESTS.length * 3)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TownQuestState>;
    if (typeof candidate.id !== 'string') continue;
    const definition = QUEST_BY_ID.get(candidate.id);
    if (!definition) continue;
    const progress = clampInteger(candidate.progress, 0, definition.target);
    const existing = byId.get(candidate.id);
    const nextProgress = Math.max(progress, existing?.progress ?? 0);
    const next = {
      id: candidate.id,
      progress: nextProgress,
      pinned: candidate.pinned === true || existing?.pinned === true,
      claimed:
        nextProgress >= definition.target &&
        (candidate.claimed === true || existing?.claimed === true),
    };
    byId.set(candidate.id, next);
  }
  let pinnedFound = false;
  return [...byId.values()]
    .map((quest) => {
      if (!quest.pinned) return quest;
      if (pinnedFound) return { ...quest, pinned: false };
      pinnedFound = true;
      return quest;
    })
    .filter((quest) => quest.progress > 0 || quest.pinned || quest.claimed);
}

function normalizeEcology(value: unknown): TownEcologyState[] {
  const candidates = Array.isArray(value) ? value : [];
  const byBiome = new Map<BiomeId, TownEcologyState>();
  for (const item of candidates.slice(0, BIOME_IDS.length * 3)) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TownEcologyState>;
    if (!isBiomeId(candidate.biome) || byBiome.has(candidate.biome)) continue;
    byBiome.set(candidate.biome, {
      biome: candidate.biome,
      flora: clampInteger(candidate.flora, 0, ECOLOGY_CAP),
      fauna: clampInteger(candidate.fauna, 0, ECOLOGY_CAP),
      harmony: clampInteger(candidate.harmony, 0, ECOLOGY_CAP),
    });
  }
  return BIOME_IDS.map((biome) => byBiome.get(biome) ?? defaultEcology(biome));
}

function normalizeChronicle(value: unknown): TownChronicleEntry[] {
  const candidates = Array.isArray(value)
    ? value.slice(-CHRONICLE_CAP * 3)
    : [];
  const seen = new Set<string>();
  const newestFirst: TownChronicleEntry[] = [];
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const item = candidates[index];
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TownChronicleEntry>;
    if (
      !validStableId(candidate.id) ||
      seen.has(candidate.id as string) ||
      !isBiomeId(candidate.biome) ||
      typeof candidate.kind !== 'string' ||
      !CHRONICLE_KINDS.has(candidate.kind as TownChronicleKind)
    )
      continue;
    const at = normalizeIsoDate(candidate.at);
    const title = safeText(candidate.title, TASK_TITLE_CAP);
    const detail = safeText(candidate.detail);
    if (!at || !title || !detail) continue;
    seen.add(candidate.id as string);
    newestFirst.push({
      id: candidate.id as string,
      at,
      biome: candidate.biome,
      kind: candidate.kind as TownChronicleKind,
      title,
      detail,
    });
    if (newestFirst.length >= CHRONICLE_CAP) break;
  }
  return newestFirst.reverse();
}

function normalizeRecentSessionIds(value: unknown) {
  const candidates = Array.isArray(value)
    ? value.slice(-RECENT_SESSION_CAP * 3)
    : [];
  const seen = new Set<string>();
  const newestFirst: string[] = [];
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const id = normalizeSessionId(candidates[index]);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    newestFirst.push(id);
    if (newestFirst.length >= RECENT_SESSION_CAP) break;
  }
  return newestFirst.reverse();
}

export function normalizeLivingTownState(value: unknown): LivingTownState {
  if (!value || typeof value !== 'object')
    return createDefaultLivingTownState();
  const candidate = value as Partial<LivingTownState>;
  const rawResources =
    candidate.resources && typeof candidate.resources === 'object'
      ? candidate.resources
      : {};
  const resources = Object.fromEntries(
    TOWN_RESOURCES.map(({ id }) => [
      id,
      clampInteger(
        (rawResources as Partial<Record<TownResourceId, unknown>>)[id],
        0,
        RESOURCE_CAP,
      ),
    ]),
  ) as Record<TownResourceId, number>;
  return {
    version: 1,
    resources,
    settlements: normalizeSettlements(candidate.settlements),
    bonds: normalizeBonds(candidate.bonds),
    quests: normalizeQuests(candidate.quests),
    ecology: normalizeEcology(candidate.ecology),
    chronicle: normalizeChronicle(candidate.chronicle),
    recentSessionIds: normalizeRecentSessionIds(candidate.recentSessionIds),
  };
}

export function getTownSettlementState(
  state: LivingTownState,
  biome: BiomeId,
): TownSettlementState {
  return (
    state.settlements.find((item) => item.biome === biome) ??
    defaultSettlement(biome)
  );
}

export function getTownEcologyState(
  state: LivingTownState,
  biome: BiomeId,
): TownEcologyState {
  return (
    state.ecology.find((item) => item.biome === biome) ?? defaultEcology(biome)
  );
}

export function getTownQuestState(
  state: LivingTownState,
  questId: string,
): TownQuestState {
  return (
    state.quests.find((item) => item.id === questId) ?? {
      id: questId,
      progress: 0,
      pinned: false,
      claimed: false,
    }
  );
}

export function getResidentBondState(
  state: LivingTownState,
  residentId: string,
): ResidentBondState {
  return (
    state.bonds.find((item) => item.id === residentId) ?? {
      id: residentId,
      xp: 0,
    }
  );
}

function normalizeSessionId(value: unknown) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return id.length > 0 && id.length <= 80 && /^[a-z0-9][a-z0-9:_-]*$/i.test(id)
    ? id
    : null;
}

function hashString(value: string) {
  let hash = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor;
}

export function getCurrentTownEvent(
  _state: LivingTownState,
  at: Date | string = new Date(),
): CurrentTownEvent {
  const date = safeDate(at);
  const utcDay = Math.floor(
    (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
      EVENT_EPOCH_MS) /
      DAY_MS,
  );
  const slot = Math.floor(utcDay / EVENT_SLOT_DAYS);
  const event =
    TOWN_EVENTS[
      positiveModulo(
        hashString(`moss-minutes:event:${slot}`),
        TOWN_EVENTS.length,
      )
    ];
  const possibleBiomes = event.biomes?.length ? event.biomes : BIOME_IDS;
  const biome =
    possibleBiomes[
      positiveModulo(hashString(`${event.id}:${slot}`), possibleBiomes.length)
    ];
  const startsAt = new Date(EVENT_EPOCH_MS + slot * EVENT_SLOT_DAYS * DAY_MS);
  const endsAt = new Date(startsAt.getTime() + event.durationDays * DAY_MS);
  return {
    ...event,
    instanceId: `${event.id}-${slot}`,
    biome,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  };
}

function mergeRewards(rewards: readonly ResourceReward[]) {
  const merged = new Map<TownResourceId, number>();
  for (const reward of rewards) {
    if (!RESOURCE_IDS.has(reward.resource)) continue;
    merged.set(
      reward.resource,
      clampInteger(
        (merged.get(reward.resource) ?? 0) + reward.amount,
        0,
        RESOURCE_CAP,
      ),
    );
  }
  return TOWN_RESOURCES.flatMap(({ id }) => {
    const amount = merged.get(id) ?? 0;
    return amount > 0 ? [{ resource: id, amount }] : [];
  });
}

function applyRewards(
  resources: Record<TownResourceId, number>,
  rewards: readonly ResourceReward[],
) {
  const next = { ...resources };
  for (const reward of mergeRewards(rewards)) {
    next[reward.resource] = clampInteger(
      next[reward.resource] + reward.amount,
      0,
      RESOURCE_CAP,
    );
  }
  return next;
}

function upsertQuestState(states: TownQuestState[], next: TownQuestState) {
  const index = states.findIndex((item) => item.id === next.id);
  if (index < 0) return [...states, next];
  const copy = [...states];
  copy[index] = next;
  return copy;
}

function upsertBondState(states: ResidentBondState[], next: ResidentBondState) {
  const index = states.findIndex((item) => item.id === next.id);
  if (index < 0) return [...states, next];
  const copy = [...states];
  copy[index] = next;
  return copy;
}

function appendChronicle(
  entries: TownChronicleEntry[],
  entry: TownChronicleEntry,
) {
  return [...entries.filter((item) => item.id !== entry.id), entry].slice(
    -CHRONICLE_CAP,
  );
}

function questProgressAfterSession(
  definition: TownQuestDefinition,
  current: TownQuestState,
  sessionMinutes: number,
  settlement: TownSettlementState,
  ecology: TownEcologyState,
  bonds: ResidentBondState[],
) {
  if (current.claimed || settlement.stage < definition.unlockStage)
    return current.progress;
  switch (definition.kind) {
    case 'sessions':
      return current.progress + 1;
    case 'minutes':
      return current.progress + sessionMinutes;
    case 'settlement':
      return settlement.stage;
    case 'ecology':
      return ecology.harmony;
    case 'bond': {
      if (definition.residentId)
        return bonds.find((bond) => bond.id === definition.residentId)?.xp ?? 0;
      const residents = LIVING_TOWNS[definition.biome].residents;
      return Math.max(
        0,
        ...residents.map(
          (resident) => bonds.find((bond) => bond.id === resident.id)?.xp ?? 0,
        ),
      );
    }
  }
}

export function advanceLivingTownAfterSession(
  value: LivingTownState,
  input: LivingTownSessionInput,
): LivingTownAdvanceResult {
  const state = normalizeLivingTownState(value);
  const biome = isBiomeId(input.biome) ? input.biome : 'meadow';
  const sessionId = normalizeSessionId(input.sessionId);
  if (sessionId && state.recentSessionIds.includes(sessionId)) {
    return {
      state,
      summary: 'That focus session is already part of the town.',
      rewards: [],
      completedProjectIds: [],
      advancedQuestIds: [],
      residentId: null,
      chronicleEntry:
        state.chronicle.find((entry) => entry.id === `session-${sessionId}`) ??
        null,
      duplicate: true,
    };
  }
  const minutes = clampInteger(input.minutes, 1, 240);
  const completedAt = safeDate(input.completedAt);
  const definition = LIVING_TOWNS[biome];
  const settlement = { ...getTownSettlementState(state, biome) };
  const completedProjectIds: string[] = [];
  const effort = clampInteger(Math.ceil(minutes / 5), 1, 48);
  let work = clampInteger(Math.round(minutes * 0.9) + effort, 4, 100);
  while (work > 0 && settlement.stage < definition.stages.length) {
    const project = definition.stages[settlement.stage];
    const remaining = project.workRequired - settlement.progress;
    if (work < remaining) {
      settlement.progress += work;
      work = 0;
    } else {
      work -= remaining;
      settlement.progress = 0;
      settlement.stage += 1;
      completedProjectIds.push(project.id);
    }
  }
  settlement.sessions = clampInteger(
    settlement.sessions + 1,
    0,
    SESSION_COUNT_CAP,
  );
  settlement.minutes = clampInteger(
    settlement.minutes + minutes,
    0,
    MINUTE_COUNT_CAP,
  );

  const ecology = { ...getTownEcologyState(state, biome) };
  ecology.flora = clampInteger(
    ecology.flora + 1 + Math.ceil(effort / 5),
    0,
    100,
  );
  ecology.fauna = clampInteger(
    ecology.fauna + (settlement.sessions % 2 === 0 ? 2 : 1),
    0,
    100,
  );
  ecology.harmony = clampInteger(
    ecology.harmony + 1 + (minutes >= 25 ? 1 : 0) + (minutes >= 45 ? 1 : 0),
    0,
    100,
  );

  let bonds = [...state.bonds];
  const unlockedResidents = definition.residents.filter(
    (resident) => resident.unlockStage <= settlement.stage,
  );
  const resident =
    unlockedResidents[(settlement.sessions - 1) % unlockedResidents.length] ??
    null;
  if (resident) {
    const oldBond = getResidentBondState(state, resident.id);
    bonds = upsertBondState(bonds, {
      ...oldBond,
      xp: clampInteger(
        oldBond.xp + Math.max(1, Math.ceil(minutes / 12)),
        0,
        BOND_XP_CAP,
      ),
    });
  }

  const event = getCurrentTownEvent(state, completedAt);
  const baseRewards: ResourceReward[] = [
    { resource: definition.resourceAffinity[0], amount: 2 + effort * 2 },
    { resource: definition.resourceAffinity[1], amount: 1 + effort },
    { resource: 'provisions', amount: Math.max(1, Math.ceil(effort / 2)) },
    { resource: 'lore', amount: completedProjectIds.length > 0 ? 4 : 1 },
  ];
  if (event.biome === biome) baseRewards.push(event.reward);
  const rewards = mergeRewards(baseRewards);

  const settlements = state.settlements.map((item) =>
    item.biome === biome ? settlement : item,
  );
  const ecologyStates = state.ecology.map((item) =>
    item.biome === biome ? ecology : item,
  );
  let quests = [...state.quests];
  const advancedQuestIds: string[] = [];
  for (const quest of definition.quests) {
    const current = getTownQuestState({ ...state, quests }, quest.id);
    const progress = clampInteger(
      questProgressAfterSession(
        quest,
        current,
        minutes,
        settlement,
        ecology,
        bonds,
      ),
      0,
      quest.target,
    );
    if (progress > current.progress) advancedQuestIds.push(quest.id);
    if (progress > 0 || current.pinned || current.claimed) {
      quests = upsertQuestState(quests, { ...current, progress });
    }
  }

  const taskTitle = sanitizeTownTaskTitle(input.taskTitle);
  const completedNames = completedProjectIds.map(
    (id) => definition.stages.find((stage) => stage.id === id)?.name ?? id,
  );
  const project = definition.stages[settlement.stage];
  const residentNote = resident ? `${resident.name} helped with the work.` : '';
  const eventNote =
    event.biome === biome ? ` ${event.title} added a festival bonus.` : '';
  const detail = completedNames.length
    ? `${completedNames.join(' and ')} opened in ${definition.name}. ${residentNote}${eventNote}`
    : `${project ? `${project.name} is now ${Math.round((settlement.progress / project.workRequired) * 100)}% complete.` : `${definition.name} is fully established.`} ${residentNote}${eventNote}`;
  const chronicleEntry: TownChronicleEntry = {
    id: sessionId
      ? `session-${sessionId}`
      : `session-${biome}-${settlement.sessions}-${Math.floor(completedAt.getTime() / 1000)}`,
    at: completedAt.toISOString(),
    biome,
    kind: completedProjectIds.length > 0 ? 'project' : 'session',
    title: safeText(
      taskTitle
        ? `Focused on “${taskTitle}”`
        : `A focused day in ${definition.name}`,
      TASK_TITLE_CAP,
    ),
    detail: safeText(detail),
  };
  const nextState: LivingTownState = {
    version: 1,
    resources: applyRewards(state.resources, rewards),
    settlements,
    bonds,
    quests,
    ecology: ecologyStates,
    chronicle: appendChronicle(state.chronicle, chronicleEntry),
    recentSessionIds: sessionId
      ? [
          ...state.recentSessionIds.filter((id) => id !== sessionId),
          sessionId,
        ].slice(-RECENT_SESSION_CAP)
      : state.recentSessionIds,
  };
  const summary = completedNames.length
    ? `${definition.name} completed ${completedNames.join(' and ')}; earned ${rewards.map((reward) => `${reward.amount} ${TOWN_RESOURCES.find((item) => item.id === reward.resource)?.label ?? reward.resource}`).join(', ')}.`
    : `${definition.name} advanced ${project?.name ?? 'its finished town'}; ${residentNote || 'the town kept growing.'}`;
  return {
    state: nextState,
    summary,
    rewards,
    completedProjectIds,
    advancedQuestIds,
    residentId: resident?.id ?? null,
    chronicleEntry,
    duplicate: false,
  };
}

export function pinLivingTownQuest(
  value: LivingTownState,
  questId: string,
  pinned = true,
): LivingTownState {
  const state = normalizeLivingTownState(value);
  if (!QUEST_BY_ID.has(questId)) return state;
  if (!pinned && !state.quests.some((quest) => quest.id === questId))
    return state;
  const current = getTownQuestState(state, questId);
  const quests = state.quests
    .map((quest) => ({ ...quest, pinned: pinned ? false : quest.pinned }))
    .filter((quest) => quest.progress > 0 || quest.pinned || quest.claimed);
  return {
    ...state,
    quests: upsertQuestState(quests, { ...current, pinned }),
  };
}

export function pinTownQuest(
  value: LivingTownState,
  questId: string | null,
): TownQuestPinResult {
  const state = normalizeLivingTownState(value);
  if (questId === null) {
    return {
      state: {
        ...state,
        quests: state.quests.map((quest) => ({ ...quest, pinned: false })),
      },
      pinnedQuestId: null,
      summary: 'Quest unpinned.',
    };
  }
  const definition = QUEST_BY_ID.get(questId);
  if (!definition) {
    return {
      state,
      pinnedQuestId: null,
      summary: 'That town quest no longer exists.',
    };
  }
  const settlement = getTownSettlementState(state, definition.biome);
  if (settlement.stage < definition.unlockStage) {
    return {
      state,
      pinnedQuestId: null,
      summary: `${definition.title} unlocks at settlement stage ${definition.unlockStage}.`,
    };
  }
  if (getTownQuestState(state, questId).claimed) {
    return {
      state,
      pinnedQuestId: null,
      summary: `${definition.title} is already complete.`,
    };
  }
  return {
    state: pinLivingTownQuest(state, questId, true),
    pinnedQuestId: questId,
    summary: `${definition.title} pinned to the town board.`,
  };
}

const RESIDENT_CONVERSATION_LINES = [
  'The next small piece matters more than the distant skyline.',
  'Leave room for a path nobody has imagined yet.',
  'A town remembers the hands that built it slowly.',
  'Good work changes the place, but it should also leave the place alive.',
  'Come back tomorrow. I think this street will have a new story by then.',
] as const;

export function talkToResident(
  value: LivingTownState,
  residentId: string,
  now: Date | string = new Date(),
): TalkToResidentResult {
  const state = normalizeLivingTownState(value);
  const resident = RESIDENT_BY_ID.get(residentId);
  const oldBond = getResidentBondState(state, residentId);
  if (!resident) {
    return {
      state,
      talked: false,
      summary: 'That resident is not in the atlas.',
      residentId,
      bond: oldBond,
    };
  }
  const settlement = getTownSettlementState(state, resident.biome);
  if (settlement.stage < resident.unlockStage) {
    return {
      state,
      talked: false,
      summary: `${resident.name} arrives when ${LIVING_TOWNS[resident.biome].name} reaches stage ${resident.unlockStage}.`,
      residentId,
      bond: oldBond,
    };
  }
  const date = safeDate(now);
  const day = date.toISOString().slice(0, 10);
  const lastTalkDay = oldBond.lastTalkAt?.slice(0, 10);
  const line =
    RESIDENT_CONVERSATION_LINES[
      hashString(`${resident.id}:${day}`) % RESIDENT_CONVERSATION_LINES.length
    ];
  // Treat a future timestamp as already used as well. This keeps a clock
  // rollback or a malformed synced value from granting repeated daily XP.
  if (lastTalkDay && lastTalkDay >= day) {
    return {
      state,
      talked: false,
      summary: `${resident.name}: “${line}”`,
      residentId,
      bond: oldBond,
    };
  }
  const bond: ResidentBondState = {
    ...oldBond,
    xp: clampInteger(oldBond.xp + 1, 0, BOND_XP_CAP),
    lastTalkAt: date.toISOString(),
  };
  const chronicleEntry: TownChronicleEntry = {
    id: `resident-${resident.id}-${day.replaceAll('-', '')}`,
    at: date.toISOString(),
    biome: resident.biome,
    kind: 'resident',
    title: `A conversation with ${resident.name}`,
    detail: safeText(`${resident.role}: “${line}”`),
  };
  let quests = [...state.quests];
  for (const quest of LIVING_TOWNS[resident.biome].quests) {
    if (
      quest.kind !== 'bond' ||
      quest.residentId !== resident.id ||
      settlement.stage < quest.unlockStage
    )
      continue;
    const current = getTownQuestState(state, quest.id);
    quests = upsertQuestState(quests, {
      ...current,
      progress: clampInteger(
        Math.max(current.progress, bond.xp),
        0,
        quest.target,
      ),
    });
  }
  return {
    state: {
      ...state,
      bonds: upsertBondState(state.bonds, bond),
      quests,
      chronicle: appendChronicle(state.chronicle, chronicleEntry),
    },
    talked: true,
    summary: `${resident.name}: “${line}” (+1 bond XP)`,
    residentId,
    bond,
    chronicleEntry,
  };
}

export function claimLivingTownQuest(
  value: LivingTownState,
  questId: string,
  claimedAt: Date | string = new Date(),
): TownQuestClaimResult {
  const state = normalizeLivingTownState(value);
  const definition = QUEST_BY_ID.get(questId);
  if (!definition)
    return {
      state,
      claimed: false,
      summary: 'That town quest no longer exists.',
      rewards: [],
    };
  const current = getTownQuestState(state, questId);
  if (current.claimed)
    return {
      state,
      claimed: false,
      summary: 'That reward was already collected.',
      rewards: [],
    };
  if (
    getTownSettlementState(state, definition.biome).stage <
    definition.unlockStage
  )
    return {
      state,
      claimed: false,
      summary: 'That quest has not unlocked yet.',
      rewards: [],
    };
  if (current.progress < definition.target)
    return {
      state,
      claimed: false,
      summary: 'That quest is still in progress.',
      rewards: [],
    };
  const at = safeDate(claimedAt);
  const chronicleEntry: TownChronicleEntry = {
    id: `quest-${definition.id}-${Math.floor(at.getTime() / 1000)}`,
    at: at.toISOString(),
    biome: definition.biome,
    kind: 'quest',
    title: definition.title,
    detail: safeText(
      `The town celebrated this completed quest and shared its reward.`,
    ),
  };
  const rewards = mergeRewards(definition.reward);
  return {
    state: {
      ...state,
      resources: applyRewards(state.resources, rewards),
      quests: upsertQuestState(state.quests, {
        ...current,
        progress: definition.target,
        pinned: false,
        claimed: true,
      }),
      chronicle: appendChronicle(state.chronicle, chronicleEntry),
    },
    claimed: true,
    summary: `${definition.title} complete — the reward is now in the town stores.`,
    rewards,
    chronicleEntry,
  };
}

export function claimTownQuest(
  value: LivingTownState,
  questId: string,
  now: Date | string = new Date(),
) {
  return claimLivingTownQuest(value, questId, now);
}
