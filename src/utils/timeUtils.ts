import type { EventShiftType, ScheduleItem } from '../types.ts';

export interface ShiftPreset {
  id: EventShiftType;
  label: string;
  shortLabel: string;
  startTime: string;
  endTime: string;
  endsNextDay: boolean;
}

export const SHIFT_PRESETS: Record<EventShiftType, ShiftPreset> = {
  day: {
    id: 'day',
    label: 'Day Event',
    shortLabel: 'Day (09:00 AM – 05:00 PM)',
    startTime: '09:00 AM',
    endTime: '05:00 PM',
    endsNextDay: false,
  },
  night: {
    id: 'night',
    label: 'Night / Evening Event',
    shortLabel: 'Night (06:00 PM – 01:00 AM +1 Day)',
    startTime: '06:00 PM',
    endTime: '01:00 AM',
    endsNextDay: true,
  },
  '24h': {
    id: '24h',
    label: '24-Hour / Overnight',
    shortLabel: '24-Hour (09:00 AM – 09:00 AM +1 Day)',
    startTime: '09:00 AM',
    endTime: '09:00 AM',
    endsNextDay: true,
  },
  custom: {
    id: 'custom',
    label: 'Custom Time Span',
    shortLabel: 'Custom Span',
    startTime: '10:00 AM',
    endTime: '06:00 PM',
    endsNextDay: false,
  },
};

/**
 * Parses either 12-hour ("06:30 PM", "12:00 AM (+1 Day)") or 24-hour ("18:30", "08:00")
 * into minutes since midnight (0..1439). Returns null if unparseable.
 */
export function parseTimeToMinutes(timeStr: string): number | null {
  const cleaned = (timeStr || '')
    .replace(/\(\+1\s*day\)/gi, '')
    .replace(/\+1\s*day/gi, '')
    .trim();

  const match12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const mer = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'PM' && h !== 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }

  const match24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return h * 60 + m;
    }
  }

  return null;
}

export function hasNextDayMarker(timeStr: string): boolean {
  return /\+1\s*day/i.test(timeStr || '');
}

/**
 * Formats minutes since midnight (0..2879) into "HH:MM AM/PM".
 */
