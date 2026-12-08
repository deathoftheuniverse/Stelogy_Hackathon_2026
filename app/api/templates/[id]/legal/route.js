import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { getTemplate } from '@/lib/db';
import { reviewTemplate } from '@/lib/legal';

// Revue d'un modèle par l'IA : base légale, mentions, champs manquants. Rien n'est enregistré ici :
// l'éditeur ajoute le résultat au brouillon, que l'administrateur relit puis enregistre.
export async function POST(_req, { params }) {
  const u = await currentUser();
  const { L } = await getL();
  if (!canCreateProcesses(u))
    return NextResponse.json(
      { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') },
      { status: 403 },
    );
  const { id } = await params;
  const t = getTemplate(Number(id));
  if (!t)
    return NextResponse.json(
      { error: L('Modèle introuvable.', 'Template not found.') },
      { status: 404 },
    );
  try {
    return NextResponse.json(await reviewTemplate(t.def, L));
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 422 });
  }
}
