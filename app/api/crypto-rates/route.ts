const MARKETS = ['usdtngn','usdcngn','btcngn','ethngn','solngn','trxngn','xrpngn'] as const;
const SOURCE = 'https://openapi.quidax.io/exchange-open-api/api/v1/markets/tickers';

function parsePrice(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const price = Number(value);
  return Number.isFinite(price) && price > 0 ? price : null;
}
function parseTimestamp(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  const millis = n < 1e12 ? n * 1000 : n;
  return millis >= Date.UTC(2010,0,1) && millis <= Date.now() + 300000 ? millis : null;
}

// Public read-only data. No private keys, account access, order placement, or wallet writes.
export async function GET() {
  try {
    const response = await fetch(SOURCE, {
      headers: {accept: 'application/json'},
      next: {revalidate: 60},
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Market data request failed');
    const payload = await response.json() as {status?: unknown; data?: Record<string,{ticker?: {last?: unknown; open?: unknown}; at?: unknown}>};
    if (payload.status !== 'success' || !payload.data || typeof payload.data !== 'object') throw new Error('Unexpected market response');
    const quotes = MARKETS.flatMap(market => {
      const item = payload.data?.[market];
      const price = parsePrice(item?.ticker?.last);
      const open = parsePrice(item?.ticker?.open);
      const change = price !== null && open !== null ? ((price - open) / open) * 100 : null;
      return price === null ? [] : [{symbol: market.slice(0,-3).toUpperCase(), price, asOf: parseTimestamp(item?.at), changePercent: change !== null && Number.isFinite(change) ? change : null}];
    });
    if (!quotes.length) throw new Error('No valid market prices');
    return Response.json({source:'Quidax',currency:'NGN',quotes}, {
      headers:{'Cache-Control':'public, s-maxage=60, stale-while-revalidate=60'}
    });
  } catch {
    return Response.json({source:'Quidax',currency:'NGN',quotes:[],error:'Market prices temporarily unavailable'}, {
      status:503,headers:{'Cache-Control':'no-store'}
    });
  }
}
