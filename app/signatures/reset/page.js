import { getLang } from '@/lib/session';
import ResetSignaturePassword from '@/components/ResetSignaturePassword';

export const metadata = { referrer: 'no-referrer', robots: 'noindex' };
export default async function ResetPage() {
  return <ResetSignaturePassword lang={await getLang()} />;
}
