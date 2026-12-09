import React, { useCallback, useMemo } from 'react';
import {
  Calendar,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Play,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { ChaosType, CurrencyCode, EventParams, EventShiftType } from '../types.ts';
import { getReadableDayOfWeek } from '../utils/formatters.ts';
import {
  computeWindowBounds,
  formatWindowRangeLabel,
  SHIFT_PRESETS,
} from '../utils/timeUtils.ts';

interface ControlBarProps {
  params: EventParams;
  isRunning: boolean;
  onChangeParams: (next: EventParams) => void;
  onLaunch: (overrideParams?: EventParams, options?: { chaosType?: ChaosType }) => void;
}

const QUICK_PRESETS: Array<{
  label: string;
  shiftType: EventShiftType;
  budget?: number;
  guests?: number;
}> = [
  { label: 'College Tech Fest', shiftType: 'day', budget: 150000, guests: 250 },
  { label: 'Night Wedding', shiftType: 'night', budget: 450000, guests: 300 },
  { label: 'Corporate Workshop', shiftType: 'day', budget: 180000, guests: 120 },
  { label: '24h Hackathon', shiftType: '24h', budget: 250000, guests: 200 },
];

const EVENT_PRESETS = [
  'College Tech Fest',
  'Night Wedding',
  'Corporate Workshop',
  '24h Hackathon',
  'Birthday Party',
  'Product Launch Mixer',
];

const SHIFT_OPTIONS: Array<{ id: EventShiftType; label: string }> = [
  { id: 'day', label: 'Day' },
  { id: 'night', label: 'Night' },
  { id: '24h', label: '24-Hour' },
  { id: 'custom', label: 'Custom' },
];

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const MINUTES_STEP = ['00', '15', '30', '45'];

function parse12HourParts(timeStr: string): { hour: string; minute: string; meridiem: 'AM' | 'PM' } {
  const match = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match) {
    return {
      hour: match[1].padStart(2, '0'),
      minute: MINUTES_STEP.includes(match[2]) ? match[2] : '00',
      meridiem: match[3].toUpperCase() as 'AM' | 'PM',
    };
  }
  return { hour: '09', minute: '00', meridiem: 'AM' };
}

interface Time12PickerProps {
  idPrefix: string;
  label: string;
  value: string;
  nextDayHint?: boolean;
  onChange: (nextVal: string) => void;
}

const Time12Picker: React.FC<Time12PickerProps> = ({
  idPrefix,
  label,
  value,
  nextDayHint,
  onChange,
}) => {
  const parts = parse12HourParts(value);

  const update = (next: Partial<typeof parts>) => {
    const merged = { ...parts, ...next };
    onChange(`${merged.hour}:${merged.minute} ${merged.meridiem}`);
  };

  return (
    <div>
      <label
        htmlFor={`${idPrefix}-hour`}
        className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-400"
      >
        <span>{label}</span>
        {nextDayHint && (
          <span className="font-mono text-[10px] font-semibold text-indigo-400">
            +1 Day
          </span>
        )}
      </label>
      <div className="flex h-9 items-center overflow-hidden rounded-xl border border-slate-800 bg-[#0B0F19] font-mono text-xs font-medium text-slate-100 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
        <select
          id={`${idPrefix}-hour`}
          aria-label={`${label} hour`}
          value={parts.hour}
          onChange={(e) => update({ hour: e.target.value })}
          className="h-full bg-[#0B0F19] pl-2 pr-1 text-center text-slate-100 focus:outline-none"
        >
          {HOURS_12.map((h) => (
            <option key={h} value={h} className="bg-[#111827] text-slate-100">
              {h}
            </option>
          ))}
        </select>
        <span className="text-slate-400">:</span>
        <select
          id={`${idPrefix}-minute`}
          aria-label={`${label} minute`}
          value={parts.minute}
          onChange={(e) => update({ minute: e.target.value })}
          className="h-full bg-[#0B0F19] px-1 text-center text-slate-100 focus:outline-none"
        >
          {MINUTES_STEP.map((m) => (
            <option key={m} value={m} className="bg-[#111827] text-slate-100">
              {m}
            </option>
          ))}
        </select>
        <select
          id={`${idPrefix}-meridiem`}
          aria-label={`${label} AM or PM`}
          value={parts.meridiem}
          onChange={(e) => update({ meridiem: e.target.value as 'AM' | 'PM' })}
          className="h-full border-l border-slate-800 bg-slate-900 px-2 font-sans text-[11px] font-semibold text-slate-200 focus:outline-none"
        >
          <option value="AM" className="bg-[#111827] text-slate-100">
            AM
          </option>
          <option value="PM" className="bg-[#111827] text-slate-100">
            PM
          </option>
        </select>
      </div>
    </div>
  );
};

