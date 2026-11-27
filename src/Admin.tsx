import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { db } from "./db";
import { DataTable } from "./admin/data";
import { human, useCopy } from "./admin/copy";
import { Invitations, Requests, Users } from "./admin/workflows";
import Settings from "./admin/Settings";
import "./admin/admin.css";

const sections = [
  ["overview", "/admin", "overview"],
  ["members", "/admin/members", "familyMembers"],
  ["tree", "/admin/tree", "familyTree"],
  ["branches", "/branches", "branches"],
  ["invitations", "/admin/invitations", "invitations"],
  ["birthdays", "/calendar?type=BIRTHDAY", "birthdays"],
  ["memorials", "/calendar?type=MEMORIAL", "deathAnniversaries"],
  ["notifications", "/admin/notifications", "notificationDeliveries"],
  ["gallery", "/gallery", "gallery"],
  ["history", "/history", "familyHistory"],
  ["addresses", "/house", "addresses"],
  ["documents", "/documents", "documents"],
  ["requests", "/admin/requests", "updateRequests"],
  ["users", "/admin/users", "userManagement"],
  ["audit", "/admin/audit", "auditLogs"],
  ["settings", "/admin/settings", "settings"],
] as const;
const metrics = [
  ["total", "familyMembers"],
  ["living", "living"],
  ["deceased", "deceased"],
  ["historical", "historical"],
  ["branches", "branches"],
  ["upcoming_birthdays", "upcomingBirthdays"],
  ["upcoming_memorials", "upcomingRemembrances"],
  ["pending_invitations", "pendingInvitations"],
  ["pending_update_requests", "pendingCorrections"],
  ["failed_deliveries", "failedDeliveries"],
  ["storage_bytes", "storageUsed"],
] as const;
function Overview() {
  const t = useCopy(),
    [exporting, setExporting] = useState(false),
    [message, setMessage] = useState("");
  const result = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const r = await db.rpc("dashboard_stats");
      if (r.error) throw r.error;
      return r.data as Record<string, number>;
    },
  });
  const download = async () => {
    setExporting(true);
    setMessage("");
    try {
      const r = await db.rpc("export_family_archive");
      if (r.error) throw r.error;
      const blob = new Blob([JSON.stringify(r.data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "family-archive-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(t("archiveExportDownloaded"));
    } catch {
      setMessage(t("exportFailedPleaseTryAgain"));
    } finally {
      setExporting(false);
    }
  };
  return (
    <>
      {result.isPending ? (
        <p role="status">{t("loadingArchiveTotals")}</p>
      ) : result.isError ? (
        <p role="alert">
          {t("couldNotLoadTotals")}{" "}
          <button onClick={() => void result.refetch()}>{t("retry")}</button>
        </p>
      ) : (
        <dl className="admin-metrics">
          {metrics.map(([key, label]) => (
            <div key={key}>
              <dt>{t(label)}</dt>
              <dd>
                {result.data[key] === undefined
                  ? "—"
                  : key === "storage_bytes"
                    ? new Intl.NumberFormat(t("locale"), {
                        style: "unit",
                        unit: "megabyte",
                        maximumFractionDigits: 1,
                      }).format(result.data[key] / 1000000)
                    : new Intl.NumberFormat(t("locale")).format(
                        result.data[key],
                      )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <section className="admin-export">
        <h3>{t("archiveExport")}</h3>
        <p>
          {t(
            "downloadOfficialRecordsAndMediaMetadataAsAJsonFileThisFileIncludesPrivateFamilyInformation",
          )}
        </p>
        <button disabled={exporting} onClick={() => void download()}>
          {t("downloadRecords")}
        </button>
        <p role="status">{message}</p>
      </section>
    </>
  );
}
function Audit() {
  const t = useCopy();
  return (
    <DataTable
      table="audit_logs"
      select="id,actor_id,action,table_name,record_id,before_data,after_data,created_at"
      searchKey="table_name"
      sortKeys={["created_at", "action", "table_name"]}
      filters={[
        {
          key: "action",
          label: t("action"),
          options: ["INSERT", "UPDATE", "DELETE", "EXPORT"],
        },
        {
          key: "actor_id",
          label: t("accountId"),
          type: "uuid",
        },
        {
          key: "record_id",
          label: t("recordId"),
          type: "uuid",
        },
        {
          key: "created_at",
          label: t("dateInIndia"),
          type: "date",
        },
      ]}
      columns={[
        {
          key: "created_at",
          label: t("date"),
          render: (r) =>
            new Date(String(r.created_at)).toLocaleString(t("locale"), {
              timeZone: "Asia/Kolkata",
            }),
        },
        {
          key: "action",
          label: t("action"),
          render: (r) => human(String(r.action), t),
        },
        { key: "table_name", label: t("table") },
        { key: "actor_id", label: t("accountId") },
      ]}
      actions={(r) => (
        <details>
          <summary>{t("changes")}</summary>
          <p>{r.record_id}</p>
          <strong>{t("before")}</strong>
          <pre>{JSON.stringify(r.before_data, null, 2)}</pre>
          <strong>{t("after")}</strong>
          <pre>{JSON.stringify(r.after_data, null, 2)}</pre>
        </details>
      )}
    />
  );
}
function Deliveries() {
  const t = useCopy();
  return (
    <DataTable
      table="notification_deliveries"
      select="id,provider_message_id,status,attempts,next_retry_at,created_at"
      searchKey="provider_message_id"
      sortKeys={["created_at", "status", "attempts"]}
      filters={[
        {
          key: "status",
          label: t("status"),
          options: ["PENDING", "SENT", "FAILED", "BOUNCED"],
        },
      ]}
      columns={[
        {
          key: "provider_message_id",
          label: t("providerMessageId"),
        },
        {
          key: "status",
          label: t("status"),
          render: (r) => human(String(r.status), t),
        },
        { key: "attempts", label: t("attempts") },
        {
          key: "next_retry_at",
          label: t("nextAttempt"),
          render: (r) =>
            r.next_retry_at
              ? new Date(r.next_retry_at).toLocaleString(t("locale"))
              : "—",
        },
      ]}
    />
  );
}
export default function Admin() {
  const t = useCopy(),
    raw =
      useLocation()
        .pathname.replace(/^\/admin\/?/, "")
        .replace(/\/$/, "") || "overview";
  const aliases: Record<string, string> = {
    "user-management": "users",
    "update-requests": "requests",
    "audit-logs": "audit",
    dashboard: "overview",
  };
  const page = aliases[raw] || raw;
  const role = useQuery({
    queryKey: ["admin-access"],
    queryFn: async () => {
      const [admin, superAdmin, session] = await Promise.all([
        db.rpc("is_admin"),
        db.rpc("is_super_admin"),
        db.auth.getUser(),
      ]);
      if (admin.error || superAdmin.error || session.error)
        throw new Error("Account unavailable");
      return {
        admin: !!admin.data,
        superAdmin: !!superAdmin.data,
        id: session.data.user.id,
      };
    },
  });
  if (role.isPending) return <p role="status">{t("checkingAccess")}</p>;
  if (role.isError)
    return (
      <p role="alert">
        {t("accountAccessCouldNotBeChecked")}{" "}
        <button onClick={() => void role.refetch()}>{t("retry")}</button>
      </p>
    );
  const { admin, superAdmin, id } = role.data;
  if (!admin || (!superAdmin && ["settings", "users"].includes(page)))
    return <p role="alert">{t("accessDenied")}</p>;
  const section = sections.find((s) => s[0] === page);
  return (
    <div className="admin-archive">
      <aside>
        <h2>{t("administration")}</h2>
        <nav aria-label={t("adminSections")}>
          {sections
            .filter(([k]) => superAdmin || !["settings", "users"].includes(k))
            .map(([key, path, label]) => (
              <Link
                key={key}
                to={path}
                aria-current={key === page ? "page" : undefined}
              >
                {t(label)}
              </Link>
            ))}
        </nav>
      </aside>
      <section className="admin-panel">
        <h1>{section ? t(section[2]) : t("pageUnavailable")}</h1>
        {page === "overview" ? (
          <Overview />
        ) : page === "invitations" ? (
          <Invitations superAdmin={superAdmin} />
        ) : page === "requests" ? (
          <Requests />
        ) : page === "users" ? (
          <Users self={id} />
        ) : page === "audit" ? (
          <Audit />
        ) : page === "settings" ? (
          <Settings />
        ) : page === "notifications" ? (
          <Deliveries />
        ) : section ? (
          <Link to={section[1]}>{t("openSection")}</Link>
        ) : (
          <Link to="/admin">{t("returnToOverview")}</Link>
        )}
      </section>
    </div>
  );
}
