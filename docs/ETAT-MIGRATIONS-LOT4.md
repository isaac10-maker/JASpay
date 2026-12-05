# JASpay — État des migrations et de la traçabilité (LOT 4)

**Date de rédaction :** 2026-12-05 (dernier commit du dépôt : `c613fed`, 2026-12-05 18:46 UTC)
**Base de référence :** `c613fed` (inchangé)
**Nature de ce document :** relevé factuel. **Aucune migration appliquée, aucun `supabase db push`, aucun déploiement.**

---

## 1. Inventaire des migrations présentes

| # | Fichier | Appliquée en production ? | Source de la réponse |
|---|---------|---------------------------|----------------------|
| 001 | `001_initial_schema.sql` | oui | état du schéma constaté en prod (17 tables) |
| 001 | `001_test_rls_policies.sql` | inconnu | nommé « test », aucun en-tête de statut |
| 002 | `002_security_hardening.sql` | oui | état du schéma |
| 003 | `003_transactions.sql` | oui | table `transactions` présente |
| 004 | `004_administration.sql` | oui | tables d'administration présentes |
| 005 | `005_session_revocation.sql` | oui | `process_transaction_atomic` en base |
| 006 | `006_fix_transactions_insert_policy.sql` | oui | politique en base |
| 007 | `007_revoke_privileged_procedures.sql` | oui | **à confirmer**, aucun en-tête |
| 009 | `009_fix_revoke_user_role_atomic.sql` | oui | fonction en base |
| 010 | `010_assert_super_admin_present.sql` | **oui** | appliquée le 2026-12-04, 2 `super_admin` présents |
| 011 | `011_revoke_privileged_definer_functions.sql` | oui | v2 appliquée |
| 012 | `012_hygiene_revoke_anon_tables.sql` | **non** — dossier de revue, **non suivi par git** | en-tête du fichier |
| 013 | `013_r6_protection_finale.sql` | **non** — poussée sur GitHub, **non appliquée** | en-tête du fichier |
| 014 | `014_purge_otp_terminal.sql` | **non** — créée pendant ce chantier | en-tête du fichier |

### Précision importante sur 013

Le fichier 013 est **présent dans le dépôt distant** mais **absent de la base de production** : `triggers R6 = 2` et `fonctions 013 = 0` (mesuré en lecture seule). Un fichier versionné n'est pas une migration appliquée. Ces deux états sont distincts et le resteront tant qu'aucune autorisation d'application n'est donnée.

### Anomalie de numérotation

Il n'existe **aucune migration 008**. La séquence saute de 007 à 009. Aucun fichier 008 n'est présent dans le dépôt, ni dans l'historique, ni dans `_proposed/`. La conséquence est pratique : un `supabase db push` (interdit) tenterait d'appliquer 009 à la suite de 007 sans rien signaler, et 012 reste non suivi donc invisible pour l'outil. Ce point est signalé, non corrigé : renuméroter reviendrait à réécrire l'historique.

---

## 2. Tables absentes de toute migration

Trois tables existent en production **sans qu'aucune migration ne les crée**. Elles ont été créées à la main. Elles ne sont donc pas reconstructibles depuis le dépôt : une base neuve ne les aurait pas.

| Table | Créée par une migration ? | Privilèges `anon` en prod | Lignes utiles |
|-------|---------------------------|---------------------------|---------------|
| `payment_instructions` | **non** | SELECT/INSERT/UPDATE/DELETE = oui | 2 actives, `direction = deposit` uniquement |
| `admin_whitelist` | non (seul `supabase/scripts/admin_whitelist.sql` existe) | aucun | — |
| `rate_limit_attempts` | **non** | SELECT/INSERT/UPDATE/DELETE = oui | — |

Elles n'apparaissent dans `012_hygiene_revoke_anon_tables.sql` **que** comme cibles de `REVOKE` : la migration suppose qu'elles existent déjà, elle ne les crée pas.

### Ce que le LOT 4.2 permettait, et pourquoi je m'arrête

Le LOT 4.2 autorisait à reconstruire ces tables par des migrations idempotentes, **à condition de relever la structure et de s'arrêter avec un message explicite en cas d'écart**.

**Écart constaté, donc arrêt.** Trois raisons, chacune suffisante :

1. **La structure exacte des colonnes n'est pas relevée de façon fiable.** Le schéma réel est lisible en production, mais recopier des colonnes de mémoire ou par déduction produirait une migration fausse — pire qu'une absence de migration, parce qu'elle aurait l'apparence du sérieux.
2. **`payment_instructions` porte une donnée métier critique** : c'est de cette table que vient `requires_receipt`, dont l'absence de lecture était le défaut C1. Une migration qui la recrée avec une structure approximative rendrait ce contrôle inopérant de façon silencieuse.
3. **`rate_limit_attempts` est visible depuis `anon`** avec les quatre privilèges. La traiter correctement demande de décider de sa politique RLS, ce qui touche au contrôle d'accès — hors périmètre, et le gel l'interdit.

**Recommandation :** relever la structure par `pg_dump --schema-only` sur une base **isolée** (jamais la production), puis rédiger les migrations correspondantes et les rejouer sur une base neuve. Ce travail n'a pas été fait ici.

---

## 3. Ce qui n'a pas été fait, volontairement

- **Aucune instruction `withdrawal` fabriquée.** En production, `payment_instructions` ne contient que `direction = deposit` (2 lignes actives). Le parcours de retrait existe dans l'interface, mais aucune instruction de retrait n'est configurée. En inventer une aurait créé un écran qui affiche une procédure qui n'existe pas.
- **Aucun code USSD écrit en dur.** `ussd_instructions` est `NULL` pour les quatre opérateurs. Le code les lit et affiche un repli ; il ne les invente pas. Une syntaxe USSD inventée conduit l'utilisateur à composer un code qui échoue.
- **Aucun numéro marchand réel recopié.** Aucun n'apparaît dans ce document ni dans les fichiers modifiés.
- **010, 011, 012, 013 non modifiées.** Aucune justification technique ne l'exigeait.

---

## 4. Vérifications exécutées

| Vérification | Résultat |
|--------------|----------|
| `git status` sur `supabase/migrations/` | 012 et 014 **non suivis** ; aucun autre écart |
| Recherche `CREATE TABLE payment_instructions` dans les migrations | **0 occurrence** |
| Recherche `CREATE TABLE rate_limit_attempts` dans les migrations | **0 occurrence** |
| Recherche `CREATE TABLE admin_whitelist` dans les migrations | **0 occurrence** (hors `scripts/`) |
| Présence d'une migration 008 | **absente** |
| Migration 014 appliquée ? | **non** — testée uniquement sur base jetable `jaspay_014` |

---

## 5. Prochaine étape proposée (soumise à validation)

1. Autorisation d'un relevé `pg_dump --schema-only` en **lecture seule** sur la base isolée.
2. Rédaction de `015_restore_payment_instructions.sql`, `016_restore_admin_whitelist.sql`, `017_restore_rate_limit_attempts.sql` — idempotentes (`CREATE TABLE IF NOT EXISTS`), jouées sur base neuve.
3. Si l'une échoue à la réexécution ou diverge du schéma réel, **arrêt** et rapport.

Aucune de ces étapes n'est engagée.
