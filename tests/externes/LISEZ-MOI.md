# Données externes (Vocadito)

Ce dossier reçoit les bases de données publiques utilisées pour mesurer le moteur. **Leur contenu reste sur
l'ordinateur** : git l'ignore (sauf ce fichier), le site ne le publie pas, et la vérification automatique sur GitHub
échoue si un fichier audio y est ajouté par erreur.

## Vocadito (version 3)

- Page officielle : https://zenodo.org/records/5578807
- Fichier : `vocadito.zip`, 58,5 Mo, MD5 `dea40fd18f14d899643c4ba221b33a46`
- Licence : CC BY 4.0. Auteurs : R. M. Bittner, K. Pasalo, J. J. Bosch, G. Meseguer-Brocal, D. Rubinstein,
  « vocadito: A dataset of solo vocals with f0, note, and lyric annotations », 2021.

Étapes, depuis le dossier du projet :

1. Télécharger `vocadito.zip` depuis la page officielle (bouton « Download »), dans Téléchargements.
2. Vérifier l'archive : `node tests/vocadito.mjs --verifier ~/Downloads/vocadito.zip` (doit afficher « OK »).
3. La décompresser ici : `unzip ~/Downloads/vocadito.zip -d tests/externes/vocadito`
   (ou double-clic puis déplacer le dossier obtenu dans `tests/externes/vocadito/`).
   On doit trouver, quelque part sous `tests/externes/vocadito/`, les dossiers `Audio` et `Annotations`.
4. Mesurer : `node tests/vocadito.mjs` (environ une à trois minutes).
5. Rapport : `tests/rapport/vocadito.md` (chiffres uniquement, aucun son).
