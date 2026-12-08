# Stelogy — HR Workspace (Hackathon Stelogy'26)

[English README](./README_en.md)

Plateforme interne : import de formulaires RH Word → proposition de formulaire web par IA → vérification et publication par les RH → saisie → validation → signatures séquentielles, une invitation à la fois, dans l’ordre des étapes (sans DocuSign) → historique et export PDF.

## Lancer

Prérequis : **Node.js 22.5+** (SQLite intégré à Node).

```
npm install
npm run dev        # http://localhost:3000
```

Vérifier le formatage des fichiers reconnus par Prettier dans le projet ou les reformater :

```
npm run format:check
npm run format
```

Les fichiers ignorés par Git, `AGENTS.md` généré par Next.js et les sauvegardes de modèles dans `data/templates/` sont exclus. Si `TEMPLATES_DIR` pointe ailleurs dans le projet, ajouter ce répertoire à `.prettierignore`.

**Démo :** tous les comptes (employés et `hr@gmail.com`) se connectent avec le mot de passe commun `12345` (variable `DEMO_PASSWORD` ; `DEMO_PASSWORD=` vide pour une vraie installation). Au premier démarrage, les mots de passe générés auparavant sont remplacés une fois par ce mot de passe commun.

Installation réelle : dans le terminal de l’hôte, définir le mot de passe d’un compte (`--random` pour en générer un, `--stdin` pour le saisir) :

```
node scripts/account.mjs franck.fangueiro@example.com
```

La commande initialise la base si nécessaire et affiche le mot de passe une fois. Utiliser l’adresse réelle du compte si elle a déjà été modifiée. Pour activer un autre compte ou renouveler son mot de passe, relancer la commande avec son adresse. Un renouvellement révoque ses sessions. Utiliser le même `DB_PATH` que le serveur si la base est personnalisée. Transmettre le mot de passe à son titulaire par un canal privé.

Le compte principal RH utilise l’identifiant `hr@gmail.com`. Sur une nouvelle installation, `node scripts/account.mjs --hr` le crée avec un mot de passe aléatoire. L’option `--stdin` lit le mot de passe choisi sur l’entrée standard. Les identifiants sont propres à chaque base. Un administrateur peut renseigner l’adresse de notification du compte dans **Employés**.

