const HOST = 'https://www.gongozconcept.com';

type Obj = Record<string, unknown>;
const object = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const token = () => process.env.GONGOZ_API_TOKEN?.trim() || '';

export const gongozNetworks = { MTN: 1, GLO: 2, '9MOBILE': 3, AIRTEL: 4, SMILE: 6 } as const;
export type GongozState = 'success' | 'failed' | 'pending' | 'unknown';

export function normalizeGongozState(value: unknown): GongozState {
  if (typeof value !== 'string') return 'unknown';
  const s = value.trim().toLowerCase();
  if (['success', 'successful', 'completed', 'complete', 'delivered'].includes(s)) return 'success';
  if (['failed', 'failure', 'fail', 'rejected', 'unsuccessful'].includes(s)) return 'failed';
  if (['pending', 'processing', 'queued', 'initiated', 'timeout'].includes(s)) return 'pending';
  return 'unknown';
}

function unwrap(body: unknown): Obj | null {
  if (!object(body)) return null;
  if (object(body.data)) return body.data;
  if (object(body.result)) return body.result;
  return body;
}

function nairaKobo(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const s = String(value).trim();
  if (!/^\\d+(?:\\.\\d{1,2})?$/.test(s)) return null;
  const n = Number(s) * 100;
  return Number.isSafeInteger(Math.round(n)) && Math.abs(n - Math.round(n)) < 1e-5 ? Math.round(n) : null;
}

export type GongozDataTransaction = {
  id: number;
  ident: string | null;
  status: GongozState;
  network: number | null;
  plan: number | null;
  mobileNumber: string | null;
  planAmountKobo: number | null;
  apiResponse: string | null;
};

export function parseGongozDataTransaction(body: unknown): GongozDataTransaction | null {
  const row = unwrap(body);
  if (!row) return null;
  const id = Number(row.id ?? row.ID);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const identValue = row.ident ?? row.IDENT;
  const phoneValue = row.mobile_number ?? row.mobileNumber;
  const responseValue = row.api_response ?? row.apiResponse ?? row.message;
  return {
    id,
    ident: typeof identValue === 'string' && /^[-A-Za-z0-9_]{1,128}$/.test(identValue.trim()) ? identValue.trim() : null,
    status: normalizeGongozState(row.Status ?? row.status ?? row.state),
    network: Number.isSafeInteger(Number(row.network)) && Number(row.network) > 0 ? Number(row.network) : null,
    plan: Number.isSafeInteger(Number(row.plan)) && Number(row.plan) > 0 ? Number(row.plan) : null,
    mobileNumber: typeof phoneValue === 'string' && /^0[789]\\d{9}$/.test(phoneValue.trim()) ? phoneValue.trim() : null,
    planAmountKobo: nairaKobo(row.plan_amount ?? row.planAmount),
    apiResponse: typeof responseValue === 'string' ? responseValue.slice(0, 300) : null
  };
}

async function request(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown) {
  const key = token();
  if (!key) throw new Error('GONGOZ_NOT_CONFIGURED');
  const response = await fetch(HOST + path, {
    method,
    headers: { Authorization: 'Token ' + key, Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12000)
  });
  const raw = await response.text();
  let parsed: unknown = null;
  if (raw.trim()) {
    try { parsed = JSON.parse(raw); } catch { throw new Error('GONGOZ_INVALID_JSON'); }
  }
  if (!response.ok) throw new Error('GONGOZ_HTTP_' + response.status);
  return parsed;
}

export async function checkGongozUser(): Promise<{ configured: boolean; authenticated: boolean }> {
  if (!token()) return { configured: false, authenticated: false };
  try {
    const body = await request('/api/user/');
    return { configured: true, authenticated: object(body) && body.error !== true && body.status !== 'error' };
  } catch {
    return { configured: true, authenticated: false };
  }
}

export async function getGongozDataTransactions(): Promise<GongozDataTransaction[]> {
  const body = await request('/api/data/');
  const rows = Array.isArray(body) ? body : object(body) && Array.isArray(body.data) ? body.data : object(body) && Array.isArray(body.results) ? body.results : null;
  if (!rows) throw new Error('GONGOZ_UNEXPECTED_LIST_SCHEMA');
  return rows.map(parseGongozDataTransaction).filter((x): x is GongozDataTransaction => x !== null);
}

export async function getGongozDataTransaction(id: number): Promise<GongozDataTransaction> {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('GONGOZ_INVALID_TRANSACTION_ID');
  const parsed = parseGongozDataTransaction(await request('/api/data/' + id));
  if (!parsed) throw new Error('GONGOZ_UNEXPECTED_TRANSACTION_SCHEMA');
  return parsed;
}

export async function submitGongozData(input: { network: number; phone: string; planId: number; ported: boolean }): Promise<{ transaction: GongozDataTransaction | null; responseReceived: boolean }> {
  if (!Number.isSafeInteger(input.network) || input.network <= 0 ||
      !Number.isSafeInteger(input.planId) || input.planId <= 0 ||
      !/^0[789]\\d{9}$/.test(input.phone) || typeof input.ported !== 'boolean') {
    throw new Error('GONGOZ_INVALID_PURCHASE');
  }
  const body = await request('/api/data/', 'POST', {
    network: input.network,
    mobile_number: input.phone,
    plan: input.planId,
    Ported_number: input.ported
  });
  const transaction = parseGongozDataTransaction(body);
  // Some published examples show an empty response body. Never infer success from HTTP 2xx.
  return { transaction, responseReceived: body !== null };
}

export const gongozConfigured = () => !!token();
