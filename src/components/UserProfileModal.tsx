import React, { useState } from "react";
import {
  X,
  User,
  Lock,
  Eye,
  EyeOff,
  Shield,
  ShieldCheck,
  CheckCircle2,
  Check,
  KeyRound,
  RotateCcw,
  UserPlus,
} from "lucide-react";
import {
  AppUser,
  AuditStaffMember,
  DEFAULT_FACILITIES,
  DEFAULT_FACILITY_ID,
} from "../types/inventory";
import {
  updateUserProfile,
  getInstitutionalPasskeys,
  updateInstitutionalPasskeys,
  resetInstitutionalPasskeys,
  provisionAccountByCustodian,
  listInstitutionalStaff,
} from "../utils/auth";

interface Props {
  isOpen: boolean;
  currentUser: AppUser;
  onClose: () => void;
  onUserUpdated: (updatedUser: AppUser) => void;
  onPasswordChanged?: () => void;
}

export const UserProfileModal: React.FC<Props> = ({
  isOpen,
  currentUser,
  onClose,
  onUserUpdated,
  onPasswordChanged,
}) => {
  const [activeTab, setActiveTab] = useState<
    "profile" | "accounts" | "passkeys"
  >("profile");
  const [fullName, setFullName] = useState(currentUser.fullName || "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Custodian account provisioning state (Admin only)
  const [staffMembers, setStaffMembers] = useState<AuditStaffMember[]>([]);
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empCompany, setEmpCompany] = useState(DEFAULT_FACILITY_ID);
  const [empRole, setEmpRole] = useState<"staff" | "instructor">("staff");
  const [empPassword, setEmpPassword] = useState("");
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [accountErrorMsg, setAccountErrorMsg] = useState("");
  const [accountSuccessMsg, setAccountSuccessMsg] = useState("");

  // Role passkey state (Admin only) - keep inputs empty by default
  const [staffPasskey, setStaffPasskey] = useState("");
  const [instructorPasskey, setInstructorPasskey] = useState("");
  const [showStaffPasskey, setShowStaffPasskey] = useState(false);
  const [showInstructorPasskey, setShowInstructorPasskey] = useState(false);
  const [passkeyErrorMsg, setPasskeyErrorMsg] = useState("");
  const [passkeySuccessMsg, setPasskeySuccessMsg] = useState("");

  // Reset draft fields whenever opened or currentUser changes
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab("profile");
      setFullName(currentUser.fullName || "");
      setNewPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setErrorMsg("");
      setSuccessMsg("");
      setStaffPasskey("");
      setInstructorPasskey("");
      setShowStaffPasskey(false);
      setShowInstructorPasskey(false);
      setPasskeyErrorMsg("");
      setPasskeySuccessMsg("");
      setEmpName("");
      setEmpEmail("");
      setEmpCompany(DEFAULT_FACILITY_ID);
      setEmpRole("staff");
      setEmpPassword("");
      setShowEmpPassword(false);
      setAccountErrorMsg("");
      setAccountSuccessMsg("");
      if (currentUser.role === "admin") {
        listInstitutionalStaff()
          .then(setStaffMembers)
          .catch(() => {});
      }
    }
  }, [isOpen, currentUser]);

  // Close modal on Escape key press
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const requirements = [
    { label: "A minimum of 8 characters", met: newPassword.length >= 8 },
    {
      label: "Lower and uppercase letters",
      met: /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    },
    { label: "At least 1 number", met: /\d/.test(newPassword) },
    { label: "At least 1 symbol", met: /[^A-Za-z0-9]/.test(newPassword) },
  ];
  const metRequirements = requirements.filter((item) => item.met).length;
  const isPasswordMet = metRequirements === requirements.length;
  const passwordsMatch =
    newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!fullName.trim()) {
      setErrorMsg("Full name cannot be empty.");
      return;
    }

    if (newPassword) {
      if (!isPasswordMet) {
        setErrorMsg(
          "Password must satisfy all security requirements (minimum 8 characters with letters, numbers, and symbols).",
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg("Passwords do not match. Please re-enter them.");
        return;
      }
    }

    const isChangingPassword = Boolean(newPassword && newPassword.trim());

    setIsLoading(true);
    try {
      const res = await updateUserProfile({
        fullName: fullName.trim(),
        newPassword: isChangingPassword ? newPassword.trim() : undefined,
      });

      if (res.success && res.user) {
        if (isChangingPassword) {
          setSuccessMsg(
            "Password updated successfully! Signing you out to verify your new password...",
          );
          setTimeout(() => {
            onClose();
            if (onPasswordChanged) {
              onPasswordChanged();
            }
          }, 1100);
        } else {
          setSuccessMsg("Account updated successfully!");
          onUserUpdated(res.user);
          setTimeout(() => {
            onClose();
          }, 900);
        }
      } else {
        setErrorMsg(res.error || "Failed to update account.");
      }
    } catch {
      setErrorMsg("An unexpected error occurred while saving.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSavePasskeys = (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyErrorMsg("");
    setPasskeySuccessMsg("");

    const nextStaff = staffPasskey.trim();
    const nextInstructor = instructorPasskey.trim();

    if (!nextStaff && !nextInstructor) {
      setPasskeyErrorMsg(
        "Enter a new Staff or Training Instructor passkey to update.",
      );
      return;
    }
    if (nextStaff && nextStaff.length < 6) {
      setPasskeyErrorMsg("Staff passkey must be at least 6 characters.");
      return;
    }
    if (nextInstructor && nextInstructor.length < 6) {
      setPasskeyErrorMsg(
        "Training Instructor passkey must be at least 6 characters.",
      );
      return;
    }

    const current = getInstitutionalPasskeys();
    const effectiveStaff = nextStaff || current.staffPasskey;
    const effectiveInstructor = nextInstructor || current.instructorPasskey;
    if (
      effectiveStaff.replace(/[-\s]/g, "").toLowerCase() ===
      effectiveInstructor.replace(/[-\s]/g, "").toLowerCase()
    ) {
      setPasskeyErrorMsg(
        "Staff and Training Instructor passkeys must be different.",
      );
      return;
    }

    const res = updateInstitutionalPasskeys({
      staffPasskey: nextStaff || undefined,
      instructorPasskey: nextInstructor || undefined,
    });

    if (res.success) {
      setStaffPasskey("");
      setInstructorPasskey("");
      setPasskeySuccessMsg(
        "Role passkeys updated successfully! New Staff and Training Instructor registrations will require these passkeys.",
      );
    } else {
      setPasskeyErrorMsg(res.error || "Failed to update passkeys.");
    }
  };

  const handleResetPasskeys = () => {
    resetInstitutionalPasskeys();
    setStaffPasskey("");
    setInstructorPasskey("");
    setPasskeyErrorMsg("");
    setPasskeySuccessMsg(
      "Passkeys restored to defaults (Staff: KM100-STAFF-2026, Instructor: KM100-INSTRUCTOR-2026).",
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-400">
              {activeTab === "passkeys" ? (
                <KeyRound size={18} />
              ) : activeTab === "accounts" ? (
                <UserPlus size={18} />
              ) : (
                <User size={18} />
              )}
            </div>
            <div>
              <h2
                id="profile-modal-title"
                className="text-base font-heading font-bold text-slate-900 dark:text-white leading-tight"
              >
                {activeTab === "passkeys"
                  ? "Role Passkeys"
                  : activeTab === "accounts"
                    ? "Employee Accounts"
                    : "Account Settings"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeTab === "passkeys"
                  ? "Manage the separate Staff and Training Instructor registration passkeys"
                  : activeTab === "accounts"
                    ? "Create staff & instructor credentials and view active personnel"
                    : "Update your display name and security credentials"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close profile settings"
            className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* User Identity Info */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider">
              Signed-in Email
            </div>
            <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
              {currentUser.email}
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
              currentUser.role === "admin"
                ? "bg-primary-100 text-primary-800 dark:bg-primary-950/80 dark:text-primary-300"
                : "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200"
            }`}
          >
            {currentUser.role === "admin" ? (
              <Shield
                size={13}
                className="text-primary-700 dark:text-primary-400"
              />
            ) : (
              <User size={13} />
            )}
            {currentUser.role === "admin" ? "Admin / Custodian" : "Staff"}
          </span>
        </div>

        {/* Admin Tabs */}
        {currentUser.role === "admin" && (
          <div
            role="tablist"
            aria-label="Account settings sections"
            className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "profile"}
              onClick={() => {
                setActiveTab("profile");
                setErrorMsg("");
                setSuccessMsg("");
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "profile"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <User size={13} />
              <span>Profile</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "accounts"}
              onClick={() => {
                setActiveTab("accounts");
                setAccountErrorMsg("");
                setAccountSuccessMsg("");
                listInstitutionalStaff()
                  .then(setStaffMembers)
                  .catch(() => {});
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "accounts"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <UserPlus
                size={13}
                className={
                  activeTab === "accounts"
                    ? "text-primary-700 dark:text-primary-400"
                    : "text-slate-500 dark:text-slate-400"
                }
              />
              <span>Accounts</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "passkeys"}
              onClick={() => {
                setActiveTab("passkeys");
                setPasskeyErrorMsg("");
                setPasskeySuccessMsg("");
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === "passkeys"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm font-bold"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <KeyRound
                size={13}
                className={
                  activeTab === "passkeys"
                    ? "text-primary-700 dark:text-primary-400"
                    : "text-slate-500 dark:text-slate-400"
                }
              />
              <span>Passkeys</span>
            </button>
          </div>
        )}

        {/* Tab 1: Profile & Personal Password */}
        {activeTab === "profile" && (
          <>
            {/* Alerts */}
            {errorMsg && (
              <div
                role="alert"
                className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div
                role="status"
                className="p-3 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-900/50 rounded-xl text-xs font-semibold text-primary-800 dark:text-primary-300 flex items-center gap-2"
              >
                <CheckCircle2 size={16} />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-4 text-xs sm:text-sm"
            >
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name / Display Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Property Custodian"
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/40 text-slate-900 dark:text-slate-100 transition-colors"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-slate-700 dark:text-slate-300 mb-0.5 flex items-center gap-1.5">
                  <Lock size={14} className="text-primary-700" />
                  <span>Change Personal Password</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    (optional)
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  Leave blank to keep your current password. For security,
                  changing your password will automatically sign you out so you
                  can sign in with your new password.
                </p>

                {/* New Password Field */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full pl-3 pr-10 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/40 text-slate-900 dark:text-slate-100 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 dark:text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>

                    {/* Password Strength Meter Bar */}
                    {newPassword && (
                      <>
                        <div className="mt-2 flex gap-1" aria-hidden="true">
                          {requirements.map((item, index) => (
                            <span
                              key={item.label}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                index < metRequirements
                                  ? isPasswordMet
                                    ? "bg-emerald-600"
                                    : "bg-primary-500"
                                  : "bg-slate-200 dark:bg-slate-700"
                              }`}
                            />
                          ))}
                        </div>

                        {/* Requirements Checklist */}
                        <ul className="mt-2 space-y-1">
                          {requirements.map((item) => (
                            <li
                              key={item.label}
                              className={`flex items-center gap-1.5 text-xs transition-colors ${
                                item.met
                                  ? isPasswordMet
                                    ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                    : "text-primary-800 dark:text-primary-300 font-semibold"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {item.met ? (
                                <Check
                                  size={13}
                                  className={`shrink-0 ${
                                    isPasswordMet
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : "text-primary-700 dark:text-primary-400"
                                  }`}
                                />
                              ) : (
                                <span className="h-3 w-3 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                              )}
                              <span>{item.label}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>

                  {/* Confirm Password Field */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your new password"
                        className="w-full pl-3 pr-10 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/40 text-slate-900 dark:text-slate-100 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 dark:text-slate-400 hover:text-slate-600 cursor-pointer"
                        title={
                          showConfirmPassword
                            ? "Hide password"
                            : "Show password"
                        }
                      >
                        {showConfirmPassword ? (
                          <Eye size={16} />
                        ) : (
                          <EyeOff size={16} />
                        )}
                      </button>
                    </div>

                    {/* Match Indicator */}
                    {confirmPassword && (
                      <div className="mt-1.5">
                        {passwordsMatch ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-800 dark:text-primary-300">
                            <Check size={13} /> Passwords match
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500">
                            <X size={13} /> Passwords do not match
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isLoading ||
                    (newPassword ? !isPasswordMet || !passwordsMatch : false)
                  }
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-primary-700 hover:bg-primary-800 text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isLoading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </>
        )}

        {/* Tab 2: Role Passkeys (Admin Only) */}
        {activeTab === "passkeys" && currentUser.role === "admin" && (
          <form
            onSubmit={handleSavePasskeys}
            className="space-y-4 text-xs sm:text-sm"
          >
            {/* Security Explanation */}
            <div className="p-3 bg-primary-50/70 dark:bg-primary-950/30 border border-primary-200/80 dark:border-primary-800/60 rounded-xl text-xs text-primary-900 dark:text-primary-200 flex items-start gap-2.5">
              <ShieldCheck
                size={16}
                className="text-primary-700 dark:text-primary-400 shrink-0 mt-0.5"
              />
              <div className="leading-relaxed">
                <p className="font-semibold">Role Passkey Authority</p>
                <p className="text-[11px] text-primary-800/90 dark:text-primary-300/90 mt-0.5">
                  As Property Custodian, you control separate registration
                  passkeys for Staff and Training Instructor. You can change
                  either passkey at any time.
                </p>
              </div>
            </div>

            {/* Alerts */}
            {passkeyErrorMsg && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300">
                {passkeyErrorMsg}
              </div>
            )}
            {passkeySuccessMsg && (
              <div className="p-3 bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-900/50 rounded-xl text-xs font-semibold text-primary-800 dark:text-primary-300 flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>{passkeySuccessMsg}</span>
              </div>
            )}

            {/* Staff Passkey Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="staff-passkey"
                  className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <KeyRound
                    size={14}
                    className="text-primary-700 dark:text-primary-400"
                  />
                  <span>Staff Passkey</span>
                </label>
                <span className="text-[10px] text-primary-700 dark:text-primary-400 font-sans font-semibold">
                  Custodian Controlled
                </span>
              </div>
              <div className="relative">
                <input
                  id="staff-passkey"
                  type={showStaffPasskey ? "text" : "password"}
                  value={staffPasskey}
                  onChange={(e) => setStaffPasskey(e.target.value)}
                  placeholder="Enter new Staff passkey (leave blank to keep current)"
                  className="w-full pl-3 pr-10 py-2 font-sans font-medium tracking-wide text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/40 text-slate-900 dark:text-slate-100 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowStaffPasskey((p) => !p)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 dark:text-slate-400 hover:text-slate-600 cursor-pointer"
                  title={showStaffPasskey ? "Hide passkey" : "Show passkey"}
                >
                  {showStaffPasskey ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Required only when registering a Staff account.
              </p>
            </div>

            {/* Training Instructor Passkey Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="instructor-passkey"
                  className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <KeyRound
                    size={14}
                    className="text-primary-700 dark:text-primary-400"
                  />
                  <span>Training Instructor Passkey</span>
                </label>
                <span className="text-[10px] text-primary-700 dark:text-primary-400 font-sans font-semibold">
                  Custodian Controlled
                </span>
              </div>
              <div className="relative">
                <input
                  id="instructor-passkey"
                  type={showInstructorPasskey ? "text" : "password"}
                  value={instructorPasskey}
                  onChange={(e) => setInstructorPasskey(e.target.value)}
                  placeholder="Enter new Instructor passkey (leave blank to keep current)"
                  className="w-full pl-3 pr-10 py-2 font-sans font-medium tracking-wide text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-500/40 text-slate-900 dark:text-slate-100 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowInstructorPasskey((p) => !p)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 dark:text-slate-400 hover:text-slate-600 cursor-pointer"
                  title={
                    showInstructorPasskey ? "Hide passkey" : "Show passkey"
                  }
                >
                  {showInstructorPasskey ? (
                    <Eye size={16} />
                  ) : (
                    <EyeOff size={16} />
                  )}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Required only when registering a Training Instructor account.
              </p>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Staff and Training Instructor passkeys must be different. Leave a
              field blank to keep its current value.
            </p>

            {/* Actions */}
            <div className="pt-3 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleResetPasskeys}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Restore default role passkeys"
              >
                <RotateCcw size={13} />
                <span>Reset to Default</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!staffPasskey.trim() && !instructorPasskey.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-primary-700 hover:bg-primary-800 text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <KeyRound size={14} />
                  <span>Update Passkeys</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Tab 3: Custodian Employee Account Provisioning */}
        {activeTab === "accounts" && currentUser.role === "admin" && (
          <div className="space-y-4">
            {accountErrorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-700 dark:text-rose-400">
                {accountErrorMsg}
              </div>
            )}
            {accountSuccessMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{accountSuccessMsg}</span>
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAccountErrorMsg("");
                setAccountSuccessMsg("");
                setIsCreatingAccount(true);
                try {
                  const res = await provisionAccountByCustodian({
                    fullName: empName,
                    email: empEmail,
                    password: empPassword,
                    role:
                      empCompany === DEFAULT_FACILITY_ID ? empRole : "staff",
                    facilityId: empCompany,
                  });
                  if (res.success && res.user) {
                    setAccountSuccessMsg(
                      `Created account for ${res.user.fullName} (${res.user.email}).`,
                    );
                    setEmpName("");
                    setEmpEmail("");
                    setEmpPassword("");
                    listInstitutionalStaff()
                      .then(setStaffMembers)
                      .catch(() => {});
                  } else {
                    setAccountErrorMsg(
                      res.error || "Unable to create employee account.",
                    );
                  }
                } finally {
                  setIsCreatingAccount(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="Juan Dela Cruz"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company
                  </label>
                  <select
                    value={empCompany}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEmpCompany(next);
                      if (next !== DEFAULT_FACILITY_ID) setEmpRole("staff");
                    }}
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                  >
                    {DEFAULT_FACILITIES.map((fac) => (
                      <option key={fac.id} value={fac.id}>
                        {fac.fullName || fac.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <select
                    disabled={empCompany !== DEFAULT_FACILITY_ID}
                    value={
                      empCompany === DEFAULT_FACILITY_ID ? empRole : "staff"
                    }
                    onChange={(e) =>
                      setEmpRole(e.target.value as "staff" | "instructor")
                    }
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40 disabled:opacity-60"
                  >
                    <option value="staff">Staff</option>
                    {empCompany === DEFAULT_FACILITY_ID && (
                      <option value="instructor">Training Instructor</option>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Temporary Password
                </label>
                <div className="relative">
                  <input
                    type={showEmpPassword ? "text" : "password"}
                    required
                    value={empPassword}
                    onChange={(e) => setEmpPassword(e.target.value)}
                    placeholder="Min 8 chars, upper, lower & number"
                    className="w-full px-3 pr-10 py-2 text-xs sm:text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEmpPassword((prev) => !prev)}
                    aria-label={
                      showEmpPassword ? "Hide password" : "Show password"
                    }
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                  >
                    {showEmpPassword ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isCreatingAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-primary-700 hover:bg-primary-800 text-white shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus size={14} />
                  <span>
                    {isCreatingAccount
                      ? "Creating..."
                      : "Create Employee Account"}
                  </span>
                </button>
              </div>
            </form>

            {/* Registered Staff Directory */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Registered Personnel ({staffMembers.length})
                </span>
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                {staffMembers.length === 0 ? (
                  <p className="p-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No personnel accounts found yet.
                  </p>
                ) : (
                  staffMembers.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {m.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {m.email}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-200/80 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700 dark:text-slate-200">
                        {m.role === "admin" ? "Custodian" : m.role}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
