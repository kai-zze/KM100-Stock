import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building,
  Check,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Key,
  KeyRound,
  Lock,
  Mail,
  Package,
  Shield,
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

const FEATURES = [
  {
    icon: Package,
    title: "Real-Time Equipment Register",
    detail:
      "Monitor active stock, working conditions, and remarks with instant cloud synchronization.",
  },
  {
    icon: Building,
    title: "Workshop & Facility Mapping",
    detail:
      "Organize machinery, tools, and computer units room-by-room with fast facility switching.",
  },
  {
    icon: FileSpreadsheet,
    title: "Official Audit & Excel Reports",
    detail:
      "Generate institutional multi-sheet workbooks and printable physical custody sign-off sheets.",
  },
  {
    icon: Shield,
    title: "Role-Based Custodian Governance",
    detail:
      "Passkey-authorized schema controls for Custodians and fast auditing tools for Staff.",
  },
];

const LOGIN_LOGO_ORDER = [
  "fac-km100-stc",
  "fac-knoah-mari",
  "fac-red-goose",
  "fac-petc",
];

const LOGIN_LOGOS: Facility[] = LOGIN_LOGO_ORDER.map((id) =>
  DEFAULT_FACILITIES.find((facility) => facility.id === id),
).filter((facility): facility is Facility => Boolean(facility));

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
  // Selected Sign-In Portal indicator ("admin" | "instructor" | "staff")
  const [signInPortal, setSignInPortal] = useState<
    "admin" | "instructor" | "staff"
  >("staff");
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
    <div className="auth-palette relative flex min-h-[100dvh] w-full items-center justify-center bg-slate-50 dark:bg-slate-950 p-3 sm:p-6 text-slate-900 dark:text-slate-100 selection:bg-primary-500/20 selection:text-primary-800 dark:selection:text-primary-200">
      {/* Main Authentication Card */}
      <div className="relative z-10 w-full max-w-5xl overflow-hidden rounded-lg sm:rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/10 dark:shadow-black/50 ring-1 ring-slate-900/5 dark:ring-white/5 lg:grid lg:grid-cols-[1.05fr_1fr]">
        {/* Left Institutional Brand Panel (Visible on Desktop/Tablet Landscape) */}
        <aside className="relative hidden flex-col justify-center overflow-hidden border-r border-orange-100 dark:border-slate-800 bg-orange-50/70 dark:bg-slate-900/70 p-8 lg:p-10 text-slate-900 dark:text-slate-100 lg:flex">
          <div className="relative">
            {/* Institution Header */}
            <div className="flex items-center gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-heading font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                  Shared Inventory Workspace
                </h2>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  For all four companies
                </p>
                <div className="mt-4 flex items-center gap-2.5">
                  {LOGIN_LOGOS.map((facility) => (
                    <img
                      key={facility.id}
                      src={facility.logo}
                      alt={facility.shortName}
                      title={facility.fullName}
                      className={
                        isEmblemLogo(facility.id)
                          ? "h-12 w-12 shrink-0 object-contain"
                          : "h-7 w-auto shrink-0 object-contain"
                      }
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Institutional Hero Copy */}
            <div className="mt-8 max-w-sm">
              <h1 className="text-2xl sm:text-[28px] font-heading font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.2] text-balance">
                One inventory system across four companies
              </h1>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Room-by-room property tracking, real-time condition audits, and
                official custody reports across all four companies.
              </p>
            </div>

            {/* Feature Highlights */}
            <ul className="mt-6 space-y-3.5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <li
                    key={feature.title}
                    className="flex items-start gap-3 group"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-500/10 border border-primary-500/20 text-primary-800 dark:text-primary-300 shadow-sm group-hover:scale-105 transition-transform">
                      <Icon size={15} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs sm:text-sm font-heading font-bold tracking-tight text-slate-900 dark:text-white">
                        {feature.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                        {feature.detail}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Right Form Panel */}
        <section className="p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          {/* Mobile-only Branding Header */}
          <div className="mb-4 flex items-center gap-3 lg:hidden">
            <div className="min-w-0">
              <p className="text-sm font-heading font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                Shared Inventory Workspace
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                For all four companies
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {LOGIN_LOGOS.map((facility) => (
                  <img
                    key={facility.id}
                    src={facility.logo}
                    alt={facility.shortName}
                    title={facility.fullName}
                    className={
                      isEmblemLogo(facility.id)
                        ? "h-9 w-9 shrink-0 object-contain"
                        : "h-5 w-auto shrink-0 object-contain"
                    }
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Centered Form Wrapper - Optically balanced with left hero panel on desktop */}
          <div className="w-full max-w-sm sm:max-w-md mx-auto my-auto lg:my-0 lg:pt-1">
            {/* Title & Subtitle */}
            <div className="mb-5">
              <h2 className="text-xl sm:text-2xl font-heading font-extrabold tracking-tight text-slate-900 dark:text-white">
                {mode === "signin" && "Sign in to your workspace"}
                {mode === "signup" &&
                  (adminExists
                    ? "Create Staff Account"
                    : "Create Custodian Account")}
                {mode === "forgot" && "Reset your password"}
                {mode === "reset" && "Set a new password"}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {mode === "signin" &&
                  "Enter your employee credentials to access the inventory register."}
                {mode === "signup" &&
                  (adminExists
                    ? "A Property Custodian account has already been created. Register your authorized Staff account."
                    : "No registered account detected. Register as the Property Custodian to establish your company inventory access.")}
                {mode === "forgot" &&
                  "Enter your registered employee email to receive a secure Supabase recovery link."}
                {mode === "reset" &&
                  "Create a strong, secure password to restore access to your account."}
              </p>
            </div>

            {/* Authentication Tabs / Mode Navigation */}
            {mode === "signin" || mode === "signup" ? (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mb-6 grid grid-cols-2 gap-1 rounded-md border border-slate-200/90 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-800/80 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  aria-controls="signin-panel"
                  onClick={() => switchMode("signin")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                    mode === "signin"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <KeyRound
                    size={13}
                    className={
                      mode === "signin"
                        ? "text-primary-700 dark:text-primary-400"
                        : "text-slate-500 dark:text-slate-400"
                    }
                  />
                  <span>Sign in</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  aria-controls="signup-panel"
                  onClick={() => switchMode("signup")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                    mode === "signup"
                      ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <UserPlus
                    size={13}
                    className={
                      mode === "signup"
                        ? "text-primary-700 dark:text-primary-400"
                        : "text-slate-500 dark:text-slate-400"
                    }
                  />
                  <span>Create account</span>
                </button>
              </div>
            ) : (
              <div className="mb-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-3">
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Back to Sign In</span>
                </button>
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary-700 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2 py-0.5 rounded-md border border-primary-200/60 dark:border-primary-900/40">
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
                  {/* Separate Role Portal Selector */}
                  <div>
                    <span className={labelBase}>Select Portal</span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-1">
                      {(
                        [
                          { id: "admin", label: "Property Custodian" },
                          { id: "instructor", label: "Training Instructor" },
                          { id: "staff", label: "Staff" },
                        ] as const
                      ).map((portal) => (
                        <button
                          key={portal.id}
                          type="button"
                          onClick={() => setSignInPortal(portal.id)}
                          className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                            signInPortal === portal.id
                              ? "bg-primary-700 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800"
                          }`}
                        >
                          {portal.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signin-email" className={labelBase}>
                      {signInPortal === "admin"
                        ? "Custodian Email"
                        : signInPortal === "instructor"
                          ? "Instructor Email"
                          : "Staff Email"}
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signin-email"
                        name="signin_email"
                        type="email"
                        required
                        autoComplete="off"
                        placeholder="Enter your email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${inputWithIcon} pr-3`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signin-password"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signin-password"
                        name="signin_password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="new-password"
                        data-lpignore="true"
                        placeholder="Enter your password"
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

                    {/* Remember me & Forgot Password Row */}
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <label className="flex items-center gap-2 cursor-pointer select-none text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-primary-700 focus:ring-primary-500/25 dark:bg-slate-800 cursor-pointer"
                        />
                        <span className="font-medium">Remember me</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="font-semibold text-primary-700 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-300 hover:underline transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 sm:pt-5">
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
                          Sign in to Workspace
                          <ArrowRight size={16} />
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
                      Full Name
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signup-name"
                        type="text"
                        required
                        autoComplete="name"
                        placeholder="Enter your full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className={`${inputWithIcon} pr-3`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-email" className={labelBase}>
                      Employee Email
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signup-email"
                        type="email"
                        required
                        autoComplete="off"
                        placeholder="Enter your employee email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={`${inputWithIcon} pr-3`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="signup-company" className={labelBase}>
                      Company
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

                  {/* Company-specific institutional role selection */}
                  <div>
                    <label className={labelBase}>Institutional Role</label>
                    {!isKm100Company ? (
                      <div className="flex items-center justify-between rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Staff
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Only Staff accounts are available for this company.
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div
                          className={`grid grid-cols-1 ${
                            adminExists ? "sm:grid-cols-2" : "sm:grid-cols-3"
                          } gap-1.5`}
                        >
                          {(
                            [
                              {
                                id: "staff",
                                label: "Staff",
                                desc: "Audits & inventory",
                              },
                              {
                                id: "instructor",
                                label: "Training Instructor",
                                desc: "Approve borrows",
                              },
                              ...(!adminExists
                                ? [
                                    {
                                      id: "admin" as const,
                                      label: "Property Custodian",
                                      desc: "Initial setup",
                                    },
                                  ]
                                : []),
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setRole(opt.id)}
                              className={`rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                                role === opt.id
                                  ? "border-primary-600 bg-primary-50/70 dark:bg-primary-950/40"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-slate-300"
                              }`}
                            >
                              <p
                                className={`text-xs font-bold leading-tight ${
                                  role === opt.id
                                    ? "text-primary-800 dark:text-primary-300"
                                    : "text-slate-800 dark:text-slate-200"
                                }`}
                              >
                                {opt.label}
                              </p>
                              <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                                {opt.desc}
                              </p>
                            </button>
                          ))}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {adminExists
                            ? "Select Staff or Training Instructor for KM100."
                            : "Staff and Training Instructor accounts are available. The first account may also establish the KM100 Property Custodian."}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Institutional Security Passkey Field */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="signup-passkey"
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
                      >
                        <KeyRound
                          size={13}
                          className="text-primary-700 dark:text-primary-400"
                        />
                        {role === "instructor"
                          ? "Training Instructor Authorization Passkey"
                          : role === "admin"
                            ? "Custodian Authorization Passkey"
                            : "Staff Authorization Passkey"}
                      </label>
                    </div>
                    <div className="relative">
                      <Key
                        size={16}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                      />
                      <input
                        id="signup-passkey"
                        type={showPasskey ? "text" : "password"}
                        required
                        autoComplete="off"
                        placeholder={
                          role === "instructor"
                            ? "Enter Training Instructor passkey"
                            : role === "admin"
                              ? "Enter Custodian passkey"
                              : "Enter Staff passkey"
                        }
                        value={passkey}
                        onChange={(e) => setPasskey(e.target.value)}
                        className={`${inputWithAction} font-sans font-medium tracking-wide`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasskey((prev) => !prev)}
                        aria-label={
                          showPasskey ? "Hide passkey" : "Show passkey"
                        }
                        aria-pressed={showPasskey}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 cursor-pointer"
                      >
                        {showPasskey ? <Eye size={16} /> : <EyeOff size={16} />}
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
const inputBase =
  "w-full rounded-md border border-slate-300/80 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/80 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:text-slate-400 dark:placeholder:text-slate-500 dark:text-slate-400 transition-all focus:border-primary-600 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-primary-500/15 shadow-sm disabled:cursor-not-allowed disabled:opacity-60";

const inputWithIcon = `${inputBase} pl-10`;

const inputWithAction = `${inputBase} pl-10 pr-11`;

const labelBase =
  "mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300";

const primaryButton =
  "flex w-full items-center justify-center gap-2 rounded-md bg-primary-700 hover:bg-primary-800 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/25 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer";
