import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { db } from "../db";
import { DataTable, type Row } from "./data";
import { human, roles, useCopy, type Role } from "./copy";

export function useAction() {
  const cache = useQueryClient();
  const t = useCopy();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const run = async (operation: () => Promise<void>, done?: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setMessage("");
    setBusy(true);
    try {
      await operation();
      await cache.invalidateQueries();
      done?.();
      setMessage(t("changesSaved"));
    } catch {
      setMessage(t("theActionCouldNotBeCompletedRefreshTheRecordsAndTryAgain"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return {
    busy,
    run,
    feedback: (
      <p className="admin-feedback" role="status" aria-live="polite">
        {message}
      </p>
    ),
  };
}
function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const t = useCopy();
  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      aria-labelledby="admin-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id="admin-dialog-title">{title}</h2>
      {children}
      <button type="button" onClick={close}>
        {t("close")}
      </button>
    </dialog>
  );
}
export function Invitations({ superAdmin }: { superAdmin: boolean }) {
  const t = useCopy(),
    action = useAction();
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState(""),
    [role, setRole] = useState<Role>("FAMILY_MEMBER"),
    [search, setSearch] = useState(""),
    [needle, setNeedle] = useState(""),
    [member, setMember] = useState("");
  const [confirm, setConfirm] = useState<{
    action: "revoke" | "resend";
    id: string;
    email: string;
  } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setNeedle(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const people = useQuery({
    queryKey: ["admin-invite-member", needle],
    enabled: show,
    queryFn: async () => {
      const query = db
        .from("member_directory")
        .select("id,first_name,middle_name,last_name,name_ml")
        .order("first_name")
        .order("id")
        .limit(30);
      if (needle) {
        // Use independent queries to avoid interpolating user text into PostgREST logic expressions.
        const token = "%" + needle.replace(/[\\%_]/g, "\\$&") + "%";
        const matches = await Promise.all(
          ["first_name", "last_name", "name_ml"].map((key) =>
            db
              .from("member_directory")
              .select("id,first_name,middle_name,last_name,name_ml")
              .ilike(key, token)
              .limit(30),
          ),
        );
        if (matches.some((r) => r.error)) throw new Error("Lookup failed");
        return [
          ...new Map(
            matches.flatMap((r) =>
              (r.data ?? []).map((p) => [p.id, p] as const),
            ),
          ).values(),
        ];
      }
      const r = await query;
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  const invoke = async (body: object) => {
    const r = await db.functions.invoke("send-invitation", { body });
    if (r.error) throw r.error;
  };
  return (
    <>
      <button className="admin-primary" onClick={() => setShow(true)}>
        {t("inviteAFamilyMember")}
      </button>
      {action.feedback}
      <DataTable
        table="admin_invitations"
        select="id,email,role,status,created_at,expires_at,member_id"
        searchKey="email"
        sortKeys={["created_at", "email", "expires_at"]}
        filters={[
          {
            key: "status",
            label: t("status"),
            options: ["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"],
          },
        ]}
        columns={[
          { key: "email", label: t("email") },
          {
            key: "role",
            label: t("role"),
            render: (r) => human(String(r.role), t),
          },
          {
            key: "status",
            label: t("status"),
            render: (r) => human(String(r.status), t),
          },
          {
            key: "expires_at",
            label: t("expires"),
            render: (r) => String(r.expires_at).slice(0, 10),
          },
        ]}
        actions={(r) =>
          r.status === "PENDING" || r.status === "EXPIRED" ? (
            <div className="admin-actions">
              <button
                onClick={() =>
                  setConfirm({
                    action: "resend",
                    id: String(r.id),
                    email: String(r.email),
                  })
                }
              >
                {t("resend")}
              </button>
              {r.status === "PENDING" && (
                <button
                  onClick={() =>
                    setConfirm({
                      action: "revoke",
                      id: String(r.id),
                      email: String(r.email),
                    })
                  }
                >
                  {t("revoke")}
                </button>
              )}
            </div>
          ) : (
            "—"
          )
        }
      />
      {show && (
        <Dialog
          title={t("familyInvitation")}
          close={() => {
            if (!action.busy) setShow(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(
                () =>
                  invoke({
                    action: "send",
                    member_id: member,
                    email: email.trim(),
                    role,
                  }),
                () => {
                  setShow(false);
                  setMember("");
                  setSearch("");
                  setEmail("");
                  setRole("FAMILY_MEMBER");
                },
              );
            }}
          >
            <label>
              {t("emailAddress")}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              {t("findAFamilyMember")}
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setMember("");
                }}
              />
            </label>
            <label>
              {t("existingFamilyRecord")}
              <select
                required
                value={member}
                onChange={(e) => setMember(e.target.value)}
              >
                <option value="">{t("chooseAPerson")}</option>
                {people.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.first_name, p.middle_name, p.last_name, p.name_ml]
                      .filter(Boolean)
                      .join(" ")}{" "}
                    · {String(p.id).slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            {people.isError && <p role="alert">{t("memberSearchFailed")}</p>}
            <label>
              {t("accountRole")}
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                {(superAdmin ? roles : ["FAMILY_MEMBER"]).map((r) => (
                  <option key={r} value={r}>
                    {human(r, t)}
                  </option>
                ))}
              </select>
            </label>
            <button className="admin-primary" disabled={action.busy || !member}>
              {t("sendInvitation")}
            </button>
            {action.feedback}
          </form>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={
            confirm.action === "revoke"
              ? t("revokeInvitation")
              : t("resendInvitation")
          }
          close={() => {
            if (!action.busy) setConfirm(null);
          }}
        >
          <p>{confirm.email}</p>
          <button
            className="admin-primary"
            disabled={action.busy}
            onClick={() =>
              void action.run(
                () => invoke({ action: confirm.action, id: confirm.id }),
                () => setConfirm(null),
              )
            }
          >
            {t("confirm")}
          </button>
          {action.feedback}
        </Dialog>
      )}
    </>
  );
}
export function Requests() {
  const t = useCopy(),
    action = useAction();
  const [selected, setSelected] = useState<Row | null>(null),
    [decision, setDecision] = useState("APPROVED"),
    [value, setValue] = useState(""),
    [note, setNote] = useState("");
  return (
    <>
      {action.feedback}
      <DataTable
        table="update_requests"
        select="id,user_id,member_id,field,proposed_value,note,status,review_note,created_at"
        searchKey="field"
        sortKeys={["created_at", "field", "status"]}
        filters={[
          {
            key: "status",
            label: t("status"),
            options: ["PENDING", "APPROVED", "REJECTED"],
          },
        ]}
        columns={[
          { key: "field", label: t("field") },
          {
            key: "proposed_value",
            label: t("proposedValue"),
          },
          { key: "note", label: t("reason") },
          {
            key: "status",
            label: t("status"),
            render: (r) => human(String(r.status), t),
          },
        ]}
        actions={(r) =>
          r.status === "PENDING" ? (
            <button
              onClick={() => {
                setSelected(r);
                setValue(String(r.proposed_value ?? ""));
                setNote("");
                setDecision("APPROVED");
              }}
            >
              {t("review")}
            </button>
          ) : (
            "—"
          )
        }
      />
      {selected && (
        <Dialog
          title={t("reviewCorrection")}
          close={() => {
            if (!action.busy) setSelected(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(
                async () => {
                  const r = await db.functions.invoke(
                    "process-update-request",
                    {
                      body: {
                        id: selected.id,
                        decision,
                        review_note: note,
                        ...(decision === "APPROVED" ? { value } : {}),
                      },
                    },
                  );
                  if (r.error) throw r.error;
                },
                () => setSelected(null),
              );
            }}
          >
            <p>
              {selected.field} · {selected.note}
            </p>
            <label>
              {t("decision")}
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="APPROVED">{t("approve")}</option>
                <option value="REJECTED">{t("reject")}</option>
              </select>
            </label>
            {decision === "APPROVED" && (
              <label>
                {t("valueToApply")}
                <textarea
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  maxLength={15000}
                />
              </label>
            )}
            <label>
              {t("reviewNote")}
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={2000}
              />
            </label>
            <button className="admin-primary" disabled={action.busy}>
              {t("saveDecision")}
            </button>
            {action.feedback}
          </form>
        </Dialog>
      )}
    </>
  );
}
export function Users({ self }: { self: string }) {
  const t = useCopy(),
    action = useAction();
  const [selected, setSelected] = useState<Row | null>(null),
    [role, setRole] = useState(""),
    [status, setStatus] = useState("");
  return (
    <>
      {action.feedback}
      <DataTable
        table="admin_accounts"
        select="id,email,status,role,created_at"
        searchKey="email"
        sortKeys={["created_at", "email", "role", "status"]}
        filters={[
          {
            key: "status",
            label: t("status"),
            options: ["ACTIVE", "SUSPENDED", "PENDING"],
          },
          { key: "role", label: t("role"), options: [...roles] },
        ]}
        columns={[
          { key: "email", label: t("email") },
          {
            key: "role",
            label: t("role"),
            render: (r) => human(String(r.role), t),
          },
          {
            key: "status",
            label: t("status"),
            render: (r) => human(String(r.status), t),
          },
        ]}
        actions={(r) =>
          r.id !== self && r.status !== "PENDING" ? (
            <button
              onClick={() => {
                setSelected(r);
                setRole(String(r.role));
                setStatus(String(r.status));
              }}
            >
              {t("manage")}
            </button>
          ) : (
            "—"
          )
        }
      />
      {selected && (
        <Dialog
          title={t("manageAccount")}
          close={() => {
            if (!action.busy) setSelected(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action.run(
                async () => {
                  const r = await db.rpc("manage_account", {
                    target_user: selected.id,
                    new_status: status,
                    new_role: role,
                  });
                  if (r.error) throw r.error;
                },
                () => setSelected(null),
              );
            }}
          >
            <p>{selected.email}</p>
            <label>
              {t("role")}
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {human(r, t)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("status")}
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {["ACTIVE", "SUSPENDED"].map((s) => (
                  <option key={s} value={s}>
                    {human(s, t)}
                  </option>
                ))}
              </select>
            </label>
            <button className="admin-primary" disabled={action.busy}>
              {t("confirmAccountChanges")}
            </button>
            {action.feedback}
          </form>
        </Dialog>
      )}
    </>
  );
}
