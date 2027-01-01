import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { addFirstFormat, EMAIL, fillCheckout, lastOrder, order, PASSWORD, resetDatabase, signIn, sql, startDiscord, stockOf, type DiscordMock } from "./helpers";

test.describe.configure({ mode: "serial" });

let discord: DiscordMock;
test.beforeAll(async () => {
  resetDatabase();
  discord = await startDiscord();
});
test.afterAll(() => {
  discord.server.close();
});
const problems: string[] = [];
test.beforeEach(async ({ page }) => {
  sql("DELETE FROM rate_limits");
  problems.length = 0;
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  // Base Adresse Nationale : service extérieur, réponse fixe.
  await page.route("https://data.geopf.fr/**", (route) =>
    route.fulfill({ json: { features: [{ properties: { label: "8 Rue des Lilas 69001 Lyon", name: "8 Rue des Lilas", postcode: "69001", city: "Lyon" } }] } }),
  );
});
test.afterEach(() => {
  // Une page introuvable demandée exprès n’est pas une erreur du site.
  expect(problems.filter((problem) => !/404 \(Not Found\)/.test(problem))).toEqual([]);
});

const cart = (page: Page) => page.getByRole("dialog", { name: "Votre panier" });

test.describe("Panier", () => {
  test("ajoute depuis la fiche, change la quantité et suit la livraison offerte", async ({ page }) => {
    await addFirstFormat(page);
    await expect(cart(page).getByText(/Plus que 36,10\s€ pour la livraison offerte/)).toBeVisible();
    for (let i = 0; i < 3; i++) await cart(page).getByRole("button", { name: "Augmenter" }).click();
    await expect(cart(page).getByText("La livraison est offerte")).toBeVisible();
    await expect(cart(page).getByText(/^51,60\s€$/).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Panier, 4 articles" })).toBeVisible();
  });

  test("ajoute en un geste depuis la boutique, puis retire", async ({ page }) => {
    await page.goto("/boutique");
    await page.getByRole("button", { name: /^Ajouter Poivre noir/ }).click();
    await expect(cart(page).getByText("Poivre noir en grains")).toBeVisible();
    await cart(page).getByRole("button", { name: "Retirer l’article" }).click();
    await expect(cart(page).getByText(/Il est vide/)).toBeVisible();
  });
});

test.describe("Commande", () => {
  test("garde la saisie après une erreur et propose des adresses", async ({ page }) => {
    await addFirstFormat(page);
    await page.goto("/commande");
    await page.getByLabel("Prénom").fill("Camille");
    await page.getByLabel("E-mail", { exact: true }).fill("camille@");
    await page.getByLabel("Numéro et rue").pressSequentially("8 rue des li");
    await page.getByRole("button", { name: "8 Rue des Lilas 69001 Lyon" }).click();
    await expect(page.getByLabel("Code postal")).toHaveValue("69001");
    await expect(page.getByLabel("Ville")).toHaveValue("Lyon");
    await page.getByRole("button", { name: /Commander et payer/ }).click();
    await expect(page.getByText("Vérifiez l’adresse e-mail, par exemple nom@domaine.fr")).toBeVisible();
    await expect(page.getByText("Indiquez votre nom")).toBeVisible();
    await expect(page.getByLabel("Prénom")).toHaveValue("Camille");
    await expect(page.getByLabel("Numéro et rue")).toHaveValue("8 Rue des Lilas");
  });

  test("un paiement refusé rend le stock et garde le panier", async ({ page }) => {
    const before = stockOf(1);
    await addFirstFormat(page);
    await order(page, "refusé");
    await expect(page.getByText(/rien n’a été débité/)).toBeVisible();
    await expect(page.getByLabel("Prénom")).toBeVisible();
    expect(lastOrder().status).toBe("cancelled");
    expect(stockOf(1)).toBe(before);
  });

  test("refuse une quantité supérieure au stock", async ({ page }) => {
    await addFirstFormat(page);
    sql("UPDATE variants SET stock = 1 WHERE id = 1");
    await cart(page).getByRole("button", { name: "Augmenter" }).click();
    await page.goto("/commande");
    await expect(page.getByText(/nous avons ajusté votre panier/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Commander et payer 16,80/ })).toBeVisible();
    sql("UPDATE variants SET stock = 40 WHERE id = 1");
  });
});

