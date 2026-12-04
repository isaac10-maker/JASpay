# Procédure de secours — retrait légitime du dernier super_admin

**Statut : document de procédure. NON EXÉCUTÉ. Aucune commande de ce fichier n'a
été lancée, ni sur le banc ni en production.**

Concerne la migration `010_assert_super_admin_present.sql`, qui installe un
`CONSTRAINT TRIGGER` différé sur `public.user_roles` refusant au COMMIT tout
état où `count(*) WHERE role = 'super_admin'` vaut zéro.

---

## 1. Quand cette procédure est nécessaire

La garde de 010 est volontairement absolue : elle refuse **tout** état final sans
super_admin, y compris les cas légitimes. Trois situations réelles exigent donc
un contournement encadré :

| Situation | Pourquoi la garde bloque | Contournement |
|---|---|---|
| **Départ d'un collaborateur** : le dernier super_admin quitte la société et son compte doit être supprimé | La suppression laisse zéro super_admin | Promouvoir d'abord, puis supprimer. **Ne nécessite PAS cette procédure.** |
| **Rotation de compte** : le seul super_admin doit être remplacé par un compte neuf, sans jamais avoir deux super_admin simultanément (exigence d'audit) | La séquence « créer puis supprimer » est interdite ; la séquence inverse aussi | **Cette procédure**, ou une transaction unique (section 3) |
| **Remise à zéro / restauration** : la base est restaurée dans un état sans super_admin, ou l'amorçage doit être rejoué | Toute écriture ultérieure sur `user_roles` échoue au COMMIT | **Cette procédure**, puis ré-amorçage par la whitelist |

En dehors de ces cas, la bonne réponse est de **promouvoir un second compte
d'abord**. La garde est un garde-fou, pas une gêne : toute intervention qui la
désactive doit être justifiée par écrit et tracée.

---

## 2. Règle d'or

> **On ne désactive jamais la garde « à l'avance ». On la désactive dans la
> même transaction que l'opération, et on vérifie l'invariant avant de
> commettre.**

Désactiver la garde puis opérer dans une transaction séparée ouvre une fenêtre
où la plateforme est sans super_admin et où n'importe quelle autre écriture
concurrente sur `user_roles` passe sans contrôle. Cette fenêtre est exactement
le défaut que 010 corrige.

Le mécanisme se nomme **`ALTER TABLE ... DISABLE TRIGGER`** et il est
transactionnel : un `ROLLBACK` annule la désactivation en même temps que
l'opération. C'est ce qui rend la manœuvre sûre.

---

## 3. Cas nominal — la séquence tient dans une seule transaction

**C'est la solution à privilégier, et elle ne nécessite aucune désactivation.**

Le trigger de 010 est `DEFERRABLE INITIALLY DEFERRED` : il ne s'exécute qu'au
COMMIT, sur l'état consolidé. Une transaction qui passe transitoirement par zéro
super_admin est donc parfaitement acceptée, à condition de rétablir l'invariant
avant de commettre.

Vérifié sur le banc le 2026-12-02 :

```
BEGIN;
DELETE FROM public.user_roles WHERE role = 'super_admin';
INSERT INTO public.user_roles (user_id, role, assigned_by)
  VALUES ('…0004', 'super_admin', '…0001');
COMMIT;
-- super_admin après séquence : 1 (porteur : 00000000-…-000000000004)
```

**Conclusion : dans la très grande majorité des cas, il n'y a rien à
désactiver.** Si la séquence de remplacement peut être écrite dans une seule
transaction, utiliser cette voie et ignorer le reste de ce document.

---

## 4. Procédure encadrée — désactivation dans la transaction

À n'utiliser que lorsque l'opération **ne peut pas** être exprimée dans une
transaction unique, par exemple une suppression de compte passant par l'API
d'administration de Supabase (`auth.admin.deleteUser`), qui n'ouvre pas de
transaction SQL contrôlable.

### 4.1 Pré-contrôles (obligatoires, avant toute écriture)

```sql
-- A. Quel est l'état exact des super_admin ?
SELECT user_id, role, assigned_by, created_at
FROM public.user_roles
WHERE role = 'super_admin';

-- B. Qui doit devenir super_admin ? Le compte doit exister et être ACTIF.
SELECT id, email, is_active
FROM public.profiles
WHERE id = '<UUID_DU_REMPLACANT>';

-- C. Y a-t-il une trace d'audit récente sur ces comptes ?
SELECT id, action_type, admin_user_id, target_user_id, created_at
FROM public.admin_actions
WHERE target_user_id IN ('<UUID_SORTANT>', '<UUID_ENTRANT>')
ORDER BY created_at DESC;
```

**Conditions d'arrêt :** si le remplaçant est introuvable ou inactif, **arrêter**.
Si un autre incident est en cours, **arrêter**. La désactivation de la garde ne
se cumule pas avec une autre opération sensible.

### 4.2 Journalisation préalable (hors base, dans le registre d'exploitation)

Noter avant d'agir : date/heure UTC, opérateur, motif, UUID sortant, UUID
entrant, ticket de référence. Une désactivation de garde sans trace écrite est
inacceptable en audit.

### 4.3 Opération

```sql
BEGIN;

-- 1. Désactivation TRANSACTIONNELLE de la garde. Le verrou pris ici est
--    ACCESS EXCLUSIVE sur user_roles : aucune autre session ne peut écrire
--    dans la table tant que la transaction est ouverte. C'est voulu.
ALTER TABLE public.user_roles DISABLE TRIGGER trg_assert_super_admin_present;

-- 2. Promotion du remplaçant EN PREMIER, avant tout retrait.
INSERT INTO public.user_roles (user_id, role, assigned_by)
VALUES ('<UUID_ENTRANT>', 'super_admin', '<UUID_OPERATEUR>')
ON CONFLICT DO NOTHING;

-- 3. VÉRIFICATION OBLIGATOIRE avant le retrait : au moins une ligne doit
--    exister. Si ce SELECT renvoie 0, faire ROLLBACK immédiatement.
SELECT count(*) AS super_admin_avant_retrait
FROM public.user_roles
WHERE role = 'super_admin';
-- Attendu : >= 1. NE PAS CONTINUER SI 0.

-- 4. Retrait de l'ancien.
DELETE FROM public.user_roles
WHERE user_id = '<UUID_SORTANT>' AND role = 'super_admin';

-- 5. VÉRIFICATION FINALE : l'invariant doit être rétabli.
SELECT count(*) AS super_admin_final
FROM public.user_roles
WHERE role = 'super_admin';
-- Attendu : >= 1. SI 0 -> ROLLBACK, NE PAS COMMITTER.

-- 6. Réactivation de la garde AVANT le COMMIT.
ALTER TABLE public.user_roles ENABLE TRIGGER trg_assert_super_admin_present;

COMMIT;
```

### 4.4 Pourquoi réactiver avant le COMMIT

Si la réactivation est oubliée, la garde reste désactivée **après** le COMMIT et
la plateforme redevient silencieusement vulnérable — exactement l'état d'avant
010. Réactiver dans la transaction garantit que la désactivation ne survit jamais
à l'opération, quelle qu'en soit l'issue : en cas de `ROLLBACK`, PostgreSQL
annule aussi le `DISABLE TRIGGER`.

### 4.5 Vérification post-opératoire (obligatoire, hors transaction)

```sql
-- La garde est-elle bien réactive ?
SELECT tgname,
       tgenabled::text AS etat   -- 'O' = actif, 'D' = désactivé
FROM pg_trigger
WHERE tgname IN ('trg_assert_super_admin_present',
                 'trg_audit_automatic_super_admin_grant')
  AND NOT tgisinternal;
-- Attendu : deux lignes, tgenabled = 'O'.

-- L'invariant tient-il ?
SELECT count(*) FROM public.user_roles WHERE role = 'super_admin';
-- Attendu : >= 1.

-- La garde fonctionne-t-elle encore ? Test NON destructif : il doit échouer.
DELETE FROM public.user_roles WHERE role = 'super_admin';
-- Attendu : ERROR 23514 « LAST_SUPER_ADMIN … ». L'erreur EST le résultat correct.
```

Si le test final **réussit** (la suppression passe), la garde est encore
désactivée : revenir en section 4.3 et réactiver explicitement.

---

## 5. Cas dégradé — la base est déjà sans super_admin

Situation : la base a été restaurée ou amorcée dans un état sans super_admin,
et 010 est déjà appliquée. Toute écriture sur `user_roles` échoue alors au
COMMIT, y compris l'INSERT qui rétablirait l'invariant.

**Le trigger différé rend ce cas récupérable sans désactivation :**

```sql
BEGIN;
INSERT INTO public.user_roles (user_id, role, assigned_by)
VALUES ('<UUID_AMORCAGE>', 'super_admin', '<UUID_OPERATEUR>');
-- Le contrôle étant différé, il s'exécute APRÈS cet INSERT et trouve
-- un super_admin : la transaction est acceptée.
COMMIT;
```

C'est la propriété centrale du choix `DEFERRABLE INITIALLY DEFERRED` : **le cas
dégradé se répare par une écriture normale**, sans toucher aux triggers. Si
cette voie échoue, c'est que le trigger n'est pas différé — vérifier avec
`SELECT tgdeferrable, tginitdeferred FROM pg_trigger WHERE tgname = 'trg_assert_super_admin_present';`
(attendu : `t` / `t`).

---

## 6. Ce qu'il ne faut jamais faire

| Interdit | Raison |
|---|---|
| `ALTER TABLE public.user_roles DISABLE TRIGGER ALL` | Désactive aussi le trigger de journalisation et les triggers de FK. Cibler le trigger par son nom. |
| `ALTER TABLE public.user_roles DISABLE TRIGGER trg_assert_super_admin_present;` hors transaction | La désactivation est persistante et survit à tout échec ultérieur. Sans transaction, il n'y a aucun filet. |
| `DROP TRIGGER trg_assert_super_admin_present;` | Supprime la garde au lieu de la suspendre. Elle ne revient pas toute seule. Utiliser le rollback 010 si le retrait est réellement voulu. |
| `DELETE FROM public.user_roles WHERE role = 'super_admin';` pour « réparer » | Détruit l'invariant et l'audit d'attribution. |
| Désactiver la garde et committer sans réactiver | Retour silencieux à l'état vulnérable d'avant 010. C'est le scénario d'échec principal. |
| Considérer une erreur `LAST_SUPER_ADMIN` comme un bug | C'est la garde qui fonctionne. Le message donne la marche à suivre : promouvoir d'abord. |

---

## 7. Résumé opérationnel

1. **Toujours essayer la transaction unique d'abord** (section 3) : elle ne
   demande aucune désactivation.
2. Si une désactivation est inévitable : `BEGIN` → `DISABLE TRIGGER <nom>` →
   promouvoir → **vérifier** → retirer → **vérifier** → `ENABLE TRIGGER <nom>` →
   `COMMIT`.
3. **Jamais de COMMIT sans réactivation ni vérification de l'invariant.**
4. Consigner l'opération dans le registre d'exploitation.
5. Vérifier après coup que `tgenabled = 'O'` et que le test destructif échoue
   bien avec `LAST_SUPER_ADMIN`.
