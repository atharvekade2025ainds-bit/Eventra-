import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, CheckCircle2, Star, X } from 'lucide-react';
import type { EventExecutionFeedback } from '../types.ts';

interface EventExecutionModalProps {
  open: boolean;
  eventTitle: string;
  eventDate: string;
  existingFeedback: EventExecutionFeedback | null;
  onClose: () => void;
  onSubmit: (feedback: EventExecutionFeedback) => void;
}

const RATING_LABELS: Record<number, string> = {
  1: '1 - Poor',
  2: '2 - Fair',
  3: '3 - Good',
  4: '4 - Great',
  5: '5 - Flawless Execution',
};

const HIGHLIGHT_OPTIONS = [
  'Realistic Budget & Contingency Split',
  'Smart Buffers & AM/PM Schedule',
  "Devil's Advocate Risk Catching",
  'Backup Options (Plan B)',
  'Weather & Venue Advisory',
  'Chaos Mode Re-balancing',
] as const;

export const EventExecutionModal: React.FC<EventExecutionModalProps> = ({
  open,
  eventTitle,
  eventDate,
  existingFeedback,
  onClose,
  onSubmit,
}) => {
  const [rating, setRating] = useState<number>(existingFeedback?.rating ?? 0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [selectedHighlights, setSelectedHighlights] = useState<string[]>(
    existingFeedback?.highlights ?? []
  );
  const [feedbackText, setFeedbackText] = useState<string>(
    existingFeedback?.feedbackText ?? ''
  );
  const [ratingError, setRatingError] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setRating(existingFeedback?.rating ?? 0);
    setHoverRating(0);
    setSelectedHighlights(existingFeedback?.highlights ?? []);
    setFeedbackText(existingFeedback?.feedbackText ?? '');
    setRatingError(false);
  }, [open, existingFeedback]);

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

  if (!open) return null;

  const activeRating = hoverRating || rating;

  const toggleHighlight = useCallback((option: string) => {
    setSelectedHighlights((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (rating < 1 || rating > 5) {
        setRatingError(true);
        return;
      }

      onSubmit({
        rating,
        highlights: selectedHighlights,
        feedbackText: feedbackText.trim(),
        submittedAt: new Date().toISOString(),
      });
    },
    [rating, selectedHighlights, feedbackText, onSubmit]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="execution-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-800 bg-[#111827] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0B0F19]/60 px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Event Executed Successfully</span>
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Eventra Post-Event Review
              </span>
            </div>
            <h2
              id="execution-modal-title"
              className="mt-2.5 font-display text-lg font-bold tracking-tight text-slate-100"
            >
              {eventTitle || 'Post-Event Execution Review'}
            </h2>
            <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-slate-400 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <span>{eventDate}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close post-event review modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0F19] text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 px-6 py-5">
          {/* 1. Overall Plan Rating (1-5 Stars) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                id="execution-rating-label"
                className="text-xs font-semibold uppercase tracking-wide text-slate-300"
              >
                1. Overall Plan Rating (1–5 Stars)
              </span>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  activeRating > 0
                    ? 'text-amber-300'
                    : ratingError
                      ? 'text-rose-400'
                      : 'text-slate-400'
                }`}
              >
                {activeRating > 0
                  ? RATING_LABELS[activeRating]
                  : ratingError
                    ? 'Please pick a 1–5 star rating, or click Skip'
                    : 'Tap a star to rate'}
              </span>
            </div>

            <div
              role="group"
              aria-labelledby="execution-rating-label"
              className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0F19]/80 px-4 py-3"
              onMouseLeave={() => setHoverRating(0)}
            >
              {[1, 2, 3, 4, 5].map((starValue) => {
                const isLit = starValue <= activeRating;
                return (
                  <button
                    key={starValue}
                    type="button"
                    onMouseEnter={() => setHoverRating(starValue)}
                    onFocus={() => setHoverRating(starValue)}
                    onBlur={() => setHoverRating(0)}
                    onClick={() => {
                      setRating(starValue);
                      setRatingError(false);
                    }}
                    aria-label={`Rate ${RATING_LABELS[starValue]}`}
                    aria-pressed={rating === starValue}
                    className="group rounded-lg p-1.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    <Star
                      className={`h-7 w-7 transition-colors ${
                        isLit
                          ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.45)]'
                          : 'text-slate-400 group-hover:text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Major Points Liked (Multi-Select Pills) */}
          <div>
            <span
              id="execution-highlights-label"
              className="text-xs font-semibold uppercase tracking-wide text-slate-300"
            >
              2. What are the major points you liked about the plan?
            </span>
            <div
              role="group"
              aria-labelledby="execution-highlights-label"
              className="mt-2.5 flex flex-wrap gap-2"
            >
              {HIGHLIGHT_OPTIONS.map((option) => {
                const selected = selectedHighlights.includes(option);
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleHighlight(option)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      selected
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.12)]'
                        : 'border-slate-800 bg-[#0B0F19] text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    <span>{option}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Customer Feedback */}
          <div>
            <label
              htmlFor="post-event-feedback-textarea"
              className="text-xs font-semibold uppercase tracking-wide text-slate-300"
            >
              3. Customer Feedback
            </label>
            <textarea
              id="post-event-feedback-textarea"
              rows={3}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Share any additional feedback on how the schedule, budget, or checklist performed..."
              className="mt-2.5 w-full resize-none rounded-xl border border-slate-800 bg-[#0B0F19] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* 4. Footer Buttons */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-slate-800/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              Skip
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-950/50 transition-all hover:from-indigo-500 hover:to-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{existingFeedback ? 'Update Feedback' : 'Submit Feedback'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