test.describe("Admin", () => {
  test("tout est fermé sans connexion", async ({ page }) => {
    for (const path of ["", "/commandes", "/commandes/1", "/produits", "/produits/1", "/createurs", "/createurs/nouveau", "/plus", "/plus/livraison", "/plus/paiement", "/plus/messages", "/plus/messages/1", "/plus/notifications", "/plus/clients"]) {
      await page.goto(`/admin${path}`);
      await expect(page, path).toHaveURL(/\/admin\/connexion$/);
    }
    await page.getByLabel("Mot de passe").fill("faux");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  });

  test("une action envoyée après la fin de session est refusée", async ({ page, context }) => {
    await signIn(page);
    await page.goto("/admin/produits/1");
    await context.clearCookies();
    await page.getByLabel("Nom", { exact: true }).fill("Piraté");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(/\/admin\/connexion$/);
    expect(sql("SELECT name FROM products WHERE id = 1")[0].name).toBe("Gousses Gourmet");
  });

  test("bloque les essais de mot de passe répétés", async ({ page }) => {
    await page.goto("/admin/connexion");
    sql("INSERT INTO rate_limits SELECT 'login:' || 'x', 1, 0");
    for (let i = 0; i < 9; i++) {
      await page.getByLabel("Mot de passe").fill(i === 8 ? PASSWORD : "faux");
      const answered = page.waitForResponse((response) => response.request().method() === "POST");
      await page.getByRole("button", { name: "Se connecter" }).click();
      await answered;
    }
    await expect(page.getByText(/Trop d’essais/)).toBeVisible();
  });
});

