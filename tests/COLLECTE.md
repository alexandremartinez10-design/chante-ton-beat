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
| Manières de chanter | « da », « la » et « mmm » (fredonné bouche fermée) ; dans le tableau et la commande : `da`, `la` ou `mmm` |
| Conditions | 17 au calme, 3 avec un léger bruit de pièce de vie |

Mélodies : uniquement celles du catalogue `tests/references/`. Trois airs traditionnels du domaine public, dont les
notes sont connues (à confronter une fois à une partition publiée, voir la fiche de chaque air), et quatre exercices
dont les notes **sont** la définition de l'exercice. Aucune mélodie protégée.

## Le plan

Les chanteurs sont désignés par un code (« Adulte A », « Enfant A ») : jamais de prénom, ni de lien de parenté
(le dépôt GitHub est public). La correspondance code → personne reste sur papier ou sur l'ordinateur, hors du dépôt.

| # | id | Voix | Chanteur | Âge | Mélodie (phrases) | Syllabe | Tempo du guide | Conditions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `reel-02-au-clair-de-la-lune` | grave | Adulte A (homme) | adulte | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 2 | `reel-03-frere-jacques` | grave | Adulte A (homme) | adulte | frere-jacques (1-4) | mmm | 100 | calme |
| 3 | `reel-04-exercice-notes-tenues` | grave | Adulte A (homme) | adulte | exercice-notes-tenues (1-2) | la | 80 | calme |
| 4 | `reel-05-exercice-rythmes` | grave | Adulte A (homme) | adulte | exercice-rythmes (1-2) | da | 90 | calme |
| 5 | `reel-06-ah-vous-dirai-je-maman` | grave | Adulte B (homme) | adulte | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 6 | `reel-07-exercice-petits-intervalles` | grave | Adulte B (homme) | adulte | exercice-petits-intervalles (1-2) | da | 90 | calme |
| 7 | `reel-08-au-clair-de-la-lune` | grave | Adulte B (homme) | adulte | au-clair-de-la-lune (1-4) | mmm | 90 | léger bruit (pièce de vie) |
| 8 | `reel-09-au-clair-de-la-lune` | medium | Adulte C (femme) | adulte | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 9 | `reel-10-frere-jacques` | medium | Adulte C (femme) | adulte | frere-jacques (1-4) | da | 100 | calme |
| 10 | `reel-11-exercice-petits-intervalles` | medium | Adulte C (femme) | adulte | exercice-petits-intervalles (1-2) | mmm | 90 | calme |
| 11 | `reel-12-exercice-rythmes` | medium | Adulte C (femme) | adulte | exercice-rythmes (1-2) | da | 90 | léger bruit (pièce de vie) |
| 12 | `reel-13-ah-vous-dirai-je-maman` | medium | Ado A | ado | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 13 | `reel-14-exercice-notes-tenues` | medium | Ado A | ado | exercice-notes-tenues (1-2) | mmm | 80 | calme |
| 14 | `reel-15-exercice-gamme` | medium | Ado A | ado | exercice-gamme (1-2) | da | 90 | calme |
| 15 | `reel-16-au-clair-de-la-lune` | aigue | Enfant A | enfant | au-clair-de-la-lune (1-4) | da | 90 | calme |
| 16 | `reel-17-ah-vous-dirai-je-maman` | aigue | Enfant A | enfant | ah-vous-dirai-je-maman (1-6) | da | 100 | calme |
| 17 | `reel-18-frere-jacques` | aigue | Enfant A | enfant | frere-jacques (1-4) | mmm | 100 | calme |
| 18 | `reel-19-exercice-gamme` | aigue | Enfant A | enfant | exercice-gamme (1-2) | la | 90 | calme |
| 19 | `reel-20-exercice-notes-tenues` | aigue | Enfant B | enfant | exercice-notes-tenues (1-2) | da | 80 | calme |
| 20 | `reel-21-au-clair-de-la-lune` | aigue | Enfant B | enfant | au-clair-de-la-lune (1-4) | da | 90 | léger bruit (pièce de vie) |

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
   `node tests/outils/nouvelle-fiche.mjs --id <id> --melodie <mélodie> --phrases <phrases> --voix <voix> --chanteur "<profil>" --age <adulte|ado|enfant> [--accord-parental] --syllabe <da|la|mmm> --conditions "<conditions>" --tempo-guide <tempo> --source <fichier>`
   (ajouter `--confirme` si l'étape 4 a confirmé les notes ; sinon la fiche reste « référence à confirmer ».
   Pour `--age ado` ou `--age enfant`, l'outil refuse de créer la fiche sans `--accord-parental`, à n'ajouter
   qu'une fois l'accord écrit obtenu, voir plus bas).
