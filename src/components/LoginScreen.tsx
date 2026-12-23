import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Key,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import {
  AppUser,
  DEFAULT_FACILITIES,
  DEFAULT_FACILITY_ID,
  Facility,
  UserRole,
} from "../types/inventory";
import {
  loginWithCredentials,
  registerAccount,
  sendPasswordResetEmail,
  completePasswordRecovery,
  logoutCurrentSession,
  hasLocalAdminAccount,
  checkAdminAccountExists,
  isAuthorizedAdminPasskey,
  isAuthorizedStaffPasskey,
  isAuthorizedInstructorPasskey,
} from "../utils/auth";
import { supabase } from "../utils/supabaseClient";

interface Props {
  onLoginSuccess: (user: AppUser, isFirstTimeRegistration?: boolean) => void;
  initialMode?: AuthMode;
  onClearRecovery?: () => void;
}

type AuthMode = "signin" | "signup" | "forgot" | "reset";

const LOGIN_LOGO_ORDER = [
  "fac-km100-stc",
  "fac-knoah-mari",
  "fac-red-goose",
  "fac-petc",
];

const LOGIN_LOGOS: Facility[] = LOGIN_LOGO_ORDER.map((id) =>
  DEFAULT_FACILITIES.find((facility) => facility.id === id),
).filter((facility): facility is Facility => Boolean(facility));

const MEMBER_BADGE_LABELS: Record<string, string | null> = {
  "fac-km100-stc": "STC",
  "fac-petc": "PETC",
  "fac-knoah-mari": null,
  "fac-red-goose": null,
};

const SIGNUP_COMPANIES = [
  { id: "fac-km100-stc", label: "KM100 Skills and Training Center, Inc." },
  { id: "fac-petc", label: "KM100 Private Emission Training Center" },
  { id: "fac-red-goose", label: "Red Goose" },
  { id: "fac-knoah-mari", label: "Knoah Mari" },
];

const isEmblemLogo = (facilityId: string) =>
  facilityId === "fac-km100-stc" || facilityId === "fac-petc";

