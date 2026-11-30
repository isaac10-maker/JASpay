# MelBet — Logo bookmaker

## Statut : FICHIER OFFICIEL PRÉSENT, NON AFFICHÉ

Le fichier `melbet.png` présent dans ce répertoire est un logo officiel de la
marque. Il **n'est pas affiché** dans l'interface.

## Pourquoi

Aucune autorisation écrite du propriétaire de la marque n'a été fournie pour sa
reproduction sur la plateforme JASpay. Tant que cette autorisation n'existe pas,
le composant `client/src/components/BrandLogo.jsx` affiche un **badge neutre** :
une pastille aux couleurs du thème portant le nom « MelBet » en texte.

Le passage à l'affichage des logos officiels se fait par un seul drapeau :

```js
// client/src/components/BrandLogo.jsx
export const USE_OFFICIAL_LOGOS = false;   // passer à true après autorisation écrite
```

## Ce qui est interdit

Aucun dessin, aucune imitation, aucun faux logo ne doit être produit pour
remplacer le logo officiel. Le badge neutre se contente d'écrire le nom : il ne
reproduit aucun élément graphique de la marque.

## Pages concernées

- `client/src/pages/Deposit.jsx` — sélecteur de bookmaker et d'opérateur
- `client/src/pages/Withdraw.jsx` — sélecteur de bookmaker et d'opérateur

## Pour activer l'affichage

1. Obtenir l'autorisation écrite du propriétaire de la marque.
2. Archiver ce document dans le dossier de conformité du projet.
3. Passer `USE_OFFICIAL_LOGOS` à `true`, puis mettre à jour ce README.
