-- La gousse entière avant le gros plan, et des accroches qui disent ce que la photo ne montre pas.
-- Ne touche pas aux fiches déjà modifiées dans l'admin.
UPDATE products SET photos = '["gousses-hero","gousse-crosse","gousse-peau"]' WHERE slug = 'gousses-grand-cru' AND photos = '["gousse-crosse","gousses-hero","gousse-peau"]';
UPDATE products SET photos = '["recolte","gousses-graines"]' WHERE slug = 'gousses-a-infuser' AND photos = '["gousses-graines","recolte"]';
UPDATE products SET tagline = 'Plus de 20 cm, lourdes de grains. Une demi-gousse suffit pour 50 cl de crème.' WHERE slug = 'gousses-grand-cru' AND tagline = 'Les plus longues du tri, plus de 20 cm, lourdes de grains.';
UPDATE products SET tagline = 'Plus sèches, plus fines. Pour un rhum, un sucre ou un extrait maison.' WHERE slug = 'gousses-a-infuser' AND tagline = 'Plus sèches, plus fines, parfaites pour un rhum, un sucre ou un extrait maison.';
UPDATE products SET tagline = 'Des gousses fendues, de l’alcool, du temps. Rien d’autre pour le goût.' WHERE slug = 'extrait-de-vanille' AND tagline = 'Une macération longue de gousses, avec les grains au fond du flacon.';
UPDATE products SET tagline = 'Douces, sucrées, à peine poivrées. À écraser entre les doigts sur un poisson cru.' WHERE slug = 'baies-roses' AND tagline = 'Douces, sucrées, à peine poivrées. Superbes sur un poisson cru.';
