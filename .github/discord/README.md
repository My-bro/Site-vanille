# Bot Discord

Annonce l'activité du dépôt dans le salon Discord `github`.

| Événement | Annoncé |
| --- | --- |
| PR ouverte, rouverte, prête, fusionnée, fermée | Toujours |
| Relecture | Approbation ou modifications demandées |
| Routine en échec (CI, déploiement, tâche planifiée) | Toujours |
| Routine réussie | Si planifiée, lancée à la main ou sur la branche principale |

## Branchement

1. Discord : salon `github`, Modifier le salon, Intégrations, Webhooks, Nouveau webhook, Copier l'URL.
2. GitHub : Settings, Secrets and variables, Actions, secret `DISCORD_WEBHOOK_URL`.
3. Test : Actions, « Notifications Discord », Run workflow.

L'URL du webhook est un secret : ne jamais la mettre dans le code.
Les PR venant d'un fork ou de Dependabot n'ont pas accès au secret et ne sont pas annoncées.

Tests : `node --test .github/discord/notify.test.mjs`
