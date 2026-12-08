import { requireAdmin, getT } from '@/lib/session';
import { getLlmConfig, PROVIDERS } from '@/lib/llm';
import { saveLlmSettings } from '@/lib/actions';
import LlmTest from '@/components/LlmTest';
import ProviderFields from '@/components/ProviderFields';

export default async function Settings() {
  await requireAdmin();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const cfg = getLlmConfig();
  const masked = cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : '';
  return (
    <>
      <div className="crumb">Workspace / {t('settings')}</div>
      <h1>{t('settings')}</h1>
      <p className="sub">
        {L(
          'Modèle d’IA utilisé pour analyser les documents Word importés.',
          'AI model used to analyse imported Word documents.',
        )}
      </p>
      <form
        key={`${cfg.provider}|${cfg.model}|${cfg.baseUrl}|${cfg.keySource}|${cfg.fallback}`}
        action={saveLlmSettings}
        className="card"
      >
        <h2>✦ {L('Analyse IA', 'AI analysis')}</h2>
        <ProviderFields
          lang={lang}
          providers={PROVIDERS}
          initial={{ provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl }}
        />
        <label className="f">
          {L('Clé API', 'API key')}{' '}
          {cfg.keySource === 'env' && (
            <span className="badge b-info">{L('lue dans .env.local', 'read from .env.local')}</span>
          )}
          {cfg.keySource === 'settings' && (
            <span className="badge b-success">
              {L('enregistrée', 'saved')} ({masked})
            </span>
          )}
        </label>
        <input
          type="password"
          name="apiKey"
          placeholder={
            cfg.apiKey
              ? L(
                  'Laisser vide pour conserver la clé actuelle',
                  'Leave empty to keep the current key',
                )
              : 'sk-…'
          }
          autoComplete="off"
        />
        {cfg.keySource === 'settings' && (
          <label className="opts" style={{ marginTop: 6 }}>
            <input type="checkbox" name="clearKey" />{' '}
            {L('Supprimer la clé enregistrée', 'Delete the saved key')}
          </label>
        )}
        <label className="opts" style={{ marginTop: 14 }}>
          <input type="checkbox" name="fallback" defaultChecked={cfg.fallback} />{' '}
          {L(
            'En cas d’échec ou sans clé, utiliser les propositions de référence (RH1, RH2, RH8, RH9, RH10)',
            'If the analysis fails or there is no key, use the reference proposals (RH1, RH2, RH8, RH9, RH10)',
          )}
        </label>
        <p className="small muted">
          {L(
            'Seuls des modèles vierges sont envoyés au modèle (aucune donnée de dossier). La clé est stockée dans la base locale ; préférez',
            'Only blank templates are sent to the model (no request data). The key is stored in the local database; in production prefer',
          )}{' '}
          <code>.env.local</code>.
        </p>
        <button className="btn">{L('Enregistrer', 'Save')}</button>
      </form>
      <LlmTest lang={lang} />
    </>
  );
}
