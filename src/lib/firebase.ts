import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function optionalAuthHeaders(extra?: Record<string, string>): Promise<Headers> {
  const headers = new Headers(extra);
  try {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    }
  } catch {
    // Offline or unauthenticated — proceed without bearer header
  }
  return headers;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const extra: Record<string, string> = {};
  if (typeof init.body === 'string') {
    extra['Content-Type'] = 'application/json';
  }
  const headers = await optionalAuthHeaders({
    ...extra,
    ...(init.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : (init.headers as Record<string, string> | undefined)),
  });
  return fetch(input, { ...init, headers });
}
