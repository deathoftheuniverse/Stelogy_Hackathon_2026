import './globals.css';
import { currentUser, getT } from '@/lib/session';
import { logout, setLang } from '@/lib/actions';
import Nav from '@/components/Nav';

export const metadata = { title: 'Stelogy — HR Workspace' };
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }) {
  const u = await currentUser();
  const { lang, t } = await getT();
  const items = [
    ['/', t('dashboard'), '▦'], ['/dossiers', t('documents'), '❐'],
    ...(u?.role === 'admin' ? [['/templates', t('templates'), '▤']] : []),
    ['/signatures', t('signatures'), '✍'],
    ...(u?.role === 'admin' ? [['/employees', t('employees'), '☺'], ['/outbox', t('outbox'), '✉'], ['/settings', t('settings'), '⚙']] : []),
  ];
  return (
    <html lang={lang}>
      <body>
        {u ? (
          <div className="shell">
            <aside className="side">
              <div className="logo">S<span>t</span>elogy</div>
              <div className="ws">HR WORKSPACE</div>
              <Nav items={items} />
              <div className="foot">
                <form action={setLang} className="lang">
                  <button name="lang" value="fr" className={lang === 'fr' ? 'on' : ''}>FR</button>
                  <button name="lang" value="en" className={lang === 'en' ? 'on' : ''}>EN</button>
                </form>
                <div style={{ color: '#fff' }}>{u.name}<br /><span>{u.role === 'admin' ? t('admin') : u.title}</span></div>
                <form action={logout}><button className="btn ghost" style={{ color: '#E5E7EB', borderColor: '#444852' }}>{t('logout')}</button></form>
              </div>
            </aside>
            <main className="main">{children}</main>
          </div>
        ) : <main className="main" style={{ margin: '0 auto' }}>{children}</main>}
      </body>
    </html>
  );
}
