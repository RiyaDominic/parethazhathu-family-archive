import { useTranslation } from "react-i18next";
import { useState } from "react";
import { db } from "./db";
export function Language({ user }: { user?: string }) {
  const { i18n, t } = useTranslation();
  const [error, setError] = useState(false);
  async function choose(v: string) {
    setError(false);
    if (user) {
      const result = await db.rpc("set_preferred_language", {
        language_code: v,
      });
      if (result.error) {
        setError(true);
        return;
      }
    }
    await i18n.changeLanguage(v);
  }
  return (
    <span className="languages">
      <button
        lang="en"
        aria-pressed={i18n.language === "en"}
        onClick={() => void choose("en")}
      >
        English
      </button>
      <i aria-hidden>/</i>
      <button
        lang="ml"
        aria-pressed={i18n.language === "ml"}
        onClick={() => void choose("ml")}
      >
        മലയാളം
      </button>
      {error && <small role="alert">{t("common.error")}</small>}
    </span>
  );
}
export function Flourish() {
  return (
    <svg
      className="flourish"
      aria-hidden="true"
      viewBox="0 0 64 56"
      fill="currentColor"
    >
      <path d="M32 3Q44 13 32 24Q20 13 32 3M11 23Q25 19 30 36Q17 36 11 23M53 23Q39 19 34 36Q47 36 53 23M4 36Q18 31 30 43Q15 47 4 36M60 36Q46 31 34 43Q49 47 60 36M32 25Q40 35 32 46Q24 35 32 25" />
    </svg>
  );
}
export function TextSize() {
  const { t } = useTranslation();
  function adjust(delta: number) {
    const size = Math.max(
      16,
      Math.min(24, Number(localStorage.getItem("archive-text") || 16) + delta),
    );
    document.documentElement.style.fontSize = size + "px";
    localStorage.setItem("archive-text", String(size));
  }
  return (
    <span className="sizes">
      <button onClick={() => adjust(-2)} aria-label={t("auth.smaller")}>
        A−
      </button>
      <button onClick={() => adjust(2)} aria-label={t("auth.larger")}>
        A+
      </button>
    </span>
  );
}
