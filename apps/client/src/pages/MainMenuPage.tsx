import type { OwnProfile } from '@kosgames/shared';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CoinIcon } from '../components/Brand';
import { Button } from '../components/Button';
import { buttonClass } from '../components/button-class';
import { Alert, Spinner } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { useErrorMessage, useLanguage, useT } from '../i18n';
import { api } from '../lib/api';
import { formatNumber } from '../lib/format';
import { useAuthStore } from '../stores/auth';

type ProfileState =
  { kind: 'loading' } | { kind: 'ready'; profile: OwnProfile } | { kind: 'error'; error: unknown };

export function MainMenuPage() {
  const t = useT();
  const language = useLanguage();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [profile, setProfile] = useState<ProfileState>({ kind: 'loading' });
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    api.getProfile().then(
      (next) => active && setProfile({ kind: 'ready', profile: next }),
      (error: unknown) => active && setProfile({ kind: 'error', error }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      await logout();
      void navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(errorMessage(error));
      setLoggingOut(false);
    }
  }

  const name = profile.kind === 'ready' ? profile.profile.displayName : (user?.username ?? '');

  return (
    <div className="page-enter">
      <section className="menu-hero">
        <div className="card menu-hero__intro">
          <div style={{ display: 'grid', gap: 12 }}>
            <h1>{t('menu.greeting', { name })}</h1>
            <p className="muted" style={{ maxWidth: 440 }}>
              {t('menu.subtitle')}
            </p>
          </div>
          <Link
            to="/online"
            className={buttonClass({ variant: 'primary', size: 'lg' })}
            style={{ justifySelf: 'start', minWidth: 220 }}
            data-testid="play-button"
          >
            <Icon name="play" size={20} />
            {t('menu.play')}
          </Link>
        </div>

        <div className="card balance-card" aria-live="polite">
          <span
            className="muted"
            style={{
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              fontSize: 13,
            }}
          >
            {t('menu.balance')}
          </span>
          {profile.kind === 'loading' && <Spinner large label={t('common.loading')} />}
          {profile.kind === 'ready' && (
            <div className="coin balance-card__amount" data-testid="ojro-balance">
              <CoinIcon />
              {formatNumber(profile.profile.ojroBalance, language)}
              <span className="muted" style={{ fontSize: 18, fontWeight: 700 }}>
                {t('common.ojro')}
              </span>
            </div>
          )}
          {profile.kind === 'error' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <Alert tone="error">
                {t('menu.balanceError')} {errorMessage(profile.error)}
              </Alert>
              <Button
                size="sm"
                onClick={() => {
                  setProfile({ kind: 'loading' });
                  setAttempt((n) => n + 1);
                }}
              >
                {t('common.retry')}
              </Button>
            </div>
          )}
          <span className="muted" style={{ fontSize: 14 }}>
            @{user?.username}
          </span>
        </div>
      </section>

      <nav className="menu-grid" aria-label="Main menu">
        <Link to="/profile" className="menu-tile">
          <span className="menu-tile__icon">
            <Icon name="user" />
          </span>
          <span className="menu-tile__label">
            <strong>{t('menu.profile')}</strong>
            <span>{t('menu.profileHint')}</span>
          </span>
        </Link>
        <Link to="/settings" className="menu-tile">
          <span className="menu-tile__icon">
            <Icon name="cog" />
          </span>
          <span className="menu-tile__label">
            <strong>{t('menu.settings')}</strong>
            <span>{t('menu.settingsHint')}</span>
          </span>
        </Link>
        <button
          type="button"
          className="menu-tile"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
        >
          <span className="menu-tile__icon">
            {loggingOut ? <span className="spinner" aria-hidden="true" /> : <Icon name="logout" />}
          </span>
          <span className="menu-tile__label">
            <strong>{loggingOut ? t('menu.loggingOut') : t('menu.logout')}</strong>
            <span>{t('menu.logoutHint')}</span>
          </span>
        </button>
      </nav>
      {logoutError && (
        <div style={{ marginTop: 16 }}>
          <Alert tone="error">{logoutError}</Alert>
        </div>
      )}
    </div>
  );
}
