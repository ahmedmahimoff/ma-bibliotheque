# Bibliothèque — gestion de livres perso (React + Firebase Spark)

## Démarrage local
```bash
npm install
cp .env.example .env     # puis renseigne les clés Firebase (+ VITE_ADMIN_UID)
npm run dev
```

## Build & déploiement des règles Firebase
```bash
npm run build            # tsc --noEmit + vite build
npm i -g firebase-tools
firebase login
firebase use --add       # choisis ton projet (met à jour .firebaserc)
firebase deploy --only firestore:rules,storage
```

Cette commande publie les règles sans déployer le site sur Firebase Hosting. Les livres, prêts, couvertures et l'authentification restent sur le même projet Firebase.

## Déployer le site sur Vercel
1. Importe le dépôt dans Vercel et garde la configuration Vite détectée automatiquement (`npm run build`, sortie `dist`). `vercel.json` configure le fallback SPA.
2. Dans **Project Settings → Environment Variables**, ajoute les variables de `.env.example` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` et, si défini, `VITE_ADMIN_UID`). Applique-les aux environnements souhaités puis redéploie.
3. Dans Firebase Console → **Authentication → Settings → Authorized domains**, ajoute le domaine Vercel du site (et le domaine personnalisé éventuel) pour autoriser la connexion admin.
4. Vérifie que l'UID configuré dans `firestore.rules` et `storage.rules` correspond au compte admin. Au besoin, publie les règles avec la commande ci-dessus.

Les variables `VITE_*` sont intégrées au code client : ne mets jamais de mot de passe ni de clé privée dedans. La configuration Firebase du navigateur n'est pas un secret ; l'accès aux données est contrôlé par les règles Firestore et Storage.

## Structure
- `src/types` : modèles (`Book`, `Loan`, …)
- `src/lib/firebase.ts` : initialisation Firebase
- `src/services` : `bookApi` (Google Books + Open Library), `bookService` / `loanService` (Firestore + Storage)
- `src/utils/imageCompressor.ts` : fetch CORS (+ proxies) et compression WebP ≤ 200 Ko
- `src/hooks` : `useAuth`, `useLibrary`
- `src/components` : UI
