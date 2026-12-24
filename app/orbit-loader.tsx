'use client';

import './orbit-loader.css';

export function OrbitLogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M24 3h38L49 16H29l-8 8h25l10 12-27 25H0l14-13h18l9-9H15L4 27Z" />
      <path d="M0 55C-5 39 35 16 59 22C75 28 47 43 35 46" fill="none" stroke="#ff174b" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export default function OrbitLoader({
  label = 'EL SAYYEED SUB',
  detail = 'Please wait a moment…',
  cards = 0,
  compact = false,
}: {
  label?: string;
  detail?: string;
  cards?: number;
  compact?: boolean;
}) {
  return (
    <div className="sy-refresh-overlay" role="status" aria-live="polite" aria-label={detail}>
      <section className={'sy-refresh-card' + (compact ? ' is-compact' : '')}>
        <div className="sy-refresh-orbit" aria-hidden="true">
          <svg className="sy-refresh-ring" viewBox="0 0 120 120">
            <circle className="sy-refresh-track" cx="60" cy="60" r="49" />
            <circle className="sy-refresh-progress" cx="60" cy="60" r="49" />
          </svg>
          <span className="sy-refresh-core">
            <OrbitLogoMark size={compact ? 28 : 38} />
          </span>
          <i className="sy-refresh-spark" />
        </div>
        <strong className="sy-refresh-title">Refreshing...</strong>
        <span className="sy-refresh-detail">{detail || 'Please wait a moment…'}</span>
        <div className="sy-refresh-glowbar" aria-hidden="true"><i /></div>
      </section>
    </div>
  );
}
