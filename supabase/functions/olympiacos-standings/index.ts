const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const API_NINJAS_URL = "https://api.api-ninjas.com/v1";
const SEASON_START = 2026;
const SEASON_END = 2027;

type StandingRow = {
  position: string; team: string; points?: string; played?: string;
  wins?: string; draws?: string; losses?: string; goalsFor?: string;
  goalsAgainst?: string; difference?: string; pointsFor?: string;
  pointsAgainst?: string; logoUrl?: string | null; teamCode?: string;
  qualification?: string;
};

function normalize(value: unknown): string {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9α-ω]+/g, " ").trim();
}

async function fetchJson(url: string, headers: Record<string, string> = {}, timeout = 25000): Promise<any> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "OlympiacosHub/1.0", ...headers },
    signal: AbortSignal.timeout(timeout),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.slice(0, 250)}`);
  try { return JSON.parse(body); } catch { throw new Error(`Μη έγκυρο JSON από ${url}`); }
}

function arraysDeep(value: any, depth = 0): any[][] {
  if (depth > 8 || value == null) return [];
  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((trimmed.startsWith("[") && trimmed.endsWith("]")) || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
      try { return arraysDeep(JSON.parse(trimmed), depth + 1); } catch { return []; }
    }
    return [];
  }
  if (typeof value !== "object") return [];
  const found: any[][] = [];
  if (Array.isArray(value) && value.length && value.every((x) => x && typeof x === "object")) found.push(value);
  for (const child of Object.values(value)) found.push(...arraysDeep(child, depth + 1));
  return found;
}

function pick(obj: any, keys: string[]): any {
  if (!obj || typeof obj !== "object") return undefined;
  for (const key of keys) if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  return undefined;
}

function teamObject(row: any): any {
  return pick(row, ["team", "club", "participant", "competitor", "teamInfo"]) ?? row;
}

function mapUefaRows(payload: any): StandingRow[] {
  const candidates = arraysDeep(payload).filter((arr) => arr.some((x) =>
    pick(x, ["rank", "position", "place", "ranking", "team", "club", "participant"]) !== undefined));
  candidates.sort((a, b) => b.length - a.length);
  const source = candidates[0] ?? [];
  return source.map((row: any, index: number) => {
    const team = teamObject(row);
    const teamName = pick(team, ["internationalName", "displayName", "name", "teamName", "shortName", "abbreviation"])
      ?? pick(row, ["teamName", "name", "clubName"]);
    const played = pick(row, ["played", "matchesPlayed", "gamesPlayed", "playedMatches"]);
    const wins = pick(row, ["won", "wins", "matchesWon"]);
    const draws = pick(row, ["drawn", "draws", "matchesDrawn"]);
    const losses = pick(row, ["lost", "losses", "matchesLost"]);
    const goalsFor = pick(row, ["for", "goalsFor", "scored", "goalsScored"]);
    const goalsAgainst = pick(row, ["against", "goalsAgainst", "conceded", "goalsConceded"]);
    const difference = pick(row, ["goalDifference", "difference", "goalsDiff"]);
    const logoUrl = pick(team, ["logoUrl", "crestUrl", "imageUrl", "logo", "crest"])
      ?? pick(row, ["logoUrl", "crestUrl", "teamLogo"]);
    const position = pick(row, ["rank", "position", "place", "ranking"]) ?? index + 1;
    return {
      position: String(position), team: String(teamName ?? ""),
      played: played == null ? "" : String(played),
      wins: wins == null ? "" : String(wins), draws: draws == null ? "" : String(draws),
      losses: losses == null ? "" : String(losses),
      goalsFor: goalsFor == null ? "" : String(goalsFor),
      goalsAgainst: goalsAgainst == null ? "" : String(goalsAgainst),
      difference: difference == null ? "" : String(difference),
      points: String(pick(row, ["points", "pts", "totalPoints"]) ?? ""),
      logoUrl: typeof logoUrl === "string" && /^https:\/\//.test(logoUrl) ? logoUrl : null,
      teamCode: String(pick(team, ["id", "idTeam", "teamId", "uefaId"]) ?? ""),
      qualification: String(pick(row, ["qualification", "qualificationLabel", "status"]) ?? ""),
    };
  }).filter((row) => row.team && row.position);
}

async function fetchUefaCompetition(competitionId: number, name: string) {
  const url = `https://standings.uefa.com/v1/standings?competitionId=${competitionId}&seasonYear=${SEASON_END}`;
  const payload = await fetchJson(url, { Origin: "https://www.uefa.com", Referer: "https://www.uefa.com/" });
  const standings = mapUefaRows(payload);
  if (standings.length < 20) throw new Error(`UEFA ${name}: αναμενόταν πλήρης βαθμολογία, βρέθηκαν ${standings.length} ομάδες.`);
  return {
    name, sport: "football", season: `${SEASON_START}-${SEASON_END}`,
    source: "https://www.uefa.com/uefaeuropaleague/standings/",
    sourceApi: url, totalTeams: standings.length, standings,
  };
}