7. **Cocher** la ligne dans `tests/collecte/plan.csv`.

Quand les 20 sont faits : `node tests/run.mjs --reels`, puis enregistrer le point de départ avec
`node tests/run.mjs --version "v0 : moteur actuel, 20 voix"`.

## Données personnelles

- Les fichiers audio restent dans `tests/audio/` sur l'ordinateur. Ils ne vont jamais sur GitHub (dépôt public) ni sur
  le site : `.gitignore` les exclut, `.vercelignore` exclut tout le dossier `tests`, et la vérification automatique
  sur GitHub échoue si un fichier audio est un jour ajouté au dépôt par erreur.
- Seules les fiches partent sur GitHub. Elles contiennent des notes de musique, un code de chanteur et une tranche
  d'âge (adulte, ado, enfant) : **ne jamais y écrire de prénom, de nom, de lien de parenté, d'âge exact ou de lieu**.
- Ne pas faire écouter ces enregistrements à une IA ni les envoyer par messagerie (étape 5).
- Garder une copie de sauvegarde des fichiers audio ailleurs que sur GitHub (disque externe, stockage privé).

## Mineurs (ado, enfants) : précautions

La voix enregistrée d'une personne est une donnée personnelle. Pour un mineur, en pratique :

1. **Accord écrit** d'un parent (idéalement des deux titulaires de l'autorité parentale) **avant** l'enregistrement,
   et accord de l'enfant ou de l'ado lui-même : on lui explique avec des mots simples, il peut refuser ou arrêter.
   Modèle d'accord ci-dessous, à imprimer ; l'accord signé reste sur papier, jamais dans le dépôt.
2. **Usage limité** : les enregistrements servent uniquement à mesurer le moteur sur cet ordinateur. Pas de
   publication, pas de réseaux sociaux, pas de vidéo, pas d'entraînement d'une IA, pas de partage.
3. **Durée** : suppression des fichiers audio au plus tard à la fin de la phase de mise au point du moteur, et dans
   tous les cas dès qu'un parent ou l'enfant le demande (supprimer `tests/audio/<id>.wav` ; la fiche, sans voix,
   peut rester ou être supprimée aussi).
4. **Le minimum** : quelques phrases chantées sur « da », « la » ou « mmm », pas de paroles, pas de prénom prononcé
   au début de l'enregistrement.

Ce n'est pas un avis juridique. En France, le consentement des titulaires de l'autorité parentale est exigé pour les
moins de 15 ans dans le cadre des services en ligne ; ici, la règle retenue, plus prudente, est l'accord écrit d'un
parent pour tout mineur.

### Modèle d'accord parental

> Je soussigné·e ……………………, parent de l'enfant désigné « ……… » (code), accepte qu'il / elle soit enregistré·e en
> train de fredonner quelques mélodies, le …/…/……, pour tester l'application MEKUVO.
> Les enregistrements restent sur l'ordinateur de ……………………, ne sont ni publiés ni partagés ni envoyés sur Internet,
> et sont supprimés au plus tard le …/…/……, ou plus tôt à ma demande ou à celle de mon enfant.
> Date et signature :
