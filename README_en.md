# Stelogy — HR Workspace (Hackathon Stelogy'26)

[README en français](./README.md)

Internal platform: import Word HR forms → AI-generated web form proposals → HR review and publication → data entry → approval → sequential signatures, one invitation at a time, in workflow order (without DocuSign) → history and PDF export.

## Getting Started

Prerequisite: **Node.js 22.5+** (built-in SQLite).

```
npm install
npm run dev        # http://localhost:3000
```

Check formatting of files recognized by Prettier across the project or format them:

```
npm run format:check
npm run format
```

Git-ignored files, Next.js-generated `AGENTS.md`, and template backups in `data/templates/` are excluded. If `TEMPLATES_DIR` points elsewhere in the project, add that directory to `.prettierignore`.

**Demo:** all accounts (employees and `hr@gmail.com`) use the shared password `12345` (the `DEMO_PASSWORD` variable; set `DEMO_PASSWORD=` to an empty value for a production installation). On the first startup, previously generated passwords are replaced once with this shared password.

Production installation: in the host terminal, set an account password (`--random` to generate one, `--stdin` to enter one):

```
node scripts/account.mjs franck.fangueiro@example.com
```

The command initializes the database if necessary and displays the password once. Use the account's actual email address if it has already been changed. To activate another account or reset its password, run the command again with its email address. Resetting a password revokes the account's sessions. Use the same `DB_PATH` as the server if a custom database path is configured. Share the password with the account holder through a private channel.

The main HR account uses `hr@gmail.com` as its login. On a fresh installation, `node scripts/account.mjs --hr` creates it with a random password. The `--stdin` option reads the chosen password from standard input. Credentials are specific to each database. An administrator can set the account's notification email address under **Employees**.

For notifications, configure SMTP and set `BASE_URL` to the production HTTPS address. Copy `.env.example` to `.env.local` (AI API keys, SMTP).

## Public Demo (Signing from a Phone)

To allow an external participant (e.g. a jury member) to receive a real invitation and sign from their phone:

