import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, sha256, getUser } from './db';
import { dict } from './i18n';

export async function currentUser() {
  const c = await cookies();
  const token = c.get('session')?.value;
  if (!token) return null;
  const row = db()
    .prepare('SELECT user_id FROM sessions WHERE digest=? AND expires>?')
    .get(sha256(token), Date.now());
  return getUser(row?.user_id);
}
export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/login');
  return u;
}
export function canCreateProcesses(user) {
  // Tout utilisateur connecté peut créer ses modèles et lancer ses dossiers (situations RH variées).
  // Employés, e-mails envoyés et paramètres restent réservés à l'admin (requireAdmin).
  return !!user;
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
export async function getLang() {
  return (await cookies()).get('lang')?.value === 'en' ? 'en' : 'fr';
}
export async function getTheme() {
  return (await cookies()).get('theme')?.value === 'dark' ? 'dark' : 'light';
}
export async function getT() {
  const lang = await getLang();
  return { lang, t: dict(lang) };
}
export async function getL() {
  const lang = await getLang();
  return { lang, L: (fr, en) => (lang === 'en' ? en : fr) };
}
