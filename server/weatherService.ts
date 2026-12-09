import type {
  CurrencyCode,
  VenueTier,
  WeatherAnalysis,
  WeatherDataSource,
} from '../src/types.ts';

interface GeocodingResult {
  name: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  population?: number;
  latitude: number;
  longitude: number;
}

interface GeocodingResponse {
  results?: GeocodingResult[];
}

interface DailyWeatherPayload {
  daily?: {
    time?: string[];
    precipitation_probability_max?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
  };
}

const REGION_TO_CITY_ALIASES: Record<string, string> = {
  kashmir: 'Srinagar',
  'jammu and kashmir': 'Srinagar',
  'jammu & kashmir': 'Srinagar',
  goa: 'Panjim',
  panaji: 'Panjim',
  kerala: 'Kochi',
  rajasthan: 'Jaipur',
  himachal: 'Shimla',
  'himachal pradesh': 'Shimla',
  uttarakhand: 'Dehradun',
};

export function resolveLocationAlias(rawInput: string): {
  rawQuery: string;
  geocodingQuery: string;
  explicitCountryHint: string | null;
} {
  const trimmed = (rawInput || 'Pune').trim() || 'Pune';
  const parts = trimmed.split(',').map((p) => p.trim()).filter(Boolean);
  const baseLocation = parts[0] ?? trimmed;
  const explicitCountryHint = parts.length > 1 ? parts.slice(1).join(', ') : null;

  const normalizedKey = baseLocation.toLowerCase().replace(/\s+/g, ' ');
  const aliasedCity = REGION_TO_CITY_ALIASES[normalizedKey];

  return {
    rawQuery: trimmed,
    geocodingQuery: aliasedCity ?? baseLocation,
    explicitCountryHint,
  };
}

export function selectBestGeocodingResult(
  results: GeocodingResult[],
  options: { currency?: CurrencyCode; explicitCountryHint?: string | null } = {}
): GeocodingResult | undefined {
  if (!results || results.length === 0) return undefined;

  const byPopulationDesc = (a: GeocodingResult, b: GeocodingResult) =>
    (b.population ?? 0) - (a.population ?? 0);

  const hint = options.explicitCountryHint?.trim().toLowerCase() ?? '';
  if (hint) {
    const hintMatches = results.filter((r) => {
      const country = (r.country ?? '').toLowerCase();
      const countryCode = (r.country_code ?? '').toLowerCase();
      const admin1 = (r.admin1 ?? '').toLowerCase();
      return (
        country === hint ||
        country.includes(hint) ||
        countryCode === hint ||
        admin1.includes(hint)
      );
    });
    if (hintMatches.length > 0) {
      return [...hintMatches].sort(byPopulationDesc)[0];
    }
  }

  // Prioritize Indian locations (country_code === "IN") when currency is INR or no country is explicitly specified
  if (options.currency === 'INR' || !hint) {
    const indianMatches = results.filter(
      (r) => (r.country_code ?? '').toUpperCase() === 'IN'
    );
    if (indianMatches.length > 0) {
      return [...indianMatches].sort(byPopulationDesc)[0];
    }
  }

  // Otherwise pick the highest-population match globally
  return [...results].sort(byPopulationDesc)[0];
}

export function formatResolvedLocation(place: Pick<GeocodingResult, 'name' | 'admin1' | 'country'>): string {
  const parts = [place.name, place.admin1, place.country].filter(
    (part): part is string => Boolean(part && part.trim())
  );
  const deduped = parts.filter(
    (part, idx) => idx === 0 || part.toLowerCase() !== parts[idx - 1].toLowerCase()
  );
  return deduped.join(', ');
}

