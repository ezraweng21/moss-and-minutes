'use client';

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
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
  Minus,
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
  Volume2,
  VolumeX,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DEFAULT_WORLD_CONFIG, type WorldConfig } from '@/components/world-config';

const InfiniteWorld = lazy(() => import('@/components/infinite-world').then((module) => ({ default: module.InfiniteWorld })));

type BuildJob = {
  label: string;
  action: string;
  done: string;
  icon: string;
  x: number;
  y: number;
};

type InitialUser = {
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
  recent: Array<{ id: string; date_key: string; focus_minutes: number; xp_earned: number; completed_at: string }>;
  award: { xp: number; label: string } | null;
};

type FocusAppProps = {
  authConfigured: boolean;
  initialUser: InitialUser | null;
  signInPath: string;
  signOutPath: string;
};

const JOBS: BuildJob[] = [
  { label: 'Decode the world seed', action: 'Reading the shape hidden in the seed', done: 'The seed revealed the first stretch of living terrain', icon: '🧬', x: 50, y: 50 },
  { label: 'Raise the western ridge', action: 'Winching a mossy ridge into place', done: 'A western ridge now frames the world', icon: '⛰️', x: 50, y: 50 },
  { label: 'Carve the riverbed', action: 'Following the lowest line through the hills', done: 'Water found a path through the terrain', icon: '💧', x: 50, y: 50 },
  { label: 'Shape the eastern meadow', action: 'Smoothing a meadow into the riverbank', done: 'The meadow joined the landscape without a seam', icon: '🌱', x: 50, y: 50 },
  { label: 'Lay the wandering path', action: 'Testing every stepping stone twice', done: 'A winding route connects the new land', icon: '👣', x: 50, y: 50 },
  { label: 'Sink bridge pilings', action: 'Setting four stubborn timber posts', done: 'The creek has four bridge foundations', icon: '🪵', x: 50, y: 50 },
  { label: 'Build the arched bridge', action: 'Bending the planks over the water', done: 'A bowed footbridge crosses the creek', icon: '🔨', x: 50, y: 50 },
  { label: 'Set the cottage stone', action: 'Leveling the smallest foundation', done: 'The cottage has a stone footprint', icon: '🪨', x: 50, y: 50 },
  { label: 'Raise the cottage walls', action: 'Lifting cream plaster walls into place', done: 'Four snug walls appeared on the hill', icon: '🧱', x: 50, y: 50 },
  { label: 'Fold the red roof', action: 'Balancing two very steep roof halves', done: 'A red roof now shelters the cottage', icon: '🏠', x: 50, y: 50 },
  { label: 'Fit windows and chimney', action: 'Checking the blue glass for fingerprints', done: 'Windows, door, mailbox, and chimney arrived', icon: '🪟', x: 50, y: 50 },
  { label: 'Grow the pine grove', action: 'Planting each tall tree at the right altitude', done: 'The pines took root one by one across the ridge', icon: '🌲', x: 50, y: 50 },
  { label: 'Grow the distant groves', action: 'Letting moisture and slope choose every tree', done: 'Seeded groves spread into the streamed horizon', icon: '🌳', x: 50, y: 50 },
  { label: 'Seed the wildflower field', action: 'Planting each tiny stem and bloom in turn', done: 'Wildflowers opened one by one across the sunlit bank', icon: '🌼', x: 50, y: 50 },
  { label: 'Fill the reed pond', action: 'Persuading the reeds to stand upright', done: 'A reed-ringed pond settled into the lowland', icon: '🪷', x: 50, y: 50 },
  { label: 'Raise the windmill tower', action: 'Stacking the white stone drum', done: 'The windmill tower reached the ridge line', icon: '🏗️', x: 50, y: 50 },
  { label: 'Catch the wind', action: 'Giving the blades one careful spin', done: 'The windmill started turning in real time', icon: '🌬️', x: 50, y: 50 },
  { label: 'Set the railway sleepers', action: 'Spacing thirty-one tiny wooden ties', done: 'A rail bed curved along the valley edge', icon: '🛤️', x: 50, y: 50 },
  { label: 'Run the pocket railway', action: 'Sending the red engine on its first loop', done: 'The miniature train began circling the world', icon: '🚂', x: 50, y: 50 },
  { label: 'Build the tiny station', action: 'Adding a roof large enough for three mice', done: 'A pocket station opened beside the track', icon: '🚉', x: 50, y: 50 },
  { label: 'Raise the lookout', action: 'Climbing up with the final platform board', done: 'The lookout can see the generated horizon', icon: '🔭', x: 50, y: 50 },
  { label: 'Light the path', action: 'Switching on twelve warm lanterns', done: 'A golden route glows through the world', icon: '🏮', x: 50, y: 50 },
  { label: 'Hide the oddities', action: 'Pretending not to place a suspicious frog', done: 'Rocks, mushrooms, and six secrets moved in', icon: '🐸', x: 50, y: 50 },
  { label: 'Release the fireflies', action: 'Opening one very sparkly matchbox', done: 'The finished world came alive with light', icon: '✨', x: 50, y: 50 },
];

const SECRETS = [
  { id: 'windmill', label: 'Check the windmill', x: 17, y: 43, emoji: '🌬️', message: 'The windmill insists its name is Millie.' },
  { id: 'train', label: 'Check the train', x: 10, y: 63, emoji: '🚂', message: 'The 4:12 is early. This has never happened before.' },
  { id: 'pond', label: 'Check the pond', x: 25, y: 81, emoji: '🐟', message: 'Two minnows have been racing this whole time.' },
  { id: 'mailbox', label: 'Check the mailbox', x: 57, y: 69, emoji: '💌', message: 'A letter from Future You: “Hey. Nice work.”' },
  { id: 'chimney', label: 'Check the chimney', x: 67, y: 31, emoji: '🍪', message: 'The smoke spells “snack?” for half a second.' },
  { id: 'mushroom', label: 'Check the mushrooms', x: 86, y: 77, emoji: '🐸', message: 'A pocket-sized frog is taking notes. Very official.' },
];

