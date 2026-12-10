# COMMERCE OS — Mise en production (Vercel + Supabase PostgreSQL + Firebase)

> État actuel : l'application est **déployée en production** sur Vercel
> (`https://commerce-os-vert.vercel.app`), build **Ready**, API Express serverless
> opérationnelle (`/api/health` → 200, routes protégées → 401 sans jeton).
> Il reste à brancher la base de données et le service account Firebase Admin.

Ce guide couvre les seules opérations qui nécessitent votre compte personnel
(Supabase + Firebase Console). Aucun secret ne doit être committé dans Git.

---

## 0. Ce qui est déjà fait (aucune action requise)

- Déploiement Vercel `commerce-os` (compte `tchoumbaclaude2-4521`), branche `main`.
- Express servi en fonction Fluid (`api/index.ts`), frontend Vite/PWA servi par le CDN (`dist/`).
- Correctifs de compatibilité serverless :
  - import JSON → module TypeScript (`src/lib/firebase-applet-config.ts`) ;
  - `jose@5` épinglé via `overrides` pour `jwks-rsa` (CJS) ;
- Support TLS/port/pool PostgreSQL (`SQL_SSL`, `SQL_PORT`, `SQL_POOL_MAX`).
- Données de démonstration supprimées (aucun produit/client/vente fictif).
- Migration SQL de référence générée depuis le code : `drizzle/0000_striped_revanche.sql`.
  ⚠️ Le fichier historique `commerce_os_schema_postgresql_v1.sql` est **périmé**
  (table `users` absente, colonnes `invited_*` manquantes) — ne pas l'utiliser.

---

## 1. Créer la base PostgreSQL sur Supabase

1. Ouvrir <https://supabase.com/dashboard> et se connecter.
2. **New project** :
   - Nom : `commerce-os`
   - Mot de passe base de données : générer un mot de passe fort et **le conserver**
     (il servira dans `SQL_PASSWORD`).
   - Région : la plus proche (ex. `eu-west-3` / `eu-central-1`).
   - Plan : Free est suffisant pour démarrer.
3. Attendre la fin du provisionnement (~2 minutes).

## 2. Récupérer les paramètres de connexion

Dans Supabase : **Project Settings → Database → Connection string**.
Utiliser la **Session pooler** (recommandé pour Vercel, car les connexions
« Direct » sont IPv6-only sur les nouveaux projets et Vercel sort en IPv4) :

| Variable Vercel | Valeur à récupérer |
|---|---|
| `SQL_HOST` | `aws-0-<region>.pooler.supabase.com` |
| `SQL_PORT` | `5432` (session pooler) |
| `SQL_USER` | `postgres.<project-ref>` |
| `SQL_PASSWORD` | le mot de passe choisi à l'étape 1 |
| `SQL_DB_NAME` | `postgres` |
| `SQL_SSL` | `true` |
| `SQL_POOL_MAX` | `5` (raisonnable pour une fonction serverless) |

## 3. Appliquer le schéma (migration Drizzle)

**Option A — Dashboard Supabase (recommandée, sans outil) :**
1. Supabase → **SQL Editor → New query**.
2. Coller **tout** le contenu de `drizzle/0000_striped_revanche.sql`.
3. **Run**. Les 28 tables, 10 enums et index sont créés.

**Option B — drizzle-kit en local :**
```powershell
cd commerce_os
# créer un .env local (jamais committé) avec SQL_HOST, SQL_PORT, SQL_USER,
# SQL_PASSWORD, SQL_DB_NAME, SQL_SSL=true, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD
bunx drizzle-kit push --config=src/db/drizzle.config.ts
```

> Ne jamais exécuter `commerce_os_schema_postgresql_v1.sql` : il ne correspond
> plus au code (voir section 0).

## 4. Générer le service account Firebase Admin

Le serveur vérifie les jetons Firebase avec le SDK Admin. Sans ces identifiants,
toutes les routes authentifiées renverront une erreur.

