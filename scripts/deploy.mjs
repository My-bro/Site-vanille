// Met la boutique en ligne sur Cloudflare. À lancer après `opennextjs-cloudflare build`.
// Crée la base et le stockage s'ils manquent, puis migre, déploie et transmet les secrets.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const CONFIG = "wrangler.jsonc";
const DATABASE = "site-vanille";
const BUCKET = "site-vanille-media";
const SECRETS = [
  "ADMIN_PASSWORD",
  "ADMIN_EMAIL",
  "BREVO_API_KEY",
  "BREVO_LIST_ID",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
  "DISCORD_ORDERS_WEBHOOK_URL",
];

const run = (command, args, options = {}) => spawnSync("npx", [command, ...args], { encoding: "utf8", shell: process.platform === "win32", ...options });

function must(command, args, options = { stdio: "inherit" }) {
  const result = run(command, args, options);
  if (result.status !== 0) {
    if (result.stderr) console.error(result.stderr);
    throw new Error(`Échec : ${command} ${args.join(" ")}`);
  }
  return result.stdout;
}

const findDatabase = () => {
  const output = must("wrangler", ["d1", "list", "--json"], {});
  return JSON.parse(output.slice(output.indexOf("["))).find((database) => database.name === DATABASE)?.uuid;
};

const original = readFileSync(CONFIG, "utf8");

try {
  let id = findDatabase();
  if (!id) {
    // Les données des clients restent dans l'Union européenne.
    must("wrangler", ["d1", "create", DATABASE, "--jurisdiction", "eu"], {});
    id = findDatabase();
  }
  if (!id) throw new Error("La base D1 vient d'être créée mais reste introuvable. Relancez le déploiement.");

  const name = `"database_name": "${DATABASE}"`;
  if (!original.includes(name)) throw new Error(`${name} est introuvable dans ${CONFIG}.`);
  let config = original.replace(name, `${name}, "database_id": "${id}"`);

  const hasBucket =
    run("wrangler", ["r2", "bucket", "info", BUCKET]).status === 0 ||
    run("wrangler", ["r2", "bucket", "create", BUCKET]).status === 0;
  if (!hasBucket) {
    // R2 s'active une fois dans le tableau de bord. La boutique marche sans, hors envoi de photos.
    console.log("::warning::R2 n'est pas activé sur ce compte Cloudflare : l'envoi de photos depuis l'admin restera coupé.");
    const without = config.replace(/^\s*"r2_buckets":.*\r?\n/m, "");
    if (without === config) throw new Error(`La ligne r2_buckets est introuvable dans ${CONFIG}.`);
    config = without;
  }
  writeFileSync(CONFIG, config);

  must("wrangler", ["d1", "migrations", "apply", DATABASE, "--remote"]);
  must("opennextjs-cloudflare", ["deploy"]);

  const present = Object.fromEntries(SECRETS.filter((key) => process.env[key]).map((key) => [key, process.env[key]]));
  if (Object.keys(present).length) {
    // Par l'entrée standard : les valeurs n'apparaissent ni dans les arguments ni dans le journal.
    must("wrangler", ["secret", "bulk"], { input: JSON.stringify(present), stdio: ["pipe", "ignore", "pipe"] });
    console.log(`Secrets transmis : ${Object.keys(present).join(", ")}`);
  }
  if (!present.ADMIN_PASSWORD) console.log("::warning::ADMIN_PASSWORD n'est pas dans les secrets GitHub : l'admin reste fermé si le Worker ne l'a pas déjà.");
} finally {
  writeFileSync(CONFIG, original);
}
