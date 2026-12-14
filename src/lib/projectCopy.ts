import type { Key } from "../i18n/I18n";
import type { Project } from "./projects";

export function projectDescriptionKey(project: Project): Key {
  return project.descriptionKey as Key;
}
export function projectTitle(project: Project, t: (key: Key) => string) {
  return project.title || t("work.preparation");
}
