import type { Key } from "../i18n/I18n";
import { careerRows, type CareerValues } from "./careers";

function base64(bytes: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  return btoa(binary);
}

function lines(value: string) {
  return value.match(/.{1,76}/g)?.join("\r\n") || "";
}

function encodedHeader(value: string) {
  const encoder = new TextEncoder();
  const words: string[] = [];
  let word = "";
  for (const char of value.replace(/[\r\n]/g, " ")) {
    if (encoder.encode(word + char).length > 42) {
      words.push(`=?UTF-8?B?${base64(encoder.encode(word))}?=`);
      word = "";
    }
    word += char;
  }
  if (word) words.push(`=?UTF-8?B?${base64(encoder.encode(word))}?=`);
  return words.join("\r\n ");
}

/** An editable email draft with a real attachment; mailto cannot attach local files. */
export async function createCareerEmailFile(
  values: CareerValues,
  t: (key: Key) => string,
  locale: string,
  recipient: string,
  cv: File,
) {
  const boundary = `concretdesign-${crypto.randomUUID()}`;
  const subject = `${t("careers.emailSubject")} — ${values.name.trim()}`;
  const body = [
    t("careers.emailIntro"),
    "",
    ...careerRows(values, t, locale).map(
      ([label, value]) => `${label}: ${value}`,
    ),
    `${t("careers.field.cv")}: ${cv.name}`,
    "",
    t("careers.consent"),
  ].join("\r\n");
  const extension = cv.name.split(".").pop()?.toLowerCase();
  const type =
    extension === "pdf"
      ? "application/pdf"
      : extension === "doc"
        ? "application/msword"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const filename = cv.name.replace(/[\r\n]/g, " ");
  const fallback = filename.replace(/[^A-Za-z0-9._-]/g, "_");
  const content = [
    "X-Unsent: 1",
    `To: ${recipient}`,
    `Subject: ${encodedHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    lines(base64(new TextEncoder().encode(body))),
    "",
    `--${boundary}`,
    `Content-Type: ${type}`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${fallback}";`,
    ` filename*=UTF-8''${encodeURIComponent(filename).replace(/'/g, "%27")}`,
    "",
    lines(base64(new Uint8Array(await cv.arrayBuffer()))),
    "",
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return new Blob([content], { type: "message/rfc822" });
}
