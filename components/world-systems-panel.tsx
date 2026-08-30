'use client';

import { useId, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Clock3,
  CloudRain,
  CloudSun,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  LayoutDashboard,
  LockKeyhole,
  MapPin,
  Palette,
  Pause,
  PawPrint,
  Play,
  Plus,
  RotateCcw,
  Snowflake,
  Sparkles,
  TrainFront,
  Trash2,
  Users,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { BIOME_BY_ID, type BiomeId } from '@/components/world-config';
import {
  DECORATIONS,
  SEASONS,
  TRANSIT_ROUTES,
  WILDLIFE,
  type DecorationKind,
  type SeasonId,
  type TransitId,
  type WorldSystemState,
} from '@/components/world-systems';

export type WorldSystemsPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: WorldSystemState;
  selectedBiome: BiomeId;
  photoMode: boolean;
  replayProgress: number | null;
  replayPlaying: boolean;
  activeTransit: TransitId | null;
  onSeasonChange: (season: SeasonId) => void;
  onToggleCofocus: () => void;
  onPlaceDecoration: (kind: DecorationKind) => void;
  onRemoveDecoration: (id: string) => void;
  onPhotoModeChange: (enabled: boolean) => void;
  onReplayProgress: (progress: number | null) => void;
  onReplayPlaying: (playing: boolean) => void;
  onTransit: (id: TransitId) => void;
};

type PanelTab =
  | 'overview'
  | 'seasons'
  | 'residents'
  | 'wildlife'
  | 'transit'
  | 'decorate'
  | 'studio'
  | 'cofocus';

type PanelTabDefinition = {
  detail: string;
  icon: LucideIcon;
  id: PanelTab;
  label: string;
};

type WeatherMeterDefinition = {
  detail: string;
  fillClass: string;
  icon: LucideIcon;
  id: keyof WorldSystemState['weatherMemory'];
  label: string;
};

const PANEL_TABS: readonly PanelTabDefinition[] = [
  {
    id: 'overview',
    label: 'Overview',
    detail: 'World state at a glance',
    icon: LayoutDashboard,
  },
  {
    id: 'seasons',
    label: 'Seasons & Weather',
    detail: 'Season and weather memory',
    icon: CloudSun,
  },
  {
    id: 'residents',
    label: 'Residents',
    detail: 'Simulated daily routines',
    icon: Users,
  },
  {
    id: 'wildlife',
    label: 'Wildlife Field Guide',
    detail: 'Seen and unseen species',
    icon: PawPrint,
  },
  {
    id: 'transit',
    label: 'Transit',
    detail: 'Ride connected routes',
    icon: TrainFront,
  },
  {
    id: 'decorate',
    label: 'Decorate',
    detail: 'Personal district props',
    icon: Palette,
  },
  {
    id: 'studio',
    label: 'Studio',
    detail: 'Photo mode and replay',
    icon: Camera,
  },
  {
    id: 'cofocus',
    label: 'Co-Focus',
    detail: 'Local ambient spirits',
    icon: Sparkles,
  },
] as const;

const WEATHER_METERS: readonly WeatherMeterDefinition[] = [
  {
    id: 'rain',
    label: 'Rain Memory',
    detail: 'Moisture carried forward by completed sessions',
    icon: CloudRain,
    fillClass: 'bg-[#4d9db0]',
  },
  {
    id: 'snow',
    label: 'Snow Memory',
    detail: 'Cold accumulation retained by the world state',
    icon: Snowflake,
    fillClass: 'bg-[#8eb8c8]',
  },
  {
    id: 'heat',
    label: 'Heat Memory',
    detail: 'Summer warmth retained by clear-weather sessions',
    icon: Flame,
    fillClass: 'bg-[#d97a48]',
  },
] as const;

