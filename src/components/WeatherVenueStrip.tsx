import React from 'react';
import {
  Building2,
  CloudRain,
  MapPin,
  Sun,
  Tent,
  Thermometer,
} from 'lucide-react';
import type { WeatherAnalysis } from '../types.ts';

interface WeatherVenueStripProps {
  weather: WeatherAnalysis;
}

export const WeatherVenueStrip: React.FC<WeatherVenueStripProps> = ({ weather }) => {
  const pillStyle =
    weather.venueTier === 'indoor'
      ? 'border-rose-500/35 bg-rose-500/15 text-rose-200'
      : weather.venueTier === 'hybrid'
        ? 'border-amber-500/35 bg-amber-500/15 text-amber-200'
        : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200';

  const VenueIcon =
    weather.venueTier === 'indoor'
      ? Building2
      : weather.venueTier === 'hybrid'
        ? Tent
        : Sun;

  return (
    <section
      aria-label="Weather and Venue Advisory"
      className="rounded-2xl border border-slate-800 bg-[#111827] px-5 py-3.5"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: City, Source & Live Metrics */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-indigo-400 shrink-0" />
            <span className="font-display text-sm font-semibold text-slate-100">
              {weather.resolvedLocation}
            </span>
            <span className="text-xs font-medium text-slate-400">
              · {weather.shortSourceLabel}
            </span>
          </div>

          <span className="hidden sm:inline text-slate-400" aria-hidden="true">
            |
          </span>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              <span className="text-slate-400">Rain Probability:</span>
              <strong className="font-mono font-semibold text-white">
                {weather.rainProbability}%
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <Thermometer className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-slate-400">Temp Range:</span>
              <strong className="font-mono font-semibold text-white">
                {weather.tempMinC}°C – {weather.tempMaxC}°C
              </strong>
            </span>
          </div>
        </div>

        {/* Right: Color-coded Venue Recommendation + 1-sentence reason */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3 lg:max-w-xl">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 ${pillStyle}`}
          >
            <VenueIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{weather.venueRecommendation}</span>
          </span>
          <p className="text-xs text-slate-400 leading-snug">
            {weather.venueReason}
          </p>
        </div>
      </div>
    </section>
  );
};
