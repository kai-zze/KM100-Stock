import {
  AppUser,
  AuditStaffMember,
  DEFAULT_FACILITIES,
  DEFAULT_FACILITY_ID,
  UserRole,
} from "../types/inventory";
import { ORGANIZATION } from "../config/organization";
import { createEphemeralSupabaseClient, supabase } from "./supabaseClient";

const AUTH_STORAGE_KEY = "km100_auth_user_v1";
const REGISTERED_ACCOUNTS_KEY = "km100_registered_accounts_v1";

export function clearLocalAdminAccounts(): void {
  try {
    const accounts = readRegisteredAccounts();
    const withoutAdmin = accounts.filter((a) => a.role !== "admin");
    writeRegisteredAccounts(withoutAdmin);
  } catch {}
}

interface RegisteredAccount {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  facilityId?: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

function readRegisteredAccounts(): RegisteredAccount[] {
  try {
    const raw = localStorage.getItem(REGISTERED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (account): account is RegisteredAccount =>
        Boolean(account) &&
        typeof account.email === "string" &&
        typeof account.passwordHash === "string",
    );
  } catch {
    return [];
  }
}

function writeRegisteredAccounts(accounts: RegisteredAccount[]): void {
  try {
    localStorage.setItem(REGISTERED_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Storage disabled or quota exceeded
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function createSalt(): string {
  if (typeof crypto === "undefined" || !crypto.getRandomValues) {
    throw new Error(
      "Secure random number generation (Web Crypto API) is required.",
    );
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

const PBKDF2_ITERATIONS = 100_000;

async function hashPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error(
      "Secure password hashing (Web Crypto SubtleCrypto) requires a secure context (HTTPS or localhost).",
    );
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: encoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$${bytesToHex(new Uint8Array(derivedBits))}`;
}

// Legacy SHA-256 verifier for migrating existing local accounts on sign-in
async function hashPasswordLegacySha256(
  password: string,
  salt: string,
): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${salt}:${password}`),
  );
  return bytesToHex(new Uint8Array(digest));
}

// Institutional account directory metadata (no embedded plaintext credentials)
export const DEMO_STAFF_ACCOUNTS: Array<{
  email: string;
  role: UserRole;
  name: string;
}> = [];

export function normalizeUserRole(role: unknown): UserRole {
  if (
    role === "admin" ||
    role === "staff" ||
    role === "instructor" ||
    role === "student"
  ) {
    return role;
  }
  return "staff";
}

export function getRoleDisplayLabel(role?: UserRole): string {
  const key: UserRole =
    role === "admin" ||
    role === "instructor" ||
    role === "student" ||
    role === "staff"
      ? role
      : "staff";
  return ORGANIZATION.roles[key]?.label || ORGANIZATION.roles.staff.label;
}

export function getStoredUser(): AppUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.email) {
      const storedRole = normalizeUserRole(parsed.role);
      if (storedRole === "student") {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return null;
      }
      return {
        id: parsed.id || `usr-${Date.now().toString(36)}`,
        email: parsed.email,
        role: storedRole,
        facilityId:
          typeof parsed.facilityId === "string"
            ? parsed.facilityId
            : storedRole === "admin"
              ? undefined
              : DEFAULT_FACILITY_ID,
        fullName: (parsed.fullName || parsed.email)
          .replace(/\s*\([^)]*\)/g, "")
          .trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredUser(user: AppUser | null): void {
  try {
    if (!user) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    }
  } catch {
    // LocalStorage quota or disabled
  }
}

// Institutional security passkeys. Staff and Training Instructor each have a
// distinct key; the Property Custodian can rotate either one at any time.
export const DEFAULT_PASSKEY = "KM100-2026";
export const DEFAULT_ADMIN_PASSKEY = DEFAULT_PASSKEY;
export const DEFAULT_STAFF_PASSKEY = "KM100-STAFF-2026";
export const DEFAULT_INSTRUCTOR_PASSKEY = "KM100-INSTRUCTOR-2026";
export const PASSKEYS_STORAGE_KEY = "km100_institutional_passkeys_v1";

export const VALID_STAFF_PASSKEYS = [
  DEFAULT_STAFF_PASSKEY,
  DEFAULT_PASSKEY,
  "KM100-STAFF-2025",
  "km100staff2026",
  "km100staff2025",
  "km100staff",
  "KM100",
];

export const VALID_INSTRUCTOR_PASSKEYS = [
  DEFAULT_INSTRUCTOR_PASSKEY,
  "KM100-INSTRUCTOR-2025",
  "km100instructor2026",
  "km100instructor2025",
  "km100instructor",
  "KM100INSTRUCTOR",
];

export const VALID_ADMIN_PASSKEYS = [
  DEFAULT_ADMIN_PASSKEY,
  "KM100-ADMIN-2026",
  "KM100-ADMIN-2025",
  "KM100-2025",
  "km1002026",
  "km100admin2026",
  "km100admin2025",
  "km100admin",
  "KM100ADMIN",
  "KM100",
];

export const VALID_INSTITUTIONAL_PASSKEYS = Array.from(
  new Set([
    ...VALID_ADMIN_PASSKEYS,
    ...VALID_STAFF_PASSKEYS,
    ...VALID_INSTRUCTOR_PASSKEYS,
  ]),
);

export interface InstitutionalPasskeys {
  /** Legacy alias retained as the custodian/admin key. */
  passkey: string;
  adminPasskey: string;
  staffPasskey: string;
  instructorPasskey: string;
}

function defaultInstitutionalPasskeys(): InstitutionalPasskeys {
  return {
    passkey: DEFAULT_ADMIN_PASSKEY,
    adminPasskey: DEFAULT_ADMIN_PASSKEY,
    staffPasskey: DEFAULT_STAFF_PASSKEY,
    instructorPasskey: DEFAULT_INSTRUCTOR_PASSKEY,
  };
}

export function getInstitutionalPasskeys(): InstitutionalPasskeys {
  if (typeof window === "undefined" || !window.localStorage) {
    return defaultInstitutionalPasskeys();
  }
  try {
    const raw = localStorage.getItem(PASSKEYS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const legacyKey = parsed.passkey;
      const adminPasskey =
        parsed.adminPasskey || legacyKey || DEFAULT_ADMIN_PASSKEY;
      const staffPasskey =
        parsed.staffPasskey || legacyKey || DEFAULT_STAFF_PASSKEY;
      const instructorPasskey =
        parsed.instructorPasskey || DEFAULT_INSTRUCTOR_PASSKEY;
      return {
        passkey: adminPasskey,
        adminPasskey,
        staffPasskey,
        instructorPasskey,
      };
    }
  } catch (e) {
    console.warn("Failed to read passkeys from localStorage", e);
  }
  return defaultInstitutionalPasskeys();
}

export function updateInstitutionalPasskeys(
  newPasskeys: Partial<InstitutionalPasskeys>,
): { success: boolean; passkeys: InstitutionalPasskeys; error?: string } {
  const current = getInstitutionalPasskeys();
  const pick = (value: string | undefined, fallback: string) =>
    value !== undefined && value.trim() ? value.trim() : fallback;

  const adminPasskey = pick(
    newPasskeys.adminPasskey ?? newPasskeys.passkey,
    current.adminPasskey,
  );
  const staffPasskey = pick(newPasskeys.staffPasskey, current.staffPasskey);
  const instructorPasskey = pick(
    newPasskeys.instructorPasskey,
    current.instructorPasskey,
  );

  if (adminPasskey.length < 6) {
    return {
      success: false,
      passkeys: current,
      error: "Custodian passkey must be at least 6 characters long.",
    };
  }
  if (staffPasskey.length < 6) {
    return {
      success: false,
      passkeys: current,
      error: "Staff passkey must be at least 6 characters long.",
    };
  }
  if (instructorPasskey.length < 6) {
    return {
      success: false,
      passkeys: current,
      error: "Training Instructor passkey must be at least 6 characters long.",
    };
  }
  if (
    staffPasskey.replace(/[-\s]/g, "").toLowerCase() ===
    instructorPasskey.replace(/[-\s]/g, "").toLowerCase()
  ) {
    return {
      success: false,
      passkeys: current,
      error: "Staff and Training Instructor passkeys must be different.",
    };
  }

  const updated: InstitutionalPasskeys = {
    passkey: adminPasskey,
    adminPasskey,
    staffPasskey,
    instructorPasskey,
  };

  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.setItem(PASSKEYS_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch (e) {
    console.error("Failed to write passkeys to localStorage", e);
    return {
      success: false,
      passkeys: current,
      error: "Failed to persist new passkeys to storage.",
    };
  }

  // Best-effort sync to server-side institutional_passkeys table (admin-only RPC)
  try {
    Promise.resolve(
      supabase.rpc("rotate_institutional_passkeys", {
        p_admin_passkey: adminPasskey,
        p_staff_passkey: staffPasskey,
        p_instructor_passkey: instructorPasskey,
      }),
    ).catch(() => {});
  } catch {
    // Offline or RPC not yet deployed
  }

  return { success: true, passkeys: updated };
}

export function resetInstitutionalPasskeys(): InstitutionalPasskeys {
  const defaults = defaultInstitutionalPasskeys();
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      localStorage.removeItem(PASSKEYS_STORAGE_KEY);
    }
  } catch (e) {
    console.error("Failed to reset passkeys", e);
  }
  try {
    Promise.resolve(
      supabase.rpc("rotate_institutional_passkeys", {
        p_admin_passkey: defaults.adminPasskey,
        p_staff_passkey: defaults.staffPasskey,
        p_instructor_passkey: defaults.instructorPasskey,
      }),
    ).catch(() => {});
  } catch {
    // Offline or RPC not yet deployed
  }
  return defaults;
}

function hasCustomPasskeys(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      Boolean(window.localStorage?.getItem(PASSKEYS_STORAGE_KEY))
    );
  } catch {
    return false;
  }
}

