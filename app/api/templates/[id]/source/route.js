import { currentUser, canCreateProcesses } from '@/lib/session';
import { db } from '@/lib/db';

export async function GET(request, { params }) {
  if (!canCreateProcesses(await currentUser())) return new Response(null, { status: 403 });
  const { id } = await params;
  const source = db()
    .prepare('SELECT s.* FROM word_sources s JOIN templates t ON t.source_id=s.id WHERE t.id=?')
    .get(Number(id));
  if (!source) return new Response(null, { status: 404 });
  return new Response(source.body, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition':
        "attachment; filename*=UTF-8''" + encodeURIComponent(source.filename).replace(/'/g, '%27'),
      'Cache-Control': 'private, no-store',
    },
  });
}
