import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const env = import.meta.env;
const RULES_ADMIN_UID = 's4XDniZw7tOyNxyRNnDykkWKXIh1';

const firebaseConfigValues = [
  env.VITE_FIREBASE_API_KEY,
  env.VITE_FIREBASE_AUTH_DOMAIN,
  env.VITE_FIREBASE_PROJECT_ID,
  env.VITE_FIREBASE_STORAGE_BUCKET,
  env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  env.VITE_FIREBASE_APP_ID,
];

export const isFirebaseConfigured = firebaseConfigValues.every((value) => Boolean(value?.trim()));

// Valeurs factices si .env est absent : l'app affiche alors un écran de configuration
// au lieu de planter à l'import.
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'missing',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'missing',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

/** Doit correspondre à l'UID admin déclaré dans firestore.rules. */
export const ADMIN_UID: string = env.VITE_ADMIN_UID?.trim() || RULES_ADMIN_UID;