export const ControlBar: React.FC<ControlBarProps> = ({
  params,
  isRunning,
  onChangeParams,
  onLaunch,
}) => {
  const weekday = useMemo(
    () => getReadableDayOfWeek(params.eventDate),
    [params.eventDate]
  );
  const windowSummary = useMemo(
    () => formatWindowRangeLabel(params.startTime, params.endTime, params.endsNextDay),
    [params.startTime, params.endTime, params.endsNextDay]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!isRunning) {
        const cleanParams: EventParams = {
          ...params,
          chaosType: undefined,
          chaosNote: undefined,
        };
        onChangeParams(cleanParams);
        onLaunch(cleanParams);
      }
    },
    [isRunning, params, onChangeParams, onLaunch]
  );

  const applyPreset = useCallback(
    (presetItem: (typeof QUICK_PRESETS)[number]) => {
      const shiftPreset = SHIFT_PRESETS[presetItem.shiftType];
      onChangeParams({
        ...params,
        eventType: presetItem.label,
        shiftType: presetItem.shiftType,
        startTime: shiftPreset.startTime,
        endTime: shiftPreset.endTime,
        endsNextDay: shiftPreset.endsNextDay,
        budget: presetItem.budget ?? params.budget,
        guests: presetItem.guests ?? params.guests,
        chaosType: undefined,
        chaosNote: undefined,
      });
    },
    [params, onChangeParams]
  );

  const handleShiftChange = useCallback(
    (shiftType: EventShiftType) => {
      const preset = SHIFT_PRESETS[shiftType];
      if (shiftType === 'custom') {
        const bounds = computeWindowBounds(params.startTime, params.endTime, 'custom');
        onChangeParams({
          ...params,
          shiftType: 'custom',
          endsNextDay: bounds.endsNextDay,
        });
      } else {
        onChangeParams({
          ...params,
          shiftType,
          startTime: preset.startTime,
          endTime: preset.endTime,
          endsNextDay: preset.endsNextDay,
        });
      }
    },
    [params, onChangeParams]
  );

  const handleCustomTimeChange = useCallback(
    (field: 'startTime' | 'endTime', value: string) => {
      const nextStart = field === 'startTime' ? value : params.startTime;
      const nextEnd = field === 'endTime' ? value : params.endTime;
      const bounds = computeWindowBounds(nextStart, nextEnd, 'custom');
      onChangeParams({
        ...params,
        shiftType: 'custom',
        startTime: nextStart,
        endTime: nextEnd,
        endsNextDay: bounds.endsNextDay,
      });
    },
    [params, onChangeParams]
  );

  const triggerChaos = useCallback(
    (type: ChaosType) => {
      if (isRunning) return;
      let next: EventParams = { ...params };
      if (type === 'budget_cut') {
        next = {
          ...params,
          budget: Math.max(1000, Math.round(params.budget * 0.8)),
          chaosType: 'budget_cut',
          chaosNote: 'Chaos Mode: Total budget slashed by 20% — preserve essentials & 8–10% contingency.',
        };
      } else if (type === 'extra_guests') {
        next = {
          ...params,
          guests: params.guests + 50,
          chaosType: 'extra_guests',
          chaosNote: 'Chaos Mode: +50 extra guests RSVP’d — rebalance catering, seating, and registration queues.',
        };
      } else {
        next = {
          ...params,
          chaosType: 'delay',
          chaosNote:
            'Chaos Mode: 30-Min Chief Guest / Weather Delay — shift live sessions, protect teardown deadline, and activate Plan B buffers.',
        };
      }
      onChangeParams(next);
      onLaunch(next, { chaosType: type });
    },
    [isRunning, params, onChangeParams, onLaunch]
  );

  return (
    <section className="border-b border-slate-800 bg-[#111827]">
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* One-Click Preset Chips above Event Type */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
              Quick Presets
            </span>
            {QUICK_PRESETS.map((presetItem) => {
              const active =
                params.eventType.trim().toLowerCase() === presetItem.label.toLowerCase();
              return (
                <button
                  key={presetItem.label}
                  type="button"
                  disabled={isRunning}
                  onClick={() => applyPreset(presetItem)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
                      : 'border-slate-800 bg-[#0B0F19] text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  {presetItem.label}
                </button>
              );
            })}
          </div>

          {/* Primary Parameter Grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.5fr_1.1fr_1.15fr_1.35fr_0.75fr_auto] lg:items-end">
            {/* Event Type */}
            <div>
              <label
                htmlFor="event-type"
                className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>Event Type</span>
                <span className="text-[11px] text-slate-400">Custom or preset</span>
              </label>
              <input
                id="event-type"
                list="event-type-presets"
                type="text"
                required
                value={params.eventType}
                onChange={(e) =>
                  onChangeParams({ ...params, eventType: e.target.value })
                }
                placeholder="e.g., College Tech Fest"
                className="h-10 w-full rounded-xl border border-slate-800 bg-[#0B0F19] px-3 text-sm font-medium text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <datalist id="event-type-presets">
                {EVENT_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            {/* City / Location */}
            <div>
              <label
                htmlFor="event-city"
                className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-300"
              >
                <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                <span>City / Location</span>
              </label>
              <input
                id="event-city"
                type="text"
                required
                value={params.city}
                onChange={(e) =>
                  onChangeParams({ ...params, city: e.target.value })
                }
                placeholder="e.g., Pune"
                className="h-10 w-full rounded-xl border border-slate-800 bg-[#0B0F19] px-3 text-sm font-medium text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Event Date */}
            <div>
              <label
                htmlFor="event-date"
                className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                  Date
                </span>
                {weekday && (
                  <span className="text-[11px] font-medium text-indigo-300">
                    {weekday}
                  </span>
                )}
              </label>
              <input
                id="event-date"
                type="date"
                required
                value={params.eventDate}
                onChange={(e) =>
                  onChangeParams({ ...params, eventDate: e.target.value })
                }
                className="h-10 w-full rounded-xl border border-slate-800 bg-[#0B0F19] px-2.5 font-mono text-xs font-medium text-slate-100 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Total Budget + Currency */}
            <div>
              <label
                htmlFor="total-budget"
                className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-300"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                <span>Total Budget</span>
              </label>
              <div className="flex h-10 overflow-hidden rounded-xl border border-slate-800 bg-[#0B0F19] focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
                <select
                  id="budget-currency"
                  aria-label="Currency"
                  value={params.currency}
                  onChange={(e) =>
                    onChangeParams({
                      ...params,
                      currency: e.target.value as CurrencyCode,
                    })
                  }
                  className="border-r border-slate-800 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 focus:outline-none"
                >
                  <option value="INR" className="bg-[#111827] text-slate-100">
                    ₹ INR
                  </option>
                  <option value="USD" className="bg-[#111827] text-slate-100">
                    $ USD
                  </option>
                  <option value="EUR" className="bg-[#111827] text-slate-100">
                    € EUR
                  </option>
                </select>
                <input
                  id="total-budget"
                  type="number"
                  min={500}
                  step={100}
                  required
                  value={params.budget}
                  onChange={(e) =>
                    onChangeParams({
                      ...params,
                      budget: Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="w-full min-w-0 bg-transparent px-2.5 font-mono text-sm font-medium text-slate-100 tabular-nums focus:outline-none"
                />
              </div>
            </div>

            {/* Number of Guests */}
            <div>
              <label
                htmlFor="guest-count"
                className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-300"
              >
                <Users className="h-3.5 w-3.5 text-sky-400" />
                <span>Guests</span>
              </label>
              <input
                id="guest-count"
                type="number"
                min={5}
                max={50000}
                required
                value={params.guests}
                onChange={(e) =>
                  onChangeParams({
                    ...params,
                    guests: Math.max(1, Number(e.target.value)),
                  })
                }
                className="h-10 w-full rounded-xl border border-slate-800 bg-[#0B0F19] px-2.5 font-mono text-sm font-medium text-slate-100 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {/* Launch Agent Trio Button */}
            <div>
              <button
                type="submit"
                disabled={isRunning}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm shadow-indigo-500/20 transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Running Trio...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    <span>Launch Agent Trio</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Shift Segmented Pill Toggle + Active 12h Window Readout */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0B0F19]/80 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
                <Clock className="h-3.5 w-3.5 text-indigo-400" />
                <span>Shift</span>
              </div>

              <div
                role="group"
                aria-label="Event Shift Selector"
                className="inline-flex flex-wrap items-center gap-1 rounded-full border border-slate-800 bg-[#111827] p-1"
              >
                {SHIFT_OPTIONS.map((opt) => {
                  const active = params.shiftType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isRunning}
                      aria-pressed={active}
                      onClick={() => handleShiftChange(opt.id)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        active
                          ? 'border border-slate-700 bg-slate-800 text-white shadow-xs'
                          : 'border border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-mono font-semibold text-indigo-300 tabular-nums">
                  {windowSummary}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span>
                  {params.shiftType === 'night'
                    ? 'Evening lighting, sound curfew & departure security'
                    : params.shiftType === '24h'
                      ? 'Overnight shift handovers, midnight coffee & rest zones'
                      : params.shiftType === 'day'
                        ? 'Daytime shade, natural lighting & hydration windows'
                        : 'Custom 12-hour span anchored for live sessions'}
                </span>
              </div>
            </div>

            {params.shiftType === 'custom' && (
              <div className="flex flex-wrap items-end gap-3">
                <Time12Picker
                  idPrefix="custom-start"
                  label="Start Time"
                  value={params.startTime}
                  onChange={(val) => handleCustomTimeChange('startTime', val)}
                />
                <Time12Picker
                  idPrefix="custom-end"
                  label="End Time"
                  value={params.endTime}
                  nextDayHint={params.endsNextDay}
                  onChange={(val) => handleCustomTimeChange('endTime', val)}
                />
              </div>
            )}
          </div>
        </form>

        {/* Chaos Mode Stress-Tester Bar */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 mr-1">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span>Chaos Mode Stress-Tester:</span>
            </span>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => triggerChaos('budget_cut')}
              className="rounded-xl border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              Cut Budget by 20%
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => triggerChaos('extra_guests')}
              className="rounded-xl border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/50 hover:bg-amber-500/10 hover:text-amber-200 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              +50 Extra Guests RSVP&apos;d
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => triggerChaos('delay')}
              className="rounded-xl border border-slate-800 bg-[#0B0F19] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/10 hover:text-indigo-200 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              30-Min Chief Guest / Weather Delay
            </button>
          </div>

          {params.chaosNote && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200">
              <span>{params.chaosNote}</span>
              <button
                type="button"
                aria-label="Clear chaos scenario"
                onClick={() => onChangeParams({ ...params, chaosType: undefined, chaosNote: undefined })}
                className="rounded text-amber-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
