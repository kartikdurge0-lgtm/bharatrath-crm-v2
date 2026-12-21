import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

/* =====================================================
   TYPES
===================================================== */

export type CRMRole = "Administrator" | "Sales" | "Accounts" | "Operations";

export interface CRMProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: CRMRole;
  is_active: boolean;
  can_access_staff_expenses: boolean;
}

export type AuthStatus =
  | "INITIALIZING"
  | "SIGNED_OUT"
  | "PROFILE_LOADING"
  | "AUTHENTICATED"
  | "PROFILE_INVALID"
  | "PROFILE_ERROR";

export type ProfileErrorCode =
  | "PROFILE_NOT_FOUND"
  | "PROFILE_INACTIVE"
  | "INVALID_ROLE"
  | "PROFILE_QUERY_FAILED";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: CRMProfile | null;
  role: CRMRole | null;

  authLoading: boolean;
  profileLoading: boolean;

  status: AuthStatus;
  profileError: ProfileErrorCode | null;
  errorMessage: string | null;

  isAuthenticated: boolean;

  refreshProfile: () => Promise<void>;
  signOut: () => Promise<{ error: Error | null }>;
}

/* =====================================================
   CONSTANTS
===================================================== */

const ALLOWED_ROLES: CRMRole[] = [
  "Administrator",
  "Sales",
  "Accounts",
  "Operations",
];

/* =====================================================
   CONTEXT
===================================================== */

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/* =====================================================
   PROVIDER
===================================================== */

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CRMProfile | null>(null);

  const [authLoading, setAuthLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

  const [status, setStatus] = useState<AuthStatus>("INITIALIZING");

  const [profileError, setProfileError] = useState<ProfileErrorCode | null>(
    null,
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mounted = useRef(false);
  const currentUserId = useRef<string | null>(null);
  const requestVersion = useRef(0);

  /* =====================================================
     LOAD AND VALIDATE PROFILE
  ===================================================== */

  const loadProfile = useCallback(async (userId: string) => {
    if (!mounted.current) return;
    if (currentUserId.current !== userId) return;

    const requestId = ++requestVersion.current;

    const isCurrentRequest = () =>
      mounted.current &&
      requestId === requestVersion.current &&
      currentUserId.current === userId;

    setProfileLoading(true);
    setProfileError(null);
    setErrorMessage(null);
    setStatus("PROFILE_LOADING");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, full_name, email, role, is_active, can_access_staff_expenses",
        )
        .eq("id", userId)
        .maybeSingle();

      if (!isCurrentRequest()) return;

      if (error) throw error;

      if (!data) {
        setProfile(null);
        setProfileError("PROFILE_NOT_FOUND");
        setErrorMessage("CRM profile not found.");
        setStatus("PROFILE_INVALID");
        return;
      }

      if (data.is_active !== true) {
        setProfile(null);
        setProfileError("PROFILE_INACTIVE");
        setErrorMessage("Your CRM account is inactive.");
        setStatus("PROFILE_INVALID");
        return;
      }

      if (!ALLOWED_ROLES.includes(data.role as CRMRole)) {
        setProfile(null);
        setProfileError("INVALID_ROLE");
        setErrorMessage("Your CRM role is invalid.");
        setStatus("PROFILE_INVALID");
        return;
      }

      const validatedProfile: CRMProfile = {
        id: data.id,
        full_name: data.full_name,
        email: data.email,
        role: data.role as CRMRole,
        is_active: data.is_active,
        can_access_staff_expenses: data.can_access_staff_expenses === true,
      };

      setProfile(validatedProfile);
      setStatus("AUTHENTICATED");
    } catch (error) {
      if (!isCurrentRequest()) return;

      console.error("Profile loading failed:", error);

      setProfile(null);
      setProfileError("PROFILE_QUERY_FAILED");
      setErrorMessage("Unable to verify your CRM profile.");
      setStatus("PROFILE_ERROR");
    } finally {
      if (isCurrentRequest()) {
        setProfileLoading(false);
      }
    }
  }, []);

  /* =====================================================
     AUTH SESSION LISTENER
  ===================================================== */

  useEffect(() => {
    mounted.current = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted.current) return;

      const nextUserId = nextSession?.user?.id ?? null;
      const previousUserId = currentUserId.current;

      const userChanged = previousUserId !== nextUserId;

      currentUserId.current = nextUserId;

      setSession(nextSession);
      setAuthLoading(false);

      if (!nextUserId) {
        requestVersion.current += 1;

        setProfile(null);
        setProfileLoading(false);
        setProfileError(null);
        setErrorMessage(null);
        setStatus("SIGNED_OUT");

        return;
      }

      if (userChanged) {
        requestVersion.current += 1;

        setProfile(null);
        setProfileError(null);
        setErrorMessage(null);
      }

      const shouldLoadProfile =
        userChanged ||
        event === "INITIAL_SESSION" ||
        event === "SIGNED_IN" ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY";

      if (shouldLoadProfile) {
        setProfileLoading(true);
        setStatus("PROFILE_LOADING");

        queueMicrotask(() => {
          if (mounted.current && currentUserId.current === nextUserId) {
            void loadProfile(nextUserId);
          }
        });
      }
    });

    return () => {
      mounted.current = false;
      currentUserId.current = null;
      requestVersion.current += 1;

      subscription.unsubscribe();
    };
  }, [loadProfile]);

  /* =====================================================
     REFRESH PROFILE
  ===================================================== */

  const refreshProfile = useCallback(async () => {
    const userId = currentUserId.current;

    if (!userId || !mounted.current) return;

    await loadProfile(userId);
  }, [loadProfile]);

  /* =====================================================
     SIGN OUT
  ===================================================== */

  const signOut = useCallback(async () => {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        const { data, error: sessionError } = await supabase.auth.getSession();

        if (!sessionError && !data.session) {
          currentUserId.current = null;
          requestVersion.current += 1;

          setSession(null);
          setProfile(null);
          setProfileLoading(false);
          setProfileError(null);
          setErrorMessage(null);
          setAuthLoading(false);
          setStatus("SIGNED_OUT");
        }

        return { error };
      }

      return { error: null };
    } catch (error) {
      console.error("Sign out failed:", error);

      return {
        error:
          error instanceof Error ? error : new Error("Unable to sign out."),
      };
    }
  }, []);

  /* =====================================================
     DERIVED VALUES
  ===================================================== */

  const user = session?.user ?? null;
  const role = profile?.role ?? null;

  const isAuthenticated =
    status === "AUTHENTICATED" &&
    !!session &&
    !!user &&
    !!profile &&
    profile.id === user.id &&
    profile.is_active === true &&
    ALLOWED_ROLES.includes(profile.role);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user,
      profile,
      role,
      authLoading,
      profileLoading,
      status,
      profileError,
      errorMessage,
      isAuthenticated,
      refreshProfile,
      signOut,
    }),
    [
      session,
      user,
      profile,
      role,
      authLoading,
      profileLoading,
      status,
      profileError,
      errorMessage,
      isAuthenticated,
      refreshProfile,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/* =====================================================
   USE AUTH HOOK
===================================================== */

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }

  return context;
}