async function fetchUefaForOlympiacos() {
  // The requested source is specifically the official UEFA Europa League table.
  return await fetchUefaCompetition(3, "UEFA Europa League");
}

async function fetchSuperLeague() {
  const apiKey = Deno.env.get("API_NINJAS_KEY");
  if (!apiKey) throw new Error("Missing API_NINJAS_KEY secret");
  const url = `${API_NINJAS_URL}/soccerstandings?league=greeksuperleague&season=${SEASON_START}`;
  const payload = await fetchJson(url, { "X-Api-Key": apiKey }, 20000);
  if (!Array.isArray(payload)) throw new Error("Μη αναμενόμενη απάντηση API Ninjas.");
  const standings: StandingRow[] = payload.map((r: any) => ({
    position: String(r.league_rank ?? r.rank ?? ""),
    team: String(r.team?.name ?? r.team?.team_name ?? r.team ?? ""),
    points: String(r.points ?? ""), played: String(r.games_played ?? ""),
    wins: String(r.wins ?? ""), draws: String(r.draws ?? ""), losses: String(r.losses ?? ""),
    goalsFor: String(r.goals_for ?? ""), goalsAgainst: String(r.goals_against ?? ""),
    difference: String(r.goal_difference ?? ""), qualification: r.qualification ?? "",
  })).filter((r) => r.team && r.position);
  if (standings.length < 10) throw new Error(`Ελλιπής Super League: ${standings.length} ομάδες.`);
  return { name: "Stoiximan Super League", sport: "football", season: `${SEASON_START}-${SEASON_END}`, source: url, totalTeams: standings.length, standings };
}