1. Ouvrir <https://console.firebase.google.com/project/upbeat-idiom-k01dl/settings/serviceaccounts/adminsdk>
   (projet `upbeat-idiom-k01dl`).
2. Cliquer **Generate new private key** → télécharger le fichier JSON.
   ⚠️ Ce fichier est un secret : ne pas le committer, ne pas le partager.
3. En extraire trois valeurs, qui deviendront des variables Vercel :

| Variable Vercel | Champ du JSON |
|---|---|
| `FIREBASE_PROJECT_ID` | `project_id` |
| `FIREBASE_CLIENT_EMAIL` | `client_email` |
| `FIREBASE_PRIVATE_KEY` | `private_key` |

`private_key` est une chaîne multi-lignes. Dans Vercel (dashboard ou CLI),
coller la clé **sur une seule ligne en conservant les `\n` littéraux** :
`"-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"`.
Le code convertit automatiquement `\n` en retours à la ligne réels.

## 5. Autoriser le domaine Vercel dans Firebase Authentication

Sans cette étape, le bouton « Continuer avec Google » affiche
`Firebase: Error (auth/unauthorized-domain)`.

1. Ouvrir <https://console.firebase.google.com/project/upbeat-idiom-k01dl/authentication/settings>
2. Section **Authorized domains → Add domain**, ajouter :
   - `commerce-os-vert.vercel.app`
   - `commerce-os-tchoumbaclaude2-4521.vercel.app` (alias secondaire)
3. Enregistrer.

## 6. Configurer les variables d'environnement sur Vercel

**Depuis le dashboard :** Project `commerce-os` → Settings → Environment Variables
→ ajouter chaque variable ci-dessous pour l'environnement **Production** (et
Preview si souhaité).

**Ou via la CLI (à exécuter dans `commerce_os/`) :**
```powershell
vercel env add SQL_HOST production
vercel env add SQL_PORT production
vercel env add SQL_USER production
vercel env add SQL_PASSWORD production
vercel env add SQL_DB_NAME production
vercel env add SQL_SSL production
vercel env add SQL_POOL_MAX production
vercel env add FIREBASE_PROJECT_ID production
vercel env add FIREBASE_CLIENT_EMAIL production
vercel env add FIREBASE_PRIVATE_KEY production
```

Variables optionnelles : `GEMINI_API_KEY`, `APP_URL`.

## 7. Redéployer et vérifier

```powershell
cd commerce_os
vercel deploy --prod
```

Contrôles :
1. `curl.exe -i https://commerce-os-vert.vercel.app/api/health` → `HTTP 200` + JSON.
2. Ouvrir l'application → « Continuer avec Google » → connexion → création du
   premier commerce (aucune donnée de démonstration n'est injectée).
3. En cas d'erreur : `vercel logs --deployment <url-du-deploiement>`.

## 8. (Recommandé) Auto-déploiement depuis GitHub

Le dépôt `claude599-bit/commerce_os` n'est pas encore relié au compte Vercel
`tchoumbaclaude2-4521`. Pour que chaque `git push` déclenche un déploiement :

1. Dashboard Vercel → projet `commerce-os` → **Settings → Git → Connect Git Repository**.
2. Autoriser GitHub et sélectionner `claude599-bit/commerce_os`.
3. Production branch : `main`. Chaque push sur `main` déploiera automatiquement.

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `auth/unauthorized-domain` au login | Domaine absent de Firebase Auth | Étape 5 |
| `Erreur interne du serveur` sur les routes API | `SQL_*` absents ou erronés | Étape 6, vérifier `vercel logs` |
| `FUNCTION_INVOCATION_FAILED` | Dépendance runtime incompatible | Consulter `vercel logs`, vérifier l'override `jose@5` |
| `password authentication failed` | Mauvais `SQL_USER` (pooler : `postgres.<ref>`) | Étape 2 |
| `timeout` de connexion | TLS manquant ou port direct IPv6 | `SQL_SSL=true`, session pooler port 5432 |
| Jetons refusés (401 systématique) | `FIREBASE_PRIVATE_KEY` mal collée | Recoller avec `\n` littéraux |