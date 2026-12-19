# Banc d'essai musical de MEKUVO

Mesure objectivement la précision de la reconnaissance des mélodies chantées, **avec le moteur actuel du site**
(le bloc `<script id="dsp">` de `index.html`, lu tel quel, sans copie ni modification).
Il sert à vérifier que chaque amélioration du moteur fait vraiment monter le score, et ne casse rien.

Aucune dépendance à installer : Node.js 18 ou plus suffit (ffmpeg en plus, seulement pour convertir des mémos vocaux).
Rien n'est envoyé sur Internet.

## Commandes

```sh
node tests/run.mjs                        # tout mesurer, aux 3 réglages de découpage
node tests/run.mjs --reels --detail       # vrais enregistrements, erreur par erreur
node tests/run.mjs --fictifs              # exemples fictifs seulement
node tests/run.mjs --niveaux 1            # un seul réglage (0 Notes tenues, 1 Équilibré, 2 Détaillé)
node tests/run.mjs --version "v1 : justesse suivie"   # mesure ET ajoute la version à l'historique
node --test tests/lib/comparer.test.mjs   # vérifie le calcul des scores lui-même (22 tests)

node tests/outils/guide.mjs frere-jacques --voix aigue --tempo 100     # guide à écouter avant de chanter
node tests/outils/nouvelle-fiche.mjs --id reel-10-frere-jacques ...    # créer la fiche d'un enregistrement
```

Rapports : `tests/rapport/rapport.md` (résultats), `tests/rapport/historique.md` (comparaison des versions du moteur),
`tests/rapport/rapport.json` (pour les outils).

**Après chaque amélioration du moteur** : `node tests/run.mjs --version "nom de la version"`, puis lire
`tests/rapport/historique.md`. L'historique (`tests/historique.json`) ne contient que des scores et peut être envoyé sur GitHub.

## Organisation

| Chemin | Rôle |
| --- | --- |
| `tests/run.mjs` | Programme principal : lance le moteur, compare, écrit les rapports et l'historique |
| `tests/references/*.json` | Catalogue des mélodies de référence (notes, rythme, phrases, comment elles ont été vérifiées) |
| `tests/melodies/reels/*.json` | Une fiche par vrai enregistrement |
| `tests/melodies/fictifs/*.json` | Une fiche par exemple fictif (voix de synthèse) |
| `tests/audio/` | Les vrais enregistrements en WAV. **Jamais envoyés sur GitHub** |
| `tests/collecte/plan.csv`, `tests/COLLECTE.md` | Plan et protocole des 20 enregistrements humains |
| `tests/lib/` | Moteur, comparaison, lecture des fiches, WAV, noms de notes, tests du calcul |
| `tests/outils/` | Guide audio, création de fiche, conversion de mémo, voix de synthèse |
| `tests/seuils.json` | Garde-fou de l'intégration continue (scores des fictifs) |
| `tests/historique.json` | Scores de chaque version mesurée du moteur |

## Séparation réel / fictif

Elle est vérifiée à chaque lancement ; une fiche mal rangée arrête le banc.

- `melodies/reels/` : `"fictif": false`, id commençant par `reel-`, audio dans `audio/`.
- `melodies/fictifs/` : `"fictif": true`, id commençant par `fictif-`, un `avertissement`, audio généré dans `.cache/`.
- Les rapports affichent les deux dans des parties distinctes, et les totaux ne sont jamais additionnés.
- L'historique garde les deux séparément. L'intégration continue sur GitHub ne mesure que les fictifs
  (les vrais enregistrements ne sont pas sur GitHub).

## Fiche d'un vrai enregistrement

Créée par `tests/outils/nouvelle-fiche.mjs`, ou à la main :

```json
{
  "id": "reel-10-frere-jacques",
  "titre": "Frère Jacques",
  "fictif": false,
  "audio": "audio/reel-10-frere-jacques.wav",
  "reference": { "melodie": "frere-jacques", "phrases": "1-4" },
  "voix": "medium",
  "chanteur": { "profil": "femme adulte", "age": "adulte" },
  "syllabe": "da",
  "conditions": "salon, calme",
  "guide": { "tempo": 100, "voix": "medium" },
  "tempo_bpm": null,
  "reference_a_confirmer": false,
  "verification": "Réécouté : les notes chantées sont celles de la référence."
}
```

| Champ | Contenu |
| --- | --- |
| `reference` | La mélodie du catalogue et les phrases chantées (`"1-4"` ou `[1, 3]`). La fiche doit décrire **ce qui a été chanté** |
| `notes` | À la place de `reference` : liste `[note, durée en temps]` (`C4`, `F#3`, `Do4`, `Sib3` ; `"-"` = silence) |
| `voix` | `grave`, `medium` ou `aigue` |
| `tempo_bpm` | Tempo réel s'il est connu (métronome), sinon `null` : le rapport calcule le tempo chanté |
| `transposition_libre` | Vrai par défaut : le chanteur peut chanter dans une autre tonalité ou octave |
| `reference_a_confirmer` | `true` tant que personne n'a vérifié, en réécoutant, que les notes chantées sont celles de la référence |
| `verification` | Comment la référence a été vérifiée |

