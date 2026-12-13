import { useEffect, useMemo, useState } from "react";
import {
  Home, CircleDot, CalendarDays, Trophy, History, Newspaper,
  ChartNoAxesColumn, Search, UserCircle,
  ChevronRight, Clock, ArrowUpRight, Basketball,
  CheckCircle2, Menu, X, Flame, Tv, RefreshCw
} from "lucide-react";
import "./App.css";
import "./competition-logos.css";
import { supabase } from "./lib/supabase";

type Sport = "Όλοι" | "Ποδόσφαιρο" | "Μπάσκετ";

type ApiMatch = {
  game_id: string;
  league?: string;
  sport?: string;
  date: string;
  start_time?: string | null;
  status?: string | null;
  status_detail?: string | null;
  period?: string | null;
  clock?: string | null;
  home_team?: {
    name?: string;
  };
  away_team?: {
    name?: string;
  };
  home_score?: number | null;
  away_score?: number | null;
};

type SportScoreMatch = {
  home?: string;
  away?: string;
  home_logo?: string | null;
  away_logo?: string | null;
  home_score?: number | string | null;
  away_score?: number | string | null;
  status?: string | null;
  status_text?: string | null;
  period?: string | null;
  clock?: string | null;
  time?: string | null;
  competition?: string | null;
  url?: string | null;
};

type SportScoreResponse = {
  success?: boolean;
  matches?: SportScoreMatch[];
};

type FlashscoreMatch = {
  id: string;
  time: string;
  home: string;
  away: string;
  home_score: number | null;
  away_score: number | null;
  status: string;
  status_detail?: string | null;
  period?: string | null;
  clock?: string | null;
  competition: string;
  home_logo?: string | null;
  away_logo?: string | null;
  periods?: Array<{ period: string; home: number | null; away: number | null }>;
  url?: string;
};

type FlashscoreResponse = {
  success: boolean;
  source: string;
  matches: FlashscoreMatch[];
  error?: string;
};

type DisplayMatch = {
  id: string;
  day: string;
  date: string;
  competition: string;
  home: string;
  away: string;
  time: string;
  sport: "Ποδόσφαιρο" | "Μπάσκετ";
  icon: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
  timestamp: number;
  status: string;
  statusDetail?: string | null;
  period?: string | null;
  clock?: string | null;
  homeScore: number | null;
  awayScore: number | null;
  periods?: Array<{ period: string; home: number | null; away: number | null }>;
  sourceUrl?: string;
};

type StandingsRow = {
  position: number;
  team: string;
  played: number | null;
  points: number | null;
  wins: number | null;
  draws: number | null;
  losses: number | null;
  difference: string | number | null;
  logoUrl?: string | null;
  teamCode?: string;
};

type CompetitionStandings = {
  name: string;
  season: string;
  totalTeams: number;
  standings: StandingsRow[];
};

type StandingsResponse = {
  success: boolean;
  updatedAt?: string;
  competitions: {
    football?: { success: boolean; data?: CompetitionStandings; error?: string };
    uefa?: { success: boolean; data?: CompetitionStandings; error?: string };
    // Backward compatibility with an earlier Edge Function response key.
    europaLeague?: { success: boolean; data?: CompetitionStandings; error?: string };
    gbl?: { success: boolean; data?: CompetitionStandings; error?: string };
    euroleague?: { success: boolean; data?: CompetitionStandings; error?: string };
  };
};

type TvBroadcast = {
  id?: string | number; title?: string; scheduleDate?: string; description?: string;
  channel?: { name?: string }; tags?: Array<{ name?: string; displayName?: string }>;
  isLive?: boolean; timeView?: string; dateView?: string;
};
type TvBroadcastResponse = { success?: boolean; source?: string; date?: string; data?: TvBroadcast[]; error?: string };

type NewsItem = {
  id: string;
  title: string;
  description: string;
  date: string;
  source: string;
  category: string;
  tag: string;
  image: string | null;
  link: string;
};

function formatNewsDate(value: string): string {
  if (!value) return "Η ημερομηνία δεν είναι διαθέσιμη";
  const localDate = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const parsed = localDate
    ? new Date(Number(localDate[3]), Number(localDate[2]) - 1, Number(localDate[1]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("el-GR", {
    day: "2-digit", month: "short",
    ...(localDate ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(parsed);
}

function getNewsTagClass(tag: string): string {
  if (tag === "ΕΠΙΣΗΜΟ") return "green";
  if (tag === "ΜΕΤΑΓΡΑΦΙΚΑ") return "red";
  if (tag === "ΜΠΑΣΚΕΤ") return "blue";
  return "red";
}

const navItems = [
  { name: "Αρχική", icon: Home },
  { name: "Ποδόσφαιρο", icon: CircleDot },
  { name: "Μπάσκετ", icon: Basketball },
  { name: "Πρόγραμμα", icon: CalendarDays },
  { name: "Αποτελέσματα", icon: Trophy },
  { name: "Βαθμολογίες", icon: ChartNoAxesColumn },
  { name: "Ιστορικό", icon: History },
  { name: "Νέα & Μεταγραφές", icon: Newspaper },
  { name: "Τηλεοπτικό Πρόγραμμα", icon: Tv },
];

const localTeamBadges: Record<string, string> = {
  "aek athens": "aek-athens.png",
  "iraklis 1908": "iraklis-1908.png",
  "kalamata": "kalamata.png",
  "kifisia": "kifisia.png",
  "kifisia fc": "kifisia.png",
  "ofi": "ofi.png",
  "of i": "ofi.png",
  "olympiacos": "olympiacos.png",
  "olympiakos": "olympiacos.png",
  "οlympiacos": "olympiacos.png",
  "ολυμπιακος": "olympiacos.png",
  "panathinaikos": "panathinaikos.png",
  "paok": "paok.png",
};

function normalizeTeamName(name: string) {
  return name
    .trim()
    .toLocaleLowerCase("el")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9α-ω]+/g, " ")
    .trim();
}

function isOlympiacosTeam(name: string | undefined) {
  const normalized = normalizeTeamName(name ?? "");
  return (
    normalized === "olympiacos" ||
    normalized === "olympiakos" ||
    normalized === "olympiacos fc" ||
    normalized === "olympiakos fc" ||
    normalized === "ολυμπιακος" ||
    normalized.includes("olympiacos") ||
    normalized.includes("olympiakos")
  );
}

// Οι ονομασίες της GBL προέρχονται συχνά στα ελληνικά από την πηγή
// βαθμολογίας. Τα εναλλακτικά ονόματα βοηθούν στην εύρεση του σωστού
// εμβλήματος στο TheSportsDB χωρίς να μπερδεύονται ποδόσφαιρο/μπάσκετ.
const basketballTeamSearchNames: Record<string, string[]> = {
  "ολυμπιακος": ["Olympiacos BC", "Olympiacos Piraeus BC", "Olympiacos"],
  "παναθηναικη aktor": ["Panathinaikos BC", "Panathinaikos Athens BC", "Panathinaikos"],
  "παναθηναικος": ["Panathinaikos BC", "Panathinaikos Athens BC"],
  "παοκ": ["PAOK BC", "PAOK Thessaloniki BC", "PAOK"],
  "αρης": ["Aris BC", "Aris Thessaloniki BC", "Aris"],
  "περιστερι betsson": ["Peristeri BC", "Peristeri Athens BC", "Peristeri"],
  "περιστερι": ["Peristeri BC", "Peristeri Athens BC"],
  "κολοσσος h hotels collection": ["Kolossos Rodou BC", "Kolossos Rhodes BC", "Kolossos"],
  "κολοσσος": ["Kolossos Rodou BC", "Kolossos Rhodes BC"],
  "ηρακλης": ["Iraklis BC", "Iraklis Thessaloniki BC", "Iraklis"],
  "καρδιτσα ιαπωνικη": ["Karditsa Iaponiki BC", "Karditsa BC", "Karditsa"],
  "καρδιτσα": ["Karditsa BC", "Karditsa"],
  "δοξα λευκαδας": ["Doxa Lefkadas BC", "Doxa Lefkada"],
  "αεκ": ["AEK Athens BC", "AEK BC", "AEK Athens"],
  "μυκονος betsson bc": ["Mykonos BC", "Mykonos Betsson BC", "Mykonos"],
  "μυκονος": ["Mykonos BC", "Mykonos"],
  "μαρουσι": ["Maroussi BC", "Maroussi Athens BC", "Maroussi"],
  "vikos φαλκονσ": ["Vikos Falcons BC", "Vikos Falcons"],
  "vikos φαρκονσ": ["Vikos Falcons BC", "Vikos Falcons"],
  "vikos falcons": ["Vikos Falcons BC", "Vikos Falcons"],
  "προμηθεας πατρας": ["Promitheas Patras BC", "Promitheas BC", "Promitheas"],
  "προμηθεας": ["Promitheas Patras BC", "Promitheas BC"],
};

const badgeRequests = new Map<string, Promise<string | null>>();

async function findRemoteTeamBadge(teamName: string, sport: "soccer" | "basketball"): Promise<string | null> {
  const key = `${sport}:${normalizeTeamName(teamName)}`;
  if (!normalizeTeamName(teamName)) return null;

  try {
    const cached = localStorage.getItem("olympiacos-team-badges");
    const cache = cached ? JSON.parse(cached) as Record<string, string> : {};
    if (cache[key]) return cache[key];
  } catch {
    // Continue with the live lookup if browser storage is unavailable.
  }

  if (badgeRequests.has(key)) return badgeRequests.get(key)!;

  const request = (async () => {
    try {
      const normalized = normalizeTeamName(teamName);
      const candidates = sport === "basketball"
        ? [teamName, ...(basketballTeamSearchNames[normalized] ?? [])]
        : [teamName];

      for (const candidate of [...new Set(candidates)]) {
        const response = await fetch(
          `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(candidate)}`
        );
        if (!response.ok) continue;

        const data = await response.json() as {
          teams?: Array<{ strSport?: string; strBadge?: string | null; strTeam?: string }>;
        };
        const matchingTeam = data.teams?.find((team) => {
          const teamSport = (team.strSport ?? "").trim().toLowerCase();
          return teamSport === sport && Boolean(team.strBadge);
        });
        const badge = matchingTeam?.strBadge ?? null;

        if (badge) {
          try {
            const cached = localStorage.getItem("olympiacos-team-badges");
            const cache = cached ? JSON.parse(cached) as Record<string, string> : {};
            cache[key] = badge;
            localStorage.setItem("olympiacos-team-badges", JSON.stringify(cache));
          } catch {
            // The badge still works even if it cannot be cached.
          }
          return badge;
        }
      }
      return null;
    } catch (error) {
      console.warn(`Δεν βρέθηκε σήμα για την ομάδα "${teamName}":`, error);
      return null;
    } finally {
      badgeRequests.delete(key);
    }
  })();

  badgeRequests.set(key, request);
  return request;
}

function TeamBadge({
  name,
  small = false,
  sport = "soccer",
  logoUrl,
}: {
  name: string;
  small?: boolean;
  sport?: "soccer" | "basketball";
  logoUrl?: string | null;
}) {
  const normalized = normalizeTeamName(name);
  const isOlympiacos = isOlympiacosTeam(name);
  const localFile = localTeamBadges[normalized];
  const localSlug = normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const localSource = isOlympiacos
    ? `/images/teams/olympiacos-${sport === "basketball" ? "basketball" : "football"}.png`
    : `/images/teams/${localFile ?? `${localSlug}.png`}`;
  const [source, setSource] = useState<string | null>(localSource);
  const [remoteChecked, setRemoteChecked] = useState(false);

  useEffect(() => {
    setSource(localSource);
    setRemoteChecked(false);
  }, [name, localSource]);

  async function handleImageError() {
    if (remoteChecked) {
      setSource(null);
      return;
    }
    setRemoteChecked(true);
    const remoteBadge = await findRemoteTeamBadge(name, sport);
    setSource(remoteBadge);
  }

  const preferredSource = logoUrl || source;

  return preferredSource ? (
    <img
      className={`team-badge ${small ? "small" : ""}`}
      src={preferredSource}
      alt={`Σήμα ${name}`}
      loading="lazy"
      onError={handleImageError}
    />
  ) : (
    <span className={`team-badge-fallback ${small ? "small" : ""}`} aria-label={name} title={name}>
      {sport === "basketball" ? "🏀" : "⚽"}
    </span>
  );
}

function getCompetitionName(league?: string) {
  const names: Record<string, string> = {
    sl: "Super League",
    super_league: "Super League",
    greeksuperleague: "Super League",
    "greek super league 1": "Super League",
    "greek super league": "Super League",
    "super league greece": "Super League",
    "uefa champions league": "Champions League",
    "champions league": "Champions League",
    "uefa europa league": "Europa League",
    "europa league": "Europa League",
    "uefa conference league": "Conference League",
    "conference league": "Conference League",
    "greek football cup": "Κύπελλο Ελλάδας",
    ucl: "Champions League",
    uel: "Europa League",
    uecl: "Conference League",
    greek_cup: "Κύπελλο Ελλάδας",
  };

  return names[league?.toLowerCase() ?? ""] ?? league ?? "Ποδόσφαιρο";
}

const competitionLogoSources: Record<string, string> = {
  "Κύπελλο Ελλάδας": "/images/competitions/greek-cup.png",
  "Super League": "/images/competitions/super-league-greece.png",
  EuroLeague: "/images/competitions/euroleague.png",
  GBL: "/images/competitions/gbl.png",
  // UEFA competition marks are served from Wikimedia Commons until local copies are added.
  "Champions League": "https://upload.wikimedia.org/wikipedia/commons/d/df/UEFA_Champions_League_Logo_Wordmark.svg",
  "Europa League": "/images/competitions/europa-league.png",
  "Conference League": "https://upload.wikimedia.org/wikipedia/commons/2/26/UEFA_Conference_League_logo_%282024_version%29.svg",
};

function CompetitionLogo({ competition }: { competition: string }) {
  const logoKey = competition.startsWith("UEFA ")
    ? competition.replace(/^UEFA\s+/, "")
    : competition;
  const source = competitionLogoSources[logoKey];
  if (!source) return <span className="competition-logo-fallback">🏆</span>;
  return (
    <img
      className={`competition-logo ${logoKey === "Europa League" ? "tall europa-league" : ""}`}
      src={source}
      alt={`Λογότυπο ${competition}`}
      loading="lazy"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  );
}


function formatMatch(match: ApiMatch): DisplayMatch {
  const dateValue = match.start_time || match.date;
  const parsedDate = new Date(dateValue);

  const dateFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens",
    day: "2-digit",
    month: "2-digit",
  });

  const dayFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens",
    weekday: "short",
  });

  const timeFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return {
    id: match.game_id,
    day: dayFormatter.format(parsedDate).replace(".", "").toUpperCase(),
    date: dateFormatter.format(parsedDate),
    competition: getCompetitionName(match.league),
    home: match.home_team?.name ?? "Άγνωστη ομάδα",
    away: match.away_team?.name ?? "Άγνωστη ομάδα",
    time: match.start_time ? timeFormatter.format(parsedDate) : "—",
    sport: "Ποδόσφαιρο",
    icon: "⚽",
    timestamp: parsedDate.getTime(),
    status: (match.status ?? "").toLowerCase(),
    statusDetail: match.status_detail ?? null,
    period: match.period ?? null,
    clock: match.clock ?? null,
    homeScore: match.home_score ?? null,
    awayScore: match.away_score ?? null,
  };
}

