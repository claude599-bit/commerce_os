import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { firebaseAppletConfig } from './firebase-applet-config.ts';

// Production (Vercel): service-account credentials injected via environment variables.
// When absent (e.g. local dev), the SDK falls back to Application Default Credentials.
const projectId = process.env['FIREBASE_PROJECT_ID'] || firebaseAppletConfig.projectId;
const clientEmail = process.env['FIREBASE_CLIENT_EMAIL'];
const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');

const adminApp: App = getApps().length
  ? getApp()
  : initializeApp({
      projectId,
      ...(clientEmail && privateKey
        ? { credential: cert({ projectId, clientEmail, privateKey }) }
        : {}),
    });

export const adminAuth = getAuth(adminApp);