Les mélodies du catalogue (`tests/references/`) ont chacune un champ `verification` qui explique d'où viennent les
notes, et une liste `couvre` (notes répétées, notes longues, petits intervalles…).

## Méthode de comparaison

1. **Transposition globale.** Le chanteur chante rarement dans la tonalité écrite. Le banc essaie tous les décalages
   de -24 à +24 demi-tons et garde le meilleur. C'est **un seul décalage pour tout l'enregistrement** : il change le
   registre, il ne peut pas cacher une erreur sur une note (une note fausse ou à la mauvaise octave reste comptée).
   Le rapport donne le décalage suivant et son nombre de notes justes, pour voir si le choix est net. Exemple : un
   air écrit autour de Do4 et chanté en La autour de La2 donne -15 (une octave plus une tierce mineure plus bas).
2. **Hauteur ET moment.** Une note n'est comptée juste que si elle est à la bonne hauteur **et** au bon moment. Dans une
   phrase, le chanteur est supposé garder un tempo régulier ; entre deux phrases, il peut respirer librement.
   Tolérance : la note chantée doit être plus près de sa place attendue que de celle des notes écrites juste avant
   et juste après (la moitié de l'écart de chaque côté, au moins une double croche du moteur) : plus serré sur des
   croches, plus large sur des blanches. Le tempo et le calage de chaque phrase sont ajustés en trois passes
   (hauteur seule, puis tempo commun, puis tempo propre à chaque phrase). Sans cette règle, sur une mélodie de trois
   notes, les mêmes notes dans le désordre obtenaient 61 % ; avec elle, environ 40 % (voir « score du hasard »).
   Des notes tirées au hasard dans la gamme obtiennent environ 21 % en moyenne (30 % au plus dans 95 % des cas).
3. **Catégories d'erreurs** : fausse note *proche* (voix mesurée à moins d'un demi-ton de la note visée : rattrapable
   par une meilleure correction de justesse) ou *loin* ; erreur d'octave ; note manquante ; note en trop ;
   *fusion* (deux notes répétées lues comme une) ; *coupure* (une note tenue coupée en deux).
4. **Rythme** : attaques à leur place, durées justes, tempo chanté déduit de la place des notes.
5. **Score du hasard** : score des mêmes notes dans un ordre aléatoire. Un résultat proche de ce niveau ne vaut rien.

Correction des notes utilisée : « Original » (notes telles que détectées, sans recalage sur la gamme).

## Ajouter de vrais enregistrements

Voir `tests/COLLECTE.md` : plan des 20 enregistrements, protocole, données personnelles.

## Exemples fictifs fournis

`fictif-01-gamme`, `fictif-02-frere-jacques`, `fictif-03-notes-tenues` sont des **voix de synthèse** générées
automatiquement à partir de leur fiche. Leurs notes de référence sont exactes par construction (la voix est fabriquée
à partir d'elles). Elles servent à vérifier que le banc fonctionne et à repérer une régression du moteur.
**Leurs scores ne disent rien de la qualité sur de vraies voix.**

## Mesure sur Vocadito (base publique, CC BY 4.0)

`node tests/vocadito.mjs` mesure le moteur actuel sur les 40 extraits chantés de Vocadito, dans les trois modes de
découpage, contre les deux annotations humaines, et calcule l'accord entre les deux annotateurs (plafond réaliste).
Les données restent dans `tests/externes/` sur l'ordinateur : voir `tests/externes/LISEZ-MOI.md`.

Comparaison en secondes (`lib/notes-secondes.mjs`), critères usuels de la recherche : début à moins de 50 ms, hauteur
à moins de 50 cents, appariement une note pour une note ; mêmes catégories d'erreurs que le banc (octave, fausse
note, fusion, manquante, coupure, en trop). Le détecteur YIN est aussi mesuré image par image contre la courbe F0
annotée. Rapport : `tests/rapport/vocadito.md` et `vocadito.json`.

## Recherche des réglages de découpage (expérience, moteur inchangé)

`node tests/recherche-segmentation.mjs` cherche sur Vocadito les réglages de `segment()` les plus prometteurs.
index.html n'est que lu : les réglages varient dans une copie en mémoire (`lib/moteur-variable.mjs`), vérifiée
identique au moteur quand rien ne change. Le détecteur YIN n'est jamais modifié.

- Séparation fixée à l'avance, par chanteur : environ 60 % des extraits pour régler, 40 % (d'autres chanteurs) pour
  valider une seule fois à la fin.
- Graine fixe et empreintes du moteur et du script dans le rapport : deux lancements donnent le même résultat.
- Rapport : `tests/rapport/recherche-segmentation.md`. Le réglage choisi n'est appliqué nulle part.
