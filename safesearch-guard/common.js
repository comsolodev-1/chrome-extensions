export const DEFAULT_WORDS = [
  "porn", "porno", "pornography", "pornhub", "xxx", "nsfw", "hentai",
  "nude", "nudes", "naked", "sex video", "sex videos", "sex tape",
  "sex chat", "sex cam", "onlyfans leak", "onlyfans leaks",
  "pinay scandal", "hubad", "milf", "blowjob", "erotic"
];

export const DEFAULT_SITES = [
  "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com",
  "youporn.com", "tube8.com", "spankbang.com", "eporner.com", "brazzers.com",
  "onlyfans.com", "chaturbate.com", "stripchat.com", "rule34.xxx",
  "nhentai.net", "hentaihaven.xxx", "motherless.com"
];

// Tried from top to bottom. If one fails, the next one is used.
export const DEFAULT_MODELS = [
  "gemini-3.5-flash", "gemini-3.1-flash", "gemini-3.6-flash", "gemini-3.8-flash"
];

/* ---------- password strength ---------- */
const COMMON_PASSWORDS = [
  "password", "12345678", "123456789", "qwerty123", "password1", "iloveyou",
  "admin123", "letmein123", "11111111", "abc12345", "qwertyuiop",
  "password123", "welcome123", "1q2w3e4r"
];
export function passwordProblem(pw) {
  if (pw.length < 8) return "Use at least 8 characters.";
  if (!/[a-z]/i.test(pw) || !/\d/.test(pw)) return "Use both letters and numbers.";
  if (COMMON_PASSWORDS.includes(pw.toLowerCase()) || /^(.)\1+$/.test(pw)) return "That password is too common.";
  return "";
}
export function passwordScore(pw) { // 0 to 4
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length < 8) return 0;
  if (passwordProblem(pw)) return Math.min(s, 1);
  return s;
}

/* ---------- hashing ---------- */
const ITER = 600000;
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(secret, salt, iter) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, key, 256));
}
async function makeRecord(secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), iter: ITER, hash: await derive(secret, salt, ITER) };
}
async function verifyRecord(secret, rec) {
  return !!rec && (await derive(secret, unb64(rec.salt), rec.iter || 100000)) === rec.hash;
}

export async function hasPassword() {
  return !!(await chrome.storage.local.get("pass")).pass;
}
export async function setPassword(pw) {
  await chrome.storage.local.set({ pass: await makeRecord(pw) });
}

/* ---------- rate limiting: 5 wrong tries, then longer and longer waits ---------- */
const WAITS = [60, 300, 900, 3600, 86400]; // 1 min, 5 min, 15 min, 1 hour, 24 hours
async function attempt(verify) {
  const { fails = { count: 0, until: 0, level: 0 } } = await chrome.storage.local.get("fails");
  if (Date.now() < fails.until) {
    return { ok: false, wait: Math.ceil((fails.until - Date.now()) / 1000) };
  }
  const value = await verify();
  if (value) {
    await chrome.storage.local.set({ fails: { count: 0, until: 0, level: 0 } });
    return { ok: true, value };
  }
  const count = fails.count + 1;
  if (count >= 5) {
    const secs = WAITS[Math.min(fails.level, WAITS.length - 1)];
    await chrome.storage.local.set({
      fails: { count: 0, until: Date.now() + secs * 1000, level: fails.level + 1 }
    });
    return { ok: false, wait: secs };
  }
  await chrome.storage.local.set({ fails: { count, until: 0, level: fails.level } });
  return { ok: false, left: 5 - count };
}
export async function lockoutLeft() {
  const { fails } = await chrome.storage.local.get("fails");
  return fails && Date.now() < fails.until ? Math.ceil((fails.until - Date.now()) / 1000) : 0;
}
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export const login = (pw) =>
  attempt(async () => verifyRecord(pw, (await chrome.storage.local.get("pass")).pass));

