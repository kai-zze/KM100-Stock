import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  registerAccount,
  loginWithCredentials,
  logoutCurrentSession,
  getStoredUser,
  DEMO_STAFF_ACCOUNTS,
  VALID_STAFF_PASSKEYS,
  VALID_ADMIN_PASSKEYS,
  getInstitutionalPasskeys,
  updateInstitutionalPasskeys,
  resetInstitutionalPasskeys,
  hasLocalAdminAccount,
  checkAdminAccountExists,
  clearLocalAdminAccounts,
  provisionAccountByCustodian,
} from "../auth";

// Mock Supabase so unit tests never hit the live database or create dummy accounts in cloud Auth
vi.mock("../supabaseClient", () => {
  return {
    supabase: {
      auth: {
        signUp: vi.fn().mockResolvedValue({
          data: { user: { id: "mock-user-id" } },
          error: null,
        }),
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: null },
          error: new Error("Mock auth error"),
        }),
        signOut: vi.fn().mockResolvedValue({ error: null }),
        updateUser: vi.fn().mockResolvedValue({
          data: { user: { id: "mock-user-id" } },
          error: null,
        }),
        resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        ilike: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        upsert: vi.fn().mockResolvedValue({ data: null, error: null }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ data: null, error: null }),
        }),
      }),
      rpc: vi.fn().mockResolvedValue({ data: false, error: null }),
    },
    SUPABASE_CONFIG: {
      url: "https://mock.supabase.co",
      anonKey: "mock-key",
    },
    createEphemeralSupabaseClient: () => ({
      auth: {
        signUp: vi.fn().mockResolvedValue({
          data: { user: { id: "mock-ephemeral-user-id" } },
          error: null,
        }),
      },
    }),
  };
});

