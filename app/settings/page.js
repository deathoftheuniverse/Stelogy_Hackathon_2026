import { requireAdmin, getT } from '@/lib/session';
import { getLlmConfig, PROVIDERS } from '@/lib/llm';
import { saveLlmSettings } from '@/lib/actions';
import LlmTest from '@/components/LlmTest';
import ProviderFields from '@/components/ProviderFields';

export default async function Settings() {
  await requireAdmin();
  const { t } = await getT();
  const cfg = getLlmConfig();
  const masked = cfg.apiKey ? `••••${cfg.apiKey.slice(-4)}` : '';
  return (
    <>
      <div className="crumb">Workspace / {t('settings')}</div>
      <h1>{t('settings')}</h1>
      <p className="sub">Modèle d’IA utilisé pour analyser les documents Word importés.</p>
      <form key={`${cfg.provider}|${cfg.model}|${cfg.baseUrl}|${cfg.keySource}|${cfg.fallback}`} action={saveLlmSettings} className="card">
        <h2>✦ Analyse IA</h2>
        <ProviderFields providers={PROVIDERS} initial={{ provider: cfg.provider, model: cfg.model, baseUrl: cfg.baseUrl }} />
        <label className="f">Clé API {cfg.keySource === 'env' && <span className="badge b-info">lue dans .env.local</span>}{cfg.keySource === 'settings' && <span className="badge b-success">enregistrée ({masked})</span>}</label>
        <input type="password" name="apiKey" placeholder={cfg.apiKey ? 'Laisser vide pour conserver la clé actuelle' : 'sk-…'} autoComplete="off" />
        {cfg.keySource === 'settings' && <label className="opts" style={{ marginTop: 6 }}><input type="checkbox" name="clearKey" /> Supprimer la clé enregistrée</label>}
        <label className="opts" style={{ marginTop: 14 }}>
          <input type="checkbox" name="fallback" defaultChecked={cfg.fallback} /> En cas d’échec ou sans clé, utiliser les propositions de référence (RH1, RH2, RH8, RH9, RH10)
        </label>
        <p className="small muted">Seuls des modèles vierges sont envoyés au modèle (aucune donnée de dossier). La clé est stockée dans la base locale ; préférez <code>.env.local</code> en production.</p>
        <button className="btn">Enregistrer</button>
      </form>
      <LlmTest />
    </>
  );
}