/* ---------- recovery code ---------- */
const norm = (c) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export async function newRecoveryCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const rnd = crypto.getRandomValues(new Uint8Array(16));
  const raw = Array.from(rnd, (n) => letters[n % letters.length]).join("");
  await chrome.storage.local.set({ recovery: await makeRecord(raw) });
  return raw.match(/.{4}/g).join("-");
}
export async function resetWithRecovery(code, newPw) {
  const r = await attempt(async () =>
    verifyRecord(norm(code), (await chrome.storage.local.get("recovery")).recovery));
  if (!r.ok) return r;
  await setPassword(newPw);
  return { ok: true, code: await newRecoveryCode() };
}

// Sensitive actions need the current password OR the recovery code
async function authorize(current) {
  return attempt(async () => {
    const { pass, recovery } = await chrome.storage.local.get(["pass", "recovery"]);
    if (await verifyRecord(current, pass)) return "password";
    if (await verifyRecord(norm(current), recovery)) return "recovery";
    return false;
  });
}
export async function changePassword(current, newPw) {
  const r = await authorize(current);
  if (!r.ok) return r;
  await setPassword(newPw);
  // If the recovery code was used, it is now spent, so issue a new one
  return { ok: true, code: r.value === "recovery" ? await newRecoveryCode() : null };
}
export async function regenerateCode(current) {
  const r = await authorize(current);
  if (!r.ok) return r;
  return { ok: true, code: await newRecoveryCode() };
}

/* ---------- unlock state ---------- */
export async function isUnlockedUntil() {
  const { until } = await chrome.storage.session.get("until");
  return until && Date.now() < until ? until : 0;
}
export async function isUnlocked() { return !!(await isUnlockedUntil()); }
export async function unlock(minutes) {
  if (!minutes) minutes = (await chrome.storage.local.get("lockMinutes")).lockMinutes || 10;
  await chrome.storage.session.set({ until: Date.now() + minutes * 60000 });
}
export async function lock() { await chrome.storage.session.remove("until"); }

export async function getLists() {
  const { words = [], sites = [] } = await chrome.storage.local.get(["words", "sites"]);
  return { words: [...DEFAULT_WORDS, ...words], sites: [...DEFAULT_SITES, ...sites] };
}

/* ---------- Gemini with model fallback ---------- */
export function geminiCall(key, model, body) {
  return fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000)
    });
}

const cooldown = new Map(); // a model that failed is skipped for a few minutes
export async function geminiPool(key, models, body, isUsable) {
  const now = Date.now();
  let order = models.filter((m) => !(cooldown.get(m) > now));
  if (!order.length) order = models; // everything was failing: try them all again
  for (const model of order) {
    try {
      const res = await geminiCall(key, model, body);
      if (res.ok) {
        const data = await res.json();
        if (!isUsable || isUsable(data)) return { data, model };
      }
      cooldown.set(model, now + 5 * 60000);
    } catch {
      cooldown.set(model, now + 60000);
    }
  }
  return null; // every model failed
}

/* ---------- show / hide password eye button ---------- */
const EYE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.4 0-10-7-10-7a17.6 17.6 0 0 1 4.1-5M9.9 5.2A9.7 9.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M1 1l22 22M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
export function addEye(input) {
  const wrap = document.createElement("div");
  wrap.className = "pwwrap";
  wrap.style.marginTop = input.style.marginTop;
  input.style.marginTop = "";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "eye";
  btn.title = "Show password";
  btn.setAttribute("aria-label", "Show password");
  btn.innerHTML = EYE;
  btn.onmousedown = (e) => e.preventDefault(); // keeps the cursor in the box
  btn.onclick = () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.innerHTML = show ? EYE_OFF : EYE;
    btn.title = btn.ariaLabel = show ? "Hide password" : "Show password";
    btn.setAttribute("aria-label", btn.title);
  };
  wrap.appendChild(btn);
}
