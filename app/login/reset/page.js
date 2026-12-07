import { getLang } from '@/lib/session';
import ResetPassword from '@/components/ResetPassword';

export const metadata = { referrer: 'no-referrer', robots: 'noindex' };
export default async function ResetPage() {
  return <ResetPassword account lang={await getLang()} />;
}
