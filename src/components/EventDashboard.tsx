import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Clock,
  Flame,
  GitBranch,
  Layers,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Star,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BudgetItem,
  ChaosSummary,
  ChecklistItem,
  CurrencyCode,
  EventExecutionFeedback,
  ScheduleItem,
  WorkhorsePlan,
} from '../types.ts';
import { formatCurrency, getCurrencySymbol } from '../utils/formatters.ts';
import { normalizeTo12Hour } from '../utils/timeUtils.ts';

interface EventDashboardProps {
  plan: WorkhorsePlan | null;
  targetBudget: number;
  currency: CurrencyCode;
  isRunning: boolean;
  lockedBudgetCategories: Set<string>;
  lockedScheduleIds: Set<string>;
  onToggleBudgetLock: (category: string) => void;
  onToggleScheduleLock: (id: string) => void;
  onEditBudgetCost: (id: string, newCost: number) => void;
  onToggleChecklistItem: (id: string) => void;
  onRebalanceUnlocked: () => void;
  hasPendingBudgetEdits: boolean;
  chaosSummary?: ChaosSummary;
  showChaosBanner?: boolean;
  onDismissChaosBanner?: () => void;
  onResetToOriginalPlan?: () => void;
  previousBudget?: number;
  previousGuests?: number;
  currentGuests?: number;
  eventFeedback: EventExecutionFeedback | null;
  onOpenExecutionModal: () => void;
}

type TabId = 'timeline' | 'budget' | 'checklist';

const BAR_COLORS = [
  '#4F46E5', // indigo-600
  '#0EA5E9', // sky-500
  '#10B981', // emerald-500
  '#F59E0B', // amber-500
  '#8B5CF6', // violet-500
  '#14B8A6', // teal-500
  '#64748B', // slate-500
  '#EC4899', // pink-500
];

const PHASES: Array<ChecklistItem['phase']> = [
  'Pre-Event',
  'Setup',
  'Live Event',
  'Teardown',
];

