import { useTheme } from "../hooks/useTheme";
import { useI18n } from "../i18n/I18n";

export function AboutBrand() {
  const { t } = useI18n();
  const theme = useTheme();
  const light = theme === "light";
  return (
    <section
      className="about-story section-pad"
      id="sobre"
      aria-labelledby="about-title"
    >
      <div className="about-brand-panel">
        <picture className="about-official-logo">
          <img
            src={
              light
                ? "/images/brand/official-colour-dark-text.png"
                : "/images/brand/official-colour-light-text-matched.svg"
            }
            width="2406"
            height="1576"
            alt="ConcretDesign — Revestimentos decorativos"
            loading="lazy"
          />
        </picture>
      </div>
      <div className="about-story-copy">
        <p className="eyebrow">{t("nav.about")}</p>
        <h2 id="about-title">{t("about.title")}</h2>
        <p>{t("about.text")}</p>
        <p>{t("about.team")}</p>
        <p>{t("about.partners")}</p>
        <a className="text-link about-invitation" href="/#contactos">
          {t("about.invitation")}
        </a>
      </div>
    </section>
  );
}
