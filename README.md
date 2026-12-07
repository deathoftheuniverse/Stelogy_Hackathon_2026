# Stelogy — HR Workspace (Hackathon Stelogy'26)

Plateforme interne : import de formulaires RH Word → proposition de formulaire web par IA → vérification et publication par les RH → saisie → validation → signatures par niveaux hiérarchiques, du bas vers le Directeur général, en parallèle au sein d'un niveau (sans DocuSign) → historique et export PDF.

## Lancer
Prérequis : **Node.js 22.5+** (SQLite intégré à Node).
```
npm install
npm run dev        # http://localhost:3000
```
Optionnel : copier `.env.example` en `.env.local` (clés d'IA, SMTP).

## Choix du modèle d'IA
**Paramètres** (admin) : fournisseur, modèle, clé API, bouton « Tester ».
- **Anthropic (Claude)** : `claude-opus-5-5` (par défaut), `claude-sonnet-5-5`, `claude-haiku-5-5`.
- **Compatible OpenAI** : OpenAI, Mistral, Groq, LM Studio… (URL + clé).
- **Ollama** (local, sans clé) : ex. `qwen3:14b`, URL `http://localhost:11434/v1`.
- **Hors ligne** : propositions de référence pour RH1, RH2, RH8, RH9, RH10.

La réponse du modèle est contrôlée avant d'être proposée : types inconnus remplacés, conditions vers des champs inexistants retirées, **adresses e-mail absentes du document supprimées**, obligation inconnue → « Indéterminé ». Tout est listé dans « Points signalés par l'analyse ». Documents de test : `docs/test-docs/`.

## Parcours de démo
1. Se connecter en **Franck FANGUEIRO (DRH, Admin RH)** — choix d'utilisateur, pas d'authentification réelle. Les comptes reprennent les noms de la présentation institutionnelle Stelogy et des formulaires ; adresses fictives `@example.com`.
2. **Modèles** → importer un `.docx` (ou « Charger les 5 formulaires de référence »). Le fichier Rh10 est proposé en **deux** formulaires (RH9 + RH10).
3. Ouvrir un modèle : décider les champs « Indéterminé ? », vérifier le circuit, cocher la confirmation, **Publier**. Onglets *Prévisualisation* (conditions testables) et *JSON*.
4. **Employés** : remplacer les adresses fictives par de vraies adresses (ou des boîtes jetables) si besoin — jamais déduites du Word.
5. Se connecter en **Muriel COULANGES** (demandeuse) → **Ma signature** (dessin + mot de passe) → **Dossiers › Nouveau** → remplir, soumettre.
6. Franck valide (ou refuse) → gel de la version + empreinte SHA-256 → invitation du 1er signataire.
7. Chaque signataire signe dans l'app ou via son lien e-mail personnel (mot de passe de signature exigé). Les signataires d'un même niveau (ex. DRH et DAF) sont invités en même temps ; le niveau suivant démarre quand tous ont signé. Un refus (commentaire obligatoire) arrête le circuit, archive la version comme échouée avec le commentaire, et le dossier revient au RH en brouillon pour une nouvelle version.
8. Dossier terminé → **Exporter en PDF**.

Pour repartir de zéro (nouveaux comptes, aucun dossier) : arrêter l'application et supprimer `data/stelogy.db*`.

## Structure
- `data/forms/*.json` — propositions structurées des 5 formulaires (champs, obligatoire/facultatif/indéterminé, explicite/déduit/incertain, conditions, circuit).
- `lib/llm.js` — analyse IA multi-fournisseurs, prompt, contrôle et normalisation de la proposition.
- `lib/actions.js` — soumission, validation, signatures par niveaux (parallèle), refus → retour RH, annulation, relance.
- `lib/db.js` — SQLite (`data/stelogy.db`), journal chaîné par empreintes (détection des modifications).
