# Site vanille

Boutique de vanille de Madagascar et d'épices, pensée d'abord pour le téléphone.
Next.js, shadcn/ui, Cloudflare Workers, base D1, photos R2, e-mails Brevo.

| Adresse | Contenu |
| --- | --- |
| `/` et `/boutique` | Accueil et catalogue |
| `/vanille-de-madagascar` | Landing sur la vanille |
| `/c/nom-du-createur` | Page d'un influenceur, code appliqué tout seul |
| `/commande`, `/suivi` | Commande sans compte, suivi du colis |
| `/admin` | Commandes, produits, créateurs, livraison, e-mails |

## Démarrer sur son ordinateur

```bash
npm install
npm run secrets    # crée .dev.vars et copie le mot de passe admin dans le presse-papiers
npm run db:local   # crée la base locale avec le catalogue de départ
npm run dev        # http://localhost:3000
```

`npm run preview` lance le site dans le vrai moteur de Cloudflare.
`npm run lint`, `npm run typecheck` et `npm test` font les vérifications.

## Mettre en ligne

Chaque fusion dans `main` déploie toute seule, dès que ces secrets existent dans
GitHub (Settings, Secrets and variables, Actions) :

| Secret | Obligatoire | Rôle |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | oui | Jeton avec les droits Workers Scripts, D1 et Workers R2 Storage en modification |
| `CLOUDFLARE_ACCOUNT_ID` | oui | Identifiant du compte Cloudflare |
| `ADMIN_PASSWORD` | oui | Mot de passe de `/admin`, sans lui l'admin reste fermé |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | non | Notifications push, à reprendre de `.dev.vars` |
| `ADMIN_EMAIL` | non | Adresse prévenue à chaque commande payée |
| `BREVO_API_KEY`, `BREVO_LIST_ID` | non | E-mails et liste d'inscrits |
| `DISCORD_ORDERS_WEBHOOK_URL` | non | Annonce des commandes dans Discord |

Le premier déploiement crée la base (données gardées dans l'Union européenne) et
le stockage des photos. Activez R2 une fois dans le tableau de bord Cloudflare :
sans lui, la boutique marche mais l'envoi de photos depuis l'admin est coupé.

Changer les clés VAPID coupe les notifications des appareils déjà inscrits.

## Relier la suite

**Brevo.** Sans clé, chaque e-mail est écrit et visible dans `/admin/plus/messages`,
rien ne part. Avec une clé et `EMAIL_MODE` à `sandbox`, Brevo vérifie sans envoyer.
Pour envoyer : validez le domaine chez Brevo, puis mettez `EMAIL_FROM` à une adresse
de ce domaine et `EMAIL_MODE` à `live` dans `wrangler.jsonc`.

**Paiement.** Tout est dans `src/lib/payments.ts`. Un prestataire renvoie l'adresse
où payer, et son webhook appelle `markPaid`. Stock, e-mails et notifications suivent.
Tant que le paiement est une démonstration, un bandeau le dit et les moteurs de
recherche sont tenus à l'écart.

**Livraison.** Modes, tarifs, seuil offert et délais se règlent dans `/admin/plus/livraison`.

## Personnaliser

**Le nom.** `src/lib/brand.ts` pour le site, les e-mails et l'admin. L'icône est dans
`src/app/icon.svg`, `src/app/apple-icon.png` et `public/icone-*.png`.

**Les photos des produits et des créateurs.** Depuis l'admin, même au téléphone.

**Les photos des pages.** Elles sont décrites dans `photos/` et préparées par
`scripts/photos.mjs`. Gardez les mêmes noms et tout le site suit.

**La police des titres.** « Gousse » est dessinée par `scripts/police.py` : chaque trait est une gousse,
avec son crochet et sa pointe. Modifiez un tracé, relancez le script, et `src/fonts/gousse.woff2` est refait.

**Les prix, stocks et textes de départ** sont des exemples, à vérifier dans l'admin.

## Avant d'ouvrir

- Remplacer les mentions « À compléter » des pages légales et les faire valider.
- Relier un vrai paiement.
- Choisir un médiateur de la consommation.

Les annonces Discord sont décrites dans [`.github/discord`](.github/discord/README.md).
