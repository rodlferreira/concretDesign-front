import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Check,
  Mail,
  Pencil,
  Upload,
  X,
} from "lucide-react";
import { useI18n, type Key } from "../i18n/I18n";
import { generalEmail } from "../lib/config";
import {
  careerEmail,
  careerOptions,
  careerRows,
  emptyCareerValues,
  todayInPortugal,
  validateCareer,
  validateCv,
  type CareerErrors,
  type CareerValues,
} from "../lib/careers";
import { createCareerEmailFile } from "../lib/careerEmailFile";

export function CareersPage() {
  const { t, locale } = useI18n();
  const [values, setValues] = useState<CareerValues>(emptyCareerValues);
  const [errors, setErrors] = useState<CareerErrors>({});
  const [review, setReview] = useState(false);
  const [cv, setCv] = useState<File | null>(null);
  const [cvError, setCvError] = useState<Key | null>(null);
  const [emailStatus, setEmailStatus] = useState<
    "idle" | "preparing" | "ready" | "error"
  >("idle");
  const fileRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) reviewRef.current?.focus();
  }, [review]);

  function change<K extends keyof CareerValues>(
    key: K,
    value: CareerValues[K],
  ) {
    setEmailStatus("idle");
    setValues((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: CareerErrors = {
      ...validateCareer(values),
      ...(cvError ? { cv: cvError } : {}),
    };
    setErrors(next);
    if (Object.keys(next).length)
      requestAnimationFrame(() => errorRef.current?.focus());
    else setReview(true);
  }

  function errorFor(name: keyof CareerValues | "cv") {
    return errors[name] ? (
      <span className="careers-field-error" id={`career-error-${name}`}>
        {t(errors[name]!)}
      </span>
    ) : null;
  }

  function chooseCv(file: File | null) {
    const error = file ? validateCv(file) : undefined;
    setCvError(error || null);
    setCv(error ? null : file);
    setEmailStatus("idle");
    setErrors((previous) => {
      const next = { ...previous };
      if (error) next.cv = error;
      else delete next.cv;
      return next;
    });
    if ((!file || error) && fileRef.current) fileRef.current.value = "";
  }

  async function downloadEmail() {
    if (!cv || emailStatus === "preparing") return;
    setEmailStatus("preparing");
    try {
      const blob = await createCareerEmailFile(
        values,
        t,
        locale,
        generalEmail,
        cv,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "candidatura-concretdesign.eml";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setEmailStatus("ready");
    } catch {
      setEmailStatus("error");
    }
  }

  const cvDescription = cv
    ? `${cv.name} · ${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(cv.size / 1024 / 1024)} MB`
    : t("careers.noCv");

  const basicFields = [
    { name: "name", type: "text", auto: "name", max: 100 },
    { name: "nif", type: "text", auto: "off", max: 9 },
    { name: "email", type: "email", auto: "email", max: 254 },
    { name: "phone", type: "tel", auto: "tel", max: 30 },
    { name: "birthDate", type: "date", auto: "bday", max: undefined },
    { name: "location", type: "text", auto: "address-level2", max: 150 },
  ] as const;

  function selectField(
    name: "role" | "experience" | "availability" | "travel" | "driving",
  ) {
    const required = name === "role";
    return (
      <label className="careers-field" key={name} htmlFor={`career-${name}`}>
        <span>
          {t(`careers.field.${name}` as Key)}{" "}
          {required ? "*" : <small>{t("careers.optional")}</small>}
        </span>
        <select
          id={`career-${name}`}
          name={name}
          value={values[name]}
          onChange={(event) => change(name, event.target.value)}
          required={required}
          aria-invalid={Boolean(errors[name])}
          aria-describedby={errors[name] ? `career-error-${name}` : undefined}
        >
          <option value="">{t("careers.select")}</option>
          {careerOptions[name].map((value) => (
            <option key={value} value={value}>
              {t(`careers.${name}.${value}` as Key)}
            </option>
          ))}
        </select>
        {errorFor(name)}
      </label>
    );
  }

  return (
    <section
      className="careers-page section-pad"
      aria-labelledby="careers-title"
      lang={locale}
    >
      <a className="careers-back" href="/#formacoes">
        <ArrowLeft size={17} aria-hidden="true" />
        {t("careers.back")}
      </a>
      <header className="careers-heading">
        <p className="eyebrow">ConcretDesign · {t("careers.eyebrow")}</p>
        <h1 id="careers-title">{t("careers.title")}</h1>
        <p>{t("careers.intro")}</p>
      </header>
      <div className="careers-layout">
        <aside className="careers-aside" aria-labelledby="careers-aside-title">
          <BriefcaseBusiness size={30} strokeWidth={1.3} aria-hidden="true" />
          <h2 id="careers-aside-title">{t("careers.asideTitle")}</h2>
          <p>{t("careers.asideText")}</p>
          <ul>
            {[
              "careers.highlight.craft",
              "careers.highlight.team",
              "careers.highlight.learning",
            ].map((key) => (
              <li key={key}>
                <Check size={17} aria-hidden="true" />
                {t(key as Key)}
              </li>
            ))}
          </ul>
          <div className="careers-process">
            <h3>{t("careers.processTitle")}</h3>
            <p>{t("careers.processText")}</p>
            <a href={`mailto:${generalEmail}`}>
              <Mail size={17} aria-hidden="true" />
              {generalEmail}
            </a>
          </div>
        </aside>
        <div className="careers-main">
          {!review ? (
            <form
              className="careers-form"
              onSubmit={submit}
              noValidate
              aria-label={t("careers.formTitle")}
            >
              <p className="careers-required">{t("careers.required")}</p>
              {Object.keys(errors).length > 0 && (
                <div
                  className="careers-errors"
                  ref={errorRef}
                  tabIndex={-1}
                  role="alert"
                >
                  <h2>{t("careers.errorTitle")}</h2>
                  <ul>
                    {Object.entries(errors).map(([field, key]) => (
                      <li key={field}>
                        <a href={`#career-${field}`}>{t(key!)}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <fieldset>
                <legend>{t("careers.personalTitle")}</legend>
                <div className="careers-grid">
                  {basicFields.map(({ name, type, auto, max }) => (
                    <label
                      className="careers-field"
                      key={name}
                      htmlFor={`career-${name}`}
                    >
                      <span>{t(`careers.field.${name}` as Key)} *</span>
                      <input
                        id={`career-${name}`}
                        name={name}
                        type={type}
                        autoComplete={auto}
                        maxLength={max}
                        inputMode={name === "nif" ? "numeric" : undefined}
                        max={
                          name === "birthDate" ? todayInPortugal() : undefined
                        }
                        value={values[name]}
                        onChange={(event) => change(name, event.target.value)}
                        required
                        aria-invalid={Boolean(errors[name])}
                        aria-describedby={
                          errors[name] ? `career-error-${name}` : undefined
                        }
                      />
                      {errorFor(name)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>{t("careers.profileTitle")}</legend>
                <div className="careers-grid">
                  {selectField("role")}
                  {selectField("experience")}
                  {selectField("availability")}
                  {selectField("travel")}
                  {selectField("driving")}
                </div>
              </fieldset>
              <fieldset className="careers-skills">
                <legend>
                  {t("careers.field.skills")}{" "}
                  <small>{t("careers.optional")}</small>
                </legend>
                <p>{t("careers.skillsHint")}</p>
                <div className="careers-skills-grid">
                  {careerOptions.skills.map((skill) => (
                    <label key={skill}>
                      <input
                        type="checkbox"
                        name="skills"
                        value={skill}
                        checked={values.skills.includes(skill)}
                        onChange={(event) =>
                          change(
                            "skills",
                            event.target.checked
                              ? [...values.skills, skill]
                              : values.skills.filter(
                                  (value) => value !== skill,
                                ),
                          )
                        }
                      />
                      <span>{t(`careers.skills.${skill}` as Key)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="careers-field" htmlFor="career-qualifications">
                <span>
                  {t("careers.field.qualifications")}{" "}
                  <small>{t("careers.optional")}</small>
                </span>
                <textarea
                  id="career-qualifications"
                  name="qualifications"
                  rows={5}
                  maxLength={2000}
                  value={values.qualifications}
                  onChange={(event) =>
                    change("qualifications", event.target.value)
                  }
                  placeholder={t("careers.qualificationsHint")}
                />
              </label>
              <label className="careers-field" htmlFor="career-portfolio">
                <span>
                  {t("careers.field.portfolio")}{" "}
                  <small>{t("careers.optional")}</small>
                </span>
                <input
                  id="career-portfolio"
                  name="portfolio"
                  type="url"
                  maxLength={500}
                  placeholder="https://"
                  value={values.portfolio}
                  onChange={(event) => change("portfolio", event.target.value)}
                  aria-invalid={Boolean(errors.portfolio)}
                  aria-describedby={
                    errors.portfolio
                      ? "career-error-portfolio"
                      : "careers-portfolio-hint"
                  }
                />
                <span id="careers-portfolio-hint" className="careers-hint">
                  {t("careers.portfolioHint")}
                </span>
                {errorFor("portfolio")}
              </label>
              <div className="careers-field careers-cv">
                <span id="careers-cv-label">
                  {t("careers.field.cv")} <small>{t("careers.optional")}</small>
                </span>
                <label className="careers-file-picker">
                  <input
                    ref={fileRef}
                    id="career-cv"
                    name="cv"
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    aria-labelledby="careers-cv-label"
                    aria-invalid={Boolean(cvError)}
                    aria-describedby={`careers-cv-hint${cvError ? " career-error-cv" : ""}`}
                    onChange={(event) =>
                      chooseCv(event.target.files?.[0] || null)
                    }
                  />
                  <Upload size={18} aria-hidden="true" />
                  <span>{t("careers.chooseCv")}</span>
                </label>
                <div className="careers-file-selection">
                  <span role="status">{cvDescription}</span>
                  {cv && (
                    <button type="button" onClick={() => chooseCv(null)}>
                      <X size={15} aria-hidden="true" />
                      {t("careers.removeCv")}
                    </button>
                  )}
                </div>
                <span id="careers-cv-hint" className="careers-hint">
                  {t("careers.cvHint")}
                </span>
                {errorFor("cv")}
              </div>
              <label className="careers-consent" htmlFor="career-consent">
                <input
                  type="checkbox"
                  id="career-consent"
                  name="consent"
                  required
                  checked={values.consent}
                  onChange={(event) => change("consent", event.target.checked)}
                  aria-invalid={Boolean(errors.consent)}
                  aria-describedby={
                    errors.consent ? "career-error-consent" : undefined
                  }
                />
                <span>{t("careers.consent")} *</span>
              </label>
              {errorFor("consent")}
              <p className="careers-hint">{t("careers.dataUse")}</p>
              <button type="submit" className="button careers-submit">
                {t("careers.review")}
              </button>
            </form>
          ) : (
            <section
              className="careers-review"
              aria-labelledby="careers-review-title"
            >
              <h2 id="careers-review-title" ref={reviewRef} tabIndex={-1}>
                {t("careers.reviewTitle")}
              </h2>
              <p>{t("careers.reviewText")}</p>
              <dl>
                {careerRows(values, t, locale).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
                <div>
                  <dt>{t("careers.field.cv")}</dt>
                  <dd>{cvDescription}</dd>
                </div>
              </dl>
              <div className="careers-review-actions">
                <button
                  type="button"
                  className="button outline"
                  onClick={() => {
                    setReview(false);
                    requestAnimationFrame(() =>
                      document.getElementById("career-name")?.focus(),
                    );
                  }}
                >
                  <Pencil size={17} aria-hidden="true" />
                  {t("careers.edit")}
                </button>
                {cv && (
                  <button
                    className="button"
                    type="button"
                    disabled={emailStatus === "preparing"}
                    onClick={() => void downloadEmail()}
                  >
                    <Mail size={17} aria-hidden="true" />
                    {t(
                      emailStatus === "preparing"
                        ? "careers.emailPreparing"
                        : "careers.downloadEmail",
                    )}
                  </button>
                )}
                <a
                  className="button"
                  href={careerEmail(values, t, locale, generalEmail)}
                >
                  <Mail size={17} aria-hidden="true" />
                  {t("careers.prepareEmail")}
                </a>
              </div>
              <p className="careers-email-note">
                {t(cv ? "careers.attachedEmailNote" : "careers.emailNote")}
              </p>
              <p role="status" className="careers-email-note">
                {emailStatus === "ready"
                  ? t("careers.emailDownloaded")
                  : emailStatus === "error"
                    ? t("careers.emailError")
                    : ""}
              </p>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
