import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { TopNav } from './components/TopNav.tsx';
import { ControlBar } from './components/ControlBar.tsx';
import { CatchScorecardBanner } from './components/CatchScorecardBanner.tsx';
import { EventDashboard } from './components/EventDashboard.tsx';
import { WarRoomLog } from './components/WarRoomLog.tsx';
import { PromptInspectorDrawer } from './components/PromptInspectorDrawer.tsx';
import { WeatherVenueStrip } from './components/WeatherVenueStrip.tsx';
import { PipelineStepper } from './components/PipelineStepper.tsx';
import { EventExecutionModal } from './components/EventExecutionModal.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import type {
  ChaosType,
  DevilsAdvocateOutput,
  EventExecutionFeedback,
  EventParams,
  EventraUserSession,
  LockedBudgetItem,
  LockedTimelineBlock,
  MastermindOutput,
  PipelineStage,
  WarRoomState,
  WeatherAnalysis,
  WorkhorsePlan,
  WorkhorseV2Result,
} from './types.ts';
import {
  buildCSVExport,
  buildMarkdownExport,
  getDefaultNextMonthDate,
  triggerFileDownload,
} from './utils/formatters.ts';

const INITIAL_PARAMS: EventParams = {
  eventType: 'College Tech Fest',
  city: 'Pune',
  eventDate: getDefaultNextMonthDate(),
  shiftType: 'day',
  startTime: '09:00 AM',
  endTime: '05:00 PM',
  endsNextDay: false,
  budget: 150000,
  currency: 'INR',
  guests: 250,
};

const INITIAL_WAR_ROOM: WarRoomState = {
  stage: 'idle',
  weather: null,
  mastermind: null,
  workhorseV1: null,
  devilsAdvocate: null,
  workhorseV2: null,
  error: null,
  lastUpdated: null,
};

const SESSION_STORAGE_KEY = 'eventra_user_session_v1';