test.describe("Créateur, de la page à la commission", () => {
  test("se crée dans l’admin", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/createurs/nouveau");
    await page.getByLabel("Nom affiché").fill("Léa Cuisine");
    await page.getByLabel("Code", { exact: true }).fill("lea10");
    await page.getByLabel("Commission (%)").fill("12");
    await page.getByLabel("Gousses Grand Cru").check();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("heading", { name: "Léa Cuisine" })).toBeVisible();
  });

  test("applique son code, compte la visite et la vente", async ({ page }) => {
    await page.goto("/c/lea-cuisine");
    await expect(page.getByText("Collaboration commerciale")).toBeVisible();
    await expect(page.getByText(/Code LEA10 appliqué/)).toBeVisible();
    await expect(page.locator("#selection article")).toHaveCount(1);
    await expect.poll(() => sql("SELECT count FROM creator_visits")[0]?.count).toBe(1);

    const before = stockOf(1);
    discord.messages.length = 0;
    await addFirstFormat(page);
    await order(page, "accepté");
    await expect(page.getByRole("heading", { name: "Merci Camille, c’est confirmé" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Panier", exact: true }).first()).toBeVisible();
    const placed = lastOrder();
    // 12,90 € moins 10 %, plus 3,90 € de livraison ; 12 % de commission sur 11,61 €.
    expect(placed).toMatchObject({ status: "paid", total: 1551, commission: 139, creator_id: 1 });
    expect(stockOf(1)).toBe(before - 1);

    await expect.poll(() => discord.messages.length).toBe(2);
    const sent = discord.messages.join();
    expect(sent).toContain("Nouvelle commande");
    expect(sent).toContain("Commande payée");
    for (const secret of ["Camille", EMAIL, "Lilas", "69001", "Lyon", placed.token]) expect(sent).not.toContain(secret);

    await expect.poll(() => sql("SELECT recipient FROM emails WHERE status = 'preview' ORDER BY recipient").map((row) => row.recipient)).toEqual(["admin@example.com", EMAIL]);
    await expect.poll(() => sql("SELECT kind FROM notifications").length).toBe(1);
  });

  test("un lien ?code= suffit, un code inconnu est refusé", async ({ page }) => {
    await page.goto("/boutique?code=lea10");
    await expect(page.getByText(/Code LEA10 appliqué/)).toBeVisible();
    await addFirstFormat(page);
    await page.goto("/commande");
    await page.getByText("Voir le panier").click();
    const summary = page.locator("details", { hasText: "Voir le panier" });
    await expect(summary.getByText(/-1,29\s€/)).toBeVisible();
    await summary.getByRole("button", { name: "Retirer le code" }).click();
    await summary.getByText("J’ai un code").click();
    await summary.getByLabel("Code", { exact: true }).fill("RIEN");
    await summary.getByRole("button", { name: "Appliquer" }).click();
    await expect(summary.getByText("Ce code n’existe pas ou n’est plus actif.")).toBeVisible();
  });
});

test.describe("Vie d’une commande", () => {
  test("va jusqu’à la livraison et prévient le client", async ({ page }) => {
    const { id, token } = lastOrder();
    await signIn(page);
    await page.goto(`/admin/commandes/${id}`);
    await page.getByRole("button", { name: "Commencer la préparation" }).click();
    await expect(page.getByText("En préparation").first()).toBeVisible();
    await page.getByLabel(/Numéro de suivi/).fill("6A123456789");
    await page.getByRole("button", { name: "Marquer comme expédiée" }).click();
    await page.getByRole("button", { name: "Marquer comme livrée" }).click();
    await expect(page.getByRole("button", { name: "Marquer comme remboursée" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Marquer comme livrée" })).toHaveCount(0);
    await expect.poll(() => sql("SELECT subject FROM emails WHERE recipient = ?", EMAIL).map((row) => row.subject)).toEqual(["Commande 1002 confirmée", "Commande 1002 expédiée", "Commande 1002 livrée"]);
    await page.goto(`/suivi/${token}`);
    await expect(page.getByText("6A123456789")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Votre colis est livré" })).toBeVisible();

    const stock = stockOf(1);
    discord.messages.length = 0;
    await page.goto(`/admin/commandes/${id}`);
    await page.getByRole("button", { name: "Marquer comme remboursée" }).click();
    await expect.poll(() => lastOrder().status).toBe("refunded");
    expect(stockOf(1), "un colis déjà parti ne revient pas en stock").toBe(stock);
    await expect.poll(() => discord.messages.join()).toContain("remboursée");
    expect(discord.messages.join()).not.toContain("Camille");
  });

  test("un remboursement avant l’envoi rend le stock", async ({ page }) => {
    await addFirstFormat(page);
    await order(page, "accepté");
    const stock = stockOf(1);
    await signIn(page);
    await page.goto(`/admin/commandes/${lastOrder().id}`);
    await page.getByRole("button", { name: "Marquer comme remboursée" }).click();
    await expect.poll(() => stockOf(1)).toBe(stock + 1);
  });

  test("une commande jamais payée rend son stock", async ({ page }) => {
    const before = stockOf(1);
    await addFirstFormat(page);
    await page.goto("/commande");
    await fillCheckout(page);
    await page.getByRole("button", { name: /Commander et payer/ }).click();
    await page.waitForURL(/paiement-test/);
    expect(stockOf(1)).toBe(before - 1);
    sql("UPDATE orders SET created_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", lastOrder().id);
    await signIn(page);
    await expect.poll(() => stockOf(1)).toBe(before);
  });
});

test.describe("Catalogue", () => {
  test("prévient du retour en stock", async ({ page }) => {
    await page.goto("/produit/feve-tonka");
    await page.getByLabel("Votre e-mail").first().fill("attente@example.com");
    await page.getByRole("button", { name: "Me prévenir", exact: true }).click();
    await expect(page.getByText("Nous vous écrirons dès son retour.")).toBeVisible();
    await signIn(page);
    await page.goto("/admin/produits/10");
    await page.getByLabel("Stock").fill("8");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await expect.poll(() => sql("SELECT subject FROM emails WHERE recipient = 'attente@example.com'").map((row) => row.subject)).toEqual(["Fève tonka est de retour"]);
    expect(sql("SELECT * FROM stock_alerts")).toEqual([]);
  });

  test("modifie prix, stock et formats sans perdre une vente", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/produits/6");
    await expect(page.getByLabel("Stock")).toHaveValue("40");
    sql("UPDATE variants SET stock = stock - 3 WHERE product_id = 6");
    await page.getByLabel("Stock").fill("50");
    await page.getByLabel("Prix (€)").fill("7,50");
    await page.getByRole("button", { name: "Ajouter un format" }).click();
    await page.getByLabel("Format").nth(1).fill("Sachet de 100 g");
    await page.getByLabel("Prix (€)").nth(1).fill("12,90");
    await page.getByLabel("Poids (g)").nth(1).fill("100");
    await page.getByLabel("Stock").nth(1).fill("5");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Enregistré")).toBeVisible();
    expect(sql("SELECT price, stock FROM variants WHERE product_id = 6 ORDER BY position")).toEqual([{ price: 750, stock: 47 }, { price: 1290, stock: 5 }]);
    await expect(page.getByLabel("Stock").first()).toHaveValue("47");
    await page.getByRole("button", { name: "Retirer", exact: true }).nth(1).click();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect.poll(() => sql("SELECT id FROM variants WHERE product_id = 6").length).toBe(1);
    // La base change avant l’écran : on repart d’une page à jour avant de ressaisir.
    await page.reload();
    await page.getByLabel("Prix (€)").fill("abc");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByText("Vérifiez les prix, par exemple 12,90")).toBeVisible();
  });

  test("crée un produit avec sa photo", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/produits/nouveau");
    await page.getByLabel("Nom", { exact: true }).fill("Vanille givrée");
    await page.getByLabel("Format").fill("Tube de 2");
    await page.getByLabel("Prix (€)").fill("29");
    await page.getByLabel("Poids (g)").fill("8");
    await page.getByLabel("Stock").fill("3");
    await page.locator('input[type="file"]').setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: readFileSync("public/icone-512.png") });
    await expect(page.getByAltText("Photo 1")).toBeVisible();
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await page.waitForURL(/\/admin\/produits\/\d+$/);
    await page.goto("/produit/vanille-givree");
    const photo = page.locator("main img").first();
    await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText("Plus que 3 en stock.")).toBeVisible();
  });

  test("règle la livraison", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/plus/livraison");
    await page.getByLabel("Prix (€)").first().fill("4,20");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(page.getByText("Enregistré")).toBeVisible();
    await page.goto("/livraison");
    await expect(page.getByText(/4,20\s€/).first()).toBeVisible();
  });
});