function normalizePasskey(key: string): string {
  return (key || "").trim().replace(/[-\s]/g, "").toLowerCase();
}

export function isAuthorizedPasskey(key: string): boolean {
  const clean = normalizePasskey(key);
  if (!clean) return false;
  const current = getInstitutionalPasskeys();
  const activeKeys = [
    current.adminPasskey,
    current.staffPasskey,
    current.instructorPasskey,
  ];
  if (activeKeys.some((k) => normalizePasskey(k) === clean)) return true;
  if (hasCustomPasskeys()) return false;
  return VALID_INSTITUTIONAL_PASSKEYS.some(
    (k) => normalizePasskey(k) === clean,
  );
}

export function isAuthorizedStaffPasskey(key: string): boolean {
  const clean = normalizePasskey(key);
  if (!clean) return false;
  if (normalizePasskey(getInstitutionalPasskeys().staffPasskey) === clean) {
    return true;
  }
  if (hasCustomPasskeys()) return false;
  return VALID_STAFF_PASSKEYS.some((k) => normalizePasskey(k) === clean);
}

export function isAuthorizedInstructorPasskey(key: string): boolean {
  const clean = normalizePasskey(key);
  if (!clean) return false;
  if (
    normalizePasskey(getInstitutionalPasskeys().instructorPasskey) === clean
  ) {
    return true;
  }
  if (hasCustomPasskeys()) return false;
  return VALID_INSTRUCTOR_PASSKEYS.some((k) => normalizePasskey(k) === clean);
}

