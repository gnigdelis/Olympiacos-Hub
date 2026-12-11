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
  // UEFA returns standings grouped by round/group. The `items` property can
  // itself contain JSON text, so arraysDeep also unwraps JSON-encoded arrays.
  const candidates = arraysDeep(payload).filter((arr) => arr.some((row) => {
    if (!row || typeof row !== "object") return false;
    const hasPosition = pick(row, ["rank", "position", "place", "ranking", "rankNumber"]) !== undefined;
    const hasTeam = pick(row, [
      "team", "club", "participant", "internationalName", "displayName",
      "teamName", "clubName", "team_international_name", "team_name",
    ]) !== undefined;
    return hasPosition && hasTeam;
  }));
  candidates.sort((a, b) => b.length - a.length);
  const source = candidates[0] ?? [];

  return source.map((row: any, index: number) => {
    const nestedTeam = teamObject(row);
    const teamName = pick(nestedTeam, [
      "internationalName", "displayName", "name", "teamName", "shortName", "abbreviation",
    ]) ?? pick(row, [
      "teamName", "name", "clubName", "team_international_name", "team_name",
      "team_display_name", "international_name",
    ]);
    const played = pick(row, ["played", "matchesPlayed", "gamesPlayed", "playedMatches", "matches_played"]);
    const wins = pick(row, ["won", "wins", "matchesWon", "matches_won"]);
    const draws = pick(row, ["drawn", "draws", "matchesDrawn", "matches_drawn"]);
    const losses = pick(row, ["lost", "losses", "matchesLost", "matches_lost"]);
    const goalsFor = pick(row, ["for", "goalsFor", "scored", "goalsScored", "goals_for"]);
    const goalsAgainst = pick(row, ["against", "goalsAgainst", "conceded", "goalsConceded", "goals_against"]);
    const difference = pick(row, ["goalDifference", "difference", "goalsDiff", "goal_difference"]);
    const logoUrl = pick(nestedTeam, ["logoUrl", "crestUrl", "imageUrl", "logo", "crest"])
      ?? pick(row, ["logoUrl", "crestUrl", "teamLogo", "team_logo_url", "team_logo"]);
    const position = pick(row, ["rank", "position", "place", "ranking", "rankNumber"]) ?? index + 1;
    const points = pick(row, ["points", "pts", "totalPoints", "total_points"]);
    return {
      position: String(position),
      team: String(teamName ?? ""),
      played: played == null ? "" : String(played),
      wins: wins == null ? "" : String(wins),
      draws: draws == null ? "" : String(draws),
      losses: losses == null ? "" : String(losses),
      goalsFor: goalsFor == null ? "" : String(goalsFor),
      goalsAgainst: goalsAgainst == null ? "" : String(goalsAgainst),
      difference: difference == null ? "" : String(difference),
      points: points == null ? "" : String(points),
      logoUrl: typeof logoUrl === "string" && /^https:\/\//.test(logoUrl) ? logoUrl : null,
      teamCode: String(pick(nestedTeam, ["id", "idTeam", "teamId", "uefaId", "teamCode"]) ?? ""),
      qualification: String(pick(row, ["qualification", "qualificationLabel", "status"]) ?? ""),
    };
  }).filter((row) => row.team && row.position);
}

function findEspnEntries(value: any, depth = 0): any[] {
  if (depth > 10 || value == null || typeof value !== "object") return [];
  if (!Array.isArray(value) && Array.isArray(value.entries) &&
      value.entries.some((entry: any) => entry?.team && Array.isArray(entry.stats))) {
    return value.entries;
  }
  for (const child of Object.values(value)) {
    const found = findEspnEntries(child, depth + 1);
    if (found.length) return found;
  }
  return [];
}

