# État vérifié des migrations 018 / 019 / 020

**Nature :** relevé factuel, en **lecture seule**, sur la base de production
`gdnluwetyoejfqaeoioa` (projet « JASpay », eu-west-1, PostgreSQL 17.12).
**Aucune migration appliquée. Aucune écriture. Aucun déploiement.**
**Vérification :** interrogation directe du catalogue système, pas une relecture
de document.

---

## 1. Les trois défauts sont toujours présents

| # | Vérification | Résultat | Conséquence |
|---|---|---|---|
| **018** | `SELECT prosrc LIKE '%RETURN;%' FROM pg_proc WHERE proname='process_transaction_atomic'` | **`false`** | La fonction n'a **aucun** `RETURN;`. Le défaut décrit dans le plan est **réel et actif**. |
| **019** | `SELECT * FROM pg_publication_tables WHERE pubname='supabase_realtime'` | **0 ligne** | Aucune table publiée : **aucun événement Realtime n'est émis**, sur aucune table. |
| **020** | `SELECT table_name FROM information_schema.tables WHERE table_name LIKE '%notification%'` | **0 ligne** | Les notifications administratives ciblées n'ont **aucune table** : elles sont muettes. |

### Ce que cela signifie, concrètement

- **018** : une transaction déjà `completed`, `rejected` ou `cancelled` peut être
  **remodifiée** par un appel RPC. Aujourd'hui, la base contient
  **4 transactions, dont 3 en état final** — donc 3 états finaux qui ne sont pas
  réellement protégés. Le frontend ne peut pas corriger cela : c'est la base qui
  réécrit le statut.
- **019** : le panneau de notifications de l'application ne recevra **jamais**
  d'alerte de dépôt ou de retrait en direct. Seul le message quotidien
  (calculé localement, sans réseau) s'affiche. Ce n'est pas un bug d'interface :
  la publication Realtime est vide.
- **020** : sans table, les notifications destinées à un administrateur précis
  n'existent pas.

---

## 2. Constat plus large : ce qui n'est pas appliqué ne s'arrête pas à 018–020

L'historique de migrations enregistré par Supabase ne contient que **cinq**
entrées :

```
20261121205701  create_rate_limit_attempts
20261129192832  revoke_privileged_procedures
20261202013639  fix_revoke_user_role_atomic
20261204111718  assert_super_admin_present
20261204203536  011_revoke_privileged_definer_functions
```

Donc **012, 013 et 014 ne sont pas appliquées** non plus. Contrôle croisé sur
les déclencheurs de production (18 déclencheurs non internes) : **aucun
déclencheur R6** n'est présent, ce qui confirme que `013_r6_protection_finale.sql`
n'est pas en base, malgré sa présence dans le dépôt.

Et trois tables existent **sans qu'aucune migration ne les crée** :
`payment_instructions`, `admin_whitelist`, `rate_limit_attempts`. Elles ont été
créées à la main. Une base reconstruite depuis le dépôt ne les aurait pas.

Il n'existe **aucune migration 008** : la séquence saute de 007 à 009.

---

## 3. Une bonne nouvelle : la sauvegarde est facile

| Mesure | Valeur |
|---|---|
| Taille de la base | **13 Mo** |
| Transactions | 4 (dont 3 en état final) |
| Profils | 6 |
| Annonces | 7 |

Un `pg_dump` complet tient en quelques secondes et peut être restauré à blanc
pour vérifier qu'il est exploitable. La fenêtre de maintenance est donc courte,
et le risque de la procédure est faible **à condition de faire cette sauvegarde
d'abord**.

---

## 4. Ce qui reste à faire, dans l'ordre

Aucune de ces étapes n'a été exécutée. Chacune demande un GO explicite.

1. **Sauvegarde** `pg_dump` horodatée + restauration à blanc de contrôle.
2. **Extraire et consigner** la définition actuelle de `process_transaction_atomic`
   (seul retour arrière propre pour la RPC).
3. **018** dans une transaction explicite, avec vérification
   `a_un_return = true` avant `COMMIT`.
4. **Tests 018** sur des transactions de test, jamais réelles :
   - appel sur `completed` → `processing` ⇒ refus, statut inchangé ;
   - `p_agent_id` contredisant `auth.uid()` ⇒ `IDENTITY_MISMATCH`, aucune
     écriture ;
   - `pending` → `completed` légitime ⇒ une seule ligne de résultat ;
   - double appel concurrent ⇒ un seul succès.
5. **Redéploiement de l'Edge Function** `jaspay-agent` — uniquement après 018
   verte, et **autorisation distincte**.
6. **019** : `ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;`
   puis vérifier une ligne dans `pg_publication_tables`.
7. **020** : appliquer le fichier, vérifier que les politiques RLS ne laissent
   lire que le rôle concerné.
8. **Surveillance** 30 minutes : erreurs Edge, appels RPC avec code d'erreur,
   aucune transaction finale remodifiée.

## 5. Retour arrière

| Étape | Retour arrière |
|---|---|
| 018 | Restaurer la définition extraite à l'étape 2. |
| Edge | Redéployer la version précédente. |
| 019 | `ALTER PUBLICATION supabase_realtime DROP TABLE public.transactions;` |
| 020 | `DROP TABLE` des tables créées, après export. |
| Frontend | Repointer Vercel sur le déploiement précédent. |

## 6. Formulation honnête à retenir

> L'interface de JASpay affiche correctement l'état des transactions et ne
> confond plus un avertissement avec une erreur. **La protection des états
> finaux côté base n'est pas encore active** : la migration 018 est écrite et
> documentée, mais la fonction en production ne contient toujours aucun
> `RETURN;`. Les notifications en temps réel ne fonctionnent pas non plus, car
> la publication Realtime est vide (019).
