// Prépare .dev.vars : mot de passe admin et clés des notifications push.
// Une valeur déjà présente n'est jamais remplacée, et aucune n'est affichée.
import { spawnSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = ".dev.vars";

if (process.env.CI) {
  console.error("À lancer sur votre machine, pas dans une CI.");
  process.exit(1);
}

const current = existsSync(FILE) ? readFileSync(FILE, "utf8") : "";
const read = (text, name) => text.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");

const additions = [];
const add = (name, value) => additions.push(`${name}=${value}`);

if (!read(current, "ADMIN_PASSWORD")) add("ADMIN_PASSWORD", randomBytes(18).toString("base64url"));

const hasPublic = Boolean(read(current, "VAPID_PUBLIC_KEY"));
const hasPrivate = Boolean(read(current, "VAPID_PRIVATE_KEY"));
if (!hasPublic && !hasPrivate) {
  const pair = createECDH("prime256v1");
  pair.generateKeys();
  // La clé privée peut commencer par des zéros : on complète toujours à 32 octets.
  const secret = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
  add("VAPID_PUBLIC_KEY", pair.getPublicKey("base64url"));
  add("VAPID_PRIVATE_KEY", secret.toString("base64url"));
} else if (hasPublic !== hasPrivate) {
  console.error(`Une seule des deux clés VAPID est dans ${FILE}. Elles vont par paire : retirez-la puis relancez.`);
  process.exit(1);
}

let content = current;
if (additions.length) {
  content = `${current}${current && !current.endsWith("\n") ? "\n" : ""}${additions.join("\n")}\n`;
  writeFileSync(FILE, content, { mode: 0o600 });
  chmodSync(FILE, 0o600);
  console.log(`Ajouté dans ${FILE} : ${additions.map((line) => line.split("=")[0]).join(", ")}`);
} else {
  console.log(`${FILE} est déjà complet, rien n'a changé.`);
}

const password = read(content, "ADMIN_PASSWORD");
const copied = [["pbcopy"], ["clip"], ["clip.exe"], ["wl-copy"], ["xclip", "-selection", "clipboard"]].some(([command, ...args]) => {
  const result = spawnSync(command, args, { input: password, stdio: ["pipe", "ignore", "ignore"], timeout: 3000 });
  return !result.error && result.status === 0;
});
console.log(
  copied
    ? "Le mot de passe admin est dans votre presse-papiers."
    : `Presse-papiers introuvable. Le mot de passe admin est dans ${FILE}, ligne ADMIN_PASSWORD.`,
);
