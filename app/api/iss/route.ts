import * as satellite from "satellite.js";

const CELESTRAK_TLE_URL = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE";
const IVANSTANOJEVIC_TLE_URL = "https://tle.ivanstanojevic.me/api/tle/25544";
const WHERE_THE_ISS_URL = "https://api.wheretheiss.at/v1/satellites/25544?units=kilometers";

const TLE_CACHE_TTL_MS = 2 * 60 * 60_000;
const TLE_STALE_MAX_AGE_MS = 48 * 60 * 60_000;
const RESPONSE_CACHE_TTL_MS = 3000;

interface IssPositionPayload {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  timestamp: number;
  stale?: boolean;
}

interface CachedTle {
  line1: string;
  line2: string;
  satrec: satellite.SatRec;
  fetchedAt: number;
}

let cachedTle: CachedTle | null = null;
let inflightTle: Promise<CachedTle> | null = null;
let lastComputed: { payload: IssPositionPayload; computedAt: number } | null = null;

function isValidTleLines(line1: string, line2: string): boolean {
  return line1.startsWith("1 25544") && line2.startsWith("2 25544") && line1.length >= 60 && line2.length >= 60;
}

async function fetchCelesTrakTle(): Promise<CachedTle> {
  const res = await fetch(CELESTRAK_TLE_URL, {
    cache: "no-store",
    headers: { Accept: "text/plain" },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`CelesTrak HTTP ${res.status}`);
  const text = await res.text();
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const l1 = lines.find((line) => line.startsWith("1 25544")) ?? "";
  const l2 = lines.find((line) => line.startsWith("2 25544")) ?? "";
  if (!isValidTleLines(l1, l2)) {
    throw new Error("Invalid CelesTrak TLE");
  }

  return {
    line1: l1,
    line2: l2,
    satrec: satellite.twoline2satrec(l1, l2),
    fetchedAt: Date.now(),
  };
}

async function fetchIvanTle(): Promise<CachedTle> {
  const res = await fetch(IVANSTANOJEVIC_TLE_URL, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`TLE API HTTP ${res.status}`);
  const data: { line1?: string; line2?: string } = await res.json();
  const l1 = data.line1?.trim() ?? "";
  const l2 = data.line2?.trim() ?? "";
  if (!isValidTleLines(l1, l2)) {
    throw new Error("Invalid TLE API payload");
  }

  return {
    line1: l1,
    line2: l2,
    satrec: satellite.twoline2satrec(l1, l2),
    fetchedAt: Date.now(),
  };
}

async function getIssTle(): Promise<{ tle: CachedTle; stale: boolean }> {
  const now = Date.now();
  if (cachedTle && now - cachedTle.fetchedAt < TLE_CACHE_TTL_MS) {
    return { tle: cachedTle, stale: false };
  }

  try {
    if (!inflightTle) {
      const p1 = fetchCelesTrakTle();
      const p2 = fetchIvanTle();
      void p1.catch(() => {});
      void p2.catch(() => {});
      inflightTle = Promise.any([p1, p2])
        .then((fresh) => {
          cachedTle = fresh;
          return fresh;
        })
        .finally(() => {
          inflightTle = null;
        });
    }
    const tle = await inflightTle;
    return { tle, stale: false };
  } catch {
    if (cachedTle && Date.now() - cachedTle.fetchedAt <= TLE_STALE_MAX_AGE_MS) {
      return { tle: cachedTle, stale: true };
    }
    throw new Error("ISS TLE unavailable");
  }
}

function computeSgp4Position(satrec: satellite.SatRec, stale: boolean): IssPositionPayload | null {
  const nowDate = new Date();
  const pv = satellite.propagate(satrec, nowDate);
  if (!pv || typeof pv.position !== "object" || !pv.position || typeof pv.velocity !== "object" || !pv.velocity) {
    return null;
  }

  const gmst = satellite.gstime(nowDate);
  const gd = satellite.eciToGeodetic(pv.position, gmst);
  const latitude = satellite.degreesLat(gd.latitude);
  const longitude = satellite.degreesLong(gd.longitude);
  const altitude = gd.height;
  const speedKms = Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z);
  const velocity = speedKms * 3600;

  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    !Number.isFinite(altitude) || altitude <= 0 ||
    !Number.isFinite(velocity) || velocity <= 0
  ) {
    return null;
  }

  return {
    latitude: Number(latitude.toFixed(4)),
    longitude: Number(longitude.toFixed(4)),
    altitude: Number(altitude.toFixed(2)),
    velocity: Math.round(velocity),
    timestamp: Math.floor(nowDate.getTime() / 1000),
    ...(stale ? { stale: true } : {}),
  };
}

async function fetchWhereTheIssFallback(): Promise<IssPositionPayload> {
  const response = await fetch(WHERE_THE_ISS_URL, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw new Error(`wheretheiss HTTP ${response.status}`);
  const data: {
    name?: string;
    units?: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
    velocity?: number;
    timestamp?: number;
  } = await response.json();

  if (
    data.name !== "iss" ||
    data.units !== "kilometers" ||
    typeof data.latitude !== "number" || !Number.isFinite(data.latitude) ||
    typeof data.longitude !== "number" || !Number.isFinite(data.longitude) ||
    typeof data.altitude !== "number" || !Number.isFinite(data.altitude) || data.altitude <= 0 ||
    typeof data.velocity !== "number" || !Number.isFinite(data.velocity) || data.velocity <= 0 ||
    typeof data.timestamp !== "number" || !Number.isFinite(data.timestamp)
  ) {
    throw new Error("Invalid wheretheiss fallback payload");
  }

  return {
    latitude: Number(data.latitude.toFixed(4)),
    longitude: Number(data.longitude.toFixed(4)),
    altitude: Number(data.altitude.toFixed(2)),
    velocity: Math.round(data.velocity),
    timestamp: data.timestamp,
  };
}

export async function GET() {
  const now = Date.now();
  if (lastComputed && now - lastComputed.computedAt < RESPONSE_CACHE_TTL_MS) {
    return Response.json(lastComputed.payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }

  try {
    const { tle, stale } = await getIssTle();
    const payload = computeSgp4Position(tle.satrec, stale);
    if (!payload) {
      throw new Error("SGP4 propagation returned invalid coordinates");
    }
    lastComputed = { payload, computedAt: Date.now() };
    return Response.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch {
    try {
      const fallback = await fetchWhereTheIssFallback();
      lastComputed = { payload: fallback, computedAt: Date.now() };
      return Response.json(fallback, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    } catch {
      if (lastComputed) {
        return Response.json(
          { ...lastComputed.payload, stale: true },
          { headers: { "Cache-Control": "no-store, max-age=0" } },
        );
      }
      return Response.json(
        { error: "ISS position unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }
  }
}
