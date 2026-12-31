// Transforme un événement GitHub Actions en message Discord. Aucune dépendance.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const COLORS = {
  vanilla: 0xc8a27a,
  brown: 0x6b4226,
  success: 0x2e9e5b,
  failure: 0xd64545,
  neutral: 0x8a8a8a,
};

// Une identité par type de message. Discord télécharge les images depuis ce dépôt public.
const AVATARS =
  "https://raw.githubusercontent.com/My-bro/Site-vanille/main/.github/discord/avatars";
const IDENTITIES = {
  pr: { username: "Vanille PR", avatar_url: `${AVATARS}/pr.png` },
  ci: { username: "Vanille CI/CD", avatar_url: `${AVATARS}/ci-cd.png` },
  routine: { username: "Vanille Routines", avatar_url: `${AVATARS}/routines.png` },
};

function identity(eventName, event) {
  if (eventName.startsWith("pull_request")) return IDENTITIES.pr;
  // Une CI ou un déploiement part d'un push ou d'une PR, le reste est une routine.
  const ci = ["push", "pull_request"].includes(event.workflow_run?.event);
  return ci ? IDENTITIES.ci : IDENTITIES.routine;
}

const cut = (text, max) => {
  const value = String(text ?? "").trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};

const embed = ({ title, url, description, color, author, fields = [] }) => ({
  title: cut(title, 256),
  ...(url && { url }),
  ...(description && { description: cut(description, 600) }),
  color,
  ...(author && {
    author: { name: cut(author.login, 256), icon_url: author.avatar_url },
  }),
  fields: fields.map(([name, value]) => ({
    name,
    value: cut(value, 1024) || "Aucun",
    inline: true,
  })),
  timestamp: new Date().toISOString(),
});

function pullRequest({ action, pull_request: pr, sender }) {
  const states = {
    opened: pr.draft
      ? ["📝 PR en brouillon", COLORS.neutral]
      : ["🌱 Nouvelle PR", COLORS.vanilla],
    reopened: ["🔄 PR rouverte", COLORS.vanilla],
    ready_for_review: ["👀 PR prête à relire", COLORS.vanilla],
    closed: pr.merged
      ? ["✅ PR fusionnée", COLORS.success]
      : ["🚫 PR fermée sans fusion", COLORS.neutral],
  };
  if (!states[action]) return null;
  const [label, color] = states[action];
  return embed({
    title: `${label} : #${pr.number} ${pr.title}`,
    url: pr.html_url,
    color,
    author: sender,
    fields: [
      ["Branche", `${pr.head.ref} → ${pr.base.ref}`],
      ["Changements", `+${pr.additions} / -${pr.deletions}, fichiers : ${pr.changed_files}`],
    ],
  });
}

function review({ action, review: item, pull_request: pr }) {
  const states = {
    approved: ["👍 PR approuvée", COLORS.success],
    changes_requested: ["✏️ Modifications demandées", COLORS.failure],
  };
  const state = states[item.state?.toLowerCase()];
  if (action !== "submitted" || !state) return null;
  return embed({
    title: `${state[0]} : #${pr.number} ${pr.title}`,
    url: item.html_url,
    description: item.body,
    color: state[1],
    author: item.user,
  });
}

const TRIGGERS = {
  schedule: "Planifié",
  push: "Push",
  workflow_dispatch: "Lancé à la main",
  pull_request: "PR",
};

function routine({ workflow_run: run, repository }) {
  const failed = ["failure", "timed_out", "startup_failure"].includes(run.conclusion);
  const succeeded = run.conclusion === "success";
  const onMain =
    run.event === "schedule" ||
    run.event === "workflow_dispatch" ||
    (run.event === "push" && run.head_branch === repository.default_branch);
  // Un succès sur une PR n'apprend rien : seuls les échecs y sont annoncés.
  if (!failed && !(succeeded && onMain)) return null;

  const seconds = Math.max(
    0,
    Math.round((Date.parse(run.updated_at) - Date.parse(run.run_started_at)) / 1000),
  );
  return embed({
    title: `${failed ? "❌ Échec" : "✅ Réussi"} : ${run.name}`,
    url: run.html_url,
    description: run.display_title,
    color: failed ? COLORS.failure : COLORS.success,
    fields: [
      ["Déclencheur", TRIGGERS[run.event] ?? run.event],
      ["Branche", run.head_branch],
      ["Durée", seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`],
    ],
  });
}

function manual({ inputs, sender }) {
  return embed({
    title: inputs.title,
    description: inputs.message,
    color: COLORS[inputs.status] ?? COLORS.brown,
    author: sender,
  });
}

const BUILDERS = {
  pull_request: pullRequest,
  pull_request_review: review,
  workflow_run: routine,
  workflow_dispatch: manual,
};

export function buildMessage(eventName, event) {
  const result = BUILDERS[eventName]?.(event);
  if (!result) return null;
  return {
    ...identity(eventName, event),
    embeds: [result],
    // Un titre de PR ne doit jamais pouvoir notifier tout le serveur.
    allowed_mentions: { parse: [] },
  };
}

export async function send(url, message, { fetchFn = fetch, attempts = 4, wait = 1000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetchFn(`${url}?wait=true`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (response.ok) return;
    const body = await response.text();
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === attempts) {
      throw new Error(`Discord a répondu ${response.status} : ${cut(body, 300)}`);
    }
    const seconds = Number(response.headers.get("retry-after")) || attempt;
    await new Promise((resolve) => setTimeout(resolve, seconds * wait));
  }
}

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const message = buildMessage(process.env.GITHUB_EVENT_NAME, event);
  if (!message) return console.log("Rien à annoncer pour cet événement.");
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) {
    // Aussi le cas des PR venant d'un fork ou de Dependabot, sans accès aux secrets.
    return console.log("::warning::DISCORD_WEBHOOK_URL absent, message non envoyé.");
  }
  await send(url, message);
  console.log(`Envoyé : ${message.embeds[0].title}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
