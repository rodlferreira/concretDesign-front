import { useEffect, useRef, useState } from "react";
import { Cookie } from "lucide-react";
import { useI18n } from "../i18n/I18n";
import { readConsent, saveConsent } from "../lib/consent";

export function CookieNotice() {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(() => !readConsent());
  const [newsletter, setNewsletter] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "saving" | "success" | "error" | "email"
  >("idle");
  const emailRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const show = () => {
      setOpen(true);
      setStatus("idle");
      setNewsletter(false);
      setEmail("");
    };
    window.addEventListener("concret:open-consent", show);
    return () => window.removeEventListener("concret:open-consent", show);
  }, []);

  async function choose(preferences: boolean) {
    if (status === "saving") return;
    if (newsletter && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setStatus("email");
      emailRef.current?.focus();
      return;
    }
    saveConsent(preferences);
    if (!newsletter) {
      setOpen(false);
      return;
    }
    setStatus("saving");
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), consent: true, locale }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error("newsletter_failed");
      setStatus("success");
    } catch {
      setStatus("error");
    }
  }

  if (!open) return null;
  return (
    <section
      className="cookie-notice"
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-notice-title"
      aria-describedby="cookie-notice-description"
    >
      <header>
        <Cookie size={25} strokeWidth={1.4} aria-hidden="true" />
        <h2 id="cookie-notice-title">{t("consent.title")}</h2>
      </header>
      <p id="cookie-notice-description">{t("consent.text")}</p>
      <a className="cookie-privacy-link" href="/privacy">
        {t("consent.privacy")}
      </a>
      {status !== "success" && (
        <div className="cookie-newsletter">
          <label className="cookie-newsletter-choice">
            <input
              type="checkbox"
              checked={newsletter}
              onChange={(event) => {
                setNewsletter(event.target.checked);
                setStatus("idle");
              }}
            />
            <span>{t("consent.newsletter")}</span>
          </label>
          <p>{t("consent.newsletterNote")}</p>
          {newsletter && (
            <label className="cookie-email-label" htmlFor="newsletter-email">
              {t("consent.email")}
              <input
                id="newsletter-email"
                ref={emailRef}
                type="email"
                autoComplete="email"
                value={email}
                maxLength={254}
                aria-invalid={status === "email"}
                aria-describedby={
                  status === "email" ? "newsletter-email-error" : undefined
                }
                onChange={(event) => {
                  setEmail(event.target.value);
                  setStatus("idle");
                }}
              />
              {status === "email" && (
                <span id="newsletter-email-error">
                  {t("consent.emailError")}
                </span>
              )}
            </label>
          )}
        </div>
      )}
      <div role="status" className="cookie-status">
        {status === "error"
          ? t("consent.newsletterError")
          : status === "success"
            ? t("consent.newsletterSuccess")
            : ""}
      </div>
      <div className="cookie-actions">
        {status === "success" ? (
          <button
            className="button"
            type="button"
            onClick={() => setOpen(false)}
          >
            {t("consent.close")}
          </button>
        ) : (
          <>
            <button
              className="button outline"
              type="button"
              disabled={status === "saving"}
              onClick={() => void choose(false)}
            >
              {t(status === "saving" ? "consent.saving" : "consent.essential")}
            </button>
            <button
              className="button"
              type="button"
              disabled={status === "saving"}
              onClick={() => void choose(true)}
            >
              {t(status === "saving" ? "consent.saving" : "consent.accept")}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