export function formatMinutesTo12Hour(minutes: number): string {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${meridiem}`;
}

/**
 * Normalizes any time string into crisp "HH:MM AM/PM" (without (+1 Day) suffix).
 */
export function normalizeTo12Hour(timeStr: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return (timeStr || '').trim();
  return formatMinutesTo12Hour(mins);
}

/**
 * Replaces any stray 24-hour timestamps (e.g. "19:30", "08:00-14:00") in prose with 12-hour AM/PM.
 */
export function sanitizeProseTo12Hour(text: string): string {
  if (!text) return text;
  // Match HH:MM not already followed by AM/PM
  return text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?!\s*(?:AM|PM))\b/gi, (_m, hhStr, mmStr) => {
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    // Avoid converting duration-like or ratio strings unless clearly 24h time (e.g. 00:xx or 13..23:xx, or 06..12:00/15/30/45)
    if (hh >= 13 || hh === 0 || mm === 0 || mm === 15 || mm === 30 || mm === 45) {
      return formatMinutesTo12Hour(hh * 60 + mm);
    }
    return `${hhStr}:${mmStr}`;
  });
}

export function computeWindowBounds(
  startTime12h: string,
  endTime12h: string,
  shiftType: EventShiftType
): {
  startMinutes: number;
  endMinutes: number;
  endsNextDay: boolean;
  totalHours: number;
} {
  const startMinutes = parseTimeToMinutes(startTime12h) ?? 9 * 60;
  const rawEndMinutes = parseTimeToMinutes(endTime12h) ?? 17 * 60;
  const endsNextDay =
    shiftType === '24h' ||
    shiftType === 'night'
      ? rawEndMinutes <= startMinutes || shiftType === '24h'
      : rawEndMinutes <= startMinutes;

  const endMinutes = endsNextDay ? rawEndMinutes + 1440 : rawEndMinutes;
  const totalHours = Math.round(((endMinutes - startMinutes) / 60) * 10) / 10;

  return { startMinutes, endMinutes, endsNextDay, totalHours };
}

export function formatWindowRangeLabel(
  startTime: string,
  endTime: string,
  endsNextDay: boolean
): string {
  const s = normalizeTo12Hour(startTime);
  const e = normalizeTo12Hour(endTime);
  return endsNextDay ? `${s} – ${e} (+1 Day)` : `${s} – ${e}`;
}

export function formatScheduleTimeRange(item: Pick<ScheduleItem, 'startTime' | 'endTime' | 'dayOffset' | 'endsNextDay'>): string {
  const s = normalizeTo12Hour(item.startTime);
  const e = normalizeTo12Hour(item.endTime);
  const showNextDay = item.dayOffset === 1 || Boolean(item.endsNextDay);
  return showNextDay ? `${s} – ${e} (+1 Day)` : `${s} – ${e}`;
}

/**
 * Resolves chronological schedule blocks across midnight rollover, normalizing all
 * timestamps to 12-hour AM/PM and computing exact durationMinutes.
 * Strictly prevents false (+1 Day) rollover on same-day afternoon/evening PM blocks.
 */
export function resolveScheduleTimelineWithRollover<
  T extends {
    startTime: string;
    endTime: string;
    dayOffset?: number;
    endsNextDay?: boolean;
    durationMinutes?: number;
  }
>(
  schedule: T[],
  windowStartMinutes: number,
  windowEndsNextDay: boolean,
  windowEndMinutes?: number
): Array<T & { absStart: number; absEnd: number; dayOffset: number; endsNextDay: boolean; durationMinutes: number }> {
  let currentDayOffset = 0;
  let prevAbsStart = -1;
  const effectiveWindowEnd =
    windowEndMinutes ?? (windowEndsNextDay ? windowStartMinutes + 1440 : 1440);
  // True only if the overall event window itself extends past 12:00 PM on Day 1
  const windowCrossesIntoDay1PM = windowEndsNextDay && effectiveWindowEnd > 1440 + 12 * 60;
  // Heuristic: if an overnight event starts in the evening (>= 12:00 PM), setup starts before windowStart
  const anchorMin = Math.max(0, windowStartMinutes - 180);

  return schedule.map((item, idx) => {
    const rawStart = parseTimeToMinutes(item.startTime);
    const rawEnd = parseTimeToMinutes(item.endTime);

    const sClock = rawStart ?? (prevAbsStart >= 0 ? (prevAbsStart + 60) % 1440 : windowStartMinutes);
    const eClock = rawEnd ?? (sClock + (item.durationMinutes || 60)) % 1440;

    if (!windowEndsNextDay) {
      // Same-day events: never roll afternoon/evening PM or morning blocks to +1 Day.
      // Only handle a rare post-midnight teardown (12:00 AM–05:59 AM) immediately after a >= 8:00 PM block.
      if (sClock < 6 * 60 && prevAbsStart >= 20 * 60) {
        currentDayOffset = 1;
      } else {
        currentDayOffset = 0;
      }
    } else if (sClock >= 12 * 60) {
      // Afternoon/evening PM block (12:00 PM – 11:59 PM):
      // Strictly Day 0 unless the event window itself extends past 12:00 PM (+1 Day) and we already crossed midnight.
      if (windowCrossesIntoDay1PM && (currentDayOffset === 1 || prevAbsStart >= 1440)) {
        currentDayOffset = 1;
      } else {
        currentDayOffset = 0;
      }
    } else {
      // Early-morning / AM block (12:00 AM – 11:59 AM) inside an overnight/night/24h event:
      if (currentDayOffset === 1) {
        currentDayOffset = 1;
      } else if (idx === 0 && windowStartMinutes >= 12 * 60 && sClock < anchorMin) {
        // First block of a night event is already post-midnight AM
        currentDayOffset = 1;
      } else if (prevAbsStart >= 12 * 60) {
        // Previous block was PM on Day 0, and clock wrapped past 12:00 AM midnight into Day 1 AM
        currentDayOffset = 1;
      } else {
        currentDayOffset = 0;
      }
    }

    const absStart = currentDayOffset * 1440 + sClock;
    let endDayOffset = currentDayOffset;
    if (eClock < sClock) {
      // Block itself spans across 12:00 AM midnight (e.g. 11:30 PM – 12:30 AM)
      endDayOffset = currentDayOffset + 1;
    }
    const absEnd = endDayOffset * 1440 + eClock;
    const computedDuration = Math.max(5, absEnd - absStart);

    // If this block crossed past 12:00 AM into Day 1 AM, subsequent blocks start on Day 1
    if (endDayOffset === 1 && currentDayOffset === 0 && eClock > 0) {
      currentDayOffset = 1;
    }
    prevAbsStart = absStart;

    const isStartNextDay = absStart >= 1440;
    const isEndPastMidnight = endDayOffset >= 1 && eClock > 0;

    return {
      ...item,
      startTime: formatMinutesTo12Hour(sClock),
      endTime: formatMinutesTo12Hour(eClock),
      dayOffset: isStartNextDay ? 1 : 0,
      endsNextDay: isStartNextDay || isEndPastMidnight,
      durationMinutes: computedDuration,
      absStart,
      absEnd,
    };
  });
}