function getBasketballTeamName(name: string | undefined): string {
  const value = (name ?? "").trim();
  const normalized = value.toLowerCase();
  if (normalized.includes("olympiacos") || normalized.includes("olympiakos")) return "Ολυμπιακός";
  if (normalized.includes("panathinaikos")) return "Παναθηναϊκός";
  if (normalized.includes("partizan")) return "Partizan";
  if (normalized.includes("real madrid")) return "Real Madrid";
  if (normalized.includes("hapoel")) return "Hapoel Tel Aviv";
  if (normalized.includes("villeurbanne") || normalized.includes("lyon")) return "ASVEL";
  return value || "Άγνωστη ομάδα";
}

function parseBasketballScore(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatBasketballMatch(match: SportScoreMatch, index: number): DisplayMatch | null {
  if (!match.time || !match.home || !match.away) return null;
  const parsedDate = new Date(match.time);
  if (Number.isNaN(parsedDate.getTime())) return null;

  const dateFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", day: "2-digit", month: "2-digit",
  });
  const dayFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", weekday: "short",
  });
  const timeFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hour12: false,
  });

  const competitionValue = (match.competition ?? "").toLowerCase();
  const competition = competitionValue.includes("euroleague")
    ? "EuroLeague"
    : competitionValue.includes("basket") || competitionValue.includes("gbl")
      ? "GBL"
      : match.competition || "Μπάσκετ";

  return {
    id: `basketball-${match.time}-${index}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`,
    day: dayFormatter.format(parsedDate).replace(".", "").toUpperCase(),
    date: dateFormatter.format(parsedDate),
    competition,
    home: getBasketballTeamName(match.home),
    away: getBasketballTeamName(match.away),
    time: timeFormatter.format(parsedDate),
    sport: "Μπάσκετ",
    icon: "🏀",
    timestamp: parsedDate.getTime(),
    status: (match.status ?? match.status_text ?? "").toLowerCase(),
    statusDetail: match.status_text ?? null,
    period: match.period ?? null,
    clock: match.clock ?? null,
    homeScore: parseBasketballScore(match.home_score),
    awayScore: parseBasketballScore(match.away_score),
    homeLogo: match.home_logo ?? null,
    awayLogo: match.away_logo ?? null,
  };
}

function isLiveMatch(match: DisplayMatch): boolean {
  const status = `${match.status} ${match.statusDetail ?? ""}`.toLowerCase();
  return /live|in[_ -]?progress|playing|half[_ -]?time|1st half|2nd half|first half|second half|quarter|period|overtime|extra time|penalties|\\b1h\\b|\\b2h\\b|\\bht\\b|\\bq[1-4]\\b|\\bot\\b|κατά τη διάρκεια|σε εξέλιξη|ημίχρονο|παράταση/.test(status);
}

function getLiveStatusLabel(match: DisplayMatch): string {
  const detail = match.statusDetail?.trim();
  const period = match.period?.trim();
  const clock = match.clock?.trim();
  const status = detail || period || match.status;
  const time = clock ? ` ${clock}` : "";
  if (match.sport === "Μπάσκετ") {
    return `${status || "LIVE"}${time}`.trim();
  }
  return `${status || "LIVE"}${time}`.trim();
}

function isCompletedMatch(match: DisplayMatch, now: number): boolean {
  if (isLiveMatch(match)) return false;
  const status = `${match.status} ${match.statusDetail ?? ""}`.toLowerCase();
  return ["finished", "final", "completed", "full_time", "full time", "ended", "after penalties", "ολοκληρώθηκε"].some((value) =>
    status.includes(value)
  ) || (
    match.homeScore !== null &&
    match.awayScore !== null &&
    match.timestamp < now
  );
}

function MatchTeamBadge({
  name,
  logo,
  small = false,
}: {
  name: string;
  logo?: string | null;
  small?: boolean;
}) {
  if (logo) {
    return (
      <img
        className={`team-badge ${small ? "small" : ""}`}
        src={logo}
        alt={`Σήμα ${name}`}
        loading="lazy"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
    );
  }
  return <TeamBadge name={name} small={small} />;
}

type CupEvent = {
  idEvent: string;
  strTimestamp?: string | null;
  dateEvent?: string | null;
  strTime?: string | null;
  strTimeLocal?: string | null;
  strLeague?: string | null;
  strHomeTeam?: string | null;
  strAwayTeam?: string | null;
  intHomeScore?: string | number | null;
  intAwayScore?: string | number | null;
  intRound?: string | null;
  strStatus?: string | null;
};

type CupApiResponse = { events?: CupEvent[] | null };

function getTheSportsDbCompetitionName(league?: string | null) {
  const value = (league ?? "").toLowerCase();
  if (value.includes("europa league")) return "UEFA Europa League";
  if (value.includes("champions league")) return "UEFA Champions League";
  if (value.includes("conference league")) return "UEFA Conference League";
  return getCompetitionName(league ?? undefined);
}

function formatCupEvent(event: CupEvent): DisplayMatch | null {
  const rawTimestamp = event.strTimestamp ||
    (event.dateEvent ? `${event.dateEvent}T${event.strTime || "12:00:00"}` : "");
  if (!event.idEvent || !rawTimestamp) return null;

  // TheSportsDB strTimestamp is supplied as UTC; display it in Athens time.
  const parsedDate = new Date(rawTimestamp.endsWith("Z") ? rawTimestamp : `${rawTimestamp}Z`);
  if (Number.isNaN(parsedDate.getTime())) return null;

  const dateFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", day: "2-digit", month: "2-digit",
  });
  const dayFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", weekday: "short",
  });
  const timeFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hour12: false,
  });

  const homeScore = event.intHomeScore == null || event.intHomeScore === ""
    ? null : Number(event.intHomeScore);
  const awayScore = event.intAwayScore == null || event.intAwayScore === ""
    ? null : Number(event.intAwayScore);

  return {
    id: `tsdb-${event.idEvent}`,
    day: dayFormatter.format(parsedDate).replace(".", "").toUpperCase(),
    date: dateFormatter.format(parsedDate),
    competition: getTheSportsDbCompetitionName(event.strLeague),
    home: event.strHomeTeam || "Άγνωστη ομάδα",
    away: event.strAwayTeam || "Άγνωστη ομάδα",
    time: timeFormatter.format(parsedDate),
    sport: "Ποδόσφαιρο",
    icon: "🏆",
    timestamp: parsedDate.getTime(),
    status: (event.strStatus || "").toLowerCase(),
    homeScore: Number.isFinite(homeScore) ? homeScore : null,
    awayScore: Number.isFinite(awayScore) ? awayScore : null,
  };
}

type EspnScoreboardEvent = {
  id: string;
  date: string;
  competitions?: Array<{
    status?: { type?: { completed?: boolean; detail?: string } };
    competitors?: Array<{
      homeAway?: string;
      score?: string | number;
      team?: {
        displayName?: string;
        name?: string;
        logo?: string;
      };
    }>;
  }>;
  status?: { type?: { completed?: boolean; detail?: string } };
};

