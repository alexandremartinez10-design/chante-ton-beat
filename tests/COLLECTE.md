# Fiche de collecte : 20 enregistrements humains

Objectif : 20 vrais enregistrements, avec des notes de référence **connues et vérifiables**, pour mesurer le
moteur sur de vraies voix avant de le modifier. Le tableau à remplir au fur et à mesure est `tests/collecte/plan.csv`
(il s'ouvre dans Numbers, Excel ou Google Sheets).

## Ce que couvre le plan

| Besoin | Où il est couvert |
| --- | --- |
| Voix graves | 7 enregistrements (2 hommes adultes) |
| Voix médiums | 7 enregistrements (1 femme adulte, 1 adolescent·e) |
| Voix aiguës | 6 enregistrements (2 enfants) |
| Rythmes différents | croches (Frère Jacques, exercice-rythmes), noire pointée (exercice-rythmes), blanches et rondes (Au clair de la lune, exercice-notes-tenues) |
| Notes répétées | Au clair de la lune, Ah ! vous dirai-je maman (par paires), exercice-notes-tenues |
| Notes longues | exercice-notes-tenues (4 temps), Au clair de la lune (4 temps) |
| Petits intervalles | exercice-petits-intervalles (secondes et demi-tons), exercice-gamme |
| Manières de chanter | « da », « la » et fredonné bouche fermée (« mmm ») |
| Conditions | 17 au calme, 3 avec un léger bruit de pièce de vie |

Mélodies : uniquement celles du catalogue `tests/references/`. Trois airs traditionnels du domaine public, dont les
notes sont connues (à confronter une fois à une partition publiée, voir la fiche de chaque air), et quatre exercices
dont les notes **sont** la définition de l'exercice. Aucune mélodie protégée.

## Le plan

| # | id | Voix | Chanteur | Mélodie (phrases) | Syllabe | Tempo du guide | Conditions |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `reel-02-au-clair-de-la-lune` | grave | Créateur (homme adulte) | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 2 | `reel-03-frere-jacques` | grave | Créateur (homme adulte) | frere-jacques (1-4) | fredonné (mmm) | 100 | calme |
| 3 | `reel-04-exercice-notes-tenues` | grave | Créateur (homme adulte) | exercice-notes-tenues (1-2) | la | 80 | calme |
| 4 | `reel-05-exercice-rythmes` | grave | Créateur (homme adulte) | exercice-rythmes (1-2) | da | 90 | calme |
| 5 | `reel-06-ah-vous-dirai-je-maman` | grave | 2e homme adulte | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 6 | `reel-07-exercice-petits-intervalles` | grave | 2e homme adulte | exercice-petits-intervalles (1-2) | da | 90 | calme |
| 7 | `reel-08-au-clair-de-la-lune` | grave | 2e homme adulte | au-clair-de-la-lune (1-4) | fredonné (mmm) | 90 | léger bruit (pièce de vie) |
| 8 | `reel-09-au-clair-de-la-lune` | medium | Femme adulte | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 9 | `reel-10-frere-jacques` | medium | Femme adulte | frere-jacques (1-4) | da | 100 | calme |
| 10 | `reel-11-exercice-petits-intervalles` | medium | Femme adulte | exercice-petits-intervalles (1-2) | fredonné (mmm) | 90 | calme |
| 11 | `reel-12-exercice-rythmes` | medium | Femme adulte | exercice-rythmes (1-2) | da | 90 | léger bruit (pièce de vie) |
| 12 | `reel-13-ah-vous-dirai-je-maman` | medium | Adolescent·e | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 13 | `reel-14-exercice-notes-tenues` | medium | Adolescent·e | exercice-notes-tenues (1-2) | fredonné (mmm) | 80 | calme |
| 14 | `reel-15-exercice-gamme` | medium | Adolescent·e | exercice-gamme (1-2) | da | 90 | calme |
| 15 | `reel-16-au-clair-de-la-lune` | aigue | Enfant 1 (fille du créateur) | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 16 | `reel-17-ah-vous-dirai-je-maman` | aigue | Enfant 1 (fille du créateur) | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 17 | `reel-18-frere-jacques` | aigue | Enfant 1 (fille du créateur) | frere-jacques (1-4) | fredonné (mmm) | 100 | calme |
| 18 | `reel-19-exercice-gamme` | aigue | Enfant 1 (fille du créateur) | exercice-gamme (1-2) | la | 90 | calme |
| 19 | `reel-20-exercice-notes-tenues` | aigue | Enfant 2 | exercice-notes-tenues (1-2) | da | 80 | calme |
| 20 | `reel-21-au-clair-de-la-lune` | aigue | Enfant 2 | au-clair-de-la-lune (1-4) | da | 90 | léger bruit (pièce de vie) |

## Protocole, pour chaque enregistrement

1. **Préparer le guide** sur l'ordinateur : `node tests/outils/guide.mjs <mélodie> --voix <grave|medium|aigue> --tempo <tempo>`.
   Il affiche aussi les notes à chanter.
2. **Faire écouter le guide** au chanteur une ou deux fois (4 clics, puis la mélodie). Le chanteur peut chanter
   dans une autre tonalité que le guide : le banc en tient compte.
3. **Enregistrer sans le guide** (il ne doit pas s'entendre dans l'enregistrement) : Dictaphone de l'iPhone, téléphone
   à 20-30 cm de la bouche, pas de musique, la syllabe prévue (« da », « la » ou « mmm »). Chanter les phrases prévues,
   en respirant normalement entre elles.
4. **Réécouter tout de suite.** Si le chanteur s'est trompé d'air, a oublié une phrase ou a ri, on recommence. Le banc
   doit mesurer le moteur, pas une mélodie différente de la référence.
5. **Transférer le fichier sur l'ordinateur sans passer par Internet** : câble USB, AirDrop, ou carte mémoire.
   Pas de messagerie, pas de stockage en ligne, pas d'envoi à une IA.
6. **Créer la fiche** :
   `node tests/outils/nouvelle-fiche.mjs --id <id> --melodie <mélodie> --phrases <phrases> --voix <voix> --chanteur "<profil>" --age <adulte|ado|enfant> --syllabe <da|la|mmm> --conditions "<conditions>" --tempo-guide <tempo> --source <fichier>`
   (ajouter `--confirme` si l'étape 4 a confirmé les notes ; sinon la fiche reste « référence à confirmer »).
7. **Cocher** la ligne dans `tests/collecte/plan.csv`.

Quand les 20 sont faits : `node tests/run.mjs --reels`, puis enregistrer le point de départ avec
`node tests/run.mjs --version "v0 : moteur actuel, 20 voix"`.

## Données personnelles

- Les fichiers audio restent dans `tests/audio/` sur l'ordinateur ; ils ne vont jamais sur GitHub (dépôt public) ni sur le site.
- Seules les fiches partent sur GitHub. Elles contiennent des notes de musique et un profil (« enfant », « femme adulte ») :
  **ne jamais y écrire de nom de famille ni d'information permettant de reconnaître une personne**.
- Pour un enfant : accord écrit d'un parent, et possibilité de supprimer l'enregistrement à tout moment.
- Garder une copie de sauvegarde des fichiers audio ailleurs que sur GitHub (disque externe, stockage privé).
