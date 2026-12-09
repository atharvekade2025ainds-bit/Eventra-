import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Code2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  LogOut,
  Mail,
  ShieldAlert,
  Smartphone,
  User,
} from 'lucide-react';
import type { EventraUserSession, PipelineStage } from '../types.ts';

interface TopNavProps {
  stage: PipelineStage;
  hasResult: boolean;
  user: EventraUserSession;
  onOpenPrompts: () => void;
  onExportMarkdown: () => void;
  onExportCSV: () => void;
  onSignOut: () => void;
}

const STAGE_LABELS: Record<PipelineStage, string> = {
  idle: 'Ready to Plan',
  weather: 'Open-Meteo · Checking Weather & Venue',
  mastermind: 'Mastermind · Context & Blueprint',
  workhorse_v1: 'Workhorse · Generating Draft v1',
  devils_advocate: "Devil's Advocate · Auditing Traps",
  workhorse_v2: 'Workhorse · Reconciling Final v2',
  complete: 'Audited Plan v2 Ready',
  error: 'Pipeline Interrupted',
};

export const TopNav: React.FC<TopNavProps> = ({
  stage,
  hasResult,
  user,
  onOpenPrompts,
  onExportMarkdown,
  onExportCSV,
  onSignOut,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isRunning =
    stage === 'weather' ||
    stage === 'mastermind' ||
    stage === 'workhorse_v1' ||
    stage === 'devils_advocate' ||
    stage === 'workhorse_v2';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B0F19]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Eventra Brand Lockup */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-500 p-2 shadow-lg shadow-indigo-500/25"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5 text-white"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 5.5L6.5 16.5H17.5L12 5.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.85"
              />
              <circle cx="12" cy="5.5" r="2.25" fill="currentColor" />
              <circle cx="6.5" cy="16.5" r="2.25" fill="currentColor" />
              <circle cx="17.5" cy="16.5" r="2.25" fill="currentColor" />
            </svg>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="font-display text-xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent whitespace-nowrap">
              Eventra
            </span>
            <span className="hidden sm:inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold tracking-tight text-indigo-300 whitespace-nowrap">
              AI Event Trio
            </span>
          </div>
        </div>

        {/* Zone 2: Live Agent Pipeline State */}
        <div className="hidden md:flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0">
          {isRunning && (
            <span className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-indigo-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              <span>{STAGE_LABELS[stage]}</span>
            </span>
          )}
          {stage === 'complete' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>{STAGE_LABELS[stage]}</span>
            </span>
          )}
          {stage === 'error' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              <span>{STAGE_LABELS[stage]}</span>
            </span>
          )}
          {stage === 'idle' && (
            <span className="text-slate-400">
              {STAGE_LABELS[stage]} · AI Event Trio Orchestration
            </span>
          )}
        </div>

        {/* Zone 3: Inspect Prompts (X-Ray) + Export Dropdown */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenPrompts}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#111827] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5 text-indigo-400" />
            <span>
              Inspect Prompts <span className="hidden sm:inline">(X-Ray)</span>
            </span>
          </button>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              disabled={!hasResult}
              onClick={() => setExportOpen((v) => !v)}
              aria-label="Export event plan"
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </button>

            {exportOpen && hasResult && (
              <div
                role="menu"
                aria-label="Export format options"
                className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-800 bg-[#111827] py-1.5 shadow-2xl z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onExportMarkdown();
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-slate-800/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <FileText className="h-4 w-4 text-indigo-400 shrink-0" />
                  <span>Download Markdown (.md)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onExportCSV();
                    setExportOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-slate-800/80 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>Download CSV (.csv)</span>
                </button>
              </div>
            )}
          </div>

          {/* Active Session Pill + Sign Out */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#111827] py-1 pr-1 pl-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
              {user.authMethod === 'gmail' ? (
                <Mail className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              ) : user.authMethod === 'phone' ? (
                <Smartphone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              ) : (
                <User className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              )}
              <span
                className="max-w-[90px] sm:max-w-[150px] truncate"
                title={`${user.name} (${user.identifier})`}
              >
                {user.identifier}
              </span>
            </span>

            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
