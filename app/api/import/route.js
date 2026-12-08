import { randomUUID } from 'node:crypto';
import { tx } from '@/lib/db';
import mammoth from 'mammoth';
import { NextResponse } from 'next/server';
import { currentUser, canCreateProcesses, getL } from '@/lib/session';
import { analyze } from '@/lib/llm';
import { prepareDef, createDraft } from '@/lib/templates';

export async function POST(req) {
  const u = await currentUser();
  const { L } = await getL();
  if (!canCreateProcesses(u))
    return NextResponse.json(
      { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') },
      { status: 403 },
    );
  const file = (await req.formData()).get('file');
  if (!file || typeof file === 'string')
    return NextResponse.json(
      { error: L('Aucun fichier reçu.', 'No file received.') },
      { status: 400 },
    );
  if (!file.name.toLowerCase().endsWith('.docx'))
    return NextResponse.json(
      {
        error: L(
          'Format non pris en charge : seuls les fichiers .docx sont acceptés.',
          'Unsupported format: only .docx files are accepted.',
        ),
      },
      { status: 400 },
    );
  if (file.size > 10 * 1024 * 1024)
    return NextResponse.json({ error: L('10 Mo maximum.', 'Maximum 10 MB.') }, { status: 413 });
  const buffer = Buffer.from(await file.arrayBuffer());
  let text, html;
  try {
    text = (await mammoth.extractRawText({ buffer })).value;
    html = (await mammoth.convertToHtml({ buffer })).value;
  } catch {
    return NextResponse.json(
      {
        error: L(
          'Fichier illisible : le document Word n’a pas pu être ouvert.',
          'Unreadable file: the Word document could not be opened.',
        ),
      },
      { status: 400 },
    );
  }
  if (!text.trim())
    return NextResponse.json(
      { error: L('Le document est vide.', 'The document is empty.') },
      { status: 400 },
    );
  let analysis;
  try {
    analysis = await analyze({ text, html, filename: file.name, L });
    if (!analysis.forms?.length) throw Error(L('Aucun formulaire détecté.', 'No form detected.'));
  } catch (error) {
    analysis = {
      mode: 'manual',
      warning: error.message,
      forms: [
        {
          code: 'FORM-' + randomUUID().slice(0, 8),
          title: file.name.slice(0, -5),
          source: file.name,
          sections: [{ id: 's1', title: L('Informations', 'Information'), fields: [] }],
          workflow: { validator: {}, steps: [] },
          uncertainties: [error.message],
        },
      ],
    };
  }
  const { forms, mode, model, warning } = analysis;
  const ids = tx(d => {
    const source = d
      .prepare('INSERT INTO word_sources(filename,body) VALUES(?,?)')
      .run(file.name, buffer);
    return forms.map(f => createDraft(prepareDef(f), Number(source.lastInsertRowid)));
  });
  return NextResponse.json({
    ok: true,
    mode,
    model,
    warning,
    ids,
    codes: forms.map(f => f.code),
    titles: forms.map(f => f.title),
    split: forms.length > 1,
  });
}