function mapEspnRows(payload: any): StandingRow[] {
  const entries = findEspnEntries(payload);
  return entries.map((entry: any, index: number) => {
    const team = entry.team ?? {};
    const stats = Object.fromEntries((entry.stats ?? []).map((stat: any) => [
      stat.name, stat.value ?? stat.displayValue,
    ]));
    const logoUrl = team.logos?.[0]?.href;
    return {
      position: String(stats.rank ?? entry.note?.rank ?? index + 1),
      team: String(team.displayName ?? team.name ?? ""),
      played: String(stats.gamesPlayed ?? ""),
      wins: String(stats.wins ?? ""),
      draws: String(stats.ties ?? ""),
      losses: String(stats.losses ?? ""),
      goalsFor: String(stats.pointsFor ?? ""),
      goalsAgainst: String(stats.pointsAgainst ?? ""),
      difference: String(stats.pointDifferential ?? ""),
      points: String(stats.points ?? ""),
      logoUrl: typeof logoUrl === "string" && logoUrl.startsWith("https://") ? logoUrl : null,
      teamCode: String(team.abbreviation ?? ""),
      qualification: String(entry.note?.description ?? ""),
    };
  }).filter((row: StandingRow) => row.team && row.position);
}

async function fetchUefaCompetition(competitionId: number, name: string) {
  // Official UEFA standings feed. seasonYear is the ending year of the season.
  const url = `https://standings.uefa.com/v1/standings?competitionId=${competitionId}&seasonYear=${SEASON_END}`;
  const payload = await fetchJson(url, {
    Origin: "https://www.uefa.com",
    Referer: "https://www.uefa.com/uefaeuropaleague/standings/",
  });
  const standings = mapUefaRows(payload);
  if (standings.length !== 36) {
    throw new Error(`UEFA ${name}: αναμένονταν 36 ομάδες από την επίσημη βαθμολογία, βρέθηκαν ${standings.length}.`);
  }
  return {
    name, sport: "football", season: `${SEASON_START}-${SEASON_END}`,
    source: "https://www.uefa.com/uefaeuropaleague/standings/",
    sourceApi: url, totalTeams: standings.length, standings,
  };
}

