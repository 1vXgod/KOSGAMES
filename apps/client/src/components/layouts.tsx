import type { ReactNode } from 'react';
import { Outlet } from 'react-router';
import { useT } from '../i18n';
import { useAuthStore } from '../stores/auth';
import { Logo } from './Brand';
import { LanguageSwitch } from './LanguageSwitch';
import { VerifyBanner } from './VerifyBanner';

/** Night skyline with the plaza's future landmarks, drawn in SVG. */
function Skyline() {
  return (
    <svg
      className="auth-layout__skyline"
      viewBox="0 0 800 260"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#23263f" />
          <stop offset="1" stopColor="#0c0d1b" />
        </linearGradient>
      </defs>
      <path
        d="M0 260V170h60v-40h50v60h40v-90l30-20 30 20v70h50v-50h70v80h40v-120h20v-20h40v20h20v100h60v-60h50l30 30v50h60v-90h40v120h60v50z"
        fill="url(#sky-fade)"
      />
      <g fill="#f5b841">
        <rect x="190" y="110" width="8" height="10" rx="1" opacity=".9" />
        <rect x="205" y="130" width="8" height="10" rx="1" opacity=".6" />
        <rect x="430" y="90" width="8" height="10" rx="1" opacity=".85" />
        <rect x="445" y="110" width="8" height="10" rx="1" opacity=".5" />
        <rect x="430" y="150" width="8" height="10" rx="1" opacity=".7" />
        <rect x="700" y="160" width="8" height="10" rx="1" opacity=".8" />
        <rect x="80" y="150" width="8" height="10" rx="1" opacity=".6" />
        <rect x="560" y="140" width="8" height="10" rx="1" opacity=".9" />
      </g>
      <g fill="#f5b841" opacity=".85">
        <circle cx="630" cy="60" r="18" />
      </g>
      <circle cx="622" cy="55" r="18" fill="#191b36" />
    </svg>
  );
}

/** Two-column layout for the signed-out screens (login, register, recovery). */
export function AuthLayout({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <div className="auth-layout">
      <aside className="auth-layout__art">
        <Logo />
        <h2 className="auth-layout__headline">
          {t('app.tagline')
            .split(' ')
            .map((word, index, words) =>
              index === words.length - 1 ? <em key={index}>{word}</em> : `${word} `,
            )}
        </h2>
        <Skyline />
      </aside>
      <main className="auth-layout__main">
        <div className="auth-layout__top">
          <span className="auth-layout__mobile-logo">
            <Logo />
          </span>
          <LanguageSwitch />
        </div>
        <div className="auth-layout__content">
          <div className="auth-card page-enter">{children}</div>
        </div>
      </main>
    </div>
  );
}

/** Layout for signed-in pages: header, verify-email banner, content. */
export function AppLayout() {
  const user = useAuthStore((state) => state.user);
  return (
    <div className="app-layout">
      {user && !user.emailVerified && <VerifyBanner email={user.email} />}
      <header className="app-header">
        <Logo />
        {user && (
          <span className="user-chip">
            <span className="avatar" aria-hidden="true">
              {user.username.slice(0, 1)}
            </span>
            {user.username}
          </span>
        )}
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
