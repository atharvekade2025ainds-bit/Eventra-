import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Schema } from '@google/genai';
import {
  AGENT_PROMPTS,
  DEVILS_ADVOCATE_SCHEMA,
  GEMINI_MODEL,
  MASTERMIND_SCHEMA,
  WORKHORSE_V1_SCHEMA,
  WORKHORSE_V2_SCHEMA,
} from './src/prompts.ts';
import {
  getDateContext,
  reconcileFinalPlan,
  runProgrammaticAudit,
} from './server/auditAndMath.ts';
import { fetchWeatherAnalysis } from './server/weatherService.ts';
import {
  computeWindowBounds,
  formatWindowRangeLabel,
  resolveScheduleTimelineWithRollover,
  sanitizeProseTo12Hour,
  SHIFT_PRESETS,
} from './src/utils/timeUtils.ts';
import type {
  AuditTrapType,
  CatchScorecard,
  ChaosType,
  DevilsAdvocateOutput,
  EventParams,
  LockedBudgetItem,
  LockedTimelineBlock,
  MastermindOutput,
  WeatherAnalysis,
  WorkhorsePlan,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateStructuredJSON<T>(
  ai: GoogleGenAI,
  systemInstruction: string,
  userPrompt: string,
  responseSchema: Schema,
  retries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error('Empty JSON response returned from Gemini.');
      }
      return JSON.parse(text) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function sendSSE(res: express.Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, model: GEMINI_MODEL });
});

app.get('/api/weather', async (req, res) => {
  const city = String(req.query.city || 'Pune');
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const currencyRaw = String(req.query.currency || 'INR').toUpperCase();
  const currency =
    currencyRaw === 'USD' || currencyRaw === 'EUR' ? currencyRaw : 'INR';
  const weather = await fetchWeatherAnalysis(city, date, currency);
  res.json(weather);
});

