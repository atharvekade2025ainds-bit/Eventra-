import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Cpu, X } from 'lucide-react';
import { AGENT_PROMPTS, type AgentPromptSpec } from '../prompts.ts';

interface PromptInspectorDrawerProps {
  open: boolean;
  onClose: () => void;
}

const AGENT_ORDER: Array<AgentPromptSpec['id']> = [
  'mastermind',
  'workhorse_v1',
  'devils_advocate',
  'workhorse_v2',
];

export const PromptInspectorDrawer: React.FC<PromptInspectorDrawerProps> = ({
  open,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<AgentPromptSpec['id']>('mastermind');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const spec = AGENT_PROMPTS[selectedId];
  const formattedSchema = useMemo(
    () => JSON.stringify(spec.responseSchema, null, 2),
    [spec.responseSchema]
  );

  const handleCopy = useCallback(async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-inspector-title"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#111827] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-indigo-400" />
              <h2
                id="prompt-inspector-title"
                className="font-display text-base font-bold text-white"
              >
                Inspect Prompts (X-Ray)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Live system instructions, constraints, and Gemini JSON responseSchema imported directly from src/prompts.ts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Prompt Inspector"
            className="rounded-xl border border-slate-800 bg-[#0B0F19] p-2 text-slate-400 hover:border-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Agent Tabs */}
        <div
          role="tablist"
          aria-label="Agent Prompt Specifications"
          className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-[#0B0F19] px-6 py-2.5"
        >
          {AGENT_ORDER.map((id) => {
            const item = AGENT_PROMPTS[id];
            const active = selectedId === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {item.agentName}
              </button>
            );
          })}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-[#0B0F19]/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-white">
                  {spec.agentName}
                </h3>
                <p className="text-xs text-slate-400">{spec.roleTitle}</p>
              </div>
              <span className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-300">
                {spec.model}
              </span>
            </div>

            <div className="mt-3 border-t border-slate-800 pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Role Constraints
              </div>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-300 list-disc pl-4">
                {spec.constraints.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* System Prompt */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Live System Prompt
              </span>
              <button
                type="button"
                onClick={() => handleCopy(spec.systemPrompt, 'prompt')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {copiedField === 'prompt' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Prompt</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#070A12] p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
              {spec.systemPrompt}
            </pre>
          </div>

          {/* JSON Response Schema */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Strict JSON Structured Output Schema (responseSchema)
              </span>
              <button
                type="button"
                onClick={() => handleCopy(formattedSchema, 'schema')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F19] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                {copiedField === 'schema' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy Schema</span>
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#070A12] p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
              {formattedSchema}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
