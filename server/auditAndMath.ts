import type {
  AuditFlag,
  BudgetItem,
  CatchScorecard,
  ChaosSummary,
  ChaosType,
  DevilsAdvocateOutput,
  EventParams,
  LockedBudgetItem,
  LockedTimelineBlock,
  ScheduleChangeType,
  ScheduleItem,
  WeatherAnalysis,
  WorkhorsePlan,
  WorkhorseV2Result,
} from '../src/types.ts';
import {
  computeWindowBounds,
  formatMinutesTo12Hour,
  normalizeTo12Hour,
  resolveScheduleTimelineWithRollover,
  sanitizeProseTo12Hour,
} from '../src/utils/timeUtils.ts';
import { formatCurrency } from '../src/utils/formatters.ts';

export function getDateContext(dateStr: string): {
  dayOfWeek: string;
  monthName: string;
  hemisphereNeutralSeason: string;
  isWeekend: boolean;
} {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return {
      dayOfWeek: 'Saturday',
      monthName: 'January',
      hemisphereNeutralSeason: 'Mid-season',
      isWeekend: true,
    };
  }
  const [year, month, day] = parts;
  const dt = new Date(Date.UTC(year, month - 1, day));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const dayIdx = dt.getUTCDay();
  const dayOfWeek = days[dayIdx];
  const monthName = months[dt.getUTCMonth()];
  const isWeekend = dayIdx === 0 || dayIdx === 6;

  let hemisphereNeutralSeason = 'Mild / Transitional Season';
  if (month === 12 || month <= 2) {
    hemisphereNeutralSeason = 'Cool / Winter Season (Northern Hemisphere & India) / Peak Summer (Southern Hemisphere)';
  } else if (month >= 3 && month <= 5) {
    hemisphereNeutralSeason = 'Spring / Pre-Summer Heat Season';
  } else if (month >= 6 && month <= 9) {
    hemisphereNeutralSeason = 'Summer / Monsoon Season (high rain & humidity risk in South Asia)';
  } else {
    hemisphereNeutralSeason = 'Autumn / Post-Monsoon Festive Season';
  }

  return { dayOfWeek, monthName, hemisphereNeutralSeason, isWeekend };
}

export interface ProgrammaticAuditResult {
  flags: AuditFlag[];
  metrics: {
    v1BudgetTotal: number;
    targetBudget: number;
    budgetVariance: number;
    v1ContingencyPercent: number;
    missingBuffersCount: number;
    missingEssentialsCount: number;
    missingEssentialNames: string[];
  };
}