type EspnScoreboardResponse = { events?: EspnScoreboardEvent[] };

const espnEuropeanCompetitions = [
  { slug: "uefa.europa", name: "UEFA Europa League" },
  { slug: "uefa.champions", name: "UEFA Champions League" },
  { slug: "uefa.europa.conf", name: "UEFA Conference League" },
] as const;

function formatEspnOlympiacosEvent(
  event: EspnScoreboardEvent,
  competitionName: string,
): DisplayMatch | null {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const home = competitors.find((team) => team.homeAway === "home");
  const away = competitors.find((team) => team.homeAway === "away");
  if (!home || !away) return null;

  const homeName = home.team?.displayName || home.team?.name || "";
  const awayName = away.team?.displayName || away.team?.name || "";
  if (!isOlympiacosTeam(homeName) && !isOlympiacosTeam(awayName)) return null;

  const completed = competition?.status?.type?.completed ??
    event.status?.type?.completed ?? false;
  if (!completed || home.score == null || away.score == null || !event.date) return null;

  const parsedDate = new Date(event.date);
  const homeScore = Number(home.score);
  const awayScore = Number(away.score);
  if (
    Number.isNaN(parsedDate.getTime()) ||
    !Number.isFinite(homeScore) ||
    !Number.isFinite(awayScore)
  ) return null;

  const dateFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", day: "2-digit", month: "2-digit",
  });
  const dayFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", weekday: "short",
  });
  const timeFormatter = new Intl.DateTimeFormat("el-GR", {
    timeZone: "Europe/Athens", hour: "2-digit", minute: "2-digit", hour12: false,
  });

  return {
    id: `espn-${event.id}`,
    day: dayFormatter.format(parsedDate).replace(".", "").toUpperCase(),
    date: dateFormatter.format(parsedDate),
    competition: competitionName,
    home: homeName || "Άγνωστη ομάδα",
    away: awayName || "Άγνωστη ομάδα",
    time: timeFormatter.format(parsedDate),
    sport: "Ποδόσφαιρο",
    icon: "🏆",
    timestamp: parsedDate.getTime(),
    status: "completed",
    homeScore,
    awayScore,
    homeLogo: home.team?.logo ?? null,
    awayLogo: away.team?.logo ?? null,
  };
}

