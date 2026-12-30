import { createHmac, timingSafeEqual } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });

function validSignature(raw: string, supplied: string, secret: string) {
  if (!/^[a-f0-9]{128}$/i.test(supplied)) return false;
  const expected = createHmac('sha512', secret).update(raw, 'utf8').digest();
  const actual = Buffer.from(supplied, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function POST(req: Request) {
  const secret = process.env.MELE_WEBHOOK_SECRET?.trim();
  if (!secret) return reply({ error: 'Webhook verification is not configured.' }, 503);

  const raw = await req.text();
  if (!raw || raw.length > 32_000) return reply({ error: 'Invalid payload.' }, 400);

  const signature = req.headers.get('x-mele-signature')?.trim() ?? '';
  if (!validSignature(raw, signature, secret)) {
    return reply({ error: 'Invalid webhook signature.' }, 401);
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply({ error: 'Invalid JSON payload.' }, 400);
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    !('event' in payload) ||
    !('data' in payload) ||
    !payload.data ||
    typeof payload.data !== 'object'
  ) {
    return reply({ error: 'Invalid webhook event.' }, 400);
  }

  const data = payload.data as Record<string, unknown>;
  const reference = typeof data.reference === 'string' ? data.reference.trim() : '';
  const status = typeof data.status === 'string' ? data.status.trim().toLowerCase() : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(reference)) {
    return reply({ error: 'Invalid transaction reference.' }, 400);
  }
  if (!['delivered', 'failed', 'success', 'successful', 'failure'].includes(status)) {
    return reply({ error: 'Unsupported transaction status.' }, 202);
  }

  // Signature is verified, but callbacks are not allowed to settle or refund
  // customer wallets. A database-backed order match and an authoritative
  // MELE status lookup must be implemented before enabling settlement.
  return reply({
    received: true,
    verified: true,
    processed: false,
    reference,
    message: 'Webhook authenticated. Order reconciliation is not enabled yet.',
  }, 202);
}