export function runProgrammaticAudit(
  v1: WorkhorsePlan,
  eventParams: EventParams,
  weather?: WeatherAnalysis | null
): ProgrammaticAuditResult {
  const targetBudget = eventParams.budget;
  const flags: AuditFlag[] = [];
  const v1BudgetTotal = Math.round(
    v1.budgetItems.reduce((sum, item) => sum + (Number(item.cost) || 0), 0)
  );
  const budgetVariance = v1BudgetTotal - targetBudget;

  if (Math.abs(budgetVariance) > Math.max(1, targetBudget * 0.005)) {
    flags.push({
      id: 'prog-budget-math',
      trapType: 'CAPACITY_MATH',
      severity: 'Critical',
      source: 'Programmatic Check',
      title:
        budgetVariance > 0
          ? `Budget Overrun of ${budgetVariance.toLocaleString()}`
          : `Unallocated Budget Variance of ${Math.abs(budgetVariance).toLocaleString()}`,
      detail: `Workhorse Draft v1 line items total ${v1BudgetTotal.toLocaleString()}, which deviates from the target budget of ${targetBudget.toLocaleString()}.`,
      recommendedFix: `Reconcile unlocked budget categories so the total equals exactly ${targetBudget.toLocaleString()}.`,
    });
  }

  // Reserve Check: 8-10% contingency
  const contingencyItem = v1.budgetItems.find((item) =>
    /contingenc|reserve|emergency|rainy\s*day/i.test(`${item.category} ${item.description}`)
  );
  const v1ContingencyPercent = contingencyItem && targetBudget > 0
    ? Math.round((contingencyItem.cost / targetBudget) * 1000) / 10
    : 0;

  if (!contingencyItem || v1ContingencyPercent < 8) {
    flags.push({
      id: 'prog-reserve-check',
      trapType: 'RESERVE_CHECK',
      severity: 'Critical',
      source: 'Programmatic Check',
      title: !contingencyItem
        ? 'Missing Emergency Contingency Reserve'
        : `Contingency Reserve Too Low (${v1ContingencyPercent}%)`,
      detail: !contingencyItem
        ? 'Draft v1 allocates 0% to an emergency contingency reserve, leaving zero cushion for last-minute vendor surcharges or weather shifts.'
        : `Draft v1 allocates only ${v1ContingencyPercent}% to contingency, below the mandatory 8–10% safety threshold.`,
      recommendedFix: 'Carve out an explicit 8–10% Emergency Contingency Reserve category from unlocked discretionary spend.',
    });
  }

  // Overnight-aware Timeline & Window Bounds
  const windowBounds = computeWindowBounds(
    eventParams.startTime,
    eventParams.endTime,
    eventParams.shiftType
  );
  const resolvedSchedule = resolveScheduleTimelineWithRollover(
    v1.schedule,
    windowBounds.startMinutes,
    windowBounds.endsNextDay,
    windowBounds.endMinutes
  );

  // Buffer Check: setup window, teardown window, transitions (overnight-safe)
  let missingBuffersCount = 0;
  const hasSetupBuffer = resolvedSchedule.some(
    (s) => s.phase === 'Setup' && (s.durationMinutes >= 15 || s.bufferMinutes >= 15)
  );
  const hasTeardownBuffer = resolvedSchedule.some(
    (s) => s.phase === 'Teardown' && (s.durationMinutes >= 15 || s.bufferMinutes >= 15)
  );

  if (!hasSetupBuffer) {
    missingBuffersCount++;
    flags.push({
      id: 'prog-buffer-setup',
      trapType: 'BUFFER_CHECK',
      severity: 'Critical',
      source: 'Programmatic Check',
      title: 'Missing Pre-Event Setup Window (15–30 min)',
      detail: `Schedule lacks a dedicated 15–30 minute Setup & AV calibration window prior to ${formatMinutesTo12Hour(windowBounds.startMinutes)}.`,
      recommendedFix: 'Insert a 30-minute Setup & Tech Check block before doors open.',
    });
  }

  if (!hasTeardownBuffer) {
    missingBuffersCount++;
    flags.push({
      id: 'prog-buffer-teardown',
      trapType: 'BUFFER_CHECK',
      severity: 'Warning',
      source: 'Programmatic Check',
      title: 'Missing Teardown & Venue Handover Buffer',
      detail: 'Schedule lacks a dedicated 15–30 minute cleanup and equipment teardown window at the close.',
      recommendedFix: 'Add a 20–30 minute Teardown & Venue Inspection block at the close.',
    });
  }

  // Check consecutive schedule blocks using overnight absolute minutes (no false midnight errors!)
  let clashCount = 0;
  for (let i = 0; i < resolvedSchedule.length - 1; i++) {
    const curr = resolvedSchedule[i];
    const next = resolvedSchedule[i + 1];
    if (next.absStart < curr.absEnd) {
      clashCount++;
    } else if (
      curr.phase === 'Live Event' &&
      next.phase === 'Live Event' &&
      next.absStart - curr.absEnd === 0 &&
      (curr.bufferMinutes || 0) < 10
    ) {
      clashCount++;
    }
  }
  if (clashCount > 0) {
    missingBuffersCount += clashCount;
    flags.push({
      id: 'prog-buffer-transitions',
      trapType: 'BUFFER_CHECK',
      severity: 'Warning',
      source: 'Programmatic Check',
      title: `${clashCount} Back-to-Back Timing Overlap / Zero-Buffer Transition(s)`,
      detail: 'Consecutive Live Event blocks run back-to-back with no changeover buffer or contain overlapping timestamps.',
      recommendedFix: 'Add 10–15 minute transition buffers between major sessions to absorb overruns and mic handoffs.',
    });
  }

  // Time Window Boundary Check (Live Event sessions must stay inside chosen Start–End window)
  const outOfWindowSessions = resolvedSchedule.filter((s) => {
    if (s.phase !== 'Live Event') return false;
    // Allow 5 min tolerance
    return s.absStart < windowBounds.startMinutes - 5 || s.absEnd > windowBounds.endMinutes + 5;
  });

  if (outOfWindowSessions.length > 0) {
    missingBuffersCount += outOfWindowSessions.length;
    const endSuffix = windowBounds.endsNextDay ? ' (+1 Day)' : '';
    const windowStr = `${formatMinutesTo12Hour(windowBounds.startMinutes)} – ${formatMinutesTo12Hour(windowBounds.endMinutes)}${endSuffix}`;
    flags.push({
      id: 'prog-time-window',
      trapType: 'TIME_WINDOW',
      severity: 'Critical',
      source: 'Programmatic Check',
      title: `${outOfWindowSessions.length} Live Session(s) Outside Chosen Time Window`,
      detail: `Sessions (${outOfWindowSessions.map((s) => `${s.title} at ${s.startTime}`).join('; ')}) drift outside the chosen ${windowStr} window.`,
      recommendedFix: `Re-anchor all Live Event sessions strictly within ${windowStr}, keeping Setup before start and Teardown after close.`,
    });
  }

  // Hidden-Cost Check
  const combinedText = [
    ...v1.budgetItems.map((b) => `${b.category} ${b.description}`),
    ...v1.schedule.map((s) => `${s.title} ${s.bufferNote}`),
    ...v1.checklist.map((c) => c.task),
  ]
    .join(' ')
    .toLowerCase();

  const essentialChecks: Array<{ label: string; regex: RegExp }> = [
    { label: 'Power Backup / Generator', regex: /power|generator|ups|backup/ },
    { label: 'Venue Permits & Permissions', regex: /permit|license|permission|noc|security clearance/ },
    { label: 'Taxes / GST / Service Fees', regex: /tax|gst|vat|service charge|levy/ },
    { label: 'Logistics & Equipment Transport', regex: /transport|logistics|freight|drayage|loading/ },
    { label: 'AV & Mic Testing', regex: /\bav\b|mic|sound\s*check|audio\s*test|projector/ },
  ];

  const missingEssentialNames = essentialChecks
    .filter((chk) => !chk.regex.test(combinedText))
    .map((chk) => chk.label);

  if (missingEssentialNames.length > 0) {
    flags.push({
      id: 'prog-hidden-costs',
      trapType: 'HIDDEN_COST_CHECK',
      severity: 'Critical',
      source: 'Programmatic Check',
      title: `${missingEssentialNames.length} Forgotten Operational Essential(s) Detected`,
      detail: `Draft v1 omits explicit coverage for: ${missingEssentialNames.join(', ')}.`,
      recommendedFix: `Add explicit budget line items and pre-event checklist verifications for ${missingEssentialNames.join(', ')}.`,
    });
  }

  // Shift-Specific Essentials Check
  const missingShiftItems: string[] = [];
  if (
    eventParams.shiftType === 'night' ||
    (eventParams.shiftType === 'custom' && windowBounds.endMinutes >= 21 * 60)
  ) {
    if (!/light|illumination|ambient|floodlight|spot/.test(combinedText)) {
      missingShiftItems.push('Stage & Ambient Lighting Check');
    }
    if (!/curfew|decibel|noise|sound\s*limit|dj\s*cutoff/.test(combinedText)) {
      missingShiftItems.push('Late-Night Sound/DJ Curfew Compliance');
    }
    if (!/departure|shuttle|cab|escort|late.*security|exit\s*security/.test(combinedText)) {
      missingShiftItems.push('Safe Late-Night Guest Departure & Security');
    }
  } else if (eventParams.shiftType === '24h' || windowBounds.totalHours >= 14) {
    if (!/handover|shift\s*change|rotation|relief\s*staff/.test(combinedText)) {
      missingShiftItems.push('Overnight Staff Shift Handover');
    }
    if (!/midnight|coffee|tea|energy|overnight\s*snack|late.*refreshment/.test(combinedText)) {
      missingShiftItems.push('Midnight Refreshments & Coffee Service');
    }
    if (!/rest\s*zone|quiet\s*zone|nap|breakout|sleeping/.test(combinedText)) {
      missingShiftItems.push('Quiet Rest / Recharge Zone');
    }
  } else if (eventParams.shiftType === 'day') {
    const isColdWeather = Boolean(weather && (weather.tempMinC <= 5 || weather.tempMaxC <= 12));
    if (isColdWeather) {
      if (!/heat|heater|heating|indoor|hall|warm|thermal|climate/.test(combinedText)) {
        missingShiftItems.push('Indoor Hall Heating & Warm Hospitality');
      }
    } else if (!/hydrat|water|shade|cooling|ventilation|ac\b|sun/.test(combinedText)) {
      missingShiftItems.push('Afternoon Heat / Shade & Hydration Plan');
    }
  }

  if (missingShiftItems.length > 0) {
    flags.push({
      id: 'prog-shift-essentials',
      trapType: 'SHIFT_ESSENTIALS',
      severity: 'Warning',
      source: 'Programmatic Check',
      title: `${missingShiftItems.length} Shift-Specific Requirement(s) Missing`,
      detail: `Selected shift lacks explicit coverage for: ${missingShiftItems.join(', ')}.`,
      recommendedFix: `Incorporate ${missingShiftItems.join(', ')} into the schedule, checklist, and budget.`,
    });
  }

  // Weather & Venue Audit (Rain >= 35% open-air check, Hybrid cover, Heat hydration)
  let missingWeatherItems = 0;
  if (weather) {
    const hasOpenAirTerms = /\b(open[-\s]?air|outdoor|lawn|garden|rooftop|terrace|courtyard|amphitheatre|field|ground)\b/i.test(
      combinedText
    );
    const hasWaterproofOrIndoorCover = /\b(indoor|banquet|foyer|hall|auditorium|german\s*hanger|waterproof|canopy|covered\s*walkway|tent|marquee|rain[-\s]?gear)\b/i.test(
      combinedText
    );

    if (weather.rainProbability >= 35 && (hasOpenAirTerms || !hasWaterproofOrIndoorCover)) {
      missingWeatherItems++;
      flags.push({
        id: 'prog-weather-rain-audit',
        trapType: 'WEATHER_TIMING',
        severity: 'Critical',
        source: 'Programmatic Check',
        title: `Weather & Venue Risk: ${weather.rainProbability}% Rain Probability in ${weather.resolvedLocation}`,
        detail: hasOpenAirTerms
          ? `Draft v1 references open-air/outdoor exposure despite a ${weather.rainProbability}% rain risk (${weather.shortSourceLabel}), without full waterproof German hangers or indoor hall backup.`
          : `With ${weather.rainProbability}% rain probability (${weather.shortSourceLabel}), Draft v1 lacks explicit waterproof canopy/walkway coverage or an indoor foyer backup.`,
        recommendedFix: `Mandate "${weather.venueRecommendation}", allocate budget for waterproof German hangers/indoor hall + covered walkways, and attach a rain Plan B fallback.`,
      });
    } else if (weather.venueTier === 'hybrid' && !hasWaterproofOrIndoorCover) {
      missingWeatherItems++;
      flags.push({
        id: 'prog-weather-hybrid-cover',
        trapType: 'WEATHER_TIMING',
        severity: 'Warning',
        source: 'Programmatic Check',
        title: `Hybrid Covered Setup Required (${weather.rainProbability}% Rain Chance)`,
        detail: `${weather.resolvedLocation} shows ${weather.rainProbability}% rain probability, requiring covered walkways or German hanger canopies.`,
        recommendedFix: 'Include waterproof canopy / German hanger allocation and covered guest transition paths.',
      });
    }

    if (weather.tempMinC <= 5 || weather.tempMaxC <= 12) {
      const hasHeatingAndIndoor =
        /\b(indoor|banquet|hall|auditorium|enclosed)\b/i.test(combinedText) &&
        /\b(heat|heater|heating|climate[-\s]?controlled|thermal|warm\s*(beverage|drink|tea|coffee)|fireplace|blower)\b/i.test(
          combinedText
        );
      if (hasOpenAirTerms || !hasHeatingAndIndoor) {
        missingWeatherItems++;
        flags.push({
          id: 'prog-weather-cold-snow',
          trapType: 'WEATHER_TIMING',
          severity: 'Critical',
          source: 'Programmatic Check',
          title: `Cold / Snow Venue & Heating Risk (${weather.tempMinC}°C–${weather.tempMaxC}°C) in ${weather.resolvedLocation}`,
          detail: hasOpenAirTerms
            ? `Draft v1 exposes guests to open-air spaces despite cold/snow temperatures (${weather.tempMinC}°C–${weather.tempMaxC}°C).`
            : `Cold/snow forecast (${weather.tempMinC}°C–${weather.tempMaxC}°C) requires a heated indoor hall, space heaters, and warm hospitality stations.`,
          recommendedFix: 'Mandate "Indoor Venue Required", budget for indoor hall heating / space heaters and warm beverages, and attach a cold-weather Plan B fallback.',
        });
      }
    }

    if (weather.tempMaxC >= 34 && eventParams.shiftType === 'day') {
      const hasCooling = /misting|cooling|air\s*condition|ac\s*hall|hydration|water\s*station|shade/i.test(
        combinedText
      );
      if (!hasCooling) {
        missingWeatherItems++;
        flags.push({
          id: 'prog-weather-heat',
          trapType: 'WEATHER_TIMING',
          severity: 'Warning',
          source: 'Programmatic Check',
          title: `High Daytime Heat Advisory (${weather.tempMaxC}°C Max)`,
          detail: `Daytime peak reaches ${weather.tempMaxC}°C in ${weather.resolvedLocation} without explicit misting fans, shaded seating, or hydration stations.`,
          recommendedFix: 'Add misting fans, shaded canopies, or indoor AC cooling + chilled hydration stations.',
        });
      }
    }
  }

  return {
    flags,
    metrics: {
      v1BudgetTotal,
      targetBudget,
      budgetVariance,
      v1ContingencyPercent,
      missingBuffersCount,
      missingEssentialsCount:
        missingEssentialNames.length + missingShiftItems.length + missingWeatherItems,
      missingEssentialNames: [...missingEssentialNames, ...missingShiftItems],
    },
  };
}