const WORLD_UNLOCKS = [
  { level: 2, icon: '🌼', name: 'Wildflower meadow', detail: '18 flowers, two butterflies, one suspicious snail' },
  { level: 3, icon: '🐝', name: 'Honey hill', detail: 'Painted hives, a bee trail, and jars in the cottage' },
  { level: 4, icon: '🚂', name: 'Pocket railway', detail: 'Working train, tunnel lights, station cat, tiny timetable' },
  { level: 5, icon: '🏮', name: 'Lantern evenings', detail: 'Golden dusk, path lanterns, fireflies, glowing windows' },
  { level: 6, icon: '🌳', name: 'Treehouse district', detail: 'Rope lift, reading nook, acorn post office' },
  { level: 8, icon: '⛵', name: 'Creekside harbor', detail: 'Paper boats, dock, bait shop, resident otter' },
  { level: 10, icon: '❄️', name: 'Four seasons', detail: 'Spring rain, summer picnics, autumn leaves, snow days' },
];

const ACHIEVEMENTS = [
  { icon: '👣', name: 'First Footprint', description: 'Finish your first focus session', test: (profile: DashboardData['profile']) => profile.totalSessions >= 1 },
  { icon: '🫖', name: 'Kettle Regular', description: 'Focus for five total hours', test: (profile: DashboardData['profile']) => profile.totalMinutes >= 300 },
  { icon: '🔥', name: 'Seven Suns', description: 'Hold a seven-day streak', test: (profile: DashboardData['profile']) => profile.streakDays >= 7 },
  { icon: '🏡', name: 'Valley Architect', description: 'Reach level five', test: (profile: DashboardData['profile']) => profile.level >= 5 },
  { icon: '🔎', name: 'Secret Keeper', description: 'Find all six oddities', test: (profile: DashboardData['profile']) => profile.secretsFound.length >= 6 },
  { icon: '✨', name: 'Worldsmith', description: 'Reach level ten', test: (profile: DashboardData['profile']) => profile.level >= 10 },
];

const WORLD_LAB_GROUPS: Array<{
  description: string;
  key: keyof WorldConfig;
  label: string;
  options: Array<{ icon: string; label: string; value: string }>;
}> = [
  {
    key: 'size', label: 'View distance', description: 'How many seamless terrain chunks stream around Pip',
    options: [
      { value: 'valley', label: 'Valley · 5×5 chunks', icon: '🏞️' },
      { value: 'province', label: 'Province · 7×7', icon: '🗺️' },
      { value: 'realm', label: 'Realm · 9×9', icon: '🌍' },
    ],
  },
  {
    key: 'camera', label: 'Camera', description: 'Tabletop composition or a larger explorable view',
    options: [
      { value: 'diorama', label: 'Diorama', icon: '🔎' },
      { value: 'explore', label: 'Explore', icon: '🧭' },
    ],
  },
  {
    key: 'landform', label: 'Landform', description: 'A different height algorithm, not just a color swap',
    options: [
      { value: 'island', label: 'Moss island', icon: '🏝️' },
      { value: 'highlands', label: 'Highlands', icon: '⛰️' },
      { value: 'archipelago', label: 'Archipelago', icon: '🪨' },
      { value: 'riverlands', label: 'Riverlands', icon: '🏞️' },
    ],
  },
  {
    key: 'biome', label: 'Biome', description: 'Terrain, plants, sky, water, fog, and architecture palette',
    options: [
      { value: 'meadow', label: 'Moss meadow', icon: '🌿' },
      { value: 'alpine', label: 'Alpine', icon: '🏔️' },
      { value: 'autumn', label: 'Autumn', icon: '🍂' },
      { value: 'coastal', label: 'Coastal', icon: '🌊' },
      { value: 'moonlit', label: 'Moonlit', icon: '🌙' },
    ],
  },
  {
    key: 'settlement', label: 'Settlement story', description: 'Changes the satellite landmarks across the map',
    options: [
      { value: 'hamlet', label: 'Cottage hamlets', icon: '🏘️' },
      { value: 'railway', label: 'Railway outposts', icon: '🚉' },
      { value: 'sanctuary', label: 'Old sanctuary', icon: '🏛️' },
      { value: 'wilds', label: 'Untamed wilds', icon: '🗿' },
    ],
  },
  {
    key: 'density', label: 'World density', description: 'Controls forests, orchards, flowers, rocks, and ground life',
    options: [
      { value: 'quiet', label: 'Quiet', icon: '🌱' },
      { value: 'lush', label: 'Lush', icon: '🌳' },
      { value: 'untamed', label: 'Untamed', icon: '🌲' },
    ],
  },
  {
    key: 'time', label: 'Time of day', description: 'Rebuilds the sky, sun, fog, reflections, and glow balance',
    options: [
      { value: 'day', label: 'Clear day', icon: '☀️' },
      { value: 'golden', label: 'Golden hour', icon: '🌅' },
      { value: 'twilight', label: 'Twilight', icon: '🌆' },
      { value: 'night', label: 'Night', icon: '🌌' },
    ],
  },
  {
    key: 'weather', label: 'Atmosphere', description: 'A living layer above the terrain',
    options: [
      { value: 'clear', label: 'Clear', icon: '✨' },
      { value: 'fireflies', label: 'Fireflies', icon: '🟡' },
      { value: 'rain', label: 'Rain', icon: '🌧️' },
      { value: 'snow', label: 'Snow', icon: '🌨️' },
    ],
  },
];

