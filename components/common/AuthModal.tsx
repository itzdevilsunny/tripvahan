"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Lock,
  Mail,
  User,
  Building,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/components/common/ToastProvider";
import { UserRole } from "@/lib/types";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const {
    user,
    profile,
    role,
    isPasswordRecovery,
    signUp,
    signIn,
    resetPasswordForEmail,
    resendConfirmationEmail,
    updatePassword,
    clearPasswordRecovery,
    signOut,
  } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole>("traveller");
  const [operatorName, setOperatorName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showResendConfirmation, setShowResendConfirmation] = useState(false);
  const [resending, setResending] = useState(false);
  const [emailCooldownSec, setEmailCooldownSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Cooldown timer so users don't accidentally burn Supabase's hourly email quota by double-clicking
  useEffect(() => {
    if (emailCooldownSec <= 0) return;
    const t = setInterval(() => {
      setEmailCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [emailCooldownSec]);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  // Reset transient state when modal closes or reopens, and cancel pending timers on unmount
  useEffect(() => {
    if (!isOpen) {
      clearCloseTimer();
      setMode("signin");
      setPassword("");
      setNewPassword("");
      setShowPassword(false);
      setErrorMsg(null);
      setSuccessMsg(null);
      setShowResendConfirmation(false);
      setSubmitting(false);
    }
    return () => clearCloseTimer();
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchMode = (nextMode: "signin" | "signup" | "forgot") => {
    clearCloseTimer();
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowResendConfirmation(false);
    setShowPassword(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearCloseTimer();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === "forgot") {
        if (!email.trim()) {
          setErrorMsg("Please enter your registered email address.");
          return;
        }
        if (emailCooldownSec > 0) {
          setErrorMsg(`Please wait ${emailCooldownSec}s before requesting another reset email.`);
          return;
        }
        const res = await resetPasswordForEmail(email);
        if (res.error) {
          const isRateLimit = /rate limit/i.test(res.error);
          if (isRateLimit) setEmailCooldownSec(60);
          setErrorMsg(
            isRateLimit
              ? "Our email service reached its hourly limit (Supabase free tier allows only a few emails/hour). Please wait ~1 hour before retrying, or sign in with your password if you remember it."
              : res.error
          );
        } else {
          setEmailCooldownSec(60);
          const msg = "If an account exists for this email, a password reset link has been sent. Please check your inbox and spam folder.";
          setSuccessMsg(msg);
          showToast("Password reset link requested", "info");
        }
        return;
      }

      if (mode === "signup") {
        if (!fullName.trim()) {
          setErrorMsg("Please enter your full name.");
          return;
        }
        if (selectedRole === "operator" && !operatorName.trim()) {
          setErrorMsg("Please enter your transport or fleet company name.");
          return;
        }
        if (password.length < 6) {
          setErrorMsg("Password must be at least 6 characters.");
          return;
        }

        const res = await signUp(email, password, fullName, selectedRole, operatorName);
        if (res.error) {
          const isRateLimit = /rate limit/i.test(res.error);
          setErrorMsg(
            isRateLimit
              ? "Email rate limit reached on the auth provider. Please try again later."
              : res.error
          );
          return;
        }

        if (res.accountAlreadyExists) {
          setErrorMsg(
            "An account with this email already exists. Please Sign In or use Forgot Password."
          );
          return;
        }

        if (res.needsEmailConfirmation) {
          setShowResendConfirmation(true);
          setSuccessMsg(
            "Account created! Please check your email inbox and confirm your email address before signing in."
          );
          showToast("Check your email to confirm your account", "info");
          setPassword("");
          return;
        }

        setSuccessMsg("Account registered successfully! You are now signed in.");
        showToast("Welcome to Tripvahan!", "success");
        closeTimerRef.current = setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        const res = await signIn(email, password);
        if (res.error) {
          const isUnconfirmed = /email not confirmed/i.test(res.error);
          const isInvalid = /invalid login credentials/i.test(res.error);
          setShowResendConfirmation(isUnconfirmed);
          setErrorMsg(
            isUnconfirmed
              ? "Your email is not confirmed yet. Check your inbox or click Resend Confirmation Email below."
              : isInvalid
              ? "Invalid email or password. If you just registered, confirm your email inbox first, or click Forgot Password."
              : res.error
          );
        } else {
          setSuccessMsg("Signed in successfully!");
          showToast("Signed in successfully", "success");
          closeTimerRef.current = setTimeout(() => {
            onClose();
          }, 900);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) {
      setErrorMsg("Enter your email address first.");
      return;
    }
    if (emailCooldownSec > 0) return;
    setResending(true);
    setErrorMsg(null);
    const res = await resendConfirmationEmail(email);
    setResending(false);
    if (res.error) {
      const isRateLimit = /rate limit/i.test(res.error);
      if (isRateLimit) setEmailCooldownSec(60);
      setErrorMsg(
        isRateLimit
          ? "Our email service reached its hourly limit. Please wait ~1 hour before resending confirmation."
          : res.error
      );
    } else {
      setEmailCooldownSec(60);
      setSuccessMsg("Confirmation email resent! Please check your inbox and spam folder.");
      showToast("Confirmation email resent", "success");
    }
  };

  const handleUpdateRecoveredPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await updatePassword(newPassword);
    setSubmitting(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setNewPassword("");
      setSuccessMsg("Password updated successfully! You are now signed in.");
      showToast("Password updated!", "success");
      closeTimerRef.current = setTimeout(() => onClose(), 1200);
    }
  };

  const handleSignOut = async () => {
    clearCloseTimer();
    await signOut();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl border border-[#E5EAF0] relative"
      >
        {/* Header */}
        <div className="bg-[#075E54] text-white p-5 sm:p-6 relative sticky top-0 z-10">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] uppercase font-medium tracking-wider bg-white/15 text-white px-2.5 py-0.5 rounded-full">
              Tripvahan Security
            </span>
          </div>
          <h2 id="auth-modal-title" className="text-lg sm:text-xl font-semibold tracking-tight">
            {user
              ? "Your Tripvahan Profile"
              : mode === "signin"
              ? "Welcome Back"
              : mode === "forgot"
              ? "Reset Your Password"
              : "Create Your Account"}
          </h2>
          <p className="text-xs text-emerald-100/90 mt-1 font-normal">
            {user
              ? "Connected to verified Supabase PostgreSQL session"
              : mode === "signin"
              ? "Sign in to access your trip requests and fleet quotations"
              : mode === "forgot"
              ? "Enter your email to receive a password reset link"
              : "Register as a group traveller or commercial fleet partner"}
          </p>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6">
          {user && isPasswordRecovery ? (
            <form onSubmit={handleUpdateRecoveredPassword} className="space-y-4">
              <p className="text-xs text-[#475569]">
                Your recovery link is verified. Set a new password (minimum 6 characters) for your Tripvahan account.
              </p>
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {successMsg && (
                <div className="p-3 bg-[#DDF7ED] border border-[#075E54]/30 rounded-xl text-xs text-[#075E54] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
              <div className="relative">
                <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  minLength={6}
                  required
                  className="w-full pl-9 pr-10 py-2 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-2 p-0.5 text-[#718096] hover:text-[#172B2A] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={clearPasswordRecovery}
                  className="px-3 py-2.5 rounded-xl border border-[#E5EAF0] text-xs font-medium text-[#718096] cursor-pointer"
                >
                  Skip
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Updating..." : "Save New Password"}
                </button>
              </div>
            </form>
          ) : user ? (
            /* Logged in state */
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#F7F8FA] border border-[#E5EAF0]">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#075E54] text-white flex items-center justify-center font-semibold text-base shrink-0">
                    {profile?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#172B2A] truncate">
                      {profile?.full_name || "Tripvahan Member"}
                    </h3>
                    <p className="text-xs text-[#718096] truncate">{user.email}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#DDF7ED] text-[#075E54] uppercase">
                        {(profile?.role || role) === "operator"
                          ? "Commercial Fleet Partner"
                          : (profile?.role || role) === "admin"
                          ? "Platform Admin"
                          : "Traveller"}
                      </span>
                      {profile?.operator_name && (
                        <span className="text-[11px] font-medium text-[#718096] truncate">
                          {profile.operator_name}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[#DDF7ED]/40 border border-[#075E54]/20 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#172B2A]">
                <CheckCircle2 className="w-4 h-4 text-[#075E54] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#172B2A]">Active Session</p>
                  <p className="text-[#718096] text-[11px] mt-0.5">
                    User ID:{" "}
                    <span className="font-mono text-[10px] text-[#172B2A]">
                      {user.id.slice(0, 16)}...
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2.5 px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out of Account
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Tab Selector */}
              {mode !== "forgot" && (
                <div className="flex bg-[#F7F8FA] p-1 rounded-2xl border border-[#E5EAF0]">
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                      mode === "signin"
                        ? "bg-white text-[#172B2A] shadow-xs"
                        : "text-[#718096] hover:text-[#172B2A]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className={`flex-1 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                      mode === "signup"
                        ? "bg-white text-[#172B2A] shadow-xs"
                        : "text-[#718096] hover:text-[#172B2A]"
                    }`}
                  >
                    Register Account
                  </button>
                </div>
              )}

              {/* Sign in / Register / Forgot Password form */}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 rounded-xl bg-[#DDF7ED] border border-[#075E54]/20 flex items-start gap-2 text-xs text-[#075E54]">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#075E54]" />
                    <span>{successMsg}</span>
                  </div>
                )}

                {mode === "signup" && (
                  <>
                    {/* Role Selector */}
                    <div>
                      <label className="block text-xs font-medium text-[#172B2A] mb-1.5">
                        Select Account Type
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRole("traveller")}
                          className={`p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            selectedRole === "traveller"
                              ? "bg-[#075E54] text-white border-[#075E54] shadow-xs"
                              : "bg-[#F7F8FA] text-[#718096] border-[#E5EAF0] hover:text-[#172B2A]"
                          }`}
                        >
                          Traveller / Group
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedRole("operator")}
                          className={`p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                            selectedRole === "operator"
                              ? "bg-[#075E54] text-white border-[#075E54] shadow-xs"
                              : "bg-[#F7F8FA] text-[#718096] border-[#E5EAF0] hover:text-[#172B2A]"
                          }`}
                        >
                          Fleet Partner
                        </button>
                      </div>
                    </div>

                    {/* Full Name */}
                    <div>
                      <label className="block text-xs font-medium text-[#172B2A] mb-1">
                        Full Name
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Rohan Sharma"
                          required
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                        />
                      </div>
                    </div>

                    {/* Operator Business Name */}
                    {selectedRole === "operator" && (
                      <div>
                        <label className="block text-xs font-medium text-[#172B2A] mb-1">
                          Transport / Fleet Company Name
                        </label>
                        <div className="relative">
                          <Building className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
                          <input
                            type="text"
                            value={operatorName}
                            onChange={(e) => setOperatorName(e.target.value)}
                            placeholder="e.g. Rajputana Mobility Solutions"
                            required
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Email */}
                <div>
                  <label className="block text-xs font-medium text-[#172B2A] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      autoComplete="email"
                      required
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                    />
                  </div>
                </div>

                {/* Password */}
                {mode !== "forgot" && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-[#172B2A]">Password</label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-[11px] font-medium text-[#075E54] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#718096] absolute left-3 top-2.5" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "Minimum 6 characters" : "••••••••"}
                        autoComplete={mode === "signup" ? "new-password" : "current-password"}
                        required
                        minLength={6}
                        className="w-full pl-9 pr-10 py-2 rounded-xl border border-[#E5EAF0] text-xs text-[#172B2A] focus:outline-none focus:border-[#075E54]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-2 p-0.5 text-[#718096] hover:text-[#172B2A] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {/* Submit button */}
                {showResendConfirmation && mode !== "forgot" && (
                  <button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={resending || emailCooldownSec > 0}
                    className="w-full py-2 px-3 rounded-xl bg-[#F0FAF6] hover:bg-[#DDF7ED] border border-[#075E54]/25 text-[#075E54] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {resending
                      ? "Resending..."
                      : emailCooldownSec > 0
                      ? `Resend available in ${emailCooldownSec}s`
                      : "Resend Confirmation Email"}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={submitting || (mode === "forgot" && emailCooldownSec > 0)}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#075E54] hover:bg-[#064e46] text-white font-medium text-xs sm:text-sm shadow-xs flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <span>Processing...</span>
                  ) : mode === "signin" ? (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : mode === "forgot" ? (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>
                        {emailCooldownSec > 0
                          ? `Wait ${emailCooldownSec}s to resend`
                          : "Send Reset Link"}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Register Account</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>

                {/* Mode helper link */}
                <div className="text-center pt-1">
                  {mode === "signin" ? (
                    <p className="text-xs text-[#718096]">
                      Don&apos;t have an account?{" "}
                      <button
                        type="button"
                        onClick={() => switchMode("signup")}
                        className="text-[#075E54] font-medium hover:underline cursor-pointer"
                      >
                        Register Account
                      </button>
                    </p>
                  ) : (
                    <p className="text-xs text-[#718096]">
                      {mode === "forgot" ? "Remembered your password? " : "Already registered? "}
                      <button
                        type="button"
                        onClick={() => switchMode("signin")}
                        className="text-[#075E54] font-medium hover:underline cursor-pointer"
                      >
                        Sign In
                      </button>
                    </p>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