export function isAuthorizedAdminPasskey(key: string): boolean {
  const clean = normalizePasskey(key);
  if (!clean) return false;
  if (normalizePasskey(getInstitutionalPasskeys().adminPasskey) === clean) {
    return true;
  }
  if (hasCustomPasskeys()) return false;
  return VALID_ADMIN_PASSKEYS.some((k) => normalizePasskey(k) === clean);
}

export function hasLocalAdminAccount(): boolean {
  const accounts = readRegisteredAccounts();
  return accounts.some((a) => a.role === "admin");
}

export async function checkAdminAccountExists(): Promise<boolean> {
  // 1. Cloud check: call the SECURITY DEFINER RPC (if deployed)
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "check_admin_registered",
    );
    if (!rpcError && typeof rpcData === "boolean") {
      if (rpcData === false) {
        clearLocalAdminAccounts();
        return false;
      }
      return true;
    }
  } catch {
    // RPC fallback
  }

  // 2. Cloud check: direct profiles query (when public read policy is applied)
  try {
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("role", "admin");

    if (!profileError && Array.isArray(profiles)) {
      if (profiles.length > 0) {
        return true;
      } else {
        // Cloud profiles query succeeded and found 0 admin profiles:
        // That means the admin was deleted in Supabase.
        // Synchronize local cache by clearing stale admin accounts.
        clearLocalAdminAccounts();
        return false;
      }
    }
  } catch {
    // Supabase offline / network error fallback
  }

  // 3. Fallback: inspect local registered accounts
  return hasLocalAdminAccount();
}

