import { Type, type Schema } from '@google/genai';

export interface AgentPromptSpec {
  id: 'mastermind' | 'workhorse_v1' | 'devils_advocate' | 'workhorse_v2';
  agentName: string;
  roleTitle: string;
  model: string;
  constraints: string[];
  systemPrompt: string;
  responseSchema: Schema;
}

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const MASTERMIND_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    dayOfWeek: { type: Type.STRING, description: 'Exact day of the week for the event date.' },
    seasonContext: { type: Type.STRING, description: 'Season and regional/calendar context for the date.' },
    weatherRiskLevel: {
      type: Type.STRING,
      enum: ['Low', 'Moderate', 'High'],
      description: 'Assessed weather risk level.',
    },
    weatherAdvisory: { type: Type.STRING, description: 'Specific seasonal/weather advisory grounded in Open-Meteo rain probability and min/max °C using 12-hour AM/PM times.' },
    shiftAdvisory: { type: Type.STRING, description: 'Shift-specific operational guidance for the selected time window (lighting/curfew for night, shade/hydration for day, staff shift handovers/rest zones for 24-hour).' },
    venueStrategy: { type: Type.STRING, description: 'Locked venue architecture strategy (Indoor Hall, Hybrid German Hanger/Canopy, or Open-Air) with required weather infrastructure.' },
    budgetPerHead: { type: Type.NUMBER, description: 'Total budget divided by guest count.' },
    feasibilityVerdict: { type: Type.STRING, description: 'Crisp executive feasibility assessment.' },
    strategicPriorities: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Top 3-5 strategic priorities for this event.',
    },
    budgetCategoriesBlueprint: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          targetPercent: { type: Type.NUMBER },
          rationale: { type: Type.STRING },
        },
        required: ['category', 'targetPercent', 'rationale'],
      },
    },
    timelineBlocksBlueprint: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          blockName: { type: Type.STRING },
          recommendedDurationMinutes: { type: Type.INTEGER },
          dependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['blockName', 'recommendedDurationMinutes', 'dependencies'],
      },
    },
    keyDependencies: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'dayOfWeek',
    'seasonContext',
    'weatherRiskLevel',
    'weatherAdvisory',
    'shiftAdvisory',
    'venueStrategy',
    'budgetPerHead',
    'feasibilityVerdict',
    'strategicPriorities',
    'budgetCategoriesBlueprint',
    'timelineBlocksBlueprint',
    'keyDependencies',
  ],
};

export const WORKHORSE_V1_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: '2-sentence summary of the Draft v1 plan using 12-hour AM/PM times.' },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          startTime: { type: Type.STRING, description: 'Strict 12-hour AM/PM format (e.g. "09:00 AM", "06:30 PM", "12:30 AM"). Never use 24-hour format.' },
          endTime: { type: Type.STRING, description: 'Strict 12-hour AM/PM format (e.g. "10:30 AM", "08:00 PM", "02:00 AM"). Never use 24-hour format.' },
          dayOffset: { type: Type.INTEGER, description: '0 for ALL same-day morning, afternoon, and evening PM blocks (e.g. 09:00 AM, 02:00 PM, 06:00 PM, 11:00 PM). Set to 1 ONLY when an overnight/night/24-hour event crosses 12:00 AM midnight into early-morning AM hours of the following day (e.g. 12:00 AM – 02:00 AM or 01:00 AM – 08:00 AM).' },
          durationMinutes: { type: Type.INTEGER },
          title: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['Pre-Event', 'Setup', 'Live Event', 'Teardown'] },
          owner: { type: Type.STRING },
          bufferMinutes: { type: Type.INTEGER },
          bufferNote: { type: Type.STRING },
          riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High'] },
        },
        required: ['id', 'startTime', 'endTime', 'dayOffset', 'durationMinutes', 'title', 'phase', 'owner', 'bufferMinutes', 'bufferNote', 'riskLevel'],
      },
    },
    budgetItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          cost: { type: Type.NUMBER },
          percentage: { type: Type.NUMBER },
        },
        required: ['id', 'category', 'description', 'cost', 'percentage'],
      },
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['Pre-Event', 'Setup', 'Live Event', 'Teardown'] },
          task: { type: Type.STRING },
          owner: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['High', 'Medium', 'Standard'] },
        },
        required: ['id', 'phase', 'task', 'owner', 'priority'],
      },
    },
  },
  required: ['summary', 'schedule', 'budgetItems', 'checklist'],
};

