'use client';

import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CalendarDays,
  Building2,
  Check,
  ChevronRight,
  Crown,
  Expand,
  Flame,
  Footprints,
  Gift,
  Hammer,
  Leaf,
  LockKeyhole,
  LogIn,
  LogOut,
  Mail,
  Map as MapIcon,
  MessageCircle,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Shuffle,
  Sparkles,
  Sprout,
  Star,
  Timer,
  Trophy,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { AtlasMap } from '@/components/atlas-map';
import { FirstRunGuide } from '@/components/first-run-guide';
import type { PipActivity } from '@/components/infinite-world';
import { PeacefulAudioControl } from '@/components/peaceful-audio-control';
import {
  advanceGuestProgressAfterSession,
  createDefaultGuestProgressState,
  normalizeGuestProgressState,
  recordGuestSecret,
  type GuestProgressState,
} from '@/components/guest-progress';
import { LivingTownPanel, type TownTab } from '@/components/living-town-panel';
import { ProgressObservatory } from '@/components/progress-observatory';
import {
  acceptTownCommission,
  advanceLivingTownAfterSession,
  ALL_TOWN_RESIDENTS,
  claimTownCommission,
  claimTownQuest,
  getLivingTownVisualState,
  getTownSettlementState,
  LIVING_TOWNS,
  pinTownQuest,
  startContinentalWork,
  startTownBlueprint,
  startTownExpedition,
  talkToResident,
  TOWN_RESOURCES,
  visitTownHotspot,
  type LivingTownActionResult,
  type LivingTownAdvanceResult,
  type LivingTownState,
} from '@/components/living-town';
import { WorldSystemsPanel } from '@/components/world-systems-panel';
import {
  BIOME_ATLAS,
  BIOME_BY_ID,
  configForBiome,
  DEFAULT_WORLD_CONFIG,
  type BiomeId,
  type WorldConfig,
} from '@/components/world-config';
import {
  normalizeWorldQualityMode,
  WORLD_QUALITY_OPTIONS,
  WORLD_QUALITY_STORAGE_KEY,
  type WorldQualityMode,
} from '@/components/world-performance';
import {
  createDefaultWorldSystemState,
  DECORATIONS,
  normalizeWorldSystemState,
  TRANSIT_ROUTES,
  weatherAfterSession,
  WILDLIFE,
  type DecorationKind,
  type SeasonId,
  type TransitId,
  type WorldSystemState,
} from '@/components/world-systems';
import {
  ACTIVE_TIMER_STORAGE_KEY,
  createPendingWorldMutation,
  enqueueProgressMutation,
  GUEST_IMPORT_REVISION_STORAGE_KEY,
  GUEST_IMPORT_SOURCE_STORAGE_KEY,
  guestImportRevision,
  isProgressMutationPending,
  markProgressMutationAttempt,
  markProgressMutationSynced,
  markWorldMutationAttempt,
  mergeRecoveredWorldWithPending,
  normalizePendingWorldMutation,
  normalizeProgressOutbox,
  persistenceScopeForUser,
  PROGRESS_OUTBOX_STORAGE_KEY,
  removeProgressMutation,
  resolveActiveTimerSnapshot,
  scopedPersistenceStorageKey,
  WORLD_OUTBOX_STORAGE_KEY,
  type PendingWorldMutation,
  type ProgressOutboxItem,
} from '@/lib/focus-persistence';

const InfiniteWorld = lazy(() =>
  import('@/components/infinite-world').then((module) => ({
    default: module.InfiniteWorld,
  })),
);

type BuildJob = {
  label: string;
  action: string;
  done: string;
  icon: string;
};

type InitialUser = {
  userId: string;
  email: string;
  displayName: string;
};

type DashboardData = {
  account: InitialUser;
  profile: {
    xp: number;
    level: number;
    title: string;
    xpIntoLevel: number;
    xpForNextLevel: number;
    streakDays: number;
    longestStreak: number;
    totalSessions: number;
    totalMinutes: number;
    totalDetails: number;
    secretsFound: string[];
    unlockedDetails: number;
    chapter: number;
  };
  activity: Array<{ date_key: string; sessions: number; minutes: number }>;
  biomes: Record<
    BiomeId,
    { details: number; minutes: number; sessions: number }
  >;
  recent: Array<{
    id: string;
    biome: BiomeId;
    task_title: string | null;
    town_summary: string | null;
    date_key: string;
    focus_minutes: number;
    xp_earned: number;
    completed_at: string;
  }>;
  award: { xp: number; label: string } | null;
};

type FocusAppProps = {
  authConfigured: boolean;
  initialUser: InitialUser | null;
  signInPath: string;
  signOutPath: string;
};

type PlayerWorldLocation = {
  biome: BiomeId;
  location: string;
  x: number;
  z: number;
};

const chapterJob = (
  icon: string,
  label: string,
  action: string,
  done: string,
): BuildJob => ({ icon, label, action, done });

const CHAPTER_OPENING: BuildJob[] = [
  chapterJob(
    '🧬',
    'Read this chapter’s contour lines',
    'Finding the next buildable pocket in the map seed',
    'A precise new parcel appeared on Pip’s plan',
  ),
  chapterJob(
    '📍',
    'Stake the next town edge',
    'Tapping tiny survey pegs into the soil',
    'The chapter now has a clear footprint',
  ),
  chapterJob(
    '👣',
    'Extend the walking route',
    'Testing every bend with very small boots',
    'A new route joins the town without a seam',
  ),
  chapterJob(
    '🪨',
    'Set individual footing stones',
    'Leveling each stone before choosing the next',
    'Another foundation course sits firmly in the terrain',
  ),
  chapterJob(
    '🪵',
    'Join the floorboards',
    'Fitting boards around doors, hearths, and stairwells',
    'The newest rooms have a walkable floor',
  ),
  chapterJob(
    '🧱',
    'Raise the wall frames',
    'Lifting one post, brace, and lintel at a time',
    'A fresh part of the town has a visible skeleton',
  ),
  chapterJob(
    '🪟',
    'Cut doors and windows',
    'Framing every opening instead of painting it on',
    'Doors and mullioned windows now have real depth',
  ),
  chapterJob(
    '🪜',
    'Fit stairs and the upper landing',
    'Checking every tread against Pip’s stride',
    'Another vertical route can be explored',
  ),
];

const BIOME_CHAPTER_JOBS: Record<BiomeId, BuildJob[]> = {
  meadow: [
    chapterJob(
      '🌿',
      'Lay the glasshouse curb',
      'Setting eighteen low stones around the growing beds',
      'The glasshouse has a measured stone perimeter',
    ),
    chapterJob(
      '🏗️',
      'Raise the iron glasshouse ribs',
      'Joining every slender post at the roof ridge',
      'A complete greenhouse frame stands beside the lane',
    ),
    chapterJob(
      '🪟',
      'Glaze the greenhouse',
      'Sliding translucent panes between the ribs',
      'The seed house catches the meadow light',
    ),
    chapterJob(
      '🪴',
      'Build the seed beds',
      'Boxing six beds and planting sprouts one by one',
      'Rows of tiny crops fill the greenhouse',
    ),
    chapterJob(
      '🍯',
      'Stack the apiary',
      'Adding each painted hive tier and rain cap',
      'Five beehives line the garden path',
    ),
    chapterJob(
      '🪨',
      'Curve the creek bridge',
      'Bending separate planks over the low water',
      'A bowed timber crossing links the hedged lanes',
    ),
    chapterJob(
      '🌬️',
      'Tune the meadow windmill',
      'Balancing the hub and four timber sails',
      'Millie the windmill turns above Mosswick',
    ),
    chapterJob(
      '🚂',
      'Extend the pocket railway',
      'Spacing sleepers, rails, and one red engine',
      'The meadow train has another finished stretch',
    ),
    chapterJob(
      '🌼',
      'Plant the kitchen gardens',
      'Tucking flowers and herbs into individual planters',
      'The hall’s threshold looks lived in',
    ),
    chapterJob(
      '🌳',
      'Thicken the hedgerows',
      'Letting moisture choose each tree and shrub',
      'Mosswick’s green boundary has deepened',
    ),
  ],
  alpine: [
    chapterJob(
      '🪨',
      'Lay the switchback slabs',
      'Turning thirty-four stones up the snowy grade',
      'A climbable zig-zag reaches the high platform',
    ),
    chapterJob(
      '🏔️',
      'Stack the observatory drums',
      'Seating tapered stone rings into the slope',
      'The mountain observatory has a sturdy tower',
    ),
    chapterJob(
      '❄️',
      'Cap the ledges with snow',
      'Dusting each masonry tier without burying the windows',
      'Snow defines every observatory level',
    ),
    chapterJob(
      '🪟',
      'Fit the high windows',
      'Aiming six panes at different ridgelines',
      'The round tower looks out in every direction',
    ),
    chapterJob(
      '🌐',
      'Close the observatory dome',
      'Joining the slate shell around its viewing slit',
      'A dark dome crowns Cloudstep Peaks',
    ),
    chapterJob(
      '🔭',
      'Mount the brass telescope',
      'Balancing the long barrel on its turning cradle',
      'The telescope points above the treeline',
    ),
    chapterJob(
      '♨️',
      'Ring the hot spring',
      'Placing twenty-two warm stones around the water',
      'A sheltered spring steams below the tower',
    ),
    chapterJob(
      '🚩',
      'Set the snow-route poles',
      'Marking the safe line back to the lodge',
      'Seven bright poles guide winter walkers',
    ),
    chapterJob(
      '🪵',
      'Weatherproof the expedition lodge',
      'Fitting slate, timber trim, and a deep chimney',
      'The lodge is ready for another mountain night',
    ),
    chapterJob(
      '🌲',
      'Plant the high spruce line',
      'Giving every conifer a stable patch of slope',
      'A darker alpine grove frames the basin',
    ),
  ],
  autumn: [
    chapterJob(
      '🌳',
      'Spread the ancient roots',
      'Turning twelve great roots through the copper soil',
      'The hollow library grips the hillside',
    ),
    chapterJob(
      '🪵',
      'Stack the hollow trunk rooms',
      'Joining six irregular timber chambers',
      'Copperleaf’s library tower has taken shape',
    ),
    chapterJob(
      '🚪',
      'Carve the library doorway',
      'Framing a snug entrance inside the bark',
      'The hollow tree can welcome readers',
    ),
    chapterJob(
      '📚',
      'Fit the circular bookshelves',
      'Leveling shelves around the inside curve',
      'Book ledges wrap the library trunk',
    ),
    chapterJob(
      '🪜',
      'Wind the spiral stair',
      'Adding eighteen treads around the old tree',
      'A stair curls toward the canopy room',
    ),
    chapterJob(
      '🪵',
      'Build the reading deck',
      'Bracing a round platform between the branches',
      'A high reading terrace overlooks Ambervale',
    ),
    chapterJob(
      '🍂',
      'Grow the copper canopy',
      'Placing branch crowns in warm layers',
      'The library wears a broad autumn roof',
    ),
    chapterJob(
      '🎃',
      'Roll in the pumpkin ring',
      'Settling twenty pumpkins around the roots',
      'A harvest circle brightens the library green',
    ),
    chapterJob(
      '🍄',
      'Tuck in woodland oddities',
      'Hiding tiny fungi between roots and path stones',
      'The understorey rewards careful explorers',
    ),
    chapterJob(
      '🍁',
      'Scatter the late leaves',
      'Letting the breeze choose every last accent',
      'Ambervale’s chapter ends in copper light',
    ),
  ],
  coastal: [
    chapterJob(
      '🪵',
      'Lay the harbor pier planks',
      'Fitting thirty boards above the cove',
      'A long timber pier reaches the water',
    ),
    chapterJob(
      '⚓',
      'Drive the pier piles',
      'Setting paired posts beneath every fifth plank',
      'The working dock has a believable structure',
    ),
    chapterJob(
      '🌊',
      'Mark the tide line',
      'Placing stones and buoys along the shallows',
      'The cove edge reads clearly from shore',
    ),
    chapterJob(
      '🗼',
      'Stack the lighthouse tiers',
      'Tapering six masonry rings toward the sky',
      'Tideglass has a tall striped beacon tower',
    ),
    chapterJob(
      '🪟',
      'Glaze the lantern room',
      'Wrapping clear panes around the lamp',
      'The beacon chamber catches the sea light',
    ),
    chapterJob(
      '🫶',
      'Build the balcony rail',
      'Spacing twenty iron posts around the lantern',
      'A narrow gallery circles the lighthouse',
    ),
    chapterJob(
      '💡',
      'Aim the turning beacon',
      'Balancing a warm beam on its rotating spindle',
      'The lighthouse sweeps the cove in real time',
    ),
    chapterJob(
      '⛵',
      'Assemble the harbor boat',
      'Joining hull sides, mast, deck, and sail',
      'A complete little sailboat rests by the pier',
    ),
    chapterJob(
      '🛠️',
      'Finish the harbor house trim',
      'Painting teal rails, shutters, and rainwork',
      'The climbable house belongs to the coast',
    ),
    chapterJob(
      '🟠',
      'String the working buoys',
      'Placing ten alternating markers by hand',
      'The harbor route is ready for small craft',
    ),
  ],
  moonlit: [
    chapterJob(
      '⭐',
      'Map the constellation stones',
      'Setting thirty markers in widening star rings',
      'A celestial path circles the hollow',
    ),
    chapterJob(
      '🌙',
      'Fill the moonwell',
      'Pouring luminous water into the dark basin',
      'The moonwell reflects Starfall’s sky',
    ),
    chapterJob(
      '🪨',
      'Build the moonwell ring',
      'Fitting twenty-two slate blocks around the glow',
      'A hand-built rim contains the light',
    ),
    chapterJob(
      '💎',
      'Grow the crystal garden',
      'Raising forty-two differently angled shards',
      'A violet crystal field surrounds the well',
    ),
    chapterJob(
      '🕯️',
      'Raise the stargazer pillars',
      'Setting six lamps at the cardinal paths',
      'Crystal lights mark the moonwell approaches',
    ),
    chapterJob(
      '🌐',
      'Assemble the armillary',
      'Balancing three copper rings around a crystal star',
      'The little sky model turns above its plinth',
    ),
    chapterJob(
      '🍄',
      'Plant the glowing fungi',
      'Tucking eighteen luminous caps around the circle',
      'A soft fungal halo fills the undergrowth',
    ),
    chapterJob(
      '🪟',
      'Light the astronomers’ house',
      'Fitting blue panes and copper interior accents',
      'The two-storey house glows beside the garden',
    ),
    chapterJob(
      '🌌',
      'Tune the night atmosphere',
      'Balancing stars, fireflies, and deep fog',
      'Starfall keeps its details readable after dark',
    ),
    chapterJob(
      '🔭',
      'Align the stargazing terrace',
      'Turning the final rail toward the brightest gap',
      'The hollow has a quiet place to watch the sky',
    ),
  ],
  coral: [
    chapterJob(
      '🌊',
      'Sound the reef shelf',
      'Finding safe foundations beneath the blue water',
      'Pearlwake’s coral shelf has a mapped edge',
    ),
    chapterJob(
      '🪸',
      'Grow the living coral gates',
      'Branching bright coral one arm at a time',
      'A reef arcade rises around the lagoon',
    ),
    chapterJob(
      '🪼',
      'Set the shell observatory',
      'Joining pearly ribs around a glass viewing dome',
      'The reef has a dry room below the waterline',
    ),
    chapterJob(
      '🪟',
      'Glaze the submerged gallery',
      'Sealing curved blue panes between shell frames',
      'Visitors can look directly into the lagoon',
    ),
    chapterJob(
      '🪴',
      'Plant the kelp gardens',
      'Anchoring every ribbon of kelp to the seabed',
      'Green columns sway through the reef district',
    ),
    chapterJob(
      '🎉',
      'Build the lantern port',
      'Hanging pearl lights along the glass-bottom walk',
      'A luminous pier reaches the observation dome',
    ),
    chapterJob(
      '🐚',
      'Raise the nautilus homes',
      'Stacking spiral shell chambers above the tide',
      'Tiny ocean homes overlook Pearlwake',
    ),
    chapterJob(
      '🐠',
      'Release the reef fish',
      'Sending schools through arches and coral lanes',
      'The lagoon has a moving layer of life',
    ),
    chapterJob(
      '🪁',
      'Moor the manta ferry',
      'Shaping broad fins around a little passenger deck',
      'Pearlwake has a fantastical ferry',
    ),
    chapterJob(
      '🫧',
      'Mark the deep-water boundary',
      'Floating jewel buoys above the drop-off',
      'The aquatic district reads clearly on the atlas',
    ),
  ],
  volcanic: [
    chapterJob(
      '🌋',
      'Cut the caldera terraces',
      'Carving safe ledges into the black mountain',
      'Cinderheart has a climbable crater district',
    ),
    chapterJob(
      '🪨',
      'Stack the basalt citadel',
      'Locking dark hexagonal blocks into heatproof walls',
      'Emberforge Citadel stands above the lava',
    ),
    chapterJob(
      '🔥',
      'Open the communal forge',
      'Lighting a controlled orange heart beneath the anvils',
      'The forge glows without swallowing the town',
    ),
    chapterJob(
      '🌋',
      'Channel the lava canals',
      'Lining every molten branch with obsidian curbs',
      'Bright lava routes wind through the black rock',
    ),
    chapterJob(
      '🌉',
      'Span the ember bridge',
      'Bolting separate dark plates over the hottest channel',
      'A safe bridge crosses the molten river',
    ),
    chapterJob(
      '⚒️',
      'Fit the hammerworks',
      'Mounting bellows, anvils, tongs, and cooling troughs',
      'The forge reads as a working civic base',
    ),
    chapterJob(
      '🗼',
      'Raise the obsidian crown',
      'Tilting glass-black fins around the watchtower',
      'A sharp silhouette marks the caldera skyline',
    ),
    chapterJob(
      '🪨',
      'Plant the ash garden',
      'Nestling heat-loving stones and ember flowers',
      'Life has found pockets between the lava seams',
    ),
    chapterJob(
      '🌫️',
      'Vent the crater safely',
      'Opening small steam stacks around the rim',
      'The caldera breathes in gentle pulses',
    ),
    chapterJob(
      '🟠',
      'Light the evacuation route',
      'Setting amber beacons from forge to cool ground',
      'Every volcanic path has a visible way home',
    ),
  ],
  desert: [
    chapterJob(
      '🏜️',
      'Read the moving dunes',
      'Finding bedrock beneath the wind-shaped sand',
      'Sundial’s foundations will not drift',
    ),
    chapterJob(
      '🏛️',
      'Excavate the buried archive',
      'Brushing each sandstone course into view',
      'The Mirage Archive has emerged from the dune',
    ),
    chapterJob(
      '🌬️',
      'Raise the cooling wind towers',
      'Stacking vented blocks around shaded shafts',
      'Breezes now cross the caravan court',
    ),
    chapterJob(
      '☀️',
      'Assemble the giant sundial',
      'Aligning stone rays around a copper gnomon',
      'A working sun clock fills the central plaza',
    ),
    chapterJob(
      '🌴',
      'Plant the oasis court',
      'Placing palms, channels, and date baskets by hand',
      'A cool green room interrupts the dunes',
    ),
    chapterJob(
      '🐪',
      'Mark the caravan route',
      'Setting painted posts across the open sand',
      'Travelers can find the archive from afar',
    ),
    chapterJob(
      '⛺',
      'Pitch the market awnings',
      'Stretching colored cloth between low stone walls',
      'The caravanserai has a shaded trading lane',
    ),
    chapterJob(
      '🏺',
      'Stock the water arcade',
      'Arranging jars along the coolest interior wall',
      'The desert base looks prepared and inhabited',
    ),
    chapterJob(
      '🗿',
      'Raise the ruin obelisks',
      'Balancing carved stones beside the old stair',
      'Ancient markers frame the archive approach',
    ),
    chapterJob(
      '✨',
      'Tune the mirage glass',
      'Angling blue tiles to catch the horizon',
      'Sundial Expanse shimmers without hiding its paths',
    ),
  ],
  marsh: [
    chapterJob(
      '🪷',
      'Sound the bog channels',
      'Probing for firm ground beneath the reeds',
      'Glowfen’s safe water routes are mapped',
    ),
    chapterJob(
      '🪵',
      'Drive the stilt village piles',
      'Setting paired timber legs into the mud',
      'The commons stands above the wetland',
    ),
    chapterJob(
      '🌉',
      'Lay the crooked boardwalk',
      'Fitting individual planks around every pool',
      'A dry path winds through Glowfen',
    ),
    chapterJob(
      '🏠',
      'Raise the reed-roof houses',
      'Binding curved roofs over small workshop rooms',
      'The stilt village has a layered skyline',
    ),
    chapterJob(
      '🩷',
      'Grow the giant lily pads',
      'Opening broad leaves across the quiet water',
      'Green stepping islands fill the bog',
    ),
    chapterJob(
      '💡',
      'Fill the luminous pools',
      'Mixing soft teal light beneath translucent water',
      'The marsh glows from below at twilight',
    ),
    chapterJob(
      '🌳',
      'Weave the root chapel',
      'Bending mangrove roots into arches and a bell frame',
      'A living chapel anchors Lanternroot Commons',
    ),
    chapterJob(
      '🍄',
      'Plant the lantern mushrooms',
      'Tucking bright caps beside the boardwalk posts',
      'Tiny lights trace the wetland route',
    ),
    chapterJob(
      '🪆',
      'Hang the firefly cages',
      'Opening every cage after its lantern is fixed',
      'Fireflies drift safely through the chapel court',
    ),
    chapterJob(
      '🐸',
      'Invite the bog orchestra',
      'Giving frogs their own little reed platforms',
      'Glowfen has an extremely unofficial choir',
    ),
  ],
  crystal: [
    chapterJob(
      '💎',
      'Survey the impact crystals',
      'Reading color and pitch from every prism face',
      'Prismfall’s crystal canyon is catalogued',
    ),
    chapterJob(
      '🪨',
      'Set the colony modules',
      'Locking pale research pods onto stable rock',
      'The Xenolith colony has a safe central base',
    ),
    chapterJob(
      '🌈',
      'Grow the prism colonnade',
      'Raising faceted towers in a deliberate spectrum',
      'A crystal avenue points toward the crater',
    ),
    chapterJob(
      '🛸',
      'Assemble the signal spire',
      'Stacking antenna rings around a luminous core',
      'The colony can answer the stars',
    ),
    chapterJob(
      '🪐',
      'Build the gravity garden',
      'Suspending stone orbs inside copper field rings',
      'A strange sculpture court appears weightless',
    ),
    chapterJob(
      '🪟',
      'Glaze the research galleries',
      'Fitting violet panes around the lab walkways',
      'The modular interiors glow against the canyon',
    ),
    chapterJob(
      '🌿',
      'Plant the glass flora',
      'Branching translucent leaves from crystal stems',
      'Alien plants fill the sheltered cracks',
    ),
    chapterJob(
      '🌉',
      'Span the refraction bridge',
      'Laying clear panels between two prism shelves',
      'A bright crossing links the colony halves',
    ),
    chapterJob(
      '🌐',
      'Align the orbital rings',
      'Turning three metal hoops around the core light',
      'The signal mechanism moves in real time',
    ),
    chapterJob(
      '🛰️',
      'Send the first beacon pulse',
      'Charging the spire from base ring to antenna tip',
      'Prismfall answers the night with a violet pulse',
    ),
  ],
};

