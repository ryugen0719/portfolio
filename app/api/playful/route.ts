const DSN_XML_URL = "https://eyes.nasa.gov/dsn/data/dsn.xml";
const DSN_CONFIG_URL = "https://eyes.nasa.gov/dsn/config.xml";
const NOAA_KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";
const NOAA_WIND_URL = "https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json";
const OPEN_METEO_TOKYO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=35.6762&longitude=139.6503&current=temperature_2m,cloud_cover,wind_speed_10m,weather_code&daily=sunrise,sunset&timezone=Asia%2FTokyo&forecast_days=2";

const DSN_CONFIG_TTL_MS = 24 * 60 * 60_000;
const DSN_TTL_MS = 60_000;
const SOLAR_TTL_MS = 5 * 60_000;
const SKY_TTL_MS = 15 * 60_000;
const STALE_MAX_AGE_MS = 6 * 60 * 60_000;
const SPEED_OF_LIGHT_KMS = 299_792.458;

interface DsnLink {
  station: string;
  dish: string;
  targetCode: string;
  targetName: string;
  rtltSec: number;
  distanceKm: number;
  band: string | null;
  dataRateBps: number | null;
}

interface DsnPayload {
  updatedAt: number;
  links: DsnLink[];
  stale?: boolean;
}

interface SolarPayload {
  updatedAt: number;
  kpIndex: number;
  kpHistory: number[];
  windSpeedKms: number;
  densityPcm3: number | null;
  level: "QUIET" | "UNSETTLED" | "ACTIVE" | "STORM";
  stale?: boolean;
}

interface SkyPayload {
  updatedAt: number;
  tempC: number;
  cloudCoverPct: number;
  windKmh: number;
  weatherLabel: string;
  sunriseIso: string;
  sunsetIso: string;
  nextSunriseIso: string;
  stale?: boolean;
}

interface CacheBucket<T> {
  data: T;
  fetchedAt: number;
}

let dsnConfigCache: CacheBucket<Map<string, string>> | null = null;
let dsnConfigInflight: Promise<Map<string, string>> | null = null;

let dsnCache: CacheBucket<DsnPayload> | null = null;
let dsnInflight: Promise<DsnPayload> | null = null;

let solarCache: CacheBucket<SolarPayload> | null = null;
let solarInflight: Promise<SolarPayload> | null = null;

let skyCache: CacheBucket<SkyPayload> | null = null;
let skyInflight: Promise<SkyPayload> | null = null;

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function readXmlAttr(tag: string, attrName: string): string | null {
  const match = tag.match(new RegExp(`\\b${attrName}="([^"]*)"`));
  return match ? decodeXmlEntities(match[1]) : null;
}

