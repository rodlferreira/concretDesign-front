import { ArrowRight, FileDown, Mail } from "lucide-react";
import { useI18n } from "../i18n/I18n";
import { TrainingSection } from "./TrainingSection";
import { generalEmail, brochureUrl, whatsappUrl } from "../lib/config";

export function Contact() {
  const { t } = useI18n();
  return (
    <section className="contact section-pad" id="contactos">
      <div className="contact-form">
        <p className="eyebrow">{t("quote")}</p>
        <h2>{t("contact.title")}</h2>
        <p>{t("contact.text")}</p>
        <a className="button" href="/orcamento">
          {t("quote")}
          <ArrowRight size={18} />
        </a>
      </div>
      <TrainingSection />
    </section>
  );
}

export function BrochureSection() {
  const { t } = useI18n();
  return (
    <section
      className="brochure-section section-pad"
      aria-label={t("brochure.title")}
    >
      <div className="contact-portfolio">
        <div className="brochure-heading">
          <a
            className="contact-whatsapp-qr"
            href={whatsappUrl}
            aria-label={t("contact.whatsapp.open")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src="/images/whatsapp-qr-transparent.svg"
              width="224"
              height="224"
              alt="QR — WhatsApp ConcretDesign"
            />
          </a>
          <div>
            <p className="eyebrow">{t("nav.portfolio")}</p>
            <h2>{t("brochure.title")}</h2>
          </div>
        </div>
        <div className="brochure-details">
          <p>{t("brochure.text")}</p>
          <a className="text-link" href="/portfolio">
            {t("portfolio.all")}
            <ArrowRight size={18} />
          </a>
          {brochureUrl ? (
            <a
              className="text-link"
              href={brochureUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("brochure.download")}
              <FileDown size={18} />
            </a>
          ) : (
            <p className="muted">{t("brochure.pending")}</p>
          )}
          <a className="contact-email" href={`mailto:${generalEmail}`}>
            <Mail size={17} />
            {generalEmail}
          </a>
        </div>
      </div>
    </section>
  );
}