async function fetchEuroLeague() {
  // The official EuroLeague standings page is backed by EuroLeague's
  // Competition Engine feed. Use its round standings endpoint (v2), which
  // includes the official club crests in each standings row.
  const base = "https://api-live.euroleague.net";
  const seasonCode = `E${SEASON_START}`;
  const officialPage = "https://www.euroleaguebasketball.net/en/euroleague/standings/";

  const roundsPayload = await fetchJson(`${base}/v2/competitions/E/seasons/${seasonCode}/rounds`);
  const roundObjects = arraysDeep(roundsPayload).flat();
  const roundNumbers = roundObjects
    .map((r: any) => Number(pick(r, ["round", "round_number", "roundNumber", "code"])))
    .filter((n) => Number.isInteger(n) && n > 0);
  const maxRound = roundNumbers.length ? Math.max(...roundNumbers) : 1;

  let payload: any;
  let usedRound = maxRound;
  let lastError: unknown;
  for (let round = maxRound; round >= 1; round--) {
    try {
      payload = await fetchJson(`${base}/v2/competitions/E/seasons/${seasonCode}/rounds/${round}/standings`);
      usedRound = round;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!payload) throw new Error(`Δεν ήταν δυνατή η λήψη της επίσημης βαθμολογίας EuroLeague: ${String(lastError ?? "άγνωστο σφάλμα")}`);

  const candidates = arraysDeep(payload).filter((rows) =>
    rows.some((row) => pick(row, ["club_name", "clubName", "teamName"]) !== undefined)
  );
  candidates.sort((a, b) => b.length - a.length);
  const rows = candidates[0] ?? [];

  const standings: StandingRow[] = rows.map((row: any, index: number) => {
    const team = String(pick(row, ["club_name", "clubName", "teamName"]) ?? "");
    const played = pick(row, ["games_played", "gamesPlayed"]);
    const wins = pick(row, ["games_won", "gamesWon"]);
    const losses = pick(row, ["games_lost", "gamesLost"]);
    const logoUrl = pick(row, ["club_images_crest", "images_crest", "team_image_url", "logoUrl"]);
    return {
      position: String(pick(row, ["position", "rank"]) ?? index + 1),
      team,
      played: played == null ? "" : String(played),
      wins: wins == null ? "" : String(wins),
      losses: losses == null ? "" : String(losses),
      points: String(Number(wins ?? 0) * 2 + Number(losses ?? 0)),
      difference: String(pick(row, ["points_difference", "pointsDifference"]) ?? "—"),
      logoUrl: typeof logoUrl === "string" && /^https:\/\//.test(logoUrl) ? logoUrl : null,
      teamCode: String(pick(row, ["club_code", "clubCode"]) ?? ""),
    };
  }).filter((row) => row.team);

  if (standings.length < 10) {
    throw new Error(`Ελλιπής επίσημη βαθμολογία EuroLeague: ${standings.length} ομάδες.`);
  }

  return {
    name: "EuroLeague",
    sport: "basketball",
    season: `${SEASON_START}-${SEASON_END}`,
    source: officialPage,
    sourceApi: `${base}/v2/competitions/E/seasons/${seasonCode}/rounds/${usedRound}/standings`,
    totalTeams: standings.length,
    standings,
  };
}

function cleanText(value: string): string {
  return value.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ").trim();
}
function extractTables(html: string): string[][][] {
  return (html.match(/<table\b[\s\S]*?<\/table>/gi) ?? []).map((table) =>
    (table.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []).map((row) =>
      (row.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) ?? []).map(cleanText).filter(Boolean)
    ).filter((r) => r.length > 1)
  ).filter((t) => t.length > 1);
}
function parseGBL(html: string): StandingRow[] {
  const tables = extractTables(html);
  const table = tables.filter((t) => /ομαδ/i.test(t[0].join(" ")) && /βαθμ/i.test(t[0].join(" "))).sort((a,b)=>b.length-a.length)[0];
  if (!table) throw new Error("Δεν εντοπίστηκε ο πίνακας GBL στην ΕΣΑΚΕ.");
  return table.slice(1).map((cells) => {
    const m = (cells[0] ?? "").match(/^(\d+)\s*[.)-]?\s*(.*)$/);
    const rec = (cells[3] ?? "").match(/(\d+)\s*[-–]\s*(\d+)/);
    const score = (cells[6] ?? "").match(/(\d+)\s*[-–]\s*(\d+)/);
    return { position: m?.[1] ?? "", team: m?.[2] ?? cells[0] ?? "", points: cells[1] ?? "", played: cells[2] ?? "", wins: rec?.[1] ?? "", losses: rec?.[2] ?? "", pointsFor: score?.[1] ?? "", pointsAgainst: score?.[2] ?? "", difference: cells[8] ?? "" };
  }).filter((r) => r.position && r.team);
}
async function fetchGBL() {
  const url = "https://www.esake.gr/el/action/EsakeRanking?idchampionship=184645B9";
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { headers: { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; OlympiacosHub/1.0)" }, signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`ΕΣΑΚΕ HTTP ${response.status}`);
      const standings = parseGBL(await response.text());
      if (standings.length < 10) throw new Error(`Ελλιπής GBL: ${standings.length} ομάδες.`);
      return { name: "Stoiximan GBL", sport: "basketball", season: `${SEASON_START}-${SEASON_END}`, source: url, totalTeams: standings.length, standings };
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const tasks = [
    ["football", fetchSuperLeague],
    ["uefa", fetchUefaForOlympiacos],
    ["euroleague", fetchEuroLeague],
    ["gbl", fetchGBL],
  ] as const;
  const entries = await Promise.all(tasks.map(async ([key, run]) => {
    try {
      const data = await run();
      return [key, { success: true, data }] as const;
    } catch (error) {
      console.error(`Standings ${key}:`, error);
      return [key, { success: false, error: String(error) }] as const;
    }
  }));
  const competitions = Object.fromEntries(entries);
  const successCount = Object.values(competitions).filter((x: any) => x.success).length;
  return new Response(JSON.stringify({ success: successCount > 0, updatedAt: new Date().toISOString(), competitions }), {
    status: successCount > 0 ? 200 : 502,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
});