export const LoginScreen: React.FC<Props> = ({
  onLoginSuccess,
  initialMode,
  onClearRecovery,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode || "signin");
  const [fullName, setFullName] = useState("");
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem("km100_remembered_email"));
    } catch {
      return false;
    }
  });
  const [email, setEmail] = useState<string>(() => {
    try {
      return localStorage.getItem("km100_remembered_email") || "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Check whether an admin account has already been created
  const [adminExists, setAdminExists] = useState<boolean>(() =>
    hasLocalAdminAccount(),
  );
  const [facilityId, setFacilityId] = useState(DEFAULT_FACILITY_ID);
  const isKm100Company = facilityId === DEFAULT_FACILITY_ID;

  // The initial KM100 registration remains the one-time Property Custodian setup.
  const [role, setRole] = useState<UserRole>(() =>
    hasLocalAdminAccount() ? "staff" : "admin",
  );
  const [passkey, setPasskey] = useState("");
  const [showPasskey, setShowPasskey] = useState(false);

  // Automatic synchronized admin status resolver (avoids flipping user's explicit choice unless admin slot becomes taken)
  const syncAdminStatus = useCallback(async () => {
    try {
      const exists = await checkAdminAccountExists();
      setAdminExists(exists);
      if (!isKm100Company) {
        setRole("staff");
      } else if (exists) {
        setRole((currentRole) =>
          currentRole === "admin" ? "staff" : currentRole,
        );
      } else if (adminExists) {
        setRole("admin");
      }
    } catch {
      // Best-effort network sync
    }
  }, [adminExists, isKm100Company]);

  // 1. Initial check & check on auth mode change
  useEffect(() => {
    syncAdminStatus();
  }, [mode, syncAdminStatus]);

  // 2. Automatically sync when the browser tab gains focus or visibility
  // (e.g. user deleted an account in Supabase dashboard and switched back to the app)
  useEffect(() => {
    const handleFocusOrVisibility = () => {
      if (document.visibilityState === "visible") {
        syncAdminStatus();
      }
    };

    window.addEventListener("focus", handleFocusOrVisibility);
    document.addEventListener("visibilitychange", handleFocusOrVisibility);

    return () => {
      window.removeEventListener("focus", handleFocusOrVisibility);
      document.removeEventListener("visibilitychange", handleFocusOrVisibility);
    };
  }, [syncAdminStatus]);

  // 3. Realtime Supabase change listener & background auto-poll while on create account
  useEffect(() => {
    if (mode !== "signup") return;

    // Listen for realtime postgres changes on profiles table
    const channel = supabase
      .channel("realtime-profiles-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => {
          syncAdminStatus();
        },
      )
      .subscribe();

    // Auto-poll every 2.5 seconds to detect external admin additions or deletions instantly
    const interval = setInterval(() => {
      syncAdminStatus();
    }, 2500);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [mode, syncAdminStatus]);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [hasReadPolicy, setHasReadPolicy] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const policyScrollRef = useRef<HTMLDivElement>(null);
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }

    // Listen for Supabase password recovery event
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setErrorMessage(null);
        setSuccessMessage(
          "Recovery session verified. Please choose a new password for your account.",
        );
      }
    });

    const hash = window.location.hash || "";
    const search = window.location.search || "";
    if (hash.includes("type=recovery") || search.includes("type=recovery")) {
      setMode("reset");
      setErrorMessage(null);
      setSuccessMessage(
        "Recovery session verified. Please choose a new password for your account.",
      );
    }

    return () => {
      subscription.unsubscribe();
    };
  }, [initialMode]);

  // Ensure password fields are completely empty on initial page mount or reload
  useEffect(() => {
    setPassword("");
    setConfirmPassword("");

    // Check for pending notice or prefilled email (e.g. after password change)
    try {
      const notice = sessionStorage.getItem("km100_auth_success_notice");
      if (notice) {
        setSuccessMessage(notice);
        sessionStorage.removeItem("km100_auth_success_notice");
      }
      const prefillEmail = sessionStorage.getItem("km100_auth_prefill_email");
      if (prefillEmail) {
        setEmail(prefillEmail);
        setMode("signin");
        sessionStorage.removeItem("km100_auth_prefill_email");
      }
    } catch {
      // ignore
    }

    // Counteract aggressive browser autofill cycles
    const clearTimer = setTimeout(() => {
      setPassword("");
      const passInput = document.getElementById(
        "signin-password",
      ) as HTMLInputElement | null;
      if (passInput) {
        passInput.value = "";
      }
    }, 100);

    return () => clearTimeout(clearTimer);
  }, []);

  useEffect(() => {
    if (showPolicyModal) {
      setHasScrolledToBottom(false);
      // Auto-detect if content fits without scrolling
      const timer = setTimeout(() => {
        if (policyScrollRef.current) {
          const el = policyScrollRef.current;
          if (el.scrollHeight <= el.clientHeight + 24) {
            setHasScrolledToBottom(true);
          }
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [showPolicyModal]);

  const handlePolicyScroll = (e: { currentTarget: HTMLDivElement }) => {
    const target = e.currentTarget;
    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 24) {
      setHasScrolledToBottom(true);
    }
  };

  const requirements = [
    {
      label: "At least 8 characters",
      met: password.length >= 8,
      required: true,
    },
    {
      label: "Lower & uppercase letters",
      met: /[a-z]/.test(password) && /[A-Z]/.test(password),
      required: true,
    },
    { label: "At least 1 number", met: /\d/.test(password), required: true },
    {
      label: "At least 1 symbol",
      met: /[^A-Za-z0-9]/.test(password),
      required: false,
    },
  ];
  const metRequirements = requirements.filter((item) => item.met).length;
  const mandatoryMet = requirements.filter(
    (item) => item.required && item.met,
  ).length;
  const totalMandatory = requirements.filter((item) => item.required).length;
  const allRequirementsMet = metRequirements === requirements.length;

  const getStrengthMeta = () => {
    if (!password)
      return {
        label: "",
        color: "bg-slate-200 dark:bg-slate-700",
        text: "text-slate-500 dark:text-slate-400",
      };
    if (metRequirements <= 1)
      return {
        label: "Weak",
        color: "bg-rose-500",
        text: "text-rose-600 dark:text-rose-400",
      };
    if (metRequirements === 2)
      return {
        label: "Fair",
        color: "bg-primary-500",
        text: "text-primary-600 dark:text-primary-400",
      };
    if (metRequirements === 3)
      return {
        label: "Good",
        color: "bg-primary-600",
        text: "text-primary-700 dark:text-primary-400",
      };
    return {
      label: "Strong",
      color: "bg-emerald-600",
      text: "text-emerald-700 dark:text-emerald-400",
    };
  };

  const switchMode = (next: AuthMode) => {
    if (next === "signup" && adminExists) {
      return;
    }
    if (next === mode) return;
    if (mode === "reset" && next !== "reset") {
      onClearRecovery?.();
    }
    setMode(next);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (next !== "signin") {
      setEmail("");
    } else {
      try {
        setEmail(localStorage.getItem("km100_remembered_email") || "");
      } catch {
        setEmail("");
      }
    }
    setFullName("");
    setPassword("");
    setConfirmPassword("");
    setPasskey("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    checkAdminAccountExists().then((exists) => {
      setAdminExists(exists);
      setRole(exists ? "staff" : "admin");
    });
  };

  const handleForgotPassword = () => {
    switchMode("forgot");
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage("Please enter your employee email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await sendPasswordResetEmail(cleanEmail);
      if (res.success) {
        setSuccessMessage(
          `A password recovery link has been dispatched to ${cleanEmail}. Please check your inbox (and spam folder) and click the link to reset your password.`,
        );
      } else {
        setErrorMessage(
          res.error ||
            "Failed to dispatch recovery link. Please verify the email address.",
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "An error occurred while requesting password reset.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mandatoryMet < totalMandatory) {
      setErrorMessage(
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter them.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await completePasswordRecovery(password);
      if (res.success && res.user) {
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, "", window.location.pathname);
        }
        await logoutCurrentSession();
        setMode("signin");
        if (res.user.email) {
          setEmail(res.user.email);
        }
        setPassword("");
        setConfirmPassword("");
        setSuccessMessage(
          "Password updated successfully! Please sign in with your new password to verify.",
        );
      } else {
        setErrorMessage(
          res.error ||
            "Could not reset password. Your recovery session may have expired.",
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to update your password.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMessage("Please enter both your employee email and password.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await loginWithCredentials(email, password);
      if (res.success && res.user) {
        try {
          if (rememberMe) {
            localStorage.setItem("km100_remembered_email", email.trim());
          } else {
            localStorage.removeItem("km100_remembered_email");
          }
        } catch {}
        onLoginSuccess(res.user, false);
      } else {
        setErrorMessage(res.error || "Invalid employee email or password.");
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during sign-in.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (fullName.trim().length < 2) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (mandatoryMet < totalMandatory) {
      setErrorMessage(
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter them.");
      return;
    }
    if (role === "student") {
      setErrorMessage(
        "Student accounts are not permitted. Please register as Staff or Training Instructor.",
      );
      setRole("staff");
      return;
    }
    if (!facilityId) {
      setErrorMessage("Please select the company you work for.");
      return;
    }
    if (!isKm100Company && role !== "staff") {
      setErrorMessage(
        "Only Staff accounts can be registered for this company.",
      );
      setRole("staff");
      return;
    }
    if (role === "instructor" && !isKm100Company) {
      setErrorMessage(
        "Training Instructor accounts are only available for KM100.",
      );
      setRole("staff");
      return;
    }
    if (adminExists && role === "admin") {
      setErrorMessage(
        "A Property Custodian account has already been created. You can only create an account as Staff.",
      );
      setRole("staff");
      return;
    }
    if (!passkey.trim()) {
      setErrorMessage("Please enter the authorization passkey for your role.");
      return;
    }
    const isValidRolePasskey =
      role === "admin"
        ? isAuthorizedAdminPasskey(passkey.trim())
        : role === "instructor"
          ? isAuthorizedInstructorPasskey(passkey.trim())
          : isAuthorizedStaffPasskey(passkey.trim());
    if (!isValidRolePasskey) {
      setErrorMessage(
        role === "admin"
          ? "Invalid Custodian passkey. Please enter the authorized Custodian passkey."
          : role === "instructor"
            ? "Invalid Training Instructor passkey. Please enter the passkey issued by the Property Custodian."
            : "Invalid Staff passkey. Please enter the passkey issued by the Property Custodian.",
      );
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        "Please read and acknowledge the institutional acceptable use policy to register.",
      );
      setShowPolicyModal(true);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await registerAccount({
        fullName,
        email,
        password,
        role,
        facilityId,
        passkey: passkey.trim(),
      });

      if (res.success && res.user) {
        setAdminExists(hasLocalAdminAccount());
        try {
          localStorage.setItem(
            `km100_first_time_user_${res.user.id}`,
            "pending",
          );
        } catch {}
        onLoginSuccess(res.user, true);
      } else {
        setErrorMessage(
          res.error || "Unable to create your account. Please try again.",
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during sign-up.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-palette relative flex min-h-[100dvh] w-full flex-col items-center justify-center bg-slate-100/70 dark:bg-slate-950 px-4 py-8 text-slate-900 dark:text-slate-100 selection:bg-primary-500/20 selection:text-primary-800 dark:selection:text-primary-200">
      {/* Centered Single-Column Authentication Card */}
      <div className="relative z-10 w-full max-w-[440px] rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8 shadow-sm">
        <section className="flex flex-col">
          <div className="w-full">
            {/* Centered Title & Subtitle */}
            <div className="mb-6 text-center">
              <h1 className="text-xl font-heading font-bold tracking-tight text-slate-900 dark:text-white">
                {mode === "signin" && "Multi-Company Inventory"}
                {mode === "signup" &&
                  (adminExists
                    ? "Create Staff Account"
                    : "Create Custodian Account")}
                {mode === "forgot" && "Reset your password"}
                {mode === "reset" && "Set a new password"}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {mode === "signin" &&
                  "Sign in with your work email to open your workspace."}
                {mode === "signup" &&
                  (adminExists
                    ? "Register with your authorized institutional passkey."
                    : "Establish the initial Property Custodian account.")}
                {mode === "forgot" &&
                  "Enter your work email to receive a password reset link."}
                {mode === "reset" &&
                  "Create a strong password to restore access to your account."}
              </p>
            </div>

            {mode !== "signin" && mode !== "signup" && (
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Sign In</span>
                </button>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                  {mode === "forgot" ? "Account Recovery" : "New Credentials"}
                </span>
              </div>
            )}

            {/* Error Banner */}
            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-700 dark:text-rose-300 animate-slide-down"
              >
                <AlertTriangle
                  size={15}
                  className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400"
                />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Success Banner */}
            {successMessage && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/90 p-3 text-xs text-slate-800 dark:text-slate-200 shadow-sm animate-slide-down"
              >
                <CheckCircle2
                  size={15}
                  className="mt-0.5 shrink-0 text-primary-700 dark:text-primary-400"
                />
                <span className="leading-relaxed font-medium">
                  {successMessage}
                </span>
              </div>
            )}

            {/* Sign In Mode Form */}
            {mode === "signin" && (
              <div id="signin-panel" role="tabpanel">
                <form
                  onSubmit={handleSignIn}
                  className="space-y-4"
                  noValidate
                  autoComplete="off"
                >
                  <div>
                    <label htmlFor="signin-email" className={labelBase}>
                      Work email <span className="text-rose-500">*</span>
                    </label>
                    <div className={inputGroup}>
                      <span className={inputGroupIcon}>
                        <Mail size={15} />
                      </span>
                      <input
                        id="signin-email"
                        name="signin_email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="Enter your work email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputGroupField}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signin-password" className={labelBase}>
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <div className={inputGroup}>
                      <span className={inputGroupIcon}>
                        <Lock size={15} />
                      </span>
                      <input
                        id="signin-password"
                        name="signin_password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        data-lpignore="true"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputGroupField}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        className={inputGroupAction}
                      >
                        {showPassword ? (
                          <Eye size={15} />
                        ) : (
                          <EyeOff size={15} />
                        )}
                      </button>
                    </div>

                    {/* Remember me & Forgot Password Row */}
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-primary-600 focus:ring-primary-500/25 dark:bg-slate-800 cursor-pointer"
                        />
                        <span className="font-medium">Remember me</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:underline transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className={primaryButton}
                    >
                      {isLoading ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                          Signing in...
                        </>
                      ) : (
                        <>
                          Sign in to workspace
                          <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Create Account Mode Form */}
            {mode === "signup" && (
              <div id="signup-panel" role="tabpanel">
                <form
                  onSubmit={handleSignUp}
                  className="space-y-3.5"
                  noValidate
                >
                  <div>
                    <label htmlFor="signup-name" className={labelBase}>
                      Full name <span className="text-rose-500">*</span>
                    </label>
                    <div className={inputGroup}>
                      <span className={inputGroupIcon}>
                        <User size={15} />
                      </span>
                      <input
                        id="signup-name"
                        type="text"
                        required
                        autoComplete="name"
                        placeholder="Enter your full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className={inputGroupField}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-email" className={labelBase}>
                      Work email <span className="text-rose-500">*</span>
                    </label>
                    <div className={inputGroup}>
                      <span className={inputGroupIcon}>
                        <Mail size={15} />
                      </span>
                      <input
                        id="signup-email"
                        type="email"
                        required
                        autoComplete="off"
                        placeholder="Enter your work email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={inputGroupField}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="signup-company" className={labelBase}>
                        Company <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="signup-company"
                        name="company"
                        required
                        value={facilityId}
                        onChange={(event) => {
                          const nextFacilityId = event.target.value;
                          setFacilityId(nextFacilityId);
                          setRole((currentRole) => {
                            if (nextFacilityId !== DEFAULT_FACILITY_ID) {
                              return "staff";
                            }
                            if (!adminExists) return "admin";
                            return currentRole === "instructor" ||
                              currentRole === "staff"
                              ? currentRole
                              : "staff";
                          });
                        }}
                        className={inputBase}
                      >
                        {SIGNUP_COMPANIES.map((company) => (
                          <option key={company.id} value={company.id}>
                            {company.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="signup-role" className={labelBase}>
                        Role <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="signup-role"
                        name="role"
                        disabled={!isKm100Company}
                        value={isKm100Company ? role : "staff"}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className={`${inputBase} disabled:opacity-60 disabled:cursor-not-allowed`}
                      >
                        <option value="staff">Staff</option>
                        {isKm100Company && (
                          <option value="instructor">
                            Training Instructor
                          </option>
                        )}
                        {isKm100Company && !adminExists && (
                          <option value="admin">Property Custodian</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {/* Institutional Security Passkey Field */}
                  <div>
                    <label htmlFor="signup-passkey" className={labelBase}>
                      {role === "instructor"
                        ? "Instructor passkey"
                        : role === "admin"
                          ? "Custodian passkey"
                          : "Staff passkey"}{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className={inputGroup}>
                      <span className={inputGroupIcon}>
                        <Key size={15} />
                      </span>
                      <input
                        id="signup-passkey"
                        type={showPasskey ? "text" : "password"}
                        required
                        autoComplete="off"
                        placeholder="Enter authorization passkey"
                        value={passkey}
                        onChange={(e) => setPasskey(e.target.value)}
                        className={inputGroupField}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasskey((prev) => !prev)}
                        aria-label={
                          showPasskey ? "Hide passkey" : "Show passkey"
                        }
                        aria-pressed={showPasskey}
                        className={inputGroupAction}
                      >
                        {showPasskey ? <Eye size={15} /> : <EyeOff size={15} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="signup-password"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Password
                      </label>
                      {password.length > 0 && (
                        <span
                          className={`text-[11px] font-bold uppercase tracking-wider ${getStrengthMeta().text}`}
                        >
                          {getStrengthMeta().label}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signup-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        placeholder="Create a strong password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputWithAction}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 cursor-pointer"
                      >
                        {showPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>

                    {/* Password Strength Meter (Option B) */}
                    <div className="mt-2 flex gap-1" aria-hidden="true">
                      {requirements.map((item, index) => (
                        <span
                          key={item.label}
                          className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                            index < metRequirements
                              ? getStrengthMeta().color
                              : "bg-slate-200 dark:bg-slate-700"
                          }`}
                        />
                      ))}
                    </div>
                    <ul
                      className="mt-2 grid grid-cols-2 gap-1"
                      aria-live="polite"
                    >
                      {requirements.map((item) => (
                        <li
                          key={item.label}
                          className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                            item.met
                              ? allRequirementsMet
                                ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                : "text-primary-800 dark:text-primary-300 font-semibold"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {item.met ? (
                            <Check
                              size={12}
                              className={`shrink-0 stroke-[3] ${
                                allRequirementsMet
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-primary-700 dark:text-primary-400"
                              }`}
                            />
                          ) : (
                            <span className="h-2.5 w-2.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                          )}
                          <span className="truncate">
                            {item.label}
                            {!item.required && (
                              <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                (optional)
                              </span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="signup-confirm"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Confirm Password
                      </label>
                      {confirmPassword.length > 0 &&
                        (password === confirmPassword ? (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-primary-800 dark:text-primary-300 animate-slide-down">
                            <Check size={12} className="stroke-[3]" /> Passwords
                            match
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-rose-500 dark:text-rose-400 animate-slide-down">
                            Passwords do not match
                          </span>
                        ))}
                    </div>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signup-confirm"
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={inputWithAction}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        aria-pressed={showConfirmPassword}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Institutional Personnel Declaration Card */}
                  <div
                    className={`relative rounded-md border p-3.5 transition-all duration-200 cursor-default ${
                      acceptedTerms
                        ? "border-primary-500/80 bg-primary-50/50 dark:border-primary-600/70 dark:bg-primary-950/20 shadow-xs"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox Button */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={acceptedTerms}
                        onClick={() => {
                          if (!hasReadPolicy) {
                            setShowPolicyModal(true);
                          } else {
                            setAcceptedTerms((prev) => !prev);
                          }
                        }}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
                          acceptedTerms
                            ? "border-primary-700 bg-primary-700 dark:border-primary-600 dark:bg-primary-600 text-white shadow-xs"
                            : hasReadPolicy
                              ? "border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-900 hover:border-primary-600 dark:hover:border-primary-400 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm"
                              : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-primary-600 dark:hover:border-primary-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                        aria-label={
                          acceptedTerms
                            ? "Acknowledged company-wide acceptable use policy"
                            : hasReadPolicy
                              ? "Acknowledge company-wide acceptable use policy"
                              : "Open and read institutional acceptable use policy"
                        }
                        title={
                          hasReadPolicy
                            ? "Click to acknowledge"
                            : "Click to open and read policy"
                        }
                      >
                        {acceptedTerms && (
                          <Check
                            size={13}
                            strokeWidth={3}
                            className="text-white animate-in zoom-in-75 duration-100"
                          />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Personnel Declaration
                          </span>
                          {acceptedTerms && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-primary-300/80 dark:border-primary-700/60 bg-primary-50 dark:bg-primary-950/60 px-2 py-0.5 text-[10px] font-bold text-primary-800 dark:text-primary-300">
                              <Check size={10} strokeWidth={2.5} /> Acknowledged
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {hasReadPolicy ? (
                            <>
                              I confirm that I am authorized personnel of a
                              participating company and agree to the{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setShowPolicyModal(true);
                                }}
                                className="inline-flex items-center gap-0.5 font-semibold text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 underline underline-offset-2 transition-colors cursor-pointer"
                              >
                                <span>institutional acceptable use policy</span>
                                <ExternalLink size={10} className="shrink-0" />
                              </button>
                              .
                            </>
                          ) : (
                            <>
                              You must read the{" "}
                              <button
                                type="button"
                                onClick={() => {
                                  setShowPolicyModal(true);
                                }}
                                className="inline-flex items-center gap-0.5 font-semibold text-primary-700 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 underline underline-offset-2 transition-colors cursor-pointer"
                              >
                                <span>institutional acceptable use policy</span>
                                <ExternalLink size={10} className="shrink-0" />
                              </button>{" "}
                              to the bottom before acknowledging.
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={primaryButton}
                  >
                    {isLoading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Creating account...
                      </>
                    ) : (
                      <>
                        <UserPlus size={16} />
                        {role === "admin"
                          ? "Register Custodian Account"
                          : role === "instructor"
                            ? "Register Training Instructor"
                            : "Register Staff Account"}
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* Forgot Password Mode Form */}
            {mode === "forgot" && (
              <div
                id="forgot-panel"
                role="region"
                aria-label="Password recovery"
              >
                <form
                  onSubmit={handleForgotPasswordSubmit}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label htmlFor="forgot-email" className={labelBase}>
                      Registered Employee Email
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="forgot-email"
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="Enter your email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${inputWithIcon} pr-3`}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      An official recovery link will be dispatched through
                      Supabase Auth to this email address.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={primaryButton}
                  >
                    {isLoading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Sending recovery link...
                      </>
                    ) : (
                      <>
                        Send Recovery Link
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      Remember your password?{" "}
                      <span className="text-primary-700 dark:text-primary-400 underline">
                        Sign in
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Set New Password Mode Form (Triggered via Supabase Recovery Link) */}
            {mode === "reset" && (
              <div id="reset-panel" role="region" aria-label="Set new password">
                <div className="mb-4 flex items-center gap-2 rounded-md border border-primary-200/80 dark:border-primary-800/60 bg-primary-50/60 dark:bg-primary-950/30 px-3.5 py-2.5 text-xs text-primary-900 dark:text-primary-200">
                  <ShieldCheck
                    size={16}
                    className="text-primary-700 dark:text-primary-400 shrink-0"
                  />
                  <p className="leading-snug">
                    <strong className="font-semibold">
                      Authorized Recovery Session
                    </strong>
                    : Choose a strong permanent password to restore access to
                    your account.
                  </p>
                </div>

                <form
                  onSubmit={handleResetPasswordSubmit}
                  className="space-y-4"
                  noValidate
                >
                  <div>
                    <label htmlFor="reset-password" className={labelBase}>
                      New Password
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="reset-password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        placeholder="Create a strong new password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputWithAction}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        aria-pressed={showPassword}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 cursor-pointer"
                      >
                        {showPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>

                    {/* Password Strength Meter */}
                    <div className="mt-2 flex gap-1" aria-hidden="true">
                      {requirements.map((item, index) => (
                        <span
                          key={item.label}
                          className={`h-1 flex-1 rounded-full transition-all duration-300 ${
                            index < metRequirements
                              ? getStrengthMeta().color
                              : "bg-slate-200 dark:bg-slate-700"
                          }`}
                        />
                      ))}
                    </div>
                    <ul
                      className="mt-2 grid grid-cols-2 gap-1"
                      aria-live="polite"
                    >
                      {requirements.map((item) => (
                        <li
                          key={item.label}
                          className={`flex items-center gap-1.5 text-[11px] transition-colors ${
                            item.met
                              ? allRequirementsMet
                                ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                : "text-primary-800 dark:text-primary-300 font-semibold"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {item.met ? (
                            <Check
                              size={12}
                              className={`shrink-0 stroke-[3] ${
                                allRequirementsMet
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-primary-700 dark:text-primary-400"
                              }`}
                            />
                          ) : (
                            <span className="h-2.5 w-2.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                          )}
                          <span className="truncate">{item.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label htmlFor="reset-confirm" className={labelBase}>
                        Confirm New Password
                      </label>
                      {confirmPassword.length > 0 &&
                        (password === confirmPassword ? (
                          <span className="flex items-center gap-1 text-[11px] font-semibold text-primary-800 dark:text-primary-300 animate-slide-down">
                            <Check size={12} className="stroke-[3]" /> Passwords
                            match
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 animate-slide-down">
                            Passwords do not match
                          </span>
                        ))}
                    </div>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="reset-confirm"
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        placeholder="Re-enter your new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={inputWithAction}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? "Hide password"
                            : "Show password"
                        }
                        aria-pressed={showConfirmPassword}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={primaryButton}
                  >
                    {isLoading ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Updating password...
                      </>
                    ) : (
                      <>
                        <KeyRound size={16} />
                        Update Password &amp; Sign In
                      </>
                    )}
                  </button>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      Cancel and return to{" "}
                      <span className="text-primary-700 dark:text-primary-400 underline">
                        Sign In
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Footer Toggle + Member Companies Strip */}
      <div className="relative z-10 mt-5 w-full max-w-[440px] text-center">
        {(mode === "signin" || mode === "signup") && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === "signin" ? (
              adminExists ? (
                "Need your account credentials? Contact your Property Custodian."
              ) : (
                <>
                  No Property Custodian yet?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="font-semibold text-slate-800 dark:text-slate-200 hover:underline cursor-pointer"
                  >
                    Create Custodian account
                  </button>
                </>
              )
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-slate-800 dark:text-slate-200 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        )}

        <div className="mt-4 border-t border-slate-200/80 dark:border-slate-800 pt-4">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Member Companies
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {LOGIN_LOGOS.map((facility) => {
              const badgeLabel = MEMBER_BADGE_LABELS[facility.id];
              return (
                <div
                  key={facility.id}
                  title={facility.fullName}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 shadow-xs"
                >
                  <img
                    src={facility.logo}
                    alt={facility.shortName}
                    className={
                      isEmblemLogo(facility.id)
                        ? "h-5 w-5 shrink-0 object-contain"
                        : "h-4 w-auto shrink-0 object-contain"
                    }
                  />
                  {badgeLabel && (
                    <span className="text-[11px] font-bold tracking-tight text-slate-700 dark:text-slate-200">
                      {badgeLabel}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Acceptable Use Policy Institutional Modal */}
      {showPolicyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="policy-modal-title"
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowPolicyModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-modal"
          onClick={() => setShowPolicyModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal flex flex-col max-h-[90vh]"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-100 text-primary-800 dark:bg-primary-950/80 dark:text-primary-300 border border-primary-200/80 dark:border-primary-800/60">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3
                    id="policy-modal-title"
                    className="text-sm font-bold text-slate-900 dark:text-white"
                  >
                    Institutional Acceptable Use Policy
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Shared Inventory System &bull; Property Custody
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div
              ref={policyScrollRef}
              onScroll={handlePolicyScroll}
              className="p-6 overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300 max-h-[55vh]"
            >
              <div className="rounded-md border border-primary-200/60 dark:border-primary-800/40 bg-primary-50/50 dark:bg-primary-950/20 p-3 text-[11px] text-primary-900 dark:text-primary-200">
                <span className="font-semibold">Notice to All Staff:</span>{" "}
                Access to this system is restricted to certified property
                custodians, authorized staff members, and administration
                personnel.
              </div>

              <div className="space-y-3.5">
                <div className="flex gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px]">
                    1
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      Physical Asset &amp; Equipment Stewardship
                    </h4>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      All tools, machinery, and training equipment entered,
                      updated, or checked out must accurately reflect physical
                      room counts. Equipment must only be used for approved
                      training curricula and official facility programs.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px]">
                    2
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      Tamper-Evident Audit Logging
                    </h4>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Every stock count change, room transfer, remark update, or
                      item disposition is recorded with an immutable timestamp
                      and associated user identity for official institutional
                      property audits.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[11px]">
                    3
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      Credential &amp; Passkey Confidentiality
                    </h4>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Property custodian passkeys and user accounts are strictly
                      non-transferable. Staff members must never share passkeys
                      or leave active sessions unattended on communal training
                      facility terminals.
                    </p>
                  </div>
                </div>
              </div>

              {/* Reading Progress Notice */}
              {!hasScrolledToBottom && (
                <div className="pt-2 text-center">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary-700 dark:text-primary-400">
                    <span>Scroll to bottom to read all conditions</span>
                    <ChevronDown
                      size={12}
                      className="animate-bounce shrink-0"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end border-t border-slate-200 dark:border-slate-800 px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40">
              <button
                type="button"
                disabled={!hasScrolledToBottom}
                onClick={() => {
                  setHasReadPolicy(true);
                  setAcceptedTerms(true);
                  setShowPolicyModal(false);
                }}
                className={`flex items-center justify-center rounded-md px-4 py-2 text-xs font-semibold transition-all shadow-xs ${
                  hasScrolledToBottom
                    ? "bg-primary-700 hover:bg-primary-800 text-white cursor-pointer active:scale-[0.98]"
                    : "bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-60"
                }`}
                title={
                  hasScrolledToBottom
                    ? "Acknowledge policy"
                    : "Scroll to bottom to read all policy terms"
                }
              >
                <span>I Understand &amp; Acknowledge</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Ã¢â€â‚¬Ã¢â€â‚¬ Organized Auth Styles (Placed Below Component for Easy Debugging)
const inputGroup =
  "flex w-full items-stretch overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xs transition-all focus-within:border-slate-400 dark:focus-within:border-slate-500 focus-within:ring-2 focus-within:ring-slate-900/10";

const inputGroupIcon =
  "flex w-10 shrink-0 items-center justify-center border-r border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 text-slate-400 dark:text-slate-400";

const inputGroupField =
  "min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";

const inputGroupAction =
  "flex w-10 shrink-0 items-center justify-center border-l border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-500 cursor-pointer";

const inputBase =
  "w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 shadow-xs disabled:cursor-not-allowed disabled:opacity-60";

const inputWithIcon = `${inputBase} pl-10`;

const inputWithAction = `${inputBase} pl-10 pr-11`;

const labelBase =
  "mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300";

const primaryButton =
  "flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-500/25 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer";