const CHAPTER_CLOSING: BuildJob[] = [
  chapterJob(
    '🪑',
    'Furnish the new rooms',
    'Placing tables, chairs, shelves, jars, and a bed',
    'The interiors gained another lived-in layer',
  ),
  chapterJob(
    '🧹',
    'Sweep the thresholds',
    'Clearing the doorway and every stair tread',
    'The newest spaces are ready to explore',
  ),
  chapterJob(
    '🌳',
    'Plant the surrounding ecology',
    'Choosing each tree from slope and moisture',
    'The chapter blends into its biome',
  ),
  chapterJob(
    '🏮',
    'Light the return path',
    'Switching on the next run of warm markers',
    'Pip can find the way home after dusk',
  ),
  chapterJob(
    '🐸',
    'Hide one tiny oddity',
    'Putting a secret where curious walkers might notice',
    'The atlas gained another reason to look closely',
  ),
  chapterJob(
    '✨',
    'Finish this chapter’s details',
    'Checking every new piece before packing the tools',
    'Twenty-four chapter actions are complete',
  ),
];

const JOBS_BY_BIOME = Object.fromEntries(
  BIOME_ATLAS.map((biome) => [
    biome.id,
    [...CHAPTER_OPENING, ...BIOME_CHAPTER_JOBS[biome.id], ...CHAPTER_CLOSING],
  ]),
) as Record<BiomeId, BuildJob[]>;

const SECRETS = [
  {
    id: 'windmill',
    label: 'Check the windmill',
    x: 17,
    y: 43,
    emoji: '🌬️',
    message: 'The windmill insists its name is Millie.',
  },
  {
    id: 'train',
    label: 'Check the train',
    x: 10,
    y: 63,
    emoji: '🚂',
    message: 'The 4:12 is early. This has never happened before.',
  },
  {
    id: 'pond',
    label: 'Check the pond',
    x: 25,
    y: 81,
    emoji: '🐟',
    message: 'Two minnows have been racing this whole time.',
  },
  {
    id: 'mailbox',
    label: 'Check the mailbox',
    x: 57,
    y: 69,
    emoji: '💌',
    message: 'A letter from Future You: “Hey. Nice work.”',
  },
  {
    id: 'chimney',
    label: 'Check the chimney',
    x: 67,
    y: 31,
    emoji: '🍪',
    message: 'The smoke spells “snack?” for half a second.',
  },
  {
    id: 'mushroom',
    label: 'Check the mushrooms',
    x: 86,
    y: 77,
    emoji: '🐸',
    message: 'A pocket-sized frog is taking notes. Very official.',
  },
];

const ACHIEVEMENTS = [
  {
    icon: '👣',
    name: 'First Footprint',
    description: 'Finish your first focus session',
    test: (profile: DashboardData['profile']) => profile.totalSessions >= 1,
  },
  {
    icon: '🫖',
    name: 'Kettle Regular',
    description: 'Focus for five total hours',
    test: (profile: DashboardData['profile']) => profile.totalMinutes >= 300,
  },
  {
    icon: '🔥',
    name: 'Seven Suns',
    description: 'Hold a seven-day streak',
    test: (profile: DashboardData['profile']) => profile.streakDays >= 7,
  },
  {
    icon: '🏡',
    name: 'Valley Architect',
    description: 'Reach level five',
    test: (profile: DashboardData['profile']) => profile.level >= 5,
  },
  {
    icon: '🔎',
    name: 'Secret Keeper',
    description: 'Find all six oddities',
    test: (profile: DashboardData['profile']) =>
      profile.secretsFound.length >= 6,
  },
  {
    icon: '✨',
    name: 'Worldsmith',
    description: 'Reach level ten',
    test: (profile: DashboardData['profile']) => profile.level >= 10,
  },
];

const WORLD_LAB_GROUPS: Array<{
  description: string;
  key: keyof WorldConfig;
  label: string;
  options: Array<{ icon: string; label: string; value: string }>;
}> = [
  {
    key: 'camera',
    label: 'Camera',
    description: 'Tabletop composition or a closer exploration view',
    options: [
      { value: 'diorama', label: 'Diorama', icon: '🔎' },
      { value: 'explore', label: 'Explore', icon: '🧭' },
    ],
  },
  {
    key: 'density',
    label: 'World density',
    description: 'Controls forests, orchards, flowers, rocks, and ground life',
    options: [
      { value: 'quiet', label: 'Quiet', icon: '🌱' },
      { value: 'lush', label: 'Lush', icon: '🌳' },
      { value: 'untamed', label: 'Untamed', icon: '🌲' },
    ],
  },
  {
    key: 'time',
    label: 'Time of day',
    description: 'Rebuilds the sky, sun, fog, reflections, and glow balance',
    options: [
      { value: 'day', label: 'Clear day', icon: '☀️' },
      { value: 'golden', label: 'Golden hour', icon: '🌅' },
      { value: 'twilight', label: 'Twilight', icon: '🌆' },
      { value: 'night', label: 'Night', icon: '🌌' },
    ],
  },
  {
    key: 'weather',
    label: 'Atmosphere',
    description: 'A living layer above the terrain',
    options: [
      { value: 'clear', label: 'Clear', icon: '✨' },
      { value: 'fireflies', label: 'Fireflies', icon: '🟡' },
      { value: 'rain', label: 'Rain', icon: '🌧️' },
      { value: 'snow', label: 'Snow', icon: '🌨️' },
    ],
  },
];

const WORLD_COMBINATIONS =
  BIOME_ATLAS.length *
  WORLD_LAB_GROUPS.reduce((total, group) => total * group.options.length, 1);
const BIOME_COMPLETION_SESSIONS = 12;

const GUEST_PROGRESS_STORAGE_KEY = 'moss-minutes-guest-progress-v1';
const LEGACY_GUEST_BIOMES_STORAGE_KEY = 'moss-minutes-biome-atlas-v1';
const AUDIO_EFFECTS_STORAGE_KEY = 'moss-minutes-audio-effects-v1';
const PIP_FOLLOWS_BUILDS_STORAGE_KEY = 'moss-minutes-pip-follows-builds-v1';

function guestDashboard(state: GuestProgressState): DashboardData {
  return {
    account: { userId: 'guest', email: 'guest@local', displayName: 'Guest' },
    profile: state.profile,
    activity: state.activity,
    biomes: state.biomes,
    recent: state.recent,
    award: null,
  };
}

function persistGuestProgress(state: GuestProgressState) {
  try {
    window.localStorage.setItem(
      GUEST_PROGRESS_STORAGE_KEY,
      JSON.stringify(state),
    );
    window.localStorage.setItem(
      LEGACY_GUEST_BIOMES_STORAGE_KEY,
      JSON.stringify(state.biomes),
    );
    return true;
  } catch {
    return false;
  }
}

function persistentId(prefix: string) {
  const suffix =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}:${suffix}`;
}

function guestImportSourceId() {
  try {
    const stored = window.localStorage.getItem(GUEST_IMPORT_SOURCE_STORAGE_KEY);
    if (stored && /^[a-z0-9][a-z0-9:_-]{0,79}$/i.test(stored)) return stored;
    const created = persistentId('browser').slice(0, 80);
    window.localStorage.setItem(GUEST_IMPORT_SOURCE_STORAGE_KEY, created);
    return created;
  } catch {
    return persistentId('browser').slice(0, 80);
  }
}

function persistProgressOutbox(
  items: ProgressOutboxItem[],
  storageKey: string,
) {
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(items));
    }
    return true;
  } catch {
    return false;
  }
}

function clearPersistedActiveTimer(storageKey: string) {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // An in-memory timer still works when browser storage is unavailable.
  }
}

function persistPendingWorldMutation(
  mutation: PendingWorldMutation | null,
  storageKey: string,
) {
  try {
    if (mutation) {
      window.localStorage.setItem(storageKey, JSON.stringify(mutation));
    } else {
      window.localStorage.removeItem(storageKey);
    }
    return true;
  } catch {
    return false;
  }
}

class ProgressSyncError extends Error {
  retryable: boolean;

  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = 'ProgressSyncError';
    this.retryable = retryable;
  }
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildYearDays(today = new Date()) {
  today.setHours(12, 0, 0, 0);
  const first = new Date(today);
  first.setDate(first.getDate() - 364);
  const cells: Array<{ key: string; label: string } | null> = Array.from(
    { length: first.getDay() },
    () => null,
  );
  for (let index = 0; index < 365; index += 1) {
    const day = new Date(first);
    day.setDate(first.getDate() + index);
    cells.push({
      key: localDateKey(day),
      label: day.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const YearActivityGrid = memo(function YearActivityGrid({
  activity,
  days,
}: {
  activity: Map<string, DashboardData['activity'][number]>;
  days: ReturnType<typeof buildYearDays>;
}) {
  return (
    <div className="year-grid min-w-[760px]" aria-hidden="true">
      {days.map((cell, index) => {
        if (!cell)
          return (
            <span
              key={`empty-${index}`}
              className="year-cell is-empty"
              aria-hidden="true"
            />
          );
        const minutes = activity.get(cell.key)?.minutes ?? 0;
        const intensity =
          minutes === 0
            ? 0
            : minutes < 25
              ? 1
              : minutes < 50
                ? 2
                : minutes < 90
                  ? 3
                  : 4;
        return (
          <span
            key={cell.key}
            className={`year-cell intensity-${intensity}`}
            title={`${cell.label}: ${minutes} focused minutes`}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
});

function formatTime(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)
    .toString()
    .padStart(2, '0')}:${(whole % 60).toString().padStart(2, '0')}`;
}

function createChimeContext(): AudioContext | null {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    return AudioContextClass ? new AudioContextClass() : null;
  } catch {
    return null;
  }
}

function playChime(context: AudioContext, complete = false) {
  try {
    const notes = complete ? [523.25, 659.25, 783.99, 1046.5] : [659.25];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, context.currentTime + index * 0.12);
      gain.gain.linearRampToValueAtTime(
        0.08,
        context.currentTime + index * 0.12 + 0.02,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        context.currentTime + index * 0.12 + 0.55,
      );
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + index * 0.12);
      oscillator.stop(context.currentTime + index * 0.12 + 0.6);
    });
  } catch {
    // Sound is a small bonus; the timer should never depend on it.
  }
}

