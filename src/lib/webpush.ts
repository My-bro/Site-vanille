/** Notifications push standard (RFC 8291 et 8292) avec WebCrypto, sans dépendance. */

export type PushSubscription = { endpoint: string; p256dh: string; auth: string };
export type VapidKeys = { publicKey: string; privateKey: string; subject: string };

const encoder = new TextEncoder();

export const toBase64Url = (data: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(data as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

const concat = (...parts: Uint8Array[]) => {
  const output = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
};

async function hkdf(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey("raw", secret as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** Seuls les services de push des navigateurs sont acceptés, jamais une adresse arbitraire. */
export function isPushEndpoint(endpoint: string) {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname } = new URL(endpoint);
  return (
    protocol === "https:" &&
    (["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com"].includes(hostname) ||
      hostname.endsWith(".push.apple.com") ||
      hostname.endsWith(".notify.windows.com"))
  );
}

async function encrypt(subscription: PushSubscription, payload: string) {
  const clientKey = fromBase64Url(subscription.p256dh);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const serverKey = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const remote = await crypto.subtle.importKey("raw", clientKey, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: remote }, pair.privateKey, 256));
  const secret = await hkdf(
    fromBase64Url(subscription.auth),
    shared,
    concat(encoder.encode("WebPush: info\0"), clientKey, serverKey),
    32,
  );
  const key = await hkdf(salt, secret, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, secret, encoder.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", key as BufferSource, "AES-GCM", false, ["encrypt"]);
  const body = concat(encoder.encode(payload), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, aes, body));
  return concat(salt, new Uint8Array([0, 0, 16, 0, serverKey.length]), serverKey, cipher);
}

async function vapidToken(endpoint: string, keys: VapidKeys) {
  const point = fromBase64Url(keys.publicKey);
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: toBase64Url(point.slice(1, 33)),
      y: toBase64Url(point.slice(33, 65)),
      d: keys.privateKey,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const part = (value: object) => toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: keys.subject,
  })}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, encoder.encode(unsigned));
  return `${unsigned}.${toBase64Url(signature)}`;
}

export async function buildPushRequest(subscription: PushSubscription, payload: string, keys: VapidKeys) {
  return {
    method: "POST",
    headers: {
      Authorization: `vapid t=${await vapidToken(subscription.endpoint, keys)}, k=${keys.publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
    },
    body: (await encrypt(subscription, payload)) as BodyInit,
  };
}