async function fetchUefaForOlympiacos() {
  try {
    return await fetchUefaCompetition(3, "UEFA Europa League");
  } catch (uefaError) {
    console.error("UEFA official source failed. Trying ESPN:", uefaError);
    const espnUrl =
      `https://site.api.espn.com/apis/v2/sports/soccer/uefa.europa/standings?season=${SEASON_START}`;
    const payload = await fetchJson(espnUrl, {}, 25000);
    const standings = mapEspnRows(payload);
    const olympiacos = standings.some((row) => normalize(row.team).includes("olympiacos"));
    if (standings.length !== 36 || !olympiacos) {
      throw new Error(
        `Ελλιπής βαθμολογία ESPN: ${standings.length}/36 ομάδες. Ολυμπιακός: ${olympiacos ? "ΝΑΙ" : "ΟΧΙ"}.`,
      );
    }
    return {
      name: "UEFA Europa League",
      sport: "football",
      season: `${SEASON_START}-${SEASON_END}`,
      source: "https://www.espn.com/soccer/standings/_/league/uefa.europa",
      sourceApi: espnUrl,
      totalTeams: standings.length,
      standings,
    };
  }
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

function find365SeasonNum(value: any, depth = 0): number | undefined {
  if (depth > 8 || value == null || typeof value !== "object") return undefined;
  if (!Array.isArray(value)) {
    const direct = value.currentSeasonNum ?? value.seasonNum;
    if (Number.isFinite(Number(direct)) && Number(direct) > 0) return Number(direct);
  }
  for (const child of Object.values(value)) {
    const found = find365SeasonNum(child, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function find365StandingsRows(value: any, depth = 0): any[] {
  if (depth > 10 || value == null || typeof value !== "object") return [];
  if (!Array.isArray(value) && Array.isArray(value.rows) && value.rows.length &&
      value.rows.some((row: any) => row?.competitor || row?.team || row?.entity)) {
    return value.rows;
  }
  for (const child of Object.values(value)) {
    const found = find365StandingsRows(child, depth + 1);
    if (found.length) return found;
  }
  return [];
}

async function fetchEuroLeague() {
  // 365Scores public web feed. Competition ID 569 is taken from the
  // supplied EuroLeague standings URL. Resolve the current season dynamically.
  const base = "https://webws.365scores.com/web";
  const common = new URLSearchParams({
    appTypeId: "5",
    langId: "1",
    timezoneName: "Europe/Athens",
  });
  const competitionId = 569;
  const competitionUrl = `${base}/competitions/?${common.toString()}&competitions=${competitionId}&withSeasons=true`;
  let seasonNum: number | undefined;
  try {
    const competitionPayload = await fetchJson(competitionUrl, {
      Origin: "https://www.365scores.com",
      Referer: "https://www.365scores.com/",
      "Accept-Language": "el-GR,el;q=0.9,en;q=0.8",
    }, 20000);
    seasonNum = find365SeasonNum(competitionPayload);
  } catch (error) {
    console.warn("365Scores competition metadata unavailable; using current season fallback:", error);
  }
  // 2026-27 is season 26 in 365Scores' season numbering.
  seasonNum ??= SEASON_START % 100;

  const standingsParams = new URLSearchParams(common);
  standingsParams.set("competitions", String(competitionId));
  standingsParams.set("live", "false");
  standingsParams.set("isPreview", "true");
  standingsParams.set("stageNum", "1");
  standingsParams.set("seasonNum", String(seasonNum));
  const url = `${base}/standings/?${standingsParams.toString()}`;
  const payload = await fetchJson(url, {
    Origin: "https://www.365scores.com",
    Referer: "https://www.365scores.com/",
    "Accept-Language": "el-GR,el;q=0.9,en;q=0.8",
  }, 25000);

  const rows = find365StandingsRows(payload);
  const standings: StandingRow[] = rows.map((row: any, index: number) => {
    const competitor = row?.competitor ?? row?.team ?? row?.entity ?? {};
    const played = pick(row, ["gamesPlayed", "played", "matches", "games"]);
    const wins = pick(row, ["gamesWon", "wins", "won"]);
    const draws = pick(row, ["gamesEven", "draws", "ties"]);
    const losses = pick(row, ["gamesLost", "losses", "lost"]);
    const pointsFor = pick(row, ["pointsFor", "scoreFor", "scoresFor", "basketPointsFor"]);
    const pointsAgainst = pick(row, ["pointsAgainst", "scoreAgainst", "scoresAgainst", "basketPointsAgainst"]);
    const difference = Number.isFinite(Number(pointsFor)) && Number.isFinite(Number(pointsAgainst))
      ? String(Number(pointsFor) - Number(pointsAgainst))
      : String(pick(row, ["ratio", "difference", "pointDifference"]) ?? "");
    const logo = pick(competitor, ["logoUrl", "imageUrl", "logo", "image"]);
    return {
      position: String(pick(row, ["position", "rank", "place", "ranking"]) ?? index + 1),
      team: String(pick(competitor, ["name", "shortName", "displayName"]) ?? pick(row, ["competitorName", "teamName", "name"]) ?? ""),
      points: String(pick(row, ["points", "tablePoints", "standingPoints"]) ?? ""),
      played: played == null ? "" : String(played),
      wins: wins == null ? "" : String(wins),
      draws: draws == null ? "" : String(draws),
      losses: losses == null ? "" : String(losses),
      pointsFor: pointsFor == null ? "" : String(pointsFor),
      pointsAgainst: pointsAgainst == null ? "" : String(pointsAgainst),
      difference,
      teamCode: String(pick(competitor, ["id", "shortCode", "code"]) ?? ""),
      logoUrl: typeof logo === "string" && /^https:\/\//.test(logo) ? logo : null,
    };
  }).filter((row) => row.team && row.position);

  const olympiacos = standings.some((row) => normalize(row.team).includes("olympiacos"));
  if (standings.length !== 20 || !olympiacos) {
    throw new Error(`Ελλιπής βαθμολογία 365Scores EuroLeague: ${standings.length}/20 ομάδες. Ολυμπιακός: ${olympiacos ? "ΝΑΙ" : "ΟΧΙ"}. Season: ${seasonNum}.`);
  }

  return {
    name: "EuroLeague",
    sport: "basketball",
    season: `${SEASON_START}-${SEASON_END}`,
    source: "https://www.365scores.com/basketball/league/euroleague-569/standings",
    sourceApi: url,
    seasonNum,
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
