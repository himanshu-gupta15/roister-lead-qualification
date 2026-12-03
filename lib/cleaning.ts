// Pure data-cleaning helpers. No DB or network access here so they are easy to unit test.

const EMAIL_RE =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

export const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "protonmail.com",
  "proton.me",
]);

// Second-level public suffixes we see often enough to care about.
const MULTI_PART_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "ltd.uk", "plc.uk",
  "com.au", "net.au", "org.au", "co.nz", "co.in", "net.in", "org.in",
  "co.za", "com.br", "com.mx", "com.sg", "com.hk", "co.jp", "co.kr",
  "com.cn", "com.tr", "com.ar", "co.il", "com.my", "com.ph",
]);

/** "https://www.Acme.com/about" -> "acme.com" */
export function extractDomain(value: string | null | undefined): string | null {
  let v = (value ?? "").trim().toLowerCase();
  if (!v) return null;
  if (v.includes("@")) v = v.split("@").pop()!;
  v = v.replace(/^[a-z]+:\/\//, "");
  v = v.split(/[/?#:]/)[0];
  v = v.replace(/^www\d?\./, "").replace(/\.$/, "");
  if (!v.includes(".")) return null;
  return v;
}

/** The registrable part without its public suffix: "mail.acme.co.uk" -> "acme" */
export function domainLabel(domain: string): string {
  const parts = domain.split(".");
  if (parts.length >= 3 && MULTI_PART_SUFFIXES.has(parts.slice(-2).join("."))) {
    return parts[parts.length - 3];
  }
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0];
}

/** Registrable domain: "mail.acme.co.uk" -> "acme.co.uk" */
export function rootDomain(domain: string): string {
  const parts = domain.split(".");
  const keep = parts.length >= 3 && MULTI_PART_SUFFIXES.has(parts.slice(-2).join(".")) ? 3 : 2;
  return parts.slice(-keep).join(".");
}

export function isPersonalEmail(email: string, companyDomain: string | null): boolean {
  const emailDomain = email.split("@")[1] ?? "";
  if (!PERSONAL_EMAIL_DOMAINS.has(emailDomain)) return false;
  // e.g. someone who actually works at Gmail
  if (companyDomain && rootDomain(companyDomain) === emailDomain) return false;
  return true;
}

function slug(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
}

function sharedPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

function initials(s: string): string {
  return s
    .split(/[\s\-&]+/)
    .filter(Boolean)
    .map((w) => w[0].toLowerCase())
    .join("");
}

/**
 * Does the email domain belong to the company?
 * Same registrable name with a different TLD counts (acme.io vs acme.com),
 * as do sub-domains and obvious short/long variants (insource vs insourcess).
 */
export function emailMatchesCompany(
  email: string,
  companyDomain: string | null,
  companyName: string | null,
): boolean {
  const emailDomain = email.split("@")[1];
  if (!emailDomain) return false;
  const emailLabel = domainLabel(emailDomain);

  if (companyDomain) {
    const companyLabel = domainLabel(companyDomain);
    if (emailLabel === companyLabel) return true;
    const [shorter, longer] =
      emailLabel.length <= companyLabel.length ? [emailLabel, companyLabel] : [companyLabel, emailLabel];
    if (shorter.length >= 4 && longer.startsWith(shorter)) return true;
    if (sharedPrefix(emailLabel, companyLabel) >= 6) return true; // adapttechteam vs adapttechnology
  }

  if (companyName) {
    const cleaned = cleanCompanyName(companyName);
    const nameSlug = slug(cleaned);
    if (nameSlug && nameSlug === emailLabel) return true;
    if (nameSlug.length >= 4 && emailLabel.length >= 4 && (nameSlug.startsWith(emailLabel) || emailLabel.startsWith(nameSlug))) {
      return true;
    }
    const abbr = initials(cleaned);
    if (abbr.length >= 2 && abbr === emailLabel) return true;
  }

  return false;
}

// ---------------------------------------------------------------- names

const NAME_PREFIX_RE = /^(dr|prof|professor|mr|mrs|ms|miss|sir)\.?$/i;

// Anything that is not a letter, combining mark, space, hyphen, apostrophe or period.
const NAME_JUNK_RE = /[^\p{L}\p{M}\s'’.-]/gu;

function fixCase(word: string): string {
  // only touch words that are entirely upper or lower case
  // leave initials like "JD" alone
  if (word.length > 2 && (word === word.toUpperCase() || word === word.toLowerCase())) {
    return word[0].toUpperCase() + word.slice(1).toLowerCase();
  }
  return word;
}

export function cleanFirstName(value: string | null | undefined): string {
  const original = (value ?? "").trim();
  if (!original) return "";

  let changed = false;
  let text = original.replace(NAME_JUNK_RE, () => {
    changed = true;
    return " ";
  });

  let words = text.split(/\s+/).filter(Boolean);
  while (words.length > 0 && NAME_PREFIX_RE.test(words[0])) {
    words.shift();
    changed = true;
  }
  words = words.map((w) => w.replace(/^[.'’-]+|[.'’-]+$/g, "")).filter(Boolean);

  if (changed && words.length > 1) words = [words[0]];
  return words.map(fixCase).join(" ");
}

export function cleanLastName(value: string | null | undefined): string {
  const text = (value ?? "").replace(NAME_JUNK_RE, " ").trim();
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map(fixCase)
    .join(" ");
}

// ---------------------------------------------------------------- companies

// Each entry is written with optional dots/spaces so "L.L.C.", "Co., Ltd." etc. match too.
const COMPANY_SUFFIXES = [
  "pte\\.?\\s*ltd",
  "pvt\\.?\\s*ltd",
  "pty\\.?\\s*ltd",
  "co\\.?,?\\s*ltd",
  "private\\s+limited",
  "public\\s+limited\\s+company",
  "incorporated",
  "inc",
  "l\\.?\\s*l\\.?\\s*c",
  "l\\.?\\s*l\\.?\\s*p",
  "l\\.?\\s*p",
  "ltd",
  "limited",
  "corp",
  "corporation",
  "co",
  "plc",
  "gmbh",
  "ag",
  "s\\.?\\s*a",
  "s\\.?\\s*r\\.?\\s*l",
  "b\\.?\\s*v",
  "n\\.?\\s*v",
  "oy",
  "ab",
];

const SUFFIX_RE = new RegExp(`[\\s,]+(?:${COMPANY_SUFFIXES.join("|")})\\.?\\s*$`, "i");

// " - Powered by AI", " | Software Partner", ": Since 1990"
const HEADLINE_SEPARATOR_RE = /\s+[-–—|:]\s+|\s*\|\s*/;

function stripSuffixes(name: string): string {
  let out = name.trim();
  for (let i = 0; i < 3; i++) {
    const next = out.replace(SUFFIX_RE, "").replace(/[\s,]+$/, "");
    if (next === out || !next) break;
    out = next;
  }
  return out;
}

function looksLikeAcronym(text: string): boolean {
  return /^[A-Z0-9&]{2,6}$/.test(text);
}


export function cleanCompanyName(value: string | null | undefined): string {
  let name = (value ?? "").replace(/[™®©]/g, "").replace(/\p{Extended_Pictographic}/gu, "").trim();
  if (!name) return "";

  // drop taglines after a separator, as long as something is left
  const [head] = name.split(HEADLINE_SEPARATOR_RE);
  if (head && head.trim().length >= 2) name = head.trim();

  // handle a parenthetical: "TFWW, Inc (TForce Worldwide)", "Golden Star Technology Inc (GST)"
  const paren = name.match(/^(.*?)\s*\(([^)]*)\)\s*(.*)$/);
  if (paren) {
    const before = stripSuffixes(paren[1]);
    const inside = paren[2].trim();
    if (/^now\s+/i.test(inside)) {
      name = inside.replace(/^now\s+/i, "");
    } else if (looksLikeAcronym(before) && inside.split(/\s+/).length >= 2) {
      // short code outside, real trading name in brackets
      name = inside;
    } else {
      // usually an abbreviation or "formerly ..." - keep the main name
      name = before || inside;
    }
  }

  name = stripSuffixes(name);
  return name.replace(/\s{2,}/g, " ").replace(/^[\s,.-]+|[\s,-]+$/g, "").trim();
}

// ---------------------------------------------------------------- keys used for de-duplicating LLM work

export function companyKey(domain: string | null, name: string | null): string {
  if (domain) return rootDomain(domain);
  const s = slug(cleanCompanyName(name ?? ""));
  return s ? `name:${s}` : "unknown";
}

export function titleKey(title: string | null | undefined): string {
  return (title ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}
