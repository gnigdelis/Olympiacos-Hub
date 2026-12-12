// Supabase Edge Function: sport24-tv-program
// Place at: supabase/functions/sport24-tv-program/index.ts

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const SPORT24_ENDPOINT = "https://tv.24media.gr/service/events";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return jsonResponse({ success: false, error: "Method not allowed. Use GET." }, 405);
  }

  const requestUrl = new URL(req.url);
  const date = requestUrl.searchParams.get("date") ?? new Date().toLocaleDateString("en-CA", {
    timeZone: "Europe/Athens",
  });

  if (!isValidDate(date)) {
    return jsonResponse({
      success: false,
      error: "Invalid date. Expected YYYY-MM-DD.",
      received: date,
    }, 400);
  }

  const upstreamUrl = new URL(SPORT24_ENDPOINT);
  upstreamUrl.searchParams.set("pId", "3");
  upstreamUrl.searchParams.set("accept", "json");
  upstreamUrl.searchParams.set("date", date);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        "Accept": "application/json, text/plain, */*",
        "User-Agent": "Mozilla/5.0 (compatible; OlympiacosHub/1.0)",
        "Referer": "https://www.sport24.gr/tvprogram/",
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!upstreamResponse.ok) {
      return jsonResponse({
        success: false,
        error: `SPORT24 returned HTTP ${upstreamResponse.status}.`,
        date,
      }, 502);
    }

    const rawText = await upstreamResponse.text();
    let payload: unknown;
    try {
      payload = JSON.parse(rawText);
    } catch {
      return jsonResponse({
        success: false,
        error: "SPORT24 response was not valid JSON.",
        date,
        preview: rawText.slice(0, 300),
      }, 502);
    }

    // Preserve the upstream schema. The frontend can safely map its event fields
    // without losing fields that SPORT24 may add in the future.
    return jsonResponse({
      success: true,
      source: "SPORT24",
      date,
      fetchedAt: new Date().toISOString(),
      data: payload,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown upstream error";
    return jsonResponse({
      success: false,
      error: "Unable to fetch the SPORT24 TV schedule.",
      details: message,
      date,
    }, 502);
  }
});
