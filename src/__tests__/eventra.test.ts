import { afterEach, describe, expect, it, vi } from 'vitest';
import { Type } from '@google/genai';
import {
  deriveVenueRecommendation,
  fetchWeatherAnalysis,
  formatResolvedLocation,
  resolveLocationAlias,
  selectBestGeocodingResult,
} from '../../server/weatherService.ts';
import {
  reconcileFinalPlan,
  runProgrammaticAudit,
} from '../../server/auditAndMath.ts';
import {
  computeWindowBounds,
  formatMinutesTo12Hour,
  formatScheduleTimeRange,
  normalizeTo12Hour,
  parseTimeToMinutes,
  resolveScheduleTimelineWithRollover,
  sanitizeProseTo12Hour,
} from '../utils/timeUtils.ts';
import {
  AGENT_PROMPTS,
  DEVILS_ADVOCATE_SCHEMA,
  GEMINI_MODEL,
  MASTERMIND_SCHEMA,
  WORKHORSE_V1_SCHEMA,
  WORKHORSE_V2_SCHEMA,
} from '../prompts.ts';
import type {
  DevilsAdvocateOutput,
  EventParams,
  WorkhorsePlan,
} from '../types.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('1. Weather & Venue Logic (weatherService.ts)', () => {
  it('maps regional aliases such as Kashmir to Srinagar and extracts country hints', () => {
    const kashmir = resolveLocationAlias('kashmir');
    expect(kashmir.geocodingQuery).toBe('Srinagar');
    expect(kashmir.explicitCountryHint).toBeNull();

    const goa = resolveLocationAlias('  Goa  ');
    expect(goa.geocodingQuery).toBe('Panjim');

    const withHint = resolveLocationAlias('Hyderabad, India');
    expect(withHint.geocodingQuery).toBe('Hyderabad');
    expect(withHint.explicitCountryHint).toBe('India');
  });

  it('prioritizes Indian cities when currency is INR or no country hint is given', () => {
    const candidates = [
      {
        name: 'Hyderabad',
        country: 'Pakistan',
        country_code: 'PK',
        admin1: 'Sindh',
        population: 1900000,
        latitude: 25.396,
        longitude: 68.357,
      },
      {
        name: 'Hyderabad',
        country: 'India',
        country_code: 'IN',
        admin1: 'Telangana',
        population: 6809970,
        latitude: 17.385,
        longitude: 78.4867,
      },
      {
        name: 'Pune',
        country: 'India',
        country_code: 'IN',
        admin1: 'Maharashtra',
        population: 3124458,
        latitude: 18.5204,
        longitude: 73.8567,
      },
    ];

    const bestInr = selectBestGeocodingResult(candidates, { currency: 'INR' });
    expect(bestInr?.country_code).toBe('IN');
    expect(bestInr?.name).toBe('Hyderabad');

    const bestUsdNoHint = selectBestGeocodingResult(
      [
        {
          name: 'Aurangabad',
          country: 'United States',
          country_code: 'US',
          population: 5000000,
          latitude: 40,
          longitude: -74,
        },
        {
          name: 'Aurangabad',
          country: 'India',
          country_code: 'IN',
          population: 1175116,
          latitude: 19.8762,
          longitude: 75.3433,
        },
      ],
      { currency: 'USD' }
    );
    expect(bestUsdNoHint?.country_code).toBe('IN');

    const explicitHint = selectBestGeocodingResult(candidates, {
      currency: 'INR',
      explicitCountryHint: 'Pakistan',
    });
    expect(explicitHint?.country_code).toBe('PK');
  });

  it('classifies venues accurately for high rain, cold/snow, moderate rain, and mild clear weather', () => {
    const highRain = deriveVenueRecommendation(68, 22, 29);
    expect(highRain.venueTier).toBe('indoor');
    expect(highRain.venueRecommendation).toBe('Indoor Venue Required');

    const coldSnow = deriveVenueRecommendation(10, 2, 10);
    expect(coldSnow.venueTier).toBe('indoor');
    expect(coldSnow.venueRecommendation).toBe('Indoor Venue Required');
    expect(coldSnow.venueReason).toMatch(/heated/i);

    const moderateRain = deriveVenueRecommendation(35, 21, 28);
    expect(moderateRain.venueTier).toBe('hybrid');
    expect(moderateRain.venueRecommendation).toBe('Hybrid / Covered Canopy Setup');

    const mildClear = deriveVenueRecommendation(10, 18, 28);
    expect(mildClear.venueTier).toBe('open_air');
    expect(mildClear.venueRecommendation).toBe('Open-Air / Outdoor Friendly');
  });

  it('resolves mocked Open-Meteo geocoding + forecast deterministically for Kashmir', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: [
            {
              name: 'Srinagar',
              admin1: 'Jammu and Kashmir',
              country: 'India',
              country_code: 'IN',
              population: 1200000,
              latitude: 34.0837,
              longitude: 74.7973,
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          daily: {
            precipitation_probability_max: [60],
            temperature_2m_min: [1],
            temperature_2m_max: [9],
          },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);

    const analysis = await fetchWeatherAnalysis('kashmir', todayIso, 'INR');
    expect(analysis.resolvedLocation).toBe(
      formatResolvedLocation({
        name: 'Srinagar',
        admin1: 'Jammu and Kashmir',
        country: 'India',
      })
    );
    expect(analysis.venueRecommendation).toBe('Indoor Venue Required');
    expect(analysis.venueTier).toBe('indoor');
    expect(analysis.rainProbability).toBe(60);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('2. Schedule & Budget Math (timeUtils.ts & auditAndMath.ts)', () => {
  it('formats and normalizes timestamps strictly to 12-hour AM/PM format', () => {
    expect(formatMinutesTo12Hour(0)).toBe('12:00 AM');
    expect(formatMinutesTo12Hour(9 * 60)).toBe('09:00 AM');
    expect(formatMinutesTo12Hour(12 * 60)).toBe('12:00 PM');
    expect(formatMinutesTo12Hour(18 * 60 + 30)).toBe('06:30 PM');

    expect(normalizeTo12Hour('18:45')).toBe('06:45 PM');
    expect(normalizeTo12Hour('00:15')).toBe('12:15 AM');
    expect(parseTimeToMinutes('06:30 PM')).toBe(18 * 60 + 30);

    const prose = sanitizeProseTo12Hour('Doors open at 18:30 and keynote starts at 19:00.');
    expect(prose).toBe('Doors open at 06:30 PM and keynote starts at 07:00 PM.');
  });

  it('prevents false (+1 Day) rollover on same-day PM blocks and marks post-midnight blocks accurately', () => {
    const nightBounds = computeWindowBounds('06:00 PM', '01:00 AM', 'night');
    expect(nightBounds.endsNextDay).toBe(true);
    expect(nightBounds.totalHours).toBe(7);

    const resolved = resolveScheduleTimelineWithRollover(
      [
        { startTime: '05:00 PM', endTime: '06:00 PM', durationMinutes: 60 },
        { startTime: '06:00 PM', endTime: '11:30 PM', durationMinutes: 330 },
        { startTime: '11:30 PM', endTime: '12:30 AM', durationMinutes: 60 },
        { startTime: '12:30 AM', endTime: '01:00 AM', durationMinutes: 30 },
      ],
      nightBounds.startMinutes,
      nightBounds.endsNextDay,
      nightBounds.endMinutes
    );

    expect(resolved[0].dayOffset).toBe(0);
    expect(resolved[1].dayOffset).toBe(0);
    expect(resolved[1].endsNextDay).toBe(false);
    expect(resolved[2].endsNextDay).toBe(true);
    expect(resolved[3].dayOffset).toBe(1);
    expect(formatScheduleTimeRange(resolved[3])).toBe('12:30 AM – 01:00 AM (+1 Day)');
  });

  it('validates budget sum and 8-10% contingency reserve in runProgrammaticAudit', () => {
    const baseParams: EventParams = {
      eventType: 'Corporate Workshop',
      city: 'Pune',
      eventDate: '2026-11-14',
      shiftType: 'day',
      startTime: '09:00 AM',
      endTime: '05:00 PM',
      endsNextDay: false,
      budget: 100000,
      currency: 'INR',
      guests: 100,
    };

    const flawedDraft: WorkhorsePlan = {
      summary: 'Initial draft',
      totalBudgetAllocated: 112000,
      schedule: [
        {
          id: 's1',
          startTime: '09:00 AM',
          endTime: '05:00 PM',
          durationMinutes: 480,
          title: 'Main Workshop',
          phase: 'Live Event',
          owner: 'Lead',
          bufferMinutes: 0,
          bufferNote: 'None',
          riskLevel: 'Medium',
        },
      ],
      budgetItems: [
        {
          id: 'b1',
          category: 'Venue & Catering',
          description: 'Hall + Lunch',
          cost: 107000,
          percentage: 95.5,
        },
        {
          id: 'b2',
          category: 'Emergency Contingency Reserve',
          description: 'Small buffer',
          cost: 5000,
          percentage: 4.5,
          isContingency: true,
        },
      ],
      checklist: [
        {
          id: 'c1',
          phase: 'Pre-Event',
          task: 'Confirm hall',
          owner: 'Lead',
          priority: 'High',
          completed: false,
        },
      ],
    };

    const audit = runProgrammaticAudit(flawedDraft, baseParams);
    expect(audit.metrics.v1BudgetTotal).toBe(112000);
    expect(audit.metrics.budgetVariance).toBe(12000);
    expect(audit.metrics.v1ContingencyPercent).toBe(5);
    expect(audit.flags.some((f) => f.trapType === 'CAPACITY_MATH')).toBe(true);
    expect(audit.flags.some((f) => f.trapType === 'RESERVE_CHECK')).toBe(true);
    expect(audit.flags.some((f) => f.trapType === 'BUFFER_CHECK')).toBe(true);

    const healthyDraft: WorkhorsePlan = {
      ...flawedDraft,
      totalBudgetAllocated: 100000,
      budgetItems: [
        {
          id: 'b1',
          category: 'Venue & Catering',
          description: 'Power backup generator, venue permit, GST tax, freight logistics, and AV mic testing included',
          cost: 91000,
          percentage: 91,
        },
        {
          id: 'b2',
          category: 'Emergency Contingency Reserve',
          description: 'Dedicated 9% safety reserve',
          cost: 9000,
          percentage: 9,
          isContingency: true,
        },
      ],
    };

    const healthyAudit = runProgrammaticAudit(healthyDraft, baseParams);
    expect(healthyAudit.metrics.budgetVariance).toBe(0);
    expect(healthyAudit.metrics.v1ContingencyPercent).toBe(9);
    expect(healthyAudit.flags.some((f) => f.trapType === 'CAPACITY_MATH')).toBe(false);
    expect(healthyAudit.flags.some((f) => f.trapType === 'RESERVE_CHECK')).toBe(false);
  });

  it('reconciles Final v2 budget items to exactly 100% of target budget while preserving locked items', () => {
    const eventParams: EventParams = {
      eventType: 'College Tech Fest',
      city: 'Pune',
      eventDate: '2026-11-14',
      shiftType: 'day',
      startTime: '09:00 AM',
      endTime: '05:00 PM',
      endsNextDay: false,
      budget: 150000,
      currency: 'INR',
      guests: 250,
    };

    const v1Plan: WorkhorsePlan = {
      summary: 'Draft v1',
      totalBudgetAllocated: 165000,
      schedule: [],
      budgetItems: [
        {
          id: 'b1',
          category: 'Venue Rental',
          description: 'Main auditorium',
          cost: 60000,
          percentage: 40,
        },
      ],
      checklist: [],
    };

    const daOutput: DevilsAdvocateOutput = {
      overallVerdict: 'Needs reconciliation',
      auditSummary: 'Budget variance and missing reserve',
      flags: [],
      top3Contingencies: [],
      programmaticMetrics: {
        v1BudgetTotal: 165000,
        targetBudget: 150000,
        budgetVariance: 15000,
        v1ContingencyPercent: 0,
        missingBuffersCount: 1,
        missingEssentialsCount: 1,
      },
    };

    const reconciled = reconcileFinalPlan({
      v2Raw: {
        summary: 'Reconciled Final Plan',
        schedule: [
          {
            id: 's1',
            startTime: '08:30 AM',
            endTime: '09:00 AM',
            durationMinutes: 30,
            title: 'Setup & AV Check',
            phase: 'Setup',
            owner: 'AV Lead',
            bufferMinutes: 15,
            bufferNote: 'Calibration buffer',
            riskLevel: 'Low',
          },
          {
            id: 's2',
            startTime: '09:00 AM',
            endTime: '05:00 PM',
            durationMinutes: 480,
            title: 'Main Tech Fest',
            phase: 'Live Event',
            owner: 'Organizer',
            bufferMinutes: 15,
            bufferNote: 'Transition buffer',
            riskLevel: 'Low',
          },
        ],
        budgetItems: [
          {
            id: 'b1',
            category: 'Venue Rental',
            description: 'Main auditorium',
            cost: 50000,
            percentage: 33.3,
          },
          {
            id: 'b2',
            category: 'Catering & Hydration',
            description: 'Lunch and water stations',
            cost: 45000,
            percentage: 30,
          },
          {
            id: 'b3',
            category: 'Power, Permits & AV',
            description: 'Generator backup, permits, GST',
            cost: 30000,
            percentage: 20,
            isEssentialHiddenCost: true,
          },
          {
            id: 'b4',
            category: 'Emergency Contingency Reserve',
            description: '9% reserve',
            cost: 13500,
            percentage: 9,
            isContingency: true,
          },
        ],
        checklist: [
          {
            id: 'c1',
            phase: 'Setup',
            task: 'Run mic check at 08:30 AM',
            owner: 'AV Lead',
            priority: 'High',
          },
        ],
        diffs: [
          {
            id: 'd1',
            area: 'Budget',
            label: 'Total Reconciliation',
            oldValue: '165000',
            newValue: '150000',
            reason: 'Balanced to target budget',
          },
        ],
      },
      v1Plan,
      daOutput,
      eventParams,
      lockedBudgetItems: [{ category: 'Venue Rental', cost: 60000 }],
      lockedTimelineBlocks: [],
    });

    const lockedVenue = reconciled.plan.budgetItems.find(
      (b) => b.category === 'Venue Rental'
    );
    expect(lockedVenue?.cost).toBe(60000);
    expect(lockedVenue?.isLocked).toBe(true);

    const sumCost = reconciled.plan.budgetItems.reduce((acc, b) => acc + b.cost, 0);
    expect(sumCost).toBe(150000);
    expect(reconciled.plan.totalBudgetAllocated).toBe(150000);

    const sumPct = reconciled.plan.budgetItems.reduce((acc, b) => acc + b.percentage, 0);
    expect(sumPct).toBeCloseTo(100, 1);
    expect(reconciled.scorecard.contingencyAmountSecured).toBeGreaterThan(0);
  });
});

describe('3. Prompt Integrity (prompts.ts)', () => {
  it('uses gemini-3.5-flash-lite and defines all four agent specs cleanly', () => {
    expect(GEMINI_MODEL).toBe('gemini-3.5-flash-lite');

    const agentIds = [
      'mastermind',
      'workhorse_v1',
      'devils_advocate',
      'workhorse_v2',
    ] as const;

    for (const id of agentIds) {
      const spec = AGENT_PROMPTS[id];
      expect(spec).toBeDefined();
      expect(spec.model).toBe('gemini-3.5-flash-lite');
      expect(spec.systemPrompt.trim().length).toBeGreaterThan(100);
      expect(spec.constraints.length).toBeGreaterThanOrEqual(3);
      expect(spec.responseSchema.type).toBe(Type.OBJECT);
      expect(spec.systemPrompt).toMatch(/12-hour AM\/PM/i);
    }
  });

  it('enforces required structured JSON fields across all Gemini responseSchemas', () => {
    expect(MASTERMIND_SCHEMA.required).toEqual(
      expect.arrayContaining([
        'dayOfWeek',
        'weatherRiskLevel',
        'venueStrategy',
        'budgetCategoriesBlueprint',
        'timelineBlocksBlueprint',
      ])
    );

    expect(WORKHORSE_V1_SCHEMA.required).toEqual(
      expect.arrayContaining(['summary', 'schedule', 'budgetItems', 'checklist'])
    );

    expect(DEVILS_ADVOCATE_SCHEMA.required).toEqual(
      expect.arrayContaining(['overallVerdict', 'auditSummary', 'flags', 'top3Contingencies'])
    );

    expect(WORKHORSE_V2_SCHEMA.required).toEqual(
      expect.arrayContaining(['summary', 'schedule', 'budgetItems', 'checklist', 'diffs'])
    );
  });
});
