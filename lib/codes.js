// Le fichier Word « Rh10 » contient deux formulaires titrés « Rh9 – Demande de formation » et
// « Rh10 – Evaluation de la formation » : ils sont numérotés RH10.1 et RH10.2 dans l'application.
const ALIAS = { RH9: 'RH10.1', RH10: 'RH10.2' };
export const canonCode = (n) => { const c = `RH${String(n).replace(/^rh\s?/i, '')}`.toUpperCase(); return ALIAS[c] || c; };
export const REFERENCE_CODES = ['RH1', 'RH2', 'RH8', 'RH10.1', 'RH10.2'];