export async function registerAccount(input: {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  facilityId?: string;
  passkey?: string;
  adminKey?: string; // backwards compatibility alias
}): Promise<{ success: boolean; user?: AppUser; error?: string }> {
  const fullName = (input.fullName || "").trim();
  const email = (input.email || "").trim().toLowerCase();
  const password = input.password || "";
  const role: UserRole = normalizeUserRole(input.role);
  const facilityId = input.facilityId || DEFAULT_FACILITY_ID;
  const passkey = input.passkey || input.adminKey || "";

  if (!DEFAULT_FACILITIES.some((facility) => facility.id === facilityId)) {
    return { success: false, error: "Please select a valid company." };
  }
  if (role === "instructor" && facilityId !== DEFAULT_FACILITY_ID) {
    return {
      success: false,
      error: "Training Instructor accounts are only available for KM100.",
    };
  }
  if (role === "admin" && facilityId !== DEFAULT_FACILITY_ID) {
    return {
      success: false,
      error: "The Property Custodian account must be registered under KM100.",
    };
  }

  if (role === "student") {
    return {
      success: false,
      error:
        "Student accounts are not permitted. Please register as Staff or Training Instructor.",
    };
  }

  if (fullName.length < 2) {
    return { success: false, error: "Please enter your full name." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: "Please enter a valid email address." };
  }

  if (
    password.length < 8 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    return {
      success: false,
      error:
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
    };
  }

  const isDemoAccount = DEMO_STAFF_ACCOUNTS.some(
    (account) => account.email.toLowerCase() === email,
  );
  if (isDemoAccount) {
    return {
      success: false,
      error:
        "An account with this email already exists. Please sign in instead.",
    };
  }

  let accounts = readRegisteredAccounts();
  let isRegistered = accounts.some(
    (account) => account.email.toLowerCase() === email,
  );

  // If flagged as registered in local cache, verify against Supabase cloud:
  // If the account was deleted in Supabase, reconcile and prune the stale local cache.
  if (isRegistered) {
    try {
      const { data: profileCheck, error: profileErr } = await supabase
        .from("profiles")
        .select("id, email")
        .ilike("email", email)
        .maybeSingle();

      if (!profileErr && !profileCheck) {
        accounts = accounts.filter(
          (account) => account.email.toLowerCase() !== email,
        );
        writeRegisteredAccounts(accounts);
        isRegistered = false;
      }
    } catch {
      // Offline fallback: keep protecting local registration if network is unavailable
    }
  }

  if (isRegistered) {
    return {
      success: false,
      error:
        "An account with this email already exists. Please sign in instead.",
    };
  }

  // Institutional Single-Admin Governance: Only 1 Property Custodian account can be registered
  if (role === "admin") {
    const localAdminExists = accounts.some(
      (account) =>
        account.role === "admin" && account.email.toLowerCase() !== email,
    );
    const cloudAdminExists = localAdminExists
      ? true
      : await checkAdminAccountExists();
    if (localAdminExists || cloudAdminExists) {
      return {
        success: false,
        error:
          "A Property Custodian account has already been registered. Additional accounts must be registered as Staff.",
      };
    }
    if (!passkey.trim() || !isAuthorizedAdminPasskey(passkey)) {
      return {
        success: false,
        error:
          "Invalid Custodian passkey. Administrator registration requires the authorized Custodian passkey.",
      };
    }
  } else if (role === "instructor") {
    if (!passkey.trim() || !isAuthorizedInstructorPasskey(passkey)) {
      return {
        success: false,
        error:
          "Invalid Training Instructor passkey. Registration requires the Instructor passkey issued by the Property Custodian.",
      };
    }
  } else {
    if (!passkey.trim() || !isAuthorizedStaffPasskey(passkey)) {
      return {
        success: false,
        error:
          "Invalid Staff passkey. Registration requires the Staff passkey issued by the Property Custodian.",
      };
    }
  }

  let salt: string;
  let passwordHash: string;
  try {
    salt = createSalt();
    passwordHash = await hashPassword(password, salt);
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Secure browser cryptography is required for registration.",
    };
  }
  const account: RegisteredAccount = {
    id: `usr-${role}-${Date.now().toString(36)}`,
    email,
    fullName,
    role,
    facilityId,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  // Sync to Supabase Auth
  try {
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
          facility_id: facilityId,
          passkey: passkey.trim(),
        },
      },
    });

    if (authError) {
      console.warn(
        "[KM100 Auth] Supabase cloud registration notice:",
        authError.message,
      );
    } else if (authData?.user) {
      console.info(
        "[KM100 Auth] Registered successfully with Supabase cloud auth:",
        authData.user.id,
      );
      try {
        await supabase.from("profiles").upsert({
          id: authData.user.id,
          email: email,
          full_name: fullName,
          role: role,
          facility_id: facilityId,
          updated_at: new Date().toISOString(),
        });
      } catch (profileErr) {
        console.warn(
          "[KM100 Auth] Supabase profiles table sync note:",
          profileErr,
        );
      }
    }
  } catch (err) {
    console.warn("[KM100 Auth] Supabase registration offline fallback:", err);
  }

  // Save to local storage after registration
  writeRegisteredAccounts([...accounts, account]);

  const appUser: AppUser = {
    id: account.id,
    email: account.email,
    role: account.role,
    fullName: account.fullName,
    facilityId: account.facilityId,
  };
  setStoredUser(appUser);
  return { success: true, user: appUser };
}