export default function FocusApp({
  authConfigured,
  initialUser,
  signInPath,
  signOutPath,
}: FocusAppProps) {
  const persistenceScope = useMemo(
    () => persistenceScopeForUser(initialUser?.userId),
    [initialUser?.userId],
  );
  const activeTimerStorageKey = useMemo(
    () =>
      scopedPersistenceStorageKey(ACTIVE_TIMER_STORAGE_KEY, persistenceScope),
    [persistenceScope],
  );
  const progressOutboxStorageKey = useMemo(
    () =>
      scopedPersistenceStorageKey(
        PROGRESS_OUTBOX_STORAGE_KEY,
        persistenceScope,
      ),
    [persistenceScope],
  );
  const worldOutboxStorageKey = useMemo(
    () =>
      scopedPersistenceStorageKey(WORLD_OUTBOX_STORAGE_KEY, persistenceScope),
    [persistenceScope],
  );
  const [duration, setDuration] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [completionDismissed, setCompletionDismissed] = useState(false);
  const [tourMode, setTourMode] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [pipFollowsBuilds, setPipFollowsBuilds] = useState(true);
  const [localPreferencesHydrated, setLocalPreferencesHydrated] =
    useState(false);
  const [focusTask, setFocusTask] = useState('');
  const [foundSecrets, setFoundSecrets] = useState<string[]>([]);
  const [secretToast, setSecretToast] = useState<
    (typeof SECRETS)[number] | null
  >(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [statsLoading, setStatsLoading] = useState(Boolean(initialUser));
  const [statsError, setStatsError] = useState<string | null>(null);
  const [sessionSaveInFlight, setSessionSaveInFlight] = useState(false);
  const [pendingSignedSession, setPendingSignedSession] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [progressOutbox, setProgressOutbox] = useState<ProgressOutboxItem[]>(
    [],
  );
  const [outboxHydrated, setOutboxHydrated] = useState(false);
  const [guestProgressHydrated, setGuestProgressHydrated] = useState(false);
  const [timerHydrated, setTimerHydrated] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [syncWake, setSyncWake] = useState(0);
  const [accountProgressRevision, setAccountProgressRevision] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [compactAtlasOpen, setCompactAtlasOpen] = useState(false);
  const [biomePickerOpen, setBiomePickerOpen] = useState(false);
  const [focusIntentionOpen, setFocusIntentionOpen] = useState(false);
  const [sessionToolsOpen, setSessionToolsOpen] = useState(false);
  const [fieldNotesOpen, setFieldNotesOpen] = useState(false);
  const [sceneActionsOpen, setSceneActionsOpen] = useState(false);
  const [worldQualityMode, setWorldQualityMode] =
    useState<WorldQualityMode>('auto');
  const [pipActivity, setPipActivity] = useState<PipActivity>('idle');
  const [journeyGoalsOpen, setJourneyGoalsOpen] = useState(false);
  const [journeyWorldOpen, setJourneyWorldOpen] = useState(false);
  const [currentDayKey, setCurrentDayKey] = useState(() => localDateKey());
  const [worldLabOpen, setWorldLabOpen] = useState(false);
  const [worldSystemsOpen, setWorldSystemsOpen] = useState(false);
  const [livingTownOpen, setLivingTownOpen] = useState(false);
  const [livingTownTab, setLivingTownTab] = useState<TownTab>('overview');
  const [worldSystems, setWorldSystems] = useState<WorldSystemState>(() =>
    createDefaultWorldSystemState(),
  );
  const [worldSystemsHydrated, setWorldSystemsHydrated] = useState(false);
  const [worldSystemsSaveEnabled, setWorldSystemsSaveEnabled] =
    useState(!initialUser);
  const [loadedWorldScope, setLoadedWorldScope] = useState(
    initialUser ? '' : 'guest',
  );
  const [worldSystemToast, setWorldSystemToast] = useState<string | null>(null);
  const [worldSystemError, setWorldSystemError] = useState<string | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [replayProgress, setReplayProgress] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [activeTransit, setActiveTransit] = useState<TransitId | null>(null);
  const [transitNonce, setTransitNonce] = useState(0);
  const [playerLocation, setPlayerLocation] =
    useState<PlayerWorldLocation | null>(null);
  const [nearbyResidentId, setNearbyResidentId] = useState<string | null>(null);
  const [worldConfig, setWorldConfig] =
    useState<WorldConfig>(DEFAULT_WORLD_CONFIG);
  const [worldDraft, setWorldDraft] =
    useState<WorldConfig>(DEFAULT_WORLD_CONFIG);
  const [guestProgress, setGuestProgress] = useState<GuestProgressState>(() =>
    createDefaultGuestProgressState(),
  );
  const [sessionBaseSessions, setSessionBaseSessions] = useState(0);
  const [lastAward, setLastAward] = useState<{
    xp: number;
    label: string;
  } | null>(null);
  const [lastTownResult, setLastTownResult] =
    useState<LivingTownAdvanceResult | null>(null);
  const [worldSeed, setWorldSeed] = useState(() => {
    const source = initialUser?.email ?? 'guest-world';
    let hash = 0;
    for (let index = 0; index < source.length; index += 1)
      hash = (Math.imul(hash, 31) + source.charCodeAt(index)) | 0;
    return `MOSS-${String(Math.abs(hash) % 10000).padStart(4, '0')}`;
  });
  const [draftSeed, setDraftSeed] = useState(worldSeed);
  const endAtRef = useRef(0);
  const activeSessionIdRef = useRef<string | null>(null);
  const activeSessionStartedAtRef = useRef(0);
  const completionSavedRef = useRef(false);
  const sceneRef = useRef<HTMLDivElement>(null);
  const completionCardRef = useRef<HTMLDialogElement>(null);
  const replayProgressRef = useRef<number | null>(null);
  const pendingWorldSaveRef = useRef<PendingWorldMutation | null>(null);
  const worldSaveInFlightRef = useRef(false);
  const worldRevisionRef = useRef(0);
  const worldBaseStateRef = useRef<WorldSystemState>(
    createDefaultWorldSystemState(),
  );
  const acknowledgedWorldJsonRef = useRef('');
  const progressOutboxRef = useRef<ProgressOutboxItem[]>([]);
  const outboxFlushInFlightRef = useRef(false);
  const outboxStorageAvailableRef = useRef(true);
  const chimeContextRef = useRef<AudioContext | null>(null);

  const getChimeContext = useCallback(() => {
    if (!chimeContextRef.current || chimeContextRef.current.state === 'closed')
      chimeContextRef.current = createChimeContext();
    return chimeContextRef.current;
  }, []);

  const unlockChime = useCallback(() => {
    const context = getChimeContext();
    if (context?.state === 'suspended') void context.resume().catch(() => {});
  }, [getChimeContext]);

  const ringChime = useCallback(
    (complete = false) => {
      const context = getChimeContext();
      if (!context) return;
      if (context.state === 'suspended') {
        void context
          .resume()
          .then(() => playChime(context, complete))
          .catch(() => {});
        return;
      }
      playChime(context, complete);
    },
    [getChimeContext],
  );

  useEffect(
    () => () => {
      const context = chimeContextRef.current;
      chimeContextRef.current = null;
      if (context && context.state !== 'closed') void context.close();
    },
    [],
  );

  useEffect(() => {
    if (!soundOn) return;
    const unlockFromGesture = () => {
      unlockChime();
      window.removeEventListener('pointerdown', unlockFromGesture, true);
      window.removeEventListener('keydown', unlockFromGesture, true);
    };
    window.addEventListener('pointerdown', unlockFromGesture, true);
    window.addEventListener('keydown', unlockFromGesture, true);
    return () => {
      window.removeEventListener('pointerdown', unlockFromGesture, true);
      window.removeEventListener('keydown', unlockFromGesture, true);
    };
  }, [soundOn, unlockChime]);

  useEffect(() => {
    if (!completed || completionDismissed || photoMode) return;
    const card = completionCardRef.current;
    if (!card) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusCard = window.requestAnimationFrame(() => {
      const firstAction = card.querySelector<HTMLElement>(
        'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      );
      (firstAction ?? card).focus({ preventScroll: true });
    });
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const actions = Array.from(
        card.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (actions.length === 0) {
        event.preventDefault();
        card.focus({ preventScroll: true });
        return;
      }
      const first = actions[0];
      const last = actions.at(-1)!;
      if (document.activeElement === card) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    card.addEventListener('keydown', trapFocus);
    return () => {
      window.cancelAnimationFrame(focusCard);
      card.removeEventListener('keydown', trapFocus);
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [completed, completionDismissed, photoMode]);

  const replaceProgressOutbox = useCallback(
    (
      update:
        | ProgressOutboxItem[]
        | ((current: ProgressOutboxItem[]) => ProgressOutboxItem[]),
    ) => {
      const next =
        typeof update === 'function'
          ? update(progressOutboxRef.current)
          : update;
      progressOutboxRef.current = next;
      setProgressOutbox(next);
      outboxStorageAvailableRef.current = persistProgressOutbox(
        next,
        progressOutboxStorageKey,
      );
      if (!outboxStorageAvailableRef.current) {
        setStatsError(
          'This browser blocked offline saving. Keep this tab open until syncing finishes.',
        );
      }
      return next;
    },
    [progressOutboxStorageKey],
  );

  const replacePendingWorldMutation = useCallback(
    (mutation: PendingWorldMutation | null) => {
      pendingWorldSaveRef.current = mutation;
      if (!persistPendingWorldMutation(mutation, worldOutboxStorageKey)) {
        setWorldSystemError(
          'This browser blocked offline world saving. Keep this tab open until syncing finishes.',
        );
      }
      return mutation;
    },
    [worldOutboxStorageKey],
  );

  // The scoped persistence writer is intentionally the only reactive input.
  /* oxlint-disable react/react-compiler */
  const flushPendingWorldMutation = useCallback(async () => {
    if (
      worldSaveInFlightRef.current ||
      !pendingWorldSaveRef.current ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    )
      return;
    worldSaveInFlightRef.current = true;
    try {
      while (pendingWorldSaveRef.current) {
        const sent = markWorldMutationAttempt(pendingWorldSaveRef.current);
        replacePendingWorldMutation(sent);
        let response: Response;
        try {
          response = await fetch('/api/world', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              state: sent.desiredState,
              baseState: sent.baseState,
              baseRevision: sent.baseRevision,
              mutationId: sent.mutationId,
            }),
          });
        } catch {
          setWorldSystemError(
            'World changes are safe offline and will sync automatically when the connection returns.',
          );
          break;
        }
        const body = (await response.json().catch(() => ({}))) as {
          state?: unknown;
          revision?: unknown;
          error?: unknown;
          retryable?: unknown;
          code?: unknown;
        };
        if (!response.ok) {
          const message =
            typeof body.error === 'string'
              ? body.error
              : 'The living world could not be synced right now.';
          setWorldSystemError(message);
          if (body.code === 'world_semantic_conflict') {
            setWorldSystemsSaveEnabled(false);
          }
          break;
        }
        const savedState = normalizeWorldSystemState(body.state);
        const savedRevision = Math.max(
          0,
          Math.round(Number(body.revision) || 0),
        );
        worldBaseStateRef.current = savedState;
        worldRevisionRef.current = savedRevision;
        const latest = pendingWorldSaveRef.current;
        const sentDesiredJson = JSON.stringify(sent.desiredState);
        if (
          latest?.mutationId === sent.mutationId &&
          JSON.stringify(latest.desiredState) !== sentDesiredJson
        ) {
          replacePendingWorldMutation({
            ...latest,
            baseState: savedState,
            baseRevision: savedRevision,
          });
          continue;
        }
        replacePendingWorldMutation(null);
        acknowledgedWorldJsonRef.current = JSON.stringify(savedState);
        setWorldSystems((current) =>
          JSON.stringify(current) === sentDesiredJson ? savedState : current,
        );
        setWorldSystemsSaveEnabled(true);
        setWorldSystemError(null);
      }
    } finally {
      worldSaveInFlightRef.current = false;
    }
  }, [replacePendingWorldMutation]);
  /* oxlint-enable react/react-compiler */

  const clearActiveSession = useCallback(() => {
    activeSessionIdRef.current = null;
    activeSessionStartedAtRef.current = 0;
    setActiveSessionId(null);
    clearPersistedActiveTimer(activeTimerStorageKey);
  }, [activeTimerStorageKey]);

  useEffect(() => {
    const readSavedQuality = () => {
      try {
        setWorldQualityMode(
          normalizeWorldQualityMode(
            window.localStorage.getItem(WORLD_QUALITY_STORAGE_KEY),
          ),
        );
      } catch {
        setWorldQualityMode('auto');
      }
    };
    const syncSavedQuality = (event: StorageEvent) => {
      if (event.key === WORLD_QUALITY_STORAGE_KEY)
        setWorldQualityMode(normalizeWorldQualityMode(event.newValue));
    };
    readSavedQuality();
    window.addEventListener('storage', syncSavedQuality);
    return () => window.removeEventListener('storage', syncSavedQuality);
  }, []);

  useEffect(() => {
    const readSavedPreferences = window.setTimeout(() => {
      try {
        const effectsPreference = window.localStorage.getItem(
          AUDIO_EFFECTS_STORAGE_KEY,
        );
        const pipPreference = window.localStorage.getItem(
          PIP_FOLLOWS_BUILDS_STORAGE_KEY,
        );
        if (effectsPreference === 'off') setSoundOn(false);
        if (pipPreference === 'off') setPipFollowsBuilds(false);
      } catch {
        // Defaults remain usable when browser storage is unavailable.
      } finally {
        setLocalPreferencesHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(readSavedPreferences);
  }, []);

  useEffect(() => {
    if (!localPreferencesHydrated) return;
    try {
      window.localStorage.setItem(
        AUDIO_EFFECTS_STORAGE_KEY,
        soundOn ? 'on' : 'off',
      );
    } catch {
      // The preference still works for this visit when storage is unavailable.
    }
  }, [localPreferencesHydrated, soundOn]);

  useEffect(() => {
    if (!localPreferencesHydrated) return;
    try {
      window.localStorage.setItem(
        PIP_FOLLOWS_BUILDS_STORAGE_KEY,
        pipFollowsBuilds ? 'on' : 'off',
      );
    } catch {
      // The preference still works for this visit when storage is unavailable.
    }
  }, [localPreferencesHydrated, pipFollowsBuilds]);

  useEffect(() => {
    const syncPreference = (event: StorageEvent) => {
      if (event.key === AUDIO_EFFECTS_STORAGE_KEY)
        setSoundOn(event.newValue !== 'off');
      if (event.key === PIP_FOLLOWS_BUILDS_STORAGE_KEY)
        setPipFollowsBuilds(event.newValue !== 'off');
    };
    window.addEventListener('storage', syncPreference);
    return () => window.removeEventListener('storage', syncPreference);
  }, []);

  const chooseWorldQuality = useCallback((mode: WorldQualityMode) => {
    setWorldQualityMode(mode);
    try {
      window.localStorage.setItem(WORLD_QUALITY_STORAGE_KEY, mode);
    } catch {
      // The selection still works for this visit when storage is unavailable.
    }
    const option = WORLD_QUALITY_OPTIONS.find(({ value }) => value === mode);
    setWorldSystemToast(`World quality set to ${option?.label ?? 'Auto'}.`);
  }, []);

  const openAtlas = useCallback(() => {
    setWorldLabOpen(false);
    setDetailsOpen(false);
    setWorldSystemsOpen(false);
    setLivingTownOpen(false);
    setAtlasOpen(true);
  }, []);

  const openLivingTown = useCallback((initialTab: TownTab = 'overview') => {
    setAtlasOpen(false);
    setWorldLabOpen(false);
    setDetailsOpen(false);
    setWorldSystemsOpen(false);
    setLivingTownTab(initialTab);
    setLivingTownOpen(true);
  }, []);

  const openWorldSystems = useCallback(() => {
    setAtlasOpen(false);
    setWorldLabOpen(false);
    setDetailsOpen(false);
    setLivingTownOpen(false);
    setWorldSystemsOpen(true);
  }, []);

  const jobs = JOBS_BY_BIOME[worldConfig.biome];
  const activeTimerDuration = tourMode ? 60 : duration;
  const progress = completed
    ? 1
    : Math.min(
        1,
        Math.max(0, (activeTimerDuration - remaining) / activeTimerDuration),
      );
  const builtCount = completed
    ? jobs.length
    : Math.min(jobs.length, Math.floor(progress * jobs.length));
  const currentJob = jobs[Math.min(builtCount, jobs.length - 1)];
  const currentActionProgress = completed
    ? 1
    : Math.max(0, Math.min(1, progress * jobs.length - builtCount));
  const currentMicroPiece = completed
    ? 8
    : Math.min(8, Math.floor(currentActionProgress * 8) + 1);
  const worldMutationReady =
    worldSystemsHydrated &&
    worldSystemsSaveEnabled &&
    loadedWorldScope === persistenceScope;
  const completionAwaitingWorld = Boolean(
    initialUser &&
    completed &&
    !tourMode &&
    !worldMutationReady &&
    !sessionSaveInFlight &&
    !pendingSignedSession,
  );
  const sessionLocked =
    running ||
    (!completed && remaining < activeTimerDuration) ||
    sessionSaveInFlight ||
    Boolean(pendingSignedSession) ||
    Boolean(activeTransit) ||
    completionAwaitingWorld;
  const sessionLockReason = sessionSaveInFlight
    ? 'Wait for this completed chapter to finish saving'
    : pendingSignedSession
      ? 'Retry the completed chapter save first'
      : completionAwaitingWorld
        ? 'Wait for the account world to reconnect before starting another chapter'
        : activeTransit
          ? 'Finish the current transit route before changing this session'
          : running
            ? 'Pause the timer before changing this session'
            : 'Reset the paused session before changing it';
  const requireWorldMutationReady = useCallback(() => {
    if (
      worldSystemsHydrated &&
      worldSystemsSaveEnabled &&
      loadedWorldScope === persistenceScope
    )
      return true;
    setWorldSystemToast(
      worldSystemsHydrated
        ? 'World actions are locked until your account world can be loaded safely.'
        : 'The living-world save is still loading.',
    );
    return false;
  }, [
    loadedWorldScope,
    persistenceScope,
    worldSystemsHydrated,
    worldSystemsSaveEnabled,
  ]);
  const guestDashboardData = useMemo(
    () => guestDashboard(guestProgress),
    [guestProgress],
  );
  const progressDashboard = initialUser ? dashboard : guestDashboardData;
  const guestBiomes = guestProgress.biomes;

  const activityMap = useMemo(
    () =>
      new Map(
        (progressDashboard?.activity ?? []).map((day) => [day.date_key, day]),
      ),
    [progressDashboard],
  );
  const yearDays = useMemo(
    () => buildYearDays(new Date(`${currentDayKey}T12:00:00`)),
    [currentDayKey],
  );
  const earnedAchievements = useMemo(
    () =>
      progressDashboard
        ? ACHIEVEMENTS.filter((achievement) =>
            achievement.test(progressDashboard.profile),
          ).length
        : 0,
    [progressDashboard],
  );
  const activeTown = LIVING_TOWNS[worldConfig.biome];
  const activeSettlement = getTownSettlementState(
    worldSystems.livingTown,
    worldConfig.biome,
  );
  const townStagesByBiome = useMemo(
    () =>
      Object.fromEntries(
        BIOME_ATLAS.map(({ id }) => [
          id,
          getTownSettlementState(worldSystems.livingTown, id).stage,
        ]),
      ) as Record<BiomeId, number>,
    [worldSystems.livingTown],
  );
  const livingTownVisualState = useMemo(
    () => getLivingTownVisualState(worldSystems.livingTown),
    [worldSystems.livingTown],
  );
  const nearbyResident = useMemo(
    () =>
      ALL_TOWN_RESIDENTS.find((resident) => resident.id === nearbyResidentId) ??
      null,
    [nearbyResidentId],
  );

  useEffect(() => {
    let midnightTimer = 0;
    const refreshDay = () => {
      const nextDayKey = localDateKey();
      setCurrentDayKey((current) =>
        current === nextDayKey ? current : nextDayKey,
      );
    };
    const scheduleMidnightRefresh = () => {
      const nextMidnight = new Date();
      nextMidnight.setHours(24, 0, 1, 0);
      midnightTimer = window.setTimeout(
        () => {
          refreshDay();
          scheduleMidnightRefresh();
        },
        Math.max(1_000, nextMidnight.getTime() - Date.now()),
      );
    };
    const refreshWhenVisible = () => {
      if (!document.hidden) refreshDay();
    };
    scheduleMidnightRefresh();
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  useEffect(() => {
    const toggleAtlas = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.key.toLowerCase() !== 'm' ||
        target?.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
        return;
      event.preventDefault();
      if (atlasOpen) setAtlasOpen(false);
      else openAtlas();
    };
    window.addEventListener('keydown', toggleAtlas);
    return () => window.removeEventListener('keydown', toggleAtlas);
  }, [atlasOpen, openAtlas]);

  useEffect(() => {
    const toggleSystems = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if (
        event.defaultPrevented ||
        isTyping ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (event.key.toLowerCase() === 'p') {
        event.preventDefault();
        if (!worldSystemsHydrated) {
          setWorldSystemToast('The living-world save is still loading.');
          return;
        }
        if (worldSystemsOpen) setWorldSystemsOpen(false);
        else openWorldSystems();
      }
      if (event.key.toLowerCase() === 't') {
        event.preventDefault();
        if (!worldSystemsHydrated) {
          setWorldSystemToast('The living-town save is still loading.');
          return;
        }
        if (livingTownOpen) setLivingTownOpen(false);
        else openLivingTown();
      }
      if (event.key === 'Escape' && photoMode) {
        event.preventDefault();
        setPhotoMode(false);
      }
    };
    window.addEventListener('keydown', toggleSystems);
    return () => window.removeEventListener('keydown', toggleSystems);
  }, [
    livingTownOpen,
    openLivingTown,
    openWorldSystems,
    photoMode,
    worldSystemsHydrated,
    worldSystemsOpen,
  ]);

  useEffect(() => {
    let savedProgress: unknown = null;
    let legacyBiomes: unknown = null;
    try {
      const saved = window.localStorage.getItem(GUEST_PROGRESS_STORAGE_KEY);
      if (saved) savedProgress = JSON.parse(saved);
    } catch {
      // A malformed current save can still fall back to the older biome-only save.
    }
    try {
      const saved = window.localStorage.getItem(
        LEGACY_GUEST_BIOMES_STORAGE_KEY,
      );
      if (saved) legacyBiomes = JSON.parse(saved);
    } catch {
      // The normalizer safely creates a fresh guest profile below.
    }
    const next = normalizeGuestProgressState(savedProgress, legacyBiomes);
    const timer = window.setTimeout(() => {
      setGuestProgress(next);
      if (!initialUser) setFoundSecrets(next.profile.secretsFound);
      setGuestProgressHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialUser]);

  useEffect(() => {
    let restored: ProgressOutboxItem[] = [];
    try {
      const saved = window.localStorage.getItem(progressOutboxStorageKey);
      if (saved)
        restored = normalizeProgressOutbox(
          JSON.parse(saved),
          Date.now(),
          persistenceScope,
          guestImportSourceId(),
        );
    } catch {
      // Invalid or unavailable storage safely starts with an empty outbox.
    }
    progressOutboxRef.current = restored;
    const timer = window.setTimeout(() => {
      setProgressOutbox(restored);
      setPendingSignedSession(
        restored.find(({ body }) => body.kind === 'session')?.body ?? null,
      );
      setOutboxHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [persistenceScope, progressOutboxStorageKey]);

  useEffect(() => {
    let restored: ReturnType<typeof resolveActiveTimerSnapshot> = null;
    try {
      const saved = window.localStorage.getItem(activeTimerStorageKey);
      if (saved) restored = resolveActiveTimerSnapshot(JSON.parse(saved));
    } catch {
      clearPersistedActiveTimer(activeTimerStorageKey);
    }
    const timer = window.setTimeout(() => {
      if (restored && !restored.tourMode) {
        activeSessionIdRef.current = restored.sessionId;
        activeSessionStartedAtRef.current = restored.startedAt;
        setActiveSessionId(restored.sessionId);
        setDuration(restored.durationSeconds);
        setRemaining(restored.remainingSeconds);
        setFocusTask(restored.intention);
        setSessionBaseSessions(restored.baseSessions);
        if (restored.endAt) endAtRef.current = restored.endAt;
        const restoredConfig = configForBiome(
          restored.biome,
          DEFAULT_WORLD_CONFIG,
        );
        setWorldConfig(restoredConfig);
        setWorldDraft(restoredConfig);
        if (restored.status === 'running' && restored.endAt) {
          setRunning(true);
        } else if (restored.status === 'completing') {
          setRemaining(0);
          setCompleted(true);
          completionSavedRef.current = false;
        }
      } else if (restored?.tourMode) {
        clearPersistedActiveTimer(activeTimerStorageKey);
      }
      setTimerHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTimerStorageKey]);

  useEffect(() => {
    const wakeSync = () => setSyncWake((value) => value + 1);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') wakeSync();
    };
    window.addEventListener('online', wakeSync);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('online', wakeSync);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!timerHydrated) return;
    if (!activeSessionId || tourMode) {
      clearPersistedActiveTimer(activeTimerStorageKey);
      return;
    }
    try {
      window.localStorage.setItem(
        activeTimerStorageKey,
        JSON.stringify({
          version: 1,
          sessionId: activeSessionId,
          status: completed ? 'completing' : running ? 'running' : 'paused',
          durationSeconds: duration,
          remainingSeconds: Math.max(0, Math.ceil(remaining)),
          endAt: running ? endAtRef.current : null,
          startedAt: activeSessionStartedAtRef.current,
          biome: worldConfig.biome,
          intention: focusTask,
          tourMode: false,
          baseSessions: sessionBaseSessions,
        }),
      );
    } catch {
      // The timer itself remains usable when browser persistence is blocked.
    }
  }, [
    activeSessionId,
    activeTimerStorageKey,
    completed,
    duration,
    focusTask,
    remaining,
    running,
    sessionBaseSessions,
    timerHydrated,
    tourMode,
    worldConfig.biome,
  ]);

  useEffect(() => {
    let active = true;
    void syncWake;
    if (initialUser && accountProgressRevision === 0) return;
    if (!initialUser) {
      const timer = window.setTimeout(() => {
        if (!active) return;
        let nextState = createDefaultWorldSystemState();
        try {
          const saved = window.localStorage.getItem(
            'moss-minutes-world-systems-v1',
          );
          if (saved) nextState = normalizeWorldSystemState(JSON.parse(saved));
        } catch {
          setWorldSystemError(
            'The saved world systems could not be read, so a fresh seasonal state was loaded.',
          );
        }
        worldBaseStateRef.current = nextState;
        worldRevisionRef.current = 0;
        setLoadedWorldScope(persistenceScope);
        acknowledgedWorldJsonRef.current = JSON.stringify(nextState);
        pendingWorldSaveRef.current = null;
        setWorldSystems(nextState);
        setWorldSystemsSaveEnabled(true);
        setWorldSystemsHydrated(true);
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    let restoredMutation: PendingWorldMutation | null = null;
    try {
      const saved = window.localStorage.getItem(worldOutboxStorageKey);
      if (saved) {
        restoredMutation = normalizePendingWorldMutation(
          JSON.parse(saved),
          persistenceScope,
        );
      }
    } catch {
      persistPendingWorldMutation(null, worldOutboxStorageKey);
    }
    pendingWorldSaveRef.current = restoredMutation;

    void fetch('/api/world', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('World systems could not be loaded.');
        return response.json() as Promise<{
          state: WorldSystemState;
          baseState?: WorldSystemState;
          revision?: number;
        }>;
      })
      .then(({ state, baseState, revision }) => {
        if (!active) return;
        const remoteState = normalizeWorldSystemState(state);
        const remoteBaseState = normalizeWorldSystemState(baseState ?? state);
        worldBaseStateRef.current = remoteBaseState;
        worldRevisionRef.current = Math.max(
          0,
          Math.round(Number(revision) || 0),
        );
        setLoadedWorldScope(persistenceScope);
        const recoveredOnRead =
          JSON.stringify(remoteState) !== JSON.stringify(remoteBaseState);
        const visibleState = restoredMutation
          ? recoveredOnRead
            ? mergeRecoveredWorldWithPending(
                remoteState,
                restoredMutation.desiredState,
              )
            : restoredMutation.desiredState
          : remoteState;
        if (restoredMutation && recoveredOnRead) {
          restoredMutation = {
            ...restoredMutation,
            desiredState: visibleState,
          };
          pendingWorldSaveRef.current = restoredMutation;
          persistPendingWorldMutation(restoredMutation, worldOutboxStorageKey);
        }
        acknowledgedWorldJsonRef.current = JSON.stringify(
          restoredMutation ? visibleState : remoteBaseState,
        );
        setWorldSystems(visibleState);
        setWorldSystemsSaveEnabled(true);
        setWorldSystemError(null);
      })
      .catch(() => {
        if (!active) return;
        if (restoredMutation) {
          worldBaseStateRef.current = restoredMutation.baseState;
          worldRevisionRef.current = restoredMutation.baseRevision;
          setLoadedWorldScope(persistenceScope);
          acknowledgedWorldJsonRef.current = JSON.stringify(
            restoredMutation.desiredState,
          );
          setWorldSystems(restoredMutation.desiredState);
          setWorldSystemsSaveEnabled(true);
          setWorldSystemError(
            'Showing world changes saved offline. They will sync when the connection returns.',
          );
        } else {
          setWorldSystemsSaveEnabled(false);
          setWorldSystemError(
            'Your timer still works, but the living world could not be loaded. World actions are locked so this tab cannot overwrite your account save.',
          );
        }
      })
      .finally(() => {
        if (active) setWorldSystemsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [
    accountProgressRevision,
    initialUser,
    persistenceScope,
    syncWake,
    worldOutboxStorageKey,
  ]);

  useEffect(() => {
    if (!worldSystemsHydrated) return;
    if (!initialUser) {
      try {
        window.localStorage.setItem(
          'moss-minutes-world-systems-v1',
          JSON.stringify(worldSystems),
        );
        worldBaseStateRef.current = worldSystems;
        acknowledgedWorldJsonRef.current = JSON.stringify(worldSystems);
      } catch {
        window.setTimeout(
          () =>
            setWorldSystemError(
              'This browser blocked local saving. Keep this tab open to retain world-system changes.',
            ),
          0,
        );
      }
      return;
    }
    if (!worldSystemsSaveEnabled) return;
    void syncWake;
    const desiredJson = JSON.stringify(worldSystems);
    const existing = pendingWorldSaveRef.current;
    if (existing) {
      if (JSON.stringify(existing.desiredState) !== desiredJson) {
        replacePendingWorldMutation({
          ...existing,
          desiredState: worldSystems,
        });
      }
    } else if (desiredJson !== acknowledgedWorldJsonRef.current) {
      replacePendingWorldMutation(
        createPendingWorldMutation({
          accountScope: persistenceScope,
          baseRevision: worldRevisionRef.current,
          baseState: worldBaseStateRef.current,
          desiredState: worldSystems,
          mutationId: persistentId('world'),
        }),
      );
    } else {
      return;
    }
    // Persist first. Session syncing only gates the network request because the
    // world may reference a session ID that the server has not accepted yet.
    if (sessionSaveInFlight || pendingSignedSession) return;
    const timer = window.setTimeout(
      () => void flushPendingWorldMutation(),
      450,
    );
    return () => window.clearTimeout(timer);
  }, [
    flushPendingWorldMutation,
    initialUser,
    pendingSignedSession,
    persistenceScope,
    replacePendingWorldMutation,
    sessionSaveInFlight,
    syncWake,
    worldSystems,
    worldSystemsHydrated,
    worldSystemsSaveEnabled,
  ]);

  useEffect(() => {
    if (!worldSystemToast) return;
    const timer = window.setTimeout(() => setWorldSystemToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [worldSystemToast]);

  useEffect(() => {
    replayProgressRef.current = replayProgress;
  }, [replayProgress]);

  useEffect(() => {
    if (!replayPlaying) return;
    const timer = window.setInterval(() => {
      const next = Math.min(1, (replayProgressRef.current ?? 0) + 0.02);
      replayProgressRef.current = next;
      setReplayProgress(next);
      if (next >= 1) setReplayPlaying(false);
    }, 250);
    return () => window.clearInterval(timer);
  }, [replayPlaying]);

  useEffect(() => {
    if (!initialUser || !guestProgressHydrated || !outboxHydrated) return;
    let active = true;
    const loadAndImport = async () => {
      const hasGuestProgress =
        guestProgress.profile.totalSessions > 0 ||
        guestProgress.profile.totalDetails > 0 ||
        guestProgress.profile.secretsFound.length > 0;
      let guestWorldState: WorldSystemState | null = null;
      try {
        const savedWorld = window.localStorage.getItem(
          'moss-minutes-world-systems-v1',
        );
        if (savedWorld)
          guestWorldState = normalizeWorldSystemState(JSON.parse(savedWorld));
      } catch {
        // A malformed guest world must not block importing valid focus history.
      }
      if (hasGuestProgress || guestWorldState) {
        const sourceId = guestImportSourceId();
        let previousRevision = 0;
        try {
          previousRevision = Number(
            window.localStorage.getItem(GUEST_IMPORT_REVISION_STORAGE_KEY),
          );
        } catch {
          // Wall-clock and content revision still provide a monotonic fallback.
        }
        const revision = guestImportRevision(guestProgress, previousRevision);
        try {
          window.localStorage.setItem(
            GUEST_IMPORT_REVISION_STORAGE_KEY,
            String(revision),
          );
        } catch {
          // Import remains retry-safe through its persisted outbox body.
        }
        const importBody = {
          kind: 'guest_import',
          sourceId,
          revision,
          state: guestProgress,
          ...(guestWorldState ? { worldState: guestWorldState } : {}),
        };
        try {
          const response = await fetch('/api/progress', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(importBody),
          });
          if (!response.ok) throw new Error('Guest progress import failed.');
          replaceProgressOutbox((current) =>
            removeProgressMutation(current, `guest-import:${sourceId}`),
          );
          return response.json() as Promise<DashboardData>;
        } catch {
          replaceProgressOutbox((current) =>
            enqueueProgressMutation(
              current,
              importBody,
              Date.now(),
              persistenceScope,
              sourceId,
            ),
          );
        }
      }
      const response = await fetch('/api/progress', { cache: 'no-store' });
      if (!response.ok) throw new Error('Progress could not be loaded.');
      return response.json() as Promise<DashboardData>;
    };
    void loadAndImport()
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setFoundSecrets(data.profile.secretsFound);
        setStatsError(null);
      })
      .catch(
        () =>
          active &&
          setStatsError(
            'Your timer works, but the yearbook could not be loaded yet.',
          ),
      )
      .finally(() => {
        if (!active) return;
        setStatsLoading(false);
        setAccountProgressRevision((value) => value + 1);
      });
    return () => {
      active = false;
    };
  }, [
    guestProgress,
    guestProgressHydrated,
    initialUser,
    outboxHydrated,
    persistenceScope,
    replaceProgressOutbox,
  ]);

  const postProgress = useCallback(
    async (body: Record<string, unknown>) => {
      if (!initialUser) return null;
      const response = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        let message = 'Progress could not be saved.';
        let retryableHint = false;
        try {
          const errorBody = (await response.json()) as {
            error?: unknown;
            retryable?: unknown;
          };
          if (typeof errorBody.error === 'string') message = errorBody.error;
          retryableHint = errorBody.retryable === true;
        } catch {
          // The status still determines whether a later retry is safe.
        }
        throw new ProgressSyncError(
          message,
          retryableHint ||
            response.status === 401 ||
            response.status === 403 ||
            response.status >= 500 ||
            response.status === 408 ||
            response.status === 429,
        );
      }
      const data = (await response.json()) as DashboardData;
      setDashboard(data);
      setFoundSecrets(data.profile.secretsFound);
      setLastAward(data.award);
      if ('worldState' in body) setWorldSystemError(null);
      return data;
    },
    [initialUser],
  );

  // The compiler cannot yet model the mutable outbox ref guarded by hydration.
  /* oxlint-disable react/react-compiler */
  const flushProgressOutbox = useCallback(async () => {
    if (
      !initialUser ||
      !outboxHydrated ||
      outboxFlushInFlightRef.current ||
      progressOutboxRef.current.length === 0 ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    )
      return;
    outboxFlushInFlightRef.current = true;
    try {
      while (progressOutboxRef.current.length > 0) {
        const item = progressOutboxRef.current.find(isProgressMutationPending);
        if (!item) break;
        if (item.accountScope !== persistenceScope) {
          setStatsError(
            'A saved update belongs to another account and was left untouched.',
          );
          break;
        }
        replaceProgressOutbox((current) =>
          markProgressMutationAttempt(current, item.id),
        );
        try {
          const data = await postProgress(item.body);
          if (!data) return;
          replaceProgressOutbox((current) =>
            item.body.compactedOutbox === true
              ? markProgressMutationSynced(current, item.id)
              : removeProgressMutation(current, item.id),
          );
          if (item.body.kind === 'session') setPendingSignedSession(null);
          if (item.body.kind === 'guest_import') {
            setAccountProgressRevision((value) => value + 1);
          }
          setStatsError(null);
        } catch (error) {
          if (error instanceof ProgressSyncError && !error.retryable) {
            if (
              item.body.kind === 'session' ||
              item.body.kind === 'guest_import'
            ) {
              setStatsError(
                `${error.message} The saved update was retained for recovery.`,
              );
              break;
            }
            replaceProgressOutbox((current) =>
              removeProgressMutation(current, item.id),
            );
            if (item.body.kind === 'session') setPendingSignedSession(null);
            setStatsError(error.message);
            continue;
          }
          setStatsError(
            'Saved offline. Progress will sync automatically when the connection returns.',
          );
          break;
        }
      }
    } finally {
      outboxFlushInFlightRef.current = false;
    }
  }, [
    initialUser,
    outboxHydrated,
    persistenceScope,
    postProgress,
    replaceProgressOutbox,
  ]);
  /* oxlint-enable react/react-compiler */

  useEffect(() => {
    void syncWake;
    void flushProgressOutbox();
  }, [flushProgressOutbox, progressOutbox, syncWake]);

  // The compiler cannot currently infer the two stable local persistence callbacks.
  // oxlint-disable-next-line react/react-compiler
  const saveCompletedSession = useCallback(async () => {
    if (tourMode) {
      clearActiveSession();
      return;
    }
    const focusMinutes = Math.max(1, Math.round(duration / 60));
    const sessionId = activeSessionIdRef.current ?? persistentId('session');
    if (!activeSessionIdRef.current) {
      activeSessionIdRef.current = sessionId;
      activeSessionStartedAtRef.current = Date.now() - duration * 1000;
      setActiveSessionId(sessionId);
    }
    const completedOn =
      endAtRef.current > 0 && endAtRef.current <= Date.now() + 60_000
        ? new Date(endAtRef.current)
        : new Date();
    const completedAt = completedOn.toISOString();
    const completedDateKey = localDateKey(completedOn);
    const townInput = {
      biome: worldConfig.biome,
      minutes: focusMinutes,
      sessionId,
      completedAt,
      taskTitle: focusTask,
    } as const;
    const townResult = advanceLivingTownAfterSession(
      worldSystems.livingTown,
      townInput,
    );
    const nextWorldSystems: WorldSystemState = {
      ...worldSystems,
      livingTown: townResult.state,
      weatherMemory: weatherAfterSession(
        worldSystems.weatherMemory,
        worldConfig.weather,
        worldSystems.season,
      ),
    };
    setLastTownResult(townResult);
    setWorldSystemToast(townResult.summary);
    if (initialUser) setSessionSaveInFlight(true);
    setWorldSystems(nextWorldSystems);
    if (!initialUser) {
      try {
        window.localStorage.setItem(
          'moss-minutes-world-systems-v1',
          JSON.stringify(nextWorldSystems),
        );
      } catch {
        setWorldSystemError(
          'This browser blocked local saving. Keep this tab open to retain the completed town work.',
        );
      }
      const guestResult = advanceGuestProgressAfterSession(guestProgress, {
        sessionId,
        biome: worldConfig.biome,
        dateKey: completedDateKey,
        durationSeconds: duration,
        detailsBuilt: jobs.length,
        completedAt,
        taskTitle: focusTask,
        townSummary: townResult.summary,
      });
      setGuestProgress(guestResult.state);
      setFoundSecrets(guestResult.state.profile.secretsFound);
      if (!persistGuestProgress(guestResult.state)) {
        setStatsError(
          'This browser blocked local saving. Keep this tab open so the finished session stays visible.',
        );
      } else {
        setStatsError(null);
      }
      setLastAward({
        xp: guestResult.xpEarned,
        label: `${focusMinutes} focused minutes`,
      });
      clearActiveSession();
      return;
    }
    const payload = {
      kind: 'session',
      sessionId,
      dateKey: completedDateKey,
      completedAt,
      durationSeconds: duration,
      biome: worldConfig.biome,
      mode: 'focus',
      taskTitle: focusTask,
      townSummary: townResult.summary,
    };
    try {
      await postProgress(payload);
      replaceProgressOutbox((current) =>
        removeProgressMutation(current, `session:${sessionId}`),
      );
      setPendingSignedSession(null);
      setStatsError(null);
      clearActiveSession();
    } catch {
      replaceProgressOutbox((current) =>
        markProgressMutationAttempt(
          enqueueProgressMutation(
            current,
            payload,
            Date.now(),
            persistenceScope,
            guestImportSourceId(),
          ),
          `session:${sessionId}`,
        ),
      );
      setPendingSignedSession(payload);
      setStatsError(
        outboxStorageAvailableRef.current
          ? 'This session is safe in your offline outbox and will sync automatically when the connection returns.'
          : 'This browser blocked offline saving. Keep this tab open and use Retry save.',
      );
      if (outboxStorageAvailableRef.current) clearActiveSession();
    } finally {
      setSessionSaveInFlight(false);
    }
  }, [
    clearActiveSession,
    duration,
    focusTask,
    guestProgress,
    initialUser,
    jobs.length,
    postProgress,
    persistenceScope,
    replaceProgressOutbox,
    tourMode,
    worldSystems,
    worldConfig.biome,
    worldConfig.weather,
  ]);

  const retryPendingSession = async () => {
    if (!pendingSignedSession || sessionSaveInFlight) return;
    setSessionSaveInFlight(true);
    try {
      const data = await postProgress(pendingSignedSession);
      if (!data) throw new Error('A signed-in account is required.');
      if (!data.award) {
        const focusMinutes = Math.max(
          1,
          Math.round(Number(pendingSignedSession.durationSeconds) / 60),
        );
        setLastAward({
          xp: Math.min(1_600, focusMinutes * 12 + 50),
          label: `${focusMinutes} focused minutes`,
        });
      }
      const sessionId = pendingSignedSession.sessionId;
      if (typeof sessionId === 'string') {
        replaceProgressOutbox((current) =>
          removeProgressMutation(current, `session:${sessionId}`),
        );
      }
      setPendingSignedSession(null);
      setStatsError(null);
    } catch {
      setStatsError(
        'The session is still safe offline and will retry when the connection returns.',
      );
    } finally {
      setSessionSaveInFlight(false);
    }
  };

  const completeTimer = useCallback(() => {
    setRemaining(0);
    setRunning(false);
    setCompleted(true);
    setCompletionDismissed(false);
    if (!completionSavedRef.current && worldMutationReady) {
      completionSavedRef.current = true;
      void saveCompletedSession();
      if (soundOn) ringChime(true);
    }
  }, [ringChime, saveCompletedSession, soundOn, worldMutationReady]);

  useEffect(() => {
    if (
      !timerHydrated ||
      !worldMutationReady ||
      !completed ||
      !activeSessionId ||
      completionSavedRef.current
    )
      return;
    completionSavedRef.current = true;
    void saveCompletedSession();
    if (soundOn) ringChime(true);
  }, [
    activeSessionId,
    completed,
    ringChime,
    saveCompletedSession,
    soundOn,
    timerHydrated,
    worldMutationReady,
  ]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const next = Math.max(0, (endAtRef.current - Date.now()) / 1000);
      setRemaining(next);
      if (next <= 0) completeTimer();
    };
    tick();
    const timer = window.setInterval(tick, 1_000);
    return () => window.clearInterval(timer);
  }, [completeTimer, running]);

  useEffect(() => {
    if (!secretToast) return;
    const timer = window.setTimeout(() => setSecretToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [secretToast]);

  const recentJobs = useMemo(
    () => jobs.slice(Math.max(0, builtCount - 4), builtCount).reverse(),
    [builtCount, jobs],
  );

  const begin = (seconds = remaining) => {
    if (
      seconds <= 0 ||
      sessionSaveInFlight ||
      pendingSignedSession ||
      activeTransit ||
      completionAwaitingWorld
    )
      return;
    if (soundOn) unlockChime();
    if (completed || !activeSessionIdRef.current) {
      completionSavedRef.current = false;
      const sessionId = persistentId('session');
      activeSessionIdRef.current = sessionId;
      activeSessionStartedAtRef.current = Date.now();
      setActiveSessionId(sessionId);
      setSessionBaseSessions(
        (progressDashboard?.biomes ?? guestBiomes)[worldConfig.biome].sessions,
      );
    }
    setLastAward(null);
    setLastTownResult(null);
    setCompletionDismissed(false);
    setCompleted(false);
    setRemaining(seconds);
    endAtRef.current = Date.now() + seconds * 1000;
    setRunning(true);
  };

  const beginFreshSession = () => {
    if (
      sessionSaveInFlight ||
      pendingSignedSession ||
      activeTransit ||
      completionAwaitingWorld
    )
      return;
    setTourMode(false);
    begin(duration);
  };

  const pause = () => {
    const next = Math.max(0, (endAtRef.current - Date.now()) / 1000);
    if (next <= 0) {
      completeTimer();
      return;
    }
    setRemaining(next);
    setRunning(false);
  };

  const chooseDuration = (minutes: number) => {
    if (completionAwaitingWorld) return;
    const seconds = minutes * 60;
    setRunning(false);
    setCompleted(false);
    setCompletionDismissed(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setLastTownResult(null);
    setDuration(seconds);
    setRemaining(seconds);
    clearActiveSession();
  };

  const changeCustomMinutes = (delta: number) => {
    const current = Math.round(duration / 60);
    chooseDuration(Math.min(180, Math.max(1, current + delta)));
  };

  const reset = () => {
    if (sessionSaveInFlight || pendingSignedSession || completionAwaitingWorld)
      return;
    setRunning(false);
    setCompleted(false);
    setCompletionDismissed(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setLastTownResult(null);
    setRemaining(duration);
    clearActiveSession();
  };

  const prepareWorldChange = () => {
    setRunning(false);
    setCompleted(false);
    setCompletionDismissed(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setLastTownResult(null);
    setRemaining(duration);
    clearActiveSession();
  };

  const makeRandomSeed = () => {
    const next = crypto.getRandomValues(new Uint32Array(1))[0] % 10000;
    return `MOSS-${String(next).padStart(4, '0')}`;
  };

  const randomIndex = (length: number) =>
    crypto.getRandomValues(new Uint32Array(1))[0] % length;

  const generateNewWorld = () => {
    prepareWorldChange();
    setWorldSeed(makeRandomSeed());
  };

  const openWorldLab = () => {
    setAtlasOpen(false);
    setDetailsOpen(false);
    setWorldSystemsOpen(false);
    setLivingTownOpen(false);
    setWorldDraft(worldConfig);
    setDraftSeed(worldSeed);
    setWorldLabOpen(true);
  };

  const surpriseWorldDraft = () => {
    const biome = BIOME_ATLAS[randomIndex(BIOME_ATLAS.length)].id;
    const next: Record<string, string> = {
      ...configForBiome(biome, worldDraft),
    };
    WORLD_LAB_GROUPS.forEach((group) => {
      const option = group.options[randomIndex(group.options.length)];
      next[group.key] = option.value;
    });
    setWorldDraft(next as WorldConfig);
    setDraftSeed(makeRandomSeed());
  };

  const applyWorldDraft = () => {
    prepareWorldChange();
    const cleanSeed = draftSeed
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 24);
    setWorldSeed(cleanSeed || makeRandomSeed());
    setWorldConfig(worldDraft);
    setWorldLabOpen(false);
  };

  const selectBiome = (biome: BiomeId) => {
    if (sessionLocked || biome === worldConfig.biome) return;
    prepareWorldChange();
    const next = configForBiome(biome, worldConfig);
    setWorldConfig(next);
    setWorldDraft(next);
    setSessionBaseSessions(
      (progressDashboard?.biomes ?? guestBiomes)[biome].sessions,
    );
  };

  const startTour = () => {
    if (soundOn) unlockChime();
    clearActiveSession();
    setTourMode(true);
    setRemaining(60);
    setCompleted(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setLastTownResult(null);
    endAtRef.current = Date.now() + 60_000;
    setRunning(true);
  };

  const previewFinishedBiome = () => {
    clearActiveSession();
    setTourMode(true);
    setRemaining(0);
    setRunning(false);
    setCompleted(true);
    setCompletionDismissed(true);
    completionSavedRef.current = true;
    setLastAward(null);
    setLastTownResult(null);
  };

  const revealSecret = (secret: (typeof SECRETS)[number]) => {
    setSecretToast(secret);
    if (!initialUser) {
      const result = recordGuestSecret(guestProgress, secret.id);
      if (result.awarded) {
        setGuestProgress(result.state);
        setFoundSecrets(result.state.profile.secretsFound);
        setLastAward({ xp: result.xpEarned, label: 'Secret discovered' });
        if (!persistGuestProgress(result.state)) {
          setStatsError(
            'This browser blocked local saving, so keep this tab open to retain the discovery.',
          );
        }
      }
      if (soundOn) ringChime(false);
      return;
    }
    const isNew = !foundSecrets.includes(secret.id);
    if (isNew) {
      const payload = { kind: 'secret', secretId: secret.id };
      setFoundSecrets((previous) => [...previous, secret.id]);
      void postProgress(payload)
        .then(() => {
          replaceProgressOutbox((current) =>
            removeProgressMutation(current, `secret:${secret.id}`),
          );
        })
        .catch((error) => {
          if (!(error instanceof ProgressSyncError) || error.retryable) {
            replaceProgressOutbox((current) =>
              enqueueProgressMutation(
                current,
                payload,
                Date.now(),
                persistenceScope,
                guestImportSourceId(),
              ),
            );
            setStatsError(
              'The discovery is safe offline and will sync automatically.',
            );
            return;
          }
          setStatsError(error.message);
        });
    }
    if (soundOn) ringChime(false);
  };

  const revealSecretById = (secretId: string) => {
    const secret = SECRETS.find((candidate) => candidate.id === secretId);
    if (secret) revealSecret(secret);
  };

  const recordWildlifeSighting = useCallback(
    (wildlifeId: string) => {
      if (!requireWorldMutationReady()) return;
      const animal = WILDLIFE.find((candidate) => candidate.id === wildlifeId);
      if (!animal || worldSystems.wildlifeSeen.includes(wildlifeId)) return;
      setWorldSystems((previous) => ({
        ...previous,
        wildlifeSeen: [...previous.wildlifeSeen, wildlifeId],
      }));
      setWorldSystemToast(`${animal.icon} Field guide updated: ${animal.name}`);
    },
    [requireWorldMutationReady, worldSystems.wildlifeSeen],
  );

  const recordPlayerLocation = useCallback((next: PlayerWorldLocation) => {
    setPlayerLocation((previous) => {
      if (
        previous &&
        previous.biome === next.biome &&
        previous.location === next.location &&
        Math.hypot(previous.x - next.x, previous.z - next.z) < 2.5
      )
        return previous;
      return next;
    });
  }, []);

  const applyLivingTownAction = useCallback(
    (action: (state: LivingTownState) => LivingTownActionResult) => {
      if (!requireWorldMutationReady()) return;
      const result = action(worldSystems.livingTown);
      setWorldSystems((previous) => ({
        ...previous,
        livingTown: action(previous.livingTown).state,
      }));
      setWorldSystemToast(result.summary);
      if (result.changed && soundOn) ringChime(false);
    },
    [requireWorldMutationReady, ringChime, soundOn, worldSystems.livingTown],
  );

  const chooseTownBlueprint = useCallback(
    (blueprintId: string) => {
      const at = new Date();
      applyLivingTownAction((state) =>
        startTownBlueprint(state, blueprintId, at),
      );
    },
    [applyLivingTownAction],
  );

  const charterContinentalWork = useCallback(
    (workId: string) => {
      const at = new Date();
      applyLivingTownAction((state) => startContinentalWork(state, workId, at));
    },
    [applyLivingTownAction],
  );

  const acceptResidentCommission = useCallback(
    (commissionId: string) => {
      const at = new Date();
      applyLivingTownAction((state) =>
        acceptTownCommission(state, commissionId, at),
      );
    },
    [applyLivingTownAction],
  );

  const collectResidentCommission = useCallback(
    (commissionId: string) => {
      const at = new Date();
      applyLivingTownAction((state) =>
        claimTownCommission(state, commissionId, at),
      );
    },
    [applyLivingTownAction],
  );

  const interactWithTownHotspot = useCallback(
    (hotspotId: string) => {
      const at = new Date();
      applyLivingTownAction((state) => visitTownHotspot(state, hotspotId, at));
    },
    [applyLivingTownAction],
  );

  const beginTownExpedition = useCallback(
    (expeditionId: string) => {
      const at = new Date();
      applyLivingTownAction((state) =>
        startTownExpedition(state, expeditionId, at),
      );
    },
    [applyLivingTownAction],
  );

  const pinLivingTownQuest = (questId: string | null) => {
    if (!requireWorldMutationReady()) return;
    const result = pinTownQuest(worldSystems.livingTown, questId);
    setWorldSystems((previous) => ({
      ...previous,
      livingTown: pinTownQuest(previous.livingTown, questId).state,
    }));
    setWorldSystemToast(result.summary);
  };

  const claimLivingTownQuest = (questId: string) => {
    if (!requireWorldMutationReady()) return;
    const result = claimTownQuest(worldSystems.livingTown, questId);
    setWorldSystems((previous) => ({
      ...previous,
      livingTown: claimTownQuest(previous.livingTown, questId).state,
    }));
    setWorldSystemToast(result.summary);
    if (result.claimed && soundOn) ringChime(false);
  };

  const converseWithResident = useCallback(
    (residentId: string) => {
      if (!requireWorldMutationReady()) return;
      const result = talkToResident(worldSystems.livingTown, residentId);
      setWorldSystems((previous) => ({
        ...previous,
        livingTown: talkToResident(previous.livingTown, residentId).state,
      }));
      setWorldSystemToast(result.summary);
      if (result.talked && soundOn) ringChime(false);
    },
    [requireWorldMutationReady, ringChime, soundOn, worldSystems.livingTown],
  );

  useEffect(() => {
    if (!nearbyResident || photoMode) return;
    const talkFromWorld = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.key.toLowerCase() !== 'e' ||
        target?.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        atlasOpen ||
        worldLabOpen ||
        worldSystemsOpen ||
        livingTownOpen
      )
        return;
      event.preventDefault();
      converseWithResident(nearbyResident.id);
    };
    window.addEventListener('keydown', talkFromWorld);
    return () => window.removeEventListener('keydown', talkFromWorld);
  }, [
    atlasOpen,
    converseWithResident,
    livingTownOpen,
    nearbyResident,
    photoMode,
    worldLabOpen,
    worldSystemsOpen,
  ]);

  const changeSeason = (season: SeasonId) => {
    if (!requireWorldMutationReady()) return;
    setWorldSystems((previous) => ({ ...previous, season }));
    setWorldSystemToast(
      `Season changed to ${season}. The whole continent is adapting.`,
    );
  };

  const placeDecoration = (kind: DecorationKind) => {
    if (!requireWorldMutationReady()) return;
    if (!DECORATIONS.some((decoration) => decoration.id === kind)) return;
    const occupied = worldSystems.decorations.filter(
      (decoration) => decoration.biome === worldConfig.biome,
    );
    const slot = Array.from({ length: 12 }, (_, index) => index).find(
      (index) => !occupied.some((decoration) => decoration.slot === index),
    );
    if (slot === undefined) {
      setWorldSystemToast(
        `${BIOME_BY_ID[worldConfig.biome].name} has filled all 12 decorating plots. Remove one prop to make room.`,
      );
      return;
    }
    const id =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setWorldSystems((previous) => ({
      ...previous,
      decorations: [
        ...previous.decorations,
        {
          biome: worldConfig.biome,
          id,
          kind,
          placedAt: new Date().toISOString(),
          slot,
        },
      ],
    }));
    setWorldSystemToast(
      `${DECORATIONS.find((decoration) => decoration.id === kind)?.label ?? 'Decoration'} added to ${BIOME_BY_ID[worldConfig.biome].name}.`,
    );
  };

  const removeDecoration = (id: string) => {
    if (!requireWorldMutationReady()) return;
    const decoration = worldSystems.decorations.find(
      (candidate) => candidate.id === id,
    );
    if (!decoration) return;
    setWorldSystems((previous) => ({
      ...previous,
      decorations: previous.decorations.filter(
        (candidate) => candidate.id !== id,
      ),
    }));
    setWorldSystemToast('Decoration removed. Its plot is available again.');
  };

  const startTransit = (transitId: TransitId) => {
    const route = TRANSIT_ROUTES.find(
      (candidate) => candidate.id === transitId,
    );
    if (!route) return;
    if (activeTransit) {
      setWorldSystemToast(
        'Finish the current route before boarding another one.',
      );
      return;
    }
    if (sessionLocked) {
      setWorldSystemToast(
        sessionSaveInFlight
          ? 'Wait for this completed chapter to finish saving before boarding transit.'
          : running
            ? 'Pause, then reset the focus timer before boarding transit so this session stays in its selected district.'
            : pendingSignedSession
              ? 'Retry the finished session save before boarding transit.'
              : 'Reset the paused focus session before boarding transit.',
      );
      return;
    }
    setPhotoMode(false);
    setWorldSystemsOpen(false);
    setActiveTransit(transitId);
    setTransitNonce((value) => value + 1);
    setWorldSystemToast(`${route.icon} Boarding ${route.name}.`);
  };

  const completeTransit = useCallback(() => {
    if (!activeTransit) return;
    const route = TRANSIT_ROUTES.find(
      (candidate) => candidate.id === activeTransit,
    );
    setActiveTransit(null);
    if (!route) return;
    setRunning(false);
    setCompleted(false);
    setCompletionDismissed(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setLastTownResult(null);
    setRemaining(duration);
    setWorldConfig((previous) => configForBiome(route.to, previous));
    setWorldDraft((previous) => configForBiome(route.to, previous));
    setSessionBaseSessions(
      (progressDashboard?.biomes ?? guestBiomes)[route.to].sessions,
    );
    setWorldSystemToast(
      `${route.icon} Arrived at ${BIOME_BY_ID[route.to].name}.`,
    );
  }, [activeTransit, duration, guestBiomes, progressDashboard?.biomes]);

  const changeReplayProgress = (next: number | null) => {
    const normalized = next === null ? null : Math.min(1, Math.max(0, next));
    replayProgressRef.current = normalized;
    setReplayProgress(normalized);
    if (normalized === null) setReplayPlaying(false);
  };

  const changeReplayPlaying = (playing: boolean) => {
    if (
      playing &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      replayProgressRef.current = 1;
      setReplayProgress(1);
      setReplayPlaying(false);
      setWorldSystemToast(
        'Reduced Motion is on, so the build replay moved directly to its final frame.',
      );
      return;
    }
    if (
      playing &&
      (replayProgressRef.current === null || replayProgressRef.current >= 1)
    ) {
      replayProgressRef.current = 0;
      setReplayProgress(0);
    }
    setReplayPlaying(playing);
  };

  const saveWorldPhoto = () => {
    const canvas = sceneRef.current?.querySelector('canvas');
    if (!(canvas instanceof HTMLCanvasElement)) {
      setWorldSystemToast(
        'The camera is still warming up. Try the snapshot again in a moment.',
      );
      return;
    }
    const receivePhoto = (blob: Blob | null) => {
      if (!blob) {
        setWorldSystemToast(
          'The snapshot could not be developed. Try once more after moving the camera.',
        );
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `moss-minutes-${worldConfig.biome}-${worldSeed.toLowerCase()}.png`;
      document.body.insertAdjacentElement('beforeend', link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setWorldSystemToast('Photo saved as a full-resolution PNG.');
    };
    canvas.dispatchEvent(
      new CustomEvent('moss-minutes:capture-world', {
        detail: { receivePhoto },
      }),
    );
  };

  const pipLine = completed
    ? tourMode
      ? 'Blueprint opened. Nothing was saved, so explore every corner.'
      : 'All done! The kettle is already on.'
    : running
      ? currentJob.action
      : builtCount > 0
        ? 'Tiny tea break? I can keep going.'
        : 'Plans ready. Boots tied. Let’s make somewhere lovely.';

  const profile = progressDashboard?.profile;
  const activeBiome = BIOME_BY_ID[worldConfig.biome];
  const biomeRecords = progressDashboard?.biomes ?? guestBiomes;
  const biomeProgress = biomeRecords[worldConfig.biome];
  const sessionInFlight = tourMode || completed || sessionLocked;
  const worldBuildProgress = tourMode
    ? progress
    : Math.min(
        1,
        ((sessionInFlight ? sessionBaseSessions : biomeProgress.sessions) +
          (sessionInFlight ? progress : 0)) /
          BIOME_COMPLETION_SESSIONS,
      );
  const completedBiomeChapters = Math.min(
    BIOME_COMPLETION_SESSIONS,
    biomeProgress.sessions,
  );
  const biomeComplete = !tourMode && worldBuildProgress >= 0.999;
  const nextBiomeChapter = Math.min(
    BIOME_COMPLETION_SESSIONS,
    completedBiomeChapters + 1,
  );
  const progressByBiome = useMemo(
    () =>
      Object.fromEntries(
        BIOME_ATLAS.map((biome) => [
          biome.id,
          biome.id === worldConfig.biome
            ? worldBuildProgress
            : Math.min(
                1,
                biomeRecords[biome.id].sessions / BIOME_COMPLETION_SESSIONS,
              ),
        ]),
      ) as Record<BiomeId, number>,
    [biomeRecords, worldBuildProgress, worldConfig.biome],
  );
  const todayMinutes = activityMap.get(currentDayKey)?.minutes ?? 0;
  const weekMinutes = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    return activityMap.get(localDateKey(date))?.minutes ?? 0;
  }).reduce((total, minutes) => total + minutes, 0);
  const yearTotals = useMemo(
    () =>
      yearDays.reduce(
        (total, cell) => {
          const activity = cell ? activityMap.get(cell.key) : undefined;
          return {
            minutes: total.minutes + (activity?.minutes ?? 0),
            sessions: total.sessions + (activity?.sessions ?? 0),
          };
        },
        { minutes: 0, sessions: 0 },
      ),
    [activityMap, yearDays],
  );
  const totalBuiltChapters = BIOME_ATLAS.reduce(
    (total, biome) =>
      total +
      Math.min(BIOME_COMPLETION_SESSIONS, biomeRecords[biome.id].sessions),
    0,
  );
  const districtsStarted = BIOME_ATLAS.filter(
    (biome) => biomeRecords[biome.id].sessions > 0,
  ).length;

  return (
    <main className="min-h-dvh overflow-x-hidden bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-foreground [&_a]:touch-manipulation [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-offset-2 [&_a]:focus-visible:outline-primary [&_button]:touch-manipulation [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-primary">
      <a
        href="#timer"
        className="sr-only fixed left-[max(1rem,env(safe-area-inset-left))] top-[max(1rem,env(safe-area-inset-top))] z-[100] rounded-xl bg-card px-4 py-3 text-sm font-semibold shadow-xl focus-visible:not-sr-only"
      >
        Skip to Timer
      </a>
      <h1 className="sr-only">
        Moss &amp; Minutes Focus Timer &amp; Evolving World
      </h1>
      <header className="mx-auto flex w-full max-w-[1600px] items-center justify-between border-b border-border/65 px-3 py-3 sm:px-5 sm:py-4">
        <a
          href="#timer"
          aria-label="Moss & Minutes — jump to the timer"
          className="flex items-center gap-2 font-semibold tracking-[-0.035em]"
        >
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sprout className="size-4" aria-hidden="true" />
          </span>
          <span className="hidden min-[390px]:inline">Moss &amp; Minutes</span>
        </a>
        <div className="flex items-center gap-2">
          {initialUser ? (
            <a
              href="#journey"
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-border bg-card py-1.5 pl-1.5 pr-3 shadow-sm transition-colors hover:bg-muted"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-[11px] font-bold uppercase text-primary-foreground">
                {initialUser.email.slice(0, 1)}
              </span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-44 truncate text-[11px] font-semibold leading-4">
                  {initialUser.email}
                </span>
                <span className="block text-[11px] font-medium text-muted-foreground">
                  {dashboard
                    ? `Level ${dashboard.profile.level} · ${dashboard.profile.title}`
                    : 'Loading your valley…'}
                </span>
              </span>
            </a>
          ) : authConfigured ? (
            <form action={signInPath} method="post" target="_top">
              <button
                type="submit"
                className="flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <span
                  className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285f4]"
                  aria-hidden="true"
                >
                  G
                </span>{' '}
                <span className="hidden sm:inline">Sign in with Google</span>
                <span className="sm:hidden">Sign in</span>
              </button>
            </form>
          ) : (
            <output
              className="flex size-11 items-center justify-center gap-2 rounded-lg border border-border bg-card text-[10px] font-semibold text-muted-foreground sm:h-11 sm:w-auto sm:px-3"
              aria-label="Google sign-in setup pending"
              title="Add the Google OAuth client ID and secret to activate sign-in"
            >
              <span
                className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285f4] shadow-sm"
                aria-hidden="true"
              >
                G
              </span>{' '}
              <span className="hidden sm:inline">Google setup pending</span>
            </output>
          )}
          <FirstRunGuide
            hasProgress={
              !guestProgressHydrated ||
              statsLoading ||
              (progressDashboard?.profile.totalSessions ?? 0) > 0
            }
          />
          <PeacefulAudioControl
            chimesOn={soundOn}
            onChimesChange={(enabled) => {
              setSoundOn(enabled);
              if (enabled) unlockChime();
            }}
          />
          {initialUser && (
            <form action={signOutPath} method="post" target="_top">
              <button
                type="submit"
                className="hidden size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:grid"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      </header>

      {worldSystemError && (
        <div
          role="alert"
          className="fixed left-1/2 top-20 z-[101] flex w-[min(92vw,660px)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-[#c86f54] bg-[#492f2a]/98 py-2 pl-4 pr-2 text-xs font-semibold leading-5 text-white shadow-xl backdrop-blur-md"
        >
          <span className="min-w-0 flex-1">{worldSystemError}</span>
          <button
            type="button"
            onClick={() => setWorldSystemError(null)}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
            aria-label="Dismiss world save error"
            title="Dismiss World Save Error"
          >
            ×
          </button>
        </div>
      )}

      {worldSystemToast && (
        <output
          aria-live="polite"
          className={`fixed left-1/2 z-[100] w-[min(92vw,560px)] -translate-x-1/2 rounded-2xl border border-[#c9a94d] bg-[#263f39]/96 px-4 py-3 text-center text-xs font-semibold text-white shadow-xl backdrop-blur-md ${worldSystemError ? 'top-40 sm:top-36' : 'top-20'}`}
        >
          {worldSystemToast}
        </output>
      )}

      <section
        id="timer"
        tabIndex={-1}
        className="mx-auto grid w-full max-w-[1600px] grid-cols-[minmax(0,1fr)] scroll-mt-4 gap-3 px-3 pb-4 pt-3 sm:px-5 lg:grid-cols-[326px_minmax(0,1fr)] lg:gap-4"
      >
        <aside className="order-1 flex min-w-0 flex-col rounded-[16px] border border-border bg-card/96 p-4 shadow-[0_14px_36px_rgba(45,55,36,0.07)] sm:p-5 lg:min-h-[calc(100dvh-108px)]">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.19em] text-muted-foreground">
              Build session
            </p>
            <span className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-foreground">
              {tourMode && completed
                ? 'Finished preview'
                : tourMode
                  ? 'One-minute tour'
                  : biomeComplete
                    ? 'District complete'
                    : `District chapter ${String(nextBiomeChapter).padStart(2, '0')}`}
            </span>
          </div>

          {progressDashboard && (
            <a
              href="#journey"
              aria-label={`View level ${progressDashboard.profile.level} progress and yearbook`}
              className="mt-4 block rounded-lg border border-border bg-muted/55 p-3 transition-colors hover:bg-muted"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <Crown className="size-3.5 text-[#b78321]" /> Level{' '}
                  {progressDashboard.profile.level} ·{' '}
                  {progressDashboard.profile.title}
                </span>
                <span className="text-muted-foreground">
                  {progressDashboard.profile.xpIntoLevel}/
                  {progressDashboard.profile.xpForNextLevel} XP
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background">
                <div
                  className="h-full rounded-full bg-[#d7a63b]"
                  style={{
                    width: `${Math.min(100, (progressDashboard.profile.xpIntoLevel / progressDashboard.profile.xpForNextLevel) * 100)}%`,
                  }}
                />
              </div>
            </a>
          )}

          <div className="mt-4">
            <button
              type="button"
              onClick={() => setBiomePickerOpen((open) => !open)}
              aria-expanded={biomePickerOpen}
              aria-controls="session-biome-picker"
              className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border border-border bg-muted/45 px-3 py-2 text-left transition-colors hover:bg-muted"
            >
              <span
                className="grid size-8 shrink-0 place-items-center rounded-md bg-background text-base shadow-sm"
                aria-hidden="true"
              >
                {activeBiome.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Session district
                </span>
                <span className="block truncate text-xs font-semibold">
                  {activeBiome.name} · {completedBiomeChapters}/
                  {BIOME_COMPLETION_SESSIONS} chapters
                </span>
              </span>
              <ChevronRight
                className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${biomePickerOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>

            {biomePickerOpen && (
              <fieldset
                id="session-biome-picker"
                className="mt-2 rounded-lg border border-border bg-muted/25 p-3"
                disabled={sessionLocked}
              >
                <legend className="sr-only">
                  Choose where this session grows
                </legend>
                <div
                  className="grid grid-cols-5 gap-1.5"
                  aria-label="Biome atlas"
                >
                  {BIOME_ATLAS.map((biome) => {
                    const selected = worldConfig.biome === biome.id;
                    const progressForBiome = (progressDashboard?.biomes ??
                      guestBiomes)[biome.id];
                    return (
                      <button
                        key={biome.id}
                        type="button"
                        aria-label={`${biome.name}, ${progressForBiome.sessions} completed sessions`}
                        aria-pressed={selected}
                        onClick={() => selectBiome(biome.id)}
                        title={
                          sessionLocked
                            ? sessionLockReason
                            : `${biome.name} · ${biome.signature}`
                        }
                        className={`relative grid min-h-12 place-items-center rounded-xl border text-lg transition-[transform,background-color,border-color,box-shadow] motion-reduce:transform-none motion-reduce:transition-none ${selected ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-background hover:-translate-y-0.5 hover:border-primary/55 hover:bg-muted'} disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        <span aria-hidden="true">{biome.icon}</span>
                        {progressForBiome.sessions > 0 && (
                          <span
                            className={`absolute right-1 top-1 size-1.5 rounded-full ${selected ? 'bg-[#f5d774]' : 'bg-primary'}`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 rounded-md bg-background p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">
                        {activeBiome.base}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                        {activeBiome.signature}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-primary tabular-nums">
                      {Math.round(worldBuildProgress * 100)}%
                    </span>
                  </div>
                  <div
                    className="mt-2 h-1 overflow-hidden rounded-full bg-muted"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
                      style={{ width: `${worldBuildProgress * 100}%` }}
                    />
                  </div>
                  <progress
                    className="sr-only"
                    aria-label={`${activeBiome.name} construction progress`}
                    value={Math.round(worldBuildProgress * 100)}
                    max={100}
                  >
                    {Math.round(worldBuildProgress * 100)}%
                  </progress>
                </div>
              </fieldset>
            )}
          </div>

          <div className="mt-2">
            <button
              type="button"
              onClick={() => setFocusIntentionOpen((open) => !open)}
              aria-expanded={focusIntentionOpen}
              aria-controls="session-focus-intention"
              className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-muted"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Focus intention · optional
                </span>
                <span className="block truncate text-xs font-semibold">
                  {focusTask.trim() || 'Add what you want to move forward'}
                </span>
              </span>
              <ChevronRight
                className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${focusIntentionOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>
            {focusIntentionOpen && (
              <div
                id="session-focus-intention"
                className="mt-2 rounded-lg border border-border bg-muted/25 p-3"
              >
                <label
                  htmlFor="focus-task"
                  className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground"
                >
                  <span>What should this session move forward?</span>
                  <span className="font-medium tabular-nums tracking-normal">
                    {focusTask.length}/100
                  </span>
                </label>
                <Input
                  id="focus-task"
                  name="focus-task"
                  autoComplete="off"
                  maxLength={100}
                  value={focusTask}
                  onChange={(event) => setFocusTask(event.target.value)}
                  disabled={
                    running ||
                    sessionSaveInFlight ||
                    Boolean(pendingSignedSession) ||
                    Boolean(activeTransit)
                  }
                  placeholder="Example: Draft the opening scene…"
                  className="mt-2 h-11 rounded-md bg-background text-base sm:text-sm"
                />
                <p className="mt-1.5 text-[10px] leading-4 text-muted-foreground">
                  Pip adds this intention to the town chronicle when the timer
                  finishes.
                </p>
              </div>
            )}
          </div>

          <div className="mt-6">
            <p className="text-[clamp(4.4rem,7vw,6.7rem)] font-semibold leading-none tracking-[-0.08em] tabular-nums">
              {formatTime(remaining)}
            </p>
            <div
              className="mt-5 h-2 overflow-hidden rounded-full bg-muted"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <progress
              className="sr-only"
              aria-label="Current focus session"
              value={Math.round(progress * 100)}
              max={100}
            >
              {Math.round(progress * 100)}%
            </progress>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {builtCount} of {jobs.length} chapter actions
              </span>
              <span>{Math.round(progress * 100)}%</span>
            </div>
          </div>

          <div
            className="mt-7 grid grid-cols-4 gap-2"
            aria-label="Timer presets"
          >
            {[5, 15, 25, 45].map((minutes) => (
              <button
                key={minutes}
                type="button"
                disabled={sessionLocked}
                onClick={() => chooseDuration(minutes)}
                className={`min-h-11 rounded-md border px-2 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${!tourMode && duration === minutes * 60 ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted disabled:hover:bg-background'}`}
              >
                {minutes}m
              </button>
            ))}
          </div>

          {sessionLocked && (
            <p
              className="mt-2 text-[10px] font-medium leading-4 text-muted-foreground"
              aria-live="polite"
            >
              {sessionSaveInFlight
                ? 'Saving this completed chapter to your account…'
                : pendingSignedSession
                  ? 'This completed chapter is waiting to sync. Use Retry save before starting another session.'
                  : completionAwaitingWorld
                    ? 'This finished chapter is safe in this tab. Reconnect to load your account world before starting another session.'
                    : activeTransit
                      ? 'Finish the current transit route before starting or changing a focus session.'
                      : running
                        ? 'Pause the timer before changing the duration, resetting, or opening a preview.'
                        : 'Reset this paused session before changing the duration or opening a preview.'}
            </p>
          )}

          <div className="mt-6 grid grid-cols-[1fr_auto] gap-2">
            <Button
              onClick={() => {
                if (pendingSignedSession) void retryPendingSession();
                else if (running) pause();
                else if (completed) beginFreshSession();
                else begin();
              }}
              disabled={
                sessionSaveInFlight ||
                Boolean(activeTransit) ||
                completionAwaitingWorld
              }
              size="lg"
              className="h-12 rounded-lg text-base shadow-[0_8px_20px_rgba(55,88,55,0.18)]"
            >
              {sessionSaveInFlight ? (
                <Timer
                  data-icon="inline-start"
                  className="animate-pulse motion-reduce:animate-none"
                />
              ) : pendingSignedSession ? (
                <RotateCcw data-icon="inline-start" />
              ) : completionAwaitingWorld ? (
                <Timer
                  data-icon="inline-start"
                  className="animate-pulse motion-reduce:animate-none"
                />
              ) : activeTransit ? (
                <Footprints data-icon="inline-start" />
              ) : running ? (
                <Pause data-icon="inline-start" className="fill-current" />
              ) : (
                <Play data-icon="inline-start" className="fill-current" />
              )}
              {sessionSaveInFlight
                ? 'Saving chapter…'
                : pendingSignedSession
                  ? 'Retry save'
                  : completionAwaitingWorld
                    ? 'Waiting for account world…'
                    : activeTransit
                      ? 'Traveling…'
                      : running
                        ? 'Pause timer'
                        : completed
                          ? 'Build again'
                          : remaining < activeTimerDuration
                            ? 'Resume building'
                            : 'Start building'}
            </Button>
            <Button
              onClick={reset}
              disabled={
                running ||
                sessionSaveInFlight ||
                Boolean(pendingSignedSession) ||
                Boolean(activeTransit) ||
                completionAwaitingWorld
              }
              variant="outline"
              size="icon-lg"
              className="size-12 rounded-lg"
              aria-label={
                sessionSaveInFlight
                  ? 'Wait for the session to finish saving'
                  : pendingSignedSession
                    ? 'Retry the session save before resetting'
                    : completionAwaitingWorld
                      ? 'Reconnect before resetting this completed session'
                      : activeTransit
                        ? 'Finish the transit route before resetting'
                        : running
                          ? 'Pause before resetting the timer'
                          : 'Reset timer'
              }
              title={
                sessionSaveInFlight
                  ? 'Wait for the Session to Finish Saving'
                  : pendingSignedSession
                    ? 'Retry the Session Save Before Resetting'
                    : completionAwaitingWorld
                      ? 'Reconnect Before Resetting This Completed Session'
                      : activeTransit
                        ? 'Finish the Transit Route Before Resetting'
                        : running
                          ? 'Pause Before Resetting'
                          : 'Reset Timer'
              }
            >
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-2 text-[10px] font-medium leading-4 text-muted-foreground">
            {pipFollowsBuilds
              ? 'Start the timer and Pip walks to each worksite, then places details while the landscape grows.'
              : 'Pip is parked. The timer still grows the landscape; turn Follow builds on in the world to watch him work.'}
          </p>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => setSessionToolsOpen((open) => !open)}
              aria-expanded={sessionToolsOpen}
              aria-controls="more-session-tools"
              className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-muted"
            >
              <Settings2
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold">
                  More session tools
                </span>
                <span className="block truncate text-[10px] text-muted-foreground">
                  Custom time · previews · town &amp; world
                </span>
              </span>
              <ChevronRight
                className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${sessionToolsOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>

            {sessionToolsOpen && (
              <div
                id="more-session-tools"
                className="mt-2 space-y-2 rounded-lg border border-border bg-muted/25 p-3"
              >
                <div className="flex min-h-11 items-center justify-between rounded-md bg-background pl-3 pr-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    Custom minutes
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={sessionLocked}
                      onClick={() => changeCustomMinutes(-1)}
                      className="grid size-11 place-items-center rounded-xl transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                      aria-label="Remove 1 minute"
                      title="Remove 1 minute"
                    >
                      <Minus className="size-3.5" aria-hidden="true" />
                    </button>
                    <span className="w-9 text-center text-sm font-semibold tabular-nums">
                      {Math.round(duration / 60)}
                    </span>
                    <button
                      type="button"
                      disabled={sessionLocked}
                      onClick={() => changeCustomMinutes(1)}
                      className="grid size-11 place-items-center rounded-xl transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                      aria-label="Add 1 minute"
                      title="Add 1 minute"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={sessionLocked}
                    onClick={() => {
                      setSessionToolsOpen(false);
                      startTour();
                    }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/45 px-2 text-[10px] font-semibold text-primary transition-colors hover:border-primary hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-primary/45 disabled:hover:bg-transparent"
                    title={
                      sessionLocked
                        ? sessionLockReason
                        : 'Run a 1-minute unsaved build preview'
                    }
                  >
                    <Timer className="size-3.5" aria-hidden="true" /> 1-Minute
                    Build
                  </button>
                  <button
                    type="button"
                    disabled={sessionLocked}
                    onClick={() => {
                      setSessionToolsOpen(false);
                      previewFinishedBiome();
                    }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#b68b35]/55 px-2 text-[10px] font-semibold text-[#80601f] transition-colors hover:border-[#b68b35] hover:bg-[#fff7dc] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#b68b35]/55 disabled:hover:bg-transparent"
                    title={
                      sessionLocked
                        ? sessionLockReason
                        : 'Reveal the finished district without saving progress'
                    }
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />{' '}
                    Finished Preview
                  </button>
                </div>

                <button
                  type="button"
                  disabled={sessionLocked}
                  onClick={() => {
                    setSessionToolsOpen(false);
                    openWorldLab();
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[#9eaf94] bg-[#edf3e8] px-3 text-left transition-colors hover:border-primary hover:bg-[#e7efe1] disabled:cursor-not-allowed disabled:opacity-50"
                  title={
                    sessionLocked
                      ? sessionLockReason
                      : 'Customize the selected district and atmosphere'
                  }
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-bold text-[#40563d]">
                    <Settings2 className="size-4 shrink-0" aria-hidden="true" />{' '}
                    Atlas Lab
                  </span>
                  <span className="truncate text-[10px] text-[#687763]">
                    {worldConfig.camera} · {worldConfig.time}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSessionToolsOpen(false);
                    openLivingTown();
                  }}
                  disabled={!worldSystemsHydrated}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[#b49b68] bg-[#fff4d8] px-3 text-left text-[#3f4938] transition-colors hover:border-[#8e7546] hover:bg-[#ffefc2] disabled:cursor-wait disabled:opacity-65"
                  title={
                    worldSystemsHydrated
                      ? 'Open Living Town (T)'
                      : 'Loading Living Town…'
                  }
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-bold">
                    <Building2 className="size-4 shrink-0" aria-hidden="true" />{' '}
                    Living Town
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold tabular-nums text-[#6b542c]">
                    {worldSystemsHydrated
                      ? `${activeSettlement.stage}/${activeTown.stages.length} stages`
                      : 'Loading…'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSessionToolsOpen(false);
                    openWorldSystems();
                  }}
                  disabled={!worldSystemsHydrated}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-[#879b7f] bg-[#263f39] px-3 text-left text-white transition-colors hover:bg-[#315149] disabled:cursor-wait disabled:opacity-65"
                  title={
                    worldSystemsHydrated
                      ? 'Open Living World Systems (P)'
                      : 'Loading Living World Systems…'
                  }
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs font-bold">
                    <Sparkles className="size-4 shrink-0" aria-hidden="true" />{' '}
                    World Systems
                  </span>
                  <span className="truncate text-[10px] text-white/75">
                    {worldSystems.season} · {worldSystems.wildlifeSeen.length}/
                    {WILDLIFE.length} seen
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-3 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setFieldNotesOpen((open) => !open)}
              aria-expanded={fieldNotesOpen}
              aria-controls="pip-field-notes"
              className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-muted"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-xl bg-[#efbd5d] text-lg shadow-sm ${running ? 'animate-[pipBob_.55s_ease-in-out_infinite_alternate] motion-reduce:animate-none' : ''}`}
                aria-hidden="true"
              >
                🧑🏽‍🌾
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  <span>Pip’s field notes</span>
                  <span className="shrink-0 text-primary tabular-nums">
                    {foundSecrets.length}/{SECRETS.length}
                  </span>
                </span>
                <span className="block truncate text-xs font-medium">
                  {recentJobs[0]?.done ?? pipLine}
                </span>
              </span>
              <ChevronRight
                className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${fieldNotesOpen ? 'rotate-90' : ''}`}
                aria-hidden="true"
              />
            </button>

            {fieldNotesOpen && (
              <div
                id="pip-field-notes"
                className="mt-2 rounded-lg bg-muted/45 p-3"
              >
                <p className="text-xs leading-5 text-muted-foreground">
                  “{pipLine}”
                </p>
                <ol
                  className="mt-3 space-y-2"
                  aria-label="Recently completed details"
                >
                  {recentJobs.length === 0 ? (
                    <li className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Footprints className="size-3.5" aria-hidden="true" /> The
                      page is still quiet. For now.
                    </li>
                  ) : (
                    recentJobs.map((job, index) => (
                      <li
                        key={job.label}
                        className={`flex items-start gap-2 text-xs leading-5 ${index === 0 ? 'text-foreground' : 'text-muted-foreground'}`}
                      >
                        <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
                          <Check className="size-2.5" aria-hidden="true" />
                        </span>
                        {job.done}
                      </li>
                    ))
                  )}
                </ol>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                  Orbit the world and inspect unusual objects. Pip hid six
                  clickable oddities.
                </p>
              </div>
            )}
          </div>
        </aside>

        <div
          ref={sceneRef}
          className="scene-shell relative order-2 h-[clamp(520px,68dvh,760px)] w-full min-w-0 self-start overflow-hidden rounded-[16px] border border-[#78988c] bg-[#bfd9d2] shadow-[0_16px_42px_rgba(45,55,36,0.14)] lg:sticky lg:top-[84px] lg:h-[calc(100dvh-108px)] lg:max-h-[960px]"
        >
          <Suspense
            fallback={
              <output
                className="absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_50%_42%,#b7cf8d,#7ca570_42%,#bfd9d2_100%)]"
                aria-live="polite"
                aria-label="Growing the 3D world"
              />
            }
          >
            <InfiniteWorld
              builtCount={builtCount}
              completed={completed}
              config={worldConfig}
              season={worldSystems.season}
              weatherMemory={worldSystems.weatherMemory}
              decorations={worldSystems.decorations}
              cofocusEnabled={worldSystems.cofocusEnabled}
              activeTransit={activeTransit}
              transitNonce={transitNonce}
              photoMode={photoMode}
              replayProgress={replayProgress}
              foundSecrets={foundSecrets}
              onSecret={revealSecretById}
              onWildlifeSighting={recordWildlifeSighting}
              onPlayerLocationChange={recordPlayerLocation}
              onNearbyResidentChange={setNearbyResidentId}
              onPipActivityChange={setPipActivity}
              onPipFollowBuildsChange={setPipFollowsBuilds}
              onTransitComplete={completeTransit}
              pipFollowsBuilds={pipFollowsBuilds}
              progress={worldBuildProgress}
              progressByBiome={progressByBiome}
              qualityMode={worldQualityMode}
              running={running}
              seed={worldSeed}
              townStages={townStagesByBiome}
              livingTownVisualState={livingTownVisualState}
            />
          </Suspense>

          <div
            className={`pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(34,52,36,0.16),transparent_20%,transparent_72%,rgba(29,41,28,0.24))] transition-opacity motion-reduce:transition-none ${photoMode ? 'opacity-0' : 'opacity-100'}`}
          />

          {!photoMode && (
            <div className="absolute inset-x-3 top-3 z-30 flex items-start justify-between gap-2 sm:inset-x-5 sm:top-5">
              <div className="flex min-w-0 max-w-[calc(100%_-_7rem)] flex-1 items-center gap-2.5 rounded-lg border border-white/40 bg-[#f6f2e6]/97 px-3 py-2.5 shadow-md sm:max-w-[min(52%,430px)] sm:gap-3 sm:px-4">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-md bg-[#efd079] text-base shadow-sm"
                  aria-hidden="true"
                >
                  {completed ? (tourMode ? '🔭' : '🏡') : currentJob.icon}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-bold uppercase tracking-[0.15em] text-[#687263]">
                    {completed
                      ? tourMode
                        ? 'Preview mode'
                        : biomeComplete
                          ? 'District upkeep saved'
                          : 'Chapter added'
                      : running
                        ? biomeComplete
                          ? `Focusing in finished ${activeBiome.name}`
                          : `Building in ${activeBiome.name}`
                        : activeBiome.base}
                  </p>
                  <p className="truncate text-xs font-semibold text-[#344332] sm:text-sm">
                    {completed
                      ? tourMode
                        ? `${activeBiome.name} is fully revealed`
                        : biomeComplete
                          ? 'The finished district remembers this focus time'
                          : `${activeBiome.name} remembers this chapter`
                      : currentJob.label}
                  </p>
                </div>
              </div>
              <div className="relative shrink-0">
                <div
                  role="toolbar"
                  aria-label="World view controls"
                  className="flex items-center gap-1 rounded-lg border border-white/35 bg-[#f6f2e6]/95 p-1 shadow-md"
                >
                  <button
                    type="button"
                    onClick={openAtlas}
                    className="flex size-11 items-center justify-center gap-2 rounded-md text-[#465544] transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] 2xl:w-auto 2xl:px-3"
                    aria-label="Open the full continent atlas"
                    aria-keyshortcuts="M"
                    title="Open Continent Atlas (M)"
                  >
                    <MapIcon className="size-4" aria-hidden="true" />
                    <span className="hidden text-xs font-semibold 2xl:inline">
                      Atlas
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openLivingTown()}
                    disabled={!worldSystemsHydrated}
                    className="hidden size-11 items-center justify-center gap-2 rounded-md text-[#465544] transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] disabled:cursor-wait disabled:opacity-50 sm:flex 2xl:w-auto 2xl:px-3"
                    aria-label="Open the living town"
                    title={
                      worldSystemsHydrated
                        ? 'Open Living Town (T)'
                        : 'Loading Living Town…'
                    }
                  >
                    <Building2 className="size-4" aria-hidden="true" />
                    <span className="hidden text-xs font-semibold 2xl:inline">
                      Town
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSceneActionsOpen((open) => !open)}
                    aria-expanded={sceneActionsOpen}
                    aria-controls="scene-secondary-actions"
                    className="flex size-11 items-center justify-center gap-2 rounded-md text-[#465544] transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] 2xl:w-auto 2xl:px-3"
                    aria-label="Show more world actions"
                    title="More World Actions"
                  >
                    <Settings2 className="size-4" aria-hidden="true" />
                    <span className="hidden text-xs font-semibold 2xl:inline">
                      More
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const scene = sceneRef.current;
                      if (!scene?.requestFullscreen) {
                        setWorldSystemToast(
                          'Full-screen view is unavailable in this browser.',
                        );
                        return;
                      }
                      void scene.requestFullscreen().catch(() => {
                        setWorldSystemToast(
                          'The browser blocked full-screen view. You can keep exploring in this window.',
                        );
                      });
                    }}
                    className="hidden size-11 place-items-center rounded-md text-[#465544] transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] sm:grid"
                    aria-label="Enter full-screen world view"
                    title="Enter Full-Screen World View"
                  >
                    <Expand className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {sceneActionsOpen && (
                  <div
                    id="scene-secondary-actions"
                    className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-56 rounded-lg border border-white/35 bg-[#f6f2e6]/98 p-1.5 text-[#465544] shadow-xl"
                  >
                    <button
                      type="button"
                      disabled={sessionLocked}
                      onClick={() => {
                        setSceneActionsOpen(false);
                        openWorldLab();
                      }}
                      className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-xs font-semibold transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Settings2 className="size-4" aria-hidden="true" />
                      Customize district
                    </button>
                    <button
                      type="button"
                      disabled={sessionLocked}
                      onClick={() => {
                        setSceneActionsOpen(false);
                        generateNewWorld();
                      }}
                      className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-xs font-semibold transition-colors hover:bg-white/80 focus-visible:outline-[#31483f] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Shuffle className="size-4" aria-hidden="true" />
                      <span className="min-w-0">
                        New detail seed{' '}
                        <span className="font-mono text-[11px]" translate="no">
                          {worldSeed}
                        </span>
                      </span>
                    </button>
                    <fieldset className="m-0 border-x-0 border-y border-[#d7d5c8] px-2 py-2.5">
                      <legend className="px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#687263]">
                        Rendering quality
                      </legend>
                      <div className="mt-1 grid grid-cols-3 gap-1">
                        {WORLD_QUALITY_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={worldQualityMode === option.value}
                            onClick={() => chooseWorldQuality(option.value)}
                            className={`min-h-10 rounded-md px-1 text-[10px] font-bold transition-colors focus-visible:outline-[#31483f] ${
                              worldQualityMode === option.value
                                ? 'bg-[#36583f] text-white'
                                : 'bg-white/55 text-[#465544] hover:bg-white'
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 px-1 text-[10px] leading-4 text-[#687263]">
                        {
                          WORLD_QUALITY_OPTIONS.find(
                            ({ value }) => value === worldQualityMode,
                          )?.description
                        }
                      </p>
                    </fieldset>
                    <button
                      type="button"
                      onClick={() => {
                        setSceneActionsOpen(false);
                        setDetailsOpen(true);
                      }}
                      className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-xs font-semibold transition-colors hover:bg-white/80 focus-visible:outline-[#31483f]"
                    >
                      <MapIcon className="size-4" aria-hidden="true" /> Build
                      story
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {!photoMode && (
            <div className="absolute left-3 top-[76px] z-20 w-[min(58vw,246px)] sm:left-5 sm:top-[88px] sm:w-[260px] lg:w-[280px]">
              <button
                type="button"
                onClick={() => setCompactAtlasOpen((open) => !open)}
                aria-expanded={compactAtlasOpen}
                aria-controls="scene-compact-atlas"
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-white/25 bg-[#183c4b]/95 px-3 py-2 text-left text-white shadow-md transition-colors hover:bg-[#214b59] focus-visible:outline-white"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <MapIcon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate text-[11px] font-bold">
                    {compactAtlasOpen ? 'Hide mini map' : 'Show mini map'}
                  </span>
                </span>
                <span className="shrink-0 text-sm" aria-hidden="true">
                  {activeBiome.icon}
                </span>
              </button>
              {compactAtlasOpen && (
                <div id="scene-compact-atlas" className="mt-2">
                  <AtlasMap
                    compact
                    disabled={sessionLocked}
                    onSelect={selectBiome}
                    playerLocation={playerLocation}
                    progress={biomeRecords}
                    selected={worldConfig.biome}
                  />
                </div>
              )}
              <div
                className="pointer-events-none mt-2 hidden rounded-lg border border-white/25 bg-[#183c4b]/95 p-2.5 text-white shadow-md sm:block"
                role="note"
                aria-label={`${activeBiome.name}. Its accent color marks the district border. The day and night cycle is automatic. Right-drag to orbit the third-person camera and use the wheel to zoom. On touch screens, drag to orbit and pinch to zoom. Controls: WASD to walk, Shift to run, F to change view, and M to open the atlas.`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="grid size-8 shrink-0 place-items-center rounded-md border-[3px] bg-white/10 text-base"
                    style={{ borderColor: activeBiome.accent }}
                    aria-hidden="true"
                  >
                    {activeBiome.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-bold">
                      {activeBiome.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium leading-4 text-white/78">
                      <span
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: activeBiome.accent }}
                        aria-hidden="true"
                      />{' '}
                      Color marks district border
                    </p>
                    <p className="text-[10px] font-medium leading-4 text-white/78">
                      {sessionLocked
                        ? sessionLockReason
                        : 'Automatic day/night cycle'}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold leading-4 text-[#f6d66c]">
                      <MousePointer2
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      Drag to orbit · Wheel/pinch to zoom
                    </p>
                  </div>
                </div>
                <dl
                  className="mt-2 hidden grid-cols-4 gap-1 border-t border-white/15 pt-2 lg:grid"
                  aria-label="Exploration controls"
                >
                  {[
                    { key: 'WASD', label: 'Walk' },
                    { key: 'Shift', label: 'Run' },
                    { key: 'F', label: 'View' },
                    { key: 'M', label: 'Atlas' },
                  ].map((control) => (
                    <div key={control.key} className="min-w-0 text-center">
                      <dt>
                        <kbd className="inline-flex min-h-5 items-center rounded-md border border-white/20 bg-white/10 px-1.5 font-mono text-[11px] font-bold text-[#f6d66c]">
                          {control.key}
                        </kbd>
                      </dt>
                      <dd className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-white/60">
                        {control.label}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}

          {photoMode && (
            <div className="absolute right-3 top-3 z-40 flex flex-wrap justify-end gap-2 sm:right-5 sm:top-5">
              <button
                type="button"
                onClick={saveWorldPhoto}
                className="min-h-11 rounded-lg border border-white/40 bg-[#f5d370] px-4 text-[10px] font-bold uppercase tracking-[0.12em] text-[#263426] shadow-lg transition-colors hover:bg-[#ffe59a] focus-visible:outline-[#f5d370]"
                title="Save a full-resolution PNG"
              >
                Save PNG
              </button>
              <button
                type="button"
                onClick={() => setPhotoMode(false)}
                className="min-h-11 rounded-lg border border-white/40 bg-[#263426]/96 px-4 text-[10px] font-bold uppercase tracking-[0.12em] text-white shadow-lg transition-colors hover:bg-[#315149] focus-visible:outline-[#f5d370]"
                title="Exit Photo Mode (Escape)"
              >
                Exit · Esc
              </button>
            </div>
          )}

          {!photoMode &&
            nearbyResident &&
            !(completed && !completionDismissed) && (
              <button
                type="button"
                onClick={() => converseWithResident(nearbyResident.id)}
                className="absolute bottom-[162px] left-3 z-30 flex min-h-11 max-w-[calc(100%_-_10.5rem)] items-center gap-3 rounded-lg border border-white/35 bg-[#263f39]/98 px-3 py-2.5 text-left text-white shadow-lg transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-[#315149] focus-visible:outline-[#f5d370] motion-reduce:transform-none motion-reduce:transition-none sm:bottom-[154px] sm:left-5 sm:right-auto sm:max-w-[min(72vw,320px)]"
                aria-label={`Talk to ${nearbyResident.name}`}
                title={`Talk to ${nearbyResident.name} (E)`}
              >
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-md bg-[#f5d370] text-base text-[#263426]"
                  aria-hidden="true"
                >
                  {nearbyResident.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-bold">
                    {nearbyResident.name}
                  </span>
                  <span className="block truncate text-[10px] text-white/78">
                    {nearbyResident.role} · Talk
                  </span>
                </span>
                <span className="hidden rounded-lg bg-white/10 px-2 py-1 font-mono text-[10px] font-bold sm:inline">
                  E
                </span>
                <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
              </button>
            )}

          {secretToast && !photoMode && (
            <div className="secret-toast" aria-live="polite">
              <span className="text-xl" aria-hidden="true">
                {secretToast.emoji}
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#758070]">
                  Secret found
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#344332] sm:text-sm">
                  {secretToast.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSecretToast(null)}
                className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-lg leading-none text-[#758070] transition-colors hover:bg-[#eef0e7] hover:text-[#344332]"
                aria-label="Dismiss secret message"
                title="Dismiss Secret Message"
              >
                ×
              </button>
            </div>
          )}

          {completed && !completionDismissed && !photoMode && (
            <>
              <div
                className="absolute inset-0 z-[39] bg-[#1f2d20]/18 backdrop-blur-[1px]"
                aria-hidden="true"
              />
              <dialog
                ref={completionCardRef}
                open
                aria-modal="true"
                tabIndex={-1}
                data-completion-dialog
                className="completion-card focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#f5d370]"
                aria-label="Session completion"
                aria-live="polite"
              >
                <span className="completion-sunburst" aria-hidden="true" />
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6d7969]">
                  {tourMode ? 'Preview complete' : 'Session complete'}
                </p>
                <h2 className="mt-2 text-balance text-3xl font-semibold tracking-[-0.055em] text-[#30412f] sm:text-5xl">
                  {tourMode
                    ? `${activeBiome.name} revealed.`
                    : biomeComplete
                      ? `${activeBiome.name} is complete.`
                      : `${activeBiome.name} grew.`}
                </h2>
                <p className="mx-auto mt-3 max-w-[42ch] text-sm leading-6 text-[#5b6958]">
                  {tourMode
                    ? 'That was the quick tour. Choose a real focus session when you are ready to earn XP and add it to your year.'
                    : sessionSaveInFlight
                      ? 'Pip finished the build and is saving this chapter to your account now.'
                      : pendingSignedSession
                        ? 'The build is safe in this tab, but the chapter still needs to sync. Keep this tab open and use Retry save.'
                        : completionAwaitingWorld
                          ? 'The finished chapter is safe in this tab. Reconnect so your account world can load; Moss & Minutes will then save it automatically.'
                          : 'You made space to focus, and Pip made somewhere lovely. This session is now part of your year in the valley.'}
                </p>
                {!tourMode && lastAward && (
                  <div className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full bg-[#f1d77f]/35 px-4 py-2 text-xs font-bold text-[#5d4a1f]">
                    <Star className="size-3.5 fill-current" /> +{lastAward.xp}{' '}
                    XP · {lastAward.label}
                  </div>
                )}
                {!tourMode && lastTownResult && !lastTownResult.duplicate && (
                  <div className="mx-auto mt-3 max-w-[620px] rounded-lg border border-[#b9c9aa] bg-white/58 px-4 py-3 text-left">
                    <p className="text-xs font-semibold leading-5 text-[#42513f]">
                      {lastTownResult.summary}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {lastTownResult.rewards.map((reward) => {
                        const resource = TOWN_RESOURCES.find(
                          (item) => item.id === reward.resource,
                        );
                        return (
                          <span
                            key={reward.resource}
                            className="rounded-full bg-[#263f39]/8 px-2.5 py-1 text-[10px] font-bold text-[#4a5a46] tabular-nums"
                          >
                            <span aria-hidden="true">{resource?.icon}</span> +
                            {reward.amount} {resource?.label ?? reward.resource}
                          </span>
                        );
                      })}
                      {lastTownResult.advancedQuestIds.length > 0 && (
                        <span className="rounded-full bg-[#f1d77f]/42 px-2.5 py-1 text-[10px] font-bold text-[#67521f]">
                          {lastTownResult.advancedQuestIds.length} quest
                          {lastTownResult.advancedQuestIds.length === 1
                            ? ''
                            : 's'}{' '}
                          advanced
                        </span>
                      )}
                    </div>
                  </div>
                )}
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Button
                    onClick={() => setCompletionDismissed(true)}
                    disabled={
                      sessionSaveInFlight || Boolean(pendingSignedSession)
                    }
                    variant="outline"
                    className="min-h-11 rounded-xl px-5"
                  >
                    <MapIcon data-icon="inline-start" />{' '}
                    {worldBuildProgress >= 0.999
                      ? 'Explore the finished district'
                      : 'Explore today’s additions'}
                  </Button>
                  {!tourMode && (
                    <Button
                      onClick={() => {
                        setCompletionDismissed(true);
                        openLivingTown('chronicle');
                      }}
                      disabled={
                        sessionSaveInFlight || Boolean(pendingSignedSession)
                      }
                      variant="outline"
                      className="min-h-11 rounded-xl px-5"
                    >
                      <Building2 data-icon="inline-start" aria-hidden="true" />{' '}
                      Open Town Chronicle
                    </Button>
                  )}
                  <Button
                    onClick={() => {
                      if (pendingSignedSession) void retryPendingSession();
                      else beginFreshSession();
                    }}
                    disabled={sessionSaveInFlight || completionAwaitingWorld}
                    className="min-h-11 rounded-xl px-5"
                  >
                    <Sprout data-icon="inline-start" />{' '}
                    {sessionSaveInFlight
                      ? 'Saving chapter…'
                      : pendingSignedSession
                        ? 'Retry save'
                        : completionAwaitingWorld
                          ? 'Waiting for account world…'
                          : biomeComplete
                            ? 'Focus here again'
                            : 'Grow next chapter'}
                  </Button>
                </div>
              </dialog>
            </>
          )}

          {!photoMode && (
            <div
              className={`absolute bottom-3 left-1/2 z-20 w-[calc(100%_-_1.5rem)] max-w-[760px] -translate-x-1/2 rounded-lg border border-white/25 bg-[#263426]/94 px-3 py-3 text-white shadow-lg transition-opacity duration-200 motion-reduce:transition-none sm:bottom-5 sm:w-[calc(100%_-_2.5rem)] sm:px-4 ${completed && !completionDismissed ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
            >
              <div className="flex items-center gap-1" aria-hidden="true">
                {jobs.map((job, index) => (
                  <span
                    key={job.label}
                    className={`h-1.5 min-w-0 flex-1 rounded-full transition-colors duration-500 ${index < builtCount ? 'bg-[#f0cb6c]' : index === builtCount ? 'bg-white animate-pulse' : 'bg-white/20'}`}
                  />
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/72">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Hammer className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {running
                      ? !pipFollowsBuilds
                        ? 'Pip is parked · the world is still growing'
                        : pipActivity === 'building'
                          ? `Pip · ${currentJob.label}`
                          : pipActivity === 'walking-to-site'
                            ? `Pip is heading to work · ${currentJob.label}`
                            : pipActivity === 'exploring'
                              ? 'Pip is exploring · the world is still growing'
                              : 'Pip is staying put · the world is still growing'
                      : 'Chapter progress'}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-white/88">
                  {running
                    ? !pipFollowsBuilds
                      ? 'follow off'
                      : pipActivity === 'building'
                        ? `detail pass ${currentMicroPiece}/8`
                        : pipActivity === 'walking-to-site'
                          ? 'next site'
                          : pipActivity === 'exploring'
                            ? 'manual route'
                            : 'follow paused'
                    : `${builtCount}/${jobs.length} actions`}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      <section
        id="journey"
        className="journey-dashboard mx-auto w-full max-w-[1600px] scroll-mt-4 px-3 pb-10 pt-12 sm:px-5 sm:pt-16"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
              Your persistent world atlas
            </p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-[-0.055em] sm:text-5xl">
              A Year Spent Building One Connected Continent
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
              {initialUser
                ? 'Every real session syncs to your account, grows one of ten persistent districts, earns XP, and unlocks another layer of Pip’s world.'
                : 'Every real session is saved in this browser, grows one of ten persistent districts, earns XP, and unlocks another layer of Pip’s world.'}
            </p>
          </div>
          {initialUser ? (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-sm">
              <span className="grid size-10 place-items-center rounded-md bg-primary text-sm font-bold uppercase text-primary-foreground">
                {initialUser.email.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="max-w-64 truncate text-sm font-semibold">
                  {initialUser.email}
                </p>
                <p className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Mail className="size-3" /> Signed-in progress account
                </p>
              </div>
              <LockKeyhole className="ml-2 size-4 text-primary" />
            </div>
          ) : authConfigured ? (
            <form action={signInPath} method="post" target="_top">
              <button
                type="submit"
                className="flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <LogIn className="size-4" aria-hidden="true" /> Sign In to Start
                Your Year
              </button>
            </form>
          ) : (
            <span className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-pretty text-sm font-semibold text-muted-foreground">
              <span
                className="grid size-5 shrink-0 place-items-center rounded-full bg-white font-bold text-[#4285f4] shadow-sm"
                aria-hidden="true"
              >
                G
              </span>{' '}
              Google sign-in activates after OAuth setup
            </span>
          )}
        </div>

        {statsError && (
          <div
            className="mt-5 rounded-lg border border-[#d9a95b]/45 bg-[#fff3d9] px-4 py-3 text-xs font-medium text-[#765824]"
            role="alert"
          >
            {statsError}
          </div>
        )}

        {statsLoading && (
          <output className="sr-only" aria-live="polite">
            Loading your saved progress…
          </output>
        )}

        <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              icon: <Timer />,
              label: 'Focus sessions',
              value: profile?.totalSessions ?? 0,
              note: 'saved district chapters',
            },
            {
              icon: <CalendarDays />,
              label: 'Time invested',
              value: `${((profile?.totalMinutes ?? 0) / 60).toFixed((profile?.totalMinutes ?? 0) >= 600 ? 0 : 1)}h`,
              note: `${profile?.totalMinutes ?? 0} focused minutes`,
            },
            {
              icon: <Flame />,
              label: 'Current streak',
              value: profile?.streakDays ?? 0,
              note: `best: ${profile?.longestStreak ?? 0} days`,
            },
            {
              icon: <Leaf />,
              label: 'Details created',
              value: profile?.totalDetails ?? 0,
              note: `${profile?.unlockedDetails ?? 8} permanent unlocks`,
            },
          ].map((stat) => (
            <article key={stat.label} className="bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-md bg-muted text-primary [&_svg]:size-4">
                  {stat.icon}
                </span>
                {statsLoading && (
                  <span
                    className="size-2 animate-pulse rounded-full bg-[#d2aa52] motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-5 text-3xl font-semibold tracking-[-0.05em] tabular-nums">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-semibold">{stat.label}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {stat.note}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.65fr)]">
          <article className="min-w-0 rounded-xl border border-border bg-card p-5 shadow-[0_12px_32px_rgba(45,55,36,0.05)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  The year garden
                </p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
                  365 days of showing up
                </h3>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold tabular-nums">
                  {weekMinutes}m
                </p>
                <p className="text-[10px] text-muted-foreground">
                  last seven days
                </p>
              </div>
            </div>
            <div className="mt-7 overflow-x-auto pb-2">
              <figure>
                <figcaption className="sr-only">
                  Focus activity during the last 365 days: {yearTotals.minutes}{' '}
                  focused minutes across {yearTotals.sessions} sessions.{' '}
                  {weekMinutes} minutes during the last seven days.
                </figcaption>
                <YearActivityGrid activity={activityMap} days={yearDays} />
              </figure>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[10px] text-muted-foreground">
              <span>Each square is one day. Darker moss means more focus.</span>
              <span className="flex items-center gap-1.5">
                Quiet <i className="year-cell intensity-0" />
                <i className="year-cell intensity-1" />
                <i className="year-cell intensity-2" />
                <i className="year-cell intensity-3" />
                <i className="year-cell intensity-4" /> Deep
              </span>
            </div>
          </article>

          <article className="relative min-w-0 overflow-hidden rounded-xl border border-[#b79a59]/35 bg-[#394936] p-6 text-[#fffaf0] shadow-[0_12px_34px_rgba(45,55,36,0.13)]">
            <span className="level-glow" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-lg bg-[#efd173] text-[#4e421d]">
                  <Crown className="size-5" />
                </span>
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">
                  Chapter {profile?.chapter ?? 1}
                </span>
              </div>
              <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.17em] text-white/60">
                Current rank
              </p>
              <h3 className="mt-1 text-3xl font-semibold tracking-[-0.05em]">
                Level {profile?.level ?? 1}
              </h3>
              <p className="mt-1 text-sm text-[#efd173]">
                {profile?.title ?? 'Hill Scout'}
              </p>
              <div className="mt-6 flex items-center justify-between text-[10px] font-medium text-white/65">
                <span>{profile?.xpIntoLevel ?? 0} XP</span>
                <span>{profile?.xpForNextLevel ?? 400} XP to fill</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/20">
                <div
                  className="h-full rounded-full bg-[#efd173] transition-[width]"
                  style={{
                    width: `${Math.min(100, ((profile?.xpIntoLevel ?? 0) / (profile?.xpForNextLevel ?? 400)) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-6 text-xs leading-5 text-white/65">
                A normal 25-minute focus chapter earns 350 XP. Longer sessions
                earn more; the one-minute tour is just for looking around.
              </p>
            </div>
          </article>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => setJourneyGoalsOpen((open) => !open)}
            aria-expanded={journeyGoalsOpen}
            aria-controls="journey-goals-and-badges"
            className="flex min-h-11 w-full items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-2.5 text-left transition-colors hover:border-primary/35 hover:bg-muted/45"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Gift
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold">
                  Goals &amp; badges
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {todayMinutes}m today · {earnedAchievements}/
                  {ACHIEVEMENTS.length} badges
                </span>
              </span>
            </span>
            <ChevronRight
              className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${journeyGoalsOpen ? 'rotate-90' : ''}`}
              aria-hidden="true"
            />
          </button>
          {journeyGoalsOpen && (
            <div
              id="journey-goals-and-badges"
              className="mt-3 grid gap-4 xl:grid-cols-2"
            >
              <article className="rounded-xl border border-border bg-card p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                      Quick progress markers
                    </p>
                    <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
                      Three reasons to return
                    </h3>
                  </div>
                  <Gift className="size-5 text-primary" />
                </div>
                <div className="mt-5 space-y-3">
                  {[
                    {
                      label: 'Complete one saved session today',
                      value: activityMap.get(currentDayKey)?.sessions ?? 0,
                      goal: 1,
                      status: 'Yearbook mark',
                      icon: '🪴',
                    },
                    {
                      label: 'Find every continent oddity',
                      value: foundSecrets.length,
                      goal: SECRETS.length,
                      status: '+15 XP each',
                      icon: '🐸',
                    },
                    {
                      label: 'Begin building in every district',
                      value: districtsStarted,
                      goal: BIOME_ATLAS.length,
                      status: 'Atlas trail',
                      icon: '🧭',
                    },
                  ].map((quest) => {
                    const percent = Math.min(
                      100,
                      (quest.value / quest.goal) * 100,
                    );
                    return (
                      <div
                        key={quest.label}
                        className="rounded-lg bg-muted/55 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <span className="grid size-9 place-items-center rounded-md bg-card text-lg">
                            {quest.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-3">
                              <p className="truncate text-xs font-semibold">
                                {quest.label}
                              </p>
                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                {Math.min(quest.value, quest.goal)}/{quest.goal}
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${percent}%` }}
                              />
                            </div>
                          </div>
                          <span className="hidden text-[10px] font-semibold text-primary sm:block">
                            {quest.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="rounded-xl border border-border bg-card p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                      Cabinet of accomplishments
                    </p>
                    <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
                      {earnedAchievements} of {ACHIEVEMENTS.length} badges
                      earned
                    </h3>
                  </div>
                  <Trophy className="size-5 text-[#b78321]" />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {ACHIEVEMENTS.map((achievement) => {
                    const earned = profile ? achievement.test(profile) : false;
                    return (
                      <div
                        key={achievement.name}
                        className={`rounded-lg border p-3 text-center transition-colors ${earned ? 'border-[#d5b45d]/55 bg-[#fff6d9]' : 'border-border bg-muted/45 grayscale'}`}
                      >
                        <span
                          className={`mx-auto grid size-9 place-items-center rounded-md text-lg ${earned ? 'bg-white' : 'bg-muted'}`}
                        >
                          {earned ? achievement.icon : '🔒'}
                        </span>
                        <p className="mt-2 text-[11px] font-semibold">
                          {achievement.name}
                        </p>
                        <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                          {achievement.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </article>
            </div>
          )}
        </div>

        <ProgressObservatory
          accountKey={initialUser?.email ?? 'guest'}
          activity={progressDashboard?.activity ?? []}
          biomeRecords={biomeRecords}
          currentDayKey={currentDayKey}
          longestStreak={profile?.longestStreak ?? 0}
          recent={progressDashboard?.recent ?? []}
          todayMinutes={todayMinutes}
          weekMinutes={weekMinutes}
        />

        <div className="mt-3">
          <button
            type="button"
            onClick={() => setJourneyWorldOpen((open) => !open)}
            aria-expanded={journeyWorldOpen}
            aria-controls="journey-world-details"
            className="flex min-h-11 w-full items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-2.5 text-left transition-colors hover:border-primary/35 hover:bg-muted/45"
          >
            <span className="flex min-w-0 items-center gap-3">
              <MapIcon
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold">
                  District &amp; build details
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {totalBuiltChapters}/
                  {BIOME_ATLAS.length * BIOME_COMPLETION_SESSIONS} chapters ·{' '}
                  {activeBiome.name}
                </span>
              </span>
            </span>
            <ChevronRight
              className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${journeyWorldOpen ? 'rotate-90' : ''}`}
              aria-hidden="true"
            />
          </button>
          {journeyWorldOpen && (
            <div id="journey-world-details">
              <article className="mt-3 overflow-hidden rounded-xl border border-[#9dad95] bg-[#263b31] p-5 text-[#f7f2e4] shadow-[0_14px_38px_rgba(36,56,45,0.14)] sm:p-6">
                <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b9cca8]">
                      The connected world atlas
                    </p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">
                      Ten authored districts. One continent that remembers you.
                    </h3>
                    <p className="mt-2 max-w-3xl text-xs leading-5 text-[#cbd7c8]">
                      Choose which district grows during each timer session. All
                      ten occupy permanent regions on one connected, roughly
                      440-metre continent, while each keeps independent chapter
                      progress, terrain, materials, ecology, atmosphere, and a
                      staged civic landmark. The shared Atlas Hearth Guildhall
                      at the continent’s centre is the finished enterable
                      two-storey interior.
                    </p>
                  </div>
                  <Button
                    onClick={openAtlas}
                    className="min-h-11 shrink-0 rounded-xl bg-[#f2d16f] text-[#31402f] hover:bg-[#ffe28b]"
                  >
                    <MapIcon data-icon="inline-start" aria-hidden="true" /> Open
                    Continent Map
                  </Button>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  {[
                    {
                      value: String(BIOME_ATLAS.length),
                      label: 'persistent districts',
                      note: 'independent progress',
                    },
                    {
                      value: '~440m',
                      label: 'connected continent',
                      note: 'walk or ride district to district',
                    },
                    {
                      value: '12',
                      label: 'chapters per district',
                      note: `${BIOME_ATLAS.length * BIOME_COMPLETION_SESSIONS} total chapters`,
                    },
                    {
                      value: '2',
                      label: 'exploration cameras',
                      note: 'including first person',
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg border border-white/12 bg-white/7 p-4"
                    >
                      <p className="text-2xl font-semibold tracking-[-0.05em] text-[#f5d779] tabular-nums">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-[11px] font-bold">{stat.label}</p>
                      <p className="mt-0.5 text-[11px] text-[#aebdad]">
                        {stat.note}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                  {BIOME_ATLAS.map((biome) => {
                    const record = (progressDashboard?.biomes ?? guestBiomes)[
                      biome.id
                    ];
                    const chapters = Math.min(
                      BIOME_COMPLETION_SESSIONS,
                      record.sessions,
                    );
                    return (
                      <div
                        key={biome.id}
                        className="rounded-lg border border-white/12 bg-white/7 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className="grid size-8 place-items-center rounded-md bg-white/10 text-base"
                            aria-hidden="true"
                          >
                            {biome.icon}
                          </span>
                          <span className="text-[11px] font-bold tabular-nums text-[#f5d779]">
                            {chapters}/{BIOME_COMPLETION_SESSIONS}
                          </span>
                        </div>
                        <p className="mt-3 text-[11px] font-bold">
                          {biome.name}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-4 text-[#aebdad]">
                          {record.sessions} focus sessions · {record.minutes}{' '}
                          minutes
                        </p>
                        <div className="mt-3 h-1 overflow-hidden rounded-full bg-black/25">
                          <div
                            className="h-full rounded-full bg-[#f2d16f]"
                            style={{
                              width: `${(chapters / BIOME_COMPLETION_SESSIONS) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="mt-4 rounded-xl border border-border bg-card p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                      How detailed is one district?
                    </p>
                    <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
                      Twenty-four story actions per session; hundreds of reveals
                      across twelve chapters.
                    </h3>
                    <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
                      A seed varies one continuous, authored continent. Every
                      tree, flower, rock, stepping stone, bridge plank, wall
                      frame, stair tread, shingle row, window mullion, lantern,
                      and landmark component has its own reveal threshold. Pip
                      walks to the next site, braces each material, works the
                      trowel, and carries tiny blocks into place. Explore with
                      WASD or the on-screen controls. Right-drag to orbit, use
                      the wheel to zoom, or drag and pinch on a touch screen.
                    </p>
                  </div>
                  <Button
                    onClick={() => setDetailsOpen(true)}
                    variant="outline"
                    className="min-h-11 rounded-xl"
                  >
                    <MapIcon data-icon="inline-start" aria-hidden="true" /> Open
                    Worldbook
                  </Button>
                </div>
              </article>
            </div>
          )}
        </div>
      </section>

      <Dialog open={atlasOpen} onOpenChange={setAtlasOpen}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[1200px] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[16px] p-4 sm:max-h-[94dvh] sm:max-w-[1200px] sm:p-6 [&>[data-slot=dialog-close]]:right-3 [&>[data-slot=dialog-close]]:top-3 [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:rounded-md">
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Connected continent · 120 chapters
            </p>
            <DialogTitle className="text-balance text-2xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Choose the District Pip Builds Next
            </DialogTitle>
            <DialogDescription className="max-w-3xl leading-6">
              All ten districts share one roughly 440-metre landmass of mountain
              chains, valleys, cliffs, lakes, ravines, wetlands, and island
              shelves, while each keeps its own twelve construction chapters.
              Select a region to travel there; the gold ring shows saved
              progress. Press M anywhere outside a text field to open or close
              this atlas.
            </DialogDescription>
          </DialogHeader>

          <AtlasMap
            disabled={sessionLocked}
            onSelect={(biome) => {
              if (sessionLocked) return;
              selectBiome(biome);
              setAtlasOpen(false);
            }}
            playerLocation={playerLocation}
            progress={biomeRecords}
            selected={worldConfig.biome}
          />

          <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-[10px] leading-4 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              {sessionLocked
                ? `${sessionLockReason}. District travel is temporarily unavailable.`
                : `${activeBiome.icon} ${activeBiome.name} is selected · ${completedBiomeChapters}/${BIOME_COMPLETION_SESSIONS} chapters built.`}
            </span>
            <span className="font-semibold text-primary">
              {initialUser
                ? 'Your synced sessions, XP, streak, and yearbook never reset when you travel.'
                : 'Your sessions, XP, streak, and yearbook stay in this browser when you travel.'}
            </span>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAtlasOpen(false)}
              className="min-h-11 rounded-xl"
            >
              Close Atlas
            </Button>
            <Button
              type="button"
              disabled={sessionLocked}
              onClick={() => {
                setAtlasOpen(false);
                openWorldLab();
              }}
              className="min-h-11 rounded-xl"
            >
              <Settings2 data-icon="inline-start" aria-hidden="true" />{' '}
              Customize District
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={worldLabOpen} onOpenChange={setWorldLabOpen}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[1100px] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[16px] p-5 sm:max-h-[92dvh] sm:max-w-[1100px] sm:p-6 [&>[data-slot=dialog-close]]:right-3 [&>[data-slot=dialog-close]]:top-3 [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:rounded-md">
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Connected continent atlas
            </p>
            <DialogTitle className="text-balance text-2xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Choose &amp; Style This Session’s District
            </DialogTitle>
            <DialogDescription className="max-w-3xl leading-6">
              Each district has a permanent place on one hand-directed
              continent, deterministic local variation, and its own saved
              construction chapters. Changing ambience resets only the current
              timer—never completed chapters, XP, streak, or the yearbook.
            </DialogDescription>
          </DialogHeader>

          <div
            className="grid gap-2 sm:grid-cols-5"
            aria-label="Choose a continent district"
          >
            {BIOME_ATLAS.map((biome) => {
              const selected = worldDraft.biome === biome.id;
              const progressForBiome = (progressDashboard?.biomes ??
                guestBiomes)[biome.id];
              return (
                <button
                  key={biome.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setWorldDraft(configForBiome(biome.id, worldDraft))
                  }
                  className={`min-h-11 rounded-lg border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-muted/35 hover:border-primary/55 hover:bg-muted'}`}
                >
                  <span className="text-xl" aria-hidden="true">
                    {biome.icon}
                  </span>
                  <span className="mt-2 block text-[10px] font-bold leading-4">
                    {biome.name}
                  </span>
                  <span
                    className={`mt-1 block text-[11px] leading-4 ${selected ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}
                  >
                    {Math.min(
                      BIOME_COMPLETION_SESSIONS,
                      progressForBiome.sessions,
                    )}
                    /12 built · {progressForBiome.sessions} sessions ·{' '}
                    {biome.base}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 rounded-lg border border-[#a9baa0] bg-[#edf3e9] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label htmlFor="world-seed" className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#62725e]">
                World seed
              </span>
              <Input
                id="world-seed"
                name="world-seed"
                value={draftSeed}
                onChange={(event) => setDraftSeed(event.target.value)}
                maxLength={24}
                autoComplete="off"
                spellCheck={false}
                className="mt-2 h-11 rounded-xl border-[#a9baa0] bg-white font-mono text-base uppercase sm:text-sm"
                aria-describedby="seed-help"
              />
              <span
                id="seed-help"
                className="mt-1.5 block text-[10px] leading-4 text-[#62725e]"
              >
                The seed varies local contours, ecology, rocks, and paths across
                the connected continent while every district keeps its authored
                identity and permanent location.
              </span>
            </label>
            <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[310px]">
              <span className="rounded-xl bg-white/80 p-2">
                <strong className="block text-sm">~440m</strong>
                <small className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                  connected world
                </small>
              </span>
              <span className="rounded-xl bg-white/80 p-2">
                <strong className="block text-sm">120</strong>
                <small className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                  total chapters
                </small>
              </span>
              <span className="rounded-xl bg-white/80 p-2">
                <strong className="block text-sm">
                  {WORLD_COMBINATIONS.toLocaleString()}
                </strong>
                <small className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                  ambience sets
                </small>
              </span>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {WORLD_LAB_GROUPS.map((group) => (
              <fieldset
                key={group.key}
                className="rounded-lg border border-border bg-muted/28 p-4"
              >
                <legend className="sr-only">{group.label}</legend>
                <div className="mb-3">
                  <p className="text-xs font-bold">{group.label}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                    {group.description}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {group.options.map((option) => {
                    const selected = worldDraft[group.key] === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setWorldDraft(
                            (previous) =>
                              ({
                                ...previous,
                                [group.key]: option.value,
                              }) as WorldConfig,
                          )
                        }
                        className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card hover:border-primary/55 hover:bg-muted'}`}
                      >
                        <span className="text-sm" aria-hidden="true">
                          {option.icon}
                        </span>{' '}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <DialogFooter className="sticky -bottom-5 mt-1 -mx-5 -mb-5 border-t border-border/70 bg-background/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7 sm:py-3">
            <Button
              type="button"
              variant="outline"
              onClick={surpriseWorldDraft}
              className="min-h-11 rounded-xl"
            >
              <Shuffle data-icon="inline-start" aria-hidden="true" /> Surprise
              Me
            </Button>
            <Button
              type="button"
              onClick={applyWorldDraft}
              className="min-h-11 rounded-xl"
            >
              <Sprout data-icon="inline-start" aria-hidden="true" /> Visit
              District
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[900px] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[16px] p-5 sm:max-h-[88dvh] sm:max-w-[900px] sm:p-6 [&>[data-slot=dialog-close]]:right-3 [&>[data-slot=dialog-close]]:top-3 [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:rounded-md">
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              Pip’s complete construction ledger
            </p>
            <DialogTitle className="text-balance text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">
              Every Minute Constructs the Simulation
            </DialogTitle>
            <DialogDescription className="max-w-2xl leading-6">
              Each session cycles through fourteen shared construction actions
              plus ten biome-specific story beats, while the renderer schedules
              dozens of primitive reveals during each stretch and hundreds
              across the full district. Pip walks from footing stone to frame,
              bridge plank, coral branch, lantern, crystal, or rooftop detail.
              Every district remembers twelve visual construction chapters;
              later focus sessions remain tracked as upkeep. The continent is
              deliberately bounded and connected, so paths, district boundaries,
              eleven enterable multi-storey interiors, and ten signature
              landmarks can be composed in detail instead of repeating forever.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {jobs.map((job, index) => (
              <div
                key={job.label}
                className={`rounded-lg border p-3.5 ${index < builtCount ? 'border-[#b7c8a8] bg-[#eff5e9]' : index === builtCount ? 'border-[#d4ae52] bg-[#fff6d9]' : 'border-border bg-muted/35'}`}
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-card text-lg shadow-sm">
                    {job.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                      Beat {String(index + 1).padStart(2, '0')}
                    </p>
                    <p className="truncate text-xs font-semibold">
                      {job.label}
                    </p>
                  </div>
                  {index < builtCount ? (
                    <Check className="size-4 text-primary" />
                  ) : (
                    <ChevronRight className="size-4 text-muted-foreground" />
                  )}
                </div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
                  {job.done}.
                </p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <LivingTownPanel
        open={livingTownOpen}
        onOpenChange={setLivingTownOpen}
        activeTab={livingTownTab}
        onTabChange={setLivingTownTab}
        selectedBiome={worldConfig.biome}
        state={worldSystems.livingTown}
        focusTask={focusTask}
        focusTaskDisabled={running}
        onFocusTaskChange={setFocusTask}
        onPinQuest={pinLivingTownQuest}
        onClaimQuest={claimLivingTownQuest}
        onTalkToResident={converseWithResident}
        onChooseBlueprint={chooseTownBlueprint}
        onStartContinentalWork={charterContinentalWork}
        onAcceptCommission={acceptResidentCommission}
        onClaimCommission={collectResidentCommission}
        onVisitHotspot={interactWithTownHotspot}
        onStartExpedition={beginTownExpedition}
        nearbyResidentId={nearbyResidentId}
      />

      <WorldSystemsPanel
        open={worldSystemsOpen}
        onOpenChange={setWorldSystemsOpen}
        state={worldSystems}
        selectedBiome={worldConfig.biome}
        photoMode={photoMode}
        replayProgress={replayProgress}
        replayPlaying={replayPlaying}
        activeTransit={activeTransit}
        onSeasonChange={changeSeason}
        onToggleCofocus={() => {
          if (!requireWorldMutationReady()) return;
          setWorldSystems((previous) => ({
            ...previous,
            cofocusEnabled: !previous.cofocusEnabled,
          }));
        }}
        onPlaceDecoration={placeDecoration}
        onRemoveDecoration={removeDecoration}
        onPhotoModeChange={(enabled) => {
          setPhotoMode(enabled);
          if (enabled) setWorldSystemsOpen(false);
        }}
        onReplayProgress={changeReplayProgress}
        onReplayPlaying={changeReplayPlaying}
        onTransit={startTransit}
      />
    </main>
  );
}