const WORLD_COMBINATIONS = WORLD_LAB_GROUPS.reduce((total, group) => total * group.options.length, 1);
const WORLD_STREAM_RADII: Record<WorldConfig['size'], string> = { valley: '5×5', province: '7×7', realm: '9×9' };

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function buildYearDays() {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const first = new Date(today);
  first.setDate(first.getDate() - 364);
  const cells: Array<{ key: string; label: string } | null> = Array.from({ length: first.getDay() }, () => null);
  for (let index = 0; index < 365; index += 1) {
    const day = new Date(first);
    day.setDate(first.getDate() + index);
    cells.push({ key: localDateKey(day), label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function formatTime(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60).toString().padStart(2, '0')}:${(whole % 60).toString().padStart(2, '0')}`;
}

function playChime(complete = false) {
  try {
    const AudioContextClass = window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const notes = complete ? [523.25, 659.25, 783.99, 1046.5] : [659.25];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, context.currentTime + index * 0.12);
      gain.gain.linearRampToValueAtTime(0.08, context.currentTime + index * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + index * 0.12 + 0.55);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + index * 0.12);
      oscillator.stop(context.currentTime + index * 0.12 + 0.6);
    });
    window.setTimeout(() => void context.close(), 1200);
  } catch {
    // Sound is a small bonus; the timer should never depend on it.
  }
}

export default function FocusApp({ authConfigured, initialUser, signInPath, signOutPath }: FocusAppProps) {
  const [duration, setDuration] = useState(25 * 60);
  const [remaining, setRemaining] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [tourMode, setTourMode] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [foundSecrets, setFoundSecrets] = useState<string[]>([]);
  const [secretToast, setSecretToast] = useState<(typeof SECRETS)[number] | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [statsLoading, setStatsLoading] = useState(Boolean(initialUser));
  const [statsError, setStatsError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [worldLabOpen, setWorldLabOpen] = useState(false);
  const [worldConfig, setWorldConfig] = useState<WorldConfig>(DEFAULT_WORLD_CONFIG);
  const [worldDraft, setWorldDraft] = useState<WorldConfig>(DEFAULT_WORLD_CONFIG);
  const [lastAward, setLastAward] = useState<{ xp: number; label: string } | null>(null);
  const [worldSeed, setWorldSeed] = useState(() => {
    const source = initialUser?.email ?? 'guest-world';
    let hash = 0;
    for (let index = 0; index < source.length; index += 1) hash = (Math.imul(hash, 31) + source.charCodeAt(index)) | 0;
    return `MOSS-${String(Math.abs(hash) % 10000).padStart(4, '0')}`;
  });
  const [draftSeed, setDraftSeed] = useState(worldSeed);
  const endAtRef = useRef(0);
  const completionSavedRef = useRef(false);
  const sceneRef = useRef<HTMLDivElement>(null);

  const progress = completed ? 1 : Math.min(1, Math.max(0, (duration - remaining) / duration));
  const builtCount = completed ? JOBS.length : Math.min(JOBS.length, Math.floor(progress * JOBS.length));
  const currentJob = JOBS[Math.min(builtCount, JOBS.length - 1)];

  const activityMap = useMemo(
    () => new Map((dashboard?.activity ?? []).map((day) => [day.date_key, day])),
    [dashboard],
  );
  const yearDays = useMemo(() => buildYearDays(), []);
  const earnedAchievements = useMemo(
    () => dashboard ? ACHIEVEMENTS.filter((achievement) => achievement.test(dashboard.profile)).length : 0,
    [dashboard],
  );

  useEffect(() => {
    if (!initialUser) return;
    let active = true;
    void fetch('/api/progress', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Progress could not be loaded.');
        return response.json() as Promise<DashboardData>;
      })
      .then((data) => {
        if (!active) return;
        setDashboard(data);
        setFoundSecrets(data.profile.secretsFound);
        setStatsError(null);
      })
      .catch(() => active && setStatsError('Your timer works, but the yearbook could not be loaded yet.'))
      .finally(() => active && setStatsLoading(false));
    return () => { active = false; };
  }, [initialUser]);

  const postProgress = useCallback(async (body: Record<string, unknown>) => {
    if (!initialUser) return null;
    const response = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error('Progress could not be saved.');
    const data = await response.json() as DashboardData;
    setDashboard(data);
    setFoundSecrets(data.profile.secretsFound);
    setLastAward(data.award);
    return data;
  }, [initialUser]);

  const saveCompletedSession = useCallback(async () => {
    if (!initialUser || tourMode) return;
    const sessionId = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      await postProgress({
        kind: 'session',
        sessionId,
        dateKey: localDateKey(),
        durationSeconds: duration,
        mode: 'focus',
      });
      setStatsError(null);
    } catch {
      setStatsError('This session finished, but it could not be added to your yearbook.');
    }
  }, [duration, initialUser, postProgress, tourMode]);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const next = Math.max(0, (endAtRef.current - Date.now()) / 1000);
      setRemaining(next);
      if (next <= 0) {
        setRunning(false);
        setCompleted(true);
        if (!completionSavedRef.current) {
          completionSavedRef.current = true;
          void saveCompletedSession();
        }
        if (soundOn) playChime(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [running, soundOn, duration, tourMode, initialUser, saveCompletedSession]);

  useEffect(() => {
    if (!secretToast) return;
    const timer = window.setTimeout(() => setSecretToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [secretToast]);

  const recentJobs = useMemo(() => JOBS.slice(Math.max(0, builtCount - 4), builtCount).reverse(), [builtCount]);

  const begin = (seconds = remaining) => {
    if (seconds <= 0) return;
    if (completed || seconds === duration) completionSavedRef.current = false;
    setLastAward(null);
    setCompleted(false);
    setRemaining(seconds);
    endAtRef.current = Date.now() + seconds * 1000;
    setRunning(true);
  };

  const pause = () => {
    setRemaining(Math.max(0, (endAtRef.current - Date.now()) / 1000));
    setRunning(false);
  };

  const chooseDuration = (minutes: number) => {
    const seconds = minutes * 60;
    setRunning(false);
    setCompleted(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setDuration(seconds);
    setRemaining(seconds);
  };

  const changeCustomMinutes = (delta: number) => {
    const current = Math.round(duration / 60);
    chooseDuration(Math.min(180, Math.max(1, current + delta)));
  };

  const reset = () => {
    setRunning(false);
    setCompleted(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setRemaining(duration);
  };

  const prepareWorldChange = () => {
    setRunning(false);
    setCompleted(false);
    setTourMode(false);
    completionSavedRef.current = false;
    setLastAward(null);
    setRemaining(duration);
  };

  const makeRandomSeed = () => {
    const next = typeof crypto.getRandomValues === 'function'
      ? crypto.getRandomValues(new Uint32Array(1))[0] % 10000
      : Math.floor(Math.random() * 10000);
    return `MOSS-${String(next).padStart(4, '0')}`;
  };

  const generateNewWorld = () => {
    prepareWorldChange();
    setWorldSeed(makeRandomSeed());
  };

  const openWorldLab = () => {
    setWorldDraft(worldConfig);
    setDraftSeed(worldSeed);
    setWorldLabOpen(true);
  };

  const surpriseWorldDraft = () => {
    const next: Record<string, string> = { ...worldDraft };
    WORLD_LAB_GROUPS.forEach((group) => {
      const option = group.options[Math.floor(Math.random() * group.options.length)];
      next[group.key] = option.value;
    });
    setWorldDraft(next as WorldConfig);
    setDraftSeed(makeRandomSeed());
  };

  const applyWorldDraft = () => {
    prepareWorldChange();
    const cleanSeed = draftSeed.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    setWorldSeed(cleanSeed || makeRandomSeed());
    setWorldConfig(worldDraft);
    setWorldLabOpen(false);
  };

  const startTour = () => {
    setTourMode(true);
    setDuration(60);
    setRemaining(60);
    setCompleted(false);
    completionSavedRef.current = false;
    setLastAward(null);
    endAtRef.current = Date.now() + 60_000;
    setRunning(true);
  };

  const revealSecret = (secret: (typeof SECRETS)[number]) => {
    setSecretToast(secret);
    const isNew = !foundSecrets.includes(secret.id);
    if (isNew) {
      setFoundSecrets((previous) => [...previous, secret.id]);
      void postProgress({ kind: 'secret', secretId: secret.id }).catch(() => {
        setStatsError('The secret appeared, but its XP could not be saved.');
      });
    }
    if (soundOn) playChime(false);
  };

  const revealSecretById = (secretId: string) => {
    const secret = SECRETS.find((candidate) => candidate.id === secretId);
    if (secret) revealSecret(secret);
  };

  const pipLine = completed
    ? 'All done! The kettle is already on.'
    : running
      ? currentJob.action
      : builtCount > 0
        ? 'Tiny tea break? I can keep going.'
        : 'Plans ready. Boots tied. Let’s make somewhere lovely.';

  const profile = dashboard?.profile;
  const activeBiome = WORLD_LAB_GROUPS.find((group) => group.key === 'biome')?.options.find((option) => option.value === worldConfig.biome)?.label ?? worldConfig.biome;
  const activeLandform = WORLD_LAB_GROUPS.find((group) => group.key === 'landform')?.options.find((option) => option.value === worldConfig.landform)?.label ?? worldConfig.landform;
  const todayMinutes = activityMap.get(localDateKey())?.minutes ?? 0;
  const weekMinutes = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - index);
    return activityMap.get(localDateKey(date))?.minutes ?? 0;
  }).reduce((total, minutes) => total + minutes, 0);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex w-full max-w-[1600px] items-center justify-between px-5 py-4 sm:px-8">
        <a href="#timer" className="flex items-center gap-2 font-semibold tracking-[-0.035em]">
          <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
            <Sprout className="size-4" />
          </span>
          Moss &amp; Minutes
        </a>
        <div className="flex items-center gap-2">
          {initialUser ? (
            <a
              href="#journey"
              className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3 shadow-sm transition hover:bg-muted"
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold uppercase text-primary-foreground">
                {initialUser.email.slice(0, 1)}
              </span>
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block max-w-44 truncate text-[11px] font-semibold leading-4">{initialUser.email}</span>
                <span className="block text-[9px] font-medium text-muted-foreground">
                  {dashboard ? `Level ${dashboard.profile.level} · ${dashboard.profile.title}` : 'Loading your valley…'}
                </span>
              </span>
            </a>
          ) : authConfigured ? (
            <a
              href={signInPath}
              target="_top"
              className="flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
            >
              <span className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285f4]">G</span> Sign in with Google
            </a>
          ) : (
            <span className="flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3 text-[10px] font-semibold text-muted-foreground" title="Add the Google OAuth client ID and secret to activate sign-in">
              <span className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285f4] shadow-sm">G</span> Google setup pending
            </span>
          )}
          <button
            onClick={() => setSoundOn((value) => !value)}
            className="grid size-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:text-foreground"
            aria-label={soundOn ? 'Turn completion sounds off' : 'Turn completion sounds on'}
          >
            {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          {initialUser && (
            <a
              href={signOutPath}
              target="_top"
              className="hidden size-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition hover:text-foreground sm:grid"
              aria-label="Sign out"
            >
              <LogOut className="size-4" />
            </a>
          )}
        </div>
      </header>

      <section id="timer" className="mx-auto grid w-full max-w-[1600px] gap-4 px-3 pb-4 sm:px-5 lg:grid-cols-[326px_minmax(0,1fr)]">
        <aside className="order-2 flex flex-col rounded-[30px] border border-border bg-card p-5 shadow-[0_24px_70px_rgba(45,55,36,0.08)] lg:order-1 lg:min-h-[calc(100vh-96px)] lg:p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.19em] text-muted-foreground">Build session</p>
            <span className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-foreground">
              {tourMode ? 'One-minute tour' : `Chapter ${String(dashboard?.profile.chapter ?? 1).padStart(2, '0')}`}
            </span>
          </div>

          {dashboard && (
            <a href="#journey" aria-label={`View level ${dashboard.profile.level} progress and yearbook`} className="mt-4 block rounded-2xl border border-border bg-muted/55 p-3 transition hover:bg-muted">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="flex items-center gap-1.5"><Crown className="size-3.5 text-[#b78321]" /> Level {dashboard.profile.level} · {dashboard.profile.title}</span>
                <span className="text-muted-foreground">{dashboard.profile.xpIntoLevel}/{dashboard.profile.xpForNextLevel} XP</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background">
                <div className="h-full rounded-full bg-[#d7a63b]" style={{ width: `${Math.min(100, (dashboard.profile.xpIntoLevel / dashboard.profile.xpForNextLevel) * 100)}%` }} />
              </div>
            </a>
          )}

          <div className="mt-8">
            <p className="text-[clamp(4.4rem,7vw,6.7rem)] font-semibold leading-none tracking-[-0.08em] tabular-nums">
              {formatTime(remaining)}
            </p>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted" aria-label={`${Math.round(progress * 100)} percent complete`}>
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>{builtCount} of {JOBS.length} details built</span>
              <span>{Math.round(progress * 100)}%</span>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-4 gap-2" aria-label="Timer presets">
            {[5, 15, 25, 45].map((minutes) => (
              <button
                key={minutes}
                onClick={() => chooseDuration(minutes)}
                className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition ${!tourMode && duration === minutes * 60 ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted'}`}
              >
                {minutes}m
              </button>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between rounded-xl border border-border bg-background px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">Custom minutes</span>
            <div className="flex items-center gap-2">
              <button onClick={() => changeCustomMinutes(-1)} className="grid size-7 place-items-center rounded-lg hover:bg-muted" aria-label="Remove one minute"><Minus className="size-3.5" /></button>
              <span className="w-8 text-center text-sm font-semibold tabular-nums">{Math.round(duration / 60)}</span>
              <button onClick={() => changeCustomMinutes(1)} className="grid size-7 place-items-center rounded-lg hover:bg-muted" aria-label="Add one minute"><Plus className="size-3.5" /></button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-[1fr_auto] gap-2">
            <Button
              onClick={() => running ? pause() : begin()}
              size="lg"
              className="h-12 rounded-2xl text-base shadow-[0_10px_28px_rgba(55,88,55,0.2)]"
            >
              {running ? <Pause data-icon="inline-start" className="fill-current" /> : <Play data-icon="inline-start" className="fill-current" />}
              {running ? 'Pause Pip' : completed ? 'Build again' : builtCount > 0 ? 'Keep building' : 'Start building'}
            </Button>
            <Button onClick={reset} variant="outline" size="icon-lg" className="size-12 rounded-2xl" aria-label="Reset timer">
              <RotateCcw />
            </Button>
          </div>
          <button
            onClick={startTour}
            className="mt-2 flex h-10 items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/45 text-xs font-semibold text-primary transition hover:border-primary hover:bg-muted"
          >
            <Sparkles className="size-3.5" /> One-minute tour <span className="font-normal opacity-65">· no XP</span>
          </button>

          <button
            onClick={openWorldLab}
            className="mt-3 rounded-2xl border border-[#9eaf94] bg-[#edf3e8] p-3 text-left transition hover:border-primary hover:bg-[#e7efe1]"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs font-bold text-[#40563d]"><Settings2 className="size-4" /> Open World Lab</span>
              <span className="rounded-full bg-white/75 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[#63735e]">{WORLD_STREAM_RADII[worldConfig.size]} streamed</span>
            </span>
            <span className="mt-1.5 block text-[10px] leading-4 text-[#687763]">{activeBiome} · {activeLandform} · {worldConfig.camera} view</span>
            <span className="mt-1 block text-[9px] font-semibold text-primary">{WORLD_COMBINATIONS.toLocaleString()} configurations before seeds</span>
          </button>

          <div className="mt-7 border-t border-border pt-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.17em] text-muted-foreground">Pip’s field notes</p>
              <span className="text-[11px] font-semibold text-primary">{foundSecrets.length}/{SECRETS.length} secrets</span>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-muted/65 p-3">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-[#efbd5d] text-xl shadow-sm ${running ? 'animate-[pipBob_.55s_ease-in-out_infinite_alternate]' : ''}`} aria-hidden="true">🧑🏽‍🌾</span>
              <p className="text-xs leading-5 text-muted-foreground">“{pipLine}”</p>
            </div>

            <ol className="mt-4 space-y-2" aria-label="Recently completed details">
              {recentJobs.length === 0 ? (
                <li className="flex items-center gap-2 text-xs text-muted-foreground"><Footprints className="size-3.5" /> The page is still quiet. For now.</li>
              ) : recentJobs.map((job, index) => (
                <li key={job.label} className={`flex items-start gap-2 text-xs leading-5 ${index === 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/12 text-primary"><Check className="size-2.5" /></span>
                  {job.done}
                </li>
              ))}
            </ol>
          </div>

          <p className="mt-auto hidden pt-6 text-[10px] leading-4 text-muted-foreground lg:block">
            Tip: orbit the 3D world and inspect unusual objects. Pip hid six clickable oddities.
          </p>
        </aside>

        <div
          ref={sceneRef}
          className="scene-shell order-1 relative min-h-[68vh] overflow-hidden rounded-[30px] border border-[#78988c] bg-[#bfd9d2] shadow-[0_24px_70px_rgba(45,55,36,0.16)] lg:order-2 lg:min-h-[calc(100vh-96px)]"
        >
          <Suspense fallback={<div className="absolute inset-0 animate-pulse bg-[radial-gradient(circle_at_50%_42%,#b7cf8d,#7ca570_42%,#bfd9d2_100%)]" aria-label="Growing the 3D world" />}>
            <InfiniteWorld
              builtCount={builtCount}
              completed={completed}
              config={worldConfig}
              foundSecrets={foundSecrets}
              onSecret={revealSecretById}
              progress={progress}
              running={running}
              seed={worldSeed}
              worldAge={dashboard?.profile.totalSessions ?? 0}
            />
          </Suspense>

          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(34,52,36,0.16),transparent_20%,transparent_72%,rgba(29,41,28,0.24))]" />

          <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-3 sm:left-5 sm:right-5 sm:top-5">
            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/35 bg-[#f6f2e6]/84 px-3 py-2 shadow-sm backdrop-blur-md sm:px-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#efd079] text-base shadow-sm">{completed ? '🏡' : currentJob.icon}</span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.15em] text-[#687263]">{completed ? 'World complete' : running ? 'Building now' : 'Next tiny job'}</p>
                <p className="truncate text-xs font-semibold text-[#344332] sm:text-sm">{completed ? 'Look what your focus made' : currentJob.label}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={openWorldLab}
                className="grid size-10 place-items-center rounded-full border border-white/35 bg-[#f6f2e6]/84 text-[#465544] shadow-sm backdrop-blur-md transition hover:bg-[#fffdf6]"
                aria-label="Open the procedural World Lab"
                title="World Lab"
              >
                <Settings2 className="size-4" />
              </button>
              <button
                onClick={generateNewWorld}
                className="hidden size-10 items-center justify-center gap-2 rounded-full border border-white/35 bg-[#f6f2e6]/84 text-xs font-semibold text-[#465544] shadow-sm backdrop-blur-md transition hover:bg-[#fffdf6] sm:flex md:w-auto md:px-4"
                title="Generate a different deterministic world"
                aria-label={`Generate a new world. Current seed ${worldSeed}`}
              >
                <Shuffle className="size-4" /> <span className="hidden md:inline">{worldSeed}</span>
              </button>
              <button
                onClick={() => setDetailsOpen(true)}
                className="hidden h-10 items-center gap-2 rounded-full border border-white/35 bg-[#f6f2e6]/84 px-4 text-xs font-semibold text-[#465544] shadow-sm backdrop-blur-md transition hover:bg-[#fffdf6] sm:flex"
              >
                <MapIcon className="size-4" /> Open build story
              </button>
              <button
                onClick={() => sceneRef.current?.requestFullscreen()}
                className="grid size-10 place-items-center rounded-full border border-white/35 bg-[#f6f2e6]/84 text-[#465544] shadow-sm backdrop-blur-md transition hover:bg-[#fffdf6]"
                aria-label="Open the valley full screen"
              >
                <Expand className="size-4" />
              </button>
            </div>
          </div>

          {secretToast && (
            <div className="secret-toast" aria-live="polite">
              <span className="text-xl" aria-hidden="true">{secretToast.emoji}</span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#758070]">Secret found</p>
                <p className="mt-0.5 text-xs font-semibold text-[#344332] sm:text-sm">{secretToast.message}</p>
              </div>
              <button onClick={() => setSecretToast(null)} className="ml-auto text-lg leading-none text-[#758070]" aria-label="Close secret message">×</button>
            </div>
          )}

          {completed && (
            <div className="completion-card" aria-live="polite">
              <span className="completion-sunburst" aria-hidden="true" />
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6d7969]">Session complete</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.055em] text-[#30412f] sm:text-5xl">The world is alive.</h1>
              <p className="mx-auto mt-3 max-w-[42ch] text-sm leading-6 text-[#5b6958]">
                {tourMode
                  ? 'That was the quick tour. Choose a real focus session when you are ready to earn XP and add it to your year.'
                  : 'You made space to focus, and Pip made somewhere lovely. This session is now part of your year in the valley.'}
              </p>
              {!tourMode && lastAward && (
                <div className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-full bg-[#f1d77f]/35 px-4 py-2 text-xs font-bold text-[#5d4a1f]">
                  <Star className="size-3.5 fill-current" /> +{lastAward.xp} XP · {lastAward.label}
                </div>
              )}
              <Button onClick={() => { reset(); begin(duration); }} className="mt-5 h-10 rounded-xl px-5">
                <Sprout data-icon="inline-start" /> Grow another
              </Button>
            </div>
          )}

          <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/25 bg-[#263426]/72 px-3 py-3 text-white shadow-lg backdrop-blur-md sm:bottom-5 sm:left-5 sm:right-5 sm:px-4">
            <div className="flex items-center gap-1" aria-hidden="true">
              {JOBS.map((job, index) => (
                <span
                  key={job.label}
                  className={`h-1.5 min-w-0 flex-1 rounded-full transition-all duration-500 ${index < builtCount ? 'bg-[#f0cb6c]' : index === builtCount ? 'bg-white animate-pulse' : 'bg-white/20'}`}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-white/72">
              <span>Living terrain</span>
              <span className="flex items-center gap-1"><Hammer className="size-3" /> {builtCount} beats</span>
              <span>Living world</span>
            </div>
          </div>
        </div>
      </section>

      <section id="journey" className="mx-auto w-full max-w-[1600px] scroll-mt-4 px-3 pb-10 pt-12 sm:px-5 sm:pt-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Your persistent world atlas</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.055em] sm:text-5xl">A whole year of generated worlds.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
              Every real session is saved to your email account, grows the calendar, earns XP, and unlocks another layer of Pip’s world.
            </p>
          </div>
          {initialUser ? (
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
              <span className="grid size-10 place-items-center rounded-xl bg-primary text-sm font-bold uppercase text-primary-foreground">{initialUser.email.slice(0, 1)}</span>
              <div className="min-w-0">
                <p className="max-w-64 truncate text-sm font-semibold">{initialUser.email}</p>
                <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><Mail className="size-3" /> Signed-in progress account</p>
              </div>
              <LockKeyhole className="ml-2 size-4 text-primary" />
            </div>
          ) : authConfigured ? (
            <a href={signInPath} target="_top" className="flex h-11 items-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground">
              <LogIn className="size-4" /> Sign in to start your year
            </a>
          ) : (
            <span className="flex h-11 items-center gap-2 rounded-2xl border border-border bg-card px-5 text-sm font-semibold text-muted-foreground">
              <span className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285f4] shadow-sm">G</span> Google sign-in activates after OAuth setup
            </span>
          )}
        </div>

        {statsError && (
          <div className="mt-5 rounded-2xl border border-[#d9a95b]/45 bg-[#fff3d9] px-4 py-3 text-xs font-medium text-[#765824]" aria-live="polite">
            {statsError}
          </div>
        )}

        <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { icon: <Timer />, label: 'Focus sessions', value: profile?.totalSessions ?? 0, note: 'finished worlds' },
            { icon: <CalendarDays />, label: 'Time invested', value: `${((profile?.totalMinutes ?? 0) / 60).toFixed((profile?.totalMinutes ?? 0) >= 600 ? 0 : 1)}h`, note: `${profile?.totalMinutes ?? 0} focused minutes` },
            { icon: <Flame />, label: 'Current streak', value: profile?.streakDays ?? 0, note: `best: ${profile?.longestStreak ?? 0} days` },
            { icon: <Leaf />, label: 'Details created', value: profile?.totalDetails ?? 0, note: `${profile?.unlockedDetails ?? 8} permanent unlocks` },
          ].map((stat) => (
            <article key={stat.label} className="rounded-[24px] border border-border bg-card p-5 shadow-[0_14px_40px_rgba(45,55,36,0.05)]">
              <div className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-xl bg-muted text-primary [&_svg]:size-4">{stat.icon}</span>
                {statsLoading && <span className="size-2 animate-pulse rounded-full bg-[#d2aa52]" />}
              </div>
              <p className="mt-5 text-3xl font-semibold tracking-[-0.05em] tabular-nums">{stat.value}</p>
              <p className="mt-1 text-xs font-semibold">{stat.label}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{stat.note}</p>
            </article>
          ))}
        </div>

        <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,.65fr)]">
          <article className="min-w-0 rounded-[28px] border border-border bg-card p-5 shadow-[0_18px_55px_rgba(45,55,36,0.06)] sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">The year garden</p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">365 days of showing up</h3>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold tabular-nums">{weekMinutes}m</p>
                <p className="text-[10px] text-muted-foreground">last seven days</p>
              </div>
            </div>
            <div className="mt-7 overflow-x-auto pb-2">
              <div className="year-grid min-w-[760px]" aria-label="Focus activity during the last 365 days">
                {yearDays.map((cell, index) => {
                  if (!cell) return <span key={`empty-${index}`} className="year-cell is-empty" />;
                  const minutes = activityMap.get(cell.key)?.minutes ?? 0;
                  const intensity = minutes === 0 ? 0 : minutes < 25 ? 1 : minutes < 50 ? 2 : minutes < 90 ? 3 : 4;
                  return (
                    <span
                      key={cell.key}
                      className={`year-cell intensity-${intensity}`}
                      title={`${cell.label}: ${minutes} focused minutes`}
                      aria-label={`${cell.label}: ${minutes} focused minutes`}
                    />
                  );
                })}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[10px] text-muted-foreground">
              <span>Each square is one day. Darker moss means more focus.</span>
              <span className="flex items-center gap-1.5">Quiet <i className="year-cell intensity-0" /><i className="year-cell intensity-1" /><i className="year-cell intensity-2" /><i className="year-cell intensity-3" /><i className="year-cell intensity-4" /> Deep</span>
            </div>
          </article>

          <article className="relative min-w-0 overflow-hidden rounded-[28px] border border-[#b79a59]/35 bg-[#394936] p-6 text-[#fffaf0] shadow-[0_18px_55px_rgba(45,55,36,0.14)]">
            <span className="level-glow" aria-hidden="true" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#efd173] text-[#4e421d]"><Crown className="size-5" /></span>
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">Chapter {profile?.chapter ?? 1}</span>
              </div>
              <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.17em] text-white/60">Current rank</p>
              <h3 className="mt-1 text-3xl font-semibold tracking-[-0.05em]">Level {profile?.level ?? 1}</h3>
              <p className="mt-1 text-sm text-[#efd173]">{profile?.title ?? 'Hill Scout'}</p>
              <div className="mt-6 flex items-center justify-between text-[10px] font-medium text-white/65">
                <span>{profile?.xpIntoLevel ?? 0} XP</span>
                <span>{profile?.xpForNextLevel ?? 400} XP to fill</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/20">
                <div className="h-full rounded-full bg-[#efd173] transition-[width]" style={{ width: `${Math.min(100, ((profile?.xpIntoLevel ?? 0) / (profile?.xpForNextLevel ?? 400)) * 100)}%` }} />
              </div>
              <p className="mt-6 text-xs leading-5 text-white/65">A normal 25-minute world earns 350 XP. Longer sessions earn more; the one-minute tour is just for looking around.</p>
            </div>
          </article>
        </div>

        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <article className="rounded-[28px] border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Today’s tiny quests</p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">Three reasons to return</h3>
              </div>
              <Gift className="size-5 text-primary" />
            </div>
            <div className="mt-5 space-y-3">
              {[
                { label: 'Give Pip 25 focused minutes', value: todayMinutes, goal: 25, reward: '+50 bonus XP', icon: '🪴' },
                { label: 'Build for 100 minutes this week', value: weekMinutes, goal: 100, reward: 'Picnic blanket', icon: '🥧' },
                { label: 'Find every valley oddity', value: foundSecrets.length, goal: SECRETS.length, reward: 'Frog inspector badge', icon: '🐸' },
              ].map((quest) => {
                const percent = Math.min(100, (quest.value / quest.goal) * 100);
                return (
                  <div key={quest.label} className="rounded-2xl bg-muted/55 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-card text-lg shadow-sm">{quest.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-xs font-semibold">{quest.label}</p>
                          <span className="shrink-0 text-[10px] text-muted-foreground">{Math.min(quest.value, quest.goal)}/{quest.goal}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></div>
                      </div>
                      <span className="hidden text-[10px] font-semibold text-primary sm:block">{quest.reward}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </article>

          <article className="rounded-[28px] border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Cabinet of accomplishments</p>
                <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">{earnedAchievements} of {ACHIEVEMENTS.length} badges earned</h3>
              </div>
              <Trophy className="size-5 text-[#b78321]" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ACHIEVEMENTS.map((achievement) => {
                const earned = profile ? achievement.test(profile) : false;
                return (
                  <div key={achievement.name} className={`rounded-2xl border p-3 text-center transition ${earned ? 'border-[#d5b45d]/55 bg-[#fff6d9]' : 'border-border bg-muted/45 grayscale'}`}>
                    <span className={`mx-auto grid size-9 place-items-center rounded-xl text-lg ${earned ? 'bg-white shadow-sm' : 'bg-muted'}`}>{earned ? achievement.icon : '🔒'}</span>
                    <p className="mt-2 text-[11px] font-semibold">{achievement.name}</p>
                    <p className="mt-1 text-[9px] leading-3 text-muted-foreground">{achievement.description}</p>
                  </div>
                );
              })}
            </div>
          </article>
        </div>

        <article className="mt-4 overflow-hidden rounded-[28px] border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">The world keeps expanding</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">Your next seven landscape chapters</h3>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Levels unlock permanent details—not just badges—so returning actually changes what the valley can become.</p>
            </div>
            <span className="text-xs font-semibold text-primary">Level {profile?.level ?? 1} · {profile?.unlockedDetails ?? 8} details available</span>
          </div>
          <div className="mt-6 flex gap-3 overflow-x-auto pb-2">
            {WORLD_UNLOCKS.map((unlock) => {
              const unlocked = (profile?.level ?? 1) >= unlock.level;
              return (
                <div key={unlock.name} className={`min-w-[230px] flex-1 rounded-2xl border p-4 ${unlocked ? 'border-[#aebf9d] bg-[#eff4e9]' : 'border-border bg-muted/40'}`}>
                  <div className="flex items-center justify-between">
                    <span className={`grid size-10 place-items-center rounded-xl text-xl ${unlocked ? 'bg-white shadow-sm' : 'bg-muted grayscale'}`}>{unlocked ? unlock.icon : '🔒'}</span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Level {unlock.level}</span>
                  </div>
                  <p className="mt-4 text-sm font-semibold">{unlock.name}</p>
                  <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{unlock.detail}</p>
                  <p className={`mt-4 text-[10px] font-bold ${unlocked ? 'text-primary' : 'text-muted-foreground'}`}>{unlocked ? 'Unlocked in your world' : 'Keep building to unlock'}</p>
                </div>
              );
            })}
          </div>
        </article>

        <article className="mt-4 overflow-hidden rounded-[28px] border border-[#9dad95] bg-[#263b31] p-5 text-[#f7f2e4] shadow-[0_22px_60px_rgba(36,56,45,0.16)] sm:p-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b9cca8]">Procedural World Lab</p>
              <h3 className="mt-1 text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">One timer. Hundreds of millions of possible places.</h3>
              <p className="mt-2 max-w-3xl text-xs leading-5 text-[#cbd7c8]">Choose the scale, camera, biome, landform algorithm, settlement story, ecology density, time, weather, and seed. Every selection is deterministic: save the seed and the same world grows back.</p>
            </div>
            <Button onClick={openWorldLab} className="shrink-0 rounded-xl bg-[#f2d16f] text-[#31402f] hover:bg-[#ffe28b]"><Settings2 data-icon="inline-start" /> Configure world</Button>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { value: '∞', label: 'world coordinates', note: `${WORLD_STREAM_RADII[worldConfig.size]} chunks visible` },
              { value: WORLD_COMBINATIONS.toLocaleString(), label: 'configurations', note: 'before the seed' },
              { value: '5', label: 'full biome systems', note: 'not color filters' },
              { value: '4', label: 'height algorithms', note: 'island to riverlands' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-white/12 bg-white/7 p-4">
                <p className="text-2xl font-semibold tracking-[-0.05em] text-[#f5d779] tabular-nums">{stat.value}</p>
                <p className="mt-1 text-[11px] font-bold">{stat.label}</p>
                <p className="mt-0.5 text-[9px] text-[#aebdad]">{stat.note}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="mt-4 rounded-[28px] border border-border bg-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-muted-foreground">How detailed is one world?</p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-0.035em]">Hundreds of tiny build events inside twenty-four story beats.</h3>
              <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">A seed creates one continuous landscape from layered noise. Every tree, flower, rock, stepping stone, bridge plank, wall, roof piece, window, lantern, and machine has its own reveal moment. Pip has a full animated 3D body, walks to the next job, and can be explored with WASD or the on-screen controls.</p>
            </div>
            <Button onClick={() => setDetailsOpen(true)} variant="outline" className="rounded-xl"><MapIcon data-icon="inline-start" /> Open worldbook</Button>
          </div>
          <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
            {JOBS.map((job, index) => (
              <div key={job.label} className="rounded-2xl border border-border bg-muted/35 p-3">
                <div className="flex items-center justify-between"><span className="text-lg">{job.icon}</span><span className="text-[9px] font-bold text-muted-foreground">{String(index + 1).padStart(2, '0')}</span></div>
                <p className="mt-3 text-[11px] font-semibold">{job.label}</p>
                <p className="mt-1 text-[9px] leading-3 text-muted-foreground">{job.done}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <Dialog open={worldLabOpen} onOpenChange={setWorldLabOpen}>
        <DialogContent className="max-h-[92vh] max-w-[1100px] overflow-y-auto rounded-[28px] p-5 sm:p-7">
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Procedural World Lab</p>
            <DialogTitle className="text-2xl font-semibold tracking-[-0.045em] sm:text-4xl">Design the rules. Let the seed invent the place.</DialogTitle>
            <DialogDescription className="max-w-3xl leading-6">
              These are real generator inputs. Landform changes the elevation equation; biome changes the ecology and atmosphere; settlement changes remote landmarks; density changes object counts; weather adds living particle systems. Applying a world resets only the current timer—not your saved sessions, XP, streak, or yearbook.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 rounded-2xl border border-[#a9baa0] bg-[#edf3e9] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label htmlFor="world-seed" className="block">
              <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#62725e]">World seed</span>
              <Input
                id="world-seed"
                value={draftSeed}
                onChange={(event) => setDraftSeed(event.target.value)}
                maxLength={24}
                className="mt-2 h-11 rounded-xl border-[#a9baa0] bg-white font-mono text-sm uppercase"
                aria-describedby="seed-help"
              />
              <span id="seed-help" className="mt-1.5 block text-[9px] leading-4 text-[#70806c]">Share the seed plus these settings to rebuild the same terrain.</span>
            </label>
            <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[310px]">
              <span className="rounded-xl bg-white/80 p-2"><strong className="block text-sm">{WORLD_STREAM_RADII[worldDraft.size]}</strong><small className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">live chunks</small></span>
              <span className="rounded-xl bg-white/80 p-2"><strong className="block text-sm">∞</strong><small className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">walkable world</small></span>
              <span className="rounded-xl bg-white/80 p-2"><strong className="block text-sm">{WORLD_COMBINATIONS.toLocaleString()}</strong><small className="text-[8px] uppercase tracking-[0.1em] text-muted-foreground">rule sets</small></span>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {WORLD_LAB_GROUPS.map((group) => (
              <fieldset key={group.key} className="rounded-2xl border border-border bg-muted/28 p-4">
                <legend className="sr-only">{group.label}</legend>
                <div className="mb-3">
                  <p className="text-xs font-bold">{group.label}</p>
                  <p className="mt-0.5 text-[9px] leading-4 text-muted-foreground">{group.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {group.options.map((option) => {
                    const selected = worldDraft[group.key] === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setWorldDraft((previous) => ({ ...previous, [group.key]: option.value } as WorldConfig))}
                        className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-semibold transition ${selected ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card hover:border-primary/55 hover:bg-muted'}`}
                      >
                        <span className="text-sm" aria-hidden="true">{option.icon}</span> {option.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <DialogFooter className="sticky -bottom-5 mt-1 -mx-5 -mb-5 px-5 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7">
            <Button type="button" variant="outline" onClick={surpriseWorldDraft} className="rounded-xl"><Shuffle data-icon="inline-start" /> Surprise me</Button>
            <Button type="button" onClick={applyWorldDraft} className="rounded-xl"><Sprout data-icon="inline-start" /> Build this world</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[88vh] max-w-[900px] overflow-y-auto rounded-[28px] p-5 sm:p-7">
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Pip’s complete construction ledger</p>
            <DialogTitle className="text-2xl font-semibold tracking-[-0.045em] sm:text-3xl">Every minute constructs the simulation.</DialogTitle>
            <DialogDescription className="max-w-2xl leading-6">
              The timer still has 24 readable story beats, but the renderer uses continuous progress to schedule hundreds of individual build events between them. Pip walks from job to job while trees grow trunk-first, flowers open, bridge planks settle, and cottage pieces arrive separately. Travel in any direction and deterministic terrain chunks stream through the fog with matching edges and normals; the same seed and settings always rebuild the same coordinates.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {JOBS.map((job, index) => (
              <div key={job.label} className={`rounded-2xl border p-3.5 ${index < builtCount ? 'border-[#b7c8a8] bg-[#eff5e9]' : index === builtCount ? 'border-[#d4ae52] bg-[#fff6d9]' : 'border-border bg-muted/35'}`}>
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-card text-lg shadow-sm">{job.icon}</span>
                  <div className="min-w-0 flex-1"><p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Beat {String(index + 1).padStart(2, '0')}</p><p className="truncate text-xs font-semibold">{job.label}</p></div>
                  {index < builtCount ? <Check className="size-4 text-primary" /> : <ChevronRight className="size-4 text-muted-foreground" />}
                </div>
                <p className="mt-3 text-[10px] leading-4 text-muted-foreground">{job.done}.</p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