async function loadRecentOlympiacosEuropeanMatches(): Promise<DisplayMatch[]> {
  // ESPN scoreboard uses one calendar date per request. UEFA matchdays are
  // normally Tuesday, Wednesday and Thursday, so avoid unnecessary daily calls.
  const matchdayDates: string[] = [];
  for (let offset = 0; offset < 30; offset++) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - offset);
    if (![2, 3, 4].includes(date.getUTCDay())) continue;
    matchdayDates.push(date.toISOString().slice(0, 10).replace(/-/g, ""));
  }

  const requests = espnEuropeanCompetitions.flatMap(({ slug, name }) =>
    matchdayDates.map(async (date) => {
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${date}&limit=500`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`ESPN ${slug} ${date} HTTP ${response.status}`);
      const data = await response.json() as EspnScoreboardResponse;
      return (data.events ?? [])
        .map((event) => formatEspnOlympiacosEvent(event, name))
        .filter((match): match is DisplayMatch => match !== null);
    })
  );

  const responses = await Promise.allSettled(requests);
  const matches = new Map<string, DisplayMatch>();
  for (const result of responses) {
    if (result.status !== "fulfilled") {
      // A missing scoreboard day/competition must not block other results.
      console.warn("Δεν φορτώθηκε μία ημερήσια βαθμολογία UEFA από το ESPN:", result.reason);
      continue;
    }
    for (const match of result.value) matches.set(match.id, match);
  }
  return Array.from(matches.values());
}

async function loadAdditionalOlympiacosMatches(): Promise<DisplayMatch[]> {
  const baseUrl = "https://www.thesportsdb.com/api/v1/json/123";
  const endpoints = [
    // Κύπελλο Ελλάδας: αγώνες συγκεκριμένων γύρων και προηγούμενα/επόμενα.
    `${baseUrl}/eventsround.php?id=5830&r=5&s=2026-2027`,
    `${baseUrl}/eventsround.php?id=5830&r=16&s=2026-2027`,
    `${baseUrl}/eventspastleague.php?id=5830`,
    `${baseUrl}/eventsnextleague.php?id=5830`,
    // Ολυμπιακός: ο επόμενος αγώνας ανεξαρτήτως διοργάνωσης
    // (π.χ. UEFA Europa League, Champions League ή Conference League).
    `${baseUrl}/eventsnext.php?id=133754`,
  ];

  const responses = await Promise.allSettled(
    endpoints.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`TheSportsDB HTTP ${response.status}`);
      return await response.json() as CupApiResponse;
    })
  );

  const events = new Map<string, CupEvent>();
  for (const result of responses) {
    if (result.status !== "fulfilled") {
      console.warn("Δεν φορτώθηκε ένα μέρος των πρόσθετων αγώνων:", result.reason);
      continue;
    }
    for (const event of result.value.events ?? []) {
      if (event.idEvent) events.set(event.idEvent, event);
    }
  }

  const sportsDbMatches = Array.from(events.values())
    .map(formatCupEvent)
    .filter((match): match is DisplayMatch => match !== null)
    // Κρατάμε μόνο αγώνες στους οποίους συμμετέχει ο Ολυμπιακός.
    .filter((match) => isOlympiacosTeam(match.home) || isOlympiacosTeam(match.away));

  // TheSportsDB remains responsible for the Greek Cup and upcoming fixtures.
  // ESPN adds completed European matches from all three UEFA competitions.
  let espnMatches: DisplayMatch[] = [];
  try {
    espnMatches = await loadRecentOlympiacosEuropeanMatches();
  } catch (error) {
    console.warn("Δεν φορτώθηκαν τα ευρωπαϊκά αποτελέσματα ESPN:", error);
  }

  return [...sportsDbMatches, ...espnMatches];
}

function StandingsTable({
  title,
  data,
  loading,
  error,
  compact = false,
}: {
  title: string;
  data: CompetitionStandings | null;
  loading: boolean;
  error: string;
  compact?: boolean;
}) {
  const rows = compact ? (data?.standings ?? []).slice(0, 5) : (data?.standings ?? []);
  const isEuroLeague = data?.name === "EuroLeague";
  const badgeSport = data?.name === "EuroLeague" || data?.name === "GBL" || title.includes("GBL")
    ? "basketball"
    : "soccer";
  const columns = compact
    ? "24px minmax(0, 1fr) 30px 34px"
    : isEuroLeague
      ? "24px minmax(0, 1fr) 30px 30px 30px 38px"
      : "24px minmax(0, 1fr) 28px 30px 28px 28px 28px 36px";

  return (
    <div className={`panel ${compact ? "standings-panel" : ""}`}>
      <div className="panel-heading">
        <h2><Trophy /> {title}</h2>
        <span className="season-label">{data?.season ?? "2026–27"}</span>
      </div>
      {loading ? (
        <div className="section-status">Φόρτωση βαθμολογίας...</div>
      ) : error ? (
        <div className="section-status">Δεν ήταν δυνατή η φόρτωση: {error}</div>
      ) : !data || rows.length === 0 ? (
        <div className="section-status">Δεν υπάρχουν διαθέσιμα στοιχεία βαθμολογίας.</div>
      ) : (
        <div className="standings-table standings-table-fit">
          <div className="table-row table-header standings-grid" style={{ gridTemplateColumns: columns }}>
            <span>#</span><span>Ομάδα</span><span>Αγ.</span>
            {isEuroLeague ? (
              <><span>Ν.</span><span>Η.</span><span>Διαφ.</span></>
            ) : compact ? (
              <span>Β.</span>
            ) : (
              <><span>Β.</span><span>Ν.</span><span>Ι.</span><span>Η.</span><span>Διαφ.</span></>
            )}
          </div>
          {rows.map((row) => {
            const olympiacos = isOlympiacosTeam(row.team);
            return (
              <div
                className={`table-row standings-grid ${olympiacos ? "highlight-row" : ""}`}
                key={`${row.position}-${row.team}`}
                style={{ gridTemplateColumns: columns }}
              >
                <span>{row.position}</span>
                <span className="standings-team-cell">
                  <TeamBadge name={row.team} small sport={badgeSport} logoUrl={row.logoUrl} />
                  <strong title={row.team}>{row.team}</strong>
                </span>
                <span>{row.played ?? "—"}</span>
                {isEuroLeague ? (
                  <><span>{row.wins ?? "—"}</span><span>{row.losses ?? "—"}</span><span>{row.difference ?? "—"}</span></>
                ) : compact ? (
                  <span>{row.points ?? "—"}</span>
                ) : (
                  <><span>{row.points ?? "—"}</span><span>{row.wins ?? "—"}</span><span>{row.draws ?? "—"}</span><span>{row.losses ?? "—"}</span><span>{row.difference ?? "—"}</span></>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="panel-footer">
        {data ? `${data.totalTeams} ομάδες • Σεζόν ${data.season}` : "Τα στοιχεία παρέχονται από τις συνδεδεμένες πηγές βαθμολογιών."}
      </div>
    </div>
  );
}

function App() {
  const [activePage, setActivePage] = useState("Αρχική");
  const [sport, setSport] = useState<Sport>("Όλοι");
  const [sectionSportFilter, setSectionSportFilter] = useState<Sport>("Όλοι");
  const [historyFromDate, setHistoryFromDate] = useState("2026-07-01");
  const [historyToDate, setHistoryToDate] = useState("2027-06-30");
  const [search, setSearch] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  const [footballMatches, setFootballMatches] = useState<DisplayMatch[]>([]);
  const [basketballMatches, setBasketballMatches] = useState<DisplayMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [matchesError, setMatchesError] = useState("");
  const [basketballLoading, setBasketballLoading] = useState(true);
  const [basketballError, setBasketballError] = useState("");

  const [tvDate, setTvDate] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const [tvFilter, setTvFilter] = useState("Όλα");
  const [tvItems, setTvItems] = useState<TvBroadcast[]>([]);
  const [tvLoading, setTvLoading] = useState(false);
  const [tvError, setTvError] = useState("");
  const [tvUpdatedAt, setTvUpdatedAt] = useState<Date | null>(null);
  const [tvReload, setTvReload] = useState(0);

  const [newsItems, setNewsItems] = useState<NewsItem[]>([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [newsError, setNewsError] = useState("");
  const [standingsData, setStandingsData] = useState<StandingsResponse["competitions"]>({});
  const [standingsLoading, setStandingsLoading] = useState(true);
  const [standingsError, setStandingsError] = useState("");
  const [liveUpdatedAt, setLiveUpdatedAt] = useState<Date | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadStandings() {
      try {
        setStandingsLoading(true);
        setStandingsError("");

        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        let accessToken = sessionData.session?.access_token;
        if (!accessToken) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          if (!data.session) throw new Error("Δεν δημιουργήθηκε ανώνυμη συνεδρία.");
          accessToken = data.session.access_token;
        }

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        if (!supabaseUrl || !publishableKey) throw new Error("Λείπουν οι ρυθμίσεις Supabase.");

        const response = await fetch(`${supabaseUrl}/functions/v1/olympiacos-standings`, {
          method: "GET",
          headers: {
            apikey: publishableKey,
            Authorization: `Bearer ${accessToken}`,
          },
        });

        const result = await response.json() as StandingsResponse;
        if (!response.ok || !result.success || !result.competitions) {
          throw new Error((result as any).error || `HTTP error ${response.status}`);
        }

        // The current Edge Function returns "uefa". Older deployments used
        // "europaLeague", so accept both without breaking either response.
        const uefaCompetition = result.competitions.uefa ?? result.competitions.europaLeague;
        if (!cancelled) {
          setStandingsData({
            ...result.competitions,
            uefa: uefaCompetition,
          });
        }
      } catch (error) {
        console.error("[Olympiacos Hub] Standings loading error:", error);
        if (!cancelled) {
          setStandingsError(error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση των βαθμολογιών.");
        }
      } finally {
        if (!cancelled) setStandingsLoading(false);
      }
    }

    void loadStandings();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (activePage !== "Τηλεοπτικό Πρόγραμμα") return;
    let cancelled = false;
    async function loadTvProgram() {
      try {
        setTvLoading(true); setTvError("");
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        let accessToken = sessionData.session?.access_token;
        if (!accessToken) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          if (!data.session) throw new Error("Δεν δημιουργήθηκε ανώνυμη συνεδρία Supabase.");
          accessToken = data.session.access_token;
        }
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        if (!supabaseUrl || !publishableKey) throw new Error("Λείπουν οι ρυθμίσεις Supabase.");
        const response = await fetch(`${supabaseUrl}/functions/v1/sport24-tv-program?date=${encodeURIComponent(tvDate)}`, {
          method: "GET", headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` }
        });
        const result = await response.json() as TvBroadcastResponse;
        if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || `Αποτυχία φόρτωσης SPORT24 (HTTP ${response.status}).`);
        if (!cancelled) { setTvItems(result.data); setTvUpdatedAt(new Date()); }
      } catch (error) {
        if (!cancelled) { setTvError(error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση του τηλεοπτικού προγράμματος."); setTvItems([]); }
      } finally { if (!cancelled) setTvLoading(false); }
    }
    void loadTvProgram();
    return () => { cancelled = true; };
  }, [activePage, tvDate, tvReload]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadNews() {
      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, 20000);

      try {
        setNewsLoading(true);
        setNewsError("");

        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        let accessToken = sessionData.session?.access_token;

        if (!accessToken) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          if (!data.session) {
            throw new Error("Δεν δημιουργήθηκε ανώνυμη συνεδρία.");
          }
          accessToken = data.session.access_token;
        }

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

        if (!supabaseUrl || !publishableKey) {
          throw new Error("Λείπουν οι ρυθμίσεις Supabase.");
        }

        console.info("[Olympiacos Hub] Requesting news from Edge Function.");

        // Use the same direct GET request that previously returned all 28 news items.
        const response = await fetch(
          `${supabaseUrl}/functions/v1/olympiacos-news`,
          {
            method: "GET",
            headers: {
              apikey: publishableKey,
              Authorization: `Bearer ${accessToken}`,
            },
            signal: controller.signal,
          },
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || `HTTP error ${response.status}`,
          );
        }

        if (!Array.isArray(result.items)) {
          throw new Error(
            "Η απάντηση των ειδήσεων δεν έχει την αναμενόμενη μορφή.",
          );
        }

        if (!cancelled) {
          setNewsItems(result.items as NewsItem[]);
          console.info(
            `[Olympiacos Hub] Loaded ${result.items.length} news items.`,
          );
        }
      } catch (error) {
        console.error("[Olympiacos Hub] News loading error:", error);

        if (!cancelled) {
          setNewsError(
            error instanceof Error
              ? error.name === "AbortError"
                ? "Η φόρτωση ειδήσεων καθυστέρησε πάνω από 20 δευτερόλεπτα."
                : error.message
              : "Δεν ήταν δυνατή η φόρτωση των ειδήσεων.",
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!cancelled) setNewsLoading(false);
      }
    }

    void loadNews();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadFootballMatches() {
      try {
        setMatchesLoading(true);
        setMatchesError("");

        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        let accessToken = sessionData.session?.access_token;

        if (!accessToken) {
          const { data, error } =
            await supabase.auth.signInAnonymously();

          if (error) {
            throw error;
          }

          if (!data.session) {
            throw new Error("Δεν δημιουργήθηκε ανώνυμη συνεδρία.");
          }

          accessToken = data.session.access_token;
        }

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const publishableKey =
          import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

        if (!supabaseUrl || !publishableKey) {
          throw new Error("Λείπουν οι ρυθμίσεις Supabase.");
        }

        const url = new URL(
          `${supabaseUrl}/functions/v1/smart-endpoint`
        );

        url.searchParams.set("action", "matches");
        url.searchParams.set("team", "soccer-olympiacos");

        const response = await fetch(url.toString(), {
          method: "GET",
          headers: {
            apikey: publishableKey,
            Authorization: `Bearer ${accessToken}`,
          },
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || `HTTP error ${response.status}`
          );
        }

        if (!Array.isArray(result)) {
          throw new Error("Η απάντηση του API δεν έχει την αναμενόμενη μορφή.");
        }

        const superLeagueMatches = (result as ApiMatch[])
          .filter((match) => match.game_id && match.date)
          .map(formatMatch);

        // Κύπελλο και επόμενος ευρωπαϊκός/διεθνής αγώνας Ολυμπιακού
        // από το δωρεάν TheSportsDB v1.
        let additionalMatches: DisplayMatch[] = [];
        try {
          additionalMatches = await loadAdditionalOlympiacosMatches();
        } catch (additionalError) {
          console.warn("Δεν ήταν δυνατή η φόρτωση πρόσθετων αγώνων:", additionalError);
        }

        const allMatches = new Map<string, DisplayMatch>();
        for (const match of [...superLeagueMatches, ...additionalMatches]) {
          const duplicateKey = `${match.timestamp}|${normalizeTeamName(match.home)}|${normalizeTeamName(match.away)}`;
          allMatches.set(duplicateKey, match);
        }
        const formattedMatches = Array.from(allMatches.values())
          .sort((a, b) => a.timestamp - b.timestamp);

        if (!cancelled) {
          setFootballMatches(formattedMatches);
        }
      } catch (error) {
        console.error("Football matches error:", error);

        if (!cancelled) {
          setMatchesError(
            error instanceof Error
              ? error.message
              : "Δεν ήταν δυνατή η φόρτωση των αγώνων."
          );
        }
      } finally {
        if (!cancelled) {
          setMatchesLoading(false);
        }
      }
    }

    loadFootballMatches();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadBasketballMatches() {
      try {
        setBasketballLoading(true);
        setBasketballError("");

        // Flashscore is attempted first for the current EuroLeague window.
        // SportScore remains active as the historical/GBL fallback.
        let flashscoreMatches: DisplayMatch[] = [];
        try {
          const { data: authData } = await supabase.auth.getSession();
          if (!authData.session) {
            const { error: authError } = await supabase.auth.signInAnonymously();
            if (authError) throw authError;
          }
          const { data: flashscoreData, error: flashscoreError } = await supabase.functions.invoke<FlashscoreResponse>(
            "olympiacos-flashscore-basketball",
          );
          if (flashscoreError) throw flashscoreError;
          if (flashscoreData?.success && Array.isArray(flashscoreData.matches)) {
            flashscoreMatches = flashscoreData.matches
              .filter((match) => /olympiac|olympiak/i.test(match.home) || /olympiac|olympiak/i.test(match.away))
              .map((match, index): DisplayMatch | null => {
                const formatted = formatBasketballMatch({
                  home: match.home,
                  away: match.away,
                  home_score: match.home_score,
                  away_score: match.away_score,
                  status: match.status,
                  status_text: match.status_detail ?? match.status,
                  period: match.period ?? (match.periods?.length ? match.periods[match.periods.length - 1].period : null),
                  clock: match.clock,
                  time: match.time,
                  competition: match.competition,
                  home_logo: match.home_logo,
                  away_logo: match.away_logo,
                  url: match.url,
                }, index);
                return formatted ? {
                  ...formatted,
                  id: `flashscore-${match.id}`,
                  periods: match.periods,
                  sourceUrl: match.url,
                } : null;
              })
              .filter((match) => match !== null);
          } else if (flashscoreData?.error) {
            console.warn("[Olympiacos Hub] Flashscore feed unavailable:", flashscoreData.error);
          }
        } catch (flashscoreError) {
          console.warn("[Olympiacos Hub] Flashscore request failed; using SportScore:", flashscoreError);
        }

        const response = await fetch(
          "https://sportscore.com/api/widget/team/?sport=basketball&slug=olympiacos-piraeus-bc&limit=30",
          {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: controller.signal,
          },
        );

        if (!response.ok) throw new Error(`SportScore HTTP ${response.status}`);
        const result = await response.json() as SportScoreResponse;
        if (!Array.isArray(result.matches)) {
          if (flashscoreMatches.length) {
            if (!cancelled) setBasketballMatches(flashscoreMatches.sort((a, b) => a.timestamp - b.timestamp));
            return;
          }
          throw new Error("Η απάντηση του SportScore δεν έχει την αναμενόμενη μορφή.");
        }

        const sportScoreMatches = result.matches
          .map(formatBasketballMatch)
          .filter((match): match is DisplayMatch => match !== null);

        // Keep SportScore's longer history and GBL coverage, but let Flashscore
        // replace matching EuroLeague team fixtures/results in its date window.
        const flashscoreKeys = new Set(flashscoreMatches.map((match) =>
          `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`
        ));
        const retainedSportScore = sportScoreMatches.filter((match) => {
          const key = `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`;
          return !flashscoreKeys.has(key);
        });
        const merged = [...retainedSportScore, ...flashscoreMatches];
        const unique = new Map<string, DisplayMatch>();
        for (const match of merged) {
          const key = `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`;
          unique.set(key, match);
        }
        const formatted = Array.from(unique.values()).sort((a, b) => a.timestamp - b.timestamp);

        if (!cancelled) {
          setBasketballMatches(formatted);
          console.info(`[Olympiacos Hub] Loaded ${formatted.length} basketball matches (${flashscoreMatches.length} Flashscore).`);
        }
      } catch (error) {
        console.error("[Olympiacos Hub] Basketball loading error:", error);
        if (!cancelled) {
          setBasketballError(
            error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση των αγώνων μπάσκετ.",
          );
        }
      } finally {
        if (!cancelled) setBasketballLoading(false);
      }
    }

    void loadBasketballMatches();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // Refresh only the live feeds; the longer fixture/history requests stay on
  // their initial load so we do not repeatedly query historical endpoints.
  useEffect(() => {
    let cancelled = false;
    let refreshing = false;

    async function refreshLiveScores() {
      if (refreshing || document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        let accessToken = sessionData.session?.access_token;
        if (!accessToken) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          accessToken = data.session?.access_token;
        }

        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        if (!supabaseUrl || !publishableKey || !accessToken) return;

        const headers = {
          apikey: publishableKey,
          Authorization: `Bearer ${accessToken}`,
        };

        const footballUrl = new URL(`${supabaseUrl}/functions/v1/smart-endpoint`);
        footballUrl.searchParams.set("action", "matches");
        footballUrl.searchParams.set("team", "soccer-olympiacos");
        const [footballResponse, basketballResponse, sportScoreResponse] = await Promise.allSettled([
          fetch(footballUrl.toString(), { headers }),
          supabase.functions.invoke<FlashscoreResponse>("olympiacos-flashscore-basketball"),
          fetch("https://sportscore.com/api/widget/team/?sport=basketball&slug=olympiacos-piraeus-bc&limit=30", {
            method: "GET",
            headers: { Accept: "application/json" },
          }),
        ]);

        if (cancelled) return;

        if (footballResponse.status === "fulfilled" && footballResponse.value.ok) {
          const payload = await footballResponse.value.json();
          if (Array.isArray(payload)) {
            const fresh = (payload as ApiMatch[])
              .filter((match) => match.game_id && match.date)
              .map(formatMatch);
            if (fresh.length) {
              setFootballMatches((current) => {
                const updates = new Map(fresh.map((match) => [
                  `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`,
                  match,
                ]));
                return current.map((existing) => {
                  const key = `${Math.round(existing.timestamp / 60000)}-${normalizeTeamName(existing.home)}-${normalizeTeamName(existing.away)}`;
                  return updates.get(key) ?? existing;
                });
              });
            }
          }
        }

        if (basketballResponse.status === "fulfilled") {
          const result = basketballResponse.value.data;
          if (result?.success && Array.isArray(result.matches)) {
            const fresh = result.matches
              .filter((match) => /olympiac|olympiak/i.test(match.home) || /olympiac|olympiak/i.test(match.away))
              .map((match, index): DisplayMatch | null => {
                const formatted = formatBasketballMatch({
                  home: match.home,
                  away: match.away,
                  home_score: match.home_score,
                  away_score: match.away_score,
                  status: match.status,
                  status_text: match.status_detail ?? match.status,
                  period: match.period ?? (match.periods?.length ? match.periods[match.periods.length - 1].period : null),
                  clock: match.clock,
                  time: match.time,
                  competition: match.competition,
                  home_logo: match.home_logo,
                  away_logo: match.away_logo,
                }, index);
                return formatted ? {
                  ...formatted,
                  id: `flashscore-${match.id}`,
                  periods: match.periods,
                  sourceUrl: match.url,
                } : null;
              })
              .filter((match): match is DisplayMatch => match !== null);

            if (fresh.length) {
              setBasketballMatches((current) => {
                const updates = new Map(fresh.map((match) => [
                  `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`,
                  match,
                ]));
                return current.map((existing) => {
                  const key = `${Math.round(existing.timestamp / 60000)}-${normalizeTeamName(existing.home)}-${normalizeTeamName(existing.away)}`;
                  return updates.get(key) ?? existing;
                });
              });
            }
          }
        }

        // Refresh GBL and other Olympiacos basketball fixtures from SportScore.
        // Flashscore's Edge Function intentionally returns EuroLeague only.
        if (sportScoreResponse.status === "fulfilled" && sportScoreResponse.value.ok) {
          try {
            const sportScorePayload = await sportScoreResponse.value.json() as SportScoreResponse;
            if (Array.isArray(sportScorePayload.matches)) {
              const freshSportScore = sportScorePayload.matches
                .map(formatBasketballMatch)
                .filter((match): match is DisplayMatch => match !== null);

              if (freshSportScore.length) {
                setBasketballMatches((current) => {
                  const updates = new Map(freshSportScore.map((match) => [
                    `${Math.round(match.timestamp / 60000)}-${normalizeTeamName(match.home)}-${normalizeTeamName(match.away)}`,
                    match,
                  ]));
                  return current.map((existing) => {
                    const key = `${Math.round(existing.timestamp / 60000)}-${normalizeTeamName(existing.home)}-${normalizeTeamName(existing.away)}`;
                    return updates.get(key) ?? existing;
                  });
                });
              }
            }
          } catch (sportScoreError) {
            console.warn("[Olympiacos Hub] SportScore live refresh failed:", sportScoreError);
          }
        } else if (sportScoreResponse.status === "rejected") {
          console.warn("[Olympiacos Hub] SportScore live refresh request failed:", sportScoreResponse.reason);
        }

        if (!cancelled) setLiveUpdatedAt(new Date());
      } catch (error) {
        console.warn("[Olympiacos Hub] Live score refresh failed:", error);
      } finally {
        refreshing = false;
      }
    }

    const intervalId = window.setInterval(() => { void refreshLiveScores(); }, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void refreshLiveScores();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const now = Date.now();

  const upcomingFootballMatches = useMemo(
    () =>
      footballMatches.filter(
        (match) =>
          (match.timestamp >= now || isLiveMatch(match)) &&
          !isCompletedMatch(match, now)
      ),
    [footballMatches, now]
  );

  const completedFootballMatches = useMemo(
    () =>
      footballMatches
        .filter(
          (match) =>
            isCompletedMatch(match, now) &&
            match.homeScore !== null &&
            match.awayScore !== null &&
            (isOlympiacosTeam(match.home) || isOlympiacosTeam(match.away))
        )
        .sort((a, b) => b.timestamp - a.timestamp),
    [footballMatches, now]
  );

  const upcomingBasketballMatches = useMemo(
    () =>
      basketballMatches.filter(
        (match) => (match.timestamp >= now || isLiveMatch(match)) && !isCompletedMatch(match, now)
      ),
    [basketballMatches, now]
  );

  const completedBasketballMatches = useMemo(
    () =>
      basketballMatches
        .filter(
          (match) =>
            isCompletedMatch(match, now) &&
            match.homeScore !== null &&
            match.awayScore !== null
        )
        .sort((a, b) => b.timestamp - a.timestamp),
    [basketballMatches, now]
  );

  const allUpcomingMatches = useMemo(
    () => [...upcomingFootballMatches, ...upcomingBasketballMatches]
      .sort((a, b) => a.timestamp - b.timestamp),
    [upcomingFootballMatches, upcomingBasketballMatches]
  );

  const visibleMatches = useMemo(
    () =>
      allUpcomingMatches.filter(
        (match) => sport === "Όλοι" || sport === match.sport
      ),
    [allUpcomingMatches, sport]
  );

  const nextFootballMatch = upcomingFootballMatches[0];
  const lastFootballMatch = completedFootballMatches[0];
  const olympiacosWasHome = lastFootballMatch
    ? isOlympiacosTeam(lastFootballMatch.home)
    : true;
  const lastOpponent = lastFootballMatch
    ? olympiacosWasHome
      ? lastFootballMatch.away
      : lastFootballMatch.home
    : "Αντίπαλος";
  const olympiacosScore = lastFootballMatch
    ? olympiacosWasHome
      ? lastFootballMatch.homeScore
      : lastFootballMatch.awayScore
    : null;
  const opponentScore = lastFootballMatch
    ? olympiacosWasHome
      ? lastFootballMatch.awayScore
      : lastFootballMatch.homeScore
    : null;

  const lastBasketballMatch = completedBasketballMatches[0];
  const nextBasketballMatch = upcomingBasketballMatches[0];
  const basketballOlympiacosWasHome = lastBasketballMatch
    ? isOlympiacosTeam(lastBasketballMatch.home)
    : true;
  const lastBasketballOpponent = lastBasketballMatch
    ? basketballOlympiacosWasHome
      ? lastBasketballMatch.away
      : lastBasketballMatch.home
    : "Αντίπαλος";
  const basketballOlympiacosScore = lastBasketballMatch
    ? basketballOlympiacosWasHome
      ? lastBasketballMatch.homeScore
      : lastBasketballMatch.awayScore
    : null;
  const basketballOpponentScore = lastBasketballMatch
    ? basketballOlympiacosWasHome
      ? lastBasketballMatch.awayScore
      : lastBasketballMatch.homeScore
    : null;
  const nextBasketballOpponent = nextBasketballMatch
    ? isOlympiacosTeam(nextBasketballMatch.home)
      ? nextBasketballMatch.away
      : nextBasketballMatch.home
    : "Αντίπαλος";

  const allCompletedMatches = useMemo(
    () => [...completedFootballMatches, ...completedBasketballMatches]
      .sort((a, b) => b.timestamp - a.timestamp),
    [completedFootballMatches, completedBasketballMatches]
  );

  const historyMatches = useMemo(() => {
    const term = normalizeTeamName(search);
    const from = historyFromDate
      ? new Date(`${historyFromDate}T00:00:00`).getTime()
      : Number.NEGATIVE_INFINITY;
    const to = historyToDate
      ? new Date(`${historyToDate}T23:59:59.999`).getTime()
      : Number.POSITIVE_INFINITY;

    return allCompletedMatches.filter((match) => {
      const matchesSport =
        sectionSportFilter === "Όλοι" || match.sport === sectionSportFilter;
      const matchesDate = match.timestamp >= from && match.timestamp <= to;
      const matchesSearch =
        !term ||
        normalizeTeamName(match.home).includes(term) ||
        normalizeTeamName(match.away).includes(term) ||
        normalizeTeamName(match.competition).includes(term);
      return matchesSport && matchesDate && matchesSearch;
    });
  }, [allCompletedMatches, search, sectionSportFilter, historyFromDate, historyToDate]);

  const sectionMatches = useMemo(() => {
    if (activePage === "Πρόγραμμα") {
      return allUpcomingMatches.filter(
        (match) => sectionSportFilter === "Όλοι" || match.sport === sectionSportFilter
      );
    }
    if (activePage === "Αποτελέσματα") {
      return allCompletedMatches.filter(
        (match) => sectionSportFilter === "Όλοι" || match.sport === sectionSportFilter
      );
    }
    return [];
  }, [activePage, allUpcomingMatches, allCompletedMatches, sectionSportFilter]);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
        <div className="brand">
          <img className="brand-emblem" src="/images/teams/olympiacos-football.png" alt="Σήμα Ολυμπιακού" style={{ objectFit: "contain", padding: 2 }} />
          <div className="brand-name">
            <strong>OLYMPIACOS</strong>
            <span>HUB</span>
          </div>
          <button className="mobile-close" onClick={() => setMobileMenu(false)}><X /></button>
        </div>

        <nav className="navigation">
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`nav-item ${activePage === name ? "active" : ""}`}
              onClick={() => { setActivePage(name); setMobileMenu(false); }}
            >
              <Icon size={20} strokeWidth={2.2} />
              <span>{name}</span>
              {name === "Ποδόσφαιρο" || name === "Μπάσκετ" ? <ChevronRight className="nav-arrow" size={16} /> : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="stadium-decoration">🏟️</div>
          <span>ΜΙΑ ΖΩΗ ΘΡΥΛΟΣ</span>
        </div>
      </aside>

      {mobileMenu && <div className="mobile-overlay" onClick={() => setMobileMenu(false)} />}

      <main className="main-content">
        <header className="top-header">
          <button className="mobile-menu" onClick={() => setMobileMenu(true)}><Menu /></button>
          <div className="breadcrumb">OLYMPIACOS <span>/</span> {activePage.toUpperCase()}</div>
          <div className="header-actions">
            <button className="icon-button" aria-label="Προφίλ"><UserCircle size={23} /></button>
          </div>
        </header>

        <section className="hero">
          <div className="hero-content">
            <span className="hero-eyebrow"><Flame size={15} /> ΟΛΥΜΠΙΑΚΟΣ ΣΥΝΔΕΣΜΟΣ ΦΙΛΑΘΛΩΝ ΠΕΙΡΑΙΩΣ</span>
            <h1>Καλώς ήρθες στο <span>Olympiacos Hub!</span></h1>
            <p>Όλα τα νέα, οι αγώνες, τα αποτελέσματα και οι μεταγραφές του Ολυμπιακού, σε ένα μέρος.</p>
          </div>
          <div className="hero-watermark">OLYMPIACOS</div>
        </section>

        {activePage !== "Αρχική" && activePage !== "Νέα & Μεταγραφές" ? (
          <section className="section-page">
            <div className="section-page-heading">
              <div>
                <span className="section-eyebrow">OLYMPIACOS HUB</span>
                <h1>
                  {activePage === "Ποδόσφαιρο" ? "Ποδόσφαιρο" :
                   activePage === "Μπάσκετ" ? "Μπάσκετ" :
                   activePage === "Πρόγραμμα" ? "Πρόγραμμα αγώνων" :
                   activePage === "Αποτελέσματα" ? "Αποτελέσματα" :
                   activePage === "Ιστορικό" ? "Ιστορικό αγώνων" :
                   activePage === "Βαθμολογίες" ? "Βαθμολογίες" :
                   activePage === "Τηλεοπτικό Πρόγραμμα" ? "Τηλεοπτικό Πρόγραμμα" :
                   activePage}
                </h1>
                <p>
                  {activePage === "Ποδόσφαιρο" ? "Οι επόμενοι αγώνες και τα τελευταία αποτελέσματα της ποδοσφαιρικής ομάδας." :
                   activePage === "Μπάσκετ" ? "EuroLeague και GBL — πρόγραμμα και αποτελέσματα του Ολυμπιακού." :
                   activePage === "Πρόγραμμα" ? "Όλοι οι επερχόμενοι αγώνες ποδοσφαίρου και μπάσκετ σε χρονολογική σειρά." :
                   activePage === "Αποτελέσματα" ? "Τα πιο πρόσφατα ολοκληρωμένα παιχνίδια των δύο ομάδων." :
                   activePage === "Ιστορικό" ? "Αναζήτησε προηγούμενους αγώνες ανά αντίπαλο ή διοργάνωση." :
                   activePage === "Βαθμολογίες" ? "Βαθμολογίες Super League, ευρωπαϊκών διοργανώσεων UEFA, GBL και EuroLeague." :
                   activePage === "Τηλεοπτικό Πρόγραμμα" ? "Οι αθλητικές τηλεοπτικές μεταδόσεις της ημέρας από το SPORT24." :
                   "Οι ρυθμίσεις και οι ειδοποιήσεις του Olympiacos Hub."}
                </p>
              </div>
              <span className="section-page-mark">{activePage === "Μπάσκετ" ? "🏀" : activePage === "Ποδόσφαιρο" ? "⚽" : "🏟️"}</span>
            </div>

            {activePage === "Βαθμολογίες" ? (
              <div className="standings-page-grid">
                <StandingsTable
                  title="Stoiximan Super League"
                  data={standingsData.football?.data ?? null}
                  loading={standingsLoading}
                  error={standingsData.football?.error ?? standingsError}
                />
                <StandingsTable
                  title={standingsData.uefa?.data?.name ?? "Ευρωπαϊκή Διοργάνωση UEFA"}
                  data={standingsData.uefa?.data ?? null}
                  loading={standingsLoading}
                  error={standingsData.uefa?.error ?? standingsError}
                />
                <StandingsTable
                  title="Stoiximan GBL"
                  data={standingsData.gbl?.data ?? null}
                  loading={standingsLoading}
                  error={standingsData.gbl?.error ?? standingsError}
                />
                <StandingsTable
                  title="EuroLeague"
                  data={standingsData.euroleague?.data ?? null}
                  loading={standingsLoading}
                  error={standingsData.euroleague?.error ?? standingsError}
                />
              </div>
            ) : activePage === "Τηλεοπτικό Πρόγραμμα" ? (
          <section className="panel tv-program-panel" style={{ marginTop: 24 }}>
            <style>{`.tv-program-panel{overflow:hidden}.tv-program-controls{display:flex;flex-wrap:wrap;align-items:end;gap:10px;padding:14px 0 16px}.tv-date-control{display:flex;flex-direction:column;gap:6px;color:#aab3c0;font-size:11px;font-weight:700}.tv-date-control input{color:#f4f6fa;background:#20262e;border:1px solid #3a424e;border-radius:8px;padding:9px 10px;font:inherit}.tv-filter-tabs{display:flex;flex-wrap:wrap;gap:6px}.tv-filter-tabs button,.tv-refresh-button{border:1px solid #343d49;border-radius:8px;padding:9px 12px;background:#20262e;color:#dce2ea;font:inherit;font-size:11px;font-weight:700;cursor:pointer;transition:background .15s,border-color .15s}.tv-filter-tabs button:hover,.tv-refresh-button:hover{border-color:#657080;background:#29313b}.tv-filter-tabs button.selected{background:#c90027;border-color:#e4002b;color:white}.tv-refresh-button{display:inline-flex;align-items:center;gap:7px}.tv-refresh-button:disabled{opacity:.55;cursor:wait}.tv-broadcast-list{display:flex;flex-direction:column;border-top:1px solid #2a3038}.tv-broadcast-row{display:grid;grid-template-columns:66px minmax(0,1fr) minmax(125px,175px);gap:14px;padding:11px 12px;border-bottom:1px solid #2a3038;align-items:center;min-height:58px}.tv-broadcast-row:last-child{border-bottom:0}.tv-broadcast-time{color:#ff526b;font-size:14px;font-weight:900;font-variant-numeric:tabular-nums;white-space:nowrap;display:flex;flex-direction:column;gap:4px}.tv-broadcast-time strong{display:inline-flex;align-items:center;gap:4px;color:#fff;background:#c90027;border-radius:4px;padding:3px 6px;font-size:9px;letter-spacing:.04em;width:max-content}.tv-broadcast-details{min-width:0;display:flex;flex-direction:column;gap:4px}.tv-broadcast-title{color:#f4f6fa;font-size:13px;font-weight:800;line-height:1.3}.tv-broadcast-subtitle{display:flex;align-items:center;flex-wrap:wrap;gap:5px 9px;color:#9eabba;font-size:10px;line-height:1.35}.tv-broadcast-category{color:#c3ccd7}.tv-broadcast-description{margin-top:3px;color:#aeb8c5;font-size:10px;line-height:1.45}.tv-broadcast-description summary{width:max-content;max-width:100%;cursor:pointer;color:#8795a7;font-size:10px;list-style:none}.tv-broadcast-description summary::-webkit-details-marker{display:none}.tv-broadcast-description summary:before{content:'+';display:inline-block;margin-right:5px;color:#ff526b;font-weight:900}.tv-broadcast-description[open] summary:before{content:'−'}.tv-broadcast-description p{margin:5px 0 0;color:#aeb8c5}.tv-broadcast-channel{justify-self:end;max-width:175px;color:#f0f3f7;background:#252d37;border:1px solid #343e4a;border-radius:6px;padding:6px 9px;font-size:10px;font-weight:800;text-align:center;line-height:1.3}.tv-broadcast-row.olympiacos-broadcast{background:linear-gradient(90deg,rgba(201,0,39,.17),rgba(201,0,39,.055));border-left:3px solid #e4002b;padding-left:9px}.tv-broadcast-row.olympiacos-broadcast .tv-broadcast-title{color:#fff}.tv-broadcast-row.olympiacos-broadcast .tv-broadcast-channel{background:rgba(201,0,39,.18);border-color:rgba(228,0,43,.4)}.tv-error{color:#ff8798}@media(max-width:700px){.tv-program-controls{align-items:stretch;flex-direction:column}.tv-filter-tabs{gap:5px}.tv-filter-tabs button{padding:7px 9px}.tv-broadcast-row{grid-template-columns:54px minmax(0,1fr);gap:9px;padding:10px 6px}.tv-broadcast-channel{grid-column:2;justify-self:start;max-width:100%;padding:4px 7px}.tv-broadcast-title{font-size:12px}.tv-broadcast-row.olympiacos-broadcast{padding-left:5px}}`}</style>
            <div className="panel-heading tv-program-heading">
              <h2><Tv /> Τηλεοπτικό Πρόγραμμα SPORT24</h2>
              <span className="season-label">{tvLoading ? "Ενημέρωση..." : `${tvItems.length} μεταδόσεις`}</span>
            </div>
            <div className="tv-program-controls">
              <label className="tv-date-control"><span>Ημερομηνία</span><input type="date" value={tvDate} onChange={(event) => setTvDate(event.target.value)} /></label>
              <div className="tv-filter-tabs">
                {["Όλα", "Ποδόσφαιρο", "Μπάσκετ", "Βόλεϊ", "Τένις", "Λοιπά"].map((item) => <button type="button" key={item} className={tvFilter === item ? "selected" : ""} onClick={() => setTvFilter(item)}>{item}</button>)}
              </div>
              <button type="button" className="tv-refresh-button" onClick={() => setTvReload((value) => value + 1)} disabled={tvLoading}><RefreshCw size={15} /> Ανανέωση</button>
            </div>
            {tvLoading && <div className="section-status">Φόρτωση τηλεοπτικού προγράμματος από το SPORT24...</div>}
            {!tvLoading && tvError && <div className="section-status tv-error">{tvError}</div>}
            {!tvLoading && !tvError && (() => {
              const filtered = tvItems.filter((item) => {
                if (tvFilter === "Όλα") return true;
                const tagText = (item.tags ?? []).map((tag) => `${tag.name ?? ""} ${tag.displayName ?? ""}`).join(" ").toLowerCase();
                if (tvFilter === "Λοιπά") return !/football|soccer|ποδόσφαιρο|basket|μπασκετ|volley|βόλεϊ|tennis|τένις/.test(tagText);
                const terms: Record<string, string> = { "Ποδόσφαιρο": "football soccer ποδόσφαιρο", "Μπάσκετ": "basket basketball μπάσκετ", "Βόλεϊ": "volley volleyball βόλεϊ", "Τένις": "tennis τένις" };
                return terms[tvFilter].split(" ").some((term) => tagText.includes(term));
              }).sort((a, b) => (a.scheduleDate ?? "").localeCompare(b.scheduleDate ?? ""));
              return filtered.length ? <div className="tv-broadcast-list">{filtered.map((item, index) => {
                const competition = (item.tags ?? []).map((tag) => tag.displayName || tag.name).filter(Boolean).join(" • ");
                const time = item.timeView || (item.scheduleDate ? new Date(item.scheduleDate).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" }) : "—");
                const olympiacos = /ολυμπιακ|olympiac/i.test(item.title ?? "");
                return <article className={`tv-broadcast-row ${olympiacos ? "olympiacos-broadcast" : ""}`} key={item.id ?? `${item.title}-${index}`}>
                  <div className="tv-broadcast-time">{time}{item.isLive && <strong>● LIVE</strong>}</div>
                  <div className="tv-broadcast-details">
                    <strong className="tv-broadcast-title">{item.title || "Αθλητική μετάδοση"}</strong>
                    {competition && <div className="tv-broadcast-subtitle"><span className="tv-broadcast-category">{competition}</span></div>}
                    {item.description && <details className="tv-broadcast-description"><summary>Περισσότερες πληροφορίες</summary><p>{item.description}</p></details>}
                  </div>
                  {item.channel?.name ? <span className="tv-broadcast-channel">{item.channel.name}</span> : <span />}
                </article>;
              })}</div> : <div className="section-status">Δεν βρέθηκαν μεταδόσεις για τα συγκεκριμένα φίλτρα.</div>;
            })()}
            <div className="panel-footer">Πηγή: SPORT24 • {tvUpdatedAt ? `Τελευταία ενημέρωση ${tvUpdatedAt.toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : "Οι ώρες εμφανίζονται όπως παρέχονται από την πηγή."}</div>
          </section>
            ) : (
              <>
                {(activePage === "Πρόγραμμα" || activePage === "Αποτελέσματα" || activePage === "Ιστορικό") && (
                  <div className="panel section-filter-panel">
                    <div className="sport-filter-tabs" role="group" aria-label="Φίλτρο αθλήματος">
                      {(["Όλοι", "Ποδόσφαιρο", "Μπάσκετ"] as Sport[]).map((item) => (
                        <button
                          key={item}
                          type="button"
                          className={sectionSportFilter === item ? "selected" : ""}
                          onClick={() => setSectionSportFilter(item)}
                        >
                          {item === "Όλοι" ? "Όλα" : item === "Ποδόσφαιρο" ? "⚽ Ποδόσφαιρο" : "🏀 Μπάσκετ"}
                        </button>
                      ))}
                    </div>
                    {activePage === "Ιστορικό" && (
                      <>
                        <label className="search-field history-filter-search">
                          <Search size={16} />
                          <input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Αναζήτηση ομάδας ή διοργάνωσης..."
                          />
                        </label>
                        <div className="history-date-filters">
                          <label>
                            <span>Από</span>
                            <input type="date" value={historyFromDate} onChange={(event) => setHistoryFromDate(event.target.value)} />
                          </label>
                          <label>
                            <span>Έως</span>
                            <input type="date" value={historyToDate} onChange={(event) => setHistoryToDate(event.target.value)} />
                          </label>
                        </div>
                        <span className="season-label">{historyMatches.length} αποτελέσματα • Σεζόν 2026–27</span>
                      </>
                    )}
                    {activePage !== "Ιστορικό" && (
                      <span className="season-label">
                        {sectionSportFilter === "Όλοι"
                          ? `${activePage === "Πρόγραμμα" ? allUpcomingMatches.length : allCompletedMatches.length} αγώνες`
                          : `${sectionMatches.length} αγώνες`}
                      </span>
                    )}
                  </div>
                )}

                <div className="panel section-matches-panel">
                  <div className="panel-heading">
                    <h2>
                      {activePage === "Αποτελέσματα" || activePage === "Ιστορικό"
                        ? <><Trophy /> Ολοκληρωμένοι αγώνες</>
                        : <><CalendarDays /> {activePage === "Μπάσκετ" ? "Αγώνες μπάσκετ" : activePage === "Ποδόσφαιρο" ? "Αγώνες ποδοσφαίρου" : "Όλοι οι επερχόμενοι αγώνες"}</>}
                    </h2>
                    <span className="season-label">
                      {activePage === "Μπάσκετ" ? `${basketballMatches.length} αγώνες • Flashscore / SportScore` :
                       activePage === "Ποδόσφαιρο" ? `${footballMatches.length} αγώνες` :
                       activePage === "Πρόγραμμα" ? `${sectionMatches.length} αγώνες` :
                       activePage === "Αποτελέσματα" ? `${sectionMatches.length} αποτελέσματα` :
                       `${historyMatches.length} αποτελέσματα`}
                    </span>
                  </div>

                  {(
                    activePage === "Ποδόσφαιρο" ? matchesLoading :
                    activePage === "Μπάσκετ" ? basketballLoading :
                    activePage === "Πρόγραμμα" ? (matchesLoading || basketballLoading) :
                    activePage === "Αποτελέσματα" || activePage === "Ιστορικό" ? (matchesLoading || basketballLoading) :
                    false
                  ) && <div className="section-status">Φόρτωση αγώνων...</div>}

                  {(() => {
                    const pageMatches =
                      activePage === "Ποδόσφαιρο" ? [...upcomingFootballMatches, ...completedFootballMatches] :
                      activePage === "Μπάσκετ" ? [...upcomingBasketballMatches, ...completedBasketballMatches] :
                      activePage === "Πρόγραμμα" || activePage === "Αποτελέσματα" ? sectionMatches :
                      activePage === "Ιστορικό" ? historyMatches :
                      allCompletedMatches;
                    const sortedMatches = activePage === "Ποδόσφαιρο" || activePage === "Μπάσκετ"
                      ? [...pageMatches].sort((a, b) => {
                          const aUpcoming = !isCompletedMatch(a, now);
                          const bUpcoming = !isCompletedMatch(b, now);
                          if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
                          return aUpcoming ? a.timestamp - b.timestamp : b.timestamp - a.timestamp;
                        })
                      : pageMatches;

                    return sortedMatches.length > 0 ? (
                      <div className="section-match-list">
                        {sortedMatches.map((match) => {
                          const completed = isCompletedMatch(match, now);
                          return (
                            <div className="section-match-row" key={match.id}>
                              <div className="section-match-date">
                                <strong>{match.day}</strong>
                                <span>{match.date}</span>
                                <small>{match.time}</small>
                              </div>
                              <div className="section-match-competition">
                                <CompetitionLogo competition={match.competition} />
                                <span>{match.competition}</span>
                                <small>{match.sport === "Μπάσκετ" ? "🏀 Μπάσκετ" : "⚽ Ποδόσφαιρο"}</small>
                              </div>
                              <div className="section-match-teams">
                                <div className="section-match-team">
                                  <MatchTeamBadge name={match.home} logo={match.homeLogo} small />
                                  <strong>{match.home}</strong>
                                </div>
                                <b className="section-match-score">
                                  {(isLiveMatch(match) || completed) && match.homeScore !== null && match.awayScore !== null
                                    ? `${match.homeScore} : ${match.awayScore}`
                                    : "—"}
                                </b>
                                <div className="section-match-team">
                                  <MatchTeamBadge name={match.away} logo={match.awayLogo} small />
                                  <strong>{match.away}</strong>
                                </div>
                              </div>
                              <span
                                className={`section-match-status ${isLiveMatch(match) ? "live" : completed ? "completed" : "upcoming"}`}
                                style={isLiveMatch(match) ? { color: "#ff334f", fontWeight: 800 } : undefined}
                              >
                                {isLiveMatch(match) ? `● LIVE ${getLiveStatusLabel(match)}` : completed ? "Ολοκληρώθηκε" : "Προσεχώς"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="section-status">
                        {activePage === "Μπάσκετ" && basketballError
                          ? `Δεν ήταν δυνατή η φόρτωση μπάσκετ: ${basketballError}`
                          : activePage === "Ποδόσφαιρο" && matchesError
                            ? `Δεν ήταν δυνατή η φόρτωση ποδοσφαίρου: ${matchesError}`
                            : "Δεν βρέθηκαν αγώνες για τα συγκεκριμένα κριτήρια."}
                      </div>
                    );
                  })()}
                  <div className="panel-footer">
                    {activePage === "Μπάσκετ" ? "Δεδομένα αγώνων: Flashscore (EuroLeague) και SportScore (ιστορικό / GBL)" :
                     activePage === "Ποδόσφαιρο" ? "Δεδομένα αγώνων: διαθέσιμες πηγές ποδοσφαίρου" :
                     activePage === "Πρόγραμμα" || activePage === "Αποτελέσματα" || activePage === "Ιστορικό"
                       ? "Χρησιμοποίησε τα φίλτρα αθλήματος για ξεχωριστή προβολή ποδοσφαίρου και μπάσκετ. Η διαθεσιμότητα παλαιότερων αγώνων εξαρτάται από την πηγή δεδομένων."
                       : "Οι ώρες εμφανίζονται στην τοπική ώρα Ελλάδας."}
                  </div>
                </div>
              </>
            )}
          </section>
        ) : activePage === "Νέα & Μεταγραφές" ? (
          <section className="panel news-panel" style={{ marginTop: 24 }}>
            <div className="panel-heading">
              <h2><Newspaper /> Νέα & Μεταγραφές</h2>
              <span className="season-label">{newsLoading ? "Ενημέρωση..." : `${newsItems.length} ειδήσεις`}</span>
            </div>
            <div className="news-list">
              {newsLoading && <div className="fixture-row"><span>Φόρτωση πραγματικών ειδήσεων...</span></div>}
              {!newsLoading && newsError && <div className="fixture-row"><span>Δεν ήταν δυνατή η φόρτωση: {newsError}</span></div>}
              {!newsLoading && !newsError && newsItems.length === 0 && <div className="fixture-row"><span>Δεν βρέθηκαν διαθέσιμες ειδήσεις.</span></div>}
              {newsItems.map((item) => (
                <a className="news-row" key={item.id} href={item.link} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }} aria-label={`Άνοιγμα είδησης: ${item.title}`}>
                  {item.image && item.image !== item.link ? (
                    <img className="news-image" src={item.image} alt="" loading="lazy" />
                  ) : (
                    <div className="news-image news-image-fallback">{item.category === "Μπάσκετ" ? "🏀" : item.category === "Επίσημα" ? "🏟️" : "⚽"}</div>
                  )}
                  <div className="news-details">
                    <strong>{item.title}</strong>
                    {item.description && <p>{item.description}</p>}
                    <div className="news-meta"><span className={`news-tag ${getNewsTagClass(item.tag)}`}>{item.tag}</span><small>{item.source} • {formatNewsDate(item.date)}</small></div>
                  </div>
                  <ArrowUpRight size={16} />
                </a>
              ))}
            </div>
            <div className="panel-footer">{newsError ? "Έλεγχος σύνδεσης ειδήσεων" : "Πηγές: Olympiacos.org • Athletiko • Onsports"}</div>
          </section>
        ) : (
          <>
        <section className="score-grid">
          <div className="score-card football-card">
            <div className="card-heading"><CircleDot size={22} /> ΠΟΔΟΣΦΑΙΡΟ</div>
            <div className="score-content">
              <div className="last-match">
                <span className="muted-label">ΤΕΛΕΥΤΑΙΟΣ ΑΓΩΝΑΣ</span>
                <div className="teams-score">
                  <div className="team">
                    <TeamBadge name="Olympiacos" />
                    <strong>Ολυμπιακός</strong>
                  </div>
                  <div className="score-number">
                    {lastFootballMatch
                      ? `${olympiacosScore} : ${opponentScore}`
                      : "— : —"}
                  </div>
                  <div className="team">
                    <TeamBadge name={lastOpponent} />
                    <strong>{lastOpponent}</strong>
                  </div>
                </div>
                <span className="score-note">
                  {lastFootballMatch
                    ? lastFootballMatch.competition
                    : matchesLoading
                      ? "Φόρτωση αγώνων..."
                      : "Δεν βρέθηκε πρόσφατο αποτέλεσμα"}
                </span>
              </div>

              <div className="next-match">
                <span className="muted-label">ΕΠΟΜΕΝΟΣ ΑΓΩΝΑΣ</span>
                <div className="next-match-info">
                  <TeamBadge name={nextFootballMatch ? (nextFootballMatch.home === "Ολυμπιακός" ? nextFootballMatch.away : nextFootballMatch.home) : "Αντίπαλος"} />
                  <div>
                    <strong>
                      {nextFootballMatch
                        ? nextFootballMatch.home === "Ολυμπιακός"
                          ? nextFootballMatch.away
                          : nextFootballMatch.home
                        : "Αντίπαλος"}
                    </strong>
                    <small><CalendarDays size={13} /> {nextFootballMatch ? `${nextFootballMatch.day} ${nextFootballMatch.date} • ${nextFootballMatch.time}` : matchesLoading ? "Φόρτωση αγώνων..." : "Δεν υπάρχει προγραμματισμένος αγώνας"}</small>
                    <small>{nextFootballMatch?.competition ?? "Πρόγραμμα υπό ενημέρωση"}</small>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="score-card basketball-card">
            <div className="card-heading"><Basketball size={23} /> ΜΠΑΣΚΕΤ</div>
            <div className="score-content">
              <div className="last-match">
                <span className="muted-label">ΤΕΛΕΥΤΑΙΟΣ ΑΓΩΝΑΣ</span>
                <div className="teams-score">
                  <div className="team">
                    <MatchTeamBadge
                      name="Ολυμπιακός"
                      logo={lastBasketballMatch
                        ? basketballOlympiacosWasHome ? lastBasketballMatch.homeLogo : lastBasketballMatch.awayLogo
                        : null}
                    />
                    <strong>Ολυμπιακός</strong>
                  </div>
                  <div className="score-number">
                    {lastBasketballMatch
                      ? `${basketballOlympiacosScore} : ${basketballOpponentScore}`
                      : "— : —"}
                  </div>
                  <div className="team">
                    <MatchTeamBadge
                      name={lastBasketballOpponent}
                      logo={lastBasketballMatch
                        ? basketballOlympiacosWasHome ? lastBasketballMatch.awayLogo : lastBasketballMatch.homeLogo
                        : null}
                    />
                    <strong>{lastBasketballOpponent}</strong>
                  </div>
                </div>
                <span className="score-note">
                  {lastBasketballMatch
                    ? `${lastBasketballMatch.competition} • ${lastBasketballMatch.date}`
                    : basketballLoading
                      ? "Φόρτωση αγώνων..."
                      : basketballError || "Δεν βρέθηκε πρόσφατο αποτέλεσμα"}
                </span>
              </div>
              <div className="next-match">
                <span className="muted-label">ΕΠΟΜΕΝΟΣ ΑΓΩΝΑΣ</span>
                <div className="next-match-info">
                  <MatchTeamBadge
                    name={nextBasketballOpponent}
                    logo={nextBasketballMatch
                      ? isOlympiacosTeam(nextBasketballMatch.home)
                        ? nextBasketballMatch.awayLogo
                        : nextBasketballMatch.homeLogo
                      : null}
                  />
                  <div>
                    <strong>{nextBasketballOpponent}</strong>
                    <small><CalendarDays size={13} /> {nextBasketballMatch
                      ? `${nextBasketballMatch.day} ${nextBasketballMatch.date} • ${nextBasketballMatch.time}`
                      : basketballLoading ? "Φόρτωση αγώνων..." : "Δεν υπάρχει προγραμματισμένος αγώνας"}</small>
                    <small>{nextBasketballMatch?.competition ?? "Πρόγραμμα υπό ενημέρωση"}</small>
                  </div>
                </div>
              </div>
              <div className="panel-footer" style={{ padding: "8px 0 0", border: 0 }}>
                <small>Powered by SportScore</small>
              </div>
            </div>
          </div>
        </section>

        <section className="middle-grid">
          <div className="panel fixtures-panel">
            <div className="panel-heading">
              <h2><CalendarDays /> Επόμενοι Αγώνες</h2>
              <div className="filter-tabs">
                {(["Όλοι", "Ποδόσφαιρο", "Μπάσκετ"] as Sport[]).map((item) => (
                  <button key={item} className={sport === item ? "selected" : ""} onClick={() => setSport(item)}>{item}</button>
                ))}
              </div>
            </div>
            <div className="fixture-list">
              {(matchesLoading || basketballLoading) && (
                <div className="fixture-row">
                  <span>Φόρτωση πραγματικών αγώνων...</span>
                </div>
              )}

              {!matchesLoading && !basketballLoading && visibleMatches.length === 0 && (
                <div className="fixture-row">
                  <span>
                    {sport === "Μπάσκετ" && basketballError
                      ? `Δεν ήταν δυνατή η φόρτωση μπάσκετ: ${basketballError}`
                      : sport === "Ποδόσφαιρο" && matchesError
                        ? `Δεν ήταν δυνατή η φόρτωση: ${matchesError}`
                        : "Δεν βρέθηκαν επόμενοι αγώνες."}
                  </span>
                </div>
              )}

              {visibleMatches.slice(0, 8).map((match) => (
                <div className="fixture-row" key={match.id}>
                  <div className="fixture-date"><strong>{match.day}</strong><span>{match.date}</span></div>
                  <div className="competition"><CompetitionLogo competition={match.competition} /><span className="competition-name">{match.competition}</span></div>
                  <div className="fixture-teams">
                    <span className="fixture-team"><MatchTeamBadge name={match.home} logo={match.homeLogo} small /><strong>{match.home}</strong></span>
                    <span className="fixture-separator">—</span>
                    <span className="fixture-team"><MatchTeamBadge name={match.away} logo={match.awayLogo} small /><strong>{match.away}</strong></span>
                  </div>
                  <div className="fixture-time">
                    {isLiveMatch(match) ? (
                      <strong style={{ color: "#ff334f" }}>
                        ● LIVE {match.homeScore ?? "—"} : {match.awayScore ?? "—"}
                        {match.clock ? ` • ${match.clock}` : ""}
                      </strong>
                    ) : (
                      <><Clock size={14} />{match.time}</>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="panel-footer">
              {(matchesError || basketballError)
                ? `Έλεγχος σύνδεσης δεδομένων${basketballError ? " • Μπάσκετ: " + basketballError : ""}`
                : matchesLoading || basketballLoading
                  ? "Γίνεται σύνδεση με τα πραγματικά δεδομένα..."
                  : `Αυτόματη ανανέωση LIVE ανά 30″${liveUpdatedAt ? ` • Τελευταίος έλεγχος ${liveUpdatedAt.toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : ""} • ${footballMatches.length} ποδόσφαιρο • ${basketballMatches.length} μπάσκετ`}
            </div>
          </div>

          <div className="panel news-panel">
            <div className="panel-heading">
              <h2><Newspaper /> Τελευταία Νέα & Μεταγραφικά</h2>
              <button className="text-link" onClick={() => setActivePage("Νέα & Μεταγραφές")}>Δες όλα <ArrowUpRight size={15} /></button>
            </div>
            <div className="news-list">
              {newsLoading && <div className="fixture-row"><span>Φόρτωση πραγματικών ειδήσεων...</span></div>}
              {!newsLoading && newsError && <div className="fixture-row"><span>Δεν ήταν δυνατή η φόρτωση των ειδήσεων.</span></div>}
              {!newsLoading && !newsError && newsItems.length === 0 && <div className="fixture-row"><span>Δεν βρέθηκαν διαθέσιμες ειδήσεις.</span></div>}
              {newsItems.slice(0, 3).map((item) => (
                <a className="news-row" key={item.id} href={item.link} target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }} aria-label={`Άνοιγμα είδησης: ${item.title}`}>
                  {item.image && item.image !== item.link ? (
                    <img className="news-image" src={item.image} alt="" loading="lazy" />
                  ) : (
                    <div className="news-image news-image-fallback">{item.category === "Μπάσκετ" ? "🏀" : item.category === "Επίσημα" ? "🏟️" : "⚽"}</div>
                  )}
                  <div className="news-details">
                    <strong>{item.title}</strong>
                    <div className="news-meta"><span className={`news-tag ${getNewsTagClass(item.tag)}`}>{item.tag}</span><small>{item.source} • {formatNewsDate(item.date)}</small></div>
                  </div>
                  <ArrowUpRight size={15} />
                </a>
              ))}
            </div>
            <div className="panel-footer">{newsError ? "Έλεγχος σύνδεσης ειδήσεων" : `Πραγματικές ειδήσεις • ${newsItems.length} διαθέσιμες`}</div>
          </div>
        </section>

        <section className="bottom-grid">
          <StandingsTable
            title="Super League"
            data={standingsData.football?.data ?? null}
            loading={standingsLoading}
            error={standingsData.football?.error ?? standingsError}
            compact
          />

          <div className="panel results-panel">
            <div className="panel-heading"><h2><Trophy /> Τελευταία Αποτελέσματα</h2></div>
            <div className="results-list">
              {completedFootballMatches.slice(0, 3).map((item) => (
                <div className="result-row" key={item.id}>
                  <div className="result-competition"><CompetitionLogo competition={item.competition} /><strong>{item.competition}</strong><span>• {item.date}</span></div>
                  <div className="result-score">
                    <span className="result-team"><TeamBadge name={item.home} small /><strong>{item.home}</strong></span>
                    <b>{item.homeScore} : {item.awayScore}</b>
                    <span className="result-team"><TeamBadge name={item.away} small /><strong>{item.away}</strong></span>
                  </div>
                </div>
              ))}
              {completedFootballMatches.length === 0 && (
                <div className="result-row">
                  <span>{matchesLoading ? "Φόρτωση αποτελεσμάτων..." : "Δεν βρέθηκαν πρόσφατα αποτελέσματα."}</span>
                </div>
              )}
            </div>
            <div className="panel-footer">Αποτελέσματα από την πηγή αγώνων ποδοσφαίρου</div>
          </div>

          <div className="panel history-panel">
            <div className="panel-heading"><h2><History /> Ιστορικό Αγώνων</h2></div>
            <p>Αναζήτηση αγώνων Ολυμπιακού</p>
            <label className="search-field"><Search size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Αναζήτηση αντιπάλου..." /></label>
            <select aria-label="Διοργάνωση"><option>Όλες οι διοργανώσεις</option><option>Super League</option><option>Κύπελλο Ελλάδας</option><option>Champions League</option><option>Europa League</option></select>
            <select aria-label="Σεζόν"><option>Όλες οι σεζόν</option><option>2026-2027</option><option>2025-2026</option><option>2024-2025</option></select>
            <button className="search-button" onClick={() => setActivePage("Ιστορικό")}><Search size={17} /> Αναζήτηση</button>
          </div>
        </section>
          </>
        )}

        <footer className="footer"><span>OLYMPIACOS HUB</span><span>Προσωπική αθλητική πλατφόρμα • v1.0</span><span><CheckCircle2 size={13} /> Dashboard online</span></footer>
      </main>
    </div>
  );
}

export default App;
