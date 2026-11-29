import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { db } from "../db";
import type { Database } from "../database.generated";
import { z } from "zod";
import { edgesFor, findPeople, read } from "./data";
import { nameOf, type Person } from "./model";
import { parseBatch, exportGedcom, type Batch } from "./exchange";
import { useNavigate } from "react-router-dom";
import { Avatar } from "./Avatar";
import { PhotoField } from "./PhotoField";
export function useWords() {
  const { i18n } = useTranslation();
  const ml = i18n.language.startsWith("ml");
  return { ml, t: (en: string, m: string) => (ml ? m : en) };
}
export function useWriter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (f: () => Promise<void>) => f(),
    onSuccess: async () => {
      await qc.invalidateQueries({
        predicate: (q) =>
          ["family", "archive", "admin"].includes(String(q.queryKey[0])),
      });
    },
  });
}
export function Feedback({
  busy,
  error,
  done,
}: {
  busy: boolean;
  error: boolean;
  done?: boolean;
}) {
  const { t } = useWords();
  return busy ? (
    <p role="status">{t("Saving…", "സൂക്ഷിക്കുന്നു…")}</p>
  ) : error ? (
    <p role="alert">
      {t(
        "The change could not be saved. Check for an existing relationship, conflicting dates, or missing information.",
        "മാറ്റം സൂക്ഷിക്കാനായില്ല. ബന്ധങ്ങൾ, തീയതികൾ, വിവരങ്ങൾ എന്നിവ പരിശോധിക്കുക.",
      )}
    </p>
  ) : done ? (
    <p role="status">{t("Saved.", "സൂക്ഷിച്ചു.")}</p>
  ) : null;
}
const fields = [
  ["first_name", "First name", "പേര്"],
  ["middle_name", "Middle name", "മധ്യനാമം"],
  ["last_name", "Last name", "കുടുംബപ്പേര്"],
  ["name_ml", "Full name in Malayalam", "മലയാളത്തിലെ പൂർണ്ണനാമം"],
  ["baptismal_name", "Baptismal name", "മാമ്മോദീസാപ്പേര്"],
  ["nickname", "Nickname", "വിളിപ്പേര്"],
  ["house_name", "House name", "വീട്ടുപേര്"],
  ["parish", "Parish", "ഇടവക"],
  ["occupation_en", "Occupation in English", "തൊഴിൽ ഇംഗ്ലീഷിൽ"],
  ["occupation_ml", "Occupation in Malayalam", "തൊഴിൽ മലയാളത്തിൽ"],
  ["biography_en", "Biography in English", "ജീവചരിത്രം ഇംഗ്ലീഷിൽ"],
  ["biography_ml", "Biography in Malayalam", "ജീവചരിത്രം മലയാളത്തിൽ"],
  ["notes_en", "Notes in English", "കുറിപ്പുകൾ ഇംഗ്ലീഷിൽ"],
  ["notes_ml", "Notes in Malayalam", "കുറിപ്പുകൾ മലയാളത്തിൽ"],
] as const;
export const statuses = [
  ["LIVING", "Living", "ജീവിച്ചിരിക്കുന്നു"],
  ["DECEASED", "Deceased", "പരേതർ"],
  ["HISTORICAL", "Historical record", "ചരിത്രരേഖ"],
];
const precisions = [
  ["UNKNOWN", "Unknown", "അജ്ഞാതം"],
  ["EXACT", "Day, month and year", "ദിവസം, മാസം, വർഷം"],
  ["MONTH", "Month and year", "മാസവും വർഷവും"],
  ["YEAR", "Year only", "വർഷം മാത്രം"],
  ["CIRCA", "Approximate year", "ഏകദേശ വർഷം"],
];
type MemberRow = Database["public"]["Tables"]["family_members"]["Row"];
type MemberInput = Database["public"]["Tables"]["family_members"]["Insert"];
type RecordFields = Partial<MemberRow>;
const archiveExport = z.object({
  family_members: z.array(
    z.object({
      id: z.string(),
      first_name: z.string().nullable(),
      middle_name: z.string().nullable(),
      last_name: z.string().nullable(),
      name_ml: z.string().nullable(),
      gender: z.string(),
      status: z.string(),
      birth_date: z.string().nullable(),
      birth_date_precision: z.string(),
      death_date: z.string().nullable(),
      death_date_precision: z.string(),
      deleted_at: z.string().nullable(),
    }),
  ),
  relationships: z.array(
    z.object({
      id: z.string(),
      relationship_type: z.enum(["PARENT_CHILD", "SPOUSE"]),
      parent_id: z.string().nullable(),
      child_id: z.string().nullable(),
      spouse_a_id: z.string().nullable(),
      spouse_b_id: z.string().nullable(),
    }),
  ),
});
const importResult = z.object({
  inserted: z.number().int(),
  skipped: z.number().int(),
});
function DateField({
  name,
  label,
  values,
}: {
  name: "birth" | "death";
  label: string;
  values: RecordFields;
}) {
  const { t } = useWords(),
    [p, set] = useState(String(values[`${name}_date_precision`] || "UNKNOWN")),
    dt = String(values[`${name}_date`] || "");
  return (
    <fieldset>
      <legend>{label}</legend>
      <label>
        {t("Precision", "കൃത്യത")}
        <select
          name={name + "_date_precision"}
          value={p}
          onChange={(e) => set(e.target.value)}
        >
          {precisions.map(([v, en, ml]) => (
            <option key={v} value={v}>
              {t(en, ml)}
            </option>
          ))}
        </select>
      </label>
      {p !== "UNKNOWN" && (
        <label>
          {label}
          <input
            required
            key={p}
            name={name + "_date"}
            type={p === "EXACT" ? "date" : p === "MONTH" ? "month" : "number"}
            min={["YEAR", "CIRCA"].includes(p) ? 1 : undefined}
            max={["YEAR", "CIRCA"].includes(p) ? 9999 : undefined}
            defaultValue={
              p === "EXACT"
                ? dt
                : p === "MONTH"
                  ? dt.slice(0, 7)
                  : dt.slice(0, 4)
            }
          />
        </label>
      )}
    </fieldset>
  );
}
const nameFields = ["first_name", "middle_name", "last_name", "name_ml"],
  faithFields = ["baptismal_name", "house_name", "parish", "nickname"],
  storyFields = [
    "occupation_en",
    "occupation_ml",
    "biography_en",
    "biography_ml",
    "notes_en",
    "notes_ml",
  ];