const RESIDENTS: ReadonlyArray<{
  biome: BiomeId;
  name: string;
  role: string;
  routine: string;
}> = [
  {
    biome: 'meadow',
    name: 'Mara Reed',
    role: 'Guild Cartographer',
    routine:
      'Surveys the town edge at dawn, updates route charts after lunch, and walks the lantern boundary at dusk.',
  },
  {
    biome: 'meadow',
    name: 'Theo Bramble',
    role: 'Apiary Keeper',
    routine:
      'Checks the painted hives, follows the bee loop through the gardens, and closes the honey shed before night.',
  },
  {
    biome: 'alpine',
    name: 'Ivo Cairn',
    role: 'Ridge Ranger',
    routine:
      'Clears the switchback at dawn, checks lift pylons at noon, and logs safe summit routes after dusk.',
  },
  {
    biome: 'autumn',
    name: 'Lark Quill',
    role: 'Canopy Archivist',
    routine:
      'Sorts returns in the morning, tends the reading deck, and gathers drifting catalog leaves in the evening.',
  },
  {
    biome: 'coastal',
    name: 'Nessa Tide',
    role: 'Harbor Keeper',
    routine:
      'Reads the tide board, checks pier ropes, and lights the turning beacon before evening.',
  },
  {
    biome: 'coral',
    name: 'Cori Pearl',
    role: 'Reef Tender',
    routine:
      'Inspects glass walks, charts manta paths, and closes the shell observatory after the final ferry.',
  },
  {
    biome: 'volcanic',
    name: 'Ash Bellows',
    role: 'Forge Steward',
    routine:
      'Checks cool routes at dawn, tends the civic forge, and banks its heat before rest.',
  },
  {
    biome: 'desert',
    name: 'Dune Saffron',
    role: 'Archive Conservator',
    routine:
      'Opens wind towers early, catalogs exposed ruins at midday, and reads the sundial at sunset.',
  },
  {
    biome: 'marsh',
    name: 'Fen Willow',
    role: 'Bog Botanist',
    routine:
      'Tests boardwalk planks after rain, counts lantern frogs, and samples luminous pools at twilight.',
  },
  {
    biome: 'moonlit',
    name: 'Suri Lumen',
    role: 'Well Astronomer',
    routine:
      'Trims crystal beds at twilight, records moth visits, and watches the moonwell through the night.',
  },
  {
    biome: 'crystal',
    name: 'Vela Prism',
    role: 'Signal Researcher',
    routine:
      'Measures crystal tones, aligns orbital rings, and sends one quiet beacon pulse at night.',
  },
] as const;

const NATIVE_CONTROL_CLASS =
  'touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-[background-color,border-color,color,opacity,transform] motion-reduce:transition-none';
const ACTION_BUTTON_CLASS =
  'min-h-11 touch-manipulation rounded-xl transition-colors motion-reduce:transition-none';

function boundedPercentage(value: number) {
  return Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 100);
}

function PanelHeading({
  description,
  eyebrow,
  title,
}: {
  description: string;
  eyebrow: string;
  title: string;
}) {
  return (
    <header className="max-w-3xl">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
        {eyebrow}
      </p>
      <h3 className="mt-1 text-balance text-2xl font-semibold tracking-[-0.04em] text-foreground sm:text-3xl">
        {title}
      </h3>
      <p className="mt-2 text-pretty text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">
        {description}
      </p>
    </header>
  );
}

function SystemMeter({
  definition,
  value,
}: {
  definition: WeatherMeterDefinition;
  value: number;
}) {
  const percentage = boundedPercentage(value);
  const Icon = definition.icon;
  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex min-w-0 items-center gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary"
          aria-hidden="true"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h4 className="truncate text-xs font-semibold">
              {definition.label}
            </h4>
            <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">
              {percentage}%
            </span>
          </div>
          <p className="mt-0.5 text-[11px] leading-[1.45] text-muted-foreground">
            {definition.detail}
          </p>
        </div>
      </div>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full ${definition.fillClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <meter
        className="sr-only"
        min={0}
        max={100}
        value={percentage}
        aria-label={`${definition.label}: ${percentage}%`}
      >
        {percentage}%
      </meter>
    </article>
  );
}