export const EventDashboard: React.FC<EventDashboardProps> = ({
  plan,
  targetBudget,
  currency,
  isRunning,
  lockedBudgetCategories,
  lockedScheduleIds,
  onToggleBudgetLock,
  onToggleScheduleLock,
  onEditBudgetCost,
  onToggleChecklistItem,
  onRebalanceUnlocked,
  hasPendingBudgetEdits,
  chaosSummary,
  showChaosBanner,
  onDismissChaosBanner,
  onResetToOriginalPlan,
  previousBudget,
  previousGuests,
  currentGuests,
  eventFeedback,
  onOpenExecutionModal,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('timeline');
  const [phaseFilter, setPhaseFilter] = useState<'All' | ChecklistItem['phase']>('All');

  const budgetStats = useMemo(() => {
    if (!plan) return { sum: 0, diff: 0, lockedSum: 0 };
    const sum = plan.budgetItems.reduce((acc, item) => acc + (Number(item.cost) || 0), 0);
    const lockedSum = plan.budgetItems
      .filter((item) => lockedBudgetCategories.has(item.category))
      .reduce((acc, item) => acc + (Number(item.cost) || 0), 0);
    return {
      sum,
      diff: sum - targetBudget,
      lockedSum,
    };
  }, [plan, targetBudget, lockedBudgetCategories]);

  const scheduleStats = useMemo(() => {
    if (!plan) {
      return {
        totalDurationMinutes: 0,
        totalBufferMinutes: 0,
        lockedCount: lockedScheduleIds.size,
        shiftedCount: 0,
        addedCount: 0,
        compressedCount: 0,
      };
    }
    let totalDurationMinutes = 0;
    let totalBufferMinutes = 0;
    let shiftedCount = 0;
    let addedCount = 0;
    let compressedCount = 0;

    for (const item of plan.schedule) {
      totalDurationMinutes += Number(item.durationMinutes) || 0;
      totalBufferMinutes += Number(item.bufferMinutes) || 0;
      if (item.changeType === 'shifted') shiftedCount++;
      else if (item.changeType === 'added') addedCount++;
      else if (item.changeType === 'compressed') compressedCount++;
    }

    return {
      totalDurationMinutes,
      totalBufferMinutes,
      lockedCount: lockedScheduleIds.size,
      shiftedCount,
      addedCount,
      compressedCount,
    };
  }, [plan, lockedScheduleIds]);

  const budgetDiffMap = useMemo(() => {
    const map = new Map<string, { hasPrevCost: boolean; costDelta: number; computedPct: number }>();
    if (!plan) return map;
    for (const item of plan.budgetItems) {
      const computedPct =
        budgetStats.sum > 0 ? (item.cost / budgetStats.sum) * 100 : item.percentage;
      const hasPrevCost =
        item.previousCost !== undefined && item.previousCost !== item.cost;
      const costDelta =
        item.previousCost !== undefined ? item.cost - item.previousCost : 0;
      map.set(item.id, { hasPrevCost, costDelta, computedPct });
    }
    return map;
  }, [plan, budgetStats.sum]);

  const checklistStats = useMemo(() => {
    if (!plan) return { total: 0, completed: 0, pct: 0 };
    const total = plan.checklist.length;
    const completed = plan.checklist.filter((c) => c.completed).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct };
  }, [plan]);

  const filteredChecklistByPhase = useMemo(() => {
    if (!plan) return [];
    return PHASES.filter((p) => phaseFilter === 'All' || phaseFilter === p)
      .map((phase) => ({
        phase,
        items: plan.checklist.filter((c) => c.phase === phase),
      }))
      .filter((group) => group.items.length > 0);
  }, [plan, phaseFilter]);

  const handleSelectTimelineTab = useCallback(() => setActiveTab('timeline'), []);
  const handleSelectBudgetTab = useCallback(() => setActiveTab('budget'), []);
  const handleSelectChecklistTab = useCallback(() => setActiveTab('checklist'), []);

  if (!plan) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-[#111827] p-6">
        <div className="flex items-center gap-2 border-b border-slate-800 pb-4">
          <Layers className="h-4 w-4 text-indigo-400" />
          <h2 className="font-display text-base font-semibold text-slate-100">
            Actionable Event Dashboard
          </h2>
        </div>
        <div className="py-12 text-center">
          <p className="text-sm font-medium text-slate-200">
            {isRunning
              ? 'The Agent Trio is assembling your schedule, budget, and operational checklist...'
              : 'Configure your event parameters above and launch the Agent Trio.'}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Mastermind blueprints the context, Workhorse drafts v1, Devil&apos;s Advocate catches silent traps, and Workhorse reconciles Final v2.
          </p>
          {isRunning && (
            <div className="mx-auto mt-6 max-w-md space-y-2.5">
              <div className="h-10 animate-pulse rounded-xl bg-slate-800/80" />
              <div className="h-10 animate-pulse rounded-xl bg-slate-800/80" />
              <div className="h-10 animate-pulse rounded-xl bg-slate-800/80" />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#111827]">
      {/* Chaos Mode Active Banner (above tabs) */}
      {showChaosBanner && chaosSummary && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-5 py-3"
        >
          <div className="flex min-w-0 items-start gap-2.5 text-xs text-amber-100">
            <Flame className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <span className="font-display font-semibold text-amber-200">
                {chaosSummary.headline}:{' '}
              </span>
              <span className="font-medium text-amber-100/90">
                {chaosSummary.details.join(' • ')}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onResetToOriginalPlan && (
              <button
                type="button"
                disabled={isRunning}
                onClick={onResetToOriginalPlan}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-[#0B0F19] px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/20 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset to Original Plan</span>
              </button>
            )}
            {onDismissChaosBanner && (
              <button
                type="button"
                aria-label="Dismiss chaos summary banner"
                onClick={onDismissChaosBanner}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-amber-300 transition-colors hover:bg-amber-500/20 hover:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3.5">
        <div
          role="tablist"
          aria-label="Event Plan Views"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0B0F19] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'timeline'}
            onClick={handleSelectTimelineTab}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              activeTab === 'timeline'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-indigo-400" />
            <span>Run-of-Show Timeline</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              ({plan.schedule.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'budget'}
            onClick={handleSelectBudgetTab}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              activeTab === 'budget'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wallet className="h-3.5 w-3.5 text-emerald-400" />
            <span>Budget Split</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              ({plan.budgetItems.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'checklist'}
            onClick={handleSelectChecklistTab}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
              activeTab === 'checklist'
                ? 'bg-slate-800 text-slate-100 shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5 text-amber-400" />
            <span>Smart Checklist</span>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              ({checklistStats.completed}/{checklistStats.total})
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(lockedBudgetCategories.size > 0 || lockedScheduleIds.size > 0 || hasPendingBudgetEdits) && (
            <button
              type="button"
              disabled={isRunning}
              onClick={onRebalanceUnlocked}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRunning ? 'animate-spin' : ''}`} />
              <span>Rebalance Unlocked Items</span>
            </button>
          )}

          {eventFeedback ? (
            <button
              type="button"
              onClick={onOpenExecutionModal}
              title="Click to view or edit your post-event feedback"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Executed</span>
              <span aria-hidden="true" className="text-emerald-400">
                •
              </span>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="font-mono tabular-nums text-slate-100">
                {eventFeedback.rating}/5
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isRunning}
              onClick={onOpenExecutionModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Mark Event Executed</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: RUN-OF-SHOW TIMELINE */}
      {activeTab === 'timeline' && (
        <div className="p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Chronological schedule with setup/cleanup windows &amp; speaker transition buffers. Lock any block to freeze its timing during re-runs.
            </span>
            <span
              className="font-mono text-slate-300 tabular-nums"
              title={`${scheduleStats.totalDurationMinutes} min scheduled · ${scheduleStats.totalBufferMinutes} min buffers`}
            >
              {scheduleStats.lockedCount} locked block(s)
            </span>
          </div>

          {/* Connected Vertical Timeline Rail */}
          <div className="relative pl-8 sm:pl-10 space-y-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-5 bottom-5 left-[11px] sm:left-[15px] w-px bg-gradient-to-b from-indigo-500/70 via-slate-700 to-emerald-500/70"
            />

            {plan.schedule.map((item: ScheduleItem, idx: number) => {
              const isLocked = lockedScheduleIds.has(item.id) || Boolean(item.isLocked);
              const hasContingency = Boolean(item.contingencyPlanB && item.contingencyPlanB.trim().length > 0);
              const isShiftedOrCompressed =
                (item.changeType === 'shifted' || item.changeType === 'compressed') &&
                Boolean(item.previousTimeRange);
              const isAdded = item.changeType === 'added';
              const isHighRisk = item.riskLevel === 'High';

              const nodeDotClass = isLocked
                ? 'bg-indigo-400 shadow-[0_0_12px_rgba(129,140,248,0.85)]'
                : isAdded
                  ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
                  : isShiftedOrCompressed
                    ? 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.85)]'
                    : isHighRisk
                      ? 'bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,0.85)]'
                      : 'bg-indigo-400 shadow-[0_0_10px_rgba(99,102,241,0.7)]';

              const nodeRingClass = isLocked
                ? 'border-indigo-500/60'
                : isAdded
                  ? 'border-emerald-500/60'
                  : isShiftedOrCompressed
                    ? 'border-amber-500/60'
                    : isHighRisk
                      ? 'border-rose-500/60'
                      : 'border-slate-700';

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className={`relative rounded-xl border p-4 transition-colors ${
                    isLocked
                      ? 'border-indigo-500/40 bg-indigo-500/10'
                      : isAdded
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : isShiftedOrCompressed
                          ? 'border-amber-500/35 bg-amber-500/10'
                          : 'border-slate-800 bg-[#0B0F19]/80 hover:border-slate-700'
                  }`}
                >
                  {/* Glowing Timeline Node */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-8 sm:-left-10 top-5 flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center rounded-full border bg-[#0B0F19] ${nodeRingClass}`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${nodeDotClass}`} />
                  </span>

                  <div className="grid grid-cols-1 gap-4 items-start md:grid-cols-[210px_1fr_auto]">
                    {/* Time Column */}
                    <div className="min-w-0">
                      {isShiftedOrCompressed && item.previousTimeRange && (
                        <div className="font-mono text-[11px] font-medium text-rose-400 line-through tabular-nums whitespace-nowrap">
                          {item.previousTimeRange}
                        </div>
                      )}
                      <div
                        className={`font-mono text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap ${
                          isShiftedOrCompressed || isAdded
                            ? 'text-emerald-300'
                            : 'text-slate-100'
                        }`}
                      >
                        {normalizeTo12Hour(item.startTime)} – {normalizeTo12Hour(item.endTime)}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-slate-400 tabular-nums">
                        <span>{item.durationMinutes} min</span>
                        {(item.dayOffset === 1 || item.endsNextDay) && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              •
                            </span>
                            <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/15 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-indigo-300 whitespace-nowrap">
                              Next Day
                            </span>
                          </>
                        )}
                        {item.changeType === 'shifted' && (
                          <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                            {item.changeDeltaLabel || 'Shifted'}
                          </span>
                        )}
                        {item.changeType === 'compressed' && (
                          <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/15 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-indigo-300 whitespace-nowrap">
                            {item.changeDeltaLabel || 'Compressed'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Session Body */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-semibold text-slate-100">
                          {item.title}
                        </h3>
                        {isAdded && (
                          <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                            Added (Chaos Mode)
                          </span>
                        )}
                        {isHighRisk && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-rose-300">
                            <ShieldAlert className="h-3 w-3" />
                            High Risk
                          </span>
                        )}
                      </div>

                      {/* Unboxed Metadata Line */}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        <span className="font-medium text-slate-200">{item.phase}</span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span>Owner: {item.owner}</span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-mono text-emerald-400 tabular-nums">
                          +{item.bufferMinutes}m buffer ({item.bufferNote})
                        </span>
                      </div>

                      {item.changeReason && item.changeType && item.changeType !== 'unchanged' && (
                        <p className="mt-1.5 text-xs font-medium text-slate-300">
                          <span className="text-amber-300">Chaos adjustment:</span> {item.changeReason}
                        </p>
                      )}
                    </div>

                    {/* Lock Toggle Button */}
                    <button
                      type="button"
                      onClick={() => onToggleScheduleLock(item.id)}
                      aria-pressed={isLocked}
                      aria-label={
                        isLocked
                          ? `Unlock schedule block ${item.title}`
                          : `Lock schedule block ${item.title}`
                      }
                      title={isLocked ? 'Unlock schedule block' : 'Lock schedule block'}
                      className={`justify-self-start md:justify-self-end inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        isLocked
                          ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                          : 'border-slate-700 bg-[#111827] text-slate-300 hover:border-slate-600 hover:text-slate-100'
                      }`}
                    >
                      {isLocked ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Locked</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Backup Option (Plan B) Card */}
                  {hasContingency && (
                    <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-sky-500/25 bg-sky-950/30 px-3 py-2 text-xs text-slate-200">
                      <GitBranch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <div className="min-w-0 leading-relaxed">
                        <span className="mr-2 inline-flex items-center rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300 whitespace-nowrap">
                          Backup Option (Plan B)
                        </span>
                        <span className="text-slate-300">{item.contingencyPlanB}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: BUDGET SPLIT */}
      {activeTab === 'budget' && (
        <div className="p-5">
          {/* Multi-Segment Color Bar Chart */}
          <div className="mb-5 rounded-xl border border-slate-800 bg-[#0B0F19]/80 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-display font-semibold text-slate-200">
                Budget Allocation Breakdown
              </span>
              <div className="flex flex-wrap items-center gap-2 font-mono text-slate-300 tabular-nums">
                {previousBudget !== undefined && previousBudget !== targetBudget && (
                  <span className="inline-flex items-center gap-1 text-xs">
                    <span className="text-rose-400 line-through">
                      {formatCurrency(previousBudget, currency)}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                  </span>
                )}
                <span>Target: {formatCurrency(targetBudget, currency)}</span>
                {previousGuests !== undefined && currentGuests !== undefined && previousGuests !== currentGuests && (
                  <span className="text-amber-300">
                    ({previousGuests} → {currentGuests} guests)
                  </span>
                )}
              </div>
            </div>

            <div className="flex h-4 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-900">
              {plan.budgetItems.map((item, idx) => {
                const widthPct =
                  budgetStats.sum > 0
                    ? Math.max(0, (item.cost / budgetStats.sum) * 100)
                    : 0;
                return (
                  <div
                    key={`${item.id}-${idx}`}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                    }}
                    title={`${item.category}: ${formatCurrency(item.cost, currency)} (${item.percentage.toFixed(1)}%)`}
                    className="h-full border-r border-[#0B0F19]/70 transition-all duration-200 first:rounded-l-full last:rounded-r-full last:border-r-0"
                  />
                );
              })}
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {plan.budgetItems.map((item, idx) => (
                <div
                  key={`${item.id}-legend-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#111827]/70 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs"
                      style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                    />
                    <span className="truncate font-medium text-slate-200">
                      {item.category}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span className="text-slate-300">
                      {formatCurrency(item.cost, currency)}
                    </span>
                    <span className="text-slate-400">
                      {item.percentage.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pending Override Variance Notice */}
          {budgetStats.diff !== 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="tabular-nums">
                  Edited budget sum is{' '}
                  <strong className="text-amber-200">
                    {formatCurrency(budgetStats.sum, currency)}
                  </strong>{' '}
                  (
                  {budgetStats.diff > 0
                    ? `+${formatCurrency(budgetStats.diff, currency)} over`
                    : `${formatCurrency(Math.abs(budgetStats.diff), currency)} under`}{' '}
                  target). Click Rebalance to let the Agent Trio adjust unlocked items.
                </span>
              </div>
              <button
                type="button"
                disabled={isRunning}
                onClick={onRebalanceUnlocked}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <RefreshCw className={`h-3 w-3 ${isRunning ? 'animate-spin' : ''}`} />
                <span>Rebalance Unlocked Items</span>
              </button>
            </div>
          )}

          {/* Budget Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0B0F19]/60">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B0F19] text-xs font-semibold text-slate-400">
                  <th className="px-4 py-3">Category &amp; Scope</th>
                  <th className="px-4 py-3 text-right">
                    Estimated Cost ({getCurrencySymbol(currency)})
                  </th>
                  <th className="px-4 py-3 text-right">% of Total</th>
                  <th className="px-4 py-3 text-right">Override Lock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {plan.budgetItems.map((item: BudgetItem, idx: number) => {
                  const isLocked = lockedBudgetCategories.has(item.category);
                  const diffEntry = budgetDiffMap.get(item.id);
                  const computedPct = diffEntry?.computedPct ?? item.percentage;
                  const hasPrevCost = diffEntry?.hasPrevCost ?? false;
                  const costDelta = diffEntry?.costDelta ?? 0;

                  return (
                    <tr
                      key={`${item.id}-${idx}`}
                      className={`transition-colors ${
                        isLocked ? 'bg-indigo-500/10' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                            }}
                          />
                          <span className="font-semibold text-slate-100">
                            {item.category}
                          </span>
                          {item.isContingency && (
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                              Reserve
                            </span>
                          )}
                          {item.isEssentialHiddenCost && !item.isContingency && (
                            <span className="rounded-md border border-indigo-500/30 bg-indigo-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                              Essential Added
                            </span>
                          )}
                          {item.isChaosAdded && (
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                              Added (Chaos Mode)
                            </span>
                          )}
                        </div>
                        <p className="mt-1 pl-4 text-xs text-slate-400">
                          {item.description}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        {hasPrevCost && item.previousCost !== undefined && (
                          <div className="mb-1 flex items-center justify-end gap-1.5 font-mono text-[11px] tabular-nums">
                            <span className="text-slate-400 line-through">
                              {formatCurrency(item.previousCost, currency)}
                            </span>
                            <span
                              className={`font-semibold ${
                                costDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {costDelta > 0 ? '+' : '-'}
                              {formatCurrency(Math.abs(costDelta), currency)}
                            </span>
                          </div>
                        )}
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className="font-mono text-xs text-slate-400">
                            {getCurrencySymbol(currency)}
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            disabled={isLocked || isRunning}
                            aria-label={`Cost for ${item.category}`}
                            value={item.cost}
                            onChange={(e) =>
                              onEditBudgetCost(
                                item.id,
                                Math.max(0, Number(e.target.value))
                              )
                            }
                            className={`w-28 rounded-lg border px-2.5 py-1 text-right font-mono text-sm font-medium tabular-nums focus:outline-none ${
                              isLocked
                                ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200 cursor-not-allowed'
                                : 'border-slate-700 bg-[#0B0F19] text-slate-100 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20'
                            }`}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right align-middle font-mono text-xs font-medium text-slate-300 tabular-nums">
                        {computedPct.toFixed(1)}%
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        <button
                          type="button"
                          onClick={() => onToggleBudgetLock(item.category)}
                          aria-pressed={isLocked}
                          aria-label={
                            isLocked
                              ? `Unlock budget category ${item.category}`
                              : `Lock budget category ${item.category}`
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                            isLocked
                              ? 'border-indigo-500/40 bg-indigo-500/20 text-indigo-200'
                              : 'border-slate-700 bg-[#111827] text-slate-300 hover:border-slate-600 hover:text-slate-100'
                          }`}
                        >
                          {isLocked ? (
                            <>
                              <Lock className="h-3 w-3" />
                              <span>Locked</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3 w-3" />
                              <span>Lock</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-800 bg-[#0B0F19] font-semibold text-slate-100">
                  <td className="px-4 py-3 text-xs">
                    Total Reconciled Allocation
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                    {formatCurrency(budgetStats.sum, currency)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {budgetStats.sum === targetBudget ? (
                      <span className="text-emerald-400">100.0%</span>
                    ) : (
                      <span className="text-amber-400">
                        {((budgetStats.sum / Math.max(1, targetBudget)) * 100).toFixed(1)}%
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-normal text-slate-400 tabular-nums">
                    {lockedBudgetCategories.size} locked
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SMART CHECKLIST */}
      {activeTab === 'checklist' && (
        <div className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter checklist by phase"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800 bg-[#0B0F19] p-1"
            >
              {(['All', ...PHASES] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={phaseFilter === p}
                  onClick={() => setPhaseFilter(p)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    phaseFilter === p
                      ? 'bg-slate-800 text-slate-100 shadow-xs'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${checklistStats.pct}%` }}
                />
              </div>
              <span className="font-mono text-xs font-medium text-slate-300 tabular-nums">
                {checklistStats.completed}/{checklistStats.total} ({checklistStats.pct}%)
              </span>
            </div>
          </div>

          <div className="space-y-5">
            {filteredChecklistByPhase.map(({ phase, items }) => (
              <div key={phase}>
                <h3 className="mb-2 flex items-center justify-between border-b border-slate-800 pb-1.5 font-display text-xs font-semibold text-slate-200">
                  <span>{phase}</span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {items.filter((i) => i.completed).length}/{items.length}
                  </span>
                </h3>
                <div className="divide-y divide-slate-800/70">
                  {items.map((item, idx) => (
                    <button
                      key={`${item.id}-${idx}`}
                      type="button"
                      aria-pressed={item.completed}
                      onClick={() => onToggleChecklistItem(item.id)}
                      className="flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-slate-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    >
                      <div className="flex items-start gap-3">
                        {item.completed ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-sm ${
                                item.completed
                                  ? 'text-slate-400 line-through'
                                  : 'font-medium text-slate-200'
                              }`}
                            >
                              {item.task}
                            </span>
                            {item.isChaosAdded && (
                              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                                Added (Chaos Mode)
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">
                            Owner: {item.owner}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          item.priority === 'High'
                            ? 'border border-rose-500/30 bg-rose-500/15 text-rose-300'
                            : item.priority === 'Medium'
                              ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                              : 'border border-slate-700 bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
