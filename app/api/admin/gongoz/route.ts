import { admin } from '../../../../lib/nomba';
import { operator } from '../../../../lib/faiz-operator';
import { checkGongozUser, getGongozDataTransactions } from '../../../../lib/gongoz';

export const dynamic = 'force-dynamic';

const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: Request) {
  const bearer = req.headers.get('authorization')?.match(/^Bearer (\\S+)$/)?.[1];
  if (!bearer) return reply({ error: 'Sign in required' }, 401);

  try {
    const db = admin();
    const { data: { user }, error } = await db.auth.getUser(bearer);
    if (error || !user?.email_confirmed_at) {
      return reply({ error: 'Sign in with a verified email' }, 401);
    }
    if (!(await operator(req))) return reply({ error: 'Operator access required' }, 403);

    const provider = await checkGongozUser();
    if (!provider.configured) {
      return reply({
        provider: 'gongoz',
        configured: false,
        authenticated: false,
        transactions: null,
        message: 'Set GONGOZ_API_TOKEN in the server environment. Never expose it to the browser.'
      }, 503);
    }
    if (!provider.authenticated) {
      return reply({
        provider: 'gongoz',
        configured: true,
        authenticated: false,
        transactions: null,
        message: 'GONGOZ authentication failed. Check the server-side token.'
      }, 502);
    }

    const includeTransactions = new URL(req.url).searchParams.get('transactions') === '1';
    let transactions = null;
    if (includeTransactions) {
      try {
        transactions = await getGongozDataTransactions();
      } catch {
        return reply({
          provider: 'gongoz',
          configured: true,
          authenticated: true,
          transactions: null,
          message: 'GONGOZ account authentication succeeded, but transaction history could not be read.'
        }, 502);
      }
    }

    return reply({
      provider: 'gongoz',
      configured: true,
      authenticated: true,
      transactions,
      message: 'Read-only provider connection check. Customer purchases and wallet debits remain disabled.'
    });
  } catch {
    return reply({ error: 'Unable to check GONGOZ connection' }, 503);
  }
}