test.describe("Service client", () => {
  test("retrouve une commande et enregistre une rétractation", async ({ page }) => {
    await page.goto("/suivi");
    await page.getByLabel("Numéro de commande").fill("1002");
    await page.getByLabel("E-mail de la commande").fill("autre@example.com");
    await page.getByRole("button", { name: "Voir ma commande" }).click();
    await expect(page.getByText(/Aucune commande ne correspond/)).toBeVisible();
    await page.getByLabel("E-mail de la commande").fill(EMAIL);
    await page.getByRole("button", { name: "Voir ma commande" }).click();
    await page.waitForURL(/\/suivi\/\w+/);

    await page.goto("/retractation");
    await page.getByLabel("Numéro de commande").fill("1002");
    await page.getByLabel("E-mail de la commande").fill(EMAIL);
    await page.getByLabel("Nom et prénom").fill("Camille Test");
    await page.getByRole("button", { name: "Confirmer la rétractation" }).click();
    await expect(page.getByText(/Votre rétractation est enregistrée/)).toBeVisible();
    await expect.poll(() => sql("SELECT id FROM emails WHERE subject LIKE 'Accusé%'").length).toBe(1);
    await signIn(page);
    await page.goto("/admin/commandes/2");
    await page.getByRole("button", { name: "Demande traitée" }).click();
    await expect(page.getByText("Rétractation demandée", { exact: true })).toHaveCount(0);
  });

  test("inscrit à la newsletter une seule fois", async ({ page }) => {
    for (let i = 0; i < 2; i++) {
      await page.goto("/");
      await page.locator("#newsletter-email").fill("lettre@example.com");
      await page.getByRole("button", { name: "S’inscrire" }).click();
      await expect(page.getByText(/C’est noté/)).toBeVisible();
    }
    await expect.poll(() => sql("SELECT id FROM emails WHERE recipient = 'lettre@example.com'").length).toBe(1);
  });
});

