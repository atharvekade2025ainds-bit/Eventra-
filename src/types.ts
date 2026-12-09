export type CurrencyCode = 'INR' | 'USD' | 'EUR';

export type EventShiftType = 'day' | 'night' | '24h' | 'custom';

export type ChaosType = 'budget_cut' | 'extra_guests' | 'delay';

export type ScheduleChangeType = 'shifted' | 'added' | 'compressed' | 'unchanged';

export interface EventParams {
  eventType: string;
  city: string;
  eventDate: string; // YYYY-MM-DD
  shiftType: EventShiftType;
  startTime: string; // 12-hour AM/PM e.g. "09:00 AM"
  endTime: string;   // 12-hour AM/PM e.g. "05:00 PM"
  endsNextDay: boolean;
  budget: number;
  currency: CurrencyCode;
  guests: number;
  chaosType?: ChaosType;
  chaosNote?: string;
}

export type VenueTier = 'indoor' | 'hybrid' | 'open_air';

export type WeatherDataSource =
  | 'Live 16-Day Forecast'
  | '5-Year Historical Climate Estimate'
  | 'Seasonal Climate Estimate (Fallback)';

export interface WeatherAnalysis {
  cityQuery: string;
  resolvedLocation: string;
  latitude?: number;
  longitude?: number;
  eventDate: string;
  dataSource: WeatherDataSource;
  shortSourceLabel: 'Live Forecast' | '5-Year Historical Climate' | 'Seasonal Fallback';
  rainProbability: number; // 0-100
  tempMinC: number;
  tempMaxC: number;
  venueTier: VenueTier;
  venueRecommendation:
    | 'Indoor Venue Required'
    | 'Hybrid / Covered Canopy Setup'
    | 'Open-Air / Outdoor Friendly';
  venueReason: string;
}

export interface LockedBudgetItem {
  category: string;
  cost: number;
}

export interface LockedTimelineBlock {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  dayOffset?: number;
  durationMinutes: number;
  bufferMinutes: number;
  owner: string;
  phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown';
}

export interface MastermindOutput {
  dayOfWeek: string;
  seasonContext: string;
  weatherRiskLevel: 'Low' | 'Moderate' | 'High';
  weatherAdvisory: string;
  shiftAdvisory?: string;
  venueStrategy?: string;
  budgetPerHead: number;
  feasibilityVerdict: string;
  strategicPriorities: string[];
  budgetCategoriesBlueprint: Array<{
    category: string;
    targetPercent: number;
    rationale: string;
  }>;
  timelineBlocksBlueprint: Array<{
    blockName: string;
    recommendedDurationMinutes: number;
    dependencies: string[];
  }>;
  keyDependencies: string[];
}

export interface ScheduleItem {
  id: string;
  startTime: string; // 12-hour AM/PM e.g. "08:00 AM"
  endTime: string;   // 12-hour AM/PM e.g. "02:00 PM"
  dayOffset?: number; // 0 = same day, 1 = post-midnight (+1 Day)
  endsNextDay?: boolean;
  durationMinutes: number;
  title: string;
  phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown';
  owner: string;
  bufferMinutes: number;
  bufferNote: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  contingencyPlanB?: string;
  isLocked?: boolean;
  previousTimeRange?: string;
  changeType?: ScheduleChangeType;
  changeDeltaLabel?: string;
  changeReason?: string;
}

export interface BudgetItem {
  id: string;
  category: string;
  description: string;
  cost: number;
  percentage: number;
  isEssentialHiddenCost?: boolean;
  isContingency?: boolean;
  isLocked?: boolean;
  previousCost?: number;
  previousPercentage?: number;
  isChaosAdded?: boolean;
}

export interface ChecklistItem {
  id: string;
  phase: 'Pre-Event' | 'Setup' | 'Live Event' | 'Teardown';
  task: string;
  owner: string;
  priority: 'High' | 'Medium' | 'Standard';
  completed: boolean;
  isChaosAdded?: boolean;
}

export interface WorkhorsePlan {
  summary: string;
  schedule: ScheduleItem[];
  budgetItems: BudgetItem[];
  checklist: ChecklistItem[];
  totalBudgetAllocated: number;
}

export type AuditTrapType =
  | 'BUFFER_CHECK'
  | 'RESERVE_CHECK'
  | 'HIDDEN_COST_CHECK'
  | 'CAPACITY_MATH'
  | 'WEATHER_TIMING'
  | 'TIME_WINDOW'
  | 'SHIFT_ESSENTIALS';

export interface AuditFlag {
  id: string;
  trapType: AuditTrapType;
  severity: 'Critical' | 'Warning';
  source: 'Programmatic Check' | "Devil's Advocate AI";
  title: string;
  detail: string;
  recommendedFix: string;
}

export interface PlanBTrigger {
  scheduleTitle: string;
  riskReason: string;
  planBAction: string;
}

export interface DevilsAdvocateOutput {
  overallVerdict: string;
  auditSummary: string;
  flags: AuditFlag[];
  top3Contingencies: PlanBTrigger[];
  programmaticMetrics: {
    v1BudgetTotal: number;
    targetBudget: number;
    budgetVariance: number;
    v1ContingencyPercent: number;
    missingBuffersCount: number;
    missingEssentialsCount: number;
  };
}

export interface DiffHighlight {
  id: string;
  area: 'Budget' | 'Schedule' | 'Checklist' | 'Contingency';
  label: string;
  oldValue: string;
  newValue: string;
  reason: string;
}

export interface CatchScorecard {
  budgetOverrunPrevented: number;
  timingClashesResolved: number;
  forgottenEssentialsAdded: number;
  contingencyPercentSecured: number;
  contingencyAmountSecured: number;
}

export interface ChaosSummary {
  chaosType: ChaosType;
  headline: string;
  details: string[];
}

export interface WorkhorseV2Result {
  plan: WorkhorsePlan;
  diffs: DiffHighlight[];
  scorecard: CatchScorecard;
  reconciliationNote: string;
  chaosSummary?: ChaosSummary;
  previousScorecard?: CatchScorecard;
  previousBudget?: number;
  previousGuests?: number;
}

export type PipelineStage =
  | 'idle'
  | 'weather'
  | 'mastermind'
  | 'workhorse_v1'
  | 'devils_advocate'
  | 'workhorse_v2'
  | 'complete'
  | 'error';

export interface WarRoomState {
  stage: PipelineStage;
  weather: WeatherAnalysis | null;
  mastermind: MastermindOutput | null;
  workhorseV1: WorkhorsePlan | null;
  devilsAdvocate: DevilsAdvocateOutput | null;
  workhorseV2: WorkhorseV2Result | null;
  error: string | null;
  lastUpdated: string | null;
}

export interface EventExecutionFeedback {
  rating: number; // 1-5
  highlights: string[];
  feedbackText: string;
  submittedAt: string;
}

export type AuthMethod = 'gmail' | 'phone' | 'guest';

export interface EventraUserSession {
  name: string;
  identifier: string;
  authMethod: AuthMethod;
  signedInAt: string;
}


