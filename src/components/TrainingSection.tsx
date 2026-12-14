import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Layers,
  Mail,
  MessageCircle,
  Minus,
  Paintbrush,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useI18n } from "../i18n/I18n";
import { generalEmail, whatsappUrl } from "../lib/config";
import { getTrainingCopy, type TrainingCourseId } from "../lib/training";

const icons = { fundamentals: Layers, application: Paintbrush, teams: Users };

export function TrainingSection({
  standalone = false,
}: {
  standalone?: boolean;
}) {
  const { locale, t } = useI18n();
  const copy = getTrainingCopy(locale, t);
  const [selectedId, setSelectedId] =
    useState<TrainingCourseId>("fundamentals");
  const [modalCourseId, setModalCourseId] = useState<TrainingCourseId | null>(
    null,
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const previousOverflowRef = useRef("");
  const course = copy.courses.find((item) => item.id === selectedId)!;
  const modalCourse = copy.courses.find((item) => item.id === modalCourseId);
  const Heading = standalone ? "h1" : "h2";
  const CourseHeading = standalone ? "h2" : "h3";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!modalCourseId || !dialog) return;
    const previousOverflow = document.body.style.overflow;
    previousOverflowRef.current = previousOverflow;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
    };
  }, [modalCourseId]);

  function closeModal() {
    dialogRef.current?.close();
    document.body.style.overflow = previousOverflowRef.current;
    setModalCourseId(null);
    triggerRef.current?.focus({ preventScroll: true });
  }

  function informationUrl(title: string) {
    const subject = encodeURIComponent(`${copy.emailSubject} — ${title}`);
    const body = encodeURIComponent(
      copy.emailMessage.replace("{course}", title),
    );
    return `mailto:${generalEmail}?subject=${subject}&body=${body}`;
  }

  return (
    <section
      className={`training-section${standalone ? " training-page section-pad" : ""}`}
      id="formacoes"
      lang={copy.lang}
      aria-labelledby="training-title"
    >
      {standalone && (
        <a className="training-back" href="/">
          <ArrowLeft size={17} aria-hidden="true" />
          {copy.back}
        </a>
      )}
      <header className="training-intro">
        <p className="training-eyebrow">{copy.label}</p>
        <Heading id="training-title">{copy.title}</Heading>
        <p className="training-subtitle">{copy.subtitle}</p>
      </header>
      <div className="training-courses" aria-label={copy.label}>
        {copy.courses.map((item) => {
          const Icon = icons[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className="training-course"
              aria-haspopup="dialog"
              aria-controls="training-course-dialog"
              aria-pressed={selectedId === item.id}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setSelectedId(item.id);
                setModalCourseId(item.id);
              }}
            >
              <span className="training-course-category">
                {item.category}
                <Icon size={22} strokeWidth={1.4} aria-hidden="true" />
              </span>
              <strong>{item.title}</strong>
              <span className="training-course-summary">{item.summary}</span>
            </button>
          );
        })}
      </div>
      <div className="training-programme">
        <div className="training-selection">
          <div aria-live="polite" aria-atomic="true">
            <p className="training-eyebrow">{copy.selected}</p>
            <CourseHeading>{course.title}</CourseHeading>
            <p>{course.introduction}</p>
          </div>
          <a className="training-cta" href={informationUrl(course.title)}>
            <Mail size={17} aria-hidden="true" />
            {copy.information}
          </a>
        </div>
        <div className="training-accordion">
          <details open>
            <summary>
              {copy.learning}
              <span className="training-expand-icon" aria-hidden="true">
                <Plus className="training-plus" size={18} />
                <Minus className="training-minus" size={18} />
              </span>
            </summary>
            <ul>
              {course.topics.map((topic) => (
                <li key={topic}>{topic}</li>
              ))}
            </ul>
          </details>
          <details>
            <summary>
              {copy.audience}
              <span className="training-expand-icon" aria-hidden="true">
                <Plus className="training-plus" size={18} />
                <Minus className="training-minus" size={18} />
              </span>
            </summary>
            <p>{course.audience}</p>
          </details>
          <details>
            <summary>
              {copy.format}
              <span className="training-expand-icon" aria-hidden="true">
                <Plus className="training-plus" size={18} />
                <Minus className="training-minus" size={18} />
              </span>
            </summary>
            <p>{course.format}</p>
          </details>
        </div>
      </div>
      <p className="training-conditions">{copy.conditions}</p>
      <footer className="training-contact-strip">
        <p>{copy.footnote}</p>
        <div>
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={17} aria-hidden="true" />
            {copy.contact}
          </a>
          <a href={`mailto:${generalEmail}`}>
            <Mail size={17} aria-hidden="true" />
            {generalEmail}
          </a>
        </div>
      </footer>
      <div className="training-careers-strip">
        <a className="training-careers-link" href="/trabalhe-connosco">
          {t("careers.link")}
        </a>
      </div>
      <dialog
        ref={dialogRef}
        id="training-course-dialog"
        className="training-dialog"
        aria-labelledby="training-modal-title"
        aria-describedby="training-modal-intro"
        onCancel={(event) => {
          event.preventDefault();
          closeModal();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
            ),
          ).filter((element) => element.getClientRects().length > 0);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < bounds.left ||
            event.clientX > bounds.right ||
            event.clientY < bounds.top ||
            event.clientY > bounds.bottom
          )
            closeModal();
        }}
      >
        {modalCourse && (
          <>
            <button
              className="training-dialog-close"
              type="button"
              onClick={closeModal}
              aria-label={copy.close}
              autoFocus
            >
              <X size={21} aria-hidden="true" />
            </button>
            <p className="training-eyebrow">{modalCourse.category}</p>
            <h2 id="training-modal-title">{modalCourse.title}</h2>
            <p id="training-modal-intro">{modalCourse.introduction}</p>
            <h3>{copy.learning}</h3>
            <ul>
              {modalCourse.topics.map((topic) => (
                <li key={topic}>{topic}</li>
              ))}
            </ul>
            <h3>{copy.audience}</h3>
            <p>{modalCourse.audience}</p>
            <p className="training-conditions">{copy.conditions}</p>
            <a
              className="training-cta"
              href={informationUrl(modalCourse.title)}
            >
              <Mail size={17} aria-hidden="true" />
              {copy.information}
            </a>
          </>
        )}
      </dialog>
    </section>
  );
}
