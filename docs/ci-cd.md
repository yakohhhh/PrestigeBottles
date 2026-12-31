# CI/CD et suivi des tickets

## Commandes et dépendances

Utiliser Node 22 (`.nvmrc`) et npm. Le lockfile racine couvre le web, le
workspace backend et `tools/expo-shim`. Le mobile possède son propre lockfile.
Ne pas recréer de lockfile dans `backend/`.

```bash
npm ci
npm --prefix mobile ci
npm run lint
npm run typecheck
npm test
npm run test:automation
npm run build:backend
npm run build
npm run test:smoke
npm --prefix mobile run typecheck
npm --prefix mobile run build:check
```

Les smoke tests démarrent les builds de production et vérifient le web, le
backend et le proxy `/backend-api/health`. Les ports 3000 et 3001 doivent être
libres. Ils vérifient aussi le cœur du produit (#212), dans les deux modes
backend : une cote pour un vin d'au moins 3 ventes, une abstention sans chiffre
pour un vin sans vente. La reconnaissance OCR nécessite ses
modèles/dépendances et n'est pas couverte par ce test ; la lecture d'un
code-barres l'est par Playwright (`parcours-coeur.e2e.ts`).

## Intégration continue

`ci.yml` couvre les PR et push vers `main`/`develop`, les merge groups et
l'exécution manuelle. Les jobs indépendants utilisent le cache des téléchargements
npm et font toujours `npm ci` : aucun cache de `node_modules` partagé entre jobs.

- **Lint** : ESLint sur le dépôt.
- **Test** : Vitest avec seuils de couverture (voir [les tests](testing.md)) et tests Node des automatisations.
- **Build** : types web, compilation NestJS et Next.js, smoke tests, parcours navigateur Playwright et Lighthouse local.
- **Mobile** : types et export des bundles iOS/Android, sans publication store.
- **Workflows** : actionlint, y compris les expressions et scripts shell.
- **CI gate** : échoue si un contrôle applicable échoue, est annulé ou manque.

Les changements documentaires évitent les builds ; un changement web évite le
bundle mobile. Une modification de la configuration partagée vérifie les deux.
La détection de changements doit elle-même réussir. Les noms historiques Lint,
Test et Build sont conservés pour la transition des protections existantes.
Le contrôle global à rendre obligatoire est **CI gate**, en conservant la revue
humaine et la branche à jour. Les noms des branches restent libres : les PR
Dependabot et les branches créées depuis les issues sont acceptées.

## Déploiement

L'intégration Git Vercel existante assure les previews et la production depuis
`main`. GitHub Actions vérifie les déploiements Vercel réussis (HTTP,
Lighthouse, accessibilité) et signale leurs échecs. Les rapports Lighthouse
restent dans les artifacts GitHub ; pas de publication en stockage public.
Le contrôle Vercel utilise la révision exacte de son workflow (y compris
pour valider une PR de refonte) et ne reçoit aucun secret. La synchronisation
Projects utilise uniquement la branche par défaut, avec son secret dédié.

Les contrôles après déploiement ne constituent pas une promotion ni un rollback
automatique. La fusion dans `main` doit être protégée par **CI gate**. Un push
administrateur contournant les protections peut toujours déclencher Vercel.
Pour revenir en arrière, utiliser le rollback Vercel vers un déploiement connu,
puis une PR de revert validée par la CI.

Les URLs acceptées sont HTTPS sur `*.vercel.app`. Les redirections internes
sont suivies. Une preview redirigée vers Vercel Authentication est explicitement
signalée comme privée : les contrôles HTTP applicatifs et Lighthouse distants
ne sont pas exécutés. Le job Build audite systématiquement le build de production
sur localhost, avec les mêmes seuils Lighthouse, indépendamment de Vercel.
Quand Vercel Authentication protège l'URL d'un déploiement Production, les
contrôles (santé HTTP, stockage, Lighthouse) portent sur le domaine public de
production, lu dans la variable de dépôt GitHub `PRODUCTION_URL` (Settings →
Secrets and variables → Actions → Variables : domaine `*.vercel.app` du projet
ou domaine personnalisé, en HTTPS) ;
le contrôle n'échoue que si ni le déploiement ni ce domaine ne sont accessibles.
En production, `/backend-api/market/overview` doit répondre
`databaseConfigured: true` et `storage: "supabase"` : un stockage en mémoire
d'instance (`memoire`) ou absent (`aucun`) fait échouer le contrôle (#193).
Une erreur HTTP ou une redirection externe inattendue reste un échec. Aucune clé
de contournement n'est exposée et la page de connexion Vercel n'est jamais
auditée comme si elle était l'application.

En production (Vercel), le backend est déployé avec le site en **mode
embarqué** : les services NestJS tournent dans les fonctions Next.js
(`/backend-api/*`, voir [le déploiement](deployment.md)) ; aucun processus
NestJS séparé n'est hébergé. En local et dans les smoke tests, le proxy Next.js
pointe sur NestJS (`127.0.0.1:3001`) ; `EMBEDDED_BACKEND=1 npm run test:smoke`
vérifie le mode embarqué. Les bundles mobiles ne sont pas des binaires signés ;
la publication store demande des comptes et certificats.

Le job **Mobile** ne tourne que si le mobile, l'outillage partagé (`.github/`,
`scripts/`, `.nvmrc`, `package.json`, lockfile) ou
`backend/src/shared/regions.ts` (codes et libellés de régions importés par
l'application mobile) changent (`scripts/github/changed-paths.mjs`).

## Veille mensuelle des bouteilles

`veille-bouteilles.yml` (#200, #263) relève chaque 1er du mois (02:30 UTC, dans le créneau « Visit-time 00:00-05:00 » de Vinmonopolet, ou
à la demande avec un mois `AAAA-MM` et des sources) les ventes publiées par
les sources dont la fiche de légalité est `autorisé`, les trie sans écrire,
pousse les artefacts sur `donnees/veille-AAAA-MM` et ouvre une PR
« validez-vous cette veille ? » (labels `type: chore`, `epic: data`,
relecteurs du CODEOWNERS). Quand une `verification.json` signée est poussée
sur cette branche, le job `ecrire` rejoue le tri avec `--ecrire` sur la
collecte brute conservée dans `donnees/collectes/AAAA-MM/collecte/`, lance les
tests et commente la PR. Rien n'est fusionné : l'approbation d'un responsable
des données reste humaine. Permissions des jobs : `contents: write` et
`pull-requests: write` seulement ; `persist-credentials: false`, token passé
à `git push` ; aucune entrée utilisateur n'est interpolée dans un script
(environnement seulement) ; actions épinglées par SHA. Réglages du dépôt à
activer par un administrateur : « Require review from Code Owners » sur `main`
et « Allow GitHub Actions to create and approve pull requests ». Procédure :
`docs/donnees-faits-publics.md`, « Veille mensuelle automatique ».

### GitHub App de la veille (#276)

Une poussée faite avec `GITHUB_TOKEN` ne déclenche pas la CI. Le workflow pousse
et ouvre la PR avec le jeton d'une GitHub App, créé juste avant la poussée (il
expire après 1 h, la collecte peut durer 3 h), limité à ce dépôt et à deux
droits. Ces poussées déclenchent aussi `veille-bouteilles.yml` : le job
`ecrire` ignore celles des robots, seule une personne peut signer.