1. **Real emails**: `powershell -ExecutionPolicy Bypass -File scripts/smtp-setup.ps1` (Gmail: app password, https://myaccount.google.com/apppasswords; password input is masked and the password remains in `.env.local`). Restart `npm run dev`.
2. **Tunnel**: run `winget install Cloudflare.cloudflared` once, start the application, then run `powershell -ExecutionPolicy Bypass -File scripts/tunnel.ps1`. The `https://….trycloudflare.com` address is written to `BASE_URL`: subsequent emails point to the tunnel. Ctrl+C closes the tunnel and restores the local `BASE_URL`.
3. Only pages accessed through email links (`/sign/…`, password resets) are served over the Internet (`proxy.js`); the full application remains local.
4. **First login**: a signer whose account has never been used first chooses a password through their personal link (the account is activated and the signer is logged in), then reviews and signs the document.
5. **Without email**: in the case, click the **QR** button next to the pending step. A new personal link is displayed as a QR code to scan with a phone (the previous link is revoked).

## Docker

Prerequisites: Docker Desktop (Windows/macOS) or Docker Engine. In the project directory (PowerShell or terminal):

```
copy .env.docker.example .env.docker     # Linux/macOS: cp; optional (AI keys, SMTP, BASE_URL)
docker compose up -d --build              # http://localhost:3000
docker compose logs -f app                # logs
docker compose down                       # stop (data is preserved)
```

- Data is persisted in the `stelogy-data` volume (`/data`: `stelogy.db` + `templates/`). To start from scratch: `docker compose down -v`.
- Accounts: `docker compose exec app node scripts/account.mjs --hr` (or an employee's email address).
- Alternative port: `$env:PORT=8080; docker compose up -d` (PowerShell) or `PORT=8080 docker compose up -d`.
- **Ollama in Docker**: `docker compose --profile ollama up -d`, then `docker compose exec ollama ollama pull qwen3:14b`; under **Settings → Ollama**, set the URL to `http://ollama:11434/v1`.
- **Ollama on the host machine**: URL `http://host.docker.internal:11434/v1`.
- Public tunnel: start the tunnel to `http://localhost:3000` as usual and set its URL in `BASE_URL` (`.env.docker`), then run `docker compose up -d`.

## AI Model Selection

**Settings** (admin): provider, model, API key, and a “Test” button.

- **Anthropic (Claude)**: `claude-opus-5-5` (default), `claude-sonnet-5-5`, `claude-haiku-5-5`.
- **OpenAI-compatible**: OpenAI, Mistral, Groq, LM Studio… (URL + API key).
- **Ollama** (local, no API key): e.g. `qwen3:14b`, URL `http://localhost:11434/v1`.
- **Offline**: reference proposals for RH1, RH2, RH8, RH9, RH10.

The model's response is validated before being presented: unknown field types are replaced, conditions referencing nonexistent fields are removed, **email addresses not present in the source document are removed**, and unknown required/optional status is marked as “Undetermined”. Everything is listed under “Issues Flagged by the Analysis”. Test documents: `docs/test-docs/`.

## Demo Walkthrough

1. Log in as **Franck FANGUEIRO (HR Director, HR Admin)** using his account email address and password. Accounts use names from Stelogy's corporate presentation and forms, with fictional `@example.com` email addresses.
2. **Templates** → import a `.docx` file (or select “Load the 5 Reference Forms”). The Rh10 file is presented as **two** forms (RH9 + RH10).
3. Open a template: resolve fields marked “Undetermined?”, review the workflow, tick the confirmation checkbox, and click **Publish**. The _Preview_ tab allows conditional logic to be tested; the _JSON_ tab is also available.
4. **Employees**: replace fictional email addresses with real ones (or disposable email addresses) if necessary — email addresses are never inferred from the Word document.
5. As **Franck FANGUEIRO** (HR) → **Cases › New** → fill in and submit the form. Only HR staff and administrators can create templates and initiate workflows. A signer can only view the document after receiving an invitation (or if they created it). Filters: _All / In Progress / Signed_. Signatures are displayed as statuses, without images.
6. Franck approves (or rejects) the case → the version is frozen and a SHA-256 hash is generated → the first signer is invited.
7. Each signer signs through their personal email link by drawing their signature and clicking “Sign”. Recording a signature triggers the next invitation. A person assigned to two roles receives two invitations and makes a separate decision at each step. Signing within the application uses the signature drawing and password configured under **My Signature**. A rejection (mandatory comment) stops the workflow, archives the version as failed along with the comment, and returns the case to HR as a draft for a new version.
8. Completed case → **Export to PDF**.

To start from scratch (new accounts, no cases): stop the application and delete `data/stelogy.db*`.

## Template Backup (JSON)

Each template (AI-generated, imported from Word, or created with the manual form builder) is also written to `data/templates/<CODE>/v<version>-<date>.json` upon creation, every save, publication, and archiving. Deleting a draft also deletes its file.
On startup, files missing from the local database are reimported. `data/templates` is ignored by Git: back it up separately to share templates or rebuild a lost database. The directory can be changed using `TEMPLATES_DIR`; if it points elsewhere in the project, add that directory to `.gitignore`.

## Project Structure

- `data/forms/*.json` — structured proposals for the 5 forms (fields, required/optional/undetermined status, explicit/inferred/uncertain status, conditions, workflow).
- `lib/llm.js` — multi-provider AI analysis, prompt, proposal validation and normalization.
- `lib/actions.js` — submission, approval, sequential signatures, rejection → return to HR, cancellation, reminders.
- `lib/db.js` — SQLite (`data/stelogy.db`), hash-chained audit log (tamper detection).

## Template Library: Search and Official Sources

- **Fuzzy search** (Templates page, no AI, works offline): text normalization (accents, case), words split into trigrams and compared using the Dice coefficient, IDF weighting, a small HR synonym dictionary, and template keywords (`keywords`). Queries such as “formaton”, “modif situation”, and “rh8” find the correct template. Code: `lib/search.js`.
- **Semantic search (AI)**: the “Search by Meaning” checkbox — the AI receives a compact catalog (codes, titles, labels) and ranks templates that address the same need, providing a reason. Maximum response time: 30 seconds; otherwise, fuzzy search results are retained. Code: `lib/semantic.js`.
- **Duplicate prevention**: before selecting “Generate Template”, similar existing templates are suggested (Open / Use). The “Generate Anyway” option remains available.
- **Official sources**: during generation (checkbox selected by default) and through “Check Compliance (AI)” on an existing template, the AI identifies the legal basis (French Labour Code, GDPR…), mandatory notices to print (displayed at the bottom of the form), points requiring attention, and missing fields (which can be added in one click). URLs are retained only if they belong to official domains (service-public.fr, legifrance.gouv.fr, code.travail.gouv.fr, urssaf.fr, cnil.fr…) and are verified with a single request; otherwise, a search link to the French Digital Labour Code is provided. Code: `lib/legal.js`.