Pour les notifications, configurer SMTP et définir `BASE_URL` avec l’adresse HTTPS de production. Copier `.env.example` en `.env.local` (clés d'IA, SMTP).

## Démo en public (signature depuis un téléphone)

Pour qu'une personne extérieure (ex. un membre du jury) reçoive une vraie invitation et signe depuis son téléphone :

1. **E-mails réels** : `powershell -ExecutionPolicy Bypass -File scripts/smtp-setup.ps1` (Gmail : mot de passe d'application, https://myaccount.google.com/apppasswords ; le mot de passe est saisi masqué et reste dans `.env.local`). Redémarrer `npm run dev`.
2. **Tunnel** : `winget install Cloudflare.cloudflared` (une fois), application démarrée, puis `powershell -ExecutionPolicy Bypass -File scripts/tunnel.ps1`. L'adresse `https://….trycloudflare.com` est écrite dans `BASE_URL` : les e-mails envoyés ensuite pointent vers le tunnel. Ctrl+C ferme le tunnel et remet `BASE_URL` en local.
3. Depuis Internet, seules les pages ouvertes depuis un e-mail (`/sign/…`, réinitialisations) sont servies (`proxy.js`) ; l'application complète reste locale.
4. **Première connexion** : un signataire dont le compte n'a jamais servi choisit d'abord son mot de passe depuis son lien personnel (compte activé, connecté), puis consulte et signe le document.
5. **Sans e-mail** : dans le dossier, bouton **QR** à côté de l’étape en attente : nouveau lien personnel affiché en QR code, à scanner au téléphone (l’ancien lien est révoqué).

## Docker

Prérequis : Docker Desktop (Windows/macOS) ou Docker Engine. Dans le dossier du projet (PowerShell ou terminal) :

```
copy .env.docker.example .env.docker     # Linux/macOS : cp ; facultatif (clés IA, SMTP, BASE_URL)
docker compose up -d --build              # http://localhost:3000
docker compose logs -f app                # journaux
docker compose down                       # arrêter (les données restent)
```

- Données persistantes dans le volume `stelogy-data` (`/data` : `stelogy.db` + `templates/`). Repartir de zéro : `docker compose down -v`.
- Comptes : `docker compose exec app node scripts/account.mjs --hr` (ou l'e-mail d'un employé).
- Autre port : `$env:PORT=8080; docker compose up -d` (PowerShell) ou `PORT=8080 docker compose up -d`.
- **Ollama dans Docker** : `docker compose --profile ollama up -d`, puis `docker compose exec ollama ollama pull qwen3:14b` ; dans **Paramètres → Ollama**, URL `http://ollama:11434/v1`.
- **Ollama sur la machine hôte** : URL `http://host.docker.internal:11434/v1`.
- Tunnel public : lancer le tunnel vers `http://localhost:3000` comme d'habitude et mettre son URL dans `BASE_URL` (`.env.docker`), puis `docker compose up -d`.

## Choix du modèle d'IA

**Paramètres** (admin) : fournisseur, modèle, clé API, bouton « Tester ».

- **Anthropic (Claude)** : `claude-opus-5-5` (par défaut), `claude-sonnet-5-5`, `claude-haiku-5-5`.
- **Compatible OpenAI** : OpenAI, Mistral, Groq, LM Studio… (URL + clé).
- **Ollama** (local, sans clé) : ex. `qwen3:14b`, URL `http://localhost:11434/v1`.
- **Hors ligne** : propositions de référence pour RH1, RH2, RH8, RH9, RH10.

La réponse du modèle est contrôlée avant d'être proposée : types inconnus remplacés, conditions vers des champs inexistants retirées, **adresses e-mail absentes du document supprimées**, obligation inconnue → « Indéterminé ». Tout est listé dans « Points signalés par l'analyse ». Documents de test : `docs/test-docs/`.

## Parcours de démo

1. Se connecter en **Franck FANGUEIRO (DRH, Admin RH)** avec son e-mail et son mot de passe de compte. Les comptes reprennent les noms de la présentation institutionnelle Stelogy et des formulaires ; adresses fictives `@example.com`.
2. **Modèles** → importer un `.docx` (ou « Charger les 5 formulaires de référence »). Le fichier Rh10 est proposé en **deux** formulaires (RH9 + RH10).
3. Ouvrir un modèle : décider les champs « Indéterminé ? », vérifier le circuit, cocher la confirmation, **Publier**. Onglets _Prévisualisation_ (conditions testables) et _JSON_.
4. **Employés** : remplacer les adresses fictives par de vraies adresses (ou des boîtes jetables) si besoin — jamais déduites du Word.
5. En **Franck FANGUEIRO** (RH) → **Dossiers › Nouveau** → remplir, soumettre. Seuls les RH/admins créent des modèles et lancent des processus ; un signataire ne voit le document qu’à partir de son invitation (ou s’il l’a créé). Filtres _Tous / En cours / Signés_ ; les signatures sont affichées sous forme de statuts, sans image.
6. Franck valide (ou refuse) → gel de la version + empreinte SHA-256 → invitation du 1er signataire.
7. Chaque signataire signe via son lien e-mail personnel en dessinant sa signature puis en cliquant sur « Signer ». Une signature enregistrée déclenche l’invitation suivante. Une même personne désignée pour deux rôles reçoit deux invitations et décide séparément pour chaque étape. La signature depuis l’application utilise le dessin et le mot de passe définis dans **Ma signature**. Un refus (commentaire obligatoire) arrête le circuit, archive la version comme échouée avec le commentaire, et le dossier revient au RH en brouillon pour une nouvelle version.
8. Dossier terminé → **Exporter en PDF**.

Pour repartir de zéro (nouveaux comptes, aucun dossier) : arrêter l'application et supprimer `data/stelogy.db*`.

## Sauvegarde des modèles (JSON)

Chaque modèle (IA, import Word, constructeur manuel) est aussi écrit dans `data/templates/<CODE>/v<version>-<date>.json`, à la création, à chaque enregistrement, à la publication et à l'archivage ; la suppression d'un brouillon supprime son fichier.
Au démarrage, les fichiers absents de la base locale sont réimportés. Le dossier `data/templates` est ignoré par Git : sauvegardez-le séparément pour partager les modèles ou reconstruire une base perdue. Le dossier est modifiable via `TEMPLATES_DIR` ; s'il pointe ailleurs dans le projet, ajoutez ce répertoire à `.gitignore`.

## Structure

- `data/forms/*.json` — propositions structurées des 5 formulaires (champs, obligatoire/facultatif/indéterminé, explicite/déduit/incertain, conditions, circuit).
- `lib/llm.js` — analyse IA multi-fournisseurs, prompt, contrôle et normalisation de la proposition.
- `lib/actions.js` — soumission, validation, signatures séquentielles, refus → retour RH, annulation, relance.
- `lib/db.js` — SQLite (`data/stelogy.db`), journal chaîné par empreintes (détection des modifications).

## Bibliothèque de modèles : recherche et sources officielles

- **Recherche floue** (page Modèles, sans IA, fonctionne hors ligne) : texte normalisé (accents, casse), mots découpés en trigrammes et comparés (Dice), pondération IDF, petit dictionnaire de synonymes RH, mots-clés des modèles (`keywords`). « formaton », « modif situation », « rh8 » trouvent le bon modèle. Code : `lib/search.js`.
- **Par le sens (IA)** : case « par le sens » — l'IA reçoit un catalogue compact (code, titre, libellés) et classe les modèles qui répondent au même besoin, avec une raison. Délai max 30 s, sinon on garde la recherche floue. Code : `lib/semantic.js`.
- **Anti-doublons** : avant « Générer le modèle », les modèles proches existants sont proposés (Ouvrir / Utiliser) ; « générer quand même » reste possible.
- **Sources officielles** : à la génération (case cochée par défaut) et via « Vérifier la conformité (IA) » sur un modèle existant, l'IA indique la base légale (Code du travail, RGPD…), les mentions à imprimer (affichées en bas du formulaire), les points d'attention et les champs manquants (ajout en un clic). Les URL ne sont gardées que sur des domaines officiels (service-public.fr, legifrance.gouv.fr, code.travail.gouv.fr, urssaf.fr, cnil.fr…) et vérifiées par une seule requête ; sinon, lien de recherche sur le Code du travail numérique. Code : `lib/legal.js`.
