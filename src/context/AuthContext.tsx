import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { auth, googleProvider, isFirebaseConfigured } from "../services/firebase";

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string;
  photoURL?: string | null;
  mode: "firebase" | "local";
}

interface AuthContextValue {
  user: AppUser | null;
  loading: boolean;
  firebaseReady: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  enterLocalMode: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const LOCAL_MODE_KEY = "finflow_local_session";

const LOCAL_USER: AppUser = {
  uid: "local_personal",
  email: "local@finflow.app",
  displayName: "Tài khoản Cục bộ",
  mode: "local",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(() => {
    if (localStorage.getItem(LOCAL_MODE_KEY) === "1") {
      return LOCAL_USER;
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        localStorage.removeItem(LOCAL_MODE_KEY);
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName || fbUser.email?.split("@")[0] || "Người dùng",
          photoURL: fbUser.photoURL,
          mode: "firebase",
        });
      } else if (localStorage.getItem(LOCAL_MODE_KEY) === "1") {
        setUser(LOCAL_USER);
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    if (!auth) throw new Error("Firebase chưa được cấu hình trong file .env.");
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!auth) throw new Error("Firebase chưa được cấu hình trong file .env.");
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUpWithEmail = async (email: string, password: string) => {
    if (!auth) throw new Error("Firebase chưa được cấu hình trong file .env.");
    await createUserWithEmailAndPassword(auth, email, password);
  };

  const enterLocalMode = () => {
    localStorage.setItem(LOCAL_MODE_KEY, "1");
    setUser(LOCAL_USER);
  };

  const signOut = async () => {
    localStorage.removeItem(LOCAL_MODE_KEY);
    if (auth && user?.mode === "firebase") {
      await firebaseSignOut(auth);
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        firebaseReady: isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        enterLocalMode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
