'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarRange,
  ChevronRight,
  Download,
  Search,
  SlidersHorizontal,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  BIOME_ATLAS,
  BIOME_BY_ID,
  type BiomeId,
} from '@/components/world-config';
import {
  buildFocusChart,
  DEFAULT_FOCUS_GOALS,
  filterFocusHistory,
  focusHistoryCsv,
  isBiomeFilter,
  normalizeFocusGoals,
  summarizeFocusRange,
  type FocusActivityDay,
  type FocusGoals,
  type FocusHistorySession,
  type FocusRange,
} from '@/components/progress-insights';

type BiomeRecord = { details: number; minutes: number; sessions: number };

export type ProgressObservatoryProps = {
  accountKey: string;
  activity: FocusActivityDay[];
  biomeRecords: Record<BiomeId, BiomeRecord>;
  currentDayKey: string;
  longestStreak: number;
  recent: FocusHistorySession[];
  todayMinutes: number;
  weekMinutes: number;
};

const RANGE_OPTIONS: Array<{ label: string; value: FocusRange }> = [
  { label: '7 days', value: 7 },
  { label: '30 days', value: 30 },
  { label: '1 year', value: 365 },
];

function stableKey(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (Math.imul(hash, 31) + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash).toString(36);
}

function downloadText(filename: string, type: string, contents: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function percent(value: number, goal: number) {
  if (goal <= 0) return 0;
  return Math.min(100, Math.round((value / goal) * 100));
}

function formatDayKey(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function GoalMeter({
  icon: Icon,
  label,
  value,
  goal,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  goal: number;
}) {
  const progress = percent(value, goal);
  return (
    <div className="border border-border bg-muted/35 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="grid size-8 place-items-center bg-card text-primary">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="text-xs font-semibold tabular-nums">
          {Math.min(value, goal)} / {goal}m
        </span>
      </div>
      <p className="mt-3 text-xs font-semibold">{label}</p>
      <div className="mt-2 h-1.5 overflow-hidden bg-card" aria-hidden="true">
        <div
          className="h-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {progress >= 100
          ? 'Complete — the town noticed.'
          : `${Math.max(0, goal - value)} minutes to go`}
      </p>
    </div>
  );
}

export function ProgressObservatory({
  accountKey,
  activity,
  biomeRecords,
  currentDayKey,
  longestStreak,
  recent,
  todayMinutes,
  weekMinutes,
}: ProgressObservatoryProps) {
  const instanceId = useId().replaceAll(':', '');
  const observatoryId = `focus-observatory-${instanceId}`;
  const observatoryHeadingId = `${observatoryId}-heading`;
  const settingsId = `${observatoryId}-settings`;
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [range, setRange] = useState<FocusRange>(30);
  const [biome, setBiome] = useState<BiomeId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [goals, setGoals] = useState<FocusGoals>(DEFAULT_FOCUS_GOALS);
  const [goalsHydrated, setGoalsHydrated] = useState(false);
  const storageKey = `moss-minutes-focus-goals-v1:${stableKey(accountKey)}`;

  useEffect(() => {
    let savedGoals = DEFAULT_FOCUS_GOALS;
    try {
      const saved = window.localStorage.getItem(storageKey);
      savedGoals = normalizeFocusGoals(saved ? JSON.parse(saved) : null);
    } catch {
      savedGoals = DEFAULT_FOCUS_GOALS;
    }
    const timer = window.setTimeout(() => {
      setGoals(savedGoals);
      setGoalsHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    if (!goalsHydrated) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(goals));
    } catch {
      // Goal persistence is a convenience; the timer remains usable without it.
    }
  }, [goals, goalsHydrated, storageKey]);

  const summary = useMemo(
    () => summarizeFocusRange(activity, range, currentDayKey),
    [activity, currentDayKey, range],
  );
  const chart = useMemo(
    () => buildFocusChart(activity, range, currentDayKey),
    [activity, currentDayKey, range],
  );
  const chartMax = Math.max(1, ...chart.map(({ minutes }) => minutes));
  const matchingHistory = useMemo(
    () => filterFocusHistory(recent, { biome, query }),
    [biome, query, recent],
  );
  const longestSession = recent.reduce<FocusHistorySession | null>(
    (best, session) =>
      !best || session.focus_minutes > best.focus_minutes ? session : best,
    null,
  );
  const bestYearDay = activity.reduce<FocusActivityDay | null>(
    (best, day) => (!best || day.minutes > best.minutes ? day : best),
    null,
  );
  const leadingBiomeCandidate = BIOME_ATLAS.reduce<
    (typeof BIOME_ATLAS)[number] | null
  >(
    (best, candidate) =>
      !best ||
      biomeRecords[candidate.id].minutes > biomeRecords[best.id].minutes
        ? candidate
        : best,
    null,
  );
  const leadingBiome =
    leadingBiomeCandidate && biomeRecords[leadingBiomeCandidate.id].minutes > 0
      ? leadingBiomeCandidate
      : null;
  const trendPercent = summary.trendPercent ?? 0;
  const hasComparablePreviousPeriod =
    range !== 365 && summary.trendPercent !== null;
  const isNewBaseline =
    range !== 365 && summary.previousMinutes === 0 && summary.minutes > 0;
  const trendLabel = hasComparablePreviousPeriod
    ? trendPercent === 0
      ? 'Even with the previous period'
      : `${Math.abs(trendPercent)}% ${trendPercent > 0 ? 'more' : 'less'} than the previous period`
    : isNewBaseline
      ? 'New activity with no earlier baseline yet'
      : range === 365
        ? 'Your rolling 365-day baseline'
        : 'No activity in this or the previous period';

  const exportCsv = () => {
    downloadText(
      `moss-minutes-sessions-${currentDayKey}.csv`,
      'text/csv;charset=utf-8',
      focusHistoryCsv(matchingHistory),
    );
  };

  const exportYearbook = () => {
    downloadText(
      `moss-minutes-yearbook-${currentDayKey}.json`,
      'application/json;charset=utf-8',
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          goals,
          activity,
          biomes: biomeRecords,
          sessions: recent,
        },
        null,
        2,
      ),
    );
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={observatoryId}
        className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-4 border border-border bg-card px-4 py-2.5 text-left outline-none transition-colors hover:border-primary/35 hover:bg-muted/45 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="flex min-w-0 items-center gap-3">
          <BarChart3
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="block text-xs font-semibold">
              Focus Observatory
            </span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {todayMinutes}/{goals.dailyMinutes}m today · {weekMinutes}/
              {goals.weeklyMinutes}m this week · trends &amp; export
            </span>
          </span>
        </span>
        <ChevronRight
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <section
          id={observatoryId}
          aria-labelledby={observatoryHeadingId}
          className="mt-3 min-w-0 overflow-x-hidden border border-border bg-card"
        >
          <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                Focus Observatory
              </p>
              <h3
                id={observatoryHeadingId}
                className="mt-1 text-balance text-xl font-semibold tracking-[-0.035em]"
              >
                See the rhythm behind the landscape
              </h3>
              <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
                Goals stay on this device. Your activity, districts, and session
                history remain part of the yearbook.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={range === option.value}
                  onClick={() => setRange(option.value)}
                  className={`min-h-11 touch-manipulation border px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${range === option.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-px bg-border sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Focused minutes', value: summary.minutes, suffix: 'm' },
              { label: 'Sessions', value: summary.sessions, suffix: '' },
              { label: 'Active days', value: summary.activeDays, suffix: '' },
              {
                label: 'Average session',
                value: summary.averageMinutesPerSession,
                suffix: 'm',
              },
            ].map((stat) => (
              <div key={stat.label} className="bg-card p-4 sm:p-5">
                <p className="text-2xl font-semibold tracking-[-0.05em] tabular-nums">
                  {stat.value}
                  {stat.suffix}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,.65fr)]">
            <article className="min-w-0 border border-border bg-muted/25 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold">Activity contour</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {trendLabel}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold tabular-nums ${hasComparablePreviousPeriod && trendPercent > 0 ? 'text-primary' : hasComparablePreviousPeriod && trendPercent < 0 ? 'text-[#9a5e3d]' : 'text-muted-foreground'}`}
                >
                  {hasComparablePreviousPeriod ? (
                    <>
                      {trendPercent > 0 ? '+' : ''}
                      {trendPercent}%
                    </>
                  ) : isNewBaseline ? (
                    'New baseline'
                  ) : (
                    'Baseline'
                  )}
                </span>
              </div>
              <div
                className="mt-5 flex h-36 items-end gap-1.5"
                aria-hidden="true"
              >
                {chart.map((point) => (
                  <div
                    key={point.endDateKey}
                    className="group relative flex h-full min-w-0 flex-1 items-end"
                    title={`${point.label}: ${point.minutes} minutes across ${point.sessions} sessions`}
                  >
                    <span
                      className={`block w-full bg-primary/80 transition-[height,background-color] group-hover:bg-primary motion-reduce:transition-none ${point.minutes > 0 ? 'min-h-1' : 'h-px bg-border'}`}
                      style={{
                        height:
                          point.minutes > 0
                            ? `${(point.minutes / chartMax) * 100}%`
                            : '1px',
                      }}
                    />
                  </div>
                ))}
              </div>
              <ul className="sr-only" aria-label="Focused minutes by period">
                {chart.map((point) => (
                  <li key={point.endDateKey}>
                    {point.label}: {point.minutes} minutes across{' '}
                    {point.sessions} sessions
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
                <span>{chart[0]?.label}</span>
                <span>{chart.at(-1)?.label}</span>
              </div>
            </article>

            <article className="min-w-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold">Your targets</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Adjustable, gentle, and private
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen((value) => !value)}
                  aria-expanded={settingsOpen}
                  aria-controls={settingsId}
                  className="grid size-11 touch-manipulation place-items-center border border-border bg-background text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label="Adjust focus goals"
                  title="Adjust focus goals"
                >
                  <SlidersHorizontal className="size-4" aria-hidden="true" />
                </button>
              </div>
              {settingsOpen && (
                <div
                  id={settingsId}
                  className="mt-3 grid gap-3 border border-border bg-muted/35 p-3 sm:grid-cols-2"
                >
                  <label className="text-xs font-semibold">
                    Daily minutes
                    <input
                      type="number"
                      name="daily-focus-minutes"
                      autoComplete="off"
                      inputMode="numeric"
                      min={5}
                      max={360}
                      step={5}
                      value={goals.dailyMinutes}
                      onChange={(event) =>
                        setGoals((current) =>
                          normalizeFocusGoals({
                            ...current,
                            dailyMinutes: event.target.value,
                          }),
                        )
                      }
                      className="mt-1 h-11 w-full border border-input bg-background px-3 text-sm tabular-nums outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                  </label>
                  <label className="text-xs font-semibold">
                    Weekly minutes
                    <input
                      type="number"
                      name="weekly-focus-minutes"
                      autoComplete="off"
                      inputMode="numeric"
                      min={25}
                      max={2520}
                      step={25}
                      value={goals.weeklyMinutes}
                      onChange={(event) =>
                        setGoals((current) =>
                          normalizeFocusGoals({
                            ...current,
                            weeklyMinutes: event.target.value,
                          }),
                        )
                      }
                      className="mt-1 h-11 w-full border border-input bg-background px-3 text-sm tabular-nums outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                  </label>
                </div>
              )}
              <div className="mt-3 grid gap-2">
                <GoalMeter
                  icon={Target}
                  label="Today’s expedition"
                  value={todayMinutes}
                  goal={goals.dailyMinutes}
                />
                <GoalMeter
                  icon={CalendarRange}
                  label="This week’s expedition"
                  value={weekMinutes}
                  goal={goals.weeklyMinutes}
                />
              </div>
            </article>
          </div>

          <div className="border-t border-border p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Trophy className="size-4 text-[#b78321]" aria-hidden="true" />
              <h4 className="text-xs font-semibold">Personal records</h4>
            </div>
            <div className="mt-3 grid gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Longest streak',
                  value: `${longestStreak} days`,
                  note: 'best return rhythm',
                },
                {
                  label: 'Longest of latest 60',
                  value: longestSession
                    ? `${longestSession.focus_minutes}m`
                    : '—',
                  note: longestSession?.task_title || 'waiting for a session',
                },
                {
                  label: 'Deepest day',
                  value: bestYearDay ? `${bestYearDay.minutes}m` : '—',
                  note: bestYearDay
                    ? formatDayKey(bestYearDay.date_key)
                    : 'waiting for a session',
                },
                {
                  label: 'Most-grown district',
                  value: leadingBiome
                    ? `${biomeRecords[leadingBiome.id].minutes}m`
                    : '—',
                  note: leadingBiome?.name ?? 'waiting for a session',
                },
              ].map((record) => (
                <div key={record.label} className="min-w-0 bg-card p-4">
                  <p className="text-lg font-semibold tracking-[-0.03em] tabular-nums">
                    {record.value}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold">
                    {record.label}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                    {record.note}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-border p-5 sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-xs font-semibold">Search the town memory</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Filter the saved history by intention, result, date, or
                  district.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={exportCsv}
                >
                  <Download data-icon="inline-start" aria-hidden="true" /> CSV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={exportYearbook}
                >
                  <Download data-icon="inline-start" aria-hidden="true" />
                  Yearbook JSON
                </Button>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
              <label className="relative block">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="sr-only">Search session history</span>
                <input
                  type="search"
                  name="focus-history-search"
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search intentions or town results…"
                  className="h-11 w-full border border-input bg-background pl-10 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30"
                />
              </label>
              <label>
                <span className="sr-only">
                  Filter session history by district
                </span>
                <select
                  name="focus-history-biome"
                  value={biome}
                  onChange={(event) => {
                    if (isBiomeFilter(event.target.value))
                      setBiome(event.target.value);
                  }}
                  className="h-11 w-full border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  <option value="all">Every district</option>
                  {BIOME_ATLAS.map((district) => (
                    <option key={district.id} value={district.id}>
                      {district.icon} {district.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-3 text-[11px] font-semibold text-muted-foreground">
              {matchingHistory.length} of {recent.length} saved sessions match
            </p>
            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {matchingHistory.length === 0 ? (
                <div className="border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground md:col-span-2 xl:col-span-3">
                  No saved sessions match this view yet.
                </div>
              ) : (
                matchingHistory.slice(0, 12).map((session) => (
                  <article
                    key={session.id}
                    className="min-w-0 border border-border bg-muted/30 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-xs font-semibold">
                        {BIOME_BY_ID[session.biome].icon}{' '}
                        {session.task_title || BIOME_BY_ID[session.biome].name}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                        {session.focus_minutes}m
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[11px] leading-4 text-muted-foreground">
                      {session.town_summary ||
                        `${BIOME_BY_ID[session.biome].name} moved forward.`}
                    </p>
                    <p className="mt-2 text-[10px] font-semibold text-primary">
                      {formatDayKey(session.date_key)} · +{session.xp_earned} XP
                    </p>
                  </article>
                ))
              )}
            </div>
            {matchingHistory.length > 12 && (
              <p className="mt-3 text-[10px] text-muted-foreground">
                Showing the 12 newest matches. Export includes all{' '}
                {matchingHistory.length}.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
