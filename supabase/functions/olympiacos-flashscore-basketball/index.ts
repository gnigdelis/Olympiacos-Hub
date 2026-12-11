const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const FLASHscore_BASE = "https://local-global.flashscore.ninja/2/x/feed";
const FLASHscore_HEADERS = {
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Referer: "https://www.flashscore.com/",
  Origin: "https://www.flashscore.com",
  "x-fsign": "SW9D1eZo",
};

type MatchRow = {
  id: string;
  time: string;
  home: string;
  away: string;
  home_score: number | null;
  away_score: number | null;
  status: string;
  competition: string;
  periods: Array<{ period: string; home: number | null; away: number | null }>;
  url: string;
};

function numberOrNull(value: string | undefined): number | null {
  if (!value || value === "-" || value === "?" || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseFeed(feed: string): MatchRow[] {
  const rows: MatchRow[] = [];
  let currentTournament = "";
  const records = feed.split("~");

  for (const record of records) {
    const fields: Record<string, string> = {};
    for (const part of record.split("¬")) {
      const separator = part.indexOf("÷");
      if (separator <= 0) continue;
      fields[part.slice(0, separator)] = part.slice(separator + 1);
    }

    if (fields.ZA) currentTournament = fields.ZA;
    if (!fields.AA || !fields.AD || !fields.AE || !fields.AF) continue;

    const competition = currentTournament || fields.ZA || "EuroLeague";
    if (!/euroleague/i.test(competition)) continue;

    const timestamp = Number(fields.AD);
    if (!Number.isFinite(timestamp)) continue;
    const date = new Date(timestamp * 1000);
    if (Number.isNaN(date.getTime())) continue;

    const stage = fields.AB ?? "";
    const status = stage === "3" ? "finished" : stage === "2" ? "live" : "scheduled";
    const periods = [
      { period: "Q1", home: numberOrNull(fields.BA), away: numberOrNull(fields.BB) },
      { period: "Q2", home: numberOrNull(fields.BC), away: numberOrNull(fields.BD) },
      { period: "Q3", home: numberOrNull(fields.BE), away: numberOrNull(fields.BF) },
      { period: "Q4", home: numberOrNull(fields.BG), away: numberOrNull(fields.BH) },
      { period: "OT", home: numberOrNull(fields.BI), away: numberOrNull(fields.BJ) },
    ].filter((period) => period.home !== null || period.away !== null);

    rows.push({
      id: fields.AA,
      time: date.toISOString(),
      home: fields.AE,
      away: fields.AF,
      home_score: numberOrNull(fields.AG),
      away_score: numberOrNull(fields.AH),
      status,
      competition: "EuroLeague",
      periods,
      url: `https://www.flashscore.com/match/${fields.AA}/`,
    });
  }
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const requestedDays = Number(url.searchParams.get("days") ?? "7");
    const daysAhead = Math.min(7, Math.max(0, Number.isFinite(requestedDays) ? requestedDays : 7));
    const offsets = Array.from({ length: 15 + daysAhead - 7 }, (_, index) => index - 7);

    const responses = await Promise.all(offsets.map(async (offset) => {
      const endpoint = `${FLASHscore_BASE}/f_1_${offset}_3_en_1`;
      const response = await fetch(endpoint, {
        headers: FLASHscore_HEADERS,
        signal: AbortSignal.timeout(12000),
      });
      const body = await response.text();
      if (!response.ok) throw new Error(`Flashscore HTTP ${response.status}: ${body.slice(0, 180)}`);
      return parseFeed(body);
    }));

    const unique = new Map<string, MatchRow>();
    for (const match of responses.flat()) unique.set(match.id, match);
    const matches = Array.from(unique.values()).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

    return new Response(JSON.stringify({
      success: true,
      source: "Flashscore public basketball feed",
      updatedAt: new Date().toISOString(),
      total: matches.length,
      matches,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return new Response(JSON.stringify({
      success: false,
      source: "Flashscore public basketball feed",
      matches: [],
      error: message,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });
  }
});
