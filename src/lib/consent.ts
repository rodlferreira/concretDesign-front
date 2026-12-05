export const consentKey = "concret.consent";
export const preferenceKeys = [
  "concret.locale",
  "concret.theme",
  "concret.contrast",
];

export function readConsent(): { version: 1; preferences: boolean } | null {
  try {
    const data = JSON.parse(localStorage.getItem(consentKey) || "null");
    return data?.version === 1 && typeof data.preferences === "boolean"
      ? data
      : null;
  } catch {
    return null;
  }
}

export function saveConsent(preferences: boolean) {
  const consent = {
    version: 1,
    preferences,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(consentKey, JSON.stringify(consent));
    if (!preferences)
      preferenceKeys.forEach((key) => localStorage.removeItem(key));
    else {
      localStorage.setItem(
        "concret.locale",
        document.documentElement.lang || "pt-PT",
      );
      localStorage.setItem(
        "concret.theme",
        document.documentElement.dataset.theme || "dark",
      );
      localStorage.setItem(
        "concret.contrast",
        document.documentElement.dataset.contrast || "false",
      );
    }
  } catch {
    /* The choices remain usable for the current page without storage. */
  }
  window.dispatchEvent(
    new CustomEvent("concret:consent-change", { detail: consent }),
  );
}