export function MemberForm({
  person,
  onSaved,
}: {
  person?: MemberRow;
  onSaved?: (id: string) => void;
}) {
  const { t, ml } = useWords(),
    values: RecordFields = person || {},
    w = useWriter(),
    nav = useNavigate(),
    [first, setFirst] = useState(String(values.first_name || "")),
    [status, setStatus] = useState(String(values.status || "HISTORICAL")),
    [photo, setPhoto] = useState<File | null>(null),
    [savedId, setSavedId] = useState<string | null>(null),
    [photoFailed, setPhotoFailed] = useState(false);
  const dup = useQuery({
    queryKey: ["family", "duplicates", first],
    queryFn: () => findPeople(first, 5),
    enabled: first.trim().length >= 2 && !person,
  });
  const label = (k: string) => {
    const f = fields.find((x) => x[0] === k)!;
    return t(f[1], f[2]);
  };
  const textField = (k: (typeof fields)[number][0]) => (
    <label key={k}>
      {label(k)}
      {k.includes("biography") || k.includes("notes") ? (
        <textarea
          name={k}
          defaultValue={String(values[k] || "")}
          maxLength={20000}
          rows={4}
        />
      ) : (
        <input
          name={k}
          defaultValue={String(values[k] || "")}
          onChange={
            k === "first_name" ? (e) => setFirst(e.target.value) : undefined
          }
          maxLength={500}
        />
      )}
    </label>
  );
  async function attachPhoto(id: string, file: File, title: string) {
    const body = new FormData();
    body.set("file", file);
    body.set(
      "meta",
      JSON.stringify({
        table: "member_photos",
        member_id: id,
        title_en: title,
        title_ml: title,
        caption_en: "",
        caption_ml: "",
        category: "Portrait",
        visibility: "ALL_MEMBERS",
      }),
    );
    const up = await db.functions.invoke("upload-validate", { body });
    if (up.error || !up.data?.id) throw up.error || new Error("Upload failed");
    const set = await db
      .from("family_members")
      .update({ profile_photo_id: String(up.data.id) })
      .eq("id", id);
    if (set.error) throw set.error;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      out: MemberInput = {};
    for (const [key] of fields)
      out[key] = String(f.get(key) || "").trim() || null;
    for (const key of ["gender", "status", "visibility"] as const)
      out[key] = String(f.get(key));
    for (const key of [
      "is_root_ancestor",
      "hide_birth_date",
      "privacy_reviewed",
    ] as const)
      out[key] = f.has(key);
    for (const key of ["birth", "death"] as const) {
      const precision = String(f.get(key + "_date_precision") || "UNKNOWN"),
        value = String(f.get(key + "_date") || "");
      out[`${key}_date_precision`] = precision;
      out[`${key}_date`] = !value
        ? null
        : precision === "EXACT"
          ? value
          : precision === "MONTH"
            ? value + "-01"
            : value.padStart(4, "0") + "-01-01";
    }
    const title =
      [out.first_name, out.middle_name, out.last_name]
        .filter(Boolean)
        .join(" ") ||
      out.name_ml ||
      "";
    setPhotoFailed(false);
    w.mutate(async () => {
      // After a first save the record exists, so a retry must update it rather than insert a duplicate.
      const existing = person?.id || savedId;
      const q = existing
        ? db.from("family_members").update(out).eq("id", existing)
        : db.from("family_members").insert(out);
      const r = await read<{ id: string }>(q.select("id").single());
      if (!r) throw Error("Missing");
      setSavedId(r.id);
      if (photo) {
        try {
          await attachPhoto(r.id, photo, String(title));
          setPhoto(null);
        } catch {
          setPhotoFailed(true);
          return;
        }
      }
      (onSaved || ((id: string) => nav("/members/" + id)))(r.id);
    });
  }
  const sameName = dup.data?.filter((p) => p.id !== values.id) || [];
  return (
    <form className="family-form member-form" onSubmit={submit}>
      <section className="form-card">
        <h3>{t("Photograph", "ചിത്രം")}</h3>
        <PhotoField
          name={first || String(values.name_ml || "")}
          onChange={setPhoto}
          current={
            person?.profile_photo_id ? (
              <Avatar
                photoId={person.profile_photo_id}
                name={first}
                size={112}
              />
            ) : undefined
          }
        />
      </section>
      <section className="form-card">
        <h3>{t("Name", "പേര്")}</h3>
        <div className="family-grid">
          {nameFields.map((k) => textField(k as never))}
        </div>
        {sameName.length > 0 && (
          <aside className="dup-note">
            {t(
              "Someone with a similar name is already in the archive. Please check before adding:",
              "സമാനമായ പേരുള്ള ഒരാൾ ഇതിനകം ഉണ്ട്. ചേർക്കുന്നതിന് മുമ്പ് പരിശോധിക്കുക:",
            )}
            <ul>
              {sameName.map((p) => (
                <li key={p.id}>
                  <a href={"/members/" + p.id} target="_blank" rel="noreferrer">
                    {nameOf(p, ml)}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </section>
      <section className="form-card">
        <h3>{t("Family and parish", "കുടുംബവും ഇടവകയും")}</h3>
        <p className="form-hint">
          {t(
            "Baptismal name, house name (vittuperu) and parish help relatives recognise each other.",
            "മാമ്മോദീസാപ്പേര്, വീട്ടുപേര്, ഇടവക എന്നിവ ബന്ധുക്കളെ തിരിച്ചറിയാൻ സഹായിക്കും.",
          )}
        </p>
        <div className="family-grid">
          {faithFields.map((k) => textField(k as never))}
        </div>
      </section>
      <section className="form-card">
        <h3>{t("Life", "ജീവിതം")}</h3>
        <div className="family-grid">
          <label>
            {t("Record status", "രേഖയുടെ നില")}
            <select
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {statuses.map(([v, en, m]) => (
                <option value={v} key={v}>
                  {t(en, m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Gender", "ലിംഗഭേദം")}
            <select
              name="gender"
              defaultValue={String(values.gender || "UNKNOWN")}
            >
              {[
                ["UNKNOWN", "Unknown", "അജ്ഞാതം"],
                ["FEMALE", "Female", "സ്ത്രീ"],
                ["MALE", "Male", "പുരുഷൻ"],
                ["OTHER", "Other", "മറ്റുള്ളവ"],
              ].map(([v, en, m]) => (
                <option value={v} key={v}>
                  {t(en, m)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="family-grid">
          <DateField
            name="birth"
            label={t("Birth date", "ജനനത്തീയതി")}
            values={values}
          />
          {status !== "LIVING" && (
            <DateField
              name="death"
              label={t("Date of passing", "മരണത്തീയതി")}
              values={values}
            />
          )}
        </div>
      </section>
      <details className="form-card">
        <summary>
          {t(
            "Story, work and notes (optional)",
            "ജീവചരിത്രം, തൊഴിൽ, കുറിപ്പുകൾ (ഐച്ഛികം)",
          )}
        </summary>
        <div className="family-grid">
          {storyFields.map((k) => textField(k as never))}
        </div>
      </details>
      <details className="form-card">
        <summary>
          {t("Privacy and tree settings", "സ്വകാര്യതയും വൃക്ഷ ക്രമീകരണങ്ങളും")}
        </summary>
        <label>
          {t("Who can see this person", "ആർക്കു കാണാം")}
          <select
            name="visibility"
            defaultValue={String(values.visibility || "ALL_MEMBERS")}
          >
            <option value="ALL_MEMBERS">
              {t("Active members", "സജീവ അംഗങ്ങൾ")}
            </option>
            <option value="ADMINS_ONLY">
              {t("Administrators only", "അഡ്മിനുകൾ മാത്രം")}
            </option>
          </select>
        </label>
        {[
          [
            "is_root_ancestor",
            "Designate as a root ancestor",
            "മൂല പൂർവികനായി അടയാളപ്പെടുത്തുക",
          ],
          [
            "hide_birth_date",
            "Hide birth date from members",
            "ജനനത്തീയതി അംഗങ്ങളിൽ നിന്ന് മറയ്ക്കുക",
          ],
          [
            "privacy_reviewed",
            "Unknown-age privacy review complete",
            "പ്രായം വ്യക്തമല്ലാത്ത അംഗത്തിന്റെ സ്വകാര്യത പരിശോധിച്ചു",
          ],
        ].map(([key, en, m]) => (
          <label className="family-check" key={key}>
            <input
              type="checkbox"
              name={key}
              defaultChecked={Boolean(values[key as keyof MemberRow])}
            />
            {t(en, m)}
          </label>
        ))}
      </details>
      <div className="form-actions">
        <button className="primary" disabled={w.isPending}>
          {person
            ? t("Save changes", "മാറ്റങ്ങൾ സൂക്ഷിക്കുക")
            : t("Add to the family", "കുടുംബത്തിൽ ചേർക്കുക")}
        </button>
        <Feedback
          busy={w.isPending}
          error={w.isError}
          done={w.isSuccess && !photoFailed}
        />
      </div>
      {photoFailed && savedId && (
        <p role="alert">
          {t(
            "The member was saved, but the photo could not be uploaded. Choose it again and press save to retry, or ",
            "അംഗത്തെ സൂക്ഷിച്ചു, പക്ഷേ ചിത്രം അപ്‌ലോഡ് ചെയ്യാനായില്ല. ചിത്രം വീണ്ടും തിരഞ്ഞെടുത്ത് സൂക്ഷിക്കുക, അല്ലെങ്കിൽ ",
          )}
          <a href={"/members/" + savedId}>
            {t("open the profile.", "പ്രൊഫൈൽ തുറക്കുക.")}
          </a>
        </p>
      )}
    </form>
  );
}
export function PersonPicker({
  onPick,
  except,
}: {
  onPick: (p: Person) => void;
  except?: string;
}) {
  const { t, ml } = useWords(),
    [term, set] = useState(""),
    [chosen, choose] = useState("");
  const q = useQuery({
    queryKey: ["family", "search", term],
    queryFn: () => findPeople(term),
    enabled: term.trim().length > 0,
  });
  return (
    <div>
      <label>
        {t("Find an existing member", "നിലവിലുള്ള അംഗത്തെ കണ്ടെത്തുക")}
        <input
          type="search"
          value={term}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {term.trim() && (
        <div className="family-results">
          {q.isLoading
            ? t("Searching…", "തിരയുന്നു…")
            : q.isError
              ? t("Search unavailable", "തിരയാനായില്ല")
              : !q.data?.length
                ? t("No matching records", "രേഖകൾ കണ്ടെത്തിയില്ല")
                : q.data
                    .filter((p) => p.id !== except)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          choose(nameOf(p, ml));
                          set("");
                          onPick(p);
                        }}
                      >
                        {nameOf(p, ml)} {p.birth_date?.slice(0, 4)}
                      </button>
                    ))}
        </div>
      )}
      {chosen && (
        <span>
          {t("Selected", "തിരഞ്ഞെടുത്തു")} · {chosen}
        </span>
      )}
    </div>
  );
}
export function RelationshipForm({ id }: { id: string }) {
  const { t } = useWords(),
    [target, setTarget] = useState(""),
    [mode, setMode] = useState("existing"),
    [kind, setKind] = useState("PARENT"),
    w = useWriter();
  const check = useQuery({
    queryKey: ["family", "connection-check", id, target, kind],
    enabled: mode === "existing" && Boolean(target),
    queryFn: async () => {
      const parent = kind === "PARENT" ? target : id,
        child = kind === "PARENT" ? id : target;
      const existing = await edgesFor([id]);
      const duplicate = existing.some((r) =>
        kind === "SPOUSE"
          ? [r.spouse_a_id, r.spouse_b_id].includes(target) &&
            [r.spouse_a_id, r.spouse_b_id].includes(id)
          : r.parent_id === parent && r.child_id === child,
      );
      if (duplicate) return "duplicate";
      if (kind === "SPOUSE") return "ok";
      const ancestor = await read(
        db.rpc("get_ancestors", { member_id: parent }).eq("id", child).limit(1),
      );
      return ancestor?.length ? "cycle" : "ok";
    },
  });
  return (
    <details>
      <summary>{t("Add a family connection", "കുടുംബബന്ധം ചേർക്കുക")}</summary>
      <form
        className="family-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          w.mutate(async () => {
            await read(
              db.rpc("add_family_connection", {
                person_id: id,
                other_id: mode === "existing" ? target : undefined,
                new_first_name:
                  mode === "new" ? String(f.get("new_name") || "") : undefined,
                connection_kind: kind,
                parent_kind_value: String(f.get("parent_kind") || "UNKNOWN"),
              }),
            );
          });
        }}
      >
        <label>
          {t("Relationship to this person", "ഈ അംഗവുമായുള്ള ബന്ധം")}
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {[
              ["PARENT", "Parent", "രക്ഷിതാവ്"],
              ["CHILD", "Child", "മകൻ / മകൾ"],
              ["SPOUSE", "Spouse", "ജീവിതപങ്കാളി"],
            ].map(([v, en, m]) => (
              <option key={v} value={v}>
                {t(en, m)}
              </option>
            ))}
          </select>
        </label>
        {kind !== "SPOUSE" && (
          <label>
            {t("Parent relationship", "രക്ഷാകർതൃബന്ധം")}
            <select name="parent_kind">
              {[
                ["UNKNOWN", "Unknown", "അജ്ഞാതം"],
                ["BIOLOGICAL", "Biological", "ജൈവിക"],
                ["ADOPTIVE", "Adoptive", "ദത്തെടുക്കൽ"],
                ["STEP", "Step", "രണ്ടാനച്ഛൻ / രണ്ടാനമ്മ"],
              ].map(([v, en, m]) => (
                <option key={v} value={v}>
                  {t(en, m)}
                </option>
              ))}
            </select>
          </label>
        )}
        <PersonPicker
          except={id}
          onPick={(p) => {
            setTarget(p.id);
            setMode("existing");
          }}
        />
        <label>
          {t("Record to link", "ബന്ധിപ്പിക്കേണ്ട രേഖ")}
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="existing">
              {t("Selected existing person", "തിരഞ്ഞെടുത്ത അംഗം")}
            </option>
            <option value="new">
              {t("Create a separate new record", "പുതിയ രേഖ സൃഷ്ടിക്കുക")}
            </option>
          </select>
        </label>
        {mode === "new" && (
          <label>
            {t("Recorded name for new person", "പുതിയ അംഗത്തിന്റെ പേര്")}
            <input name="new_name" required maxLength={500} />
          </label>
        )}
        {mode === "existing" && target && check.data === "duplicate" && (
          <p role="alert">
            {t(
              "This relationship is already recorded.",
              "ഈ ബന്ധം നേരത്തേ രേഖപ്പെടുത്തിയിട്ടുണ്ട്.",
            )}
          </p>
        )}
        {mode === "existing" && target && check.data === "cycle" && (
          <p role="alert">
            {t(
              "This would make the person their own ancestor.",
              "ഈ ബന്ധം ചേർത്താൽ വ്യക്തി സ്വന്തം പൂർവികനാകും.",
            )}
          </p>
        )}
        {mode === "existing" && check.isError && (
          <button type="button" onClick={() => check.refetch()}>
            {t("Retry relationship check", "ബന്ധം വീണ്ടും പരിശോധിക്കുക")}
          </button>
        )}
        <button
          disabled={
            w.isPending ||
            (mode === "existing" && (!target || check.data !== "ok"))
          }
        >
          {t("Save connection", "ബന്ധം സൂക്ഷിക്കുക")}
        </button>
        <Feedback busy={w.isPending} error={w.isError} done={w.isSuccess} />
      </form>
    </details>
  );
}
export function Exchange() {
  const { t, ml } = useWords(),
    [batch, setBatch] = useState<Batch | null>(null),
    [error, setErr] = useState(false),
    [result, setResult] = useState(""),
    w = useWriter();
  async function exportFile() {
    const data = archiveExport.parse(
      await read(db.rpc("export_family_archive")),
    );
    const file = new Blob(
      [
        exportGedcom(
          data.family_members.filter((p: Person) => !p.deleted_at),
          data.relationships,
        ),
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = "family-archive.ged";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <details>
      <summary>
        {t("Import and export records", "രേഖകൾ ഇറക്കുമതിയും കയറ്റുമതിയും")}
      </summary>
      <div className="family-form">
        <label>
          {t("Preview CSV or GEDCOM 5.5.1", "CSV / GEDCOM 5.5.1 പരിശോധിക്കുക")}
          <input
            type="file"
            accept=".csv,.ged,.gedcom"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              setBatch(null);
              setErr(false);
              setResult("");
              if (!file) return;
              try {
                if (file.size > 5 * 1048576) throw Error();
                setBatch(
                  parseBatch(
                    await file.text(),
                    /\.ged(com)?$/i.test(file.name),
                  ),
                );
              } catch {
                setErr(true);
              }
            }}
          />
        </label>
        <small>
          {t(
            "CSV headers may include first_name, last_name, name_ml, status, birth_date, death_date and date precisions. Up to 2,000 people per import.",
            "CSV തലക്കെട്ടുകൾ: first_name, last_name, name_ml, status, birth_date, death_date, തീയതി കൃത്യത. പരമാവധി 2,000 പേർ.",
          )}
        </small>
        {error && (
          <p role="alert">
            {t(
              "Invalid or unsupported input. Check the format and dates.",
              "ഫയലും തീയതികളും പരിശോധിക്കുക.",
            )}
          </p>
        )}
        {batch && (
          <>
            <p>
              {batch.people.length} {t("people", "അംഗങ്ങൾ")} ·{" "}
              {batch.relationships.length} {t("relationships", "ബന്ധങ്ങൾ")}
            </p>
            <ol>
              {batch.people.slice(0, 12).map((p) => (
                <li key={p.ref}>{nameOf({ ...p, id: p.ref }, ml)}</li>
              ))}
            </ol>
            {batch.warnings.length > 0 && (
              <p>
                {t("Unmapped fields will be omitted", "ഒഴിവാക്കുന്ന ഫീൽഡുകൾ")} ·{" "}
                {batch.warnings.join(", ")}
              </p>
            )}
            <p>
              {t(
                "Possible duplicates and their links are skipped for manual review. Existing records keep their values.",
                "സമാന അംഗങ്ങളെയും അവരുടെ ബന്ധങ്ങളെയും പ്രത്യേകം പരിശോധിക്കാനായി ഒഴിവാക്കും.",
              )}
            </p>
            <button
              disabled={w.isPending}
              onClick={() =>
                w.mutate(async () => {
                  const r = importResult.parse(
                    await read(db.rpc("import_genealogy", { batch })),
                  );
                  setResult(
                    t("Added", "ചേർത്തു") +
                      " " +
                      r.inserted +
                      " · " +
                      t("Skipped", "ഒഴിവാക്കി") +
                      " " +
                      r.skipped,
                  );
                  setBatch(null);
                })
              }
            >
              {t("Confirm import", "ഇറക്കുമതി സ്ഥിരീകരിക്കുക")}
            </button>
          </>
        )}
        <button disabled={w.isPending} onClick={() => w.mutate(exportFile)}>
          {t("Download GEDCOM", "GEDCOM ഡൗൺലോഡ് ചെയ്യുക")}
        </button>
        <Feedback busy={w.isPending} error={w.isError} />
        <p role="status">{result}</p>
      </div>
    </details>
  );
}

export function MemberAssignments({ id }: { id: string }) {
  const { t, ml } = useWords(),
    w = useWriter();
  const q = useQuery({
    queryKey: ["family", "assignment-options", id],
    queryFn: async () => {
      const [branches, addresses] = await Promise.all([
        read(
          db
            .from("family_branches")
            .select("id,title_en,title_ml")
            .order("title_en"),
        ),
        read(
          db
            .from("family_addresses")
            .select("id,house_name,address_line")
            .order("house_name"),
        ),
      ]);
      return { branches: branches || [], addresses: addresses || [] };
    },
  });
  return (
    <details>
      <summary>
        {t("Branch roots and address history", "ശാഖകളും മേൽവിലാസ ചരിത്രവും")}
      </summary>
      {q.isPending ? (
        <p>{t("Loading choices…", "വിവരങ്ങൾ ലഭ്യമാക്കുന്നു…")}</p>
      ) : q.isError ? (
        <p role="alert">
          {t("Unable to load choices.", "വിവരങ്ങൾ ലഭ്യമല്ല.")}{" "}
          <button onClick={() => q.refetch()}>
            {t("Retry", "വീണ്ടും ശ്രമിക്കുക")}
          </button>
        </p>
      ) : (
        <>
          <form
            className="family-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              w.mutate(async () => {
                await read(
                  db.from("branch_members").insert({
                    branch_id: String(f.get("branch_id") || ""),
                    member_id: id,
                  }),
                );
              });
            }}
          >
            <label>
              {t(
                "Set this person as an additional root of a branch",
                "ഈ വ്യക്തിയെ ശാഖയിലെ അധിക മൂല പൂർവികനാക്കുക",
              )}
              <select name="branch_id" required defaultValue="">
                <option value="">
                  {t("Choose a branch", "ശാഖ തിരഞ്ഞെടുക്കുക")}
                </option>
                {q.data.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {ml ? b.title_ml || b.title_en : b.title_en || b.title_ml}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {t(
                "Recorded descendants will belong to that branch.",
                "രേഖപ്പെടുത്തിയ പിൻതലമുറ ആ ശാഖയിൽ ഉൾപ്പെടും.",
              )}
            </small>
            <button disabled={!q.data.branches.length || w.isPending}>
              {t("Add branch root", "ശാഖാമൂലം ചേർക്കുക")}
            </button>
          </form>
          <form
            className="family-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              w.mutate(async () => {
                await read(
                  db.from("member_addresses").insert({
                    member_id: id,
                    address_id: String(f.get("address_id") || ""),
                    start_date: String(f.get("start_date") || "") || null,
                    end_date: String(f.get("end_date") || "") || null,
                  }),
                );
              });
            }}
          >
            <label>
              {t("Recorded family address", "രേഖപ്പെടുത്തിയ കുടുംബ വിലാസം")}
              <select name="address_id" required defaultValue="">
                <option value="">
                  {t("Choose an address", "വിലാസം തിരഞ്ഞെടുക്കുക")}
                </option>
                {q.data.addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {[a.house_name, a.address_line]
                      .filter(Boolean)
                      .join(" · ") || t("Untitled address", "പേരില്ലാത്ത വിലാസം")}
                  </option>
                ))}
              </select>
            </label>
            <div className="family-grid">
              <label>
                {t("From date, if known", "ആരംഭ തീയതി, അറിയാമെങ്കിൽ")}
                <input name="start_date" type="date" />
              </label>
              <label>
                {t("Until date, if known", "അവസാന തീയതി, അറിയാമെങ്കിൽ")}
                <input name="end_date" type="date" />
              </label>
            </div>
            <button disabled={!q.data.addresses.length || w.isPending}>
              {t("Link address", "വിലാസം ബന്ധിപ്പിക്കുക")}
            </button>
          </form>
        </>
      )}
      <Feedback busy={w.isPending} error={w.isError} done={w.isSuccess} />
    </details>
  );
}
