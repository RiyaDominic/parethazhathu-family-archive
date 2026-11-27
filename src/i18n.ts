import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./i18n/en.json";
import ml from "./i18n/ml.json";
const stored = localStorage.getItem("archive-language");
const lang =
  stored === "ml" || (!stored && navigator.language.startsWith("ml"))
    ? "ml"
    : "en";
i18n
  .use(initReactI18next)
  .init({
    lng: lang,
    fallbackLng: "en",
    resources: { en: { translation: en }, ml: { translation: ml } },
    interpolation: { escapeValue: false },
  });
document.documentElement.lang = lang;
i18n.on("languageChanged", (value) => {
  document.documentElement.lang = value;
  localStorage.setItem("archive-language", value);
});
export default i18n;