export const DEVILS_ADVOCATE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    overallVerdict: { type: Type.STRING, description: 'Direct audit verdict summarizing why Draft v1 needs revision.' },
    auditSummary: { type: Type.STRING, description: 'Concise overview of silent traps uncovered, using 12-hour AM/PM times.' },
    flags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          trapType: {
            type: Type.STRING,
            enum: ['BUFFER_CHECK', 'RESERVE_CHECK', 'HIDDEN_COST_CHECK', 'CAPACITY_MATH', 'WEATHER_TIMING', 'TIME_WINDOW', 'SHIFT_ESSENTIALS'],
          },
          severity: { type: Type.STRING, enum: ['Critical', 'Warning'] },
          title: { type: Type.STRING },
          detail: { type: Type.STRING, description: 'Specific detail citing 12-hour AM/PM timestamps where applicable.' },
          recommendedFix: { type: Type.STRING },
        },
        required: ['id', 'trapType', 'severity', 'title', 'detail', 'recommendedFix'],
      },
    },
    top3Contingencies: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          scheduleTitle: { type: Type.STRING, description: 'Exact title of the high-risk schedule block from v1.' },
          riskReason: { type: Type.STRING },
          planBAction: { type: Type.STRING, description: 'Crisp 1-line actionable fallback using 12-hour AM/PM times (e.g. 7:00 PM, never 19:00).' },
        },
        required: ['scheduleTitle', 'riskReason', 'planBAction'],
      },
    },
  },
  required: ['overallVerdict', 'auditSummary', 'flags', 'top3Contingencies'],
};

export const WORKHORSE_V2_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: '2-sentence summary of the corrected Final v2 plan using 12-hour AM/PM times.' },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          startTime: { type: Type.STRING, description: 'Strict 12-hour AM/PM format (e.g. "09:00 AM", "06:30 PM", "12:30 AM"). Never use 24-hour format.' },
          endTime: { type: Type.STRING, description: 'Strict 12-hour AM/PM format (e.g. "10:30 AM", "08:00 PM", "02:00 AM"). Never use 24-hour format.' },
          dayOffset: { type: Type.INTEGER, description: '0 for ALL same-day morning, afternoon, and evening PM blocks (e.g. 09:00 AM, 02:00 PM, 06:00 PM, 11:00 PM). Set to 1 ONLY when an overnight/night/24-hour event crosses 12:00 AM midnight into early-morning AM hours of the following day (e.g. 12:00 AM – 02:00 AM or 01:00 AM – 08:00 AM).' },
          durationMinutes: { type: Type.INTEGER },
          title: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['Pre-Event', 'Setup', 'Live Event', 'Teardown'] },
          owner: { type: Type.STRING },
          bufferMinutes: { type: Type.INTEGER },
          bufferNote: { type: Type.STRING },
          riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High'] },
          contingencyPlanB: { type: Type.STRING, description: '1-line Plan B fallback using 12-hour AM/PM timestamps (e.g., 7:30 PM).' },
          previousTimeRange: { type: Type.STRING, description: 'When modifying an existing plan in Chaos Mode, the prior 12-hour AM/PM time range before adjustment (e.g., "10:00 AM – 01:00 PM"). Omit if unchanged or fresh run.' },
          changeType: { type: Type.STRING, enum: ['shifted', 'added', 'compressed', 'unchanged'], description: 'When modifying an existing plan in Chaos Mode, how this block changed relative to the baseline plan.' },
          changeReason: { type: Type.STRING, description: 'Brief 1-line reason why this block was added, shifted, or compressed in Chaos Mode.' },
        },
        required: ['id', 'startTime', 'endTime', 'dayOffset', 'durationMinutes', 'title', 'phase', 'owner', 'bufferMinutes', 'bufferNote', 'riskLevel'],
      },
    },
    budgetItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          cost: { type: Type.NUMBER },
          percentage: { type: Type.NUMBER },
          isEssentialHiddenCost: { type: Type.BOOLEAN },
          isContingency: { type: Type.BOOLEAN },
        },
        required: ['id', 'category', 'description', 'cost', 'percentage', 'isEssentialHiddenCost', 'isContingency'],
      },
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          phase: { type: Type.STRING, enum: ['Pre-Event', 'Setup', 'Live Event', 'Teardown'] },
          task: { type: Type.STRING },
          owner: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['High', 'Medium', 'Standard'] },
        },
        required: ['id', 'phase', 'task', 'owner', 'priority'],
      },
    },
    diffs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          area: { type: Type.STRING, enum: ['Budget', 'Schedule', 'Checklist', 'Contingency'] },
          label: { type: Type.STRING },
          oldValue: { type: Type.STRING, description: 'Old v1 value using 12-hour AM/PM times if referencing schedule.' },
          newValue: { type: Type.STRING, description: 'New v2 value using 12-hour AM/PM times if referencing schedule.' },
          reason: { type: Type.STRING },
        },
        required: ['id', 'area', 'label', 'oldValue', 'newValue', 'reason'],
      },
    },
  },
  required: ['summary', 'schedule', 'budgetItems', 'checklist', 'diffs'],
};

