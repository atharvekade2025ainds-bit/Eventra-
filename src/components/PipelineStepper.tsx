import React, { useMemo } from 'react';
import { Check, Compass, Hammer, ShieldAlert, Sparkles } from 'lucide-react';
import type { PipelineStage, WarRoomState } from '../types.ts';

interface PipelineStepperProps {
  warRoom: WarRoomState;
}

type StepStatus = 'pending' | 'active' | 'complete' | 'error';

interface StepDef {
  id: 'mastermind' | 'workhorse_v1' | 'devils_advocate' | 'workhorse_v2';
  label: string;
  subtitle: string;
  code: string;
  accent: 'indigo' | 'emerald' | 'rose';
  Icon: React.ComponentType<{ className?: string }>;
}

const STEPS: StepDef[] = [
  {
    id: 'mastermind',
    label: 'Mastermind',
    subtitle: 'Weather, Shift & Blueprint',
    code: 'M',
    accent: 'indigo',
    Icon: Compass,
  },
  {
    id: 'workhorse_v1',
    label: 'Workhorse v1',
    subtitle: 'Initial Draft & Line Items',
    code: 'W',
    accent: 'emerald',
    Icon: Hammer,
  },
  {
    id: 'devils_advocate',
    label: "Devil's Advocate",
    subtitle: 'Silent-Trap & Chaos Audit',
    code: 'DA',
    accent: 'rose',
    Icon: ShieldAlert,
  },
  {
    id: 'workhorse_v2',
    label: 'Workhorse v2',
    subtitle: 'Reconciled Final Plan',
    code: 'W',
    accent: 'emerald',
    Icon: Sparkles,
  },
];

function getStepStatus(stepId: StepDef['id'], warRoom: WarRoomState): StepStatus {
  const { stage, mastermind, workhorseV1, devilsAdvocate, workhorseV2 } = warRoom;

  const hasData =
    (stepId === 'mastermind' && Boolean(mastermind)) ||
    (stepId === 'workhorse_v1' && Boolean(workhorseV1)) ||
    (stepId === 'devils_advocate' && Boolean(devilsAdvocate)) ||
    (stepId === 'workhorse_v2' && Boolean(workhorseV2));

  if (stage === stepId) return 'active';
  if (stage === 'error' && !hasData) {
    // Highlight the step where it stopped if prior step completed
    if (
      (stepId === 'mastermind' && !mastermind) ||
      (stepId === 'workhorse_v1' && mastermind && !workhorseV1) ||
      (stepId === 'devils_advocate' && workhorseV1 && !devilsAdvocate) ||
      (stepId === 'workhorse_v2' && devilsAdvocate && !workhorseV2)
    ) {
      return 'error';
    }
  }
  if (hasData) return 'complete';
  return 'pending';
}

const ACCENT_STYLES: Record<
  StepDef['accent'],
  {
    activeCard: string;
    completeCard: string;
    activeAvatar: string;
    completeAvatar: string;
    pulseDot: string;
    pingDot: string;
    activeLabel: string;
    connectorDone: string;
  }
> = {
  indigo: {
    activeCard: 'border-indigo-500/60 bg-indigo-500/10 shadow-[0_0_20px_rgba(99,102,241,0.16)]',
    completeCard: 'border-indigo-500/30 bg-[#111827]',
    activeAvatar: 'border-indigo-400 bg-indigo-500/25 text-indigo-200',
    completeAvatar: 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300',
    pulseDot: 'bg-indigo-400',
    pingDot: 'bg-indigo-400',
    activeLabel: 'text-indigo-300',
    connectorDone: 'bg-indigo-500/70',
  },
  emerald: {
    activeCard: 'border-emerald-500/60 bg-emerald-500/10 shadow-[0_0_20px_rgba(16,185,129,0.16)]',
    completeCard: 'border-emerald-500/30 bg-[#111827]',
    activeAvatar: 'border-emerald-400 bg-emerald-500/25 text-emerald-200',
    completeAvatar: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
    pulseDot: 'bg-emerald-400',
    pingDot: 'bg-emerald-400',
    activeLabel: 'text-emerald-300',
    connectorDone: 'bg-emerald-500/70',
  },
  rose: {
    activeCard: 'border-rose-500/60 bg-rose-500/10 shadow-[0_0_20px_rgba(244,63,94,0.16)]',
    completeCard: 'border-rose-500/30 bg-[#111827]',
    activeAvatar: 'border-rose-400 bg-rose-500/25 text-rose-200',
    completeAvatar: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
    pulseDot: 'bg-rose-400',
    pingDot: 'bg-rose-400',
    activeLabel: 'text-rose-300',
    connectorDone: 'bg-rose-500/70',
  },
};

