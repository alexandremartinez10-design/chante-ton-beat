# Banc d'essai musical de MEKUVO

Mesure objectivement la précision de la reconnaissance des mélodies chantées, **avec le moteur actuel du site**
(le bloc `<script id="dsp">` de `index.html`, lu tel quel, sans copie ni modification).
Il sert à vérifier que chaque amélioration du moteur fait vraiment monter le score, et ne casse rien.

Aucune dépendance à installer : Node.js 18 ou plus suffit. Rien n'est envoyé sur Internet.

## Commandes

```sh
node tests/run.mjs                   # tout mesurer, aux 3 réglages de découpage
node tests/run.mjs --reels           # seulement les vrais enregistrements
node tests/run.mjs --fictifs         # seulement les exemples fictifs
node tests/run.mjs --niveaux 1       # un seul réglage (0 Notes tenues, 1 Équilibré, 2 Détaillé)
node tests/run.mjs --detail          # liste chaque erreur, note par note
node --test tests/lib/comparer.test.mjs   # vérifie le calcul des scores lui-même
```

Le rapport lisible est écrit dans `tests/rapport/rapport.md` (et `rapport.json` pour les outils).
Après une amélioration du moteur : relancer `node tests/run.mjs` et comparer le score global réel.

## Organisation

| Chemin | Rôle |
| --- | --- |
| `tests/run.mjs` | Programme principal : lance le moteur, compare, écrit le rapport |
| `tests/melodies/*.json` | Une fiche par enregistrement : notes de référence et informations musicales |
| `tests/audio/` | Les vrais enregistrements en WAV. **Jamais envoyés sur GitHub** (voir plus bas) |
| `tests/lib/moteur.mjs` | Charge le moteur depuis `index.html` et l'appelle comme l'app |
| `tests/lib/comparer.mjs` | Alignement des notes et calcul des erreurs |
| `tests/lib/comparer.test.mjs` | Tests du calcul des scores |
| `tests/lib/wav.mjs`, `notes.mjs` | Lecture WAV, noms de notes |
| `tests/outils/voix-synthese.mjs` | Fabrique les voix **fictives** des exemples |
| `tests/outils/convertir.sh` | Convertit un mémo vocal (m4a, mov, mp3) en WAV (avec ffmpeg) |
| `tests/seuils.json` | Scores des exemples fictifs servant de garde-fou en intégration continue |
| `.github/workflows/banc-essai.yml` | Lance le banc à chaque modification sur GitHub |

## Format d'une fiche (`tests/melodies/xxx.json`)

```json
{
  "id": "reel-02-frere-jacques-lea",
  "titre": "Frère Jacques, 4 premières mesures",
  "fictif": false,
  "audio": "audio/reel-02-frere-jacques-lea.wav",
  "chanteur": { "profil": "fille, 8 ans", "age": "enfant" },
  "conditions": "chambre, iPhone à 20 cm, sans bruit",
  "tempo_bpm": 100,
  "mesure": "4/4",
  "tonalite": { "tonique": "Fa", "mode": "majeur" },
  "transposition_libre": true,
  "reference_a_confirmer": false,
  "notes": [["F4", 1], ["G4", 1], ["A4", 1], ["F4", 1], ["-", 1], ["A4", 1], ["Bb4", 1], ["C5", 2]],
  "remarques": "chanté sur « da da da »"
}
```

| Champ | Obligatoire | Contenu |
| --- | --- | --- |
| `id` | oui | Identifiant unique, idéalement le nom du fichier |
| `titre` | oui | Nom de la mélodie et passage chanté |
| `fictif` | oui | `true` pour une donnée de test inventée, `false` pour un vrai enregistrement |
| `avertissement` | si fictif | Phrase qui rappelle que la donnée est fictive (reprise dans le rapport) |
| `audio` | oui | Chemin du WAV, relatif au dossier `tests/` |
| `notes` | oui | Liste `[note, durée en temps]`. Notes : `C4`, `F#3`, `Bb4` ou `Do4`, `Fa#3`, `Sib4` (Do4 = do du milieu). `"-"` = silence |
| `tempo_bpm` | non | Tempo réel du chant si connu, sinon `null` |
| `tonalite` | non | `{ "tonique": "La", "mode": "majeur" }` |
| `transposition_libre` | non (vrai par défaut) | Le chanteur peut chanter dans une autre tonalité ou octave : la meilleure transposition globale est cherchée |
| `reference_a_confirmer` | non | `true` tant que personne n'a vérifié que les notes de la fiche sont bien celles chantées |
| `chanteur`, `conditions`, `mesure`, `remarques` | non | Informations pour interpréter les résultats |
| `synthese` | fictif seulement | Réglages de la voix de synthèse (vibrato, dérive, bruit…) |

