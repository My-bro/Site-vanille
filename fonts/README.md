# Gousse, la police des titres

Dessinée pour la boutique d'après les photos de gousses du site. Chaque fût est une gousse : il s'affine et se renfle, sa tête s'enroule en crosse, son pied s'évase comme l'attache sur la liane. Les points sont des graines.

| Fichier | Rôle |
|---|---|
| `lettres.py` | Le dessin : chaque lettre est une suite de points, de directions et d'épaisseurs |
| `moteur.py` | Transforme ces squelettes en contours lissés |
| `construire.py` | Règle les blancs, ajoute les accents et écrit `src/fonts/gousse.woff2` |

Pour la refabriquer après une modification :

```sh
python3 -m venv .venv && .venv/bin/pip install -r fonts/requirements.txt
.venv/bin/python fonts/construire.py
```

Épaisseur générale : `S` (minuscules), `C` (capitales) et `T` (déliés), en tête de `lettres.py`.