const STAGE_SUMMARY_TEXT: Record<PipelineStage, string> = {
  idle: 'Awaiting Launch',
  weather: 'Checking Open-Meteo Forecast',
  mastermind: 'Stage 1/4 · Mastermind Blueprinting',
  workhorse_v1: 'Stage 2/4 · Workhorse Drafting v1',
  devils_advocate: "Stage 3/4 · Devil's Advocate Auditing",
  workhorse_v2: 'Stage 4/4 · Workhorse Reconciling v2',
  complete: 'All 4 Stages Verified',
  error: 'Pipeline Halted',
};

export const PipelineStepper: React.FC<PipelineStepperProps> = ({ warRoom }) => {
  const { stepStatuses, progressPct } = useMemo(() => {
    const statuses = STEPS.map((s) => getStepStatus(s.id, warRoom));
    const completedCount = statuses.filter((st) => st === 'complete').length;
    const hasActive = statuses.some((st) => st === 'active');
    const pct =
      warRoom.stage === 'complete'
        ? 100
        : hasActive
          ? Math.min(95, Math.round(((completedCount + 0.5) / STEPS.length) * 100))
          : Math.round((completedCount / STEPS.length) * 100);
    return { stepStatuses: statuses, progressPct: pct };
  }, [warRoom]);

  return (
    <section
      aria-label="Live Agent Trio Pipeline Stepper"
      className="rounded-2xl border border-slate-800 bg-[#111827] p-4 sm:px-5 sm:py-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-xs font-semibold tracking-wide text-slate-200">
            Agent Trio Orchestration Pipeline
          </span>
          {warRoom.stage === 'weather' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" />
              </span>
              <span>Querying Open-Meteo...</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="text-slate-400">{STAGE_SUMMARY_TEXT[warRoom.stage]}</span>
          <span className="font-semibold text-slate-200">{progressPct}%</span>
        </div>
      </div>

      {/* Linear top progress hairline */}
      <div className="mb-3.5 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div
          className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-emerald-400 to-rose-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, idx) => {
          const status = stepStatuses[idx];
          const styles = ACCENT_STYLES[step.accent];
          const Icon = step.Icon;

          return (
            <div key={step.id} className="relative flex items-center">
              <div
                className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                  status === 'active'
                    ? styles.activeCard
                    : status === 'complete'
                      ? styles.completeCard
                      : status === 'error'
                        ? 'border-rose-500/50 bg-rose-500/10'
                        : 'border-slate-800/90 bg-[#0B0F19]/60'
                }`}
              >
                {/* Avatar / Status Node */}
                <div
                  className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold ${
                    status === 'active'
                      ? styles.activeAvatar
                      : status === 'complete'
                        ? styles.completeAvatar
                        : status === 'error'
                          ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {status === 'complete' ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <span>{step.code}</span>
                  )}

                  {status === 'active' && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                      <span
                        className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${styles.pingDot}`}
                      />
                      <span
                        className={`relative inline-flex h-2.5 w-2.5 rounded-full ${styles.pulseDot}`}
                      />
                    </span>
                  )}
                </div>

                {/* Label & Subtext */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate font-display text-xs font-semibold ${
                        status === 'active'
                          ? styles.activeLabel
                          : status === 'complete'
                            ? 'text-slate-100'
                            : status === 'error'
                              ? 'text-rose-300'
                              : 'text-slate-400'
                      }`}
                    >
                      {idx + 1}. {step.label}
                    </span>
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        status === 'active'
                          ? `${styles.activeLabel} animate-pulse`
                          : status === 'complete'
                            ? styles.activeLabel
                            : 'text-slate-400'
                      }`}
                    />
                  </div>
                  <p className="truncate text-[11px] text-slate-400">{step.subtitle}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
