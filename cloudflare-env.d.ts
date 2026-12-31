import type { D1Database, Fetcher, R2Bucket } from "@cloudflare/workers-types";

declare global {
  interface CloudflareEnv {
    DB: D1Database;
    MEDIA?: R2Bucket;
    ASSETS: Fetcher;
    /** Mot de passe unique de l'admin. */
    ADMIN_PASSWORD?: string;
    BREVO_API_KEY?: string;
    /** Liste Brevo où ranger les inscrits à la newsletter. */
    BREVO_LIST_ID?: string;
    EMAIL_MODE?: "sandbox" | "live";
    EMAIL_FROM?: string;
    /** Adresse qui reçoit les alertes de commande. */
    ADMIN_EMAIL?: string;
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    DISCORD_ORDERS_WEBHOOK_URL?: string;
  }
}

export {};
