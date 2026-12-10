import { Link } from 'react-router';

/** The KOSGAMES mark: a tilted gold die showing three. */
export function LogoMark({ className = 'logo__mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(-10 32 32)">
        <rect x="8" y="8" width="48" height="48" rx="13" fill="#f5b841" />
        <rect x="8" y="44" width="48" height="12" rx="6" fill="#c48a1c" opacity=".55" />
        <circle cx="21" cy="21" r="5" fill="#14152a" />
        <circle cx="32" cy="32" r="5" fill="#14152a" />
        <circle cx="43" cy="43" r="5" fill="#14152a" />
      </g>
    </svg>
  );
}

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="KOSGAMES">
      <LogoMark />
      <span>
        KOS<span className="logo__games">GAMES</span>
      </span>
    </Link>
  );
}

/** The OJRO coin. */
export function CoinIcon({ className = 'coin__icon' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#c48a1c" />
      <circle cx="16" cy="15" r="13" fill="#f5b841" />
      <circle cx="16" cy="15" r="9.5" fill="none" stroke="#c48a1c" strokeWidth="1.6" />
      <path
        d="M16 9.5l1.7 3.6 3.9.4-2.9 2.6.8 3.9L16 18l-3.5 2 .8-3.9-2.9-2.6 3.9-.4z"
        fill="#2a1d05"
      />
    </svg>
  );
}