/**
 * Allows the signed-in Property Custodian (admin) to create Staff or
 * Training Instructor accounts without overwriting their own session.
 */
export async function provisionAccountByCustodian(input: {
  fullName: string;
  email: string;
  password: string;
  role: "staff" | "instructor";
  facilityId?: string;
}): Promise<{ success: boolean; user?: AppUser; error?: string }> {
  const actor = getStoredUser();
  if (!actor || actor.role !== "admin") {
    return {
      success: false,
      error: "Only the Property Custodian can create employee accounts.",
    };
  }

  const fullName = (input.fullName || "").trim();
  const email = (input.email || "").trim().toLowerCase();
  const password = input.password || "";
  const role: UserRole = input.role === "instructor" ? "instructor" : "staff";
  const facilityId = input.facilityId || DEFAULT_FACILITY_ID;

  if (!DEFAULT_FACILITIES.some((facility) => facility.id === facilityId)) {
    return { success: false, error: "Please select a valid company." };
  }
  if (role === "instructor" && facilityId !== DEFAULT_FACILITY_ID) {
    return {
      success: false,
      error: "Training Instructor accounts are only available for KM100.",
    };
  }
  if (fullName.length < 2) {
    return { success: false, error: "Please enter the employee's full name." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      error: "Please enter a valid work email address.",
    };
  }
  if (
    password.length < 8 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/\d/.test(password)
  ) {
    return {
      success: false,
      error:
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
    };
  }

  const accounts = readRegisteredAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    return {
      success: false,
      error: "An account with this email already exists.",
    };
  }

  try {
    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();
    if (existingProfile) {
      return {
        success: false,
        error: "An account with this email already exists.",
      };
    }
  } catch {
    // Offline fallback
  }

  let salt: string;
  let passwordHash: string;
  try {
    salt = createSalt();
    passwordHash = await hashPassword(password, salt);
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Secure browser cryptography is required.",
    };
  }

  const activePasskeys = getInstitutionalPasskeys();
  const rolePasskey =
    role === "instructor"
      ? activePasskeys.instructorPasskey
      : activePasskeys.staffPasskey;

  let createdUserId = `usr-${role}-${Date.now().toString(36)}`;
  try {
    const ephemeral = createEphemeralSupabaseClient();
    const { data: authData, error: authError } = await ephemeral.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
          facility_id: facilityId,
          passkey: rolePasskey,
        },
      },
    });
    if (authError) {
      return {
        success: false,
        error: authError.message || "Unable to create cloud account.",
      };
    }
    if (authData?.user?.id) {
      createdUserId = authData.user.id;
      try {
        await supabase.from("profiles").upsert({
          id: createdUserId,
          email,
          full_name: fullName,
          role,
          facility_id: facilityId,
          updated_at: new Date().toISOString(),
        });
      } catch {
        // Trigger handles profile creation
      }
    }
  } catch {
    // Offline fallback
  }

  const account: RegisteredAccount = {
    id: createdUserId,
    email,
    fullName,
    role,
    facilityId,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  writeRegisteredAccounts([...accounts, account]);

  return {
    success: true,
    user: {
      id: account.id,
      email: account.email,
      role: account.role,
      fullName: account.fullName,
      facilityId: account.facilityId,
    },
  };
}

