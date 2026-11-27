import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "../db";
import { human, useCopy } from "./copy";

export type Row = { id: string } & Record<string, string | null>;
type AdminTable = "admin_accounts" | "admin_invitations" | "audit_logs" | "update_requests" | "notification_deliveries";
type Field = { key: string; label: string; render?: (row: Row) => ReactNode };
type Filter = {
  key: string;
  label: string;
  options?: string[];
  type?: "date" | "uuid";
};
type Props = {
  table: AdminTable;
  columns: Field[];
  searchKey?: string;
  sortKeys: string[];
  filters?: Filter[];
  actions?: (row: Row) => ReactNode;
  revision?: number;
  select: string;
  defaultSort?: string;
};
export function DataTable({
  table,
  columns,
  searchKey,
  sortKeys,
  filters = [],
  actions,
  revision,
  select,
  defaultSort,
}: Props) {
  const t = useCopy();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [needle, setNeedle] = useState("");
  const [sort, setSort] = useState(defaultSort ?? sortKeys[0]);
  const [ascending, setAscending] = useState(false);
  const [criteria, setCriteria] = useState<Record<string, string>>({});
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setNeedle(search.trim());
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);
  const badUuid = filters.some(
    (f) =>
      f.type === "uuid" &&
      criteria[f.key] &&
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(criteria[f.key]),
  );
  const result = useQuery({
    queryKey: [
      "admin-list",
      table,
      page,
      needle,
      sort,
      ascending,
      criteria,
      revision,
    ],
    enabled: !badUuid,
    queryFn: async () => {
      let query = table === "admin_accounts" || table === "admin_invitations" ? db.from(table).select(select, { count: "exact" }) : db.from(table).select(select, { count: "exact" });
      if (needle && searchKey)
        query = query.ilike(
          searchKey,
          "%" + needle.replace(/[\\%_]/g, "\\$&") + "%",
        );
      for (const filter of filters) {
        const value = criteria[filter.key];
        if (!value) continue;
        if (filter.type === "date") {
          const from = new Date(value + "T00:00:00+05:30");
          query = query
            .gte(filter.key, from.toISOString())
            .lt(filter.key, new Date(from.getTime() + 86400000).toISOString());
        } else query = query.eq(filter.key, value);
      }
      query = query.order(sort, { ascending });
      if (sort !== "id") query = query.order("id");
      const { data, error, count } = await query.range(
        page * 20,
        page * 20 + 19,
      );
      if (error) throw error;
      return { rows: (data ?? []) as unknown as Row[], count: count ?? 0 };
    },
  });
  const pages = Math.max(1, Math.ceil((result.data?.count ?? 0) / 20));
  useEffect(() => {
    if (result.data && page >= pages) setPage(pages - 1);
  }, [result.data, page, pages]);
  return (
    <section className="admin-list">
      <div className="admin-filters">
        {searchKey && (
          <label>
            {t("search")}
            <input
              type="search"
              value={search}
              maxLength={120}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        )}
        {filters.map((f) => (
          <label key={f.key}>
            {f.label}
            {f.options ? (
              <select
                value={criteria[f.key] ?? ""}
                onChange={(e) => {
                  setCriteria({ ...criteria, [f.key]: e.target.value });
                  setPage(0);
                }}
              >
                <option value="">{t("all")}</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {human(o, t)}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type === "date" ? "date" : "text"}
                value={criteria[f.key] ?? ""}
                onChange={(e) => {
                  setCriteria({ ...criteria, [f.key]: e.target.value });
                  setPage(0);
                }}
              />
            )}
          </label>
        ))}
        <label>
          {t("sortBy")}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
          >
            {sortKeys.map((k) => (
              <option key={k} value={k}>
                {columns.find((c) => c.key === k)?.label ?? t("created")}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={() => {
            setAscending(!ascending);
            setPage(0);
          }}
        >
          {ascending ? t("ascending") : t("descending")}
        </button>
      </div>
      {badUuid ? (
        <p role="status">{t("enterACompleteRecordId")}</p>
      ) : result.isPending ? (
        <p role="status" className="admin-skeleton">
          {t("loadingRecords")}
        </p>
      ) : result.isError ? (
        <p role="alert">
          {t("recordsCouldNotBeLoaded")}{" "}
          <button onClick={() => void result.refetch()}>{t("retry")}</button>
        </p>
      ) : !result.data.rows.length ? (
        <p>{t("noMatchingRecords")}</p>
      ) : (
        <div
          className="admin-table-scroll"
          tabIndex={0}
          aria-label={t("records")}
        >
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
                {actions && <th>{t("actions")}</th>}
              </tr>
            </thead>
            <tbody>
              {result.data.rows.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.key}>
                      {c.render ? c.render(row) : String(row[c.key] ?? "—")}
                    </td>
                  ))}
                  {actions && <td>{actions(row)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result.data && pages > 1 && (
        <nav className="admin-pagination" aria-label={t("pages")}>
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            {t("previous")}
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            {t("next")}
          </button>
        </nav>
      )}
    </section>
  );
}
