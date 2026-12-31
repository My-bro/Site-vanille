<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## La boutique

- Textes, commentaires et commits en français, sans tiret cadratin.
- Mobile d'abord : cibles de 44 px, champs en 16 px, actions en bas de l'écran.
- Animations : seulement `transform` et `opacity`, de préférence liées au défilement en CSS. Pas d'écouteur de défilement ni de flou en arrière-plan.
- Montants en centimes. Le navigateur n'envoie que des identifiants et des quantités : `src/lib/orders.ts` recalcule tout.
- Tout changement d'état de commande passe par `changeStatus`, qui gère stock, e-mails, push et Discord.
- Chaque page et chaque action de l'admin commence par `requireAdmin()`.
- Le nom de la marque se lit dans `src/lib/brand.ts`, jamais en dur.
- Ne pas inventer d'avis, de certification ni de producteur.
- Une migration déjà déployée ne se modifie pas : en ajouter une nouvelle dans `migrations/`.