export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<{ success: boolean; user?: AppUser; error?: string }> {
  const cleanInput = (email || "").trim().toLowerCase();
  const cleanPass = (password || "").trim();

  if (!cleanInput || !cleanPass) {
    return {
      success: false,
      error: "Please enter both your employee email and password.",
    };
  }

  // 0. Accounts created through the sign-up flow (local-first, PBKDF2 password verification)
  const accounts = readRegisteredAccounts();
  const registeredAccount = accounts.find(
    (account) => account.email === cleanInput,
  );

  if (registeredAccount) {
    if (registeredAccount.role === "student") {
      return {
        success: false,
        error: "Student accounts are not permitted to sign in.",
      };
    }

    let passMatches = false;
    try {
      if (registeredAccount.passwordHash.startsWith("pbkdf2$")) {
        const passwordHash = await hashPassword(
          cleanPass,
          registeredAccount.salt,
        );
        passMatches = passwordHash === registeredAccount.passwordHash;
      } else {
        const legacyHash = await hashPasswordLegacySha256(
          cleanPass,
          registeredAccount.salt,
        );
        passMatches =
          legacyHash !== null && legacyHash === registeredAccount.passwordHash;
        // Transparently upgrade legacy SHA-256 hash to PBKDF2 on successful login
        if (passMatches) {
          try {
            const newSalt = createSalt();
            const newHash = await hashPassword(cleanPass, newSalt);
            const updated = accounts.map((a) =>
              a.email === registeredAccount.email
                ? { ...a, salt: newSalt, passwordHash: newHash }
                : a,
            );
            writeRegisteredAccounts(updated);
          } catch {
            // Best-effort upgrade
          }
        }
      }
    } catch {
      return {
        success: false,
        error: "Secure browser cryptography is required to verify credentials.",
      };
    }

    if (!passMatches) {
      return {
        success: false,
        error: "Incorrect email or password. Please try again.",
      };
    }

    const appUser: AppUser = {
      id: registeredAccount.id,
      email: registeredAccount.email,
      role: registeredAccount.role,
      fullName: registeredAccount.fullName,
      facilityId: registeredAccount.facilityId || DEFAULT_FACILITY_ID,
    };
    setStoredUser(appUser);

    // Keep Supabase cloud session synchronized if online
    supabase.auth
      .signInWithPassword({ email: cleanInput, password: cleanPass })
      .catch(() => {});

    return { success: true, user: appUser };
  }

  // 1. Fast-timeout Supabase Auth check (with 2.5s maximum timeout to prevent hanging)
  try {
    const supabaseAuthPromise = supabase.auth.signInWithPassword({
      email: cleanInput,
      password: cleanPass,
    });

    const timeoutPromise = new Promise<{ data: { user: null }; error: Error }>(
      (resolve) =>
        setTimeout(
          () =>
            resolve({ data: { user: null }, error: new Error("Auth timeout") }),
          2500,
        ),
    );

    const { data, error } = await Promise.race([
      supabaseAuthPromise,
      timeoutPromise,
    ]);

    if (data?.user && !error) {
      const userMeta = data.user.user_metadata || {};
      if (userMeta.role === "student") {
        return {
          success: false,
          error: "Student accounts are not permitted to sign in.",
        };
      }
      let profile: {
        role?: string | null;
        facility_id?: string | null;
      } | null = null;
      try {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("role, facility_id")
          .eq("id", data.user.id)
          .maybeSingle();
        profile = profileData;
      } catch {
        // User metadata and local defaults provide an offline fallback.
      }
      const resolvedRole = profile?.role || userMeta.role || "staff";
      const role = normalizeUserRole(resolvedRole);
      const facilityId =
        profile?.facility_id || userMeta.facility_id || DEFAULT_FACILITY_ID;

      const appUser: AppUser = {
        id: data.user.id,
        email: data.user.email || cleanInput,
        role,
        facilityId,
        fullName:
          userMeta.full_name ||
          userMeta.name ||
          (role === "admin" ? "Property Custodian" : "Staff"),
      };

      setStoredUser(appUser);
      return { success: true, user: appUser };
    }
  } catch {
    // Supabase unreachable or network issue
  }

  // Strict Security Rejection: Random, unauthorized, or invalid credentials are blocked
  return {
    success: false,
    error:
      "Access denied: Unrecognized employee credentials. Please register with an authorized KM100 passkey or sign in with your registered account.",
  };
}

