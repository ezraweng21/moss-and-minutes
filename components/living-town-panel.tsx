'use client';

import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Gift,
  Hammer,
  Heart,
  Home,
  Leaf,
  LockKeyhole,
  MessageCircle,
  Pin,
  PinOff,
  ScrollText,
  Sparkles,
  Sprout,
  Trees,
  Trophy,
  Users,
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
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  ALL_TOWN_QUESTS,
  ALL_TOWN_RESIDENTS,
  getCurrentTownEvent,
  getResidentBondState,
  getTownEcologyState,
  getTownQuestState,
  getTownSettlementState,
  LIVING_TOWNS,
  TOWN_RESOURCES,
  type LivingTownState,
} from '@/components/living-town';
import { BIOME_BY_ID, type BiomeId } from '@/components/world-config';

export type LivingTownPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeTab: TownTab;
  onTabChange: (tab: TownTab) => void;
  selectedBiome: BiomeId;
  state: LivingTownState;
  focusTask: string;
  focusTaskDisabled?: boolean;
  onFocusTaskChange: (title: string) => void;
  onPinQuest: (questId: string | null) => void;
  onClaimQuest: (questId: string) => void;
  onTalkToResident: (residentId: string) => void;
  onUpgradeProject?: (biome: BiomeId) => void;
  nearbyResidentId?: string | null;
};

export type TownTab =
  | 'overview'
  | 'build'
  | 'quests'
  | 'residents'
  | 'ecology'
  | 'chronicle';

type TownTabDefinition = {
  id: TownTab;
  label: string;
  compactLabel: string;
  icon: LucideIcon;
};

const TOWN_TABS: readonly TownTabDefinition[] = [
  {
    id: 'overview',
    label: 'Town Square',
    compactLabel: 'Town',
    icon: Home,
  },
  {
    id: 'build',
    label: 'Build Yard',
    compactLabel: 'Build',
    icon: Hammer,
  },
  {
    id: 'quests',
    label: 'Quest Board',
    compactLabel: 'Quests',
    icon: ClipboardList,
  },
  {
    id: 'residents',
    label: 'Neighbors',
    compactLabel: 'People',
    icon: Users,
  },
  {
    id: 'ecology',
    label: 'Town Wilds',
    compactLabel: 'Wilds',
    icon: Leaf,
  },
  {
    id: 'chronicle',
    label: 'Chronicle',
    compactLabel: 'History',
    icon: BookOpen,
  },
] as const;

const TOUCH_BUTTON =
  'min-h-11 touch-manipulation rounded-xl transition-colors motion-reduce:transition-none';
const NATIVE_CONTROL =
  'touch-manipulation outline-none transition-[background-color,border-color,color,box-shadow] focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none';

function clampPercent(value: number) {
  return Math.round(Math.min(100, Math.max(0, Number(value) || 0)));
}