function loadStoredSession(): EventraUserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EventraUserSession>;
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      typeof parsed.identifier === 'string' &&
      (parsed.authMethod === 'gmail' ||
        parsed.authMethod === 'phone' ||
        parsed.authMethod === 'guest')
    ) {
      return {
        name: parsed.name,
        identifier: parsed.identifier,
        authMethod: parsed.authMethod,
        signedInAt:
          typeof parsed.signedInAt === 'string'
            ? parsed.signedInAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState<EventraUserSession | null>(() => loadStoredSession());
  const [params, setParams] = useState<EventParams>(INITIAL_PARAMS);
  const [warRoom, setWarRoom] = useState<WarRoomState>(INITIAL_WAR_ROOM);
  const [promptsOpen, setPromptsOpen] = useState(false);

  const [lockedBudgetCategories, setLockedBudgetCategories] = useState<Set<string>>(
    () => new Set()
  );
  const [editedBudgetCategories, setEditedBudgetCategories] = useState<Set<string>>(
    () => new Set()
  );
  const [lockedScheduleIds, setLockedScheduleIds] = useState<Set<string>>(
    () => new Set()
  );
  const [baselineSnapshot, setBaselineSnapshot] = useState<{
    params: EventParams;
    warRoom: WarRoomState;
  } | null>(null);
  const [chaosBannerDismissed, setChaosBannerDismissed] = useState(false);
  const [eventFeedback, setEventFeedback] = useState<EventExecutionFeedback | null>(null);
  const [executionModalOpen, setExecutionModalOpen] = useState(false);
  const [feedbackToastVisible, setFeedbackToastVisible] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const isRunning =
    warRoom.stage === 'weather' ||
    warRoom.stage === 'mastermind' ||
    warRoom.stage === 'workhorse_v1' ||
    warRoom.stage === 'devils_advocate' ||
    warRoom.stage === 'workhorse_v2';

  const activePlan = useMemo(
    () => warRoom.workhorseV2?.plan ?? warRoom.workhorseV1,
    [warRoom.workhorseV2, warRoom.workhorseV1]
  );

  const collectLockedOverrides = useCallback(
    (plan: WorkhorsePlan | null, includeEditedBudget: boolean) => {
      const lockedBudgetItems: LockedBudgetItem[] = [];
      const lockedTimelineBlocks: LockedTimelineBlock[] = [];

      if (plan) {
        for (const item of plan.budgetItems) {
          if (
            lockedBudgetCategories.has(item.category) ||
            (includeEditedBudget && editedBudgetCategories.has(item.category))
          ) {
            lockedBudgetItems.push({
              category: item.category,
              cost: item.cost,
            });
          }
        }

        for (const block of plan.schedule) {
          if (lockedScheduleIds.has(block.id)) {
            lockedTimelineBlocks.push({
              id: block.id,
              title: block.title,
              startTime: block.startTime,
              endTime: block.endTime,
              dayOffset: block.dayOffset,
              durationMinutes: block.durationMinutes,
              bufferMinutes: block.bufferMinutes,
              owner: block.owner,
              phase: block.phase,
            });
          }
        }
      }

      return { lockedBudgetItems, lockedTimelineBlocks };
    },
    [lockedBudgetCategories, editedBudgetCategories, lockedScheduleIds]
  );

  const runPipeline = useCallback(
    async (
      runParams: EventParams,
      mode: 'full' | 'rebalance' | 'chaos' = 'full',
      options?: { chaosType?: ChaosType }
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const currentPlan = warRoom.workhorseV2?.plan ?? warRoom.workhorseV1;
      const chaosType = options?.chaosType ?? runParams.chaosType;
      const isInPlaceChaos = Boolean(chaosType && currentPlan);
      const effectiveMode: 'full' | 'rebalance' | 'chaos' = isInPlaceChaos
        ? 'chaos'
        : mode === 'chaos'
          ? 'full'
          : mode;

      if (isInPlaceChaos) {
        if (!baselineSnapshot) {
          setBaselineSnapshot({
            params: { ...params, chaosType: undefined, chaosNote: undefined },
            warRoom,
          });
        }
        setChaosBannerDismissed(false);
      } else if (effectiveMode === 'full') {
        setBaselineSnapshot(null);
        setChaosBannerDismissed(false);
        setEventFeedback(null);
        setExecutionModalOpen(false);
      }

      const { lockedBudgetItems, lockedTimelineBlocks } = collectLockedOverrides(
        currentPlan,
        effectiveMode === 'rebalance'
      );

      if (effectiveMode === 'rebalance' && editedBudgetCategories.size > 0) {
        setLockedBudgetCategories((prev) => {
          const next = new Set(prev);
          for (const cat of editedBudgetCategories) next.add(cat);
          return next;
        });
        setEditedBudgetCategories(new Set());
      }

      setWarRoom((prev) => ({
        stage:
          effectiveMode === 'rebalance' || effectiveMode === 'chaos'
            ? 'devils_advocate'
            : 'weather',
        weather:
          effectiveMode === 'rebalance' || effectiveMode === 'chaos'
            ? prev.weather
            : null,
        mastermind:
          effectiveMode === 'rebalance' || effectiveMode === 'chaos'
            ? prev.mastermind
            : null,
        workhorseV1:
          effectiveMode === 'rebalance'
            ? prev.workhorseV1
            : effectiveMode === 'chaos'
              ? currentPlan
              : null,
        devilsAdvocate: null,
        workhorseV2: null,
        error: null,
        lastUpdated: null,
      }));

      try {
        const res = await fetch('/api/plan/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            params: runParams,
            lockedBudgetItems,
            lockedTimelineBlocks,
            mode: effectiveMode,
            chaosType: isInPlaceChaos ? chaosType : undefined,
            previousPlan: isInPlaceChaos ? currentPlan : null,
            previousParams: isInPlaceChaos ? params : null,
            previousScorecard: isInPlaceChaos ? warRoom.workhorseV2?.scorecard ?? null : null,
            existingWeather:
              effectiveMode === 'rebalance' || effectiveMode === 'chaos'
                ? warRoom.weather
                : null,
            existingMastermind:
              effectiveMode === 'rebalance' || effectiveMode === 'chaos'
                ? warRoom.mastermind
                : null,
            existingV1:
              effectiveMode === 'rebalance'
                ? warRoom.workhorseV1
                : isInPlaceChaos
                  ? currentPlan
                  : null,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Server responded with status ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventType = 'message';
            let dataStr = '';

            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }

            if (!dataStr) continue;
            const payload = JSON.parse(dataStr);

            if (eventType === 'progress') {
              setWarRoom((prev) => ({
                ...prev,
                stage: payload.stage as PipelineStage,
              }));
            } else if (eventType === 'stage') {
              if (payload.stage === 'weather') {
                setWarRoom((prev) => ({
                  ...prev,
                  stage: 'mastermind',
                  weather: payload.data as WeatherAnalysis,
                }));
              } else if (payload.stage === 'mastermind') {
                setWarRoom((prev) => ({
                  ...prev,
                  stage: 'workhorse_v1',
                  mastermind: payload.data as MastermindOutput,
                }));
              } else if (payload.stage === 'workhorse_v1') {
                setWarRoom((prev) => ({
                  ...prev,
                  stage: 'devils_advocate',
                  workhorseV1: payload.data as WorkhorsePlan,
                }));
              } else if (payload.stage === 'devils_advocate') {
                setWarRoom((prev) => ({
                  ...prev,
                  stage: 'workhorse_v2',
                  devilsAdvocate: payload.data as DevilsAdvocateOutput,
                }));
              } else if (payload.stage === 'workhorse_v2') {
                setWarRoom((prev) => ({
                  ...prev,
                  workhorseV2: payload.data as WorkhorseV2Result,
                }));
              }
            } else if (eventType === 'complete') {
              setWarRoom((prev) => ({
                ...prev,
                stage: 'complete',
                lastUpdated: new Date().toISOString(),
              }));
            } else if (eventType === 'error') {
              setWarRoom((prev) => ({
                ...prev,
                stage: 'error',
                error: payload.message || 'Pipeline error occurred.',
              }));
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setWarRoom((prev) => ({
          ...prev,
          stage: 'error',
          error:
            err instanceof Error
              ? err.message
              : 'Failed to connect to Eventra server.',
        }));
      }
    },
    [
      params,
      baselineSnapshot,
      warRoom,
      collectLockedOverrides,
      editedBudgetCategories,
    ]
  );

  const handleResetToOriginalPlan = useCallback(() => {
    if (!baselineSnapshot) return;
    abortRef.current?.abort();
    setParams(baselineSnapshot.params);
    setWarRoom(baselineSnapshot.warRoom);
    setBaselineSnapshot(null);
    setChaosBannerDismissed(false);
    setEditedBudgetCategories(new Set());
  }, [baselineSnapshot]);

  const handleToggleBudgetLock = useCallback((category: string) => {
    setLockedBudgetCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }, []);

  const handleToggleScheduleLock = useCallback((id: string) => {
    setLockedScheduleIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleEditBudgetCost = useCallback((id: string, newCost: number) => {
    setWarRoom((prev) => {
      if (!prev.workhorseV2) return prev;
      const targetItem = prev.workhorseV2.plan.budgetItems.find((b) => b.id === id);
      if (targetItem) {
        setEditedBudgetCategories((ed) => {
          const next = new Set(ed);
          next.add(targetItem.category);
          return next;
        });
      }

      const updatedItems = prev.workhorseV2.plan.budgetItems.map((b) =>
        b.id === id ? { ...b, cost: newCost } : b
      );
      const total = updatedItems.reduce((acc, b) => acc + b.cost, 0);
      return {
        ...prev,
        workhorseV2: {
          ...prev.workhorseV2,
          plan: {
            ...prev.workhorseV2.plan,
            budgetItems: updatedItems,
            totalBudgetAllocated: total,
          },
        },
      };
    });
  }, []);

  const handleToggleChecklistItem = useCallback(
    (id: string) => {
      const currentList = warRoom.workhorseV2?.plan.checklist ?? warRoom.workhorseV1?.checklist;
      if (currentList && currentList.length > 0 && !eventFeedback) {
        const prevCompleted = currentList.filter((c) => c.completed).length;
        const nextCompleted = currentList.filter((c) =>
          c.id === id ? !c.completed : c.completed
        ).length;
        if (prevCompleted < currentList.length && nextCompleted === currentList.length) {
          setExecutionModalOpen(true);
        }
      }

      setWarRoom((prev) => {
        if (prev.workhorseV2) {
          return {
            ...prev,
            workhorseV2: {
              ...prev.workhorseV2,
              plan: {
                ...prev.workhorseV2.plan,
                checklist: prev.workhorseV2.plan.checklist.map((c) =>
                  c.id === id ? { ...c, completed: !c.completed } : c
                ),
              },
            },
          };
        }
        if (prev.workhorseV1) {
          return {
            ...prev,
            workhorseV1: {
              ...prev.workhorseV1,
              checklist: prev.workhorseV1.checklist.map((c) =>
                c.id === id ? { ...c, completed: !c.completed } : c
              ),
            },
          };
        }
        return prev;
      });
    },
    [warRoom.workhorseV2, warRoom.workhorseV1, eventFeedback]
  );

  const handleSaveExecutionFeedback = useCallback((feedback: EventExecutionFeedback) => {
    setEventFeedback(feedback);
    setExecutionModalOpen(false);
    setFeedbackToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackToastVisible(false);
    }, 4500);
  }, []);

  const handleExportMarkdown = useCallback(() => {
    const md = buildMarkdownExport(params, warRoom);
    if (!md) return;
    triggerFileDownload(
      'eventra-plan.md',
      md,
      'text/markdown;charset=utf-8'
    );
  }, [params, warRoom]);

  const handleExportCSV = useCallback(() => {
    const csv = buildCSVExport(params, warRoom);
    if (!csv) return;
    triggerFileDownload(
      'eventra-budget.csv',
      csv,
      'text/csv;charset=utf-8'
    );
  }, [params, warRoom]);

  const handleOpenPrompts = useCallback(() => setPromptsOpen(true), []);
  const handleClosePrompts = useCallback(() => setPromptsOpen(false), []);
  const handleOpenExecutionModal = useCallback(() => setExecutionModalOpen(true), []);
  const handleCloseExecutionModal = useCallback(() => setExecutionModalOpen(false), []);
  const handleDismissChaosBanner = useCallback(() => setChaosBannerDismissed(true), []);
  const handleDismissFeedbackToast = useCallback(() => setFeedbackToastVisible(false), []);
  const handleRebalanceUnlocked = useCallback(
    () => runPipeline(params, 'rebalance'),
    [runPipeline, params]
  );
  const handleLaunch = useCallback(
    (override?: EventParams, options?: { chaosType?: ChaosType }) =>
      runPipeline(override ?? params, options?.chaosType ? 'chaos' : 'full', options),
    [runPipeline, params]
  );

  const handleLogin = useCallback((session: EventraUserSession) => {
    setUser(session);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleSignOut = useCallback(() => {
    abortRef.current?.abort();
    setUser(null);
    setPromptsOpen(false);
    setExecutionModalOpen(false);
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100">
      <TopNav
        stage={warRoom.stage}
        hasResult={Boolean(warRoom.workhorseV2)}
        user={user}
        onOpenPrompts={handleOpenPrompts}
        onExportMarkdown={handleExportMarkdown}
        onExportCSV={handleExportCSV}
        onSignOut={handleSignOut}
      />

      <ControlBar
        params={params}
        isRunning={isRunning}
        onChangeParams={setParams}
        onLaunch={handleLaunch}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
        <PipelineStepper warRoom={warRoom} />

        {warRoom.workhorseV2 && (
          <CatchScorecardBanner
            scorecard={warRoom.workhorseV2.scorecard}
            currency={params.currency}
            previousScorecard={warRoom.workhorseV2.previousScorecard}
          />
        )}

        {warRoom.weather && (
          <WeatherVenueStrip weather={warRoom.weather} />
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Left Column (65% -> 8/12 cols) */}
          <div className="lg:col-span-8">
            <EventDashboard
              plan={activePlan}
              targetBudget={params.budget}
              currency={params.currency}
              isRunning={isRunning}
              lockedBudgetCategories={lockedBudgetCategories}
              lockedScheduleIds={lockedScheduleIds}
              onToggleBudgetLock={handleToggleBudgetLock}
              onToggleScheduleLock={handleToggleScheduleLock}
              onEditBudgetCost={handleEditBudgetCost}
              onToggleChecklistItem={handleToggleChecklistItem}
              onRebalanceUnlocked={handleRebalanceUnlocked}
              hasPendingBudgetEdits={editedBudgetCategories.size > 0}
              chaosSummary={warRoom.workhorseV2?.chaosSummary}
              showChaosBanner={Boolean(warRoom.workhorseV2?.chaosSummary) && !chaosBannerDismissed}
              onDismissChaosBanner={handleDismissChaosBanner}
              onResetToOriginalPlan={baselineSnapshot ? handleResetToOriginalPlan : undefined}
              previousBudget={warRoom.workhorseV2?.previousBudget}
              previousGuests={warRoom.workhorseV2?.previousGuests}
              currentGuests={params.guests}
              eventFeedback={eventFeedback}
              onOpenExecutionModal={handleOpenExecutionModal}
            />
          </div>

          {/* Right Column (35% -> 4/12 cols) */}
          <div className="lg:col-span-4">
            <WarRoomLog
              state={warRoom}
              currency={params.currency}
              targetBudget={params.budget}
            />
          </div>
        </div>
      </main>

      <PromptInspectorDrawer
        open={promptsOpen}
        onClose={handleClosePrompts}
      />

      <EventExecutionModal
        open={executionModalOpen}
        eventTitle={params.eventType}
        eventDate={params.eventDate}
        existingFeedback={eventFeedback}
        onClose={handleCloseExecutionModal}
        onSubmit={handleSaveExecutionFeedback}
      />

      {feedbackToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-[#111827] px-4 py-3 text-xs font-semibold text-slate-100 shadow-2xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Thank you! Event feedback recorded.</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={handleDismissFeedbackToast}
            className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
