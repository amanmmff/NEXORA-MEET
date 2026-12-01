import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  defaultWaitingRoom: boolean;
  defaultGuestAccess: boolean;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  updateUserProfileSettings: (updates: Partial<Pick<UserProfile, 'displayName' | 'defaultWaitingRoom' | 'defaultGuestAccess'>>) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAP_ADMIN_EMAIL = 'localterabox1@gmail.com';

async function syncUserDoc(firebaseUser: User): Promise<UserProfile> {
  const userPath = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  const fallbackName =
    firebaseUser.displayName?.trim() ||
    firebaseUser.email?.split('@')[0] ||
    'NEXORA User';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: firebaseUser.uid,
        displayName: fallbackName.slice(0, 80),
        email: (firebaseUser.email || 'user@nexorameet.app').slice(0, 160),
        ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 512) } : {}),
        defaultWaitingRoom: true,
        defaultGuestAccess: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return {
        uid: firebaseUser.uid,
        displayName: payload.displayName,
        email: payload.email,
        photoURL: firebaseUser.photoURL || undefined,
        defaultWaitingRoom: true,
        defaultGuestAccess: true,
      };
    }

    const data = snap.data();
    return {
      uid: firebaseUser.uid,
      displayName: data.displayName || fallbackName,
      email: data.email || firebaseUser.email || '',
      photoURL: data.photoURL || firebaseUser.photoURL || undefined,
      defaultWaitingRoom: data.defaultWaitingRoom ?? true,
      defaultGuestAccess: data.defaultGuestAccess ?? true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      try {
        const tokenResult = await nextUser.getIdTokenResult();
        const emailLower = (nextUser.email || '').toLowerCase();
        let adminFlag =
          tokenResult.claims.admin === true ||
          (emailLower === BOOTSTRAP_ADMIN_EMAIL && nextUser.emailVerified);

        if (!adminFlag) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
            if (adminSnap.exists()) adminFlag = true;
          } catch {
            // Not in admins collection
          }
        }
        setIsAdmin(adminFlag);

        const loadedProfile = await syncUserDoc(nextUser);
        setProfile(loadedProfile);
      } catch (err) {
        console.error('Auth profile sync error:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  async function signInWithGoogle() {
    await signInWithPopup(auth, googleProvider);
  }

  async function signInWithEmail(email: string, password: string) {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }

  async function signUpWithEmail(name: string, email: string, password: string) {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = name.trim().slice(0, 80);
    if (trimmedName) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }
    await sendEmailVerification(cred.user);
  }

  async function resetPassword(email: string) {
    await sendPasswordResetEmail(auth, email.trim());
  }

  async function resendVerification() {
    if (!auth.currentUser) throw new Error('Not signed in');
    await sendEmailVerification(auth.currentUser);
  }

  async function updateUserProfileSettings(
    updates: Partial<Pick<UserProfile, 'displayName' | 'defaultWaitingRoom' | 'defaultGuestAccess'>>
  ) {
    if (!auth.currentUser) throw new Error('Not authenticated');
    const uid = auth.currentUser.uid;
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      const safeName = updates.displayName.trim().slice(0, 80);
      cleanUpdates.displayName = safeName;
      await updateProfile(auth.currentUser, { displayName: safeName });
    }
    if (updates.defaultWaitingRoom !== undefined) {
      cleanUpdates.defaultWaitingRoom = updates.defaultWaitingRoom;
    }
    if (updates.defaultGuestAccess !== undefined) {
      cleanUpdates.defaultGuestAccess = updates.defaultGuestAccess;
    }

    try {
      await updateDoc(doc(db, 'users', uid), cleanUpdates);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              ...updates,
              displayName:
                updates.displayName !== undefined
                  ? updates.displayName.trim().slice(0, 80)
                  : prev.displayName,
            }
          : prev
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  async function logout() {
    await signOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isAdmin,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        resendVerification,
        updateUserProfileSettings,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
