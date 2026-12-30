import { APP_LICENSE, AUTHOR, credits, REPO_URL } from '../about/credits';
import { format, useT } from '../i18n';
import { Dialog } from './Dialog';
import { LogoIcon } from './icons';

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const a = t.aboutDialog;
  return (
    <Dialog
      title="Mappy"
      leading={<LogoIcon size={40} strokeWidth={2} className="accent" />}
      subtitle={`${format(a.version, { version: __APP_VERSION__ })} · ${APP_LICENSE}`}
      onClose={onClose}
    >
      <p className="tagline">{a.tagline}</p>
      <dl className="facts">
        <dt>{a.author}</dt>
        <dd>{AUTHOR}</dd>
        <dt>{a.source}</dt>
        <dd>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            {REPO_URL.replace('https://', '')}
          </a>
        </dd>
        <dt>{a.license}</dt>
        <dd>{APP_LICENSE}</dd>
      </dl>
      {credits.map((group) => (
        <section key={group.title} className="credit-group">
          <h3 className="section-label">{a[group.title]}</h3>
          <ul>
            {group.items.map((item) => (
              <li key={item.name}>
                <span className="credit-name">{item.name}</span>
                <span className="credit-role muted">{t.roles[item.role]}</span>
                <span className="badge">{item.license}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
