import mammoth from 'mammoth';
import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { analyze } from '@/lib/llm';
import { prepareDef, createDraft } from '@/lib/templates';

export async function POST(req) {
  const u = await currentUser();
  const { L } = await getL();
  if (!canCreateProcesses(u)) return NextResponse.json({ error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') }, { status: 403 });
  const file = (await req.formData()).get('file');
  if (!file || typeof file === 'string') return NextResponse.json({ error: L('Aucun fichier reçu.', 'No file received.') }, { status: 400 });
  if (!file.name.toLowerCase().endsWith('.docx')) return NextResponse.json({ error: L('Format non pris en charge : seuls les fichiers .docx sont acceptés.', 'Unsupported format: only .docx files are accepted.') }, { status: 400 });
  const buffer = Buffer.from(await file.arrayBuffer());
  let text, html;
  try {
    text = (await mammoth.extractRawText({ buffer })).value;
    html = (await mammoth.convertToHtml({ buffer })).value;
  } catch {
    return NextResponse.json({ error: L('Fichier illisible : le document Word n’a pas pu être ouvert.', 'Unreadable file: the Word document could not be opened.') }, { status: 400 });
  }
  if (!text.trim()) return NextResponse.json({ error: L('Le document est vide.', 'The document is empty.') }, { status: 400 });
  try {
    const { mode, model, warning, forms } = await analyze({ text, html, filename: file.name, L });
    const ids = forms.map((f) => createDraft(prepareDef(f)));
    return NextResponse.json({ ok: true, mode, model, warning, ids, codes: forms.map((f) => f.code), titles: forms.map((f) => f.title), split: forms.length > 1 });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 422 });
  }
}
