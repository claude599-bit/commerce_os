import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck, Store, WifiOff } from 'lucide-react';
import { authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  isAuthenticated: boolean;
  userEmail?: string | null;
  onBusinessCreated: () => Promise<void>;
}

export const OnboardingView: React.FC<Props> = ({
  isAuthenticated,
  userEmail,
  onBusinessCreated,
}) => {
  const [name, setName] = useState('Épicerie Mfoundi Express');
  const [businessType, setBusinessType] = useState('Épicerie / Alimentation');
  const [city, setCity] = useState('Yaoundé');
  const [phone, setPhone] = useState('+237 677 00 11 22');
  const [branchName, setBranchName] = useState('Boutique Principale');
  const [registerName, setRegisterName] = useState('Caisse Comptoir');
  const [seedDemo, setSeedDemo] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de connexion Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authFetch('/api/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name,
          businessType,
          city,
          phone,
          branchName,
          registerName,
          seedDemo,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Impossible de créer le commerce.');
      }
      await onBusinessCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between gap-8">
        <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          COMMERCE OS
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => logOut()}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              Déconnexion ({userEmail})
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="text-xs font-semibold tracking-wide text-teal-700">
            Cameroun · FCFA (XAF) · Mobile & Desktop
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 text-balance leading-tight">
            Chaque vente est suivie. Chaque mouvement est traçable. Chaque journée se termine par un bilan fiable.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Centralisez vos ventes comptant ou à crédit, votre caisse espèces et Mobile Money, vos achats fournisseurs au coût moyen pondéré, et continuez d’encaisser même en cas de coupure réseau.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <Store className="w-5 h-5 text-teal-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Caisse & Stock CMP</div>
              <p className="mt-1 text-xs text-slate-500">
                Décrémentation atomique et valorisation au coût moyen pondéré.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <ShieldCheck className="w-5 h-5 text-teal-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Contrôle d’équipe</div>
              <p className="mt-1 text-xs text-slate-500">
                Plafonds de remise, crédit client, clôture de caisse et journal d’audit.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <WifiOff className="w-5 h-5 text-teal-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Hors ligne contrôlé</div>
              <p className="mt-1 text-xs text-slate-500">
                Catalogue en cache et file locale idempotente dès la reprise réseau.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
            {!isAuthenticated ? (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Accéder à votre commerce</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Connectez-vous avec Google pour ouvrir votre espace propriétaire ou rejoindre votre équipe invitée.
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleLogin}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-3 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <span>{loading ? 'Connexion en cours...' : 'Continuer avec Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-slate-500 leading-relaxed">
                  Si un propriétaire vous a déjà invité avec votre adresse e-mail, votre accès s’activera automatiquement dès la connexion.
                </p>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Créer votre premier commerce</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    L’établissement principal, la caisse par défaut et les catégories de dépenses seront initialisés en FCFA (XAF).
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nom commercial *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Activité
                    </label>
                    <input
                      type="text"
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ville
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Téléphone
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Établissement principal
                    </label>
                    <input
                      type="text"
                      required
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Registre de caisse par défaut
                  </label>
                  <input
                    type="text"
                    required
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedDemo}
                    onChange={(e) => setSeedDemo(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                  />
                  <div className="text-xs text-slate-700">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                      Charger un exemple réaliste (Yaoundé)
                    </span>
                    <span className="block mt-0.5 text-slate-500">
                      Inclut 10 produits de proximité, stock initial, clients à crédit, fournisseur, caisse ouverte et ventes du jour.
                    </span>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <span>{loading ? 'Création en cours...' : 'Créer le commerce et démarrer'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
