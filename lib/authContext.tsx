"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { Profile, UserRole } from "./types";

interface SignUpResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
  accountAlreadyExists?: boolean;
}

interface AuthContextType {
  user: any | null;
  profile: Profile | null;
  role: UserRole;
  loading: boolean;
  isPasswordRecovery: boolean;
  signUp: (email: string, password: string, fullName: string, role: UserRole, operatorName?: string) => Promise<SignUpResult>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  resetPasswordForEmail: (email: string) => Promise<{ error: string | null }>;
  resendConfirmationEmail: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  clearPasswordRecovery: () => void;
  signOut: () => Promise<void>;
  switchActiveRole: (newRole: UserRole) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<UserRole>("traveller");
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const fetchProfile = async (userId: string, userMeta?: any) => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (!error && data) {
        setProfile(data as Profile);
        if (data.role === "operator" || data.role === "traveller" || data.role === "admin") {
          setRole(data.role as UserRole);
        }
      } else {
        const isOperator = (userMeta?.role as UserRole) === "operator";
        const fallbackRole: UserRole = isOperator ? "operator" : "traveller";
        const fallbackProfile: Profile = {
          id: userId,
          full_name: userMeta?.full_name || userMeta?.name || "User",
          email: userMeta?.email || "",
          role: fallbackRole,
          operator_name: isOperator ? userMeta?.operator_name : undefined,
          verified: false,
          created_at: new Date().toISOString(),
        };
        setProfile(fallbackProfile);
        setRole(fallbackRole);
      }
    } catch {
      // In case Supabase schema is not yet executed
      setProfile(null);
    }
  };

  useEffect(() => {
    // Check initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      const currentUser = session?.user || null;
      setUser(currentUser);
      if (currentUser) {
        fetchProfile(currentUser.id, currentUser.user_metadata);
      }
      setLoading(false);
    });

    // Listen to auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
      const currentUser = session?.user || null;
      setUser(currentUser);
      if (currentUser) {
        await fetchProfile(currentUser.id, currentUser.user_metadata);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    chosenRole: UserRole,
    operatorName?: string
  ): Promise<SignUpResult> => {
    // Security restriction: Platform administrator privileges cannot be self-registered
    if (chosenRole === "admin") {
      return {
        error: "Security violation: Platform administrator accounts cannot be self-registered or created via public registration.",
      };
    }

    const safeRole: UserRole = chosenRole === "operator" ? "operator" : "traveller";
    const cleanEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
          data: {
            full_name: fullName.trim(),
            role: safeRole,
            operator_name: safeRole === "operator" ? (operatorName?.trim() || null) : null,
          },
        },
      });

      if (error) {
        return { error: error.message };
      }

      // Supabase returns error:null with empty identities[] when email already exists and confirmation is enabled
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { error: null, accountAlreadyExists: true };
      }

      // When email confirmation is enabled, data.session is null — do not claim user is logged in or upsert unauthenticated
      if (!data.session || !data.user) {
        return { error: null, needsEmailConfirmation: true };
      }

      // Authenticated session is active: create/upsert profile cleanly with no fabricated rating
      const { error: profileErr } = await supabase.from("profiles").upsert({
        id: data.user.id,
        full_name: fullName.trim(),
        email: cleanEmail,
        role: safeRole,
        operator_name: safeRole === "operator" ? (operatorName?.trim() || null) : null,
        verified: false, // Security: All new operators require platform admin approval before quoting
        rating: 0,
        reviews_count: 0,
      });

      if (profileErr) {
        return { error: `Account created, but profile setup failed: ${profileErr.message}` };
      }

      await fetchProfile(data.user.id, {
        full_name: fullName.trim(),
        role: safeRole,
        operator_name: safeRole === "operator" ? operatorName?.trim() : undefined,
        email: cleanEmail,
      });

      return { error: null, needsEmailConfirmation: false };
    } catch (err: any) {
      return { error: err.message || "Failed to sign up" };
    }
  };

  const resetPasswordForEmail = async (email: string): Promise<{ error: string | null }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { error: "Please enter your email address." };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err: any) {
      return { error: err.message || "Failed to send password reset email" };
    }
  };

  const resendConfirmationEmail = async (email: string): Promise<{ error: string | null }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { error: "Please enter your email address." };
    }
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: {
          emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
        },
      });
      if (error) {
        return { error: error.message };
      }
      return { error: null };
    } catch (err: any) {
      return { error: err.message || "Failed to resend confirmation email" };
    }
  };

  const updatePassword = async (newPassword: string): Promise<{ error: string | null }> => {
    if (!newPassword || newPassword.length < 6) {
      return { error: "Password must be at least 6 characters." };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: error.message };
      }
      setIsPasswordRecovery(false);
      return { error: null };
    } catch (err: any) {
      return { error: err.message || "Failed to update password" };
    }
  };

  const clearPasswordRecovery = () => setIsPasswordRecovery(false);

  const signIn = async (email: string, password: string): Promise<{ error: string | null }> => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        await fetchProfile(data.user.id, data.user.user_metadata);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || "Failed to sign in" };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setRole("traveller");
  };

  const switchActiveRole = (newRole: UserRole) => {
    setRole(newRole);
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user.id, user.user_metadata);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        loading,
        isPasswordRecovery,
        signUp,
        signIn,
        resetPasswordForEmail,
        resendConfirmationEmail,
        updatePassword,
        clearPasswordRecovery,
        signOut,
        switchActiveRole,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
