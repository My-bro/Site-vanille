-- Photos plus cohérentes pour les gousses. Ne touche pas aux produits déjà modifiés dans l'admin.
UPDATE products SET photos = '["gousses-longues","gousse-peau","gousses-graines"]' WHERE slug = 'gousses-gourmet' AND photos = '["gousses-longues","gousses-graines","fleur"]';
UPDATE products SET photos = '["gousse-crosse","gousses-hero","gousse-peau"]' WHERE slug = 'gousses-grand-cru' AND photos = '["gousses-hero","gousses-longues","gousses-graines"]';
UPDATE products SET photos = '["gousses-graines","recolte"]' WHERE slug = 'gousses-a-infuser' AND photos = '["recolte","gousses-vertes"]';
