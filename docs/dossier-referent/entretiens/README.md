# Fiches d'entretien

Une fiche par entretien (`E01-caviste.md` … `E11-professionnel-vente.md`), copiée du [modèle](_modele.md). Au 19 octobre 2026, **toutes sont au statut `a-contacter` et vides** : aucun entretien n'a eu lieu.

## Remplir une fiche

1. En-tête : `statut`, `date`, `intervieweur`, `preneur_notes`, consentements. Mettre `statut: realise` une fois l'entretien fait ; seules ces fiches entrent dans la synthèse.
2. `seuil_spontane_eur` : le montant que la personne cite **d'elle-même** (question 10 du [guide](../02-guide-entretien.md)), avant toute mention de 50 €.
3. `preference_vente` : `fourchette`, `offre`, `intermediaire` ou `aucune` (question 12).
4. **Faits** : une ligne par comportement passé, avec l'hypothèse et le sens, par exemple `- F2 [H1:contredit] A vendu 12 bouteilles à 25 € pièce via Leboncoin en 2025.` Une intention (« je paierais ») va dans les verbatims, jamais dans les faits.
5. Interprétations signées et reliées aux faits ; pistes de décision avec l'hypothèse concernée.

## Synthétiser

```bash
npm run entretiens:synthese
```

Le script régénère [synthese.md](synthese.md) :
- comptage par profil ;
- faits pour et contre chaque hypothèse ;
- seuils cités ;
- verdict selon la règle (au moins 3 faits concordants venant d'au moins 2 profils, faits contraires listés).

La date affichée est celle du dernier entretien réalisé (champ `date` des fiches au statut `realise`), jamais celle du passage : relancer le script sur des fiches inchangées redonne le même fichier, octet pour octet.

Le résultat est à faire relire par une personne qui n'a pas mené les entretiens concernés.
