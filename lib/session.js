import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getUser } from './db';
import { dict } from './i18n';

export async function currentUser() {
  const c = await cookies();
  return getUser(Number(c.get('uid')?.value));
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}
export function canCreateProcesses(user) {
  return user?.role === 'admin' || user?.role === 'hr';
}
export async function requireProcessManager() {
  const user = await requireUser();
  if (!canCreateProcesses(user)) redirect('/dossiers');
  return user;
}
export async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== 'admin') redirect('/');
  return u;
}
export async function getLang() { return (await cookies()).get('lang')?.value === 'en' ? 'en' : 'fr'; }
export async function getTheme() { return (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light'; }
export async function getT() { const lang = await getLang(); return { lang, t: dict(lang) }; }
export async function getL() { const lang = await getLang(); return { lang, L: (fr, en) => (lang === 'en' ? en : fr) }; }
