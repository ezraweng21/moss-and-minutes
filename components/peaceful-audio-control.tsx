'use client';

import { useEffect, useRef, useState } from 'react';
import { BellRing, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';

const MUSIC_VOLUME_STORAGE_KEY = 'moss-minutes-peaceful-volume-v1';
const NOTE_SEQUENCE = [
  392, 493.88, 587.33, 659.25, 587.33, 493.88, 440, 523.25,
];

type AudioContextConstructor = new () => AudioContext;

type PeacefulSoundscape = {
  setVolume: (volume: number) => void;
  stop: () => void;
};

function volumeGain(volume: number) {
  const normalized = Math.min(1, Math.max(0, volume));
  return Math.pow(normalized, 1.55) * 0.52;
}

async function startPeacefulSoundscape(
  volume: number,
): Promise<PeacefulSoundscape | null> {
  const AudioContextClass = (window.AudioContext ||
    (
      window as typeof window & {
        webkitAudioContext?: AudioContextConstructor;
      }
    ).webkitAudioContext) as AudioContextConstructor | undefined;
  if (!AudioContextClass) return null;

  const context = new AudioContextClass();
  const master = context.createGain();
  const warmth = context.createBiquadFilter();
  const delay = context.createDelay(1);
  const delayFeedback = context.createGain();
  const bellBus = context.createGain();
  const padOscillators: OscillatorNode[] = [];
  const modulationOscillators: OscillatorNode[] = [];
  let stopped = false;
  let noteIndex = 0;

  warmth.type = 'lowpass';
  warmth.frequency.value = 1_150;
  warmth.Q.value = 0.35;
  delay.delayTime.value = 0.31;
  delayFeedback.gain.value = 0.18;
  bellBus.gain.value = 0.72;
  bellBus.connect(master);
  bellBus.connect(delay);
  delay.connect(delayFeedback).connect(delay);
  delay.connect(master);
  warmth.connect(master);
  master.connect(context.destination);

  const now = context.currentTime;
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, volumeGain(volume)),
    now + 1.8,
  );

  [130.81, 164.81, 196, 246.94].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const voice = context.createGain();
    const drift = context.createOscillator();
    const driftDepth = context.createGain();
    oscillator.type = index % 2 === 0 ? 'sine' : 'triangle';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = index % 2 === 0 ? -4 : 4;
    voice.gain.value = index === 0 ? 0.035 : 0.02;
    drift.type = 'sine';
    drift.frequency.value = 0.025 + index * 0.009;
    driftDepth.gain.value = index === 0 ? 0.006 : 0.004;
    drift.connect(driftDepth).connect(voice.gain);
    oscillator.connect(voice).connect(warmth);
    oscillator.start(now);
    drift.start(now);
    padOscillators.push(oscillator);
    modulationOscillators.push(drift);
  });

  const playBell = () => {
    if (stopped || context.state === 'closed') return;
    const startAt = context.currentTime + 0.03;
    const oscillator = context.createOscillator();
    const overtone = context.createOscillator();
    const gain = context.createGain();
    const overtoneGain = context.createGain();
    const pan = context.createStereoPanner();
    const frequency = NOTE_SEQUENCE[noteIndex % NOTE_SEQUENCE.length];
    noteIndex += 1;

    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    overtone.type = 'sine';
    overtone.frequency.value = frequency * 2.01;
    overtoneGain.gain.value = 0.16;
    pan.pan.value = Math.sin(noteIndex * 1.7) * 0.28;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.075, startAt + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.9);
    oscillator.connect(gain);
    overtone.connect(overtoneGain).connect(gain);
    gain.connect(pan).connect(bellBus);
    oscillator.start(startAt);
    overtone.start(startAt);
    oscillator.stop(startAt + 3);
    overtone.stop(startAt + 3);
  };

  const firstBellTimer = window.setTimeout(playBell, 950);
  const bellTimer = window.setInterval(playBell, 5_600);

  try {
    await context.resume();
  } catch {
    window.clearTimeout(firstBellTimer);
    window.clearInterval(bellTimer);
    padOscillators.forEach((oscillator) => oscillator.stop());
    modulationOscillators.forEach((oscillator) => oscillator.stop());
    void context.close();
    return null;
  }

  return {
    setVolume(nextVolume) {
      if (stopped || context.state === 'closed') return;
      const target = volumeGain(nextVolume);
      const changeAt = context.currentTime;
      master.gain.cancelScheduledValues(changeAt);
      master.gain.setValueAtTime(master.gain.value, changeAt);
      master.gain.linearRampToValueAtTime(target, changeAt + 0.16);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(firstBellTimer);
      window.clearInterval(bellTimer);
      if (context.state === 'closed') return;
      const stopAt = context.currentTime;
      master.gain.cancelScheduledValues(stopAt);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), stopAt);
      master.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.65);
      padOscillators.forEach((oscillator) => oscillator.stop(stopAt + 0.7));
      modulationOscillators.forEach((oscillator) =>
        oscillator.stop(stopAt + 0.7),
      );
      window.setTimeout(() => void context.close(), 760);
    },
  };
}

