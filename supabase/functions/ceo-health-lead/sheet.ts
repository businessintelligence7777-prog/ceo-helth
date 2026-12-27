// Writes one lead to the sales Google Sheet with a Google service account (Sheets API).
// Same layout as sheet/Code.gs: one tab per page, «رقم الطلب» never written twice,
// phone and date as text, user values never read as formulas, «الحالة» as a dropdown.
// Secrets: GOOGLE_SERVICE_ACCOUNT_JSON (the key file from Google Cloud Console) and
// the sheet's ID (the code between /d/ and /edit in the sheet link: secret CEO_HEALTH_SHEET_ID,
// or row 'sheet_id' of public.ceo_health_settings, never in this public repo). The sheet must be
// shared with the service account's client_email as Editor.

const API = "https://sheets.googleapis.com/v4/spreadsheets";
const STATUS = ["جديد", "اتكلمنا", "ماردش", "عرض متحدد", "اتباع", "مش مهتم"];
const BEST_TIME: Record<string, string> = { morning: "صباحًا", evening: "مساءً" };
const PAGES: Record<string, { tab: string; fields: [string, string][] }> = {
  "healthcare": { tab: "طلبات · healthcare", fields: [["التخصص", "specialty"], ["المنصب الحالي", "current_position"], ["أنسب وقت", "best_time"]] },
  "mba-healthcare": { tab: "طلبات · mba-healthcare", fields: [["التخصص", "specialty"], ["المنصب الحالي", "current_position"], ["أنسب وقت", "best_time"]] },
  "mba-saudi": { tab: "طلبات · mba-saudi", fields: [["المسمى الوظيفي", "job_title"], ["سنوات الخبرة", "experience_years"]] },
};
const ID_HEAD = "رقم الطلب";
const EMAIL_HEAD = "الإيميل";
const STATUS_HEAD = "الحالة";

export type Lead = Record<string, string | number | boolean | null>;

export class SheetError extends Error {}

let cached: { token: string; exp: number } | null = null;

function account(): { client_email: string; private_key: string } {
  let o: Record<string, string>;
  try {
    o = JSON.parse(Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON") ?? "");
  } catch {
    throw new SheetError("GOOGLE_SERVICE_ACCOUNT_JSON is missing or not JSON");
  }
  if (!o?.client_email || !o?.private_key) throw new SheetError("GOOGLE_SERVICE_ACCOUNT_JSON has no client_email/private_key");
  return { client_email: o.client_email, private_key: o.private_key };
}

export function serviceEmail(): string | null {
  try { return account().client_email; } catch { return null; }
}

const b64url = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function token(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const sa = account();
  const pem = sa.private_key.replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${b64url(sig)}` }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new SheetError(`google token ${r.status}: ${j.error_description ?? j.error ?? ""}`);
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return cached.token;
}

async function api(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const r = await fetch(`${API}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j as { error?: { message?: string } }).error?.message ?? "";
    const hint = r.status === 403 || r.status === 404 ? ` (share the sheet with ${serviceEmail()} as Editor)` : "";
    throw new SheetError(`sheets ${r.status}: ${msg}${hint}`.slice(0, 500));
  }
  return j;
}

const q = (tab: string) => `'${tab.replace(/'/g, "''")}'`;
const clean = (v: unknown, max = 200) =>
  v === undefined || v === null ? "" : String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