export function deriveVenueRecommendation(
  rainProbability: number,
  tempMinC: number,
  tempMaxC: number
): {
  venueTier: VenueTier;
  venueRecommendation: WeatherAnalysis['venueRecommendation'];
  venueReason: string;
} {
  const isColdOrSnow = tempMinC <= 5 || tempMaxC <= 12;

  if (rainProbability >= 50 || tempMaxC > 38 || isColdOrSnow || tempMinC < 10) {
    const reasons: string[] = [];
    if (rainProbability >= 50) reasons.push(`${rainProbability}% rain risk`);
    if (tempMaxC > 38) reasons.push(`extreme heat (${tempMaxC}°C)`);
    if (isColdOrSnow) {
      reasons.push(`cold/snow conditions (${tempMinC}°C–${tempMaxC}°C)`);
    } else if (tempMinC < 10) {
      reasons.push(`chilly temperatures (${tempMinC}°C)`);
    }

    const hallPrefix = isColdOrSnow || tempMinC < 10
      ? 'a heated, climate-controlled indoor hall with dedicated heating, enclosed entryways, and warm hospitality stations'
      : 'a climate-controlled indoor hall or enclosed banquet venue';

    return {
      venueTier: 'indoor',
      venueRecommendation: 'Indoor Venue Required',
      venueReason: `High weather exposure (${reasons.join(' & ')}) requires ${hallPrefix}.`,
    };
  }

  if (rainProbability >= 25) {
    return {
      venueTier: 'hybrid',
      venueRecommendation: 'Hybrid / Covered Canopy Setup',
      venueReason: `Moderate ${rainProbability}% rain chance (${tempMinC}°C–${tempMaxC}°C) calls for waterproof German hangers, covered walkways, and an indoor foyer fallback.`,
    };
  }

  return {
    venueTier: 'open_air',
    venueRecommendation: 'Open-Air / Outdoor Friendly',
    venueReason: `Low ${rainProbability}% rain risk and comfortable ${tempMinC}°C–${tempMaxC}°C temperatures are ideal for an outdoor or open-air layout.`,
  };
}

function buildSeasonalFallback(city: string, eventDate: string): WeatherAnalysis {
  const parts = eventDate.split('-').map(Number);
  const month = parts.length === 3 && !Number.isNaN(parts[1]) ? parts[1] : 1;

  let rainProbability = 15;
  let tempMinC = 16;
  let tempMaxC = 29;

  if (month >= 6 && month <= 9) {
    rainProbability = 65;
    tempMinC = 22;
    tempMaxC = 29;
  } else if (month >= 3 && month <= 5) {
    rainProbability = 15;
    tempMinC = 22;
    tempMaxC = 37;
  } else if (month === 10 || month === 11) {
    rainProbability = 25;
    tempMinC = 18;
    tempMaxC = 31;
  } else {
    rainProbability = 10;
    tempMinC = 13;
    tempMaxC = 28;
  }

  const rec = deriveVenueRecommendation(rainProbability, tempMinC, tempMaxC);

  return {
    cityQuery: city,
    resolvedLocation: city.trim() || 'Default Location',
    eventDate,
    dataSource: 'Seasonal Climate Estimate (Fallback)',
    shortSourceLabel: 'Seasonal Fallback',
    rainProbability,
    tempMinC,
    tempMaxC,
    ...rec,
  };
}

function getPastFiveCalendarDates(eventDate: string): string[] {
  const parts = eventDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return [];
  const [, month, day] = parts;

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  const dates: string[] = [];
  let cursorYear = now.getUTCFullYear();

  while (dates.length < 5) {
    // Handle Feb 29 on non-leap years safely
    const safeDay = month === 2 && day === 29 && cursorYear % 4 !== 0 ? 28 : day;
    const candidateMs = Date.UTC(cursorYear, month - 1, safeDay);
    if (candidateMs < todayUtc - 5 * 24 * 60 * 60 * 1000) {
      const mm = String(month).padStart(2, '0');
      const dd = String(safeDay).padStart(2, '0');
      dates.push(`${cursorYear}-${mm}-${dd}`);
    }
    cursorYear--;
    if (cursorYear < 1980) break;
  }

  return dates;
}

