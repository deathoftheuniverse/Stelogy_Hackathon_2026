import mammoth from 'mammoth';
import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/session';
import { analyze } from '@/lib/llm';
import { prepareDef, createDraft } from '@/lib/templates';

export async function POST(req) {
  const u = await currentUser();
  if (u?.role !== 'admin') return NextResponse.json({ error: 'Réservé aux administrateurs.' }, { status: 403 });
  const file = (await req.formData()).get('file');
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'Aucun fichier reçu.' }, { status: 400 });
  if (!file.name.toLowerCase().endsWith('.docx')) return NextResponse.json({ error: 'Format non pris en charge : seuls les fichiers .docx sont acceptés.' }, { status: 400 });
  const buffer = Buffer.from(await file.arrayBuffer());
  let text, html;
  try {
    text = (await mammoth.extractRawText({ buffer })).value;
    html = (await mammoth.convertToHtml({ buffer })).value;
  } catch {
    return NextResponse.json({ error: 'Fichier illisible : le document Word n’a pas pu être ouvert.' }, { status: 400 });
  }
  if (!text.trim()) return NextResponse.json({ error: 'Le document est vide.' }, { status: 400 });
  try {
    const { mode, model, warning, forms } = await analyze({ text, html, filename: file.name });
    const ids = forms.map((f) => createDraft(prepareDef(f)));
    return NextResponse.json({ ok: true, mode, model, warning, ids, codes: forms.map((f) => f.code), split: forms.length > 1 });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 422 });
  }
}
