# Stelogy — HR Workspace (Hackathon Stelogy'26)

Plateforme interne : import de formulaires RH Word → proposition de formulaire web par IA → vérification et publication par les RH → saisie → validation → signatures séquentielles (sans DocuSign) → historique et export PDF.

## Lancer
Prérequis : **Node.js 22.5+** (SQLite intégré à Node).
```
npm install
npm run dev        # http://localhost:3000
```
Optionnel : copier `.env.example` en `.env.local` (clé Claude, SMTP).

## Parcours de démo
1. Se connecter en **Claire Martin (Admin RH)** — choix d'utilisateur, pas d'authentification réelle.
2. **Modèles** → importer un `.docx` (ou « Charger les 5 formulaires de référence »). Le fichier Rh10 est proposé en **deux** formulaires (RH9 + RH10).
3. Ouvrir un modèle : décider les champs « Indéterminé ? », vérifier le circuit, cocher la confirmation, **Publier**. Onglets *Prévisualisation* (conditions testables) et *JSON*.
4. **Employés** : renseigner les e-mails manquants (DRH, DAF…) — jamais déduits du Word.
5. Se connecter en **Hugo Bernard** → **Ma signature** (dessin + mot de passe) → **Dossiers › Nouveau** → remplir, soumettre.
6. Claire valide (ou refuse) → gel de la version + empreinte SHA-256 → invitation du 1er signataire.
7. Chaque signataire signe dans l'app ou via son lien e-mail personnel (mot de passe de signature exigé). Un refus arrête le circuit.
8. Dossier terminé → **Exporter en PDF**.

## Structure
- `data/forms/*.json` — propositions structurées des 5 formulaires (champs, obligatoire/facultatif/indéterminé, explicite/déduit/incertain, conditions, circuit).
- `lib/llm.js` — analyse : Claude (`claude-opus-5-5`) si `ANTHROPIC_API_KEY`, sinon propositions de référence.
- `lib/actions.js` — soumission, validation, signatures séquentielles, refus, annulation, relance.
- `lib/db.js` — SQLite (`data/stelogy.db`), journal chaîné par empreintes (détection des modifications).
