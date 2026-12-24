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

type OrbitLoaderProps = { compact?: boolean; label?: string; detail?: string; cards?: number };

// Keep legacy call-site props accepted while the visual loader remains logo-only.
export default function OrbitLoader(_props: OrbitLoaderProps) {
  return (
    <div className="sy-refresh-overlay" role="status" aria-live="polite" aria-label="Loading">
      <section className="sy-refresh-card" aria-label="EL SAYYEED SUB loading">
        <div className="sy-refresh-orbit" aria-hidden="true">
          <svg className="sy-refresh-ring" viewBox="0 0 120 120">
            <circle className="sy-refresh-track" cx="60" cy="60" r="49" />
            <circle className="sy-refresh-progress" cx="60" cy="60" r="49" />
          </svg>
          <span className="sy-refresh-core">
            <OrbitLogoMark size={32} />
          </span>
        </div>
      </section>
    </div>
  );
}