type PeacefulAudioControlProps = {
  chimesOn: boolean;
  onChimesChange: (enabled: boolean) => void;
};

export function PeacefulAudioControl({
  chimesOn,
  onChimesChange,
}: PeacefulAudioControlProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const soundscapeRef = useRef<PeacefulSoundscape | null>(null);
  const mountedRef = useRef(true);
  const [open, setOpen] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const [musicStarting, setMusicStarting] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [volume, setVolume] = useState(42);

  useEffect(() => {
    const readSavedVolume = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
        const saved = stored === null ? Number.NaN : Number(stored);
        if (Number.isFinite(saved) && saved >= 0 && saved <= 100) {
          setVolume(saved);
        }
      } catch {
        // A blocked storage API should not disable the soundtrack.
      }
    }, 0);
    return () => window.clearTimeout(readSavedVolume);
  }, []);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      soundscapeRef.current?.stop();
      soundscapeRef.current = null;
    };
  }, []);

  const toggleMusic = async () => {
    if (musicStarting) return;
    if (soundscapeRef.current) {
      soundscapeRef.current.stop();
      soundscapeRef.current = null;
      setMusicOn(false);
      return;
    }

    setMusicStarting(true);
    setMusicError(null);
    try {
      const soundscape = await startPeacefulSoundscape(volume / 100);
      if (!mountedRef.current) {
        soundscape?.stop();
        return;
      }
      if (!soundscape) {
        setMusicError('This browser could not start audio.');
        return;
      }
      soundscapeRef.current = soundscape;
      setMusicOn(true);
    } catch {
      setMusicError('The browser blocked music. Tap play once more.');
    } finally {
      if (mountedRef.current) setMusicStarting(false);
    }
  };

  const changeVolume = (nextVolume: number) => {
    setVolume(nextVolume);
    soundscapeRef.current?.setVolume(nextVolume / 100);
    try {
      window.localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(nextVolume));
    } catch {
      // The live volume control still works without persistence.
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={`grid size-11 place-items-center rounded-lg border bg-card transition-colors hover:bg-muted hover:text-foreground ${
          musicOn
            ? 'border-primary/45 text-primary'
            : 'border-border text-muted-foreground'
        }`}
        aria-label="Open music and sound settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={musicOn ? 'Peaceful music is playing' : 'Music & sound'}
      >
        {musicOn ? (
          <Music2 className="size-4" aria-hidden="true" />
        ) : chimesOn ? (
          <Volume2 className="size-4" aria-hidden="true" />
        ) : (
          <VolumeX className="size-4" aria-hidden="true" />
        )}
      </button>

      {open && (
        <dialog
          open
          aria-label="Music and sound settings"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-[110] m-0 w-[min(19rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-card p-2.5 text-foreground shadow-xl"
        >
          <div className="px-1 pb-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
              Music &amp; sound
            </p>
            <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
              A gentle, locally generated soundscape for focus.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void toggleMusic()}
            disabled={musicStarting}
            aria-pressed={musicOn}
            className="flex min-h-12 w-full items-center gap-3 rounded-md border border-border bg-background px-3 py-2 text-left transition-colors hover:bg-muted disabled:cursor-wait disabled:opacity-65"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/12 text-primary">
              {musicOn ? (
                <Pause className="size-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="size-3.5 fill-current" aria-hidden="true" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold">
                Peaceful meadow
              </span>
              <span className="block text-[10px] text-muted-foreground">
                {musicStarting
                  ? 'Starting…'
                  : musicOn
                    ? 'Playing · tap to pause'
                    : 'Tap to play'}
              </span>
            </span>
            <Music2
              className="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
          </button>

          <label className="mt-2 flex min-h-11 items-center gap-3 rounded-md px-2 text-[11px] font-semibold">
            <Volume2
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="sr-only">Music volume</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              className="min-w-0 flex-1 accent-[var(--primary)]"
              aria-label="Music volume"
            />
            <span className="w-8 text-right tabular-nums text-muted-foreground">
              {volume}%
            </span>
          </label>

          <div className="my-2 h-px bg-border" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onChimesChange(!chimesOn)}
            aria-pressed={chimesOn}
            className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left transition-colors hover:bg-muted"
          >
            <BellRing
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 text-xs font-semibold">
              Timer chimes
            </span>
            <span
              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                chimesOn
                  ? 'bg-primary/12 text-primary'
                  : 'bg-muted text-muted-foreground'
              }`}
            >
              {chimesOn ? 'On' : 'Off'}
            </span>
          </button>

          {musicError && (
            <p
              className="mt-2 px-2 text-[10px] leading-4 text-destructive"
              role="alert"
            >
              {musicError}
            </p>
          )}
        </dialog>
      )}
    </div>
  );
}