describe("KM100 Authentication System with Institutional Passkeys", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe("Sign Up (registerAccount with Institutional Passkey)", () => {
    it("successfully registers staff with authorized KM100 Staff Passkey", async () => {
      const res = await registerAccount({
        fullName: "Maria Santos",
        email: "msantos@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });

      expect(res.success).toBe(true);
      expect(res.user?.role).toBe("staff");
      expect(res.user?.fullName).toBe("Maria Santos");
      expect(getStoredUser()?.email).toBe("msantos@km100.edu.ph");
    });

    it("rejects staff registration without a passkey", async () => {
      const randomUser = await registerAccount({
        fullName: "Random Stranger",
        email: "random@gmail.com",
        password: "Password123",
        role: "staff",
      });

      expect(randomUser.success).toBe(false);
      expect(randomUser.error).toContain("Invalid Staff passkey");
      expect(getStoredUser()).toBeNull();
    });

    it("rejects admin registration without a passkey", async () => {
      const adminReg = await registerAccount({
        fullName: "Unauthorized Custodian",
        email: "custodian@km100.edu.ph",
        password: "Password123",
        role: "admin",
      });
      expect(adminReg.success).toBe(false);
      expect(adminReg.error).toContain("Invalid Custodian passkey");
      expect(getStoredUser()).toBeNull();
    });

    it("stores PBKDF2-derived password hashes instead of plain SHA-256", async () => {
      const reg = await registerAccount({
        fullName: "PBKDF2 User",
        email: "pbkdf2@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });
      expect(reg.success).toBe(true);
      const stored = JSON.parse(
        localStorage.getItem("km100_registered_accounts_v1") || "[]",
      );
      expect(stored[0]?.passwordHash).toMatch(/^pbkdf2\$[0-9a-f]{64}$/);
    });

    it("blocks second admin registration once a Custodian already exists and directs to Staff", async () => {
      // 1. Initial state: no admin created yet
      expect(hasLocalAdminAccount()).toBe(false);

      // 2. First admin creates account successfully
      const firstAdmin = await registerAccount({
        fullName: "First Custodian",
        email: "custodian1@km100.edu.ph",
        password: "Password123",
        role: "admin",
        passkey: "KM100-ADMIN-2026",
      });
      expect(firstAdmin.success).toBe(true);
      expect(firstAdmin.user?.role).toBe("admin");
      expect(hasLocalAdminAccount()).toBe(true);

      // 3. Second user tries to create an account as admin: STRICTLY BLOCKED
      const secondAdminAttempt = await registerAccount({
        fullName: "Second Admin Attempt",
        email: "custodian2@km100.edu.ph",
        password: "Password123",
        role: "admin",
        passkey: "KM100-ADMIN-2026",
      });
      expect(secondAdminAttempt.success).toBe(false);
      expect(secondAdminAttempt.error).toContain("already been registered");
      expect(secondAdminAttempt.error).toContain("Staff");

      // 4. Second user creates account as Staff: SUCCEEDS
      const staffRegistration = await registerAccount({
        fullName: "Second User Staff",
        email: "staff2@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });
      expect(staffRegistration.success).toBe(true);
      expect(staffRegistration.user?.role).toBe("staff");

      // 5. When the admin account is deleted, admin slot re-opens
      clearLocalAdminAccounts();
      expect(hasLocalAdminAccount()).toBe(false);

      const replacementAdmin = await registerAccount({
        fullName: "New Replacement Custodian",
        email: "newcustodian@km100.edu.ph",
        password: "Password123",
        role: "admin",
        passkey: "KM100-ADMIN-2026",
      });
      expect(replacementAdmin.success).toBe(true);
      expect(replacementAdmin.user?.role).toBe("admin");
      expect(hasLocalAdminAccount()).toBe(true);
    });
  });

  describe("Sign In (loginWithCredentials & Strict Rejection)", () => {
    it("strictly BLOCKS random unregistered users from logging in", async () => {
      const randomAttempt = await loginWithCredentials(
        "randomstranger@gmail.com",
        "randompassword123",
      );
      expect(randomAttempt.success).toBe(false);
      expect(randomAttempt.error).toContain("Access denied");
      expect(getStoredUser()).toBeNull();
    });

    it("authenticates registered user with their password", async () => {
      await registerAccount({
        fullName: "Juan Dela Cruz",
        email: "jdelacruz@km100.edu.ph",
        password: "MySecretPassword123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });

      localStorage.removeItem("km100_auth_user_v1"); // reset session
      expect(getStoredUser()).toBeNull();

      const loginRes = await loginWithCredentials(
        "jdelacruz@km100.edu.ph",
        "MySecretPassword123",
      );
      expect(loginRes.success).toBe(true);
      expect(loginRes.user?.fullName).toBe("Juan Dela Cruz");
    });

    it("blocks logging into a registered account using an institutional passkey instead of its password", async () => {
      await registerAccount({
        fullName: "Juan Dela Cruz",
        email: "jdelacruz@km100.edu.ph",
        password: "MySecretPassword123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });
      localStorage.removeItem("km100_auth_user_v1");

      const passkeyAttempt = await loginWithCredentials(
        "jdelacruz@km100.edu.ph",
        "KM100-STAFF-2026",
      );
      expect(passkeyAttempt.success).toBe(false);
      expect(getStoredUser()).toBeNull();
    });

    it("blocks direct passkey login for unregistered emails including admin-named emails", async () => {
      const passkeyLogin = await loginWithCredentials(
        "attacker-admin@km100.edu.ph",
        "KM100-2026",
      );
      expect(passkeyLogin.success).toBe(false);
      expect(passkeyLogin.error).toContain("Access denied");
      expect(getStoredUser()).toBeNull();
    });

    it("handles sign out correctly", async () => {
      await registerAccount({
        fullName: "Active User",
        email: "active@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });
      expect(getStoredUser()).not.toBeNull();

      await logoutCurrentSession();
      expect(getStoredUser()).toBeNull();
    });
  });

  describe("Role Passkey Management", () => {
    it("returns distinct default Staff and Training Instructor passkeys", () => {
      const keys = getInstitutionalPasskeys();
      expect(keys.adminPasskey).toBe("KM100-2026");
      expect(keys.staffPasskey).toBe("KM100-STAFF-2026");
      expect(keys.instructorPasskey).toBe("KM100-INSTRUCTOR-2026");
      expect(keys.staffPasskey).not.toBe(keys.instructorPasskey);
    });

    it("allows the custodian to update Staff and Instructor passkeys separately", async () => {
      const updateRes = updateInstitutionalPasskeys({
        staffPasskey: "CUSTOM-STAFF-9999",
        instructorPasskey: "CUSTOM-INSTRUCTOR-9999",
      });
      expect(updateRes.success).toBe(true);
      expect(updateRes.passkeys.staffPasskey).toBe("CUSTOM-STAFF-9999");
      expect(updateRes.passkeys.instructorPasskey).toBe(
        "CUSTOM-INSTRUCTOR-9999",
      );
      expect(updateRes.passkeys.staffPasskey).not.toBe(
        updateRes.passkeys.instructorPasskey,
      );

      const staffReg = await registerAccount({
        fullName: "New Staff",
        email: "newstaff@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "CUSTOM-STAFF-9999",
      });
      expect(staffReg.success).toBe(true);

      const instructorReg = await registerAccount({
        fullName: "New Instructor",
        email: "newinstructor@km100.edu.ph",
        password: "Password123",
        role: "instructor",
        passkey: "CUSTOM-INSTRUCTOR-9999",
      });
      expect(instructorReg.success).toBe(true);
    });

    it("rejects using the Instructor passkey for Staff registration and vice versa", async () => {
      updateInstitutionalPasskeys({
        staffPasskey: "CUSTOM-STAFF-9999",
        instructorPasskey: "CUSTOM-INSTRUCTOR-9999",
      });

      const wrongStaff = await registerAccount({
        fullName: "Wrong Staff",
        email: "wrongstaff@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "CUSTOM-INSTRUCTOR-9999",
      });
      expect(wrongStaff.success).toBe(false);
      expect(wrongStaff.error).toContain("Invalid Staff passkey");

      const wrongInstructor = await registerAccount({
        fullName: "Wrong Instructor",
        email: "wronginstructor@km100.edu.ph",
        password: "Password123",
        role: "instructor",
        passkey: "CUSTOM-STAFF-9999",
      });
      expect(wrongInstructor.success).toBe(false);
      expect(wrongInstructor.error).toContain(
        "Invalid Training Instructor passkey",
      );
    });

    it("rejects passkeys that are too short (<6 characters)", () => {
      const shortRes = updateInstitutionalPasskeys({
        staffPasskey: "123",
      });
      expect(shortRes.success).toBe(false);
      expect(shortRes.error).toContain("at least 6 characters");
    });

    it("rejects identical Staff and Instructor passkeys", () => {
      const sameRes = updateInstitutionalPasskeys({
        staffPasskey: "SAME-PASS-9999",
        instructorPasskey: "SAME-PASS-9999",
      });
      expect(sameRes.success).toBe(false);
      expect(sameRes.error).toContain("must be different");
    });

    it("restores default role passkeys when resetInstitutionalPasskeys is called", () => {
      updateInstitutionalPasskeys({
        staffPasskey: "CUSTOM-STAFF-XYZ",
        instructorPasskey: "CUSTOM-INSTRUCTOR-XYZ",
      });
      expect(getInstitutionalPasskeys().staffPasskey).toBe("CUSTOM-STAFF-XYZ");

      const defaults = resetInstitutionalPasskeys();
      expect(defaults.staffPasskey).toBe("KM100-STAFF-2026");
      expect(defaults.instructorPasskey).toBe("KM100-INSTRUCTOR-2026");
      expect(getInstitutionalPasskeys().staffPasskey).toBe("KM100-STAFF-2026");
    });
  });

  describe("Custodian-Provisioned Accounts", () => {
    it("blocks non-admin users from provisioning accounts", async () => {
      await registerAccount({
        fullName: "Regular Staff",
        email: "staff1@km100.edu.ph",
        password: "Password123",
        role: "staff",
        passkey: "KM100-STAFF-2026",
      });

      const res = await provisionAccountByCustodian({
        fullName: "New Hire",
        email: "newhire@km100.edu.ph",
        password: "Password123",
        role: "staff",
      });
      expect(res.success).toBe(false);
      expect(res.error).toContain("Only the Property Custodian");
    });

    it("allows the Property Custodian to provision Staff without overwriting their own session", async () => {
      await registerAccount({
        fullName: "Main Custodian",
        email: "custodian@km100.edu.ph",
        password: "Password123",
        role: "admin",
        passkey: "KM100-2026",
      });

      const res = await provisionAccountByCustodian({
        fullName: "Provisioned Staff",
        email: "pstaff@km100.edu.ph",
        password: "Password123",
        role: "staff",
      });
      expect(res.success).toBe(true);
      expect(res.user?.email).toBe("pstaff@km100.edu.ph");
      expect(res.user?.role).toBe("staff");
      // Custodian stays signed in
      expect(getStoredUser()?.email).toBe("custodian@km100.edu.ph");
      expect(getStoredUser()?.role).toBe("admin");
    });
  });
});