Important : la fiche doit décrire **ce qui a été chanté**, pas la partition complète. Si la personne n'a chanté que
deux phrases, la fiche ne contient que ces deux phrases.

## Ce qui est mesuré

Pour chaque enregistrement et chaque réglage de découpage (0 Notes tenues, 1 Équilibré, 2 Détaillé), avec la
correction des notes réglée sur « Original » (les notes telles que détectées) :

- **notes justes** (%) : notes attendues retrouvées à la bonne hauteur, dans l'ordre ;
- **erreurs de hauteur**, dont celles **à un demi-ton** (erreur typique de justesse) ;
- **erreurs d'octave** ;
- **notes manquantes** et **notes en trop** ;
- **erreurs de segmentation** : *fusions* (deux notes répétées lues comme une seule) et *coupures* (une note tenue coupée en deux) ;
- **durées justes**, **tempo** (juste, double, moitié, faux) et **tonalité** (juste, relative, fausse).

Le score global additionne les notes de tous les enregistrements. **Scores réels et fictifs ne sont jamais mélangés.**

Limite : la comparaison porte sur l'ordre et la hauteur des notes. Le placement rythmique exact n'est jugé
qu'à travers les durées et le tempo.

## Ajouter un vrai enregistrement

1. Enregistrer avec le Dictaphone de l'iPhone, à l'intérieur, sans musique, téléphone à 20-30 cm.
2. Convertir : `sh tests/outils/convertir.sh ~/Downloads/memo.m4a reel-02-frere-jacques-lea`
3. Créer `tests/melodies/reel-02-frere-jacques-lea.json` (copier une fiche existante) avec les notes réellement chantées.
4. Lancer `node tests/run.mjs --reels`.

## Confidentialité

Le dépôt GitHub est **public** et le site est publié à partir de lui. Les vrais enregistrements restent donc dans
`tests/audio/` sur l'ordinateur : `.gitignore` les exclut de GitHub, et `.vercelignore` exclut tout le dossier
`tests/` du site mekuvo.com. Seules les fiches (des notes de musique, pas de voix) sont publiées. Si un jour les
enregistrements doivent être partagés, passer le dépôt en privé ou utiliser un stockage privé.

Conséquence : l'exécution automatique sur GitHub ne mesure que les exemples fictifs. Le score réel se mesure en local.

## Les 20 enregistrements réels à constituer

Proposition : 5 airs du domaine public × 4 voix différentes.

| Air | Passage |
| --- | --- |
| Au clair de la lune | air complet (4 phrases) |
| Frère Jacques | 8 premières mesures |
| À la claire fontaine | premier couplet |
| Ah ! vous dirai-je, maman | première phrase |
| Une souris verte | premier couplet |

Voix : le créateur (homme, grave), un enfant, une femme adulte, un adolescent ou une adolescente.
Pour chaque voix, au moins un enregistrement chanté sur « da da da » et un fredonné bouche fermée, et un sur
cinq avec un léger bruit de fond (pièce de vie), pour mesurer aussi les cas réels moins favorables.

## Exemples fictifs fournis

`fictif-01-gamme`, `fictif-02-frere-jacques`, `fictif-03-notes-tenues` sont des **voix de synthèse** générées
automatiquement à partir de leur fiche. Elles servent à vérifier que le banc fonctionne et à repérer une
régression du moteur en intégration continue. **Leurs scores ne disent rien de la qualité sur de vraies voix.**
