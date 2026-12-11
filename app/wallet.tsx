'use client';

import { useEffect, useState } from 'react';
import { supabase } from './account';

type Entry = { id: string; description: string; reference: string; amount_kobo: string; created_at: string };
export type Snapshot = { balance_kobo: string; entries: Entry[] };

function naira(kobo: string) {
  const negative = kobo.startsWith('-');
  const digits = kobo.replace(/^-/, '').padStart(3, '0');
  const whole = digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (negative ? '−₦' : '₦') + whole + '.' + digits.slice(-2);
}

export function useWallet(userId: string, view: string) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const read = async () => {
      try {
        const result = await supabase().rpc('sayyeed_wallet_summary', {});
        if (result.error) throw result.error;
        if (active) { setData(result.data as Snapshot); setError(false); }
      } catch { if (active) { setData(null); setError(true); } }
    };
    void read();
    window.addEventListener('focus', read);
    return () => { active = false; window.removeEventListener('focus', read); };
  }, [userId, view, revision]);
  return { balance: data ? naira(data.balance_kobo) : error ? 'Unavailable' : 'Loading…',
    entries: data?.entries, error, refresh: () => setRevision(v => v + 1) };
}

export function WalletHistory({ wallet, full = false }: { wallet: ReturnType<typeof useWallet>; full?: boolean }) {
  const [older, setOlder] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(false);
  const [failed, setFailed] = useState(false);
  const entries = wallet.entries;
  if (!entries) return <div className="sdwalletempty" role="status">{wallet.error ?
    <><strong>Unable to load wallet activity</strong><button onClick={wallet.refresh}>Try again</button></> : 'Loading wallet activity…'}</div>;
  if (!entries.length) return <div className="sdwalletempty"><strong>No transactions yet</strong></div>;
  const rows = full ? [...new Map([...entries, ...older].map(e => [e.id, e])).values()] : entries.slice(0, 3);
  async function loadMore() {
    setBusy(true); setFailed(false);
    try {
      const result = await supabase().rpc('sayyeed_wallet_summary', { before_id: rows[rows.length - 1].id });
      if (result.error) throw result.error;
      const next = (result.data as Snapshot).entries;
      setOlder(previous => [...previous, ...next]); setEnd(next.length < 25);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <div>{rows.map(entry => <div className="sdwalletrow" key={entry.id}><span><strong>{entry.description}</strong>
    <small>{new Date(entry.created_at).toLocaleDateString('en-NG')} · {entry.reference}</small></span>
    <strong>{naira(entry.amount_kobo)}</strong></div>)}
    {full && rows.length >= 25 && !end && <button disabled={busy} onClick={loadMore}>{busy ? 'Loading…' : 'Load older transactions'}</button>}
    {failed && <p role="status">Unable to load older transactions. Try again.</p>}</div>;
}
