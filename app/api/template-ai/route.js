import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { designFromPrompt } from '@/lib/llm';
import { prepareDef, createDraft } from '@/lib/templates';
import { LEGAL_RULES, attachLegal } from '@/lib/legal';

// Nouveau modèle conçu par l'IA à partir d'une description (sans document Word),
// ancré dans les sources officielles (base légale, mentions obligatoires, liens vérifiés).
export async function POST(req) {
  const u = await currentUser();
  const { L } = await getL();
  if (!canCreateProcesses(u))
    return NextResponse.json(
      { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') },
      { status: 403 },
    );
  const { prompt, legal = true } = await req.json();
  if (!String(prompt || '').trim())
    return NextResponse.json(
      { error: L('Décrivez le formulaire souhaité.', 'Describe the form you need.') },
      { status: 400 },
    );
  try {
    const forms = await designFromPrompt(String(prompt), L, legal ? LEGAL_RULES : '');
    const grounded = await Promise.all(forms.map(f => attachLegal(f)));
    const ids = grounded.map(f => createDraft(prepareDef(f)));
    return NextResponse.json({ ok: true, ids });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 422 });
  }
}
