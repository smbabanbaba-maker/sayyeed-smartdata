import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function forwardDeveloperApi(request: Request, path: string, method: "GET" | "POST") {
  const authorization = request.headers.get("authorization") || "";
  const apiKey = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : (request.headers.get("x-api-key") || "").trim();
  if (!apiKey) return NextResponse.json({ error: "API key required. Send Authorization: Bearer ess_test_..." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !publishableKey) return NextResponse.json({ error: "API gateway configuration is incomplete" }, { status: 503, headers: { "Cache-Control": "no-store" } });

  let body: unknown = null;
  if (method === "POST") {
    try {
      const raw = await request.text();
      if (raw.length > 8192) return NextResponse.json({ error: "Request too large" }, { status: 413 });
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Send valid JSON" }, { status: 400 });
    }
  }

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/functions/v1/public-api`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: publishableKey },
      body: JSON.stringify({ apiKey, method, path, body }),
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({ error: "Invalid API gateway response" }));
    return NextResponse.json(payload, { status: response.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "API gateway temporarily unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
