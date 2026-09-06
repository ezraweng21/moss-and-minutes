'use client';

import { useEffect, useId, useState } from 'react';
import {
  Compass,
  Footprints,
  Hammer,
  HelpCircle,
  Play,
  ShieldCheck,
  type LucideIcon,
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

const GUIDE_STORAGE_KEY = 'moss-minutes-first-run-guide-v1';

type GuideStep = {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  details: string[];
};

const GUIDE_STEPS: GuideStep[] = [
  {
    icon: Play,
    eyebrow: 'Step 1 · Focus',
    title: 'Choose one intention and a comfortable timer',
    description:
      'Pick any district, name what you want to move forward, and start. Five minutes counts; the default twenty-five is only a suggestion.',
    details: [
      'Your intention is attached to the finished session.',
      'Pause whenever you need to—your active timer survives a reload.',
      'The one-minute tour is a visual preview and does not change progress.',
    ],
  },
  {
    icon: Hammer,
    eyebrow: 'Step 2 · Watch',
    title: 'Pip builds the district one tiny piece at a time',
    description:
      'The avatar walks to an active worksite, carries materials, and animates each placement while the timer advances the current construction chapter.',
    details: [
      'Start the timer with Follow builds on and Pip walks to each active site.',
      'Park Pip at any time; the timer and landscape construction keep advancing.',
      'Trees are planted individually; walls, steps, shingles, and props arrive as micro-pieces.',
    ],
  },
  {
    icon: Compass,
    eyebrow: 'Step 3 · Explore',
    title: 'Move through one connected continent',
    description:
      'Walk between ten distinct districts, inspect landmarks, visit town interiors, and use the atlas when you want a wider view.',
    details: [
      'WASD moves; Shift runs; M opens the continent map.',
      'Drag with either mouse button—or touch-drag—to orbit; wheel or pinch zooms.',
      'Pip stays centered while you orbit; Reset view restores a useful angle whenever you get lost.',
      'First person uses the mouse to look after you enter exploration mode.',
    ],
  },
  {
    icon: ShieldCheck,
    eyebrow: 'Step 4 · Keep',
    title: 'Let the world remember the work',
    description:
      'The yearbook tracks sessions, minutes, streaks, districts, XP, and town history. The observatory adds private goals, trends, filters, and export.',
    details: [
      'Guest progress stays in this browser.',
      'Google sign-in syncs progress and imports eligible guest progress once.',
      'Offline completions wait safely and retry when the connection returns.',
    ],
  },
];

export function FirstRunGuide({ hasProgress }: { hasProgress: boolean }) {
  const instanceId = useId().replaceAll(':', '');
  const stepStatusId = `quick-start-step-${instanceId}`;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (hasProgress) return;
    let shouldOpen = false;
    try {
      if (window.localStorage.getItem(GUIDE_STORAGE_KEY) !== 'done') {
        shouldOpen = true;
      }
    } catch {
      // A blocked storage API should not block the guide or the timer.
      shouldOpen = true;
    }
    if (!shouldOpen) return;
    const timer = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [hasProgress]);

  const closeAndRemember = () => {
    try {
      window.localStorage.setItem(GUIDE_STORAGE_KEY, 'done');
    } catch {
      // The guide can still close when storage is unavailable.
    }
    setOpen(false);
  };

  const current = GUIDE_STEPS[step];
  const Icon = current.icon;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStep(0);
          setOpen(true);
        }}
        className="grid size-11 touch-manipulation place-items-center border border-border bg-card text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label="Open quick start guide"
        title="Quick start guide"
      >
        <HelpCircle className="size-4" aria-hidden="true" />
      </button>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) setOpen(true);
          else closeAndRemember();
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1rem)] max-w-[680px] min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-h-[90dvh] sm:max-w-[680px] sm:p-7 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:size-11 sm:[&>[data-slot=dialog-close]]:right-3 sm:[&>[data-slot=dialog-close]]:top-3">
          <p id={stepStatusId} className="sr-only" aria-live="polite">
            Guide step {step + 1} of {GUIDE_STEPS.length}: {current.title}
          </p>
          <DialogHeader>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
              {current.eyebrow}
            </p>
            <DialogTitle className="pr-12 text-balance text-2xl font-semibold tracking-[-0.045em] sm:pr-10 sm:text-3xl">
              {current.title}
            </DialogTitle>
            <DialogDescription className="max-w-xl text-sm leading-6">
              {current.description}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 grid gap-4 sm:grid-cols-[128px_minmax(0,1fr)]">
            <div className="grid min-h-32 place-items-center border border-[#b9c9ae] bg-[#e9f0e3] text-primary">
              <span className="grid size-16 place-items-center border border-primary/20 bg-card shadow-sm">
                <Icon className="size-7" aria-hidden="true" />
              </span>
            </div>
            <ul className="grid gap-2" aria-label="What to know">
              {current.details.map((detail, index) => (
                <li
                  key={detail}
                  className="flex items-start gap-3 border border-border bg-muted/35 px-3 py-2.5 text-xs leading-5"
                >
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center bg-primary text-[10px] font-bold text-primary-foreground">
                    {index + 1}
                  </span>
                  {detail}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-2 flex min-w-0 items-center justify-between gap-3">
            <div
              className="flex min-w-0 gap-0.5"
              aria-label={`Guide step ${step + 1} of ${GUIDE_STEPS.length}`}
            >
              {GUIDE_STEPS.map((guideStep, index) => (
                <button
                  key={guideStep.title}
                  type="button"
                  onClick={() => setStep(index)}
                  className="group grid size-11 touch-manipulation place-items-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`Go to guide step ${index + 1}`}
                  aria-current={index === step ? 'step' : undefined}
                >
                  <span
                    className={`block h-1.5 transition-[width,background-color] motion-reduce:transition-none ${index === step ? 'w-8 bg-primary' : 'w-3 bg-border group-hover:bg-primary/45'}`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
            <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
              {step + 1} / {GUIDE_STEPS.length}
            </span>
          </div>

          <DialogFooter className="mt-2 flex-col-reverse items-stretch justify-between gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={closeAndRemember}
              className="min-h-11"
            >
              Skip guide
            </Button>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              {step > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((value) => value - 1)}
                  className="min-h-11"
                >
                  Back
                </Button>
              )}
              {step < GUIDE_STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={() => setStep((value) => value + 1)}
                  className={`min-h-11 ${step === 0 ? 'col-span-2' : ''}`}
                >
                  Next
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    closeAndRemember();
                    const reducedMotion = window.matchMedia(
                      '(prefers-reduced-motion: reduce)',
                    ).matches;
                    document.getElementById('timer')?.scrollIntoView({
                      behavior: reducedMotion ? 'auto' : 'smooth',
                    });
                  }}
                  className="min-h-11"
                >
                  <Footprints data-icon="inline-start" aria-hidden="true" />{' '}
                  Begin
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
