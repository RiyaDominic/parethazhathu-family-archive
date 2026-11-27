import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { db } from "../db";

export function ArchiveContact() {
  const { t: tr } = useTranslation();
  const contact = useQuery({
    queryKey: ["archive", "contact-email"],
    queryFn: async () => {
      const { data, error } = await db
        .from("family_settings")
        .select("contact_email")
        .maybeSingle();
      if (error) throw error;
      return data?.contact_email?.trim() || null;
    },
  });

  if (contact.isError)
    return (
      <button onClick={() => contact.refetch()}>
        {tr("content.reloadAdministratorContact")}
      </button>
    );
  if (!contact.data || !/^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(contact.data))
    return null;
  return (
    <a href={"mailto:" + contact.data}>{tr("content.contactAdministrator")}</a>
  );
}
