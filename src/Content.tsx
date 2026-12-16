import { archiveDay, calendarMonth } from "./content/calendar";
import { dateLabel } from "./family/model";
import DOMPurify from "dompurify";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { db } from "./db";
import { Avatar } from "./family/Avatar";
import {
  BookOpen,
  CalendarDays,
  FileText,
  Images,
  Network,
  Users,
} from "lucide-react";
import "./family/style.css";
import "./content.css";

const TreePreview = lazy(() => import("./content/TreePreview"));
const EditRecord = lazy(() => import("./content/EditRecord"));
function Edit(props: React.ComponentProps<typeof EditRecord>) {
  return (
    <Suspense fallback={null}>
      <EditRecord {...props} />
    </Suspense>
  );
}
type Row = Record<string, string | number | boolean | null | string[]>;
type Translate = (keyOrEnglish: string, malayalam?: string) => string;
type MediaTable = "family_gallery" | "family_documents" | "member_photos";
const field = (r: Row, k: string) =>
  typeof r[k] === "string" ? String(r[k]) : "";
function useText(): Translate {
  const { i18n, t } = useTranslation();
  return (keyOrEnglish, malayalam) =>
    malayalam === undefined
      ? t(keyOrEnglish)
      : i18n.language.startsWith("ml")
        ? malayalam
        : keyOrEnglish;
}
function local(r: Row, key: string, t: Translate) {
  return t(
    field(r, key + "_en") || field(r, key + "_ml"),
    field(r, key + "_ml") || field(r, key + "_en"),
  );
}
async function rows(query: PromiseLike<{ data: unknown; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw error;
  return (data || []) as Row[];
}
function useRows(key: unknown[], run: () => Promise<Row[]>) {
  return useQuery({ queryKey: ["archive", ...key], queryFn: run });
}
function useAdmin() {
  return useQuery({
    queryKey: ["archive", "is-admin"],
    queryFn: async () => {
      const { data, error } = await db.rpc("is_admin");
      if (error) throw error;
      return Boolean(data);
    },
  });
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="archiveSection">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
function State({
  query,
  empty,
  children,
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    data?: Row[];
    refetch: () => unknown;
  };
  empty?: string;
  children: (items: Row[]) => ReactNode;
}) {
  const t = useText();
  if (query.isPending) return <p role="status">{t("content.loading")}</p>;
  if (query.isError)
    return (
      <p role="alert">
        {t("content.thisSectionCouldNotBeLoaded")}{" "}
        <button onClick={() => query.refetch()}>{t("content.retry")}</button>
      </p>
    );
  return query.data?.length ? (
    <>{children(query.data)}</>
  ) : (
    <p className="archiveEmpty">{empty || t("content.noRecordsYet")}</p>
  );
}
export function Media({
  table,
  row,
  small = false,
}: {
  table: MediaTable;
  row: Row;
  small?: boolean;
}) {
  const t = useText();
  const q = useQuery({
    queryKey: ["archive", "media", table, row.id, small],
    staleTime: 230000,
    refetchInterval: 240000,
    queryFn: async () => {
      const { data, error } = await db.functions.invoke("signed-url", {
        body: { table, id: row.id, thumbnail: small },
      });
      if (error || !data?.url) throw error || new Error("File unavailable");
      return String(data.url);
    },
  });
  if (q.isError)
    return (
      <button onClick={() => q.refetch()}>
        {t("content.retryOpeningFile")}
      </button>
    );
  if (!q.data) return <span aria-live="polite">{t("content.opening")}</span>;
  const caption =
    local(row, "caption", t) ||
    local(row, "title", t) ||
    t("content.archivePhotograph");
  return row.mime_type === "application/pdf" ? (
    <>
      <iframe sandbox="" title={caption} src={q.data} />
      <a href={q.data} rel="noopener noreferrer" target="_blank">
        {t("content.openPdf")}
      </a>
    </>
  ) : (
    <img src={q.data} loading={small ? "lazy" : "eager"} alt={caption} />
  );
}
const categories = [
  ["Complete family", "content.completeFamily"],
  ["Historical", "content.historical"],
  ["Ancestors", "content.ancestors"],
  ["Reunions", "content.reunions"],
  ["Weddings", "content.weddings"],
  ["Celebrations", "content.celebrations"],
  ["Other", "content.other"],
];
export function Upload({
  table,
  onDone,
  memberId,
  house = false,
}: {
  table: MediaTable;
  onDone: () => void;
  memberId?: string;
  house?: boolean;
}) {
  const t = useText(),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [pending, setPending] = useState<File[]>([]);
  const perform = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    const list = pending.length
      ? pending
      : f
          .getAll("files")
          .filter((x): x is File => x instanceof File && x.size > 0);
    if (!list.length) return;
    setBusy(true);
    try {
      for (let i = 0; i < list.length; i++) {
        setStatus(t("content.uploading") + " " + (i + 1) + " / " + list.length);
        setPending(list.slice(i));
        const file = list[i],
          isPdf =
            table === "family_documents" && file.type === "application/pdf";
        if (
          (!isPdf &&
            !["image/png", "image/jpeg", "image/webp"].includes(file.type)) ||
          file.size > (isPdf ? 25 : 10) * 1048576
        )
          throw new Error("invalid");
        const body = new FormData();
        body.set("file", file);
        body.set(
          "meta",
          JSON.stringify({
            table,
            member_id: memberId,
            house,
            caption_en: f.get("en"),
            caption_ml: f.get("ml"),
            title_en: f.get("en"),
            title_ml: f.get("ml"),
            category: String(f.get("category") || "Other"),
            visibility: String(f.get("visibility") || "ALL_MEMBERS"),
          }),
        );
        const { error } = await db.functions.invoke("upload-validate", {
          body,
        });
        if (error) throw error;
        onDone();
      }
      setPending([]);
      form.reset();
      setStatus(t("content.uploadComplete"));
    } catch {
      setStatus(t("content.uploadStoppedCheckFileTypeAndSizeThenRetry"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details>
      <summary>{t("content.addFiles")}</summary>
      <form className="archiveForm" onSubmit={perform}>
        <label>
          {t("content.files")}
          <input
            name="files"
            type="file"
            multiple
            required
            accept={
              "image/jpeg,image/png,image/webp" +
              (table === "family_documents" ? ",application/pdf" : "")
            }
            onChange={() => setPending([])}
          />
        </label>
        <label>
          {t("content.englishTitleOrCaption")}
          <input maxLength={300} name="en" />
        </label>
        <label>
          {t("content.malayalamTitleOrCaption")}
          <input maxLength={300} name="ml" />
        </label>
        <label>
          {t("content.category")}
          <select name="category">
            {categories.map(([en, label]) => (
              <option key={en} value={en}>
                {t(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("content.visibleTo")}
          <select name="visibility">
            <option value="ALL_MEMBERS">
              {t("content.activeFamilyMembers")}
            </option>
            <option value="ADMINS_ONLY">{t("content.administrators")}</option>
          </select>
        </label>
        <small>{t("content.imagesUpTo10MbPdfDocumentsUpTo25")}</small>
        <button disabled={busy}>
          {pending.length
            ? t("content.retryRemainingFiles")
            : t("content.upload")}
        </button>
        <p role="status">{status}</p>
      </form>
    </details>
  );
}
function MediaDialog({
  table,
  list,
  index,
  setIndex,
  close,
}: {
  table: MediaTable;
  list: Row[];
  index: number;
  setIndex: (v: number) => void;
  close: () => void;
}) {
  const t = useText(),
    ref = useRef<HTMLDialogElement>(null),
    start = useRef(0);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const step = (d: number) => setIndex((index + d + list.length) % list.length);
  return (
    <dialog
      ref={ref}
      className="archiveDialog"
      onCancel={close}
      aria-label={t("content.archiveViewer")}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") step(-1);
        if (e.key === "ArrowRight") step(1);
      }}
      onTouchStart={(e) => {
        start.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - start.current;
        if (Math.abs(d) > 60) step(d < 0 ? 1 : -1);
      }}
    >
      <button autoFocus onClick={close}>
        {t("content.close")}
      </button>
      <Media table={table} row={list[index]} />
      <p>
        {local(list[index], "caption", t) || local(list[index], "title", t)}
      </p>
      {list.length > 1 && (
        <div>
          <button onClick={() => step(-1)}>{t("content.previous")}</button>{" "}
          <button onClick={() => step(1)}>{t("content.next")}</button>
        </div>
      )}
    </dialog>
  );
}
function Gallery({
  documents = false,
  preview = false,
}: {
  documents?: boolean;
  preview?: boolean;
}) {
  const t = useText(),
    admin = useAdmin(),
    qc = useQueryClient(),
    table = documents ? "family_documents" : "family_gallery";
  const [search, setSearch] = useState(""),
    [cat, setCat] = useState(""),
    [page, setPage] = useState(0),
    [opened, setOpened] = useState<number | null>(null);
  const [day, setDay] = useState(""),
    [person, setPerson] = useState(""),
    [needle, setNeedle] = useState("");
  const candidates = useQuery({
    queryKey: ["archive", "media-people", needle],
    enabled: !preview && needle.trim().length > 0,
    queryFn: () =>
      rows(
        db.rpc("search_family_directory", {
          query_text: needle,
          sort_desc: false,
          page_offset: 0,
          page_size: 25,
        }),
      ),
  });
  const limit = preview ? 3 : 18;
  const q = useRows([table, page, cat, search, limit, day, person], () => {
    let query = db
      .from(table)
      .select("*")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .order("id")
      .range(page * limit, (page + 1) * limit - 1);
    if (cat) query = query.eq("category", cat);
    if (day) query = query.eq("taken_date", day);
    if (person)
      query = documents
        ? query.eq("member_id", person)
        : query.contains("tagged_member_ids", [person]);
    if (search.trim()) {
      const term = search.replace(/[,%()._"\\]/g, " ").trim();
      if (term)
        query = query.or(
          ["caption_en", "caption_ml", "title_en", "title_ml"]
            .map((k) => k + ".ilike.%" + term + "%")
            .join(","),
        );
    }
    return rows(query);
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db
        .from(table)
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["archive", table] }),
  });
  return (
    <>
      <h2>
        {documents ? t("content.familyDocuments") : t("content.photoGallery")}
      </h2>
      {!preview && (
        <>
          <div className="archiveControls">
            <label>
              {t("content.search")}
              <input
                value={search}
                onChange={(e) => {
                  setPage(0);
                  setSearch(e.target.value);
                }}
              />
            </label>
            {!documents && (
              <label>
                {t("content.category")}
                <select
                  value={cat}
                  onChange={(e) => {
                    setPage(0);
                    setCat(e.target.value);
                  }}
                >
                  <option value="">{t("content.all")}</option>
                  {categories.map(([en, label]) => (
                    <option key={en} value={en}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t("content.recordedDate")}
              <input
                type="date"
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                  setPage(0);
                }}
              />
            </label>
            <label>
              {t("content.findAPerson")}
              <input
                type="search"
                value={needle}
                onChange={(e) => {
                  setNeedle(e.target.value);
                  setPerson("");
                  setPage(0);
                }}
              />
            </label>
            {needle && (
              <label>
                {t("content.filterByPerson")}
                <select
                  value={person}
                  onChange={(e) => {
                    setPerson(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">{t("content.allPeople")}</option>
                  {candidates.data?.map((r) => (
                    <option value={field(r, "id")} key={field(r, "id")}>
                      {t(
                        [r.first_name, r.last_name].filter(Boolean).join(" "),
                        field(r, "name_ml"),
                      ) ||
                        field(r, "first_name") ||
                        t("content.nameUnrecorded")}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {candidates.isError && (
              <p role="alert">{t("content.memberSearchUnavailable")}</p>
            )}
          </div>
          {admin.data && (
            <Upload
              table={table}
              onDone={() =>
                void qc.invalidateQueries({ queryKey: ["archive", table] })
              }
            />
          )}
        </>
      )}
      <State query={q}>
        {(items) => (
          <div className="archiveGrid">
            {items.map((r, i) => (
              <article key={field(r, "id")}>
                <button className="archiveTile" onClick={() => setOpened(i)}>
                  {r.mime_type === "application/pdf" ? (
                    <span className="archiveType">PDF</span>
                  ) : (
                    <Media table={table} row={r} small />
                  )}
                  <strong>
                    {local(r, "title", t) ||
                      local(r, "caption", t) ||
                      t("content.viewFile")}
                  </strong>
                </button>
                {admin.data && !preview && (
                  <Edit table={table} row={r} after={() => void q.refetch()} />
                )}
                {admin.data && !preview && (
                  <button
                    disabled={del.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          t("content.removeThisItemFromTheArchive"),
                        )
                      )
                        del.mutate(field(r, "id"));
                    }}
                  >
                    {t("content.remove")}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </State>
      {del.isError && <p role="alert">{t("content.couldNotRemoveThisItem")}</p>}
      {opened !== null && q.data?.[opened] && (
        <MediaDialog
          list={q.data}
          index={opened}
          table={table}
          setIndex={setOpened}
          close={() => setOpened(null)}
        />
      )}
      {preview ? (
        <Link to="/gallery">{t("content.viewGallery")}</Link>
      ) : (
        <Pager page={page} setPage={setPage} more={q.data?.length === limit} />
      )}
    </>
  );
}
function Pager({
  page,
  setPage,
  more,
}: {
  page: number;
  setPage: (n: number) => void;
  more: boolean;
}) {
  const t = useText();
  return page === 0 && !more ? null : (
    <nav className="archiveControls">
      <button disabled={!page} onClick={() => setPage(page - 1)}>
        {t("content.previous")}
      </button>
      <button disabled={!more} onClick={() => setPage(page + 1)}>
        {t("content.next")}
      </button>
    </nav>
  );
}
function Branches({ id }: { id?: string }) {
  const t = useText(),
    admin = useAdmin(),
    q = useRows(["branches", id], () => {
      let req = db.from("family_branches").select("*").order("title_en");
      if (id) req = req.eq("id", id);
      return rows(req);
    });
  const count = useQuery({
    queryKey: ["archive", "branch-counts", q.data?.map((r) => r.id)],
    enabled: !!q.data?.length,
    queryFn: async () => {
      const values = await Promise.all(
        (q.data || []).map(async (r) => {
          const { count, error } = await db.rpc(
            "get_branch_tree",
            { branch_id: field(r, "id") },
            { head: true, count: "exact" },
          );
          if (error) throw error;
          return [r.id, count] as const;
        }),
      );
      return new Map(values);
    },
  });
  return (
    <Section title={t("content.familyBranches")}>
      {admin.data && (
        <Edit table="family_branches" after={() => void q.refetch()} />
      )}
      <State query={q}>
        {(list) => (
          <div className="archiveGrid">
            {list.map((r) => (
              <article key={field(r, "id")}>
                <h3>{local(r, "title", t)}</h3>
                <p>{local(r, "description", t)}</p>
                {count.data?.has(r.id) && (
                  <p>
                    {String(count.data.get(r.id))} {t("content.members")}
                  </p>
                )}
                <Link to={(id ? "/tree/branch/" : "/branches/") + r.id}>
                  {id
                    ? t("content.exploreBranchTree")
                    : t("content.viewBranch")}
                </Link>
                {admin.data && (
                  <Edit
                    table="family_branches"
                    row={r}
                    after={() => void q.refetch()}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </State>
    </Section>
  );
}
function AddressLinks({ addressId }: { addressId: string }) {
  const t = useText(),
    admin = useAdmin(),
    q = useRows(["address-links", addressId], () =>
      rows(
        db
          .from("member_addresses")
          .select("id,member_id,start_date,end_date")
          .eq("address_id", addressId)
          .order("start_date"),
      ),
    );
  const ids = q.data?.map((r) => field(r, "member_id")) || [];
  const persons = useQuery({
    queryKey: ["archive", "address-people", ids],
    enabled: ids.length > 0,
    queryFn: () =>
      rows(
        db
          .from("member_directory")
          .select("id,first_name,last_name,name_ml")
          .in("id", ids),
      ),
  });
  return (
    <details>
      <summary>{t("content.addressHistory")}</summary>
      <State query={q}>
        {(list) => (
          <ul>
            {list.map((r) => {
              const p = persons.data?.find((p) => p.id === r.member_id);
              return (
                <li key={field(r, "id")}>
                  <Link to={"/members/" + r.member_id}>
                    {p
                      ? t(
                          [p.first_name, p.last_name].filter(Boolean).join(" "),
                          field(p, "name_ml"),
                        ) || field(p, "first_name")
                      : t("content.viewMember")}
                  </Link>{" "}
                  {[r.start_date, r.end_date].filter(Boolean).join(" – ")}
                  {admin.data && (
                    <Edit
                      table="member_addresses"
                      row={r}
                      after={() => void q.refetch()}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </State>
      {admin.data && (
        <Edit
          table="member_addresses"
          linked={{ address_id: addressId }}
          buttonLabel={t("content.linkAResident")}
          after={() => void q.refetch()}
        />
      )}
    </details>
  );
}
function HistoryEvents({ historyId }: { historyId: string }) {
  const t = useText(),
    admin = useAdmin(),
    q = useRows(["history-events", historyId], () =>
      rows(
        db
          .from("family_events")
          .select("*")
          .eq("history_id", historyId)
          .order("event_date"),
      ),
    );
  return (
    <>
      <State query={q} empty=" ">
        {(list) => (
          <div className="archiveTimeline">
            {list.map((r) => (
              <article key={field(r, "id")}>
                <h4>{local(r, "title", t)}</h4>
                <time>
                  {dateLabel(
                    field(r, "event_date"),
                    field(r, "event_date_precision"),
                    t("en", "ml") === "ml",
                  )}
                </time>
                <p>{local(r, "description", t)}</p>
                {r.photo_id && (
                  <Media
                    table="family_gallery"
                    row={{
                      id: r.photo_id,
                      title_en: r.title_en,
                      title_ml: r.title_ml,
                    }}
                    small
                  />
                )}
                {r.member_id && (
                  <Link to={"/members/" + r.member_id}>
                    {t("content.viewLinkedPerson")}
                  </Link>
                )}
                {admin.data && (
                  <Edit
                    table="family_events"
                    row={r}
                    after={() => void q.refetch()}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </State>
      {admin.data && (
        <Edit
          table="family_events"
          linked={{ history_id: historyId }}
          buttonLabel={t("content.addTimelineEvent")}
          after={() => void q.refetch()}
        />
      )}
    </>
  );
}
function House() {
  const t = useText(),
    admin = useAdmin(),
    q = useRows(["houses"], () =>
      rows(db.from("family_addresses").select("*").order("created_at")),
    );
  return (
    <Section title={t("content.familyHouses")}>
      {admin.data && (
        <>
          <Edit table="family_addresses" after={() => void q.refetch()} />
          <Upload
            table="family_gallery"
            house
            onDone={() => void q.refetch()}
          />
        </>
      )}
      <State query={q}>
        {(list) => (
          <div className="archiveGrid">
            {list.map((r) => (
              <article key={field(r, "id")}>
                {r.photo_id && (
                  <Media
                    table="family_gallery"
                    row={{
                      id: r.photo_id,
                      title_en: r.house_name,
                      title_ml: r.house_name,
                    }}
                    small
                  />
                )}
                <h3>{field(r, "house_name") || local(r, "title", t)}</h3>
                <p>{local(r, "description", t)}</p>
                <address>
                  {[
                    "address_line",
                    "district",
                    "state",
                    "country",
                    "postal_code",
                  ]
                    .map((k) => field(r, k))
                    .filter(Boolean)
                    .join(", ")}
                </address>
                {r.latitude != null && r.longitude != null && (
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.openstreetmap.org/?mlat=" +
                      encodeURIComponent(String(r.latitude)) +
                      "&mlon=" +
                      encodeURIComponent(String(r.longitude))
                    }
                  >
                    {t("content.openMap")}
                  </a>
                )}
                <AddressLinks addressId={field(r, "id")} />
                {admin.data && (
                  <Edit
                    table="family_addresses"
                    row={r}
                    after={() => void q.refetch()}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </State>
    </Section>
  );
}
function History({ origin = false }: { origin?: boolean }) {
  const t = useText(),
    admin = useAdmin(),
    q = useRows(["history", origin], () => {
      let req = db
        .from("family_history")
        .select("*")
        .is("deleted_at", null)
        .order("created_at");
      if (origin) req = req.ilike("section", "origin").limit(1);
      return rows(req);
    });
  return (
    <Section
      title={origin ? t("content.ourRoots") : t("content.familyHistory")}
    >
      {admin.data && !origin && (
        <Edit table="family_history" after={() => void q.refetch()} />
      )}
      <State query={q}>
        {(list) => (
          <div className="archiveTimeline">
            {list.map((r) => (
              <article key={field(r, "id")}>
                <h3>{local(r, "title", t)}</h3>
                <p>{local(r, "description", t)}</p>
                <div
                  dangerouslySetInnerHTML={{
                    __html: DOMPurify.sanitize(local(r, "content", t), {
                      ALLOWED_TAGS: [
                        "p",
                        "b",
                        "strong",
                        "em",
                        "i",
                        "ul",
                        "ol",
                        "li",
                        "h2",
                        "h3",
                        "blockquote",
                        "br",
                      ],
                      ALLOWED_ATTR: [],
                    }),
                  }}
                />
                {!field(r, t("content_en", "content_ml")) &&
                  local(r, "content", t) && (
                    <small>{t("content.translationPending")}</small>
                  )}
                {!origin && <HistoryEvents historyId={field(r, "id")} />}
                {admin.data && !origin && (
                  <Edit
                    table="family_history"
                    row={r}
                    after={() => void q.refetch()}
                  />
                )}
              </article>
            ))}
          </div>
        )}
      </State>
    </Section>
  );
}
function Calendar({ preview = false }: { preview?: boolean }) {
  const t = useText(),
    today = archiveDay(new Date()),
    [month, setMonth] = useState(today.slice(0, 7)),
    [mode, setMode] = useState("month");
  const { days, shift: shiftMonth } = calendarMonth(month),
    start = preview ? today : month + "-01";
  const type = new URLSearchParams(useLocation().search).get("type");
  const q = useRows(["events", start, preview, type], () => {
    let req = db.rpc("upcoming_events", {
      start_date: start,
      days: preview ? 30 : days - 1,
    });
    if (type === "BIRTHDAY" || type === "MEMORIAL")
      req = req.eq("event_type", type);
    return rows(req);
  });
  const shift = (n: number) => setMonth(shiftMonth(n));
  const event = (r: Row) => (
    <Link
      key={field(r, "member_id") + r.event_type}
      to={"/members/" + r.member_id}
    >
      {(t(field(r, "display_name"), field(r, "name_ml")) ||
        field(r, "display_name") ||
        t("content.familyMember")) +
        " · " +
        (r.event_type === "BIRTHDAY"
          ? t("content.birthday")
          : t("content.remembrance"))}
    </Link>
  );
  return (
    <Section
      title={
        preview ? t("content.importantDates") : t("content.familyCalendar")
      }
    >
      {!preview && (
        <div className="archiveControls">
          <button onClick={() => shift(-1)}>
            {t("content.previousMonth")}
          </button>
          <strong>
            {new Intl.DateTimeFormat(t("en-IN", "ml-IN"), {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }).format(new Date(start + "T12:00:00Z"))}
          </strong>
          <button onClick={() => shift(1)}>{t("content.nextMonth")}</button>
          <button onClick={() => setMode(mode === "month" ? "list" : "month")}>
            {mode === "month" ? t("content.listView") : t("content.monthView")}
          </button>
        </div>
      )}
      {!preview && mode === "month" && !q.isError && !q.isPending ? (
        <div className="archiveMonth">
          {Array.from({ length: days }, (_, i) => {
            const date = month + "-" + String(i + 1).padStart(2, "0");
            return (
              <div
                key={date}
                style={
                  !i
                    ? {
                        gridColumnStart:
                          new Date(start + "T12:00:00Z").getUTCDay() + 1,
                      }
                    : undefined
                }
              >
                <time dateTime={date}>{i + 1}</time>
                {q.data?.filter((r) => r.event_date === date).map(event)}
              </div>
            );
          })}
        </div>
      ) : (
        <State
          query={q}
          empty={t("content.noBirthdaysOrRemembranceDatesInThisPeriod")}
        >
          {(list) => (
            <ul className="archiveList">
              {list
                .filter(
                  (r) => preview || field(r, "event_date").startsWith(month),
                )
                .map((r) => (
                  <li key={field(r, "member_id") + r.event_type}>
                    <time>
                      {new Intl.DateTimeFormat(t("en-IN", "ml-IN"), {
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      }).format(new Date(r.event_date + "T12:00:00Z"))}
                    </time>{" "}
                    {event(r)}
                  </li>
                ))}
            </ul>
          )}
        </State>
      )}
    </Section>
  );
}
function Notifications() {
  const t = useText(),
    qc = useQueryClient(),
    [page, setPage] = useState(0);
  const q = useRows(["notifications", page], () =>
    rows(
      db
        .from("notifications")
        .select("*")
        .eq("web_enabled", true)
        .order("created_at", { ascending: false })
        .range(page * 20, page * 20 + 19),
    ),
  );
  const mark = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.rpc("mark_notification_read", {
        notification_id: id,
      });
      if (error) throw error;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["archive", "notifications"] }),
  });
  return (
    <Section title={t("content.notifications")}>
      <State query={q}>
        {(list) => (
          <div className="archiveTimeline">
            {list.map((r) => (
              <article key={field(r, "id")}>
                <h3>{local(r, "title", t)}</h3>
                <p>{local(r, "body", t)}</p>
                {!r.read_at && (
                  <button
                    disabled={mark.isPending}
                    onClick={() => mark.mutate(field(r, "id"))}
                  >
                    {t("content.markAsRead")}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </State>
      {mark.isError && <p role="alert">{t("content.couldNotSave")}</p>}
      <Pager page={page} setPage={setPage} more={q.data?.length === 20} />
    </Section>
  );
}
const prefs = [
  ["birthday_email", "content.birthdayEmails"],
  ["birthday_web", "content.birthdayNotifications"],
  ["memorial_email", "content.remembranceEmails"],
  ["memorial_web", "content.remembranceNotifications"],
];
function Settings() {
  const t = useText(),
    { i18n } = useTranslation(),
    qc = useQueryClient();
  const q = useRows(["prefs"], async () => {
    const { data, error } = await db.auth.getUser();
    if (error || !data.user) throw error || new Error("Sign in");
    const list = await rows(
      db
        .from("notification_preferences")
        .select("*")
        .eq("user_id", data.user.id),
    );
    return list.length
      ? list
      : [
          {
            user_id: data.user.id,
            preferred_language: i18n.language,
            ...Object.fromEntries(prefs.map(([k]) => [k, true])),
          },
        ];
  });
  const save = useMutation({
    mutationFn: async (f: FormData) => {
      const r = q.data?.[0];
      if (!r) throw new Error("Missing preferences");
      const lang = String(f.get("lang"));
      const { error } = await db.from("notification_preferences").upsert({
        user_id: field(r, "user_id"),
        preferred_language: lang,
        ...Object.fromEntries(prefs.map(([k]) => [k, f.has(k)])),
      });
      if (error) throw error;
      const result = await db.rpc("set_preferred_language", {
        language_code: lang,
      });
      if (result.error) throw result.error;
      await i18n.changeLanguage(lang);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["archive", "prefs"] }),
  });
  return (
    <Section title={t("content.notificationPreferences")}>
      <State query={q}>
        {(list) => (
          <form
            className="archiveForm"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(new FormData(e.currentTarget));
            }}
          >
            {prefs.map(([k, label]) => (
              <label key={k} className="archiveCheckbox">
                <input
                  type="checkbox"
                  name={k}
                  defaultChecked={list[0][k] !== false}
                />
                {t(label)}
              </label>
            ))}
            <label>
              {t("content.preferredLanguage")}
              <select
                name="lang"
                defaultValue={field(list[0], "preferred_language") || "en"}
              >
                <option value="en">English</option>
                <option value="ml">മലയാളം</option>
              </select>
            </label>
            <button disabled={save.isPending}>
              {t("content.savePreferences")}
            </button>
            {save.isSuccess && (
              <p role="status">{t("content.preferencesSaved")}</p>
            )}
            {save.isError && (
              <p role="alert">{t("content.couldNotSavePreferences")}</p>
            )}
          </form>
        )}
      </State>
    </Section>
  );
}
function Home() {
  const { i18n } = useTranslation(),
    t = useText(),
    q = useRows(["family-settings"], () =>
      rows(db.from("family_settings").select("*").limit(1)),
    ),
    roots = useRows(["roots"], () => rows(db.rpc("get_tree_roots")));
  return (
    <>
      <div className="archiveWelcome">
        <div>
          <h1>
            {(q.data?.[0] &&
              (local(q.data[0], "name", t) ||
                field(q.data[0], "family_name"))) ||
              t("content.parethazhathuFamily")}
          </h1>
          <p>{t("content.welcomeToTheFamilyArchive")}</p>
          {q.data?.[0] && <p>{local(q.data[0], "motto", t)}</p>}
          <div className="archiveControls">
            <Link className="heroButton" to="/tree">
              {t("content.exploreFamilyTree")}
            </Link>
            <Link className="heroButton ghost" to="/history">
              {t("content.discoverOurHistory")}
            </Link>
          </div>
        </div>
        {q.data?.[0]?.hero_photo_id && (
          <Media
            table="family_gallery"
            row={{
              id: q.data[0].hero_photo_id,
              title_en: t("content.familyPhotograph"),
            }}
          />
        )}
      </div>
      <nav className="homeTiles" aria-label={i18n.t("common.menu")}>
        {(
          [
            ["tree", "/tree", Network],
            ["members", "/members", Users],
            ["gallery", "/gallery", Images],
            ["history", "/history", BookOpen],
            ["calendar", "/calendar", CalendarDays],
            ["documents", "/documents", FileText],
          ] as const
        ).map(([key, to, Icon]) => (
          <Link key={key} to={to}>
            <Icon size={26} aria-hidden="true" />
            <span>{i18n.t("common." + key)}</span>
          </Link>
        ))}
      </nav>
      {q.isPending && (
        <p role="status">{t("content.loadingArchiveSettings")}</p>
      )}
      {q.isSuccess && !q.data?.length && (
        <p>{t("content.theArchiveIsAwaitingItsFamilyDetails")}</p>
      )}
      {q.isError && (
        <p role="alert">
          {t("content.archiveSettingsCouldNotBeLoaded")}{" "}
          <button onClick={() => q.refetch()}>{t("content.retry")}</button>
        </p>
      )}
      <History origin />
      <Section title={t("content.rootAncestors")}>
        <State query={roots}>
          {(list) => (
            <div className="rootCards">
              {list.map((r) => {
                const name =
                  t(field(r, "first_name"), field(r, "name_ml")) ||
                  field(r, "first_name") ||
                  field(r, "display_name") ||
                  t("content.unnamedAncestor");
                return (
                  <Link
                    key={String(r.id || r.member_id)}
                    to={"/tree/person/" + (r.id || r.member_id)}
                  >
                    <Avatar
                      photoId={(r.profile_photo_id as string | null) || null}
                      name={name}
                      size={64}
                    />
                    <span>{name}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </State>
      </Section>
      <Suspense fallback={null}>
        <TreePreview />
      </Suspense>
      <Calendar preview />
      <section className="archiveSection">
        <Gallery preview />
      </section>
      <Branches />
      <House />
    </>
  );
}
export default function Content() {
  const { pathname } = useLocation(),
    [page, id] = pathname
      .replace(/^\/admin(?=\/)/, "")
      .split("/")
      .slice(1);
  let view: ReactNode;
  switch (page) {
    case "gallery":
      view = <Gallery key={page} />;
      break;
    case "documents":
      view = <Gallery key={page} documents />;
      break;
    case "history":
      view = <History />;
      break;
    case "house":
      view = <House />;
      break;
    case "branches":
      view = <Branches id={id} />;
      break;
    case "calendar":
      view = <Calendar />;
      break;
    case "notifications":
      view = <Notifications />;
      break;
    case "settings":
      view = <Settings />;
      break;
    default:
      view = <Home />;
  }
  return <div className="archiveContent">{view}</div>;
}
