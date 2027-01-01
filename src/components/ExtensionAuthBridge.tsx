import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { CheckCircle2, LogIn } from 'lucide-react';
import appIcon from '../assets/icon128.png';
import { auth, signInWithGoogle } from '../lib/firebase';

export function ExtensionAuthBridge() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendTokenToExtension(u: User) {
    try {
      setBusy(true);
      setError(null);
      const idToken = await u.getIdToken(true);
      // Firebase Web SDK stores refreshToken on the User object stsTokenManager
      const refreshToken =
        (u as unknown as { stsTokenManager?: { refreshToken?: string } }).stsTokenManager?.refreshToken || '';

      window.postMessage(
        {
          source: 'applytrack-web',
          type: 'APPLYTRACK_EXT_AUTH',
          payload: {
            uid: u.uid,
            email: u.email || '',
            displayName: u.displayName || '',
            photoURL: u.photoURL || '',
            idToken,
            refreshToken,
            expiresAt: Date.now() + 55 * 60 * 1000,
          },
        },
        window.location.origin
      );
      setConnected(true);
    } catch {
      setError('Could not retrieve your sign-in token. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        void sendTokenToExtension(u);
      }
    });
    return () => unsub();
  }, []);

  async function handleSignIn() {
    try {
      setBusy(true);
      setError(null);
      const res = await signInWithGoogle();
      await sendTokenToExtension(res.user);
    } catch {
      setError('Sign-in was canceled or blocked. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        background: 'var(--bg-canvas)',
      }}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 420, padding: 24, gap: 14, textAlign: 'center', alignItems: 'center' }}
      >
        <div className="brand-mark" style={{ width: 44, height: 44 }}>
          <img src={appIcon} alt="ApplyTrack" />
        </div>
        <h2 style={{ margin: 0, fontSize: 18 }}>Connect ApplyTrack Extension</h2>

        {connected && user ? (
          <>
            <div
              className="dup-alert info"
              style={{ width: '100%', alignItems: 'center', textAlign: 'center' }}
            >
              <div className="dup-alert-title">
                <CheckCircle2 size={16} />
                Connected as {user.email || user.displayName}
              </div>
              <span>You can close this tab now and return to your floating widget!</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.close()}
            >
              Close Tab
            </button>
          </>
        ) : (
          <>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
              Sign in with Google once so the floating Chrome widget can sync applications directly with your ApplyTrack account.
            </p>
            {error && (
              <div className="dup-alert danger" style={{ width: '100%' }}>
                {error}
              </div>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => (user ? void sendTokenToExtension(user) : void handleSignIn())}
            >
              <LogIn size={15} />
              {busy ? 'Connecting…' : user ? 'Reconnect Extension' : 'Sign in with Google'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
