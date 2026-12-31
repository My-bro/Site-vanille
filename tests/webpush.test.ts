import assert from "node:assert/strict";
import { createDecipheriv, createECDH, hkdfSync, createPublicKey, verify } from "node:crypto";
import { test } from "node:test";
import { buildPushRequest, isPushEndpoint } from "../src/lib/webpush.ts";

test("un navigateur peut déchiffrer le message et vérifier la signature", async () => {
  const browser = createECDH("prime256v1");
  browser.generateKeys();
  const auth = Buffer.from("0123456789abcdef");
  const vapid = createECDH("prime256v1");
  vapid.generateKeys();
  const request = await buildPushRequest(
    { endpoint: "https://fcm.googleapis.com/x", p256dh: browser.getPublicKey("base64url"), auth: auth.toString("base64url") },
    "Commande expédiée",
    { publicKey: vapid.getPublicKey("base64url"), privateKey: vapid.getPrivateKey("base64url"), subject: "mailto:a@example.com" },
  );

  const body = Buffer.from(request.body as Uint8Array);
  const salt = body.subarray(0, 16), serverKey = body.subarray(21, 86), cipher = body.subarray(86);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), browser.getPublicKey(), serverKey]);
  const secret = Buffer.from(hkdfSync("sha256", browser.computeSecret(serverKey), auth, info, 32));
  const key = Buffer.from(hkdfSync("sha256", secret, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", secret, salt, "Content-Encoding: nonce\0", 12));
  const decipher = createDecipheriv("aes-128-gcm", key, nonce);
  decipher.setAuthTag(cipher.subarray(-16));
  const clear = Buffer.concat([decipher.update(cipher.subarray(0, -16)), decipher.final()]);
  assert.equal(clear.subarray(0, -1).toString(), "Commande expédiée");

  const [header, claims, signature] = request.headers.Authorization.match(/t=([^,]+)/)![1].split(".");
  const point = vapid.getPublicKey();
  const publicKey = createPublicKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") },
  });
  assert.ok(verify("sha256", Buffer.from(`${header}.${claims}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
});

test("refuse les adresses qui ne sont pas des services de push", () => {
  assert.ok(isPushEndpoint("https://web.push.apple.com/abc"));
  assert.ok(!isPushEndpoint("https://evil.example/abc"));
  assert.ok(!isPushEndpoint("http://fcm.googleapis.com/x"));
});
