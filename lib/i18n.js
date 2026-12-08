const D = {
  dashboard: ['Tableau de bord', 'Dashboard'],
  documents: ['Dossiers', 'Documents'],
  templates: ['Modèles', 'Templates'],
  signatures: ['Ma signature', 'My signature'],
  employees: ['Employés', 'Employees'],
  outbox: ['E-mails envoyés', 'Sent e-mails'],
  settings: ['Paramètres', 'Settings'],
  hrDocs: ['Documents RH', 'HR Documents'],
  tagline: ['Gérer, automatiser et signer.', 'Manage, automate and sign.'],
  total: ['Dossiers', 'Documents'],
  pending: ['En cours', 'Pending'],
  signed: ['Signés', 'Signed'],
  aiBuilder: ['Générateur de formulaires IA', 'AI Form Builder'],
  upload: ['Importer un document Word', 'Upload a Word document'],
  docxOnly: ['Fichiers .docx uniquement', 'DOCX files supported'],
  select: ['Choisir un document', 'Select document'],
  recent: ['Dossiers récents', 'Recent documents'],
  newDossier: ['Nouveau dossier', 'New document'],
  saveDraft: ['Enregistrer le brouillon', 'Save draft'],
  submit: ['Soumettre', 'Submit'],
  publish: ['Publier', 'Publish'],
  preview: ['Prévisualisation', 'Preview'],
  edit: ['Édition', 'Edit'],
  history: ['Historique', 'History'],
  comment: ['Commenter', 'Comment'],
  addComment: ['Ajouter un commentaire…', 'Add a comment…'],
  approve: ['Valider', 'Approve'],
  reject: ['Refuser', 'Reject'],
  sign: ['Signer', 'Sign'],
  refuse: ['Refuser', 'Refuse'],
  password: ['Mot de passe de signature', 'Signature password'],
  circuit: ['Circuit de signature', 'Signature workflow'],
  versions: ['Versions', 'Versions'],
  logout: ['Changer d’utilisateur', 'Switch user'],
  admin: ['Administration RH', 'HR Administration'],
  status: ['État', 'Status'],
  template: ['Modèle', 'Template'],
  requester: ['Demandeur', 'Requester'],
  date: ['Date', 'Date'],
  open: ['Ouvrir', 'Open'],
  none: ['Aucun élément.', 'Nothing yet.'],
  pdf: ['Exporter en PDF', 'Export PDF'],
  integrityOk: ['Intégrité vérifiée', 'Integrity verified'],
  integrityKo: ['Intégrité compromise !', 'Integrity broken!'],
};
export function dict(lang) {
  const i = lang === 'en' ? 1 : 0;
  return k => D[k]?.[i] ?? k;
}

// Traduction en ligne : L('texte fr', 'english text').
export const pick = lang => (fr, en) => (lang === 'en' ? en : fr);
// Messages stockés (historique) dans les deux langues.
export const bi = (fr, en) => JSON.stringify({ fr, en });
export function show(msg, lang) {
  if (msg && msg.startsWith('{"fr"')) {
    try {
      const m = JSON.parse(msg);
      return m[lang] ?? m.fr;
    } catch {}
  }
  return msg;
}
