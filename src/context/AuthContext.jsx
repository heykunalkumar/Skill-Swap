import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  getFriendlyAuthError,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { LIMITS, STARTING_CREDITS } from '../types';

const AuthContext = createContext(null);

function parseProfileDoc(id, data) {
  return {
    userId: typeof data.userId === 'string' ? data.userId : id,
    name: typeof data.name === 'string' ? data.name : 'Skill Swap Member',
    bio: typeof data.bio === 'string' ? data.bio : '',
    skillsToTeach: Array.isArray(data.skillsToTeach)
      ? data.skillsToTeach.filter((s) => typeof s === 'string')
      : [],
    skillsToLearn: Array.isArray(data.skillsToLearn)
      ? data.skillsToLearn.filter((s) => typeof s === 'string')
      : [],
    isListed: typeof data.isListed === 'boolean' ? data.isListed : true,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

function parseWalletDoc(uid, data) {
  return {
    userId: typeof data.userId === 'string' ? data.userId : uid,
    balance: typeof data.balance === 'number' ? data.balance : 0,
    earnedTotal: typeof data.earnedTotal === 'number' ? data.earnedTotal : 0,
    spentTotal: typeof data.spentTotal === 'number' ? data.spentTotal : 0,
    lastSessionId: typeof data.lastSessionId === 'string' ? data.lastSessionId : '',
    lastSwapId: typeof data.lastSwapId === 'string' ? data.lastSwapId : '',
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);
  const pendingSignupNameRef = useRef(null);
  const authBusyRef = useRef(false);

  const ensureAndLoadProfile = useCallback(async (currentUser, fallbackName) => {
    setProfileLoading(true);
    const profilePath = `profiles/${currentUser.uid}`;
    try {
      const snap = await getDoc(doc(db, 'profiles', currentUser.uid));
      if (snap.exists()) {
        setProfile(parseProfileDoc(snap.id, snap.data()));
      } else {
        const cleanName = (
          fallbackName?.trim() ||
          pendingSignupNameRef.current?.trim() ||
          currentUser.displayName?.trim() ||
          currentUser.email?.split('@')[0] ||
          'New Member'
        ).slice(0, LIMITS.NAME_MAX);

        const now = serverTimestamp();
        await setDoc(doc(db, 'profiles', currentUser.uid), {
          userId: currentUser.uid,
          name: cleanName,
          bio: '',
          skillsToTeach: [],
          skillsToLearn: [],
          isListed: true,
          createdAt: now,
          updatedAt: now,
        });

        const fresh = await getDoc(doc(db, 'profiles', currentUser.uid));
        if (fresh.exists()) {
          setProfile(parseProfileDoc(fresh.id, fresh.data()));
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, profilePath);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const ensurePrivateEmailDoc = useCallback(async (currentUser) => {
    if (!currentUser.email) return;
    const privRef = doc(db, 'users', currentUser.uid, 'private', 'info');
    const privPath = `users/${currentUser.uid}/private/info`;
    try {
      const snap = await getDoc(privRef);
      if (!snap.exists()) {
        const now = serverTimestamp();
        await setDoc(privRef, {
          userId: currentUser.uid,
          email: currentUser.email.slice(0, LIMITS.EMAIL_MAX),
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, privPath);
    }
  }, []);

  const ensureWalletDoc = useCallback(async (currentUser) => {
    const walletRef = doc(db, 'users', currentUser.uid, 'private', 'wallet');
    const walletPath = `users/${currentUser.uid}/private/wallet`;
    try {
      const snap = await getDoc(walletRef);
      if (!snap.exists()) {
        const now = serverTimestamp();
        await setDoc(walletRef, {
          userId: currentUser.uid,
          balance: STARTING_CREDITS,
          earnedTotal: 0,
          spentTotal: 0,
          lastSessionId: '',
          lastSwapId: '',
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, walletPath);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        if (authBusyRef.current) return;
        try {
          await ensureAndLoadProfile(nextUser);
        } catch (err) {
          console.error('Failed to load profile on auth change:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
        setWallet(null);
        setProfileLoading(false);
        setWalletLoading(false);
      }
    });
    return unsubscribe;
  }, [ensureAndLoadProfile]);

  useEffect(() => {
    if (!authReady || !user) {
      setWallet(null);
      setWalletLoading(false);
      return;
    }

    const uid = user.uid;
    const walletPath = `users/${uid}/private/wallet`;
    const walletRef = doc(db, 'users', uid, 'private', 'wallet');
    setWalletLoading(true);
    let active = true;

    const setup = async () => {
      try {
        await ensureWalletDoc(user);
      } catch (err) {
        console.error('Could not initialize starter wallet:', err);
      }
    };
    void setup();

    const unsubscribe = onSnapshot(
      walletRef,
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          setWallet(parseWalletDoc(uid, snap.data()));
        }
        setWalletLoading(false);
      },
      (err) => {
        if (!active) return;
        setWalletLoading(false);
        try {
          handleFirestoreError(err, OperationType.GET, walletPath);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [authReady, user, ensureWalletDoc]);

  const signUp = useCallback(
    async (name, email, password) => {
      const cleanName = name.trim().slice(0, LIMITS.NAME_MAX);
      const cleanEmail = email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);

      if (cleanName.length < LIMITS.NAME_MIN) {
        return { ok: false, error: 'Please enter your name.' };
      }
      if (!cleanEmail.includes('@') || cleanEmail.length < LIMITS.EMAIL_MIN) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      authBusyRef.current = true;
      pendingSignupNameRef.current = cleanName;
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await ensurePrivateEmailDoc(cred.user);
        await ensureWalletDoc(cred.user);
        await ensureAndLoadProfile(cred.user, cleanName);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: getFriendlyAuthError(err) };
      } finally {
        pendingSignupNameRef.current = null;
        authBusyRef.current = false;
      }
    },
    [ensureAndLoadProfile, ensurePrivateEmailDoc, ensureWalletDoc]
  );

  const logIn = useCallback(
    async (email, password) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password) {
        return { ok: false, error: 'Please enter your password.' };
      }

      authBusyRef.current = true;
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        await ensurePrivateEmailDoc(cred.user);
        await ensureWalletDoc(cred.user);
        await ensureAndLoadProfile(cred.user);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: getFriendlyAuthError(err) };
      } finally {
        authBusyRef.current = false;
      }
    },
    [ensureAndLoadProfile, ensurePrivateEmailDoc, ensureWalletDoc]
  );

  const resetPassword = useCallback(async (email) => {
    const cleanEmail = email.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
    if (!cleanEmail.includes('@') || cleanEmail.length < LIMITS.EMAIL_MIN) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }

    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String(err.code)
          : '';
      // Avoid revealing whether an email is registered
      if (code === 'auth/user-not-found') {
        return { ok: true };
      }
      return { ok: false, error: getFriendlyAuthError(err) };
    }
  }, []);

  const logOut = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setWallet(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await ensureAndLoadProfile(auth.currentUser);
  }, [ensureAndLoadProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        wallet,
        authReady,
        profileLoading,
        walletLoading,
        signUp,
        logIn,
        resetPassword,
        logOut,
        refreshProfile,
        setLocalProfile: setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
