import type { CurrencyCode, EventParams, WarRoomState } from '../types.ts';
import {
  formatScheduleTimeRange,
  formatWindowRangeLabel,
  SHIFT_PRESETS,
} from './timeUtils.ts';

export function getCurrencySymbol(currency: CurrencyCode): string {
  if (currency === 'USD') return '$';
  if (currency === 'EUR') return '€';
  return '₹';
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === 'INR') {
    return `₹${safe.toLocaleString('en-IN')}`;
  }
  if (currency === 'USD') {
    return `$${safe.toLocaleString('en-US')}`;
  }
  return `€${safe.toLocaleString('en-IE')}`;
}

export function getDefaultNextMonthDate(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  const day = d.getDay();
  if (day !== 6) {
    const diff = (6 - day + 7) % 7;
    d.setDate(d.getDate() + diff);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getReadableDayOfWeek(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export function buildMarkdownExport(params: EventParams, state: WarRoomState): string {
  const v2 = state.workhorseV2;
  const mm = state.mastermind;
  const da = state.devilsAdvocate;
  if (!v2) return '';

  const shiftLabel = SHIFT_PRESETS[params.shiftType]?.label ?? 'Custom Time Span';
  const windowLabel = formatWindowRangeLabel(
    params.startTime,
    params.endTime,
    params.endsNextDay
  );

  const w = state.weather;

  const lines: string[] = [];
  lines.push(`# ${params.eventType} — Eventra Audited Plan (v2)`);
  lines.push('');
  lines.push(`- **City / Location:** ${w?.resolvedLocation ?? params.city}`);
  lines.push(`- **Event Date:** ${params.eventDate} (${mm?.dayOfWeek ?? getReadableDayOfWeek(params.eventDate)})`);
  lines.push(`- **Event Shift & Window:** ${shiftLabel} (${windowLabel})`);
  lines.push(`- **Guests:** ${params.guests}`);
  lines.push(`- **Total Budget:** ${formatCurrency(params.budget, params.currency)} (${formatCurrency(params.budget / Math.max(1, params.guests), params.currency)} / guest)`);
  if (params.chaosNote) {
    lines.push(`- **Stress-Test Scenario:** ${params.chaosNote}`);
  }
  lines.push('');

  if (w) {
    lines.push(`## Weather & Venue Advisory (${w.dataSource})`);
    lines.push(`- **Venue Recommendation:** **${w.venueRecommendation}** — ${w.venueReason}`);
    lines.push(`- **Rain Probability:** ${w.rainProbability}%`);
    lines.push(`- **Temperature Range:** ${w.tempMinC}°C to ${w.tempMaxC}°C`);
    lines.push('');
  }

  if (mm) {
    lines.push(`## 1. Mastermind Context, Shift & Weather Advisory`);
    lines.push(`- **Season Context:** ${mm.seasonContext}`);
    lines.push(`- **Weather Risk:** ${mm.weatherRiskLevel} — ${mm.weatherAdvisory}`);
    if (mm.venueStrategy) {
      lines.push(`- **Venue Strategy:** ${mm.venueStrategy}`);
    }
    if (mm.shiftAdvisory) {
      lines.push(`- **Shift Logistics:** ${mm.shiftAdvisory}`);
    }
    lines.push(`- **Feasibility:** ${mm.feasibilityVerdict}`);
    lines.push('');
  }

  lines.push(`## 2. Agent Trio Catch Scorecard`);
  lines.push(`- **Budget Overrun & Risk Prevented:** ${formatCurrency(v2.scorecard.budgetOverrunPrevented, params.currency)}`);
  lines.push(`- **Timing Clashes & Buffer Gaps Resolved:** ${v2.scorecard.timingClashesResolved}`);
  lines.push(`- **Forgotten Essentials Added:** ${v2.scorecard.forgottenEssentialsAdded}`);
  lines.push(`- **Emergency Contingency Secured:** ${v2.scorecard.contingencyPercentSecured}% (${formatCurrency(v2.scorecard.contingencyAmountSecured, params.currency)})`);
  lines.push('');

  lines.push(`## 3. Run-of-Show Timeline (12-Hour Format)`);
  lines.push(`| Time | Duration | Session | Phase | Owner | Buffer | Plan B Contingency |`);
  lines.push(`| :--- | :--- | :--- | :--- | :--- | :--- | :--- |`);
  for (const s of v2.plan.schedule) {
    const lockTag = s.isLocked ? ' [LOCKED]' : '';
    const planB = s.contingencyPlanB ? s.contingencyPlanB.replace(/\|/g, '/') : '—';
    lines.push(
      `| ${formatScheduleTimeRange(s)} | ${s.durationMinutes}m | ${s.title}${lockTag} | ${s.phase} | ${s.owner} | ${s.bufferMinutes}m (${s.bufferNote}) | ${planB} |`
    );
  }
  lines.push('');

  lines.push(`## 4. Audited Budget Split (100% Reconciled)`);
  lines.push(`| Category | Description | Cost (${params.currency}) | Share (%) | Status |`);
  lines.push(`| :--- | :--- | ---: | ---: | :--- |`);
  for (const b of v2.plan.budgetItems) {
    const flags = [
      b.isLocked ? 'Locked' : null,
      b.isContingency ? 'Reserve' : null,
      b.isEssentialHiddenCost ? 'Essential Added' : null,
    ]
      .filter(Boolean)
      .join(', ') || 'Standard';
    lines.push(
      `| ${b.category} | ${b.description.replace(/\|/g, '/')} | ${formatCurrency(b.cost, params.currency)} | ${b.percentage.toFixed(1)}% | ${flags} |`
    );
  }
  lines.push(`| **Total** | | **${formatCurrency(v2.plan.totalBudgetAllocated, params.currency)}** | **100.0%** | |`);
  lines.push('');

  lines.push(`## 5. Smart Operational Checklist`);
  for (const c of v2.plan.checklist) {
    lines.push(`- [${c.completed ? 'x' : ' '}] **${c.phase}** (${c.priority}) — ${c.task} *(Owner: ${c.owner})*`);
  }
  lines.push('');

  if (da && v2.diffs.length > 0) {
    lines.push(`## 6. Devil's Advocate Audit & v1 -> v2 Diffs`);
    for (const d of v2.diffs) {
      lines.push(`- **${d.area} · ${d.label}:** ~~${d.oldValue}~~ -> **${d.newValue}** (${d.reason})`);
    }
  }

  return lines.join('\n');
}

function escapeCSV(val: string | number | boolean | undefined): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCSVExport(params: EventParams, state: WarRoomState): string {
  const v2 = state.workhorseV2;
  if (!v2) return '';

  const rows: string[] = [];
  rows.push(['Section', 'Time / Phase', 'Title / Category', 'Detail / Description', 'Owner / Priority', `Amount (${params.currency})`, 'Share (%) / Duration', 'Contingency / Status'].map(escapeCSV).join(','));

  if (state.weather) {
    rows.push(
      [
        'Weather & Venue',
        state.weather.shortSourceLabel,
        `${state.weather.resolvedLocation} (${state.weather.eventDate})`,
        state.weather.venueReason,
        state.weather.venueRecommendation,
        '',
        `${state.weather.tempMinC}°C - ${state.weather.tempMaxC}°C`,
        `Rain: ${state.weather.rainProbability}%`,
      ]
        .map(escapeCSV)
        .join(',')
    );
  }

  for (const b of v2.plan.budgetItems) {
    rows.push(
      [
        'Budget',
        b.isContingency ? 'Reserve' : b.isEssentialHiddenCost ? 'Hidden Essential' : 'Production',
        b.category,
        b.description,
        b.isLocked ? 'Locked' : 'Unlocked',
        b.cost,
        `${b.percentage.toFixed(1)}%`,
        'Balanced',
      ]
        .map(escapeCSV)
        .join(',')
    );
  }

  for (const s of v2.plan.schedule) {
    rows.push(
      [
        'Timeline',
        `${formatScheduleTimeRange(s)} (${s.phase})`,
        s.title,
        s.bufferNote,
        s.owner,
        '',
        `${s.durationMinutes}m + ${s.bufferMinutes}m buffer`,
        s.contingencyPlanB || 'Nominal',
      ]
        .map(escapeCSV)
        .join(',')
    );
  }

  for (const c of v2.plan.checklist) {
    rows.push(
      [
        'Checklist',
        c.phase,
        c.task,
        `Priority: ${c.priority}`,
        c.owner,
        '',
        '',
        c.completed ? 'Done' : 'Pending',
      ]
        .map(escapeCSV)
        .join(',')
    );
  }

  return rows.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