export async function logoutCurrentSession(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    // Best effort
  }
  setStoredUser(null);
}

export async function updateUserProfile(params: {
  fullName?: string;
  newPassword?: string;
}): Promise<{ success: boolean; user?: AppUser; error?: string }> {
  const current = getStoredUser();
  if (!current) return { success: false, error: "No user signed in" };

  const trimmedName = params.fullName?.trim();
  const trimmedPass = params.newPassword?.trim();

  if (
    trimmedPass &&
    (trimmedPass.length < 8 ||
      !/[a-z]/.test(trimmedPass) ||
      !/[A-Z]/.test(trimmedPass) ||
      !/\d/.test(trimmedPass))
  ) {
    return {
      success: false,
      error:
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
    };
  }

  try {
    // 1. Supabase Auth and database sync
    const updatePayload: any = {};
    if (trimmedPass) updatePayload.password = trimmedPass;
    if (trimmedName) updatePayload.data = { full_name: trimmedName };

    if (Object.keys(updatePayload).length > 0) {
      const { error: authUpdateError } =
        await supabase.auth.updateUser(updatePayload);
      if (authUpdateError) {
        const msg = authUpdateError.message || "";
        const isSessionMissing = /session missing|not logged in/i.test(msg);
        if (!isSessionMissing) {
          return { success: false, error: msg };
        }
      }

      if (trimmedName) {
        await supabase
          .from("profiles")
          .update({
            full_name: trimmedName,
            updated_at: new Date().toISOString(),
          })
          .eq("id", current.id);
      }
    }
  } catch (err) {
    console.warn("Supabase profile update warning:", err);
  }

  // 2. Update local registered accounts store if user is in registered list
  try {
    const accounts = readRegisteredAccounts();
    const cleanEmail = current.email.trim().toLowerCase();
    const idx = accounts.findIndex(
      (a) => a.email.trim().toLowerCase() === cleanEmail,
    );
    if (idx !== -1) {
      const salt = accounts[idx].salt || createSalt();
      const updatedAccount = { ...accounts[idx], salt };
      if (trimmedName) updatedAccount.fullName = trimmedName;
      if (trimmedPass) {
        updatedAccount.passwordHash = await hashPassword(trimmedPass, salt);
      }
      accounts[idx] = updatedAccount;
      writeRegisteredAccounts(accounts);
    }
  } catch {
    // Storage write warning ignored
  }

  // 3. Update current session
  const updatedUser: AppUser = {
    ...current,
    fullName: trimmedName || current.fullName,
  };
  setStoredUser(updatedUser);

  return { success: true, user: updatedUser };
}