export function reconcileFinalPlan(params: {
  v2Raw: {
    summary: string;
    schedule: ScheduleItem[];
    budgetItems: BudgetItem[];
    checklist: Array<{ id: string; phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown'; task: string; owner: string; priority: 'High' | 'Medium' | 'Standard' }>;
    diffs: WorkhorseV2Result['diffs'];
  };
  v1Plan: WorkhorsePlan;
  daOutput: DevilsAdvocateOutput;
  eventParams: EventParams;
  lockedBudgetItems: LockedBudgetItem[];
  lockedTimelineBlocks: LockedTimelineBlock[];
  previousPlan?: WorkhorsePlan | null;
  previousScorecard?: CatchScorecard | null;
  previousParams?: EventParams | null;
  chaosType?: ChaosType;
}): WorkhorseV2Result {
  const {
    v2Raw,
    v1Plan,
    daOutput,
    eventParams,
    lockedBudgetItems,
    lockedTimelineBlocks,
    previousPlan,
    previousScorecard,
    previousParams,
    chaosType,
  } = params;
  const targetBudget = eventParams.budget;

  // 1. Reconcile Schedule with Locked Timeline Blocks, top3Contingencies, and 12h + Overnight Rollover
  const lockedBlockMap = new Map<string, LockedTimelineBlock>();
  for (const lb of lockedTimelineBlocks) {
    lockedBlockMap.set(lb.id, lb);
    lockedBlockMap.set(lb.title.toLowerCase(), lb);
  }

  const preResolvedSchedule: ScheduleItem[] = (v2Raw.schedule || []).map((item, idx) => {
    const locked = lockedBlockMap.get(item.id) || lockedBlockMap.get(item.title.toLowerCase());
    const matchingPlanB = daOutput.top3Contingencies.find(
      (c) =>
        c.scheduleTitle.toLowerCase() === item.title.toLowerCase() ||
        item.title.toLowerCase().includes(c.scheduleTitle.toLowerCase()) ||
        c.scheduleTitle.toLowerCase().includes(item.title.toLowerCase())
    );

    const rawPlanB = item.contingencyPlanB || matchingPlanB?.planBAction;
    const planB = rawPlanB ? sanitizeProseTo12Hour(rawPlanB) : undefined;

    if (locked) {
      return {
        ...item,
        id: locked.id,
        title: locked.title,
        startTime: locked.startTime,
        endTime: locked.endTime,
        dayOffset: locked.dayOffset ?? item.dayOffset,
        durationMinutes: locked.durationMinutes,
        bufferMinutes: locked.bufferMinutes,
        owner: locked.owner,
        phase: locked.phase,
        contingencyPlanB: planB,
        isLocked: true,
      };
    }

    return {
      ...item,
      id: item.id || `sched-${idx + 1}`,
      contingencyPlanB: planB,
      isLocked: false,
    };
  });

  const windowBounds = computeWindowBounds(
    eventParams.startTime,
    eventParams.endTime,
    eventParams.shiftType
  );
  const resolvedCurr = resolveScheduleTimelineWithRollover(
    preResolvedSchedule,
    windowBounds.startMinutes,
    windowBounds.endsNextDay,
    windowBounds.endMinutes
  );

  // If modifying an existing plan in Chaos Mode, deterministically compute & verify schedule diffs
  let schedule: ScheduleItem[];
  let prevLastAbsEnd = 0;
  let currLastAbsEnd = 0;

  if (previousPlan && previousPlan.schedule.length > 0) {
    const prevResolved = resolveScheduleTimelineWithRollover(
      previousPlan.schedule,
      windowBounds.startMinutes,
      windowBounds.endsNextDay,
      windowBounds.endMinutes
    );
    prevLastAbsEnd = prevResolved[prevResolved.length - 1]?.absEnd ?? 0;
    currLastAbsEnd = resolvedCurr[resolvedCurr.length - 1]?.absEnd ?? 0;

    const prevById = new Map(prevResolved.map((p) => [p.id, p]));
    const prevByTitle = new Map(prevResolved.map((p) => [p.title.trim().toLowerCase(), p]));
    const matchedPrevIds = new Set<string>();

    schedule = resolvedCurr.map(({ absStart, absEnd, ...rest }) => {
      let prevMatch = prevById.get(rest.id);
      if (!prevMatch || matchedPrevIds.has(prevMatch.id)) {
        const byTitle = prevByTitle.get(rest.title.trim().toLowerCase());
        prevMatch = byTitle && !matchedPrevIds.has(byTitle.id) ? byTitle : undefined;
      }

      if (prevMatch) {
        matchedPrevIds.add(prevMatch.id);
        const startDelta = absStart - prevMatch.absStart;
        const durDelta = rest.durationMinutes - prevMatch.durationMinutes;
        const prevRange = `${normalizeTo12Hour(prevMatch.startTime)} – ${normalizeTo12Hour(prevMatch.endTime)}`;

        if (rest.isLocked || (startDelta === 0 && durDelta === 0)) {
          return {
            ...rest,
            changeType: 'unchanged' as ScheduleChangeType,
            previousTimeRange: undefined,
            changeDeltaLabel: undefined,
            changeReason: undefined,
          };
        }

        if (
          durDelta < 0 &&
          (rest.changeType === 'compressed' || startDelta === 0 || Math.abs(durDelta) > Math.abs(startDelta))
        ) {
          return {
            ...rest,
            changeType: 'compressed' as ScheduleChangeType,
            previousTimeRange: prevRange,
            changeDeltaLabel: `Compressed ${durDelta}m`,
            changeReason: rest.changeReason
              ? sanitizeProseTo12Hour(rest.changeReason)
              : `Duration trimmed by ${Math.abs(durDelta)}m to preserve event closing window.`,
          };
        }

        if (startDelta !== 0) {
          const sign = startDelta > 0 ? '+' : '';
          return {
            ...rest,
            changeType: 'shifted' as ScheduleChangeType,
            previousTimeRange: prevRange,
            changeDeltaLabel:
              durDelta < 0
                ? `Shifted ${sign}${startDelta}m (${durDelta}m)`
                : `Shifted ${sign}${startDelta}m`,
            changeReason: rest.changeReason
              ? sanitizeProseTo12Hour(rest.changeReason)
              : `Timestamp shifted ${sign}${startDelta}m due to active chaos scenario.`,
          };
        }

        // durDelta > 0
        return {
          ...rest,
          changeType: 'shifted' as ScheduleChangeType,
          previousTimeRange: prevRange,
          changeDeltaLabel: `Extended +${durDelta}m`,
          changeReason: rest.changeReason
            ? sanitizeProseTo12Hour(rest.changeReason)
            : `Block extended by +${durDelta}m.`,
        };
      }

      // No exact match in previousPlan.schedule -> newly added block
      return {
        ...rest,
        changeType: 'added' as ScheduleChangeType,
        previousTimeRange: undefined,
        changeDeltaLabel: undefined,
        changeReason: rest.changeReason
          ? sanitizeProseTo12Hour(rest.changeReason)
          : 'Added in Chaos Mode to absorb shock.',
      };
    });
  } else {
    schedule = resolvedCurr.map(({ absStart: _a, absEnd: _b, ...rest }) => ({
      ...rest,
      previousTimeRange: undefined,
      changeType: undefined,
      changeDeltaLabel: undefined,
      changeReason: undefined,
    }));
  }

  // 2. Reconcile Budget Items with Locked Items + Exact 100% Math
  const lockedBudgetMap = new Map<string, number>();
  for (const lb of lockedBudgetItems) {
    lockedBudgetMap.set(lb.category.toLowerCase(), Math.max(0, Math.round(lb.cost)));
  }

  let rawItems: BudgetItem[] = (v2Raw.budgetItems || []).map((item, idx) => {
    const lockedCost = lockedBudgetMap.get(item.category.toLowerCase());
    const isContingency =
      Boolean(item.isContingency) ||
      /contingenc|reserve|emergency/i.test(item.category);
    return {
      ...item,
      id: item.id || `budget-${idx + 1}`,
      cost: lockedCost !== undefined ? lockedCost : Math.max(0, Math.round(Number(item.cost) || 0)),
      isContingency,
      isEssentialHiddenCost: Boolean(item.isEssentialHiddenCost),
      isLocked: lockedCost !== undefined,
    };
  });

  // Ensure any locked category missing from LLM output is preserved
  for (const lb of lockedBudgetItems) {
    const exists = rawItems.some((r) => r.category.toLowerCase() === lb.category.toLowerCase());
    if (!exists) {
      rawItems.unshift({
        id: `locked-${lb.category.toLowerCase().replace(/\W+/g, '-')}`,
        category: lb.category,
        description: 'User-locked budget allocation',
        cost: Math.max(0, Math.round(lb.cost)),
        percentage: 0,
        isLocked: true,
        isContingency: /contingenc|reserve|emergency/i.test(lb.category),
      });
    }
  }

  // Ensure an unlocked contingency item exists if none was returned
  const hasContingency = rawItems.some((item) => item.isContingency);
  if (!hasContingency) {
    rawItems.push({
      id: 'budget-contingency',
      category: 'Emergency Contingency Reserve',
      description: 'Dedicated 10% buffer for weather, vendor surges, and last-minute essentials',
      cost: Math.round(targetBudget * 0.1),
      percentage: 10,
      isContingency: true,
      isEssentialHiddenCost: false,
      isLocked: false,
    });
  }

  const lockedSum = rawItems
    .filter((i) => i.isLocked)
    .reduce((acc, i) => acc + i.cost, 0);
  const unlockedItems = rawItems.filter((i) => !i.isLocked);

  let reconciliationNote = 'All budget categories mathematically balanced to 100.0% of target budget.';

  if (lockedSum >= targetBudget && unlockedItems.length > 0) {
    for (const item of unlockedItems) {
      item.cost = 0;
    }
    reconciliationNote = `Locked categories total ${lockedSum.toLocaleString()}, exceeding or matching target budget (${targetBudget.toLocaleString()}). Unlocked categories reduced to 0.`;
  } else if (unlockedItems.length > 0) {
    const remainingTarget = targetBudget - lockedSum;
    const currentUnlockedSum = unlockedItems.reduce((acc, i) => acc + i.cost, 0);

    if (currentUnlockedSum <= 0) {
      const equalShare = Math.floor(remainingTarget / unlockedItems.length);
      unlockedItems.forEach((item, i) => {
        item.cost = i === unlockedItems.length - 1
          ? remainingTarget - equalShare * (unlockedItems.length - 1)
          : equalShare;
      });
    } else {
      const scaleFactor = remainingTarget / currentUnlockedSum;
      let runningUnlocked = 0;
      unlockedItems.forEach((item, idx) => {
        if (idx === unlockedItems.length - 1) {
          item.cost = Math.max(0, remainingTarget - runningUnlocked);
        } else {
          const scaled = Math.max(0, Math.round(item.cost * scaleFactor));
          item.cost = scaled;
          runningUnlocked += scaled;
        }
      });

      const actualTotal = rawItems.reduce((acc, i) => acc + i.cost, 0);
      const drift = targetBudget - actualTotal;
      if (drift !== 0) {
        const sortedUnlocked = [...unlockedItems].sort((a, b) => b.cost - a.cost);
        for (const candidate of sortedUnlocked) {
          if (candidate.cost + drift >= 0) {
            candidate.cost += drift;
            break;
          }
        }
      }
    }
  }

  const finalTotal = rawItems.reduce((acc, i) => acc + i.cost, 0);

  // In Chaos Mode (e.g., Cut Budget by 20%), protect unlocked contingency reserve at >= 8.5% when feasible
  const unlockedContingency = rawItems.find((i) => i.isContingency && !i.isLocked);
  if (
    chaosType === 'budget_cut' &&
    unlockedContingency &&
    targetBudget > 0 &&
    unlockedContingency.cost < Math.round(targetBudget * 0.085)
  ) {
    const otherUnlocked = rawItems.filter((i) => !i.isLocked && i !== unlockedContingency);
    const otherUnlockedSum = otherUnlocked.reduce((acc, i) => acc + i.cost, 0);
    const desiredContingency = Math.round(targetBudget * 0.095);
    const needed = desiredContingency - unlockedContingency.cost;
    if (needed > 0 && otherUnlockedSum > needed) {
      const shrinkRatio = (otherUnlockedSum - needed) / otherUnlockedSum;
      let runningOther = 0;
      otherUnlocked.forEach((item, idx) => {
        if (idx === otherUnlocked.length - 1) {
          item.cost = Math.max(0, otherUnlockedSum - needed - runningOther);
        } else {
          const nextCost = Math.max(0, Math.round(item.cost * shrinkRatio));
          item.cost = nextCost;
          runningOther += nextCost;
        }
      });
      unlockedContingency.cost = desiredContingency;
    }
  }

  const recomputedTotal = rawItems.reduce((acc, i) => acc + i.cost, 0);
  const effectiveDenominator = recomputedTotal > 0 ? recomputedTotal : 1;
  let runningPct = 0;
  rawItems.forEach((item) => {
    const pct = Math.round((item.cost / effectiveDenominator) * 1000) / 10;
    item.percentage = pct;
    runningPct += pct;
  });
  const pctDrift = Math.round((100 - runningPct) * 10) / 10;
  if (pctDrift !== 0 && rawItems.length > 0) {
    const largest = [...rawItems].sort((a, b) => b.cost - a.cost)[0];
    largest.percentage = Math.round((largest.percentage + pctDrift) * 10) / 10;
  }

  // Attach Before -> After budget comparison when previousPlan is provided
  if (previousPlan && previousPlan.budgetItems.length > 0) {
    const prevBudgetById = new Map(previousPlan.budgetItems.map((b) => [b.id, b]));
    const prevBudgetByCat = new Map(
      previousPlan.budgetItems.map((b) => [b.category.trim().toLowerCase(), b])
    );
    rawItems = rawItems.map((item) => {
      const prev =
        prevBudgetById.get(item.id) ??
        prevBudgetByCat.get(item.category.trim().toLowerCase());
      if (prev) {
        return {
          ...item,
          previousCost: prev.cost,
          previousPercentage: prev.percentage,
          isChaosAdded: false,
        };
      }
      return {
        ...item,
        isChaosAdded: true,
      };
    });
  }

  // 3. Checklist mapping + Before -> After diff detection
  const prevChecklistIds = new Set((previousPlan?.checklist || []).map((c) => c.id));
  const prevChecklistTasks = new Set(
    (previousPlan?.checklist || []).map((c) => c.task.trim().toLowerCase())
  );
  const checklist = (v2Raw.checklist || []).map((c, idx) => {
    const cleanTask = sanitizeProseTo12Hour(c.task);
    const existed =
      Boolean(previousPlan) &&
      (prevChecklistIds.has(c.id) || prevChecklistTasks.has(cleanTask.trim().toLowerCase()));
    return {
      id: c.id || `chk-${idx + 1}`,
      phase: c.phase,
      task: cleanTask,
      owner: c.owner,
      priority: c.priority,
      completed: false,
      isChaosAdded: Boolean(previousPlan) && !existed,
    };
  });

  // 4. Catch Scorecard metrics (comparing v1/previousPlan vs v2)
  const v1Total = v1Plan.budgetItems.reduce((acc, i) => acc + i.cost, 0);
  const v1Overrun = Math.max(0, v1Total - targetBudget);
  const addedHiddenCostAmount = rawItems
    .filter((i) => i.isEssentialHiddenCost)
    .reduce((acc, i) => acc + i.cost, 0);

  const contingencyItem = rawItems.find((i) => i.isContingency);
  const contingencyAmountSecured = contingencyItem ? contingencyItem.cost : 0;
  const contingencyPercentSecured = contingencyItem ? contingencyItem.percentage : 0;

  const v1HadContingency = v1Plan.budgetItems.some((i) =>
    /contingenc|reserve|emergency/i.test(i.category)
  );
  const budgetOverrunPrevented = Math.round(
    v1Overrun + addedHiddenCostAmount + (v1HadContingency ? 0 : Math.round(contingencyAmountSecured * 0.5))
  );

  const scheduleAdjustmentsCount = schedule.filter(
    (s) => s.changeType && s.changeType !== 'unchanged'
  ).length;

  const timingClashesResolved = Math.max(
    daOutput.programmaticMetrics.missingBuffersCount,
    daOutput.flags.filter(
      (f) =>
        f.trapType === 'BUFFER_CHECK' ||
        f.trapType === 'WEATHER_TIMING' ||
        f.trapType === 'TIME_WINDOW'
    ).length,
    scheduleAdjustmentsCount
  );

  const forgottenEssentialsAdded = Math.max(
    daOutput.programmaticMetrics.missingEssentialsCount,
    rawItems.filter((i) => i.isEssentialHiddenCost).length
  );

  const ensureUniqueIds = <T extends { id: string }>(items: T[], prefix: string): T[] => {
    const seen = new Set<string>();
    return items.map((item, idx) => {
      let id = item.id || `${prefix}-${idx + 1}`;
      if (seen.has(id)) {
        id = `${prefix}-${idx + 1}-${seen.size}`;
      }
      seen.add(id);
      return { ...item, id };
    });
  };

  const normalizedDiffs = (v2Raw.diffs || []).map((d) => ({
    ...d,
    oldValue: sanitizeProseTo12Hour(d.oldValue),
    newValue: sanitizeProseTo12Hour(d.newValue),
    reason: sanitizeProseTo12Hour(d.reason),
  }));

  const plan: WorkhorsePlan = {
    summary: sanitizeProseTo12Hour(v2Raw.summary),
    schedule: ensureUniqueIds(schedule, 'sched'),
    budgetItems: ensureUniqueIds(rawItems, 'budget'),
    checklist: ensureUniqueIds(checklist, 'chk'),
    totalBudgetAllocated: recomputedTotal,
  };

  const scorecard: CatchScorecard = {
    budgetOverrunPrevented,
    timingClashesResolved,
    forgottenEssentialsAdded,
    contingencyPercentSecured,
    contingencyAmountSecured,
  };

  // 5. Build accurate Chaos Summary banner metadata when in Chaos Mode
  let chaosSummary: ChaosSummary | undefined;
  if (chaosType && previousPlan) {
    if (chaosType === 'delay') {
      const addedCount = plan.schedule.filter((s) => s.changeType === 'added').length;
      const shiftedCount = plan.schedule.filter((s) => s.changeType === 'shifted').length;
      const compressedCount = plan.schedule.filter((s) => s.changeType === 'compressed').length;
      const endPreserved = prevLastAbsEnd > 0 && currLastAbsEnd <= prevLastAbsEnd + 5;
      const lastEnd = plan.schedule[plan.schedule.length - 1]?.endTime ?? eventParams.endTime;

      const details: string[] = [];
      if (addedCount > 0) {
        details.push(`${addedCount} buffer block${addedCount > 1 ? 's' : ''} inserted`);
      }
      if (shiftedCount > 0) {
        details.push(`${shiftedCount} downstream block${shiftedCount > 1 ? 's' : ''} shifted`);
      }
      if (compressedCount > 0) {
        details.push(`${compressedCount} block${compressedCount > 1 ? 's' : ''} compressed`);
      }
      details.push(endPreserved ? 'Event end time preserved' : `New close: ${lastEnd}`);

      chaosSummary = {
        chaosType,
        headline: '30-Min Delay Applied',
        details,
      };
    } else if (chaosType === 'budget_cut') {
      const prevBudget = previousParams?.budget ?? previousPlan.totalBudgetAllocated;
      const trimmedCount = plan.budgetItems.filter(
        (b) => !b.isLocked && b.previousCost !== undefined && b.cost < b.previousCost
      ).length;
      const lockedCount = plan.budgetItems.filter((b) => b.isLocked).length;

      const details = [
        `${formatCurrency(prevBudget, eventParams.currency)} → ${formatCurrency(recomputedTotal, eventParams.currency)} (-20%)`,
        `${trimmedCount} unlocked categor${trimmedCount === 1 ? 'y' : 'ies'} trimmed${lockedCount > 0 ? ` · ${lockedCount} locked frozen` : ''}`,
        `${contingencyPercentSecured.toFixed(1)}% contingency reserve intact`,
      ];
      chaosSummary = {
        chaosType,
        headline: '20% Budget Cut Applied',
        details,
      };
    } else {
      const prevGuests = previousParams?.guests ?? Math.max(1, eventParams.guests - 50);
      const rebalancedCount = plan.budgetItems.filter(
        (b) => b.previousCost !== undefined && b.cost !== b.previousCost
      ).length;
      const addedTasks = plan.checklist.filter((c) => c.isChaosAdded).length;

      chaosSummary = {
        chaosType,
        headline: '+50 Extra Guests Applied',
        details: [
          `${prevGuests} → ${eventParams.guests} guests`,
          `${rebalancedCount} budget categor${rebalancedCount === 1 ? 'y' : 'ies'} rebalanced within ${formatCurrency(recomputedTotal, eventParams.currency)}`,
          `${addedTasks} crowd/catering task${addedTasks === 1 ? '' : 's'} added`,
        ],
      };
    }
  }

  return {
    plan,
    diffs: ensureUniqueIds(normalizedDiffs, 'diff'),
    scorecard,
    reconciliationNote,
    chaosSummary,
    previousScorecard: previousScorecard ?? undefined,
    previousBudget: previousParams?.budget ?? previousPlan?.totalBudgetAllocated,
    previousGuests: previousParams?.guests,
  };
}