À faire une fois par le propriétaire du dépôt :

1. Settings → Developer settings → GitHub Apps → New GitHub App : webhook
   désactivé, droits de dépôt **Contents** et **Pull requests** en
   « Read and write », rien d'autre (« Metadata » en lecture est ajouté par GitHub).
2. Générer une clé privée, puis installer l'App sur **PrestigeBottles seulement**.
3. Ajouter les secrets Actions, puis supprimer le fichier `.pem` téléchargé :

   ```bash
   # Saisie masquée : « Client ID » de l'App (l'« App ID » convient aussi).
   gh secret set APP_ID --repo yakohhhh/PrestigeBottles
   # La clé est lue dans le fichier ; ne jamais la mettre dans le dépôt ou un ticket.
   gh secret set APP_PRIVATE_KEY --repo yakohhhh/PrestigeBottles < cle-privee.pem
   ```

4. Vérifier que la CI démarre sur la PR de la prochaine veille.

Sans ces deux secrets, le workflow garde `GITHUB_TOKEN` et l'annonce par un
avertissement. Avec une clé refusée, il échoue avant de pousser. Toute personne
qui peut pousser une branche peut modifier un workflow et lire ces secrets :
garder les droits de l'App au minimum et remplacer la clé en cas de doute.

## GitHub Projects

Tableau : https://github.com/users/yakohhhh/projects/1
Configuration versionnée : `.github/project.json`.

| Événement / état | Résultat |
|---|---|
| Nouveau ticket | Ajout au Project et Todo |
| `status: in-progress` | In Progress |
| `status: review` | Review |
| Ticket fermé, y compris non réalisé | Done + Closed by + Closed at |
| Ticket réouvert | Todo et effacement des champs de clôture |
| Reprise manuelle ou planifiée | Réparation des écarts et import des tickets manquants |

