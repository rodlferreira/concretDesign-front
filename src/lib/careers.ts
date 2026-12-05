import type { Key } from "../i18n/I18n";

export const careerOptions = {
  role: ["applicator", "painter", "assistant", "team", "other"],
  experience: ["starting", "under1", "1to3", "3to5", "over5"],
  availability: ["immediate", "15days", "30days", "agree"],
  travel: ["local", "mainland", "agree"],
  driving: ["yes", "no"],
  skills: [
    "micro",
    "marmorino",
    "render",
    "mass",
    "preparation",
    "painting",
    "safety",
  ],
} as const;

export type CareerValues = {
  name: string;
  nif: string;
  email: string;
  phone: string;
  birthDate: string;
  location: string;
  role: string;
  experience: string;
  availability: string;
  travel: string;
  driving: string;
  skills: string[];
  qualifications: string;
  portfolio: string;
  consent: boolean;
};

export const emptyCareerValues: CareerValues = {
  name: "",
  nif: "",
  email: "",
  phone: "",
  birthDate: "",
  location: "",
  role: "",
  experience: "",
  availability: "",
  travel: "",
  driving: "",
  skills: [],
  qualifications: "",
  portfolio: "",
  consent: false,
};

export type CareerErrors = Partial<Record<keyof CareerValues | "cv", Key>>;
type Translate = (key: Key) => string;

export function todayInPortugal() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((value) => value.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function validateCareer(values: CareerValues): CareerErrors {
  const errors: CareerErrors = {};
  if (values.name.trim().length < 3) errors.name = "careers.error.name";
  if (!/^\d{9}$/.test(values.nif.trim())) errors.nif = "careers.error.nif";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
    errors.email = "careers.error.email";
  const phone = values.phone.replace(/[\s()+.\-]/g, "");
  if (!/^\d{7,15}$/.test(phone)) errors.phone = "careers.error.phone";
  const birth = new Date(`${values.birthDate}T12:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(values.birthDate) ||
    !Number.isFinite(birth.getTime()) ||
    birth.toISOString().slice(0, 10) !== values.birthDate ||
    values.birthDate > todayInPortugal()
  )
    errors.birthDate = "careers.error.birthDate";
  if (values.location.trim().length < 2)
    errors.location = "careers.error.location";
  if (!(careerOptions.role as readonly string[]).includes(values.role))
    errors.role = "careers.error.role";
  if (values.portfolio.trim()) {
    try {
      if (new URL(values.portfolio).protocol !== "https:")
        errors.portfolio = "careers.error.portfolio";
    } catch {
      errors.portfolio = "careers.error.portfolio";
    }
  }
  if (!values.consent) errors.consent = "careers.error.consent";
  return errors;
}

export function careerRows(values: CareerValues, t: Translate, locale: string) {
  const option = (group: keyof typeof careerOptions, value: string) =>
    value ? t(`careers.${group}.${value}` as Key) : t("careers.notProvided");
  const birth = values.birthDate
    ? new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).format(
        new Date(`${values.birthDate}T12:00:00Z`),
      )
    : "";
  return [
    [t("careers.field.name"), values.name.trim()],
    [t("careers.field.nif"), values.nif.trim()],
    [t("careers.field.email"), values.email.trim()],
    [t("careers.field.phone"), values.phone.trim()],
    [t("careers.field.birthDate"), birth],
    [t("careers.field.location"), values.location.trim()],
    [t("careers.field.role"), option("role", values.role)],
    [t("careers.field.experience"), option("experience", values.experience)],
    [
      t("careers.field.availability"),
      option("availability", values.availability),
    ],
    [t("careers.field.travel"), option("travel", values.travel)],
    [t("careers.field.driving"), option("driving", values.driving)],
    [
      t("careers.field.skills"),
      values.skills.length
        ? values.skills.map((value) => option("skills", value)).join(", ")
        : t("careers.notProvided"),
    ],
    [
      t("careers.field.qualifications"),
      values.qualifications.trim() || t("careers.notProvided"),
    ],
    [
      t("careers.field.portfolio"),
      values.portfolio.trim() || t("careers.notProvided"),
    ],
  ];
}

export function careerEmail(
  values: CareerValues,
  t: Translate,
  locale: string,
  recipient: string,
) {
  const subject = `${t("careers.emailSubject")} — ${values.name.trim()}`;
  const body = [
    t("careers.emailIntro"),
    "",
    ...careerRows(values, t, locale).map(
      ([label, value]) => `${label}: ${value}`,
    ),
    "",
    t("careers.consent"),
  ].join("\r\n");
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const maxCvSize = 5 * 1024 * 1024;

export function validateCv(file: File): Key | undefined {
  if (!/\.(pdf|doc|docx)$/i.test(file.name) || !file.size)
    return "careers.error.cvType";
  if (file.size > maxCvSize) return "careers.error.cvSize";
}