export async function sendPasswordResetEmail(
  email: string,
): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail) {
    return {
      success: false,
      error: "Please enter your registered employee email.",
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { success: false, error: "Please enter a valid email address." };
  }

  try {
    const redirectTo = window.location.origin;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to connect to Supabase auth service.",
    };
  }
}

export async function completePasswordRecovery(
  newPassword: string,
): Promise<{ success: boolean; user?: AppUser; error?: string }> {
  const cleanPass = (newPassword || "").trim();
  if (
    cleanPass.length < 8 ||
    !/[a-z]/.test(cleanPass) ||
    !/[A-Z]/.test(cleanPass) ||
    !/\d/.test(cleanPass)
  ) {
    return {
      success: false,
      error:
        "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
    };
  }

  try {
    const { data, error } = await supabase.auth.updateUser({
      password: cleanPass,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    const user = data.user;
    const userMeta = user?.user_metadata || {};
    const email = user?.email || "staff@km100.edu.ph";

    let profile: { role?: string | null; facility_id?: string | null } | null =
      null;
    if (user?.id) {
      try {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("role, facility_id")
          .eq("id", user.id)
          .maybeSingle();
        profile = profileData;
      } catch {
        // Fallback to metadata if offline
      }
    }

    const role: UserRole = normalizeUserRole(
      profile?.role || userMeta.role || "staff",
    );

    const appUser: AppUser = {
      id: user?.id || `usr-${role}-${Date.now().toString(36)}`,
      email,
      role,
      facilityId:
        profile?.facility_id || userMeta.facility_id || DEFAULT_FACILITY_ID,
      fullName:
        userMeta.full_name ||
        userMeta.name ||
        (role === "admin" ? "Property Custodian" : "Staff"),
    };

    // Synchronize local registered accounts if found
    try {
      const accounts = readRegisteredAccounts();
      const cleanEmail = appUser.email.trim().toLowerCase();
      const idx = accounts.findIndex(
        (a) => a.email.trim().toLowerCase() === cleanEmail,
      );
      if (idx !== -1) {
        const salt = accounts[idx].salt || createSalt();
        accounts[idx] = {
          ...accounts[idx],
          salt,
          passwordHash: await hashPassword(cleanPass, salt),
        };
        writeRegisteredAccounts(accounts);
      }
    } catch {
      // Storage warning ignored
    }

    setStoredUser(appUser);
    return { success: true, user: appUser };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update password.",
    };
  }
}

/**
 * Lists institutional staff and custodian accounts from Supabase profiles,
 * local registered accounts, and pre-configured demo accounts.
 */
export async function listInstitutionalStaff(): Promise<AuditStaffMember[]> {
  const byEmail = new Map<string, AuditStaffMember>();

  const upsertMember = (member: AuditStaffMember) => {
    const key = member.email.trim().toLowerCase();
    if (!key) return;
    const existing = byEmail.get(key);
    if (!existing) {
      byEmail.set(key, member);
    } else if (
      member.fullName &&
      existing.fullName === existing.email &&
      member.fullName !== member.email
    ) {
      byEmail.set(key, member);
    }
  };

  // 1. Supabase cloud profiles
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, full_name, role")
      .order("full_name", { ascending: true });

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!row?.email) continue;
        upsertMember({
          id: row.id || `prof-${row.email}`,
          email: row.email,
          fullName: row.full_name || row.email,
          role: normalizeUserRole(row.role),
        });
      }
    }
  } catch {
    // Cloud unavailable; fall back to local accounts
  }

  // 2. Local registered accounts
  for (const acc of readRegisteredAccounts()) {
    upsertMember({
      id: acc.id,
      email: acc.email,
      fullName: acc.fullName || acc.email,
      role: normalizeUserRole(acc.role),
    });
  }

  // 3. Pre-configured institutional accounts
  for (const demo of DEMO_STAFF_ACCOUNTS) {
    upsertMember({
      id: `demo-${demo.role}-${demo.email}`,
      email: demo.email,
      fullName: demo.name,
      role: demo.role,
    });
  }

  return Array.from(byEmail.values()).sort((a, b) =>
    a.fullName.localeCompare(b.fullName),
  );
}
