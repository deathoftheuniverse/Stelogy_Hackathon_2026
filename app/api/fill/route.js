import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { getTemplate } from '@/lib/db';
import { docText, fromFilledWord, fromAi } from '@/lib/fill';

// Nouveau document pré-rempli : depuis un formulaire Word rempli (local, sans IA) ou par l'IA (description / pièces jointes).
export async function POST(req) {
  const u = await currentUser();
  const { lang, L } = await getL();
  if (!u)
    return NextResponse.json({ error: L('Connectez-vous.', 'Please sign in.') }, { status: 401 });
  if (!canCreateProcesses(u))
    return NextResponse.json(
      { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') },
      { status: 403 },
    );
  const fd = await req.formData();
  const mode = fd.get('mode');
  const templateId = Number(fd.get('templateId')) || null;
  const files = fd.getAll('files').filter(f => f && typeof f !== 'string' && f.size);
  let docs;
  try {
    docs = await Promise.all(files.map(docText));
  } catch {
    return NextResponse.json(
      { error: L('Fichier illisible.', 'Unreadable file.') },
      { status: 400 },
    );
  }
  try {
    if (mode === 'word') {
      const words = docs.filter(d => d.html);
      if (!words.length)
        return NextResponse.json(
          {
            error: L(
              'Joignez un formulaire Word (.docx) rempli.',
              'Attach a filled Word form (.docx).',
            ),
          },
          { status: 400 },
        );
      const items = [],
        errors = [];
      for (const d of words) {
        const r = fromFilledWord(u, d, templateId);
        if (r.error) errors.push(`${d.name} : ${r.error[lang]}`);
        else items.push(...r.items);
      }
      if (!items.length) return NextResponse.json({ error: errors.join('\n') }, { status: 422 });
      return NextResponse.json({ ok: true, items, errors });
    }
    if (mode === 'ai') {
      const t = templateId && getTemplate(templateId);
      if (!t || t.status !== 'published')
        return NextResponse.json(
          { error: L('Choisissez un modèle publié.', 'Choose a published template.') },
          { status: 400 },
        );
      const prompt = String(fd.get('prompt') || '').trim();
      if (!prompt && !docs.some(d => d.text))
        return NextResponse.json(
          {
            error: L(
              'Décrivez la demande ou joignez au moins un document (.docx, .txt).',
              'Describe the request or attach at least one document (.docx, .txt).',
            ),
          },
          { status: 400 },
        );
      const r = await fromAi(u, t, { prompt, docs }, L);
      const skipped = docs.filter(d => d.unsupported).map(d => d.name);
      return NextResponse.json({
        ok: true,
        ...r,
        errors: skipped.length
          ? [
              L(
                `Format non lu : ${skipped.join(', ')} (acceptés : .docx, .txt)`,
                `Format not read: ${skipped.join(', ')} (accepted: .docx, .txt)`,
              ),
            ]
          : [],
      });
    }
    return NextResponse.json({ error: 'mode ?' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 422 });
  }
}