test.describe("Accueil", () => {
  test("l’essence coule au défilement, puis la page reprend", async ({ page }) => {
    await page.goto("/");
    const canvas = page.locator("canvas");
    await expect(canvas).toHaveCSS("opacity", "1");
    const buy = page.getByRole("link", { name: /Choisir mes gousses, dès/ });
    await expect(buy).toBeInViewport({ ratio: 1 });
    const seen = () => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL("image/jpeg", 0.3));
    await page.waitForTimeout(3000);
    const before = await seen();
    await page.evaluate(() => scrollTo(0, innerHeight * 2.2));
    await expect(page.getByText("Tout le parfum est là")).toBeVisible();
    await expect(buy).toBeHidden();
    expect(await seen()).not.toBe(before);
    await page.getByRole("heading", { name: "On la marie à la main" }).scrollIntoViewIfNeeded();
    await expect(canvas).not.toBeInViewport();
  });

  test("sans animation demandée, tout tient sur un écran", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("canvas")).toHaveCSS("opacity", "0");
    const height = await page.getByLabel("L’essence de vanille").evaluate((node) => node.clientHeight / innerHeight);
    expect(height).toBeLessThan(1);
  });
});

test.describe("Accueil sur ordinateur", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test("la goutte perle seule, puis descend à chaque cran de molette", async ({ page }) => {
    const missing: string[] = [];
    page.on("response", (response) => { if (response.url().includes("/essence/") && !response.ok()) missing.push(response.url()); });
    await page.goto("/");
    const canvas = page.locator("canvas");
    await expect(canvas).toHaveCSS("opacity", "1");
    const seen = () => canvas.evaluate((node: HTMLCanvasElement) => node.toDataURL("image/jpeg", 0.3));
    /** L’image une fois immobile : deux relevés identiques de suite. */
    const settled = async () => {
      let last = "";
      await expect.poll(async () => { const now = await seen(), same = now === last; last = now; return same; }, { intervals: [400] }).toBe(true);
      return last;
    };

    // Sans toucher à rien, l’essence commence à couler.
    const arrival = await seen();
    await expect.poll(seen).not.toBe(arrival);
    await page.waitForTimeout(3000);

    // Puis chaque cran la fait avancer, sans palier, jusqu’à la fin de la section.
    const pictures = [await settled()];
    const travel = await page.getByLabel("L’essence de vanille").evaluate((node) => node.clientHeight - node.firstElementChild!.clientHeight);
    await page.mouse.move(720, 450);
    for (let notch = 0; notch < 8; notch++) {
      await page.mouse.wheel(0, travel / 8);
      pictures.push(await settled());
    }
    expect(new Set(pictures).size).toBe(pictures.length);
    expect(missing).toEqual([]);
  });
});

test.describe("Mode sombre", () => {
  test("suit le téléphone, puis garde le choix du client", async ({ page }) => {
    const html = page.locator("html");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(html).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Changer de thème" }).first().click();
    await expect(html).not.toHaveClass(/dark/);
    await page.goto("/boutique");
    await expect(html).not.toHaveClass(/dark/);
  });
});