export async function fetchWeatherAnalysis(
  cityInput: string,
  eventDate: string,
  currency: CurrencyCode = 'INR'
): Promise<WeatherAnalysis> {
  const { rawQuery, geocodingQuery, explicitCountryHint } =
    resolveLocationAlias(cityInput);

  try {
    // 1. Geocoding via Open-Meteo (Keyless, top 10 candidates ranked by India/population)
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(geocodingQuery)}&count=10&language=en&format=json`;
    const geoRes = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
    if (!geoRes.ok) {
      throw new Error(`Geocoding failed with status ${geoRes.status}`);
    }
    const geoData = (await geoRes.json()) as GeocodingResponse;
    const place = selectBestGeocodingResult(geoData.results ?? [], {
      currency,
      explicitCountryHint,
    });
    if (!place) {
      return buildSeasonalFallback(rawQuery, eventDate);
    }

    const resolvedLocation = formatResolvedLocation(place);

    // 2. Smart Date Routing: <= 16 days ahead vs > 16 days ahead
    const dateParts = eventDate.split('-').map(Number);
    const now = new Date();
    const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const targetMs =
      dateParts.length === 3 && !dateParts.some(Number.isNaN)
        ? Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2])
        : todayMs + 30 * 24 * 60 * 60 * 1000;

    const diffDays = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));

    if (diffDays >= 0 && diffDays <= 15) {
      // Live 16-Day Forecast API
      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=precipitation_probability_max,temperature_2m_max,temperature_2m_min&timezone=auto&start_date=${eventDate}&end_date=${eventDate}`;
      const fRes = await fetch(forecastUrl, { signal: AbortSignal.timeout(6000) });
      if (!fRes.ok) {
        throw new Error(`Forecast API failed with status ${fRes.status}`);
      }
      const fData = (await fRes.json()) as DailyWeatherPayload;
      const rainProb = fData.daily?.precipitation_probability_max?.[0];
      const tMax = fData.daily?.temperature_2m_max?.[0];
      const tMin = fData.daily?.temperature_2m_min?.[0];

      if (rainProb == null || tMax == null || tMin == null) {
        throw new Error('Incomplete forecast payload');
      }

      const rainProbability = Math.max(0, Math.min(100, Math.round(rainProb)));
      const tempMaxC = Math.round(tMax * 10) / 10;
      const tempMinC = Math.round(tMin * 10) / 10;
      const rec = deriveVenueRecommendation(rainProbability, tempMinC, tempMaxC);

      return {
        cityQuery: rawQuery,
        resolvedLocation,
        latitude: place.latitude,
        longitude: place.longitude,
        eventDate,
        dataSource: 'Live 16-Day Forecast' as WeatherDataSource,
        shortSourceLabel: 'Live Forecast',
        rainProbability,
        tempMinC,
        tempMaxC,
        ...rec,
      };
    }

    // > 16 days away: 5-Year Historical Archive API
    const pastDates = getPastFiveCalendarDates(eventDate);
    if (pastDates.length === 0) {
      return buildSeasonalFallback(resolvedLocation, eventDate);
    }

    const archiveResults = await Promise.allSettled(
      pastDates.map(async (histDate) => {
        const archUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${place.latitude}&longitude=${place.longitude}&start_date=${histDate}&end_date=${histDate}&daily=precipitation_sum,temperature_2m_max,temperature_2m_min&timezone=auto`;
        const aRes = await fetch(archUrl, { signal: AbortSignal.timeout(6500) });
        if (!aRes.ok) throw new Error(`Archive status ${aRes.status}`);
        return (await aRes.json()) as DailyWeatherPayload;
      })
    );

    const validSamples: Array<{ precip: number; tMax: number; tMin: number }> = [];
    for (const r of archiveResults) {
      if (r.status === 'fulfilled') {
        const precip = r.value.daily?.precipitation_sum?.[0];
        const tMax = r.value.daily?.temperature_2m_max?.[0];
        const tMin = r.value.daily?.temperature_2m_min?.[0];
        if (precip != null && tMax != null && tMin != null) {
          validSamples.push({ precip, tMax, tMin });
        }
      }
    }

    if (validSamples.length === 0) {
      return buildSeasonalFallback(resolvedLocation, eventDate);
    }

    const rainyYears = validSamples.filter((s) => s.precip > 2).length;
    const rainProbability = Math.round((rainyYears / validSamples.length) * 100);
    const tempMaxC =
      Math.round(
        (validSamples.reduce((acc, s) => acc + s.tMax, 0) / validSamples.length) * 10
      ) / 10;
    const tempMinC =
      Math.round(
        (validSamples.reduce((acc, s) => acc + s.tMin, 0) / validSamples.length) * 10
      ) / 10;

    const rec = deriveVenueRecommendation(rainProbability, tempMinC, tempMaxC);

    return {
      cityQuery: rawQuery,
      resolvedLocation,
      latitude: place.latitude,
      longitude: place.longitude,
      eventDate,
      dataSource: '5-Year Historical Climate Estimate' as WeatherDataSource,
      shortSourceLabel: '5-Year Historical Climate',
      rainProbability,
      tempMinC,
      tempMaxC,
      ...rec,
    };
  } catch {
    return buildSeasonalFallback(rawQuery, eventDate);
  }
}
