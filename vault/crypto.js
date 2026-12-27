const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = buf => btoa(Array.from(new Uint8Array(buf), c => String.fromCharCode(c)).join(''));
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
export async function seal(key, salt, entries) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(entries)));
  return { salt: b64(salt), iv: b64(iv), data: b64(data) };
}
export async function open(key, v) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(v.iv) }, key, unb64(v.data));
  return JSON.parse(dec.decode(plain));
}
export const exportKey = async k => b64(await crypto.subtle.exportKey('raw', k));
export const importKey = s => crypto.subtle.importKey('raw', unb64(s), 'AES-GCM', true, ['encrypt', 'decrypt']);

export function generate(length = 20) {
  const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_=+?';
  const limit = 256 - (256 % chars.length); // reject bytes that would bias the result
  let out = '';
  while (out.length < length) {
    const [n] = crypto.getRandomValues(new Uint8Array(1));
    if (n < limit) out += chars[n % chars.length];
  }
  return out;
}
