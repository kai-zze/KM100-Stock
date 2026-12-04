import type { UserRole } from "../types/inventory";

/**
 * Organization-level branding and copy.
 *
 * This is the single place to rebrand the authentication experience for a
 * different institution. The defaults describe KM100, but every value below
 * can be changed (or overridden per deployment) without touching the auth UI.
 */

const ORG_NAME = "KM100 Skills & Training Center, Inc.";
const ORG_SHORT_NAME = "KM100";

export type OrgFeatureIcon = "package" | "building" | "spreadsheet" | "shield";

export interface OrgFeature {
  icon: OrgFeatureIcon;
  title: string;
  detail: string;
}

export interface OrgRoleInfo {
  label: string;
  description: string;
}

export interface OrganizationConfig {
  name: string;
  shortName: string;
  portalLabel: string;
  heroTitle: string;
  heroDescription: string;
  features: OrgFeature[];
  roles: Record<UserRole, OrgRoleInfo>;
  policy: {
    title: string;
    subtitle: string;
    notice: string;
    acknowledgement: string;
    sections: Array<{ title: string; body: string }>;
  };
  labels: {
    workEmail: string;
    workEmailPlaceholder: string;
    authorizedPersonnel: string;
  };
}

export const ORGANIZATION: OrganizationConfig = {
  name: ORG_NAME,
  shortName: ORG_SHORT_NAME,
  portalLabel: "Staff & Custodian Portal",

  heroTitle: "Complete equipment custody across all workshops & labs",
  heroDescription:
    "Room-by-room property tracking, real-time equipment condition auditing, and official physical custody reporting for all facilities.",

  features: [
    {
      icon: "package",
      title: "Real-Time Equipment Register",
      detail:
        "Monitor active stock, working conditions, and remarks with instant cloud synchronization.",
    },
    {
      icon: "building",
      title: "Workshop & Facility Mapping",
      detail:
        "Organize machinery, tools, and computer units room-by-room with fast facility switching.",
    },
    {
      icon: "spreadsheet",
      title: "Official Audit & Excel Reports",
      detail:
        "Generate multi-sheet workbooks and printable physical custody sign-off sheets.",
    },
    {
      icon: "shield",
      title: "Role-Based Custodian Governance",
      detail:
        "Passkey-authorized schema controls for Custodians and fast auditing tools for Staff.",
    },
  ],

  roles: {
    admin: {
      label: "Property Custodian",
      description: "Full register control",
    },
    instructor: {
      label: "Training Instructor",
      description: "Approve borrows",
    },
    staff: { label: "Staff", description: "Audits & inventory" },
    student: { label: "Student", description: "Borrow requests" },
  },

  policy: {
    title: "Institutional Acceptable Use Policy",
    subtitle: `${ORG_NAME} • Property Custody Division`,
    notice:
      "Access to this system is restricted to certified property custodians, authorized staff members, and administration personnel.",
    acknowledgement: "I Understand & Acknowledge",
    sections: [
      {
        title: "Physical Asset & Equipment Stewardship",
        body: "All tools, machinery, and training equipment entered, updated, or checked out must accurately reflect physical room counts. Equipment must only be used for approved curricula and official facility programs.",
      },
      {
        title: "Tamper-Evident Audit Logging",
        body: "Every stock count change, room transfer, remark update, or item disposition is recorded with an immutable timestamp and associated user identity for official property audits.",
      },
      {
        title: "Credential & Passkey Confidentiality",
        body: "Custodian passkeys and user accounts are strictly non-transferable. Staff members must never share passkeys or leave active sessions unattended on communal facility terminals.",
      },
    ],
  },

  labels: {
    workEmail: "Work Email",
    workEmailPlaceholder: "Enter your work email",
    authorizedPersonnel: "authorized personnel",
  },
};

/**
 * Split the display name so the short name can be rendered as an accent.
 * e.g. "KM100 Skills & Training Center, Inc." -> { highlight: "KM100", rest: " Skills & Training Center, Inc." }
 */
export function getOrganizationNameParts(): {
  highlight: string;
  rest: string;
} {
  if (ORG_NAME.startsWith(ORG_SHORT_NAME)) {
    return {
      highlight: ORG_SHORT_NAME,
      rest: ORG_NAME.slice(ORG_SHORT_NAME.length),
    };
  }
  return { highlight: "", rest: ORG_NAME };
}
