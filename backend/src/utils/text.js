/**
 * Text normalisation helpers shared by validators and repositories.
 */
const ARABIC_INDIC_DIGITS = /[٠-٩۰-۹]/g;
// C0/C1 control characters except tab (\u0009) and newline (\u000A).
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

/** Converts Arabic-Indic (٠-٩) and Persian (۰-۹) digits to Latin digits. */
export function toLatinDigits(value) {
  return String(value).replace(ARABIC_INDIC_DIGITS, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/** Trims, removes control characters and (for single-line text) collapses whitespace. */
export function cleanText(value, { multiline = false } = {}) {
  const text = String(value).normalize('NFC').replace(CONTROL_CHARS, '');
  if (multiline) {
    return text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Builds a safe `%term%` pattern for ILIKE, escaping LIKE wildcards. */
export function toContainsPattern(term) {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
