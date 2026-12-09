import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudSun,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import type { CurrencyCode, WarRoomState } from '../types.ts';
import { formatCurrency } from '../utils/formatters.ts';

interface WarRoomLogProps {
  state: WarRoomState;
  currency: CurrencyCode;
  targetBudget: number;
}

const TRAP_LABELS: Record<string, string> = {
  BUFFER_CHECK: 'Buffer Check',
  RESERVE_CHECK: 'Reserve Check',
  HIDDEN_COST_CHECK: 'Hidden-Cost Check',
  CAPACITY_MATH: 'Budget Math',
  WEATHER_TIMING: 'Weather / Timing',
  TIME_WINDOW: 'Time Window Check',
  SHIFT_ESSENTIALS: 'Shift Essentials',
};

export const WarRoomLog: React.FC<WarRoomLogProps> = ({
  state,
  currency,
  targetBudget,
}) => {
  const { stage, mastermind, workhorseV1, devilsAdvocate, workhorseV2, error } = state;

  const v1BudgetDelta = useMemo(
    () => (workhorseV1 ? workhorseV1.totalBudgetAllocated - targetBudget : 0),
    [workhorseV1, targetBudget]
  );

  return (
    <aside
      aria-label="Live Agent Trio Sync"
      className="rounded-2xl border border-slate-800 bg-[#111827]"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Live Agent Trio Sync
          </h2>
          <p className="text-xs text-slate-400">
            2-round structured debate &amp; v1 → v2 diff audit trail
          </p>
        </div>
        {stage !== 'idle' && stage !== 'complete' && stage !== 'error' && (
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400 shrink-0" />
        )}
      </div>

      <div className="divide-y divide-slate-800/80 p-5 space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <div className="flex items-center gap-1.5 font-semibold text-rose-300">
              <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
              <span>Agent Pipeline Error</span>
            </div>
            <p className="mt-1">{error}</p>
          </div>
        )}

        {stage === 'idle' && !mastermind && (
          <div className="py-8 text-center">
            <p className="text-xs font-medium text-slate-300">
              Launch the Agent Trio to watch Mastermind, Workhorse, and Devil&apos;s Advocate debate and harden your event plan in real time.
            </p>
          </div>
        )}

        {/* STEP 1: MASTERMIND */}
        {(mastermind || stage === 'mastermind') && (
          <section className="pt-1 first:pt-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-indigo-400/40 bg-indigo-500/20 font-mono text-[11px] font-bold text-indigo-300 shadow-[0_0_12px_rgba(99,102,241,0.25)]"
                >
                  M
                </span>
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-indigo-300">
                  1. Mastermind · Architect
                </h3>
              </div>
              {mastermind ? (
                <span className="text-[11px] font-medium text-emerald-400 whitespace-nowrap">
                  Blueprint Ready
                </span>
              ) : (
                <span className="text-[11px] font-medium text-indigo-400 whitespace-nowrap">
                  Analyzing...
                </span>
              )}
            </div>

            {mastermind ? (
              <div className="mt-3 space-y-2.5 text-xs text-slate-300">
                <div className="rounded-xl border border-slate-800 bg-[#0B0F19]/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <CloudSun className="h-3.5 w-3.5 text-amber-400" />
                      {mastermind.dayOfWeek} · {mastermind.seasonContext}
                    </span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                        mastermind.weatherRiskLevel === 'High'
                          ? 'border border-rose-500/30 bg-rose-500/15 text-rose-300'
                          : mastermind.weatherRiskLevel === 'Moderate'
                            ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                            : 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {mastermind.weatherRiskLevel} Weather Risk
                    </span>
                  </div>
                  <p className="mt-2 text-slate-300 leading-relaxed">
                    {mastermind.weatherAdvisory}
                  </p>
                  {mastermind.shiftAdvisory && (
                    <p className="mt-2 border-t border-slate-800 pt-2 text-slate-300 leading-relaxed">
                      <span className="font-semibold text-slate-100">Shift Plan: </span>
                      {mastermind.shiftAdvisory}
                    </p>
                  )}
                  {mastermind.venueStrategy && (
                    <p className="mt-2 border-t border-slate-800 pt-2 text-slate-300 leading-relaxed">
                      <span className="font-semibold text-slate-100">Venue Strategy: </span>
                      {mastermind.venueStrategy}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 px-0.5">
                  <span>Budget Density:</span>
                  <span className="font-mono font-semibold text-slate-100 tabular-nums">
                    {formatCurrency(mastermind.budgetPerHead, currency)} / guest
                  </span>
                </div>
                <p className="text-slate-300 leading-relaxed">
                  {mastermind.feasibilityVerdict}
                </p>
              </div>
            ) : (
              <div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-800/80" />
            )}
          </section>
        )}

        {/* STEP 2: WORKHORSE DRAFT v1 */}
        {(workhorseV1 || stage === 'workhorse_v1') && (
          <section className="pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/20 font-mono text-[11px] font-bold text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                >
                  W
                </span>
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-emerald-300">
                  2. Workhorse · Draft v1
                </h3>
              </div>
              {workhorseV1 ? (
                <span className="font-mono text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                  {formatCurrency(workhorseV1.totalBudgetAllocated, currency)}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-emerald-400 whitespace-nowrap">
                  Drafting...
                </span>
              )}
            </div>

            {workhorseV1 ? (
              <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-[#0B0F19]/80 p-3 text-xs text-slate-300">
                <p className="leading-relaxed">{workhorseV1.summary}</p>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400 tabular-nums">
                  <span>{workhorseV1.schedule.length} sessions</span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span>{workhorseV1.budgetItems.length} cost categories</span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span>
                    v1 Delta:{' '}
                    {v1BudgetDelta >= 0 ? '+' : ''}
                    {formatCurrency(v1BudgetDelta, currency)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-3 h-16 animate-pulse rounded-xl bg-slate-800/80" />
            )}
          </section>
        )}

        {/* STEP 3: DEVIL'S ADVOCATE */}
        {(devilsAdvocate || stage === 'devils_advocate') && (
          <section className="pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-rose-400/40 bg-rose-500/20 font-mono text-[11px] font-bold text-rose-300 shadow-[0_0_12px_rgba(244,63,94,0.25)]"
                >
                  DA
                </span>
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-rose-300">
                  3. Devil&apos;s Advocate · Audit
                </h3>
              </div>
              {devilsAdvocate ? (
                <span className="rounded-md border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-300 tabular-nums whitespace-nowrap">
                  {devilsAdvocate.flags.length} Flags Caught
                </span>
              ) : (
                <span className="text-[11px] font-medium text-rose-400 whitespace-nowrap">
                  Auditing Traps...
                </span>
              )}
            </div>

            {devilsAdvocate ? (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs font-medium text-slate-200 leading-relaxed">
                  {devilsAdvocate.overallVerdict}
                </p>

                <div className="space-y-2">
                  {devilsAdvocate.flags.map((flag, idx) => (
                    <div
                      key={`${flag.id}-${idx}`}
                      className={`rounded-xl border p-3 text-xs ${
                        flag.severity === 'Critical'
                          ? 'border-rose-500/30 bg-rose-500/10'
                          : 'border-amber-500/30 bg-amber-500/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            flag.severity === 'Critical'
                              ? 'text-rose-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {flag.severity === 'Critical' ? (
                            <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                          )}
                          <span>{TRAP_LABELS[flag.trapType] || flag.trapType}</span>
                        </span>
                        <span className="text-[10px] font-medium text-slate-400">
                          {flag.source}
                        </span>
                      </div>
                      <div className="mt-1 font-semibold text-slate-100">
                        {flag.title}
                      </div>
                      <p className="mt-0.5 text-slate-300 leading-relaxed">
                        {flag.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 h-24 animate-pulse rounded-xl bg-rose-500/10" />
            )}
          </section>
        )}

        {/* STEP 4: WORKHORSE FINAL v2 DIFF HIGHLIGHTS */}
        {(workhorseV2 || stage === 'workhorse_v2') && (
          <section className="pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-500/20 font-mono text-[11px] font-bold text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                >
                  W
                </span>
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-emerald-300">
                  4. Workhorse · Final v2 Diffs
                </h3>
              </div>
              {workhorseV2 ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 whitespace-nowrap">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  100% Balanced
                </span>
              ) : (
                <span className="text-[11px] font-medium text-emerald-400 whitespace-nowrap">
                  Reconciling v2...
                </span>
              )}
            </div>

            {workhorseV2 ? (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-slate-300 leading-relaxed">
                  {workhorseV2.reconciliationNote}
                </p>
                <div className="space-y-2">
                  {workhorseV2.diffs.map((diff, idx) => (
                    <div
                      key={`${diff.id}-${idx}`}
                      className="rounded-xl border border-slate-800 bg-[#0B0F19]/80 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                        <span>
                          {diff.area} · {diff.label}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-rose-300 line-through">
                          {diff.oldValue}
                        </span>
                        <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300">
                          {diff.newValue}
                        </span>
                      </div>
                      <p className="mt-1.5 text-slate-300">{diff.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-3 h-24 animate-pulse rounded-xl bg-emerald-500/10" />
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