function ProgressMeter({
  label,
  value,
  color = '#6f8d62',
  valueText,
}: {
  label: string;
  value: number;
  color?: string;
  valueText?: string;
}) {
  const percentage = clampPercent(value);
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-3 text-[10px]">
        <span className="truncate font-semibold text-muted-foreground">
          {label}
        </span>
        <span className="shrink-0 font-bold tabular-nums text-foreground">
          {valueText ?? `${percentage}%`}
        </span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-black/8"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${percentage}%`, backgroundColor: color }}
        />
      </div>
      <meter
        className="sr-only"
        min={0}
        max={100}
        value={percentage}
        aria-label={`${label}: ${valueText ?? `${percentage}%`}`}
      >
        {percentage}%
      </meter>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-3xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
          {eyebrow}
        </p>
        <h3 className="mt-1 text-balance text-2xl font-semibold tracking-[-0.04em] text-foreground sm:text-3xl">
          {title}
        </h3>
        <p className="mt-2 text-pretty text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">
          {description}
        </p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

function ResourceShelf({
  resources,
  compact = false,
}: {
  resources: LivingTownState['resources'];
  compact?: boolean;
}) {
  return (
    <div
      className={`grid min-w-0 gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'}`}
      aria-label="Town resources"
    >
      {TOWN_RESOURCES.map((resource) => (
        <div
          key={resource.id}
          className="flex min-w-0 items-start gap-2.5 rounded-xl border border-border bg-card px-3 py-2.5 shadow-sm"
        >
          <span
            className="grid size-9 shrink-0 place-items-center rounded-lg text-base"
            style={{ backgroundColor: `${resource.color}1f` }}
            aria-hidden="true"
          >
            {resource.icon}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
              {resource.label}
            </span>
            <span className="block text-sm font-semibold tabular-nums text-foreground">
              {resources[resource.id] ?? 0}
            </span>
            <span className="mt-0.5 block text-[10px] leading-4 text-muted-foreground">
              {resource.detail}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function formatChronicleTime(at: string) {
  const parsed = new Date(at);
  if (Number.isNaN(parsed.getTime())) return 'A little while ago';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

function formatEventWindow(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()))
    return 'Limited-time town event';
  const formatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  });
  return `${formatter.format(start)}–${formatter.format(end)}`;
}

function bondTier(xp: number) {
  if (xp >= 400) return { name: 'Kindred', level: 5, floor: 400, ceiling: 600 };
  if (xp >= 240) return { name: 'Trusted', level: 4, floor: 240, ceiling: 400 };
  if (xp >= 120) return { name: 'Friend', level: 3, floor: 120, ceiling: 240 };
  if (xp >= 40) return { name: 'Neighbor', level: 2, floor: 40, ceiling: 120 };
  return { name: 'New face', level: 1, floor: 0, ceiling: 40 };
}

export function LivingTownPanel({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  selectedBiome,
  state,
  focusTask,
  focusTaskDisabled = false,
  onFocusTaskChange,
  onPinQuest,
  onClaimQuest,
  onTalkToResident,
  onUpgradeProject,
  nearbyResidentId = null,
}: LivingTownPanelProps) {
  const instanceId = useId().replace(/:/g, '');
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [showFinishedQuests, setShowFinishedQuests] = useState(false);

  const moveTabFocus = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
      nextIndex = (currentIndex + 1) % TOWN_TABS.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
      nextIndex = (currentIndex - 1 + TOWN_TABS.length) % TOWN_TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TOWN_TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TOWN_TABS[nextIndex];
    onTabChange(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };
  const town = LIVING_TOWNS[selectedBiome];
  const biome = BIOME_BY_ID[selectedBiome];
  const settlement = getTownSettlementState(state, selectedBiome);
  const ecology = getTownEcologyState(state, selectedBiome);
  const event = getCurrentTownEvent(state);
  const eventRewardResource = event
    ? TOWN_RESOURCES.find((resource) => resource.id === event.reward.resource)
    : null;
  const townComplete = settlement.stage >= town.stages.length;
  const currentStageIndex = Math.min(
    town.stages.length - 1,
    Math.max(0, settlement.stage),
  );
  const currentStage = town.stages[currentStageIndex];
  const followingStage = townComplete
    ? null
    : (town.stages[currentStageIndex + 1] ?? null);
  const stageProgress = townComplete
    ? 100
    : currentStage.workRequired
      ? clampPercent((settlement.progress / currentStage.workRequired) * 100)
      : 100;
  const stageReady = !townComplete && stageProgress >= 100;

  const townQuests = useMemo(
    () =>
      ALL_TOWN_QUESTS.filter((quest) => {
        const questState = getTownQuestState(state, quest.id);
        return quest.biome === selectedBiome || questState.pinned;
      }),
    [selectedBiome, state],
  );
  const visibleQuests = useMemo(
    () =>
      townQuests.filter((quest) => {
        const questState = getTownQuestState(state, quest.id);
        return showFinishedQuests || !questState.claimed;
      }),
    [showFinishedQuests, state, townQuests],
  );
  const townResidents = useMemo(
    () =>
      ALL_TOWN_RESIDENTS.filter((resident) => resident.biome === selectedBiome),
    [selectedBiome],
  );
  const unlockedResidents = townResidents.filter(
    (resident) => settlement.stage >= resident.unlockStage,
  );
  const readyQuestCount = townQuests.filter((quest) => {
    const questState = getTownQuestState(state, quest.id);
    return !questState.claimed && questState.progress >= quest.target;
  }).length;
  const harmony = clampPercent(ecology.harmony);

  const renderOverview = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow={`${biome.icon} ${biome.name}`}
        title={`Welcome to ${town.name}`}
        description={town.tagline}
      />

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            icon: Building2,
            label: 'Town chapter',
            value: townComplete
              ? `All ${town.stages.length}`
              : `${currentStageIndex + 1} of ${town.stages.length}`,
            detail: townComplete ? 'Every chapter raised.' : currentStage.name,
          },
          {
            icon: Users,
            label: 'Neighbors met',
            value: `${unlockedResidents.length} of ${townResidents.length}`,
            detail: 'New residents arrive as the town grows.',
          },
          {
            icon: Trophy,
            label: 'Rewards ready',
            value: String(readyQuestCount),
            detail: readyQuestCount
              ? 'Visit the Quest Board to claim them.'
              : 'Keep focusing to advance local quests.',
          },
          {
            icon: Trees,
            label: 'Wild harmony',
            value: `${harmony}%`,
            detail: 'Flora and wildlife responding to your care.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article
              key={item.label}
              className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm"
            >
              <div className="flex min-w-0 items-start justify-between gap-3">
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary"
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>
                <span className="truncate text-right text-sm font-bold tabular-nums text-foreground">
                  {item.value}
                </span>
              </div>
              <h4 className="mt-4 text-xs font-semibold">{item.label}</h4>
              <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                {item.detail}
              </p>
            </article>
          );
        })}
      </div>

      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
        <article className="min-w-0 overflow-hidden rounded-2xl border border-[#9dad91] bg-[#eaf1e4] p-5 shadow-sm sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white text-[#59704f] shadow-sm"
              aria-hidden="true"
            >
              <Hammer className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#50614b]">
                {townComplete
                  ? 'Town landmark complete'
                  : 'Pip is building now'}
              </p>
              <h4 className="mt-1 text-balance text-lg font-semibold tracking-[-0.025em] text-[#31402e]">
                {currentStage.name}
              </h4>
              <p className="mt-1 text-xs leading-5 text-[#63705e]">
                {currentStage.detail}
              </p>
            </div>
          </div>
          <div className="mt-5">
            <ProgressMeter
              label={
                townComplete ? 'Town complete' : `Building ${currentStage.name}`
              }
              value={stageProgress}
              color={biome.accent}
              valueText={
                townComplete
                  ? 'Mastered'
                  : currentStage.workRequired
                    ? `${settlement.progress}/${currentStage.workRequired} work`
                    : 'Ready'
              }
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => onTabChange('build')}
              className={`${TOUCH_BUTTON} px-4`}
            >
              <Building2 data-icon="inline-start" aria-hidden="true" />
              Visit build yard
            </Button>
            {stageReady && onUpgradeProject ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => onUpgradeProject(selectedBiome)}
                className={`${TOUCH_BUTTON} border-[#9dad91] bg-white px-4`}
              >
                <Sparkles data-icon="inline-start" aria-hidden="true" />
                {followingStage ? 'Raise next chapter' : 'Finish the town'}
              </Button>
            ) : null}
          </div>
        </article>

        <article className="min-w-0 overflow-hidden rounded-2xl border border-[#8578a8] bg-[#2d2942] p-5 text-white shadow-lg sm:p-6">
          {event ? (
            <>
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-xl"
                  aria-hidden="true"
                >
                  {event.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ded5ff]">
                    {event.kind === 'festival'
                      ? 'Town festival'
                      : 'World event'}
                  </p>
                  <h4 className="mt-1 text-balance text-lg font-semibold">
                    {event.title}
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-white/70">
                    {event.detail}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-4 text-[10px]">
                <span className="flex min-w-0 items-center gap-1.5 text-white/70">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {formatEventWindow(event.startsAt, event.endsAt)}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-[#f4dc87]">
                  {BIOME_BY_ID[event.biome].icon}{' '}
                  {BIOME_BY_ID[event.biome].name}
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white/75">
                  {eventRewardResource?.icon} +{event.reward.amount}{' '}
                  {eventRewardResource?.label ?? event.reward.resource}
                </span>
              </div>
            </>
          ) : (
            <div className="grid min-h-40 place-items-center text-center">
              <div>
                <Sparkles
                  className="mx-auto size-6 text-[#d7cbff]"
                  aria-hidden="true"
                />
                <h4 className="mt-3 text-sm font-semibold">
                  A quiet week in town
                </h4>
                <p className="mt-1 max-w-xs text-xs leading-5 text-white/65">
                  The notice board will glow when the next festival arrives.
                </p>
              </div>
            </div>
          )}
        </article>
      </div>

      <div>
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h4 className="text-sm font-semibold">Town stores</h4>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Earned by focused sessions and quest rewards.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => onTabChange('build')}
            className="min-h-11 rounded-xl px-3 text-xs"
          >
            Use in build yard
          </Button>
        </div>
        <ResourceShelf resources={state.resources} compact />
      </div>
    </div>
  );

  const renderBuild = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Build Yard"
        title={`${town.name}, Piece by Piece`}
        description={`Every focused session adds work to ${biome.name}. Completed chapters unlock individual structures, rooms, paths, and resident routines.`}
      />

      <ResourceShelf resources={state.resources} compact />

      <article className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="grid size-12 shrink-0 place-items-center rounded-2xl bg-muted text-primary"
              aria-hidden="true"
            >
              <Building2 className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                {townComplete
                  ? `All ${town.stages.length} chapters complete`
                  : `Active chapter ${currentStageIndex + 1}`}
              </p>
              <h4 className="mt-1 text-balance text-xl font-semibold tracking-[-0.03em]">
                {currentStage.name}
              </h4>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
                {currentStage.detail}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-muted px-3 py-1.5 text-[10px] font-bold tabular-nums text-muted-foreground">
            {settlement.sessions} sessions · {settlement.minutes} min
          </span>
        </div>
        <div className="mt-5">
          <ProgressMeter
            label={
              townComplete
                ? 'All chapters raised'
                : `Building ${currentStage.name}`
            }
            value={stageProgress}
            color={biome.accent}
            valueText={
              townComplete
                ? 'Complete'
                : currentStage.workRequired
                  ? `${settlement.progress}/${currentStage.workRequired}`
                  : 'Ready'
            }
          />
        </div>
        {currentStage.unlocks.length ? (
          <div className="mt-5 rounded-xl bg-muted/55 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              This chapter adds
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {currentStage.unlocks.map((unlock) => (
                <li
                  key={unlock}
                  className="flex min-w-0 items-start gap-2 text-xs leading-5"
                >
                  <CheckCircle2
                    className="mt-0.5 size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>{unlock}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {stageReady && onUpgradeProject ? (
          <Button
            type="button"
            onClick={() => onUpgradeProject(selectedBiome)}
            className={`${TOUCH_BUTTON} mt-5 w-full sm:w-auto sm:px-5`}
          >
            <Sparkles data-icon="inline-start" aria-hidden="true" />
            Complete {currentStage.name}
            {followingStage ? ` and reveal ${followingStage.name}` : ''}
          </Button>
        ) : (
          <p className="mt-5 rounded-xl border border-dashed border-border px-4 py-3 text-xs leading-5 text-muted-foreground">
            {!townComplete
              ? 'Finish focus sessions in this biome. Pip will deliver and place each new part as work accumulates.'
              : `${town.name} has reached its final authored chapter. Future sessions still grow ecology, bonds, and the chronicle.`}
          </p>
        )}
      </article>

      <ol className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {town.stages.map((stage, index) => {
          const complete = index < settlement.stage;
          const active = !townComplete && index === settlement.stage;
          const locked = index > settlement.stage;
          return (
            <li
              key={stage.id}
              className={`min-w-0 rounded-2xl border p-4 ${
                active
                  ? 'border-primary bg-primary/6 shadow-sm'
                  : complete
                    ? 'border-[#a8b99f] bg-[#eef4e9]'
                    : 'border-border bg-card'
              }`}
            >
              <div className="flex min-w-0 items-start justify-between gap-3">
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                    complete
                      ? 'bg-[#607c56] text-white'
                      : active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                  }`}
                  aria-hidden="true"
                >
                  {complete ? (
                    <Check className="size-4" />
                  ) : locked ? (
                    <LockKeyhole className="size-4" />
                  ) : (
                    <Hammer className="size-4" />
                  )}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  Chapter {index + 1}
                </span>
              </div>
              <h4 className="mt-3 text-sm font-semibold">{stage.name}</h4>
              <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                {stage.detail}
              </p>
              <p className="mt-3 text-[10px] font-semibold text-primary">
                {complete
                  ? 'Built and inhabited'
                  : active
                    ? `${settlement.progress}/${stage.workRequired} work placed`
                    : `${stage.workRequired} work required`}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );

  const renderQuests = () => {
    const finishedId = `town-show-finished-${instanceId}`;
    const taskStatusId = `town-task-status-${instanceId}`;
    return (
      <div className="space-y-6">
        <SectionHeading
          eyebrow="Session Quest Board"
          title="Give Today’s Focus a Place in the Story"
          description="Name the task you are actually doing, pin one local quest, and the next completed focus session will move both your work and the town forward."
          action={
            <label
              htmlFor={finishedId}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-3 text-[10px] font-semibold text-muted-foreground"
            >
              Show claimed
              <Switch
                id={finishedId}
                checked={showFinishedQuests}
                onCheckedChange={setShowFinishedQuests}
                aria-label="Show claimed quests"
              />
            </label>
          }
        />

        <article className="min-w-0 rounded-2xl border border-[#9dad91] bg-[#eef4e9] p-4 sm:p-5">
          <label
            htmlFor={`town-task-${instanceId}`}
            className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5f7456]"
          >
            What are you focusing on?
          </label>
          <div className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row">
            <Input
              id={`town-task-${instanceId}`}
              name="focus-task"
              autoComplete="off"
              value={focusTask}
              maxLength={100}
              onChange={(event) => onFocusTaskChange(event.currentTarget.value)}
              disabled={focusTaskDisabled}
              aria-describedby={taskStatusId}
              placeholder="Example: Draft the history essay introduction…"
              className="min-h-11 flex-1 rounded-xl border-[#a8b99f] bg-white px-3"
            />
            <div
              id={taskStatusId}
              className="flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-white/70 px-4 text-[10px] font-semibold text-[#64745f] sm:justify-start"
              aria-live="polite"
            >
              {focusTaskDisabled
                ? 'Pause the timer to rename this session'
                : focusTask.trim()
                  ? 'Ready for the next session'
                  : 'Add a title when ready'}
            </div>
          </div>
        </article>

        {visibleQuests.length ? (
          <div className="grid min-w-0 gap-3 lg:grid-cols-2">
            {visibleQuests.map((quest) => {
              const questState = getTownQuestState(state, quest.id);
              const questBiome = BIOME_BY_ID[quest.biome];
              const questSettlement = getTownSettlementState(
                state,
                quest.biome,
              );
              const unlocked = questSettlement.stage >= quest.unlockStage;
              const complete = questState.progress >= quest.target;
              const resident = quest.residentId
                ? ALL_TOWN_RESIDENTS.find(
                    (candidate) => candidate.id === quest.residentId,
                  )
                : null;
              return (
                <article
                  key={quest.id}
                  className={`min-w-0 rounded-2xl border p-4 shadow-sm sm:p-5 ${
                    questState.claimed
                      ? 'border-[#a8b99f] bg-[#eef4e9]'
                      : questState.pinned
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card'
                  }`}
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-base"
                        aria-hidden="true"
                      >
                        {questBiome.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                          {quest.kind} · {questBiome.name}
                        </p>
                        <h4 className="mt-1 text-balance text-sm font-semibold">
                          {quest.title}
                        </h4>
                      </div>
                    </div>
                    {questState.claimed ? (
                      <span className="shrink-0 rounded-full bg-[#dce8d7] px-2.5 py-1 text-[10px] font-bold text-[#40593a]">
                        Claimed
                      </span>
                    ) : questState.pinned ? (
                      <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-primary-foreground">
                        Pinned
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    {unlocked
                      ? quest.detail
                      : `Reach town chapter ${quest.unlockStage + 1} to reveal this request.`}
                  </p>
                  {resident && unlocked ? (
                    <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
                      <MessageCircle className="size-3.5" aria-hidden="true" />
                      Requested by {resident.name}
                    </p>
                  ) : null}
                  <div className="mt-4">
                    <ProgressMeter
                      label="Quest progress"
                      value={(questState.progress / quest.target) * 100}
                      color={questBiome.accent}
                      valueText={`${Math.min(questState.progress, quest.target)}/${quest.target}`}
                    />
                  </div>
                  <div className="mt-4 flex min-w-0 flex-col gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant={questState.pinned ? 'secondary' : 'outline'}
                      disabled={!unlocked || questState.claimed}
                      onClick={() =>
                        onPinQuest(questState.pinned ? null : quest.id)
                      }
                      aria-pressed={questState.pinned}
                      className={`${TOUCH_BUTTON} min-w-0 flex-1 px-3`}
                    >
                      {questState.pinned ? (
                        <PinOff data-icon="inline-start" aria-hidden="true" />
                      ) : (
                        <Pin data-icon="inline-start" aria-hidden="true" />
                      )}
                      {questState.pinned ? 'Unpin quest' : 'Pin for session'}
                    </Button>
                    <Button
                      type="button"
                      disabled={!unlocked || !complete || questState.claimed}
                      onClick={() => onClaimQuest(quest.id)}
                      className={`${TOUCH_BUTTON} min-w-0 flex-1 px-3`}
                    >
                      <Gift data-icon="inline-start" aria-hidden="true" />
                      {questState.claimed
                        ? 'Reward claimed'
                        : complete
                          ? 'Claim reward'
                          : 'Still in progress'}
                    </Button>
                  </div>
                  <div
                    className="mt-3 flex flex-wrap gap-1.5"
                    aria-label="Quest rewards"
                  >
                    {quest.reward.map((reward) => {
                      const resource = TOWN_RESOURCES.find(
                        (candidate) => candidate.id === reward.resource,
                      );
                      return (
                        <span
                          key={reward.resource}
                          className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
                        >
                          {resource?.icon} +{reward.amount}{' '}
                          {resource?.label ?? reward.resource}
                        </span>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-border bg-muted/30 p-6 text-center">
            <div>
              <CheckCircle2
                className="mx-auto size-7 text-primary"
                aria-hidden="true"
              />
              <h4 className="mt-3 text-sm font-semibold">Board cleared</h4>
              <p className="mt-1 text-xs text-muted-foreground">
                All visible rewards are claimed. Show claimed quests to revisit
                the town’s completed stories.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderResidents = () => (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Neighbors"
        title={`The People of ${town.name}`}
        description="Residents move into specific homes, keep local routines, remember your help, and reveal new conversations as your bond grows."
      />

      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        {townResidents.map((resident) => {
          const unlocked = settlement.stage >= resident.unlockStage;
          const bond = getResidentBondState(state, resident.id);
          const tier = bondTier(bond.xp);
          const tierProgress =
            ((bond.xp - tier.floor) / Math.max(1, tier.ceiling - tier.floor)) *
            100;
          const lowestNeed = [
            {
              label: 'Help tend young plants',
              value: ecology.flora,
              icon: Sprout,
            },
            {
              label: 'Check the wildlife paths',
              value: ecology.fauna,
              icon: Trees,
            },
            {
              label: 'Share a quiet town walk',
              value: ecology.harmony,
              icon: Heart,
            },
          ].sort((left, right) => left.value - right.value)[0];
          const NeedIcon = lowestNeed.icon;
          return (
            <article
              key={resident.id}
              className={`min-w-0 rounded-2xl border p-4 shadow-sm sm:p-5 ${
                resident.id === nearbyResidentId
                  ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                  : unlocked
                    ? 'border-border bg-card'
                    : 'border-border bg-muted/35'
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-2xl text-xl ${
                    unlocked
                      ? 'bg-muted'
                      : 'bg-background text-muted-foreground'
                  }`}
                  aria-hidden="true"
                >
                  {unlocked ? (
                    resident.icon
                  ) : (
                    <LockKeyhole className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-base font-semibold">
                        {unlocked ? resident.name : 'Future neighbor'}
                      </h4>
                      <p className="truncate text-[10px] font-semibold text-primary">
                        {unlocked
                          ? resident.role
                          : `Arrives in chapter ${resident.unlockStage + 1}`}
                      </p>
                    </div>
                    {unlocked ? (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          resident.id === nearbyResidentId
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {resident.id === nearbyResidentId
                          ? 'Nearby now'
                          : `Bond ${tier.level} · ${tier.name}`}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {unlocked
                      ? resident.detail
                      : 'Keep building this district to discover who makes this home their own.'}
                  </p>
                </div>
              </div>
              {unlocked ? (
                <>
                  <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2">
                    <div className="min-w-0 rounded-xl bg-muted/55 p-3">
                      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        <Home className="size-3.5" aria-hidden="true" /> Home
                      </p>
                      <p className="mt-1 truncate text-xs font-semibold">
                        {resident.home}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl bg-muted/55 p-3">
                      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        <NeedIcon className="size-3.5" aria-hidden="true" />{' '}
                        Today’s need
                      </p>
                      <p className="mt-1 truncate text-xs font-semibold">
                        {lowestNeed.label}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <ProgressMeter
                      label={`${tier.name} bond`}
                      value={tierProgress}
                      color={biome.accent}
                      valueText={`${bond.xp} XP`}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onTalkToResident(resident.id)}
                    className={`${TOUCH_BUTTON} mt-4 w-full px-4`}
                  >
                    <MessageCircle
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    Talk with {resident.name}
                  </Button>
                </>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );

  const renderEcology = () => {
    const ecologyRows = [
      {
        label: 'Flora',
        value: ecology.flora,
        icon: Sprout,
        color: '#668c55',
        detail:
          'Saplings, gardens, moss, seasonal flowers, and regrowth around paths.',
      },
      {
        label: 'Fauna',
        value: ecology.fauna,
        icon: Trees,
        color: '#4d8790',
        detail:
          'Nesting sites, migration routes, pollinators, and shy local creatures.',
      },
      {
        label: 'Harmony',
        value: ecology.harmony,
        icon: Heart,
        color: '#a2667b',
        detail:
          'The balance between settlement growth, resident needs, and the wilds.',
      },
    ] as const;
    return (
      <div className="space-y-6">
        <SectionHeading
          eyebrow="Town Wilds"
          title={`${biome.name} Is Growing Between Sessions`}
          description="Ecology changes gradually alongside construction. A thriving town should feel inhabited without erasing the landscape that made it special."
        />

        <div className="grid min-w-0 gap-3 lg:grid-cols-3">
          {ecologyRows.map((row) => {
            const Icon = row.icon;
            const percentage = clampPercent(row.value);
            return (
              <article
                key={row.label}
                className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-sm"
              >
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted"
                    style={{ color: row.color }}
                    aria-hidden="true"
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="text-2xl font-semibold tabular-nums tracking-[-0.04em]">
                    {percentage}%
                  </span>
                </div>
                <h4 className="mt-4 text-sm font-semibold">{row.label}</h4>
                <p className="mt-1 min-h-10 text-[10px] leading-4 text-muted-foreground">
                  {row.detail}
                </p>
                <div className="mt-4">
                  <ProgressMeter
                    label={`${row.label} health`}
                    value={percentage}
                    color={row.color}
                  />
                </div>
              </article>
            );
          })}
        </div>

        <article className="min-w-0 overflow-hidden rounded-2xl border border-[#9dad91] bg-[#eef4e9] p-5 sm:p-6">
          <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#4d6544]">
                Next ecological response
              </p>
              <h4 className="mt-1 text-balance text-xl font-semibold tracking-[-0.03em] text-[#31402e]">
                {harmony >= 75
                  ? 'The district is becoming a sanctuary'
                  : harmony >= 45
                    ? 'Wild paths are reconnecting'
                    : 'The young habitat needs patient care'}
              </h4>
              <p className="mt-2 text-xs leading-5 text-[#63705e]">
                {harmony >= 75
                  ? 'Rare visitors may now appear during matching weather and time-of-day windows.'
                  : 'More completed sessions here will add planting, nesting, and water-restoration moments between construction beats.'}
              </p>
            </div>
            <div
              className="grid grid-cols-3 gap-2"
              aria-label="Ecology summary"
            >
              {ecologyRows.map((row) => (
                <div
                  key={row.label}
                  className="min-w-0 rounded-xl bg-white/75 p-3 text-center"
                >
                  <span className="block text-lg font-semibold tabular-nums text-[#344332]">
                    {clampPercent(row.value)}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] font-bold uppercase tracking-[0.08em] text-[#4f604b]">
                    {row.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>
      </div>
    );
  };

  const renderChronicle = () => {
    const entries = [...state.chronicle].sort(
      (left, right) =>
        new Date(right.at).getTime() - new Date(left.at).getTime(),
    );
    return (
      <div className="space-y-6">
        <SectionHeading
          eyebrow="Town Chronicle"
          title="Every Focus Session Leaves a Footprint"
          description="A dated history of buildings raised, relationships formed, quests completed, and ecological changes across the connected world."
        />

        {entries.length ? (
          <ol className="relative min-w-0 space-y-3 before:absolute before:bottom-6 before:left-[19px] before:top-6 before:w-px before:bg-border sm:before:left-[23px]">
            {entries.map((entry) => {
              const entryBiome = BIOME_BY_ID[entry.biome];
              return (
                <li
                  key={entry.id}
                  className="relative flex min-w-0 gap-3 sm:gap-4"
                >
                  <span
                    className="relative z-10 grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-background text-base shadow-sm sm:size-12 sm:rounded-2xl"
                    aria-hidden="true"
                  >
                    {entryBiome.icon}
                  </span>
                  <article className="min-w-0 flex-1 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                          {entry.kind} · {entryBiome.name}
                        </p>
                        <h4 className="mt-1 text-balance text-sm font-semibold sm:text-base">
                          {entry.title}
                        </h4>
                      </div>
                      <time
                        dateTime={entry.at}
                        className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
                      >
                        {formatChronicleTime(entry.at)}
                      </time>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {entry.detail}
                    </p>
                  </article>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="grid min-h-64 place-items-center rounded-2xl border border-dashed border-border bg-muted/30 p-6 text-center">
            <div>
              <ScrollText
                className="mx-auto size-8 text-primary"
                aria-hidden="true"
              />
              <h4 className="mt-3 text-base font-semibold">
                The first page is waiting
              </h4>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                Complete a focus session in any biome. The town scribe will
                record what Pip built and who noticed.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderPanel = () => {
    if (activeTab === 'overview') return renderOverview();
    if (activeTab === 'build') return renderBuild();
    if (activeTab === 'quests') return renderQuests();
    if (activeTab === 'residents') return renderResidents();
    if (activeTab === 'ecology') return renderEcology();
    return renderChronicle();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="h-[min(96dvh,920px)] max-h-[96dvh] min-w-0 max-w-[1180px] grid-rows-[auto_auto_minmax(0,1fr)] gap-0 overflow-hidden overscroll-contain rounded-[26px] p-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] sm:max-w-[1180px]"
      >
        <DialogHeader className="relative min-w-0 overflow-hidden border-b border-white/10 bg-[#263b31] px-5 py-5 pr-16 text-[#f8f4e8] sm:px-6 sm:py-6 sm:pr-20">
          <div
            className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full border border-white/8 bg-white/4"
            aria-hidden="true"
          />
          <p className="relative text-[10px] font-bold uppercase tracking-[0.2em] text-[#bfd1ad]">
            Living Town
          </p>
          <DialogTitle className="relative text-balance text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">
            {biome.icon} {town.name}
          </DialogTitle>
          <DialogDescription className="relative max-w-3xl text-pretty text-xs leading-5 text-[#c8d4c5] sm:text-sm">
            Build one chapter at a time, follow resident stories, restore the
            wilds, and turn real focus sessions into a town worth revisiting.
          </DialogDescription>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className="absolute right-3 top-3 size-11 rounded-xl text-white hover:bg-white/12 hover:text-white sm:right-5 sm:top-5"
                aria-label="Close Living Town"
                title="Close Living Town"
              />
            }
          >
            <X aria-hidden="true" />
          </DialogClose>
        </DialogHeader>

        <nav
          className="min-w-0 border-b border-border bg-[#f1f4ec] p-2"
          aria-label="Living Town sections"
        >
          <div
            className="grid min-w-0 grid-cols-3 gap-1.5 sm:grid-cols-6"
            role="tablist"
            aria-label="Living Town sections"
          >
            {TOWN_TABS.map((tab, index) => {
              const selected = activeTab === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  id={`living-town-nav-${instanceId}-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`living-town-panel-${instanceId}`}
                  onClick={() => onTabChange(tab.id)}
                  onKeyDown={(event) => moveTabFocus(event, index)}
                  tabIndex={selected ? 0 : -1}
                  className={`${NATIVE_CONTROL} flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 text-[10px] font-semibold ${
                    selected
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-transparent text-muted-foreground hover:border-border hover:bg-card hover:text-foreground'
                  }`}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate sm:hidden">{tab.compactLabel}</span>
                  <span className="hidden truncate sm:block">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <section
          id={`living-town-panel-${instanceId}`}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`living-town-nav-${instanceId}-${activeTab}`}
          className="min-h-0 min-w-0 max-w-full overflow-x-hidden overflow-y-auto overscroll-contain bg-background p-4 sm:p-6 lg:p-7"
        >
          {renderPanel()}
        </section>
      </DialogContent>
    </Dialog>
  );
}

export default LivingTownPanel;