test.describe("Fiche produit", () => {
  test("agrandit une photo et montre la gousse à l’échelle", async ({ page }) => {
    await page.goto("/produit/gousses-gourmet");
    await expect(page.getByRole("img", { name: /Gousse de 16 à 18 cm/ })).toBeVisible();
    await page.getByRole("button", { name: /Agrandir la photo/ }).first().click();
    await page.getByRole("button", { name: "Voir de plus près" }).click();
    await expect(page.getByRole("button", { name: "Revenir à la photo entière" })).toBeVisible();
    await page.getByRole("button", { name: "Fermer" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("Barre du pouce", () => {
  const bar = (page: Page) => page.getByRole("navigation", { name: "Navigation principale" });

  test("reste en bas sur toutes les pages, sauf pendant la commande", async ({ page }) => {
    for (const path of ["/", "/boutique", "/produit/gousses-gourmet", "/vanille-de-madagascar", "/c/lea-cuisine", "/suivi"]) {
      await page.goto(path);
      await expect(bar(page), path).toBeInViewport({ ratio: 1 });
    }
    await page.goto("/commande");
    await expect(bar(page)).toHaveCount(0);
  });

  test("le bouton d’achat se pose juste au-dessus", async ({ page }) => {
    await page.goto("/produit/gousses-gourmet");
    const buy = await page.locator("[data-buy-bar]").boundingBox();
    const nav = await bar(page).boundingBox();
    expect(Math.abs(buy!.y + buy!.height - nav!.y)).toBeLessThanOrEqual(1);
    // En bas de page, rien du pied de page ne reste caché derrière.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const last = await page.locator("footer > p").boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(buy!.y + 1);
  });
});

test.describe("Tenue à l’écran", () => {
  const shop = ["/", "/boutique", "/boutique?rayon=epices", "/produit/gousses-gourmet", "/produit/feve-tonka", "/vanille-de-madagascar", "/c/lea-cuisine", "/commande", "/suivi", "/retractation", "/livraison", "/conditions", "/mentions-legales", "/confidentialite", "/credits"];
  const admin = ["/admin", "/admin/commandes?etat=toutes", "/admin/commandes/2", "/admin/produits", "/admin/produits/1", "/admin/createurs", "/admin/createurs/1", "/admin/plus", "/admin/plus/livraison", "/admin/plus/paiement", "/admin/plus/messages", "/admin/plus/notifications", "/admin/plus/clients"];

  /** Débordement horizontal, puis boutons et champs de moins de 44 px. */
  const check = async (page: Page, path: string) => {
    const report = await page.evaluate(() => {
      const small = [...document.querySelectorAll<HTMLElement>("button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), nav a, summary")].filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 1 && box.height > 1 && (box.height < 43.5 || box.width < 43.5) && element.role !== "switch" && !element.closest("label, [data-chart], nextjs-portal");
      });
      return { overflow: document.documentElement.scrollWidth - innerWidth, small: small.map((element) => `${element.tagName} ${element.getAttribute("aria-label") ?? element.textContent}`.slice(0, 60)) };
    });
    expect(report, path).toEqual({ overflow: 0, small: [] });
  };

  for (const width of [360, 390]) {
    test(`boutique et admin à ${width} px`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.setViewportSize({ width, height: 780 });
      await addFirstFormat(page);
      for (const path of shop) {
        await page.goto(path);
        await check(page, path);
      }
      await signIn(page);
      for (const path of admin) {
        await page.goto(path);
        await check(page, path);
      }
    });
  }
});

test.describe("Page Madagascar", () => {
  test("une photo en retard monte en fondu, sans surgir", async ({ page }) => {
    await page.route("**/photos/foret-*", async (route) => { await new Promise((done) => setTimeout(done, 1500)); await route.continue(); });
    await page.goto("/vanille-de-madagascar", { waitUntil: "commit" });
    const photo = page.getByRole("img", { name: /forêt/i }).first();
    await expect(photo).toHaveCSS("opacity", "0");
    await expect.poll(async () => { const opacity = Number(await photo.evaluate((node) => getComputedStyle(node).opacity)); return opacity > 0 && opacity < 1; }, { intervals: [40] }).toBe(true);
    await expect(photo).toHaveCSS("opacity", "1");
  });

  test("les photos restent visibles si le script des fondus échoue", async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(window, "visualViewport", { get() { throw new Error("absent"); } }); });
    await page.goto("/vanille-de-madagascar");
    await expect(page.getByRole("img", { name: /forêt/i }).first()).toHaveCSS("opacity", "1");
  });

  test("montre les étapes une à une et recadre la bonne gousse", async ({ page }) => {
    await page.goto("/vanille-de-madagascar");
    await expect(page.getByRole("heading", { name: "Plus d’un an pour une gousse" })).toBeVisible();
    const dry = page.getByRole("button", { name: /Échauder, sécher/ });
    await dry.scrollIntoViewIfNeeded();
    await dry.click();
    await expect(page.getByText(/Soleil le matin, ombre/)).toBeVisible();
    const sign = page.getByRole("button", { name: "Elle brille" });
    await sign.scrollIntoViewIfNeeded();
    await sign.click();
    await expect(page.getByText(/Ce sont ses huiles/)).toBeVisible();
  });
});