// USER_ENTERED: a leading ' keeps any value as text, so nothing a visitor types becomes a formula.
const text = (v: string) => (v === "" ? "" : "'" + v);
const hostOf = (u: unknown) => (String(u ?? "").match(/^[a-z]+:\/\/([^/:?#]+)/i)?.[1] ?? "").replace(/^www\./, "");

// 0 -> A, 25 -> Z, 26 -> AA
function letterOf(i: number) {
  let s = "";
  i++;
  while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}
function waDigits(cc: string, phone: string) {
  const c = cc.replace(/\D/g, "");
  const p = phone.replace(/^0+/, "");
  return c && !p.startsWith(c) ? c + p : p;
}
function prettyPhone(cc: string, phone: string) {
  const p = phone.replace(/^0+/, "");
  const g = p.length === 9 ? [p.slice(0, 2), p.slice(2, 5), p.slice(5)]
    : p.length === 10 ? [p.slice(0, 2), p.slice(2, 6), p.slice(6)]
    : p.length === 8 ? [p.slice(0, 4), p.slice(4)] : [p];
  return (cc ? cc + " " : "") + g.join(" ");
}
function cairoNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} · ${parts.hour}:${parts.minute}`;
}

/** Returns "written" or "duplicate". Throws SheetError on any failure. */
export async function writeLead(lead: Lead, spreadsheetId?: string | null): Promise<"written" | "duplicate"> {
  const id = (Deno.env.get("CEO_HEALTH_SHEET_ID") || spreadsheetId || "").trim();
  if (!id) throw new SheetError("no sheet id (secret CEO_HEALTH_SHEET_ID or ceo_health_settings.sheet_id)");
  const conf = PAGES[String(lead.page)];
  if (!conf) throw new SheetError(`no sheet tab for page ${lead.page}`);
  const head = ["التاريخ والوقت", "الاسم", "الموبايل", EMAIL_HEAD, "واتساب", ...conf.fields.map((f) => f[0]),
    "جه منين", "الحملة", "الإعلان", ID_HEAD, STATUS_HEAD, "المسؤول", "ملاحظات"];

  // 1) the tab (created with the header on the first lead, like the Apps Script did)
  const meta = await api(`${id}?fields=sheets.properties(sheetId,title)`);
  const sheets = (meta.sheets as { properties: { sheetId: number; title: string } }[]) ?? [];
  let sheetId = sheets.find((s) => s.properties.title === conf.tab)?.properties.sheetId;
  if (sheetId === undefined) {
    const add = await api(`${id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: conf.tab, rightToLeft: true, gridProperties: { frozenRowCount: 1 } } } }] }),
    });
    sheetId = ((add.replies as { addSheet: { properties: { sheetId: number } } }[])[0]).addSheet.properties.sheetId;
    await api(`${id}/values/${encodeURIComponent(q(conf.tab) + "!A1")}?valueInputOption=RAW`, {
      method: "PUT", body: JSON.stringify({ values: [head] }),
    });
    await api(`${id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: "userEnteredFormat.textFormat.bold",
      } }] }),
    });
  }

  // 2) where the columns are in this tab (an older tab may have its own order)
  const got = await api(`${id}/values/${encodeURIComponent(q(conf.tab) + "!1:1")}`);
  const header = ((got.values as string[][]) ?? [[]])[0] ?? [];
  // A tab made before the email field gets «الإيميل» as a new last column (nothing moves).
  if (header.length && !header.includes(EMAIL_HEAD)) {
    const at = letterOf(header.length);
    await api(`${id}/values/${encodeURIComponent(`${q(conf.tab)}!${at}1`)}?valueInputOption=RAW`, {
      method: "PUT", body: JSON.stringify({ values: [[EMAIL_HEAD]] }),
    });
    header.push(EMAIL_HEAD);
  }
  const col = (h: string) => header.indexOf(h);
  const idCol = col(ID_HEAD);
  if (idCol < 0) throw new SheetError(`tab «${conf.tab}» has no «${ID_HEAD}» column in row 1`);

  // 3) never the same lead twice
  const L = letterOf(idCol);
  const ids = await api(`${id}/values/${encodeURIComponent(`${q(conf.tab)}!${L}2:${L}`)}`);
  const leadId = String(lead.lead_id);
  if (((ids.values as string[][]) ?? []).some((r) => r[0] === leadId)) return "duplicate";

  // 4) the row, placed by header name
  const cc = clean(lead.country_code, 8).replace(/[^\d+]/g, "");
  const phone = clean(lead.phone, 20).replace(/\D/g, "");
  const values: Record<string, string> = {
    "التاريخ والوقت": text(cairoNow()),
    "الاسم": text(clean(lead.name, 120)),
    "الموبايل": text(prettyPhone(cc, phone)),
    [EMAIL_HEAD]: text(clean(lead.email, 200)),
    "واتساب": `=HYPERLINK("https://wa.me/${waDigits(cc, phone)}","فتح واتساب")`,
    "جه منين": text(clean(lead.utm_source, 100) || hostOf(lead.page_referrer) || "direct"),
    "الحملة": text(clean(lead.utm_campaign, 150)),
    "الإعلان": text(clean(lead.utm_content, 150)),
    [ID_HEAD]: text(leadId),
    [STATUS_HEAD]: "جديد",
  };
  for (const [title, key] of conf.fields) {
    let v = clean(lead[key], 150);
    if (key === "best_time") v = BEST_TIME[v] ?? v;
    values[title] = text(v);
  }
  const width = Math.max(header.length, 1);
  const row = Array.from({ length: width }, (_, i) => values[header[i]] ?? "");
  const app = await api(
    `${id}/values/${encodeURIComponent(q(conf.tab) + "!A1")}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: [row] }) },
  );

  // 5) «الحالة» dropdown on the new row
  const st = col(STATUS_HEAD);
  const range = String((app.updates as { updatedRange?: string })?.updatedRange ?? "");
  const m = range.match(/![A-Z]+(\d+)/);
  if (st >= 0 && m) {
    const r = Number(m[1]) - 1;
    await api(`${id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ setDataValidation: {
        range: { sheetId, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: st, endColumnIndex: st + 1 },
        rule: { condition: { type: "ONE_OF_LIST", values: STATUS.map((v) => ({ userEnteredValue: v })) }, strict: true, showCustomUi: true },
      } }] }),
    });
  }
  return "written";
}
