'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { TOUR_COPY } from '@config/copy';
import { NAV_SECTIONS } from '@config/navigation';
import { TOUR_CHECKLIST, TOUR_SECTIONS } from '@config/settings';
import { ICON_SIZE } from '@config/ui_config';
import { Wordmark } from '@/components/brand/Wordmark';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { NavDots } from '@/components/ui/NavDots';
import { cn } from '@/lib/cn';
import { setTourSeenAction } from '@/server/settings/actions';
import type { TourChecklist } from '@/server/settings/queries';

const SECTIONS = TOUR_SECTIONS.map((id) => NAV_SECTIONS.find((s) => s.id === id)!);
// Welcome, one step per section, then the checklist.
const TOTAL = SECTIONS.length + 2;

/**
 * The welcome tour: shown once (until finished or skipped), and again from Settings → Account.
 * A short walk through each section, then a "getting started" checklist with links.
 */
export function WelcomeTour({ checklist }: { checklist: TourChecklist }) {
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(0);

  function close() {
    setOpen(false);
    void setTourSeenAction(true);
  }

  const section = step > 0 && step <= SECTIONS.length ? SECTIONS[step - 1]! : null;
  const last = step === TOTAL - 1;
  const title = step === 0 ? TOUR_COPY.welcomeTitle : section ? section.label : TOUR_COPY.checklistTitle;

  return (
    <Modal open={open} onOpenChange={(next) => (next ? setOpen(true) : close())} title={title}>
      <div className="flex flex-col gap-5" aria-live="polite">
        {step === 0 && (
          <div className="flex flex-col gap-4">
            <Wordmark />
            <p className="text-fg-muted">{TOUR_COPY.welcomeBody}</p>
          </div>
        )}

        {section && (
          <div className="flex flex-col gap-4">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-purple-soft text-purple">
              <section.icon size={ICON_SIZE.nav} aria-hidden />
            </span>
            <p className="text-fg-muted">{TOUR_COPY.sectionTips[section.id]}</p>
            <Link href={section.href} onClick={close} className={buttonClasses('secondary', 'sm', 'self-start')}>
              {TOUR_COPY.open(section.label)}
            </Link>
          </div>
        )}

        {last && (
          <div className="flex flex-col gap-3">
            <p className="text-fg-muted">{TOUR_COPY.checklistBody}</p>
            <ul className="flex flex-col gap-1">
              {TOUR_CHECKLIST.map((item) => {
                const done = checklist[item.id as keyof TourChecklist];
                const href = item.href ?? NAV_SECTIONS.find((s) => s.id === item.section)!.href;
                const Icon = done ? CheckCircle2 : Circle;
                return (
                  <li key={item.id}>
                    <Link
                      href={href}
                      onClick={close}
                      className="flex items-center gap-3 rounded-control px-2 py-2 text-sm hover:bg-surface-hover"
                    >
                      <Icon size={ICON_SIZE.nav} className={done ? 'text-green' : 'text-fg-subtle'} aria-hidden />
                      <span className={cn(done && 'text-fg-muted line-through')}>{TOUR_COPY.checklist[item.id]}</span>
                      {done && <span className="sr-only">{TOUR_COPY.done}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex items-center gap-3">
            <NavDots className="text-purple" />
            <span className="text-xs text-fg-subtle">{TOUR_COPY.stepCount(step + 1, TOTAL)}</span>
          </div>
          <div className="flex gap-2">
            {step === 0 ? (
              <Button variant="ghost" size="sm" onClick={close}>
                {TOUR_COPY.skip}
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
                {TOUR_COPY.back}
              </Button>
            )}
            {last ? (
              <Button size="sm" onClick={close}>
                {TOUR_COPY.finish}
              </Button>
            ) : (
              <Button size="sm" onClick={() => setStep(step + 1)} autoFocus>
                {TOUR_COPY.next}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