Le motif de fermeture (completed/not planned) reste visible dans l'issue GitHub.
**Closed by** vient du dernier événement de clôture de l'historique GitHub,
pas de l'assigné, de l'auteur du ticket ou de la personne relançant le workflow.
**Closed at** contient l'horodatage UTC complet. Ces deux champs sont de type
**Text** ; ne pas changer leur type. L'historique complet reste dans l'issue
après une réouverture. Un compte supprimé est signalé comme inconnu.

Les labels d'état pilotent les tickets ouverts ; un ticket fermé impose Done.
Ne conserver qu'un label d'état à la fois. Lors de la reprise initiale, un
statut existant du tableau est conservé si aucun label d'état n'existe.
Priorité, sprint et epic sont repris depuis les labels quand une option du
Project correspond. Les tickets avec plusieurs epics conservent leurs labels :
le champ Epic du tableau ne permet qu'une valeur.

`Closes #123` ferme automatiquement un ticket à la fusion dans la **branche
par défaut main**. Une fusion dans develop ne le ferme pas : reporter le lien
dans la PR de livraison vers main, ou fermer manuellement après validation.

### Accès et maintenance

Le secret de dépôt `PROJECTS_TOKEN` doit permettre la lecture du dépôt, l'écriture
des issues et l'écriture sur le Project privé. Le `GITHUB_TOKEN` standard n'a
pas accès aux Projects de compte. Un PAT classique avec `repo` et `project`
convient ; utiliser un compte d'automatisation dédié lorsque disponible.
Le secret initial peut être fourni depuis la session GitHub CLI authentifiée
qui possède déjà ces droits. Il dépend alors de la validité de cette
autorisation OAuth ; le remplacer si elle est révoquée.

```bash
# Saisie masquée par gh ; ne jamais mettre le token dans le dépôt ou un ticket.
gh secret set PROJECTS_TOKEN --repo yakohhhh/PrestigeBottles
# Reprise complète après fusion du workflow dans main :
gh workflow run project-sync.yml --repo yakohhhh/PrestigeBottles
# Vérification sans mutation depuis un checkout local authentifié :
node scripts/github/project-sync.mjs --dry-run
# Réconciliation immédiate :
node scripts/github/project-sync.mjs
```

Le workflow n'installe aucune dépendance npm. Les actions sont épinglées par SHA.
Une absence d'accès/champ requis produit un échec explicite. La reprise est
idempotente et continue après une erreur isolée, puis termine en échec pour
permettre une relance. Une réconciliation toutes les six heures répare les
événements perdus ; la concurrence est regroupée par ticket pour éviter qu'un
ticket bloque tous les autres. La synchronisation ne ferme jamais une issue.

## Dépendances et sécurité

Dependabot ouvre des PR hebdomadaires pour la racine (backend inclus), le mobile
et les actions. Les mises à jour majeures restent séparées. Vérifier la
compatibilité du SDK Expo avant de fusionner les mises à jour mobiles.

`security.yml` audite les lockfiles lors de leurs modifications, chaque lundi et
sur demande. Les rapports JSON sont conservés 14 jours et les nombres par
sévérité figurent dans le résumé du run. Une erreur du registre ou de l'outil
est toujours un échec. Les vulnérabilités high/critical font échouer le workflow
(`SECURITY_AUDIT_BLOCKING` est fixé à `true` dans le workflow).

Les jobs Test et Mobile de `ci.yml` exécutent également l'audit de leur lockfile
avec `scripts/github/audit.mjs`, après les tests pour conserver leur résultat.
Leur résultat est transmis à `CI gate`, déjà requis pour fusionner dans main :
une nouvelle vulnérabilité high/critical bloque donc la fusion, sans dépendre
d'une variable de dépôt ni de checks supplémentaires. Chaque paquet vulnérable
apparaît en annotation de la PR avec l'avis, les versions concernées et le
correctif disponible.

Un avis sans correctif, ou le temps d'appliquer un correctif, peut être
accepté temporairement dans `.github/audit-allowlist.json` : identifiant GHSA,
périmètre, justification, ticket et expiration à 92 jours maximum, après quoi
il redevient bloquant. Un paquet n'est accepté que si tous les avis
high/critical qui l'atteignent sont couverts ; il reste visible en
avertissement dans la PR.
Les rapports, les exceptions en cours et les alertes modérées restantes sont
documentés dans `docs/security/dependency-audit-2026-11-10.md`. Aucune mise à
jour automatique n'est fusionnée sans CI.

## Références

- [Sécurisation des actions](https://docs.github.com/en/actions/reference/security/secure-use)
- [API GitHub Projects](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-api-to-manage-projects)
