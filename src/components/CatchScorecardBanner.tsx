import React, { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Clock, ShieldCheck, Wrench } from 'lucide-react';
import type { CatchScorecard, CurrencyCode } from '../types.ts';
import { formatCurrency } from '../utils/formatters.ts';

interface CatchScorecardBannerProps {
  scorecard: CatchScorecard;
  currency: CurrencyCode;
  previousScorecard?: CatchScorecard;
}

export const CatchScorecardBanner: React.FC<CatchScorecardBannerProps> = ({
  scorecard,
  currency,
  previousScorecard,
}) => {
  const formattedMetrics = useMemo(
    () => ({
      overrunText: formatCurrency(scorecard.budgetOverrunPrevented, currency),
      contingencyAmountText: formatCurrency(scorecard.contingencyAmountSecured, currency),
      prevOverrunText: previousScorecard
        ? formatCurrency(previousScorecard.budgetOverrunPrevented, currency)
        : null,
    }),
    [scorecard, currency, previousScorecard]
  );
  const { overrunText, contingencyAmountText, prevOverrunText } = formattedMetrics;

  return (
    <section
      aria-label="Single AI vs. Agent Trio Catch Scorecard"
      className="rounded-2xl border border-slate-800 bg-[#111827]"
    >
      <div className="flex flex-col gap-1 border-b border-slate-800 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Single AI vs. Agent Trio — Catch Scorecard
          </h2>
          {previousScorecard && (
            <span className="text-xs font-medium text-amber-300">
              · Before → After Chaos Impact
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-slate-400 tabular-nums">
          Caught &amp; Fixed:{' '}
          <span className="font-semibold text-emerald-400">
            {overrunText} risk exposure prevented
          </span>{' '}
          · {scorecard.timingClashesResolved} timing clashes resolved ·{' '}
          {scorecard.forgottenEssentialsAdded} forgotten essentials added ·{' '}
          {scorecard.contingencyPercentSecured.toFixed(0)}% contingency secured
        </p>
      </div>

      <div className="grid grid-cols-2 divide-y divide-slate-800 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>Budget Risk Prevented</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
            {overrunText}
          </div>
          {previousScorecard ? (
            <div className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="line-through text-rose-400/90">
                {prevOverrunText}
              </span>
              <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
              <span className="font-semibold text-emerald-400">{overrunText}</span>
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-slate-400">
              v1 overrun &amp; hidden exposure caught
            </div>
          )}
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            <span>Timing Clashes Resolved</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
            {scorecard.timingClashesResolved}
          </div>
          {previousScorecard ? (
            <div className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="line-through text-rose-400/90">
                {previousScorecard.timingClashesResolved}
              </span>
              <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
              <span className="font-semibold text-indigo-300">
                {scorecard.timingClashesResolved} resolved
              </span>
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-slate-400">
              Setup, teardown &amp; transition buffers
            </div>
          )}
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Wrench className="h-3.5 w-3.5 text-amber-400" />
            <span>Essentials Added</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-white tabular-nums">
            {scorecard.forgottenEssentialsAdded}
          </div>
          {previousScorecard ? (
            <div className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="line-through text-rose-400/90">
                {previousScorecard.forgottenEssentialsAdded}
              </span>
              <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
              <span className="font-semibold text-amber-300">
                {scorecard.forgottenEssentialsAdded} essentials
              </span>
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-slate-400">
              Power, permits, GST, transport, AV test
            </div>
          )}
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Contingency Secured</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-emerald-400 tabular-nums">
            {scorecard.contingencyPercentSecured.toFixed(1)}%
          </div>
          {previousScorecard ? (
            <div className="mt-0.5 flex items-center gap-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="line-through text-rose-400/90">
                {previousScorecard.contingencyPercentSecured.toFixed(1)}%
              </span>
              <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
              <span className="font-semibold text-emerald-400">
                {contingencyAmountText}
              </span>
            </div>
          ) : (
            <div className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
              {contingencyAmountText} reserve
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
