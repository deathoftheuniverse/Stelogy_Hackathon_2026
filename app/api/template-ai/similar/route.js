import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { listTemplates } from '@/lib/templates';
import { similarBeforeCreate } from '@/lib/semantic';

// Avant de générer un modèle : modèles existants proches (recherche floue + IA si configurée).
export async function POST(req) {
  const u = await currentUser();
  const { L } = await getL();
  if (!canCreateProcesses(u))
    return NextResponse.json(
      { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') },
      { status: 403 },
    );
  const { prompt } = await req.json();
  const { results, ai } = await similarBeforeCreate(listTemplates(), String(prompt || ''), { L });
  return NextResponse.json({
    ai: { used: ai.used, error: ai.error || null },
    results: results.map(r => ({
      id: r.t.id,
      code: r.t.code,
      title: r.t.def.title,
      version: r.t.version,
      status: r.t.status,
      score: Math.round(r.score * 100),
      reason: r.reason || null,
    })),
  });
}