async function getSpacecraftMap(): Promise<Map<string, string>> {
  const now = Date.now();
  if (dsnConfigCache && now - dsnConfigCache.fetchedAt < DSN_CONFIG_TTL_MS) {
    return dsnConfigCache.data;
  }
  if (!dsnConfigInflight) {
    dsnConfigInflight = (async () => {
      try {
        const res = await fetch(DSN_CONFIG_URL, {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) throw new Error(`DSN config HTTP ${res.status}`);
        const xml = await res.text();
        const map = new Map<string, string>();
        for (const match of xml.matchAll(/<spacecraft\b[^>]*>/g)) {
          const name = readXmlAttr(match[0], "name");
          const friendly = readXmlAttr(match[0], "friendlyName");
          if (name && friendly) {
            map.set(name.toLowerCase(), friendly);
          }
        }
        dsnConfigCache = { data: map, fetchedAt: Date.now() };
        return map;
      } catch {
        return dsnConfigCache?.data ?? new Map<string, string>();
      } finally {
        dsnConfigInflight = null;
      }
    })();
  }
  return dsnConfigInflight;
}

async function fetchDsn(): Promise<DsnPayload | null> {
  const now = Date.now();
  if (dsnCache && now - dsnCache.fetchedAt < DSN_TTL_MS) {
    return dsnCache.data;
  }

  try {
    if (!dsnInflight) {
      dsnInflight = (async () => {
        const [spacecraftMap, res] = await Promise.all([
          getSpacecraftMap(),
          fetch(DSN_XML_URL, {
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          }),
        ]);
        if (!res.ok) throw new Error(`DSN HTTP ${res.status}`);
        const xml = await res.text();

        const links: DsnLink[] = [];
        const seen = new Set<string>();
        let currentStation = "Goldstone";

        const blocks = xml.matchAll(/<station\b[^>]*>|<dish\b[^>]*>[\s\S]*?<\/dish>/g);
        for (const match of blocks) {
          const chunk = match[0];
          if (chunk.startsWith("<station")) {
            const friendly = readXmlAttr(chunk, "friendlyName") ?? readXmlAttr(chunk, "name");
            if (friendly) currentStation = friendly;
            continue;
          }

          const dishOpen = chunk.slice(0, chunk.indexOf(">") + 1);
          const dishName = readXmlAttr(dishOpen, "name") ?? "DISH";

          let bestRate: number | null = null;
          let bestBand: string | null = null;
          for (const sig of chunk.matchAll(/<(?:downSignal|upSignal)\b[^>]*>/g)) {
            const active = readXmlAttr(sig[0], "active");
            if (active !== "true") continue;
            const rateRaw = Number(readXmlAttr(sig[0], "dataRate") ?? NaN);
            const band = readXmlAttr(sig[0], "band");
            if (Number.isFinite(rateRaw) && rateRaw > 0 && (bestRate === null || rateRaw > bestRate)) {
              bestRate = rateRaw;
              bestBand = band && band.length > 0 ? band.toUpperCase() : null;
            } else if (!bestBand && band && band.length > 0) {
              bestBand = band.toUpperCase();
            }
          }

          for (const tgt of chunk.matchAll(/<target\b[^>]*>/g)) {
            const targetCode = readXmlAttr(tgt[0], "name");
            if (!targetCode || targetCode.toUpperCase() === "DSN") continue;
            const rtltSec = Number(readXmlAttr(tgt[0], "rtlt") ?? NaN);
            const downRange = Number(readXmlAttr(tgt[0], "downlegRange") ?? NaN);
            const upRange = Number(readXmlAttr(tgt[0], "uplegRange") ?? NaN);
            if (!Number.isFinite(rtltSec) || rtltSec <= 0) continue;

            const distanceKm =
              Number.isFinite(downRange) && downRange > 0
                ? downRange
                : Number.isFinite(upRange) && upRange > 0
                  ? upRange
                  : (rtltSec / 2) * SPEED_OF_LIGHT_KMS;

            const dedupeKey = `${dishName}::${targetCode}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);

            links.push({
              station: currentStation,
              dish: dishName,
              targetCode: targetCode.toUpperCase(),
              targetName: spacecraftMap.get(targetCode.toLowerCase()) ?? targetCode.toUpperCase(),
              rtltSec,
              distanceKm,
              band: bestBand,
              dataRateBps: bestRate,
            });
          }
        }

        if (links.length === 0) {
          throw new Error("No active DSN targets found");
        }

        links.sort((a, b) => b.distanceKm - a.distanceKm);
        const payload: DsnPayload = {
          updatedAt: Math.floor(Date.now() / 1000),
          links: links.slice(0, 8),
        };
        dsnCache = { data: payload, fetchedAt: Date.now() };
        return payload;
      })().finally(() => {
        dsnInflight = null;
      });
    }
    return await dsnInflight;
  } catch {
    if (dsnCache && Date.now() - dsnCache.fetchedAt <= STALE_MAX_AGE_MS) {
      return { ...dsnCache.data, stale: true };
    }
    return null;
  }
}

function parseKpValues(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const values: number[] = [];
  for (const row of raw) {
    if (Array.isArray(row)) {
      const candidate = Number(row[1]);
      if (Number.isFinite(candidate) && candidate >= 0 && candidate <= 9) {
        values.push(candidate);
      }
    } else if (row && typeof row === "object") {
      const kp = Number((row as Record<string, unknown>).Kp);
      if (Number.isFinite(kp) && kp >= 0 && kp <= 9) {
        values.push(kp);
      }
    }
  }
  return values;
}

async function fetchSolar(): Promise<SolarPayload | null> {
  const now = Date.now();
  if (solarCache && now - solarCache.fetchedAt < SOLAR_TTL_MS) {
    return solarCache.data;
  }

  try {
    if (!solarInflight) {
      solarInflight = (async () => {
        const [kpRes, windRes] = await Promise.allSettled([
          fetch(NOAA_KP_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) }),
          fetch(NOAA_WIND_URL, { cache: "no-store", signal: AbortSignal.timeout(5000) }),
        ]);

        let kpHistory: number[] = [];
        if (kpRes.status === "fulfilled" && kpRes.value.ok) {
          kpHistory = parseKpValues(await kpRes.value.json()).slice(-8);
        } else if (solarCache) {
          kpHistory = solarCache.data.kpHistory;
        }

        let windSpeedKms: number | null = null;
        let densityPcm3: number | null = null;
        if (windRes.status === "fulfilled" && windRes.value.ok) {
          const rows: unknown = await windRes.value.json();
          if (Array.isArray(rows)) {
            let bestTs = -1;
            for (const row of rows) {
              if (!row || typeof row !== "object") continue;
              const rec = row as Record<string, unknown>;
              const speed = Number(rec.proton_speed);
              if (!Number.isFinite(speed) || speed <= 0) continue;
              const ts = typeof rec.time_tag === "string" ? Date.parse(`${rec.time_tag}Z`) : 0;
              if (windSpeedKms === null || ts > bestTs) {
                bestTs = ts;
                windSpeedKms = speed;
                const density = Number(rec.proton_density);
                densityPcm3 = Number.isFinite(density) && density >= 0 ? density : null;
              }
            }
          }
        } else if (solarCache) {
          windSpeedKms = solarCache.data.windSpeedKms;
          densityPcm3 = solarCache.data.densityPcm3;
        }

        if (kpHistory.length === 0 && windSpeedKms === null) {
          throw new Error("NOAA feeds unavailable");
        }

        const kpIndex = kpHistory.length > 0 ? kpHistory[kpHistory.length - 1] : 1.0;
        const speed = windSpeedKms ?? 400;
        const level: SolarPayload["level"] =
          kpIndex >= 5 ? "STORM" : kpIndex >= 4 ? "ACTIVE" : kpIndex >= 3 ? "UNSETTLED" : "QUIET";

        const payload: SolarPayload = {
          updatedAt: Math.floor(Date.now() / 1000),
          kpIndex,
          kpHistory: kpHistory.length > 0 ? kpHistory : [kpIndex],
          windSpeedKms: speed,
          densityPcm3,
          level,
        };
        solarCache = { data: payload, fetchedAt: Date.now() };
        return payload;
      })().finally(() => {
        solarInflight = null;
      });
    }
    return await solarInflight;
  } catch {
    if (solarCache && Date.now() - solarCache.fetchedAt <= STALE_MAX_AGE_MS) {
      return { ...solarCache.data, stale: true };
    }
    return null;
  }
}

function wmoWeatherLabel(code: number): string {
  if (code === 0) return "CLEAR SKY";
  if (code === 1) return "MAINLY CLEAR";
  if (code === 2) return "PARTLY CLOUDY";
  if (code === 3) return "OVERCAST";
  if (code === 45 || code === 48) return "FOG";
  if (code >= 51 && code <= 57) return "DRIZZLE";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "RAIN";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "SNOW";
  if (code >= 95) return "THUNDERSTORM";
  return "CLOUDY";
}

async function fetchSky(): Promise<SkyPayload | null> {
  const now = Date.now();
  if (skyCache && now - skyCache.fetchedAt < SKY_TTL_MS) {
    return skyCache.data;
  }

  try {
    if (!skyInflight) {
      skyInflight = (async () => {
        const res = await fetch(OPEN_METEO_TOKYO_URL, {
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
        const json: {
          current?: {
            temperature_2m?: number;
            cloud_cover?: number;
            wind_speed_10m?: number;
            weather_code?: number;
          };
          daily?: {
            sunrise?: string[];
            sunset?: string[];
          };
        } = await res.json();

        const tempC = json.current?.temperature_2m;
        const cloudCoverPct = json.current?.cloud_cover;
        const windKmh = json.current?.wind_speed_10m;
        const weatherCode = json.current?.weather_code;
        const sunriseIso = json.daily?.sunrise?.[0];
        const sunsetIso = json.daily?.sunset?.[0];
        const nextSunriseIso = json.daily?.sunrise?.[1] ?? sunriseIso;

        if (
          typeof tempC !== "number" || !Number.isFinite(tempC) ||
          typeof cloudCoverPct !== "number" || !Number.isFinite(cloudCoverPct) ||
          typeof windKmh !== "number" || !Number.isFinite(windKmh) ||
          typeof weatherCode !== "number" || !Number.isFinite(weatherCode) ||
          !sunriseIso || !sunsetIso || !nextSunriseIso
        ) {
          throw new Error("Invalid Open-Meteo payload");
        }

        const payload: SkyPayload = {
          updatedAt: Math.floor(Date.now() / 1000),
          tempC,
          cloudCoverPct,
          windKmh,
          weatherLabel: wmoWeatherLabel(weatherCode),
          sunriseIso: `${sunriseIso}+09:00`,
          sunsetIso: `${sunsetIso}+09:00`,
          nextSunriseIso: `${nextSunriseIso}+09:00`,
        };
        skyCache = { data: payload, fetchedAt: Date.now() };
        return payload;
      })().finally(() => {
        skyInflight = null;
      });
    }
    return await skyInflight;
  } catch {
    if (skyCache && Date.now() - skyCache.fetchedAt <= STALE_MAX_AGE_MS) {
      return { ...skyCache.data, stale: true };
    }
    return null;
  }
}

export async function GET() {
  const [dsnRes, solarRes, skyRes] = await Promise.allSettled([
    fetchDsn(),
    fetchSolar(),
    fetchSky(),
  ]);

  return Response.json(
    {
      dsn: dsnRes.status === "fulfilled" ? dsnRes.value : null,
      solar: solarRes.status === "fulfilled" ? solarRes.value : null,
      sky: skyRes.status === "fulfilled" ? skyRes.value : null,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
