import { Link } from 'react-router';
import { buttonClass } from '../components/button-class';
import { SettingsForm } from '../features/settings/SettingsForm';
import { useT } from '../i18n';
import { PageTitle } from './PageTitle';

export function SettingsPage() {
  const t = useT();
  return (
    <div className="page-enter">
      <PageTitle title={t('settings.title')} />
      <div className="card panel" style={{ maxWidth: 640 }}>
        <SettingsForm />
      </div>
    </div>
  );
}

export function NotFoundPage() {
  const t = useT();
  return (
    <div className="screen-center">
      <div className="screen-center__box page-enter">
        <h1 style={{ fontSize: 64, color: 'var(--gold)' }}>404</h1>
        <h2>{t('notFound.title')}</h2>
        <p className="muted">{t('notFound.text')}</p>
        <Link to="/" className={buttonClass({ variant: 'primary' })}>
          {t('common.backToMenu')}
        </Link>
      </div>
    </div>
  );
}
