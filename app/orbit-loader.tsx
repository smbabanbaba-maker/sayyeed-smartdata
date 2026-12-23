'use client';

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
  detail = 'Loading…',
  cards = 0,
  compact = false,
}: {
  label?: string;
  detail?: string;
  cards?: number;
  compact?: boolean;
}) {
  return (
    <div className={compact ? 'sy-loader-compact' : 'sy-loader-wrap'} role="status" aria-live="polite" aria-label={detail}>
      <div className="sy-loader-head">
        <div className={compact ? 'sy-orbit-badge sm' : 'sy-orbit-badge'} aria-hidden="true">
          <svg className="sy-orbit-ring" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="35" fill="none" stroke="rgba(165,0,37,.14)" strokeWidth="3.5" />
            <circle cx="40" cy="40" r="35" fill="none" stroke="#e11d48" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="72 150" />
          </svg>
          <span className={compact ? 'sy-orbit-core sm' : 'sy-orbit-core'}>
            <OrbitLogoMark size={compact ? 18 : 26} />
          </span>
        </div>
        <div className="sy-loader-copy">
          <strong>{label}</strong>
          <small>{detail}</small>
        </div>
      </div>
      {cards > 0 && (
        <div className="sy-skel-grid" aria-hidden="true">
          {Array.from({ length: cards }, (_, i) => (
            <div key={i} className="sy-skel-card">
              <i className="sy-skel-line lg" />
              <i className="sy-skel-line sm" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}