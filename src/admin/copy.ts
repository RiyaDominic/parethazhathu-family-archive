import { useTranslation } from "react-i18next";

export function useCopy() {
  const { i18n, t } = useTranslation();
  return (key: string, alternate?: string) =>
    alternate === undefined
      ? String(t("admin." + key))
      : i18n.language.startsWith("ml")
        ? alternate
        : key;
}

export const roles = ["FAMILY_MEMBER", "FAMILY_ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof roles)[number];
type Copy = ReturnType<typeof useCopy>;
export function human(value: string, t: Copy) {
  const labels: Record<string, string> = {
    FAMILY_MEMBER: "familyMember",
    FAMILY_ADMIN: "familyAdministrator",
    SUPER_ADMIN: "superAdministrator",
    ACTIVE: "active",
    SUSPENDED: "suspended",
    PENDING: "pending",
    SENT: "sent",
    FAILED: "failed",
    BOUNCED: "bounced",
    APPROVED: "approved",
    REJECTED: "rejected",
    ACCEPTED: "accepted",
    REVOKED: "revoked",
    EXPIRED: "expired",
    INSERT: "added",
    UPDATE: "updated",
    DELETE: "deleted",
    EXPORT: "exported",
  };
  const label = labels[value];
  return label ? t(label) : value;
}
