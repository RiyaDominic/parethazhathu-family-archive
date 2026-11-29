import { lazy, Suspense, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { db } from "./db";
import { branches, edgesFor, members, read } from "./family/data";
import { dateLabel, nameOf, type Person } from "./family/model";
import {
  Exchange,
  Feedback,
  MemberForm,
  MemberAssignments,
  PersonPicker,
  RelationshipForm,
  statuses,
  useWords,
  useWriter,
} from "./family/forms";
import { Media, Upload } from "./Content";
import { Avatar } from "./family/Avatar";
import "./family/style.css";
const Tree = lazy(() => import("./family/Tree"));
function useAdmin() {
  return useQuery({
    queryKey: ["archive", "is-admin"],
    queryFn: async () => Boolean(await read(db.rpc("is_admin"))),
  });
}
function Directory({ admin }: { admin: boolean }) {
  const { t, ml } = useWords(),
    [search, searchSet] = useState(""),
    [status, statusSet] = useState(""),
    [branch, branchSet] = useState(""),
    [generation, genSet] = useState(""),
    [desc, sort] = useState(false),
    [deleted, trash] = useState(false),
    [page, setPage] = useState(0),
    w = useWriter();
  const b = useQuery({ queryKey: ["family", "branches"], queryFn: branches }),
    pageSize = 24;
  const q = useQuery({
    queryKey: [
      "family",
      "directory",
      search,
      status,
      branch,
      generation,
      desc,
      deleted,
      page,
    ],
    queryFn: async () => {
      if (deleted && admin) {
        let req = db
          .from("family_members")
          .select("*")
          .not("deleted_at", "is", null)
          .order("first_name", { ascending: !desc })
          .order("id")
          .range(page * pageSize, (page + 1) * pageSize);
        if (search.trim()) req = req.ilike("first_name", "%" + search + "%");
        if (status) req = req.eq("status", status);
        return ((await read(req)) || []) as Person[];
      }
      return ((await read(
        db.rpc("search_family_directory", {
          query_text: search,
          status_filter: status || undefined,
          branch_filter: branch || undefined,
          generation_filter: generation ? Number(generation) : undefined,
          sort_desc: desc,
          page_offset: page * pageSize,
          page_size: pageSize + 1,
        }),
      )) || []) as Person[];
    },
  });
  return (
    <section className="family-view">
      <h1>{t("Family members", "കുടുംബാംഗങ്ങൾ")}</h1>
      {admin && (
        <>
          <details>
            <summary>{t("Add a member", "അംഗത്തെ ചേർക്കുക")}</summary>
            <MemberForm />
          </details>
          <Exchange />
        </>
      )}
      <div className="family-toolbar">
        <label>
          {t("Search by name", "പേര് തിരയുക")}
          <input
            type="search"
            value={search}
            onChange={(e) => {
              searchSet(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          {t("Status", "നില")}
          <select
            value={status}
            onChange={(e) => {
              statusSet(e.target.value);
              setPage(0);
            }}
          >
            <option value="">{t("All records", "എല്ലാ രേഖകളും")}</option>
            {statuses.map(([v, en, m]) => (
              <option value={v} key={v}>
                {t(en, m)}
              </option>
            ))}
          </select>
        </label>
        {!deleted && (
          <>
            <label>
              {t("Branch", "ശാഖ")}
              <select
                value={branch}
                onChange={(e) => {
                  branchSet(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">{t("All branches", "എല്ലാ ശാഖകളും")}</option>
                {b.data?.map((i) => (
                  <option key={i.id} value={i.id}>
                    {ml ? i.title_ml || i.title_en : i.title_en || i.title_ml}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Generation", "തലമുറ")}
              <input
                type="number"
                min={1}
                value={generation}
                onChange={(e) => {
                  genSet(e.target.value);
                  setPage(0);
                }}
              />
            </label>
          </>
        )}
        <label>
          {t("Sort by name", "പേര് ക്രമീകരിക്കുക")}
          <select
            value={desc ? "desc" : "asc"}
            onChange={(e) => {
              sort(e.target.value === "desc");
              setPage(0);
            }}
          >
            <option value="asc">{t("Ascending", "ആരോഹണം")}</option>
            <option value="desc">{t("Descending", "അവരോഹണം")}</option>
          </select>
        </label>
      </div>
      {admin && (
        <label className="family-check">
          <input
            type="checkbox"
            checked={deleted}
            onChange={(e) => {
              trash(e.target.checked);
              setPage(0);
            }}
          />
          {t("Show removed records", "നീക്കിയ രേഖകൾ കാണിക്കുക")}
        </label>
      )}
      {q.isPending ? (
        <p role="status">{t("Loading members…", "അംഗങ്ങളെ ലഭ്യമാക്കുന്നു…")}</p>
      ) : q.isError ? (
        <p role="alert">
          {t("Unable to load members.", "അംഗങ്ങളെ ലഭ്യമാക്കാനായില്ല.")}{" "}
          <button onClick={() => void q.refetch()}>
            {t("Retry", "വീണ്ടും ശ്രമിക്കുക")}
          </button>
        </p>
      ) : !q.data.length ? (
        <p className="family-empty">
          {t("No members match this view.", "ഇവിടെ അംഗങ്ങളെ കണ്ടെത്തിയില്ല.")}
        </p>
      ) : (
        <ul className="member-list">
          {q.data.slice(0, pageSize).map((p) => (
            <li key={p.id}>
              <Avatar
                photoId={p.profile_photo_id}
                name={nameOf(p, ml)}
                size={44}
              />
              <div>
                <strong>
                  {deleted ? (
                    nameOf(p, ml)
                  ) : (
                    <Link to={"/members/" + p.id}>{nameOf(p, ml)}</Link>
                  )}
                </strong>
                <small>
                  {ml
                    ? [p.first_name, p.last_name].filter(Boolean).join(" ")
                    : p.name_ml}
                </small>
              </div>
              {deleted ? (
                <button
                  disabled={w.isPending}
                  onClick={() =>
                    w.mutate(async () => {
                      await read(
                        db
                          .from("family_members")
                          .update({ deleted_at: null })
                          .eq("id", p.id),
                      );
                    })
                  }
                >
                  {t("Restore", "പുനഃസ്ഥാപിക്കുക")}
                </button>
              ) : (
                <span>
                  {dateLabel(
                    p.birth_date,
                    p.birth_date_precision,
                    ml,
                    p.birth_year_min,
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {(page > 0 || (q.data?.length || 0) > pageSize) && (
        <div className="family-actions">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            {t("Previous page", "മുൻപത്തെ പേജ്")}
          </button>
          <button
            disabled={(q.data?.length || 0) <= pageSize}
            onClick={() => setPage(page + 1)}
          >
            {t("Next page", "അടുത്ത പേജ്")}
          </button>
        </div>
      )}
      <Feedback busy={w.isPending} error={w.isError} done={w.isSuccess} />
    </section>
  );
}
function Profile({ id, admin }: { id: string; admin: boolean }) {
  const { t, ml } = useWords(),
    nav = useNavigate(),
    w = useWriter(),
    [editing, edit] = useState(false),
    [mergeTarget, merge] = useState<Person | null>(null);
  const q = useQuery({
    queryKey: ["family", "profile", id, admin],
    queryFn: async () => {
      const p = await read(
        db.from("member_directory").select("*").eq("id", id).maybeSingle(),
      );
      if (!p) return null;
      const rel = await edgesFor([id]),
        parents = rel
          .filter((r) => r.child_id === id)
          .map((r) => r.parent_id!)
          .filter(Boolean),
        children = rel
          .filter((r) => r.parent_id === id)
          .map((r) => r.child_id!),
        spouses = rel
          .filter((r) => r.relationship_type === "SPOUSE")
          .map((r) => (r.spouse_a_id === id ? r.spouse_b_id! : r.spouse_a_id!)),
        siblings = parents.length
          ? (await edgesFor(parents))
              .filter(
                (r) =>
                  r.parent_id &&
                  parents.includes(r.parent_id) &&
                  r.child_id !== id,
              )
              .map((r) => r.child_id!)
              .filter(Boolean)
          : [];
      const people = await members([
        ...parents,
        ...children,
        ...spouses,
        ...siblings,
      ]);
      const [photos, docs, events, addresses, profileBranches, raw] =
        await Promise.all([
          read(
            db
              .from("member_photos")
              .select("*")
              .eq("member_id", id)
              .is("deleted_at", null)
              .order("display_order")
              .order("created_at"),
          ),
          read(
            db
              .from("family_documents")
              .select("*")
              .eq("member_id", id)
              .is("deleted_at", null)
              .order("created_at"),
          ),
          read(
            db
              .from("family_events")
              .select("*")
              .eq("member_id", id)
              .order("event_date"),
          ),
          read(
            db
              .from("member_addresses")
              .select(
                "id,start_date,end_date,family_addresses(house_name,address_line,district,state,country)",
              )
              .eq("member_id", id)
              .order("start_date"),
          ),
          read(db.rpc("get_person_branches", { person_id: id })),
          admin
            ? read(db.from("family_members").select("*").eq("id", id).single())
            : Promise.resolve(null),
        ]);
      return {
        p: p as Person,
        raw,
        photos: photos || [],
        docs: docs || [],
        events: events || [],
        addresses: addresses || [],
        branches: profileBranches || [],
        people,
        parents,
        children,
        spouses,
        siblings,
      };
    },
  });
  if (q.isPending)
    return (
      <p role="status">{t("Opening member profile…", "പ്രൊഫൈൽ തുറക്കുന്നു…")}</p>
    );
  if (q.isError)
    return (
      <p role="alert">
        {t("Unable to open this profile.", "പ്രൊഫൈൽ തുറക്കാൻ കഴിഞ്ഞില്ല.")}{" "}
        <button onClick={() => q.refetch()}>
          {t("Retry", "വീണ്ടും ശ്രമിക്കുക")}
        </button>
      </p>
    );
  if (!q.data) return <p>{t("This record is unavailable.", "രേഖ ലഭ്യമല്ല.")}</p>;
  const d = q.data,
    p = d.p,
    bio = ml
      ? p.biography_ml || p.biography_en
      : p.biography_en || p.biography_ml;
  if (!admin && !p.status)
    return (
      <article className="family-view member-profile">
        <Link to="/members">{t("Family members", "കുടുംബാംഗങ്ങൾ")}</Link>
        <header>
          <Avatar
            photoId={p.profile_photo_id}
            name={nameOf(p, ml)}
            size={120}
            className="profile-avatar"
          />
          <h1>{nameOf(p, ml)}</h1>
        </header>
      </article>
    );
  const section = (ids: string[], en: string, m: string) => {
    const relatives = d.people.filter((r) => ids.includes(r.id));
    return relatives.length ? (
      <section>
        <h3>{t(en, m)}</h3>
        <ul>
          {relatives.map((r) => (
            <li key={r.id}>
              <Link to={"/members/" + r.id}>{nameOf(r, ml)}</Link>
            </li>
          ))}
        </ul>
      </section>
    ) : null;
  };
  return (
    <article
      className={
        "family-view member-profile " +
        (p.status === "DECEASED" ? "memorial" : "")
      }
    >
      <Link to="/members">{t("Family members", "കുടുംബാംഗങ്ങൾ")}</Link>
      <header>
        <Avatar
          photoId={p.profile_photo_id}
          name={nameOf(p, ml)}
          size={120}
          className="profile-avatar"
        />
        {p.status === "DECEASED" && (
          <p>{t("In loving memory", "സ്നേഹസ്മരണയിൽ")}</p>
        )}
        <h1>{nameOf(p, ml)}</h1>
        <p>
          {ml
            ? [p.first_name, p.middle_name, p.last_name]
                .filter(Boolean)
                .join(" ")
            : p.name_ml}
        </p>
      </header>
      <dl className="family-facts">
        {[
          [
            t("Born", "ജനനം"),
            dateLabel(
              p.birth_date,
              p.birth_date_precision,
              ml,
              p.birth_year_min,
            ),
          ],
          [
            t("Died", "മരണം"),
            dateLabel(
              p.death_date,
              p.death_date_precision,
              ml,
              p.death_year_min,
            ),
          ],
          [t("Baptismal name", "മാമ്മോദീസാപ്പേര്"), p.baptismal_name],
          [t("House name", "വീട്ടുപേര്"), p.house_name],
          [t("Parish", "ഇടവക"), p.parish],
          [
            t("Occupation", "തൊഴിൽ"),
            ml
              ? p.occupation_ml || p.occupation_en
              : p.occupation_en || p.occupation_ml,
          ],
        ]
          .filter((a) => a[1])
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {bio && (
        <section>
          <h2>{t("Biography", "ജീവചരിത്രം")}</h2>
          <p className="family-bio">{bio}</p>
          {(ml ? !p.biography_ml : !p.biography_en) && (
            <small>{t("Not yet translated", "വിവർത്തനം ലഭ്യമല്ല")}</small>
          )}
        </section>
      )}
      <nav className="family-actions">
        <Link to={"/tree/person/" + id}>
          {t("Open family connections", "കുടുംബബന്ധങ്ങൾ കാണുക")}
        </Link>
        <Link to={"/tree/person/" + id + "?highlight=ancestors"}>
          {t("View ancestors", "പൂർവികർ")}
        </Link>
        <Link to={"/tree/person/" + id + "?highlight=descendants"}>
          {t("View descendants", "പിൻതലമുറ")}
        </Link>
      </nav>
      <div className="family-grid">
        {section(d.parents, "Parents", "രക്ഷിതാക്കൾ")}
        {section(d.spouses, "Spouses", "ജീവിതപങ്കാളികൾ")}
        {section(d.children, "Children", "മക്കൾ")}
        {section(d.siblings, "Siblings", "സഹോദരങ്ങൾ")}
      </div>
      {d.branches.length > 0 && (
        <section>
          <h2>{t("Branches", "ശാഖകൾ")}</h2>
          <nav className="family-tags">
            {d.branches.map((b) => (
              <Link key={b.id} to={"/branches/" + b.id}>
                {ml ? b.title_ml || b.title_en : b.title_en || b.title_ml}
              </Link>
            ))}
          </nav>
        </section>
      )}
      {d.events.length > 0 && (
        <section>
          <h2>{t("Life timeline", "ജീവിത സംഭവങ്ങൾ")}</h2>
          <ol>
            {d.events.map((e) => (
              <li key={e.id}>
                <time>
                  {dateLabel(e.event_date, e.event_date_precision, ml)}
                </time>{" "}
                · {ml ? e.title_ml || e.title_en : e.title_en || e.title_ml}
              </li>
            ))}
          </ol>
        </section>
      )}
      {d.addresses.length > 0 && (
        <section>
          <h2>{t("Address history", "മേൽവിലാസ ചരിത്രം")}</h2>
          <ul>
            {d.addresses.map((v) => {
              const a = v.family_addresses as unknown as Record<
                string,
                string
              > | null;
              return a ? (
                <li key={v.id}>
                  {[
                    a.house_name,
                    a.address_line,
                    a.district,
                    a.state,
                    a.country,
                  ]
                    .filter(Boolean)
                    .join(", ")}{" "}
                  {[v.start_date, v.end_date].filter(Boolean).join(" – ")}
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}
      {d.photos.length > 0 && (
        <section>
          <h2>{t("Photographs", "ചിത്രങ്ങൾ")}</h2>
          <div className="family-photos">
            {d.photos.map((r, index) => (
              <figure key={r.id}>
                <Media table="member_photos" row={r} small />
                <figcaption>
                  {ml
                    ? r.caption_ml || r.caption_en
                    : r.caption_en || r.caption_ml}
                </figcaption>
                {admin && (
                  <div className="family-actions">
                    <button
                      disabled={w.isPending || r.id === p.profile_photo_id}
                      onClick={() =>
                        w.mutate(async () => {
                          await read(
                            db
                              .from("family_members")
                              .update({ profile_photo_id: r.id })
                              .eq("id", id),
                          );
                        })
                      }
                    >
                      {t("Set as portrait", "പ്രധാന ചിത്രമാക്കുക")}
                    </button>
                    <button
                      disabled={!index || w.isPending}
                      onClick={() =>
                        w.mutate(async () => {
                          await read(
                            db.rpc("move_member_photo_earlier", {
                              person_id: id,
                              photo_id: r.id,
                            }),
                          );
                        })
                      }
                    >
                      {t("Move earlier", "മുന്നിലേക്ക്")}
                    </button>
                  </div>
                )}
              </figure>
            ))}
          </div>
        </section>
      )}
      {d.docs.length > 0 && (
        <section>
          <h2>{t("Documents", "രേഖകൾ")}</h2>
          {d.docs.map((r) => (
            <details key={r.id}>
              <summary>
                {ml ? r.title_ml || r.title_en : r.title_en || r.title_ml}
              </summary>
              <Media table="family_documents" row={r} />
            </details>
          ))}
        </section>
      )}
      <details>
        <summary>{t("Suggest a correction", "തിരുത്തൽ നിർദ്ദേശിക്കുക")}</summary>
        <form
          className="family-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              form = e.currentTarget;
            w.mutate(async () => {
              await read(
                db.from("update_requests").insert({
                  member_id: id,
                  field: String(f.get("field") || ""),
                  proposed_value: String(f.get("value")),
                  note: String(f.get("note") || "") || null,
                }),
              );
              form.reset();
            });
          }}
        >
          <label>
            {t("Field", "വിവരവിഭാഗം")}
            <select name="field">
              {[
                ["first_name", "First name", "പേര്"],
                ["last_name", "Last name", "കുടുംബപ്പേര്"],
                ["name_ml", "Malayalam name", "മലയാളത്തിലെ പേര്"],
                ["biography_en", "English biography", "ഇംഗ്ലീഷ് ജീവചരിത്രം"],
                ["biography_ml", "Malayalam biography", "മലയാളം ജീവചരിത്രം"],
                ["house_name", "House name", "വീട്ടുപേര്"],
              ].map(([v, en, m]) => (
                <option key={v} value={v}>
                  {t(en, m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Proposed value", "നിർദ്ദേശിക്കുന്ന മാറ്റം")}
            <textarea maxLength={10000} name="value" required />
          </label>
          <label>
            {t("Note", "കുറിപ്പ്")}
            <textarea name="note" maxLength={2000} />
          </label>
          <button disabled={w.isPending}>
            {t("Submit correction", "തിരുത്തൽ അയയ്ക്കുക")}
          </button>
        </form>
      </details>
      {admin && (
        <>
          <button onClick={() => edit(!editing)}>
            {editing
              ? t("Close editor", "എഡിറ്റർ അടയ്ക്കുക")
              : t("Edit official record", "ഔദ്യോഗിക രേഖ തിരുത്തുക")}
          </button>
          {editing && (
            <MemberForm
              person={d.raw ?? undefined}
              onSaved={() => edit(false)}
            />
          )}
          <RelationshipForm id={id} />
          <MemberAssignments id={id} />
          <Upload
            table="member_photos"
            memberId={id}
            onDone={() => void q.refetch()}
          />
          <details>
            <summary>
              {t("Merge a duplicate record", "സമാന രേഖ ലയിപ്പിക്കുക")}
            </summary>
            <p>
              {t(
                "This profile is retained. Review both records before moving the duplicate’s connections. Conflicting records require individual review.",
                "ഈ പ്രൊഫൈൽ നിലനിർത്തും. ബന്ധങ്ങൾ ലയിപ്പിക്കുന്നതിന് മുമ്പ് രണ്ട് രേഖകളും പരിശോധിക്കുക.",
              )}
            </p>
            <PersonPicker except={id} onPick={merge} />
            {mergeTarget && (
              <a
                target="_blank"
                rel="noreferrer"
                href={"/members/" + mergeTarget.id}
              >
                {t("Review selected profile", "തിരഞ്ഞെടുത്ത പ്രൊഫൈൽ പരിശോധിക്കുക")}
              </a>
            )}
            <button
              disabled={!mergeTarget || w.isPending}
              onClick={() => {
                if (
                  mergeTarget &&
                  confirm(
                    t(
                      "Move connections and archive the selected duplicate?",
                      "ബന്ധങ്ങൾ മാറ്റി പകർപ്പ് രേഖ നീക്കണോ?",
                    ),
                  )
                )
                  w.mutate(async () => {
                    await read(
                      db.rpc("merge_genealogy", {
                        retain_id: id,
                        archive_id: mergeTarget.id,
                      }),
                    );
                    merge(null);
                  });
              }}
            >
              {t("Confirm merge", "ലയനം സ്ഥിരീകരിക്കുക")}
            </button>
          </details>
          <button
            onClick={() => {
              if (
                confirm(
                  t(
                    "Remove this member from the archive? Administrators can restore the record.",
                    "ഈ അംഗത്തെ ശേഖരത്തിൽ നിന്ന് നീക്കണോ? രേഖ പിന്നീട് പുനഃസ്ഥാപിക്കാം.",
                  ),
                )
              )
                w.mutate(async () => {
                  await read(
                    db
                      .from("family_members")
                      .update({ deleted_at: new Date().toISOString() })
                      .eq("id", id),
                  );
                  nav("/admin/members");
                });
            }}
            disabled={w.isPending}
          >
            {t("Remove member", "അംഗത്തെ നീക്കുക")}
          </button>
        </>
      )}
      <Feedback busy={w.isPending} error={w.isError} done={w.isSuccess} />
    </article>
  );
}
export default function Family() {
  const { pathname } = useLocation(),
    admin = useAdmin(),
    { t } = useWords(),
    parts = pathname
      .replace(/^\/admin/, "")
      .split("/")
      .filter(Boolean);
  if (parts[0] === "tree")
    return (
      <Suspense fallback={<p>{t("Loading tree…", "കുടുംബവൃക്ഷം തുറക്കുന്നു…")}</p>}>
        <Tree scope={parts[1] || "all"} id={parts[2] || ""} />
      </Suspense>
    );
  return parts[1] ? (
    <Profile key={parts[1]} id={parts[1]} admin={!!admin.data} />
  ) : (
    <Directory admin={!!admin.data} />
  );
}
