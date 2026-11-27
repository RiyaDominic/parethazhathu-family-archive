import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import DOMPurify from "dompurify";
import { db } from "../db";
import { useTranslation } from "react-i18next";

type RecordData = Record<string, unknown>;
const options = {
  family_events: [
    "title_en",
    "title_ml",
    "description_en",
    "description_ml",
    "event_date",
    "event_date_precision",
    "member_id",
    "photo_id",
    "visibility",
  ],
  member_addresses: ["member_id", "start_date", "end_date"],
  family_history: [
    "section",
    "title_en",
    "title_ml",
    "description_en",
    "description_ml",
    "content_en",
    "content_ml",
  ],
  family_addresses: [
    "house_name",
    "title_en",
    "title_ml",
    "address_line",
    "district",
    "state",
    "country",
    "postal_code",
    "latitude",
    "longitude",
    "description_en",
    "description_ml",
    "photo_id",
    "visibility",
  ],
  family_branches: [
    "title_en",
    "title_ml",
    "description_en",
    "description_ml",
    "root_member_id",
    "color",
  ],
  family_gallery: [
    "title_en",
    "title_ml",
    "caption_en",
    "caption_ml",
    "description_en",
    "description_ml",
    "category",
    "tagged_member_ids",
    "taken_date",
    "taken_date_precision",
    "visibility",
  ],
  family_documents: [
    "title_en",
    "title_ml",
    "caption_en",
    "caption_ml",
    "description_en",
    "description_ml",
    "category",
    "member_id",
    "taken_date",
    "taken_date_precision",
    "visibility",
  ],
} as const;
const labels: Record<string, string> = {
  event_date: "content.eventDate",
  event_date_precision: "content.datePrecision",
  start_date: "content.fromDate",
  end_date: "content.untilDate",
  section: "content.section",
  title_en: "content.englishTitle",
  title_ml: "content.malayalamTitle",
  description_en: "content.englishDescription",
  description_ml: "content.malayalamDescription",
  content_en: "content.englishHistory",
  content_ml: "content.malayalamHistory",
  house_name: "content.houseName",
  address_line: "content.address",
  district: "content.district",
  state: "content.state",
  country: "content.country",
  postal_code: "content.postalCode",
  latitude: "content.latitude",
  longitude: "content.longitude",
  photo_id: "content.photograph",
  root_member_id: "content.rootAncestor",
  color: "content.branchColour",
  visibility: "content.visibility",
  caption_en: "content.englishCaption",
  caption_ml: "content.malayalamCaption",
  category: "content.category",
  tagged_member_ids: "content.peopleInPhotograph",
  member_id: "content.linkedPerson",
  taken_date: "content.date",
  taken_date_precision: "content.datePrecision",
};
const precision = [
  ["UNKNOWN", "content.unknown"],
  ["EXACT", "content.exact"],
  ["MONTH", "content.month"],
  ["YEAR", "content.year"],
  ["CIRCA", "content.circa"],
];
const collections = {
  event_date_precision: precision,
  section: [
    ["Origin", "content.origin"],
    ["Oldest ancestors", "content.oldestAncestors"],
    ["Timeline", "content.timeline"],
    ["Branches", "content.branches"],
    ["Milestones", "content.milestones"],
    ["Stories", "content.stories"],
    ["Traditions", "content.traditions"],
  ],
  visibility: [
    ["ALL_MEMBERS", "content.allMembers"],
    ["ADMINS_ONLY", "content.adminsOnly"],
  ],
  taken_date_precision: precision,
  category: [
    ["Complete family", "content.completeFamily"],
    ["Historical", "content.historical"],
    ["Ancestors", "content.ancestors"],
    ["Reunions", "content.reunions2"],
    ["Weddings", "content.weddings2"],
    ["Celebrations", "content.celebrations2"],
    ["Other", "content.other"],
  ],
};
function RichText({
  label,
  name,
  initial,
}: {
  label: string;
  name: string;
  initial: string;
}) {
  const { t: tr } = useTranslation();
  const [html, setHtml] = useState(initial),
    editor = useEditor({
      extensions: [StarterKit],
      content: DOMPurify.sanitize(initial),
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-label": label,
          "aria-multiline": "true",
        },
      },
      onUpdate: ({ editor }) => setHtml(editor.getHTML()),
    });
  return (
    <div>
      <strong>{label}</strong>
      <div className="archiveControls">
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          {tr("content.bold")}
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          {tr("content.list")}
        </button>
      </div>
      <EditorContent editor={editor} />
      <input type="hidden" name={name} value={html} />
    </div>
  );
}
export default function EditRecord({
  table,
  row,
  after,
  linked,
  buttonLabel,
}: {
  table: keyof typeof options;
  row?: RecordData;
  linked?: Record<string, string>;
  buttonLabel?: string;
  after: () => void;
}) {
  const { i18n, t: tr } = useTranslation(),
    ml = i18n.language.startsWith("ml");
  const [ready, setReady] = useState(false),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [members, setMembers] = useState<
      {
        id: string;
        first_name: string | null;
        name_ml: string | null;
        last_name: string | null;
      }[]
    >([]),
    [photos, setPhotos] = useState<
      { id: string; title_en: string | null; title_ml: string | null }[]
    >([]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setReady(false);
    async function lookups() {
      if (
        [
          "family_branches",
          "family_gallery",
          "family_documents",
          "family_events",
          "member_addresses",
        ].includes(table)
      ) {
        const people: typeof members = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await db
            .from("member_directory")
            .select("id,first_name,last_name,name_ml")
            .order("first_name")
            .order("id")
            .range(offset, offset + 499);
          if (error) throw error;
          people.push(...(data || []));
          if (!data || data.length < 500) break;
        }
        if (alive) setMembers(people);
      }
      if (table === "family_addresses" || table === "family_events") {
        const { data, error } = await db
          .from("family_gallery")
          .select("id,title_en,title_ml")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(500);
        if (error) throw error;
        if (alive) setPhotos(data || []);
      }
    }
    void lookups()
      .then(() => {
        if (alive) setReady(true);
      })
      .catch(() => {
        if (alive) setMessage(tr("content.selectionOptionsCouldNotBeLoaded"));
      });
    return () => {
      alive = false;
    };
  }, [open, table, ml]);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget),
      values: RecordData = { ...linked };
    setBusy(true);
    setMessage("");
    try {
      for (const key of options[table]) {
        const raw = String(data.get(key) || "").trim();
        if (key === "tagged_member_ids")
          values[key] = data.getAll(key).map(String);
        else if (key.startsWith("content_"))
          values[key] = DOMPurify.sanitize(raw, {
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
          });
        else values[key] = raw || null;
      }
      const result = row
        ? await db.from(table).update(values).eq("id", String(row.id))
        : await db.from(table).insert(values);
      if (result.error) throw result.error;
      setOpen(false);
      setMessage(tr("content.saved"));
      after();
    } catch {
      setMessage(tr("content.couldNotSaveCheckTheFieldsAndTryAgain"));
    } finally {
      setBusy(false);
    }
  };
  const label =
    buttonLabel || (row ? tr("content.edit") : tr("content.addRecord"));
  return (
    <div className="archiveEdit">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? tr("content.cancel") : label}
      </button>
      {open && !ready && (
        <p role="status">{tr("content.loadingRecordOptions")}</p>
      )}
      {open && ready && (
        <form className="archiveForm" onSubmit={save}>
          {options[table].map((key) => {
            const title = tr(labels[key]),
              value = String(row?.[key] || "");
            if (key.startsWith("content_"))
              return (
                <RichText key={key} label={title} name={key} initial={value} />
              );
            let element;
            if (key in collections)
              element = (
                <select name={key} defaultValue={value || undefined}>
                  {collections[key as keyof typeof collections].map(
                    ([v, m]) => (
                      <option key={v} value={v}>
                        {tr(m)}
                      </option>
                    ),
                  )}
                </select>
              );
            else if (
              [
                "member_id",
                "root_member_id",
                "photo_id",
                "tagged_member_ids",
              ].includes(key)
            ) {
              const ids =
                key === "photo_id"
                  ? photos.map((p) => [
                      p.id,
                      (ml ? p.title_ml : p.title_en) || p.title_en || p.id,
                    ])
                  : members.map((p) => [
                      p.id,
                      (ml ? p.name_ml : "") ||
                        [p.first_name, p.last_name].filter(Boolean).join(" ") ||
                        p.id,
                    ]);
              element = (
                <select
                  name={key}
                  multiple={key === "tagged_member_ids"}
                  defaultValue={
                    key === "tagged_member_ids"
                      ? (row?.[key] as string[]) || []
                      : value
                  }
                >
                  {key !== "tagged_member_ids" && (
                    <option value="">{tr("content.select")}</option>
                  )}
                  {ids.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              );
            } else if (
              key.startsWith("description_") ||
              key.startsWith("caption_")
            )
              element = <textarea name={key} defaultValue={value} rows={3} />;
            else
              element = (
                <input
                  name={key}
                  defaultValue={value || (key === "color" ? "#173d35" : "")}
                  type={
                    key === "color"
                      ? "color"
                      : key.endsWith("_date")
                        ? "date"
                        : ["latitude", "longitude"].includes(key)
                          ? "number"
                          : "text"
                  }
                  step="any"
                />
              );
            return (
              <label key={key}>
                {title}
                {element}
              </label>
            );
          })}
          <button disabled={busy}>{tr("content.save")}</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
