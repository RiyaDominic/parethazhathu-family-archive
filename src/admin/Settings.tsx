import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { db } from "../db";
import { useCopy } from "./copy";
import { useAction } from "./workflows";
import Privacy from "./Privacy";

type SettingsRecord = {
  id: string;
  updated_at: string;
  name_en: string;
  name_ml: string;
  motto_en: string | null;
  motto_ml: string | null;
  contact_email: string | null;
  sender_email: string | null;
  default_language: string;
  feb29_rule: string;
  hide_living_birth_dates: boolean;
  hero_photo_id: string | null;
};
export default function Settings() {
  const t = useCopy();
  const result = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const r = await db
        .from("family_settings")
        .select(
          "id,updated_at,name_en,name_ml,motto_en,motto_ml,contact_email,sender_email,default_language,feb29_rule,hide_living_birth_dates,hero_photo_id",
        )
        .single();
      if (r.error) throw r.error;
      return r.data as SettingsRecord;
    },
  });
  if (result.isPending) return <p role="status">{t("loadingSettings")}</p>;
  if (result.isError)
    return (
      <p role="alert">
        {t("unableToLoadTheSettings")}{" "}
        <button onClick={() => void result.refetch()}>{t("retry")}</button>
      </p>
    );
  return <><SettingsForm key={result.data.id} initial={result.data} /><Privacy /></>;
}
function SettingsForm({ initial }: { initial: SettingsRecord }) {
  const t = useCopy(),
    action = useAction();
  const [draft, setDraft] = useState(initial);
  const photos = useQuery({
    queryKey: ["admin-gallery-choices"],
    queryFn: async () => {
      const all: {
        id: string;
        caption_en: string | null;
        caption_ml: string | null;
      }[] = [];
      let offset = 0;
      while (true) {
        const r = await db
          .from("family_gallery")
          .select("id,caption_en,caption_ml")
          .is("deleted_at", null)
          .eq("visibility", "ALL_MEMBERS")
          .order("id")
          .range(offset, offset + 99);
        if (r.error) throw r.error;
        all.push(...r.data);
        if (r.data.length < 100) break;
        offset += 100;
      }
      return all;
    },
  });
  const inputs = [
    ["name_en", t("familyNameInEnglish")],
    ["name_ml", t("familyNameInMalayalam")],
    ["motto_en", t("familyMottoInEnglish")],
    ["motto_ml", t("familyMottoInMalayalam")],
    ["contact_email", t("administratorContactEmail")],
    ["sender_email", t("verifiedSenderEmail")],
  ] as const;
  return (
    <form
      className="admin-settings"
      onSubmit={(e) => {
        e.preventDefault();
        void action.run(async () => {
          const { id, updated_at, ...values } = draft;
          const r = await db
            .from("family_settings")
            .update({
              ...values,
              sender_email: values.sender_email || null,
              contact_email: values.contact_email || null,
            })
            .eq("id", id)
            .eq("updated_at", updated_at)
            .select("updated_at")
            .single();
          if (r.error) throw r.error;
          setDraft({ ...draft, updated_at: r.data.updated_at });
        });
      }}
    >
      <div className="admin-input-grid">
        {inputs.map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type={key.endsWith("email") ? "email" : "text"}
              required={key.startsWith("name")}
              maxLength={255}
              value={draft[key] ?? ""}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ))}
        <label>
          {t("homePhotograph")}
          <select
            value={draft.hero_photo_id ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, hero_photo_id: e.target.value || null })
            }
          >
            <option value="">{t("noPhotographSelected")}</option>
            {photos.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {t(
                  p.caption_en || p.caption_ml || p.id,
                  p.caption_ml || p.caption_en || p.id,
                )}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("defaultLanguage")}
          <select
            value={draft.default_language}
            onChange={(e) =>
              setDraft({ ...draft, default_language: e.target.value })
            }
          >
            <option value="en">English</option>
            <option value="ml">മലയാളം</option>
          </select>
        </label>
        <label>
          {t("february29InACommonYear")}
          <select
            value={draft.feb29_rule}
            onChange={(e) => setDraft({ ...draft, feb29_rule: e.target.value })}
          >
            <option value="FEB28">{t("february28")}</option>
            <option value="MAR01">{t("march1")}</option>
          </select>
        </label>
      </div>
      {photos.isError && (
        <p role="alert">{t("galleryPhotographsCouldNotBeLoaded")}</p>
      )}
      <label className="admin-check">
        <input
          type="checkbox"
          checked={draft.hide_living_birth_dates}
          onChange={(e) =>
            setDraft({ ...draft, hide_living_birth_dates: e.target.checked })
          }
        />
        {t("hideLivingMembersBirthDatesFromMembers")}
      </label>
      <button className="admin-primary" disabled={action.busy}>
        {t("saveSettings")}
      </button>
      {action.feedback}
    </form>
  );
}