app.post('/api/plan/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const body = req.body as {
      params: EventParams;
      lockedBudgetItems?: LockedBudgetItem[];
      lockedTimelineBlocks?: LockedTimelineBlock[];
      mode?: 'full' | 'rebalance' | 'chaos';
      chaosType?: ChaosType;
      previousPlan?: WorkhorsePlan | null;
      previousParams?: EventParams | null;
      previousScorecard?: CatchScorecard | null;
      existingWeather?: WeatherAnalysis | null;
      existingMastermind?: MastermindOutput | null;
      existingV1?: WorkhorsePlan | null;
    };

    const rawParams = body?.params;
    if (!rawParams || !rawParams.eventType || !rawParams.eventDate || !rawParams.budget || !rawParams.guests) {
      sendSSE(res, 'error', { message: 'Missing required event parameters.' });
      res.end();
      return;
    }

    const shiftType = rawParams.shiftType || 'day';
    const preset = SHIFT_PRESETS[shiftType] ?? SHIFT_PRESETS.day;
    const startTime = rawParams.startTime || preset.startTime;
    const endTime = rawParams.endTime || preset.endTime;
    const windowBounds = computeWindowBounds(startTime, endTime, shiftType);
    const params: EventParams = {
      ...rawParams,
      city: (rawParams.city || 'Pune').trim() || 'Pune',
      shiftType,
      startTime,
      endTime,
      endsNextDay: windowBounds.endsNextDay,
      chaosType: body.chaosType ?? rawParams.chaosType,
    };

    const isChaosInPlace = body.mode === 'chaos' && Boolean(body.previousPlan);
    const activeChaosType = body.chaosType ?? params.chaosType;

    const ai = getGeminiClient();
    const lockedBudgetItems = body.lockedBudgetItems ?? [];
    const lockedTimelineBlocks = body.lockedTimelineBlocks ?? [];
    const dateCtx = getDateContext(params.eventDate);

    // Fetch real-time or 5-year historical Open-Meteo weather intelligence (reuse in rebalance/chaos if unchanged)
    let weather: WeatherAnalysis;
    if (
      (body.mode === 'rebalance' || isChaosInPlace) &&
      body.existingWeather &&
      body.existingWeather.cityQuery.toLowerCase() === params.city.toLowerCase() &&
      body.existingWeather.eventDate === params.eventDate
    ) {
      weather = body.existingWeather;
    } else {
      sendSSE(res, 'progress', { stage: 'weather', message: `Querying Open-Meteo weather intelligence for ${params.city}...` });
      weather = await fetchWeatherAnalysis(params.city, params.eventDate, params.currency);
    }
    sendSSE(res, 'stage', { stage: 'weather', data: weather });

    const currencyLabel =
      params.currency === 'INR' ? '₹ (INR)' : params.currency === 'USD' ? '$ (USD)' : '€ (EUR)';

    const windowLabel = formatWindowRangeLabel(
      params.startTime,
      params.endTime,
      params.endsNextDay
    );

    const shiftGuidance =
      params.shiftType === 'night' || (params.shiftType === 'custom' && windowBounds.endMinutes >= 21 * 60)
        ? 'Night / Evening Shift Requirements: include stage & ambient lighting checks, late-night sound/DJ curfew compliance, and safe late-night guest departure/security.'
        : params.shiftType === '24h' || windowBounds.totalHours >= 14
          ? '24-Hour / Overnight Shift Requirements: include overnight staff shift handovers, midnight refreshments/coffee, and quiet rest/recharge zones.'
          : 'Day Shift Requirements: account for peak afternoon heat/shade, natural lighting glare/AV visibility, and lunch/hydration windows.';

    const lockedContextText = [
      lockedBudgetItems.length > 0
        ? `LOCKED BUDGET ITEMS (MUST KEEP EXACT AMOUNTS):\n${lockedBudgetItems
            .map((b) => `- ${b.category}: ${params.currency} ${b.cost}`)
            .join('\n')}`
        : '',
      lockedTimelineBlocks.length > 0
        ? `LOCKED TIMELINE BLOCKS (MUST KEEP EXACT TIMES & TITLES):\n${lockedTimelineBlocks
            .map(
              (t) =>
                `- [${t.id}] "${t.title}" (${t.startTime} – ${t.endTime}${t.dayOffset === 1 ? ' (+1 Day)' : ''}, ${t.durationMinutes}m, buffer ${t.bufferMinutes}m, phase: ${t.phase}, owner: ${t.owner})`
            )
            .join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const eventContextBlock = `EVENT BRIEF:
- Event Type: ${params.eventType}
- City / Location: ${weather.resolvedLocation} (Queried: ${params.city})
- Event Date: ${params.eventDate} (Exact Day of Week: ${dateCtx.dayOfWeek}, Month: ${dateCtx.monthName})
- Calendar / Seasonal Context: ${dateCtx.hemisphereNeutralSeason} | Weekend: ${dateCtx.isWeekend ? 'Yes' : 'No (Weekday)'}
- OPEN-METEO WEATHER INTELLIGENCE (${weather.dataSource}):
  * Rain Probability: ${weather.rainProbability}%
  * Expected Temperature Range: ${weather.tempMinC}°C to ${weather.tempMaxC}°C
  * Mandatory Venue Recommendation: ${weather.venueRecommendation} (${weather.venueReason})
- Event Shift & Time Window: ${preset.label} | ${windowLabel} (${windowBounds.totalHours} hours total; crosses midnight: ${params.endsNextDay ? 'Yes' : 'No'})
- ${shiftGuidance}
- TIMING RULE: Anchor all 'Live Event' blocks strictly inside ${windowLabel} (with Setup before ${params.startTime} and Teardown at/after ${params.endTime}${params.endsNextDay ? ' (+1 Day)' : ''}). Use STRICT 12-hour AM/PM format everywhere.
- Total Budget: ${currencyLabel} ${params.budget}
- Number of Guests: ${params.guests}
- Budget Per Head: ${currencyLabel} ${(params.budget / Math.max(1, params.guests)).toFixed(2)}
${params.chaosNote ? `- ACTIVE CHAOS STRESS-TEST SCENARIO: ${params.chaosNote}` : ''}
${lockedContextText ? `\n${lockedContextText}` : ''}`;

    let mastermind: MastermindOutput;
    let workhorseV1: WorkhorsePlan;

    if (isChaosInPlace && body.previousPlan) {
      // Preserve baseline Mastermind (with updated budgetPerHead) and use current active plan as baseline
      if (body.existingMastermind) {
        mastermind = {
          ...body.existingMastermind,
          budgetPerHead: Math.round((params.budget / Math.max(1, params.guests)) * 100) / 100,
        };
      } else {
        sendSSE(res, 'progress', { stage: 'mastermind', message: 'Mastermind updating strategic constraints for Chaos scenario...' });
        mastermind = await generateStructuredJSON<MastermindOutput>(
          ai,
          AGENT_PROMPTS.mastermind.systemPrompt,
          `${eventContextBlock}\n\nProduce the strategic blueprint JSON now.`,
          MASTERMIND_SCHEMA
        );
        mastermind.dayOfWeek = dateCtx.dayOfWeek;
        mastermind.budgetPerHead = Math.round((params.budget / Math.max(1, params.guests)) * 100) / 100;
      }
      workhorseV1 = body.previousPlan;
      sendSSE(res, 'stage', { stage: 'mastermind', data: mastermind });
      sendSSE(res, 'stage', { stage: 'workhorse_v1', data: workhorseV1 });
    } else if (body.mode === 'rebalance' && body.existingMastermind && body.existingV1) {
      mastermind = body.existingMastermind;
      workhorseV1 = body.existingV1;
      sendSSE(res, 'stage', { stage: 'mastermind', data: mastermind });
      sendSSE(res, 'stage', { stage: 'workhorse_v1', data: workhorseV1 });
    } else {
      // ROUND 1A: Mastermind
      sendSSE(res, 'progress', { stage: 'mastermind', message: 'Mastermind analyzing date, weather, and budget density...' });
      mastermind = await generateStructuredJSON<MastermindOutput>(
        ai,
        AGENT_PROMPTS.mastermind.systemPrompt,
        `${eventContextBlock}\n\nProduce the strategic blueprint JSON now.`,
        MASTERMIND_SCHEMA
      );
      mastermind.dayOfWeek = dateCtx.dayOfWeek;
      mastermind.budgetPerHead = Math.round((params.budget / Math.max(1, params.guests)) * 100) / 100;
      sendSSE(res, 'stage', { stage: 'mastermind', data: mastermind });

      // ROUND 1B: Workhorse Draft v1
      sendSSE(res, 'progress', { stage: 'workhorse_v1', message: 'Workhorse Draft v1 generating initial schedule, budget, and checklist...' });
      const v1Raw = await generateStructuredJSON<{
        summary: string;
        schedule: WorkhorsePlan['schedule'];
        budgetItems: WorkhorsePlan['budgetItems'];
        checklist: Array<{ id: string; phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown'; task: string; owner: string; priority: 'High' | 'Medium' | 'Standard' }>;
      }>(
        ai,
        AGENT_PROMPTS.workhorse_v1.systemPrompt,
        `${eventContextBlock}\n\nMASTERMIND BLUEPRINT:\n${JSON.stringify(mastermind, null, 2)}\n\nGenerate Draft v1 JSON now.`,
        WORKHORSE_V1_SCHEMA
      );

      const seenV1Sched = new Set<string>();
      const seenV1Budget = new Set<string>();
      const seenV1Chk = new Set<string>();

      const normalizedV1Schedule = resolveScheduleTimelineWithRollover(
        v1Raw.schedule.map((s, i) => {
          let id = s.id || `v1-sched-${i + 1}`;
          if (seenV1Sched.has(id)) id = `v1-sched-${i + 1}`;
          seenV1Sched.add(id);
          return { ...s, id };
        }),
        windowBounds.startMinutes,
        windowBounds.endsNextDay,
        windowBounds.endMinutes
      ).map(({ absStart: _a, absEnd: _b, ...rest }) => rest);

      workhorseV1 = {
        summary: sanitizeProseTo12Hour(v1Raw.summary),
        schedule: normalizedV1Schedule,
        budgetItems: v1Raw.budgetItems.map((b, i) => {
          let id = b.id || `v1-budget-${i + 1}`;
          if (seenV1Budget.has(id)) id = `v1-budget-${i + 1}`;
          seenV1Budget.add(id);
          return { ...b, id };
        }),
        checklist: v1Raw.checklist.map((c, i) => {
          let id = c.id || `v1-chk-${i + 1}`;
          if (seenV1Chk.has(id)) id = `v1-chk-${i + 1}`;
          seenV1Chk.add(id);
          return {
            ...c,
            task: sanitizeProseTo12Hour(c.task),
            id,
            completed: false,
          };
        }),
        totalBudgetAllocated: Math.round(
          v1Raw.budgetItems.reduce((sum, item) => sum + (Number(item.cost) || 0), 0)
        ),
      };
      sendSSE(res, 'stage', { stage: 'workhorse_v1', data: workhorseV1 });
    }

    // ROUND 2A: Devil's Advocate (Programmatic Audit + LLM Critique)
    sendSSE(res, 'progress', { stage: 'devils_advocate', message: "Devil's Advocate running silent-trap math, weather/venue, time-window & shift audits..." });
    const progAudit = runProgrammaticAudit(workhorseV1, params, weather);

    const chaosInstructionBlock = isChaosInPlace && body.previousPlan
      ? `\n\nCHAOS IN-PLACE PATCHING DIRECTIVE (${activeChaosType || 'chaos'}):
- You are modifying an EXISTING active plan IN PLACE. DO NOT invent a brand new schedule or rename existing blocks.
- Preserve ALL existing block IDs & titles (and keep user-locked blocks & budget categories frozen).
${activeChaosType === 'delay'
  ? `- 30-MIN CHIEF GUEST / WEATHER DELAY: Keep Pre-Event and Setup blocks UNCHANGED (changeType: "unchanged"). Insert 1 30-min buffer/engagement block (e.g. "Welcome Networking / Acoustic Filler", changeType: "added") or delay main ceremony start by 30m, cascade downstream Live Event blocks +30m (changeType: "shifted", populate previousTimeRange), compress non-critical transition/teardown buffers if needed so the event ends on time (changeType: "compressed"), and update contingencyPlanB notes.`
  : activeChaosType === 'budget_cut'
    ? `- CUT BUDGET BY 20%: Previous budget was ${body.previousParams?.budget ?? body.previousPlan.totalBudgetAllocated}; NEW budget is EXACTLY ${params.budget}. Keep schedule titles/timings unchanged (changeType: "unchanged"), freeze ALL locked budget categories, trim unlocked discretionary categories, and keep the 8–10% Emergency Contingency Reserve intact.`
    : `- +50 EXTRA GUESTS RSVP'D: Previous guests was ${body.previousParams?.guests ?? Math.max(1, params.guests - 50)}; NEW guests is ${params.guests}. Keep total budget EXACTLY ${params.budget}, rebalance catering, seating, and crowd-control budget categories & checklist tasks for the extra 50 guests.`}
BASELINE PREVIOUS PLAN TO MODIFY IN PLACE:
${JSON.stringify(body.previousPlan, null, 2)}`
      : '';

    const daRaw = await generateStructuredJSON<{
      overallVerdict: string;
      auditSummary: string;
      flags: Array<{
        id: string;
        trapType: AuditTrapType;
        severity: 'Critical' | 'Warning';
        title: string;
        detail: string;
        recommendedFix: string;
      }>;
      top3Contingencies: DevilsAdvocateOutput['top3Contingencies'];
    }>(
      ai,
      AGENT_PROMPTS.devils_advocate.systemPrompt,
      `${eventContextBlock}\n\nMASTERMIND RISKS & VENUE STRATEGY:\n${JSON.stringify({
        dayOfWeek: mastermind.dayOfWeek,
        weatherRiskLevel: mastermind.weatherRiskLevel,
        weatherAdvisory: mastermind.weatherAdvisory,
        shiftAdvisory: mastermind.shiftAdvisory,
        venueStrategy: mastermind.venueStrategy,
      })}\n\n${isChaosInPlace ? 'BASELINE ACTIVE PLAN (BEFORE CHAOS):' : 'WORKHORSE DRAFT v1:'}\n${JSON.stringify(workhorseV1, null, 2)}\n\nPROGRAMMATIC AUDIT FINDINGS (MUST BE INCLUDED/ADDRESSED):\n${JSON.stringify(progAudit, null, 2)}${chaosInstructionBlock}\n\nAudit the plan (preserving existing block titles and locked items if in Chaos Mode) and produce Top 3 Plan B contingencies now (all timestamps strictly in 12-hour AM/PM format).`,
      DEVILS_ADVOCATE_SCHEMA
    );

    // Merge deterministic programmatic flags + LLM flags, deduplicating echoed programmatic IDs and guaranteeing unique IDs
    const seenFlagIds = new Set(progAudit.flags.map((f) => f.id));
    const seenFlagTitles = new Set(progAudit.flags.map((f) => f.title.trim().toLowerCase()));

    const aiFlags = (daRaw.flags || [])
      .filter((f) => {
        const normalizedTitle = (f.title || '').trim().toLowerCase();
        const isEchoedProgId = Boolean(f.id && seenFlagIds.has(f.id));
        const isDuplicateTitle = Boolean(normalizedTitle && seenFlagTitles.has(normalizedTitle));
        return !(isEchoedProgId && isDuplicateTitle);
      })
      .map((f, idx) => {
        let id = f.id && !seenFlagIds.has(f.id) ? f.id : `da-flag-${idx + 1}`;
        while (seenFlagIds.has(id)) {
          id = `da-flag-${idx + 1}-${seenFlagIds.size}`;
        }
        seenFlagIds.add(id);
        return {
          ...f,
          title: sanitizeProseTo12Hour(f.title),
          detail: sanitizeProseTo12Hour(f.detail),
          recommendedFix: sanitizeProseTo12Hour(f.recommendedFix),
          id,
          source: "Devil's Advocate AI" as const,
        };
      });

    const combinedFlags = [...progAudit.flags, ...aiFlags];

    const devilsAdvocate: DevilsAdvocateOutput = {
      overallVerdict: sanitizeProseTo12Hour(daRaw.overallVerdict),
      auditSummary: sanitizeProseTo12Hour(daRaw.auditSummary),
      flags: combinedFlags,
      top3Contingencies: (daRaw.top3Contingencies || []).slice(0, 3).map((c) => ({
        ...c,
        riskReason: sanitizeProseTo12Hour(c.riskReason),
        planBAction: sanitizeProseTo12Hour(c.planBAction),
      })),
      programmaticMetrics: {
        v1BudgetTotal: progAudit.metrics.v1BudgetTotal,
        targetBudget: progAudit.metrics.targetBudget,
        budgetVariance: progAudit.metrics.budgetVariance,
        v1ContingencyPercent: progAudit.metrics.v1ContingencyPercent,
        missingBuffersCount: progAudit.metrics.missingBuffersCount,
        missingEssentialsCount: progAudit.metrics.missingEssentialsCount,
      },
    };
    sendSSE(res, 'stage', { stage: 'devils_advocate', data: devilsAdvocate });

    // ROUND 2B: Workhorse Final v2 (Revision + Exact Reconciliation)
    sendSSE(res, 'progress', {
      stage: 'workhorse_v2',
      message: isChaosInPlace
        ? 'Workhorse patching existing schedule, budget, and Plan B contingencies in place...'
        : 'Workhorse Final v2 resolving flags, locking overrides, and balancing budget...',
    });
    const v2Raw = await generateStructuredJSON<{
      summary: string;
      schedule: WorkhorsePlan['schedule'];
      budgetItems: WorkhorsePlan['budgetItems'];
      checklist: Array<{ id: string; phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown'; task: string; owner: string; priority: 'High' | 'Medium' | 'Standard' }>;
      diffs: Array<{ id: string; area: 'Budget' | 'Schedule' | 'Checklist' | 'Contingency'; label: string; oldValue: string; newValue: string; reason: string }>;
    }>(
      ai,
      AGENT_PROMPTS.workhorse_v2.systemPrompt,
      `${eventContextBlock}\n\n${isChaosInPlace ? 'BASELINE PREVIOUS PLAN:' : 'DRAFT v1 PLAN:'}\n${JSON.stringify(workhorseV1, null, 2)}\n\nDEVIL'S ADVOCATE AUDIT & PLAN B TRIGGERS:\n${JSON.stringify(devilsAdvocate, null, 2)}${chaosInstructionBlock}\n\nFix every flag, keep all Live Event blocks inside ${windowLabel} using 12-hour AM/PM format (dayOffset: 1 ONLY for post-midnight early-morning AM blocks), embed the top 3 Plan B contingencies onto the schedule blocks, respect all LOCKED items, and ensure total budget equals EXACTLY ${params.budget}.${isChaosInPlace ? ' Populate previousTimeRange, changeType, and changeReason on every schedule block while keeping existing block IDs & titles.' : ''}`,
      WORKHORSE_V2_SCHEMA
    );

    const workhorseV2 = reconcileFinalPlan({
      v2Raw,
      v1Plan: workhorseV1,
      daOutput: devilsAdvocate,
      eventParams: params,
      lockedBudgetItems,
      lockedTimelineBlocks,
      previousPlan: isChaosInPlace ? body.previousPlan : null,
      previousScorecard: isChaosInPlace ? body.previousScorecard : null,
      previousParams: isChaosInPlace ? body.previousParams : null,
      chaosType: isChaosInPlace ? activeChaosType : undefined,
    });

    sendSSE(res, 'stage', { stage: 'workhorse_v2', data: workhorseV2 });
    sendSSE(res, 'complete', { ok: true });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error during planning pipeline.';
    sendSSE(res, 'error', { message });
    res.end();
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Eventra server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