export function WorldSystemsPanel({
  open,
  onOpenChange,
  state,
  selectedBiome,
  photoMode,
  replayProgress,
  replayPlaying,
  activeTransit,
  onSeasonChange,
  onToggleCofocus,
  onPlaceDecoration,
  onRemoveDecoration,
  onPhotoModeChange,
  onReplayProgress,
  onReplayPlaying,
  onTransit,
}: WorldSystemsPanelProps) {
  const instanceId = useId().replace(/:/g, '');
  const [activeTab, setActiveTab] = useState<PanelTab>('overview');
  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const photoModeId = `world-photo-mode-${instanceId}`;
  const photoModeHelpId = `photo-mode-help-${instanceId}`;
  const replayId = `build-replay-${instanceId}`;
  const replayHelpId = `replay-help-${instanceId}`;
  const cofocusId = `world-cofocus-${instanceId}`;
  const cofocusHelpId = `cofocus-help-${instanceId}`;

  const activeSeason =
    SEASONS.find((season) => season.id === state.season) ?? SEASONS[0];
  const selectedBiomeDefinition = BIOME_BY_ID[selectedBiome];
  const wildlifeSeen = useMemo(
    () => new Set(state.wildlifeSeen),
    [state.wildlifeSeen],
  );
  const wildlifeSeenCount = WILDLIFE.reduce(
    (count, animal) => count + (wildlifeSeen.has(animal.id) ? 1 : 0),
    0,
  );
  const selectedDecorations = useMemo(
    () =>
      state.decorations
        .filter((item) => item.biome === selectedBiome)
        .sort((left, right) => left.slot - right.slot),
    [selectedBiome, state.decorations],
  );
  const expandedPlot =
    selectedDecorations.length >= 6 ||
    selectedDecorations.some((item) => item.slot >= 6);
  const plotCapacity = expandedPlot ? 12 : 6;
  const plotFull = selectedDecorations.length >= plotCapacity;
  const activeTransitRoute =
    TRANSIT_ROUTES.find((route) => route.id === activeTransit) ?? null;
  const replayPercent = Math.round(
    Math.min(1, Math.max(0, replayProgress ?? 1)) * 100,
  );

  const removeDecoration = (id: string) => {
    if (pendingRemoval !== id) {
      setPendingRemoval(id);
      return;
    }
    onRemoveDecoration(id);
    setPendingRemoval(null);
  };

  const startOrPauseReplay = () => {
    if (replayPlaying) {
      onReplayPlaying(false);
      return;
    }
    if (replayProgress === null) onReplayProgress(0);
    onReplayPlaying(true);
  };

  const releaseReplay = () => {
    onReplayPlaying(false);
    onReplayProgress(null);
  };

  const renderPanel = () => {
    if (activeTab === 'overview') {
      const overviewStats = [
        {
          icon: activeSeason.icon,
          label: 'Current Season',
          value: activeSeason.label,
          detail: activeSeason.detail,
        },
        {
          icon: '🐾',
          label: 'Field Guide',
          value: `${wildlifeSeenCount}/${WILDLIFE.length} seen`,
          detail: 'Species are discovered while exploring districts.',
        },
        {
          icon: selectedBiomeDefinition.icon,
          label: 'Selected Plot',
          value: `${selectedDecorations.length}/${plotCapacity} props`,
          detail: `${selectedBiomeDefinition.name} keeps its own layout.`,
        },
        {
          icon: '✨',
          label: 'Co-Focus',
          value: state.cofocusEnabled
            ? 'Local spirits on'
            : 'Local spirits off',
          detail: 'Optional game characters for atmosphere—not live users.',
        },
      ] as const;
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="World Systems"
            title="One Console for the Living World"
            description="Review the persistent systems around the continent, then open a section to change only the layer you want. Residents and ambient spirits are game characters, not live users."
          />

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {overviewStats.map((stat) => (
              <article
                key={stat.label}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-lg"
                    aria-hidden="true"
                  >
                    {stat.icon}
                  </span>
                  <span className="text-right text-xs font-bold tabular-nums text-primary">
                    {stat.value}
                  </span>
                </div>
                <h4 className="mt-4 text-xs font-semibold">{stat.label}</h4>
                <p className="mt-1 text-[11px] leading-[1.45] text-muted-foreground">
                  {stat.detail}
                </p>
              </article>
            ))}
          </div>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
            <article className="rounded-2xl border border-[#a8ba9d] bg-[#eef4e9] p-5">
              <div className="flex items-start gap-3">
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-primary shadow-sm"
                  aria-hidden="true"
                >
                  <Gauge className="size-5" />
                </span>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-[#344332]">
                    Persistent World State
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-[#667362]">
                    Season, weather memory, wildlife sightings, decorations, and
                    your Co-Focus preference stay with this world. Transit and
                    Studio controls change what you see without changing the
                    focus timer.
                  </p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {WEATHER_METERS.map((meter) => (
                  <div key={meter.id} className="rounded-xl bg-white/75 p-2.5">
                    <span className="block text-base font-semibold tabular-nums text-[#344332]">
                      {boundedPercentage(state.weatherMemory[meter.id])}%
                    </span>
                    <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.08em] text-[#667362]">
                      {meter.id}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            <article className="rounded-2xl border border-border bg-card p-5">
              <h4 className="text-sm font-semibold">Open a System</h4>
              <p className="mt-1 text-[11px] leading-[1.45] text-muted-foreground">
                Jump directly to a focused control surface.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {PANEL_TABS.filter((tab) => tab.id !== 'overview').map(
                  (tab) => {
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`${NATIVE_CONTROL_CLASS} flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-border bg-background px-3 text-left text-[11px] font-semibold hover:border-primary/50 hover:bg-muted`}
                      >
                        <Icon
                          className="size-3.5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  },
                )}
              </div>
            </article>
          </div>
        </div>
      );
    }

    if (activeTab === 'seasons') {
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Seasons & Weather"
            title="Choose the Continent’s Seasonal Layer"
            description="The selected season changes the continent’s colors and habitat details. Weather memory records the rain, snow, and heat accumulated through completed sessions."
          />

          <div
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Choose a season"
          >
            {SEASONS.map((season) => {
              const selected = season.id === state.season;
              return (
                <button
                  key={season.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSeasonChange(season.id)}
                  className={`${NATIVE_CONTROL_CLASS} min-h-28 rounded-2xl border p-4 text-left ${selected ? 'border-primary bg-primary text-primary-foreground shadow-md' : 'border-border bg-card hover:border-primary/55 hover:bg-muted'}`}
                >
                  <span className="text-2xl" aria-hidden="true">
                    {season.icon}
                  </span>
                  <span className="mt-3 block text-sm font-semibold">
                    {season.label}
                  </span>
                  <span
                    className={`mt-1 block text-[11px] leading-[1.45] ${selected ? 'text-primary-foreground/85' : 'text-muted-foreground'}`}
                  >
                    {season.detail}
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold">
                  Persisted Weather Memory
                </h4>
                <p className="mt-1 text-[11px] leading-[1.45] text-muted-foreground">
                  Completed sessions gradually change these saved 0–100% climate
                  memories.
                </p>
              </div>
              <span
                className="rounded-full bg-muted px-3 py-1.5 text-[11px] font-semibold text-muted-foreground"
                aria-live="polite"
              >
                {activeSeason.icon} {activeSeason.label} active
              </span>
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              {WEATHER_METERS.map((meter) => (
                <SystemMeter
                  key={meter.id}
                  definition={meter}
                  value={state.weatherMemory[meter.id]}
                />
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeTab === 'residents') {
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Residents"
            title="One Ambient Guide for Every District"
            description="This overview spotlights 10 authored daily routines—one in each biome. Open Living Town for the full resident roster, bonds, and quests. These are game characters, not live users."
          />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {RESIDENTS.map((resident) => {
              const biome = BIOME_BY_ID[resident.biome];
              return (
                <article
                  key={resident.name}
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-2xl text-xl shadow-sm"
                      style={{
                        backgroundColor: `${biome.accent}22`,
                        color: biome.accent,
                      }}
                      aria-hidden="true"
                    >
                      {biome.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-sm font-semibold">
                        {resident.name}
                      </h4>
                      <p className="text-[11px] font-semibold leading-[1.4] text-primary">
                        {resident.role} · {biome.name}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[10px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
                      Character
                    </span>
                  </div>
                  <div className="mt-4 flex items-start gap-2 rounded-xl bg-muted/55 p-3">
                    <Clock3
                      className="mt-0.5 size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <p className="text-[11px] leading-[1.5] text-muted-foreground">
                      {resident.routine}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeTab === 'wildlife') {
      const wildlifeCompletion =
        WILDLIFE.length > 0 ? wildlifeSeenCount / WILDLIFE.length : 0;
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Wildlife Field Guide"
            title="Notice the Small Lives Around the Continent"
            description="Every listed species belongs to one authored district. Seen entries reveal their field notes; unseen entries keep a clear destination clue."
          />

          <article className="rounded-2xl border border-[#a8ba9d] bg-[#eef4e9] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-[#344332]">
                  Field Guide Completion
                </h4>
                <p className="mt-0.5 text-[11px] text-[#61705e]">
                  Explore districts to record sightings.
                </p>
              </div>
              <span className="text-lg font-semibold tabular-nums text-[#344332]">
                {wildlifeSeenCount}/{WILDLIFE.length}
              </span>
            </div>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-white/80"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${boundedPercentage(wildlifeCompletion)}%` }}
              />
            </div>
            <meter
              className="sr-only"
              min={0}
              max={WILDLIFE.length}
              value={wildlifeSeenCount}
              aria-label={`${wildlifeSeenCount} of ${WILDLIFE.length} wildlife entries seen`}
            >
              {wildlifeSeenCount} of {WILDLIFE.length}
            </meter>
          </article>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {WILDLIFE.map((animal) => {
              const seen = wildlifeSeen.has(animal.id);
              const biome = BIOME_BY_ID[animal.biome];
              return (
                <article
                  key={animal.id}
                  className={`rounded-2xl border p-4 ${seen ? 'border-[#a8ba9d] bg-card shadow-sm' : 'border-border bg-muted/35'}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-background text-xl shadow-sm ${seen ? '' : 'grayscale opacity-45'}`}
                      aria-hidden="true"
                    >
                      {animal.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold">{animal.name}</h4>
                        <span
                          className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-[0.06em] ${seen ? 'bg-[#e3f0dc] text-[#46603d]' : 'bg-muted text-muted-foreground'}`}
                        >
                          {seen ? (
                            <Check className="size-3" aria-hidden="true" />
                          ) : (
                            <LockKeyhole
                              className="size-3"
                              aria-hidden="true"
                            />
                          )}
                          {seen ? 'Seen' : 'Unseen'}
                        </span>
                      </div>
                      <p
                        className="mt-0.5 text-[11px] font-semibold leading-[1.4]"
                        style={{ color: biome.accent }}
                      >
                        {biome.name}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] leading-[1.5] text-muted-foreground">
                    {seen
                      ? animal.detail
                      : `Not recorded yet. Explore ${biome.name} and look carefully.`}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeTab === 'transit') {
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Transit"
            title="Travel Between Districts"
            description="Choose a route to carry Pip across the continent. Other route buttons stay unavailable until the current ride finishes."
          />
          <p
            className="rounded-xl border border-border bg-muted/45 px-4 py-3 text-xs font-medium text-muted-foreground"
            aria-live="polite"
          >
            {activeTransitRoute
              ? `${activeTransitRoute.icon} ${activeTransitRoute.name} is active.`
              : 'No route is active. Choose a ride when you are ready.'}
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            {TRANSIT_ROUTES.map((route) => {
              const active = route.id === activeTransit;
              const from = BIOME_BY_ID[route.from];
              const to = BIOME_BY_ID[route.to];
              return (
                <article
                  key={route.id}
                  className={`rounded-2xl border p-4 shadow-sm ${active ? 'border-primary bg-primary/8' : 'border-border bg-card'}`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="grid size-12 shrink-0 place-items-center rounded-2xl bg-muted text-2xl"
                      aria-hidden="true"
                    >
                      {route.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-semibold">{route.name}</h4>
                      <p className="mt-1 text-[11px] leading-[1.5] text-muted-foreground">
                        {route.detail}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="flex min-w-0 items-center gap-2 text-[11px] font-semibold text-muted-foreground">
                      <span className="truncate">
                        {from.icon} {from.name}
                      </span>
                      <span aria-hidden="true">→</span>
                      <span className="truncate">
                        {to.icon} {to.name}
                      </span>
                    </p>
                    <Button
                      type="button"
                      disabled={activeTransit !== null}
                      onClick={() => onTransit(route.id)}
                      className={`${ACTION_BUTTON_CLASS} px-4`}
                      aria-label={
                        active
                          ? `${route.name} is the active route`
                          : activeTransit
                            ? `Another route is currently active`
                            : `Ride ${route.name}`
                      }
                    >
                      <TrainFront data-icon="inline-start" aria-hidden="true" />{' '}
                      {active
                        ? 'Riding Now'
                        : activeTransit
                          ? 'Route Busy'
                          : 'Ride Route'}
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeTab === 'decorate') {
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Decorate"
            title={`Personalize ${selectedBiomeDefinition.name}`}
            description="Place one prop at a time in the selected district. Filling the 6 starter slots opens the expanded 12-slot plot; each district keeps a separate layout."
          />

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <article className="rounded-2xl border border-[#a8ba9d] bg-[#eef4e9] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-lg shadow-sm"
                    aria-hidden="true"
                  >
                    {selectedBiomeDefinition.icon}
                  </span>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-[#344332]">
                      {expandedPlot ? 'Expanded Plot' : 'Starter Plot'}
                    </h4>
                    <p className="truncate text-[11px] text-[#61705e]">
                      {selectedBiomeDefinition.name}
                    </p>
                  </div>
                </div>
                <span className="text-lg font-semibold tabular-nums text-[#344332]">
                  {selectedDecorations.length}/{plotCapacity}
                </span>
              </div>
            </article>
            <p
              className="rounded-xl border border-border bg-card px-4 py-3 text-center text-[11px] font-semibold text-muted-foreground"
              aria-live="polite"
            >
              {plotFull
                ? 'All plot slots are filled.'
                : expandedPlot
                  ? `${plotCapacity - selectedDecorations.length} expanded slots open`
                  : `${6 - selectedDecorations.length} starter slots open`}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold">Place a Prop</h4>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {DECORATIONS.map((decoration) => (
                <button
                  key={decoration.id}
                  type="button"
                  disabled={plotFull}
                  onClick={() => onPlaceDecoration(decoration.id)}
                  aria-label={`Place ${decoration.label} in ${selectedBiomeDefinition.name}`}
                  className={`${NATIVE_CONTROL_CLASS} group min-h-24 rounded-2xl border border-border bg-card p-4 text-left shadow-sm hover:-translate-y-0.5 hover:border-primary/55 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span
                      className="grid size-10 place-items-center rounded-xl bg-muted text-xl"
                      aria-hidden="true"
                    >
                      {decoration.icon}
                    </span>
                    <Plus className="size-4 text-primary" aria-hidden="true" />
                  </span>
                  <span className="mt-3 block text-xs font-semibold">
                    {decoration.label}
                  </span>
                  <span className="mt-1 block text-[11px] leading-[1.5] text-muted-foreground">
                    {decoration.detail}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h4 className="text-sm font-semibold">Placed in This District</h4>
              <p
                className="text-[11px] text-muted-foreground"
                aria-live="polite"
              >
                {pendingRemoval
                  ? 'Select Confirm Remove to finish, or choose another item.'
                  : `${selectedDecorations.length} placed props`}
              </p>
            </div>
            {selectedDecorations.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-border bg-muted/30 p-6 text-center">
                <MapPin
                  className="mx-auto size-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-semibold">
                  No Props Placed Yet
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Choose a prop above to fill the first plot slot.
                </p>
              </div>
            ) : (
              <ul className="mt-3 grid gap-2 lg:grid-cols-2">
                {selectedDecorations.map((placement) => {
                  const definition = DECORATIONS.find(
                    (item) => item.id === placement.kind,
                  );
                  const label = definition?.label ?? placement.kind;
                  const confirming = pendingRemoval === placement.id;
                  return (
                    <li
                      key={placement.id}
                      className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card p-3"
                    >
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-lg"
                        aria-hidden="true"
                      >
                        {definition?.icon ?? '✦'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">
                          {label}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                          Plot slot {placement.slot + 1}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={confirming ? 'destructive' : 'outline'}
                        onClick={() => removeDecoration(placement.id)}
                        className={`${ACTION_BUTTON_CLASS} shrink-0 px-3`}
                        aria-label={
                          confirming
                            ? `Confirm removal of ${label} from plot slot ${placement.slot + 1}`
                            : `Remove ${label} from plot slot ${placement.slot + 1}`
                        }
                      >
                        {confirming ? (
                          <Check aria-hidden="true" />
                        ) : (
                          <Trash2 aria-hidden="true" />
                        )}{' '}
                        {confirming ? 'Confirm Remove' : 'Remove'}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      );
    }

    if (activeTab === 'studio') {
      const replayStatus =
        replayProgress === null
          ? 'Replay is released to the live build.'
          : replayPlaying
            ? `Replay is playing from ${replayPercent}%.`
            : `Replay is paused at ${replayPercent}%.`;
      return (
        <div className="space-y-6">
          <PanelHeading
            eyebrow="Studio"
            title="Frame the World & Replay Its Construction"
            description="Photo Mode clears the view for screenshots. Build Replay lets you revisit construction without changing saved progress."
          />

          <label
            htmlFor={photoModeId}
            className={`${NATIVE_CONTROL_CLASS} flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl border border-border bg-card p-4 hover:border-primary/55 hover:bg-muted/45 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/50`}
          >
            <span
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-primary"
              aria-hidden="true"
            >
              {photoMode ? (
                <Eye className="size-5" />
              ) : (
                <EyeOff className="size-5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Photo Mode</span>
              <span
                id={photoModeHelpId}
                className="mt-1 block text-[11px] leading-[1.5] text-muted-foreground"
              >
                Hide on-world controls and labels for a clean screenshot.
              </span>
            </span>
            <Switch
              id={photoModeId}
              checked={photoMode}
              onCheckedChange={onPhotoModeChange}
              aria-describedby={photoModeHelpId}
            />
          </label>
          <p className="sr-only" aria-live="polite">
            Photo Mode is {photoMode ? 'on' : 'off'}.
          </p>

          <article className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold">Build Replay</h4>
                <p
                  id={replayHelpId}
                  className="mt-1 text-[11px] leading-[1.5] text-muted-foreground"
                >
                  Move the slider to pin the visible build between 0 and 100%.
                  Release Replay returns to live progress.
                </p>
              </div>
              <output
                htmlFor={replayId}
                className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold tabular-nums text-primary"
              >
                {replayProgress === null ? 'Live' : `${replayPercent}%`}
              </output>
            </div>
            <label
              htmlFor={replayId}
              className="mt-5 block text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground"
            >
              Replay Position
            </label>
            <input
              id={replayId}
              name="build-replay"
              type="range"
              min={0}
              max={100}
              step={1}
              value={replayPercent}
              onChange={(event) => {
                onReplayPlaying(false);
                onReplayProgress(Number(event.currentTarget.value) / 100);
              }}
              aria-describedby={replayHelpId}
              aria-valuetext={`${replayPercent}% of the build visible`}
              className={`${NATIVE_CONTROL_CLASS} mt-2 h-11 w-full cursor-pointer accent-primary`}
            />
            <p
              className="mt-2 text-[11px] font-medium text-muted-foreground"
              aria-live="polite"
            >
              {replayStatus}
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                onClick={startOrPauseReplay}
                className={`${ACTION_BUTTON_CLASS} px-4`}
              >
                {replayPlaying ? (
                  <Pause data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <Play data-icon="inline-start" aria-hidden="true" />
                )}
                {replayPlaying ? 'Pause Replay' : 'Play Replay'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={replayProgress === null && !replayPlaying}
                onClick={releaseReplay}
                className={`${ACTION_BUTTON_CLASS} px-4`}
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />{' '}
                Release Replay
              </Button>
            </div>
          </article>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <PanelHeading
          eyebrow="Co-Focus"
          title="Opt In to Local Ambient Spirits"
          description="Co-Focus asks the world to show simulated ambient spirits. These figures are never real people, never proof of another person’s activity, and never a live-presence indicator."
        />

        <article className="overflow-hidden rounded-2xl border border-[#8fa2a6] bg-[#223b43] p-5 text-white shadow-lg sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <span
                className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-xl"
                aria-hidden="true"
              >
                <WandSparkles className="size-5 text-[#f4d77a]" />
              </span>
              <div className="min-w-0">
                <h4 className="text-balance text-lg font-semibold">
                  Local Spirit Layer
                </h4>
                <p
                  id={cofocusHelpId}
                  className="mt-1 max-w-2xl text-xs leading-5 text-white/68"
                >
                  A quiet, opt-in visual simulation for atmosphere. It does not
                  identify, count, or represent real people.
                </p>
              </div>
            </div>
            <label
              htmlFor={cofocusId}
              className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold transition-colors hover:bg-white/15 focus-within:ring-3 focus-within:ring-[#f4d77a]/55 motion-reduce:transition-none sm:justify-start"
            >
              <span>{state.cofocusEnabled ? 'Spirits On' : 'Spirits Off'}</span>
              <Switch
                id={cofocusId}
                checked={state.cofocusEnabled}
                onCheckedChange={onToggleCofocus}
                aria-describedby={cofocusHelpId}
                className="data-checked:bg-[#f4d77a]"
              />
            </label>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3" aria-hidden="true">
            {['✦', '◇', '✧'].map((spirit, index) => (
              <div
                key={`${spirit}-${index}`}
                className={`grid h-24 place-items-center rounded-2xl border border-white/10 text-2xl ${state.cofocusEnabled ? 'bg-white/8 text-[#f4d77a]' : 'bg-black/12 text-white/20'}`}
              >
                {spirit}
              </div>
            ))}
          </div>
        </article>
        <p
          className="rounded-xl border border-border bg-muted/45 px-4 py-3 text-xs font-medium text-muted-foreground"
          aria-live="polite"
        >
          Co-Focus local spirits are{' '}
          {state.cofocusEnabled ? 'enabled' : 'disabled'}.
        </p>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="h-[calc(100dvh-0.75rem)] max-h-[calc(100dvh-0.75rem)] w-[calc(100%-0.75rem)] min-w-0 max-w-[1280px] grid-rows-[auto_auto_minmax(0,1fr)] gap-0 overflow-hidden overscroll-contain rounded-[22px] p-0 sm:h-[min(94dvh,900px)] sm:max-h-[94dvh] sm:w-full sm:max-w-[1280px] sm:rounded-[28px]"
      >
        <DialogHeader className="relative border-b border-white/10 bg-[#263b31] px-5 py-5 pr-16 text-[#f8f4e8] [padding-top:max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:py-6 sm:pr-20 sm:[padding-top:max(1.5rem,env(safe-area-inset-top))]">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#cbdcbb]">
            Living Continent Console
          </p>
          <DialogTitle className="text-balance text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">
            World Systems
          </DialogTitle>
          <DialogDescription className="max-w-3xl text-pretty text-xs leading-5 text-[#c8d4c5] sm:text-sm">
            Manage seasons, wildlife, transit, decorations, photo tools, and
            optional spirits without changing the focus timer.
          </DialogDescription>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] size-11 rounded-xl text-white transition-colors hover:bg-white/12 hover:text-white motion-reduce:transition-none sm:right-5 sm:top-[max(1.25rem,env(safe-area-inset-top))]"
                aria-label="Close World Systems"
                title="Close World Systems"
              />
            }
          >
            <X aria-hidden="true" />
          </DialogClose>
        </DialogHeader>

        <div
          className="grid grid-cols-2 border-b border-border bg-[#f1f4ec] sm:grid-cols-4"
          aria-label="World systems summary"
        >
          {[
            {
              label: 'Season',
              icon: activeSeason.icon,
              value: activeSeason.label,
            },
            {
              label: 'Wildlife',
              icon: '🐾',
              value: `${wildlifeSeenCount}/${WILDLIFE.length} seen`,
            },
            {
              label: 'District Plot',
              icon: selectedBiomeDefinition.icon,
              value: `${selectedDecorations.length}/${plotCapacity} props`,
            },
            {
              label: 'Studio',
              icon: photoMode ? '📷' : '🎞️',
              value: photoMode
                ? 'Photo Mode'
                : replayProgress === null
                  ? 'Live Build'
                  : `Replay ${replayPercent}%`,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex min-h-12 min-w-0 items-center gap-2 border-b border-r border-border/70 px-3 py-2.5 last:border-r-0 even:border-r-0 sm:border-b-0 sm:border-r sm:px-4 sm:even:border-r sm:last:border-r-0"
            >
              <span className="shrink-0 text-base" aria-hidden="true">
                {item.icon}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                  {item.label}
                </p>
                <p className="truncate text-[11px] font-semibold tabular-nums text-foreground">
                  {item.value}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[230px_minmax(0,1fr)] md:grid-rows-1">
          <nav
            className="min-w-0 max-w-full overflow-hidden border-b border-border bg-muted/35 md:min-h-0 md:border-b-0 md:border-r"
            aria-label="World Systems sections"
          >
            <div className="flex min-w-0 max-w-full gap-2 overflow-x-auto overscroll-contain p-2 md:h-full md:flex-col md:overflow-y-auto md:p-3">
              {PANEL_TABS.map((tab) => {
                const selected = activeTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    id={`world-systems-nav-${instanceId}-${tab.id}`}
                    type="button"
                    aria-pressed={selected}
                    aria-controls={`world-systems-panel-${instanceId}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`${NATIVE_CONTROL_CLASS} flex min-h-11 shrink-0 items-center gap-3 rounded-xl border px-3 text-left ${selected ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-transparent bg-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-foreground'}`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block whitespace-nowrap text-[11px] font-semibold md:truncate">
                        {tab.label}
                      </span>
                      <span
                        className={`mt-0.5 hidden truncate text-[10px] md:block ${selected ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}
                      >
                        {tab.detail}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          <section
            id={`world-systems-panel-${instanceId}`}
            aria-labelledby={`world-systems-nav-${instanceId}-${activeTab}`}
            className="min-h-0 min-w-0 max-w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:p-7"
          >
            {renderPanel()}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default WorldSystemsPanel;