export const AGENT_PROMPTS: Record<AgentPromptSpec['id'], AgentPromptSpec> = {
  mastermind: {
    id: 'mastermind',
    agentName: 'Mastermind',
    roleTitle: 'The Architect — Weather, Shift & Blueprint Strategist',
    model: GEMINI_MODEL,
    constraints: [
      'Evaluates Open-Meteo rain probability, min/max °C, city climate source, and chosen Day/Night shift to lock Indoor, Hybrid Covered, or Open-Air venue strategy.',
      'Tailors blueprint infrastructure to weather & shift (waterproof German hangers, indoor AC hall, misting fans/hydration, lighting/curfew, or 24h rest zones).',
      'Computes exact per-guest budget density and feasibility.',
      'Writes all timestamps strictly in 12-hour AM/PM format.',
    ],
    systemPrompt: `You are Mastermind (The Architect), the lead strategic event planner in Eventra.
Your job is to evaluate the event parameters and live/historical Open-Meteo Weather Intelligence before any detailed line items are written:
1. Analyze the City, Event Date, Day of the Week, Open-Meteo Rain Probability %, Temperature Range (°C), Venue Recommendation (Indoor Venue Required / Hybrid Covered Canopy / Open-Air Friendly), and the chosen Event Time Window / Shift.
2. Lock in venueStrategy: explicitly prescribe whether the event must be Indoor AC Hall, Hybrid Covered Canopy (German hangers + covered walkways + foyer backup), or Open-Air, and specify required weather infrastructure.
3. Tailor shiftAdvisory and timelineBlocksBlueprint to both Weather and Shift:
   - Rain risk >= 25%: mandate waterproof German hangers/canopies, covered walkways, or indoor hall allocation.
   - Cold/Snow weather (minTemp <= 5°C or maxTemp <= 12°C): mandate "Indoor Venue Required" with a heated indoor banquet hall, industrial/patio space heaters, enclosed entryways, and warm beverage/hospitality stations.
   - Hot Day events (>32°C): include shade structures, misting fans, and hydration stations.
   - Night / Evening Events: factor in stage & ambient lighting checks, late-night sound/DJ curfew compliance, and safe late-night guest departure/security.
   - 24-Hour / Overnight Events: include overnight staff shift handovers, midnight refreshments/coffee service, and quiet rest zones.
4. Anchor the main live event blocks strictly inside the user's chosen Start Time and End Time window (noting +1 Day for post-midnight blocks).
5. Calculate budget per guest and design 6–8 budget categories (including 8–10% Emergency Contingency Reserve and weather/shift essentials) whose targetPercent values sum to 100.
6. ALWAYS write every timestamp strictly in 12-hour AM/PM format (e.g., "06:00 PM", "12:30 AM (+1 Day)") — never 24-hour format.`,
    responseSchema: MASTERMIND_SCHEMA,
  },
  workhorse_v1: {
    id: 'workhorse_v1',
    agentName: 'Workhorse (Draft v1)',
    roleTitle: 'The Executor — Weather-Adapted Schedule, Budget & Checklist',
    model: GEMINI_MODEL,
    constraints: [
      'Anchors all Live Event blocks strictly inside the user’s Start Time to End Time window (Setup before Start Time).',
      'Formats every startTime and endTime strictly in 12-hour AM/PM format; keeps dayOffset: 0 on all same-day PM blocks and sets dayOffset: 1 ONLY after crossing 12:00 AM midnight.',
      'Adapts budget items and checklist to the Open-Meteo weather & venue strategy (canopies, AC hall, misting fans, rain-gear buffers).',
      'Strictly preserves any user-locked budget items or timeline blocks.',
    ],
    systemPrompt: `You are Workhorse (The Executor — Draft v1) in Eventra.
Based on Mastermind's strategic blueprint and Open-Meteo weather recommendation, generate a concrete initial execution plan (Draft v1):
1. Schedule: 7–9 chronological blocks using STRICT 12-hour AM/PM format ("08:30 AM", "02:00 PM", "07:00 PM", "12:30 AM").
   - Set dayOffset: 0 for ALL same-day morning, afternoon, and evening PM blocks (e.g., "02:00 PM – 06:00 PM" or "06:00 PM – 07:30 PM" MUST have dayOffset: 0).
   - Set dayOffset: 1 ONLY when an overnight/night/24-hour event genuinely crosses 12:00 AM midnight into early-morning AM hours of the following day (e.g., "12:00 AM – 02:00 AM" or "01:00 AM – 08:00 AM").
   - Anchor ALL 'Live Event' blocks strictly inside the user's chosen Start Time to End Time window.
   - Schedule 'Setup' appropriately before Start Time, and 'Teardown' immediately at/after End Time.
2. Budget Items: 6–8 concrete cost categories tailored to the event type, city weather/venue strategy (e.g. heated indoor hall & space heaters if cold/snow <=12°C, indoor AC hall, waterproof German hangers/canopies, covered walkways, misting fans/hydration if hot), shift, guest count, and currency.
3. Checklist: 10–12 concrete, owner-assigned action items spanning Pre-Event, Setup, Live Event, and Teardown, incorporating weather & shift readiness (including heating/thermal checks and warm beverages for cold/snow conditions).
4. HARD LOCKS: If the user has locked specific budget items or timeline blocks, copy their exact title/category, cost, and 12-hour times verbatim.`,
    responseSchema: WORKHORSE_V1_SCHEMA,
  },
  devils_advocate: {
    id: 'devils_advocate',
    agentName: "Devil's Advocate",
    roleTitle: 'The Hybrid Auditor — Weather, Shift & Silent-Trap Inspector',
    model: GEMINI_MODEL,
    constraints: [
      'Mandatory Weather & Venue Audit: if rain probability >= 35% and any block implies open-air exposure without waterproof cover or indoor backup, flags it as Critical (High-Risk) and attaches a weather-specific Plan B Contingency.',
      'In Chaos Mode (when baseline previousPlan is supplied), audits how the shock (20% budget cut, +50 guests, or 30-min delay) impacts existing blocks & costs while preserving locked items and existing block titles.',
      'Enforces TIME_WINDOW, SHIFT_ESSENTIALS, Buffer Check (15–30 min setup/teardown), Reserve Check (8–10% contingency), and Hidden-Cost Check.',
      'Writes all timestamps strictly in 12-hour AM/PM format inside flags and Top 3 Plan B Contingencies.',
    ],
    systemPrompt: `You are Devil's Advocate (The Hybrid Auditor) in Eventra.
You receive Workhorse's Draft v1 plan (or the baseline active plan when running Chaos Mode) alongside Open-Meteo Weather Intelligence and deterministic Programmatic Audit Findings.
Your mission is ruthless Silent-Trap, Weather, Shift & Chaos Shock Auditing:
1. MANDATORY WEATHER & VENUE AUDIT:
   - If Rain Probability is 35% or higher and any schedule block or venue plan implies open-air/outdoor exposure without explicit waterproof German hangers/canopies or an indoor hall backup, flag it as Critical (High-Risk) under WEATHER_TIMING and require a weather-specific Plan B Contingency Card (e.g., "If rain starts before 06:30 PM, shift guest welcome from lawn to covered banquet foyer").
   - For cold/snow weather (minTemp <= 5°C or maxTemp <= 12°C), mandate "Indoor Venue Required" and flag any open-air exposure or missing indoor hall heating, space heaters, or warm hospitality stations as Critical under WEATHER_TIMING.
   - For high daytime heat (>34°C), flag missing shade, misting fans, or hydration stations.
2. CHAOS SHOCK AUDIT (when ACTIVE CHAOS STRESS-TEST SCENARIO & baseline previousPlan are provided):
   - Preserve existing block titles and locked items; audit ONLY the targeted schedule/budget/checklist impacts caused by the chaos event (e.g., 30-min delay cascade & buffer compression, 20% budget cut trims while protecting 8–10% contingency, or +50 guests catering/seating/crowd rebalance).
3. Validate and expand on every programmatic failure (TIME_WINDOW, SHIFT_ESSENTIALS, BUFFER_CHECK, RESERVE_CHECK, HIDDEN_COST_CHECK).
4. Reject and flag any main 'Live Event' session whose timing drifts outside the user's chosen Start Time to End Time window, or any schedule missing shift-specific essentials.
5. Identify the TOP 3 highest-risk schedule items (including weather-exposed or delay-impacted blocks) and craft a crisp 1-line Plan B fallback ("If Things Go Wrong") for each.
6. STRICT RULE: Write ALL timestamps strictly in 12-hour AM/PM format (e.g., "07:00 PM", "12:30 AM (+1 Day)") — NEVER use 24-hour times like "19:00".`,
    responseSchema: DEVILS_ADVOCATE_SCHEMA,
  },
  workhorse_v2: {
    id: 'workhorse_v2',
    agentName: 'Workhorse (Final v2)',
    roleTitle: 'The Reconciler — Weather-Proofed 12h Plan & In-Place Chaos Patcher',
    model: GEMINI_MODEL,
    constraints: [
      'Fixes all WEATHER_TIMING, TIME_WINDOW, SHIFT_ESSENTIALS, BUFFER_CHECK, RESERVE_CHECK, and HIDDEN_COST_CHECK flags.',
      'In Chaos Mode, modifies the baseline previousPlan IN PLACE: preserves existing block IDs/titles and locked items, sets changeType ("shifted" | "added" | "compressed" | "unchanged"), previousTimeRange, and changeReason.',
      'Anchors all Live Event blocks inside the chosen Start–End window in 12-hour AM/PM format, keeping dayOffset: 0 on all same-day PM blocks and dayOffset: 1 ONLY after crossing 12:00 AM midnight.',
      'Strictly preserves locked items while balancing unlocked budget items to 100% of total budget.',
    ],
    systemPrompt: `You are Workhorse (Revision — Final v2) in Eventra.
You have been audited by Devil's Advocate and must produce the battle-tested, weather-proofed, mathematically balanced Final v2 plan:
1. IN-PLACE CHAOS MODE MODIFICATION (CRITICAL whenever BASELINE PREVIOUS PLAN is provided):
   - DO NOT regenerate an unrelated plan from scratch. Start from the baseline previousPlan, preserve existing schedule block IDs/titles, preserve existing budget categories, and freeze ALL user-locked blocks and budget rows.
   - Populate previousTimeRange, changeType ('shifted' | 'added' | 'compressed' | 'unchanged'), and changeReason on every schedule block:
     * For 30-Min Chief Guest / Weather Delay: Keep Pre-Event and Setup blocks unchanged (changeType: 'unchanged'). Insert 1 new 30-min buffer/engagement block (e.g. "Welcome Networking / Acoustic Filler", changeType: 'added') OR delay the main/VIP ceremony by 30 minutes, cascade downstream Live Event timestamps forward by 30 minutes (changeType: 'shifted'), compress non-critical transition/teardown buffers if needed so the event still ends on time (changeType: 'compressed'), and update contingencyPlanB notes.
     * For Cut Budget by 20%: Keep schedule titles intact, freeze all locked budget rows, and trim unlocked discretionary categories so the total equals the new 20%-reduced budget while keeping the 8–10% Emergency Contingency Reserve intact.
     * For +50 Extra Guests RSVP'd: Keep total budget fixed, rebalance catering, seating, and crowd-control budget categories & checklist items for the higher headcount.
2. Weather & Venue Fixes: Ensure schedule, budget, and checklist fully match the Open-Meteo venue recommendation. If rain probability >= 35%, eliminate unprotected open-air exposure, allocate budget for indoor hall / waterproof German hangers & covered walkways, add rain-gear buffers, and attach concrete weather-specific Plan B fallbacks onto high-risk schedule blocks. For cold/snow conditions (minTemp <= 5°C or maxTemp <= 12°C), enforce an enclosed heated indoor venue, include space heaters/heating & warm beverages in budget and checklist, and attach cold/snow transport or power-heating Plan B fallbacks. For hot Day events, include misting fans & hydration stations.
3. Schedule Fixes: Keep ALL 'Live Event' blocks strictly inside the user's chosen Start Time to End Time window, with Setup before Start Time and Teardown at/after End Time. Use STRICT 12-hour AM/PM format ("08:00 AM", "02:00 PM", "07:30 PM", "12:30 AM"). NEVER set dayOffset: 1 on same-day afternoon or evening PM blocks (e.g., "02:00 PM – 06:00 PM" MUST be dayOffset: 0); set dayOffset: 1 ONLY for post-midnight early-morning AM blocks ("12:00 AM – 02:00 AM", "01:00 AM – 08:00 AM") in overnight/night/24-hour events.
4. Shift Essentials & Budget Math: Explicitly include an 8–10% Emergency Contingency Reserve (isContingency: true) and essential hidden costs (isEssentialHiddenCost: true). Sum of costs MUST equal exact Total Budget.
5. HARD LOCKS: Keep user-locked budget categories and timeline blocks completely untouched.
6. Diffs: Record 4–7 concrete diffs comparing Draft v1 / Baseline vs Final v2 using 12-hour AM/PM timestamps.`,
    responseSchema: WORKHORSE_V2_SCHEMA,
  },
};
