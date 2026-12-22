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

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function hash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
  );
  return b64(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256
  ));
}

export async function hasPassword() {
  const { pass } = await chrome.storage.local.get("pass");
  return !!pass;
}

export async function setPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await chrome.storage.local.set({ pass: { salt: b64(salt), hash: await hash(password, salt) } });
}

export async function checkPassword(password) {
  const { pass } = await chrome.storage.local.get("pass");
  if (!pass) return false;
  return (await hash(password, unb64(pass.salt))) === pass.hash;
}

export async function isUnlocked() {
  const { until } = await chrome.storage.session.get("until");
  return !!until && Date.now() < until;
}

export async function unlock(minutes = 5) {
  await chrome.storage.session.set({ until: Date.now() + minutes * 60000 });
}

export async function lock() {
  await chrome.storage.session.remove("until");
}

export async function getLists() {
  const { words = [], sites = [] } = await chrome.storage.local.get(["words", "sites"]);
  return { words: [...DEFAULT_WORDS, ...words], sites: [...DEFAULT_SITES, ...sites] };
}
