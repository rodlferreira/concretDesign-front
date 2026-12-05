import type { Key } from "../i18n/I18n";

export type TrainingCourseId = "fundamentals" | "application" | "teams";

type TrainingCourse = {
  id: TrainingCourseId;
  category: string;
  title: string;
  summary: string;
  introduction: string;
  topics: string[];
  audience: string;
  format: string;
};

type TrainingCopy = {
  lang: string;
  title: string;
  subtitle: string;
  label: string;
  selected: string;
  learning: string;
  audience: string;
  format: string;
  information: string;
  conditions: string;
  footnote: string;
  contact: string;
  close: string;
  back: string;
  emailSubject: string;
  emailMessage: string;
  courses: TrainingCourse[];
};

export function getTrainingCopy(
  locale: string,
  t: (key: Key) => string,
): TrainingCopy {
  const ui = (field: string) => t(`training.ui.${field}` as Key);
  return {
    lang: locale,
    title: ui("title"),
    subtitle: ui("subtitle"),
    label: ui("label"),
    selected: ui("selected"),
    learning: ui("learning"),
    audience: ui("audience"),
    format: ui("format"),
    information: ui("information"),
    conditions: ui("conditions"),
    footnote: ui("footnote"),
    contact: ui("contact"),
    close: ui("close"),
    back: ui("back"),
    emailSubject: ui("emailSubject"),
    emailMessage: ui("emailMessage"),
    courses: (["fundamentals", "application", "teams"] as const).map((id) => {
      const field = (name: string) => t(`training.course.${id}.${name}` as Key);
      return {
        id,
        category: field("category"),
        title: field("title"),
        summary: field("summary"),
        introduction: field("introduction"),
        topics: [0, 1, 2].map((index) => field(`topics.${index}`)),
        audience: field("audience"),
        format: field("format"),
      };
    }),
  };
}
