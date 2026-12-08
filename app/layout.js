import './globals.css';
import { canCreateProcesses, currentUser, getT, getTheme } from '@/lib/session';
import { logout, setLang, setTheme } from '@/lib/actions';
import Nav from '@/components/Nav';
import { headers } from 'next/headers';

export const metadata = { title: 'Stelogy — HR Workspace' };
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }) {
  // Pages ouvertes depuis un e-mail (signature, réinitialisation) : sans menu, même connecté.
  const bare = (await headers()).get('x-stelogy-bare') === '1';
  const u = bare ? null : await currentUser();
  const { lang, t } = await getT();
  const theme = await getTheme();
  const items = [
    ['/', t('dashboard'), '▦'],
    ['/dossiers', t('documents'), '❐'],
    ...(canCreateProcesses(u) ? [['/templates', t('templates'), '▤']] : []),
    ['/signatures', t('signatures'), '✍'],
    ...(u?.role === 'admin'
      ? [
          ['/employees', t('employees'), '☺'],
          ['/outbox', t('outbox'), '✉'],
          ['/settings', t('settings'), '⚙'],
        ]
      : []),
  ];
  return (
    <html lang={lang} data-theme={theme}>
      <body>
        {u ? (
          <div className="shell">
            <aside className="side">
              <a href="/" className="brand" title={lang === 'en' ? 'Dashboard' : 'Tableau de bord'}>
                <div className="logo">
                  S<span>t</span>elogy
                </div>
                <div className="ws">{lang === 'en' ? 'HR WORKSPACE' : 'ESPACE RH'}</div>
              </a>
              <Nav items={items} />
              <div className="foot">
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <form action={setLang} className="lang">
                    <button name="lang" value="fr" className={lang === 'fr' ? 'on' : ''}>
                      FR
                    </button>
                    <button name="lang" value="en" className={lang === 'en' ? 'on' : ''}>
                      EN
                    </button>
                  </form>
                  <form action={setTheme} className="lang">
                    <button
                      name="theme"
                      value={theme === 'dark' ? 'light' : 'dark'}
                      title={
                        theme === 'dark'
                          ? lang === 'en'
                            ? 'Light mode'
                            : 'Mode clair'
                          : lang === 'en'
                            ? 'Dark mode'
                            : 'Mode sombre'
                      }
                      aria-label="theme"
                    >
                      {theme === 'dark' ? '☀' : '☾'}
                    </button>
                  </form>
                </div>
                <div style={{ color: '#fff' }}>
                  {u.name}
                  <br />
                  <span>{u.role === 'admin' ? t('admin') : u.title}</span>
                </div>
                <form action={logout}>
                  <button
                    className="btn ghost"
                    style={{ color: '#E5E7EB', borderColor: 'var(--side-line)' }}
                  >
                    {t('logout')}
                  </button>
                </form>
              </div>
            </aside>
            <main className="main">{children}</main>
          </div>
        ) : (
          <main className="main" style={{ margin: '0 auto' }}>
            {children}
          </main>
        )}
      </body>
    </html>
  );
}
