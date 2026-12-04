# Procédure de déploiement sécurisée — Edge Functions JASpay

**Objet** : empêcher la reproduction de l'incident du 2026-12-03, où le corps
d'une Edge Function a été transmis sous la forme littérale
`$(cat /home/user/...)`. La fonction a été déployée ACTIVE avec pour tout code
cette chaîne, et a répondu 500 (WORKER_ERROR) pendant environ 9 minutes.

**Ce document ne s'exécute pas.** Aucun déploiement n'a lieu dans le cadre de
cette mission.

---

## 1. Pourquoi l'incident est arrivé

Le connecteur `update_edge_function` prend le corps **en argument JSON**. Il
n'interprète pas de shell. `"$(cat fichier)"` a donc été transmis littéralement :
ce n'est pas du JavaScript, le worker échoue au démarrage, et la fonction reste
néanmoins marquée `ACTIVE`.

Le déploiement n'échoue pas bruyamment au moment de l'envoi : la panne n'est
visible qu'à l'appel.

**Conclusion** : la vérification doit être possible **avant** l'envoi, et
obligatoire **après**.

---

## 2. Les cinq contrôles préalables

### Contrôle 1 — Le corps transmis est du code, pas une substitution

Refuser l'envoi si le corps contient l'un de ces motifs :

```
$(            )             < >   (redirection shell)
$(cat         $(  <(         ici-document
```

En pratique : le corps doit **commencer** par `//` ou `import` (ou `/*`) et
**finir** par `Deno.serve(...)`. Toute autre tête ou queue est un refus net.

### Contrôle 2 — Ni vide, ni tronqué

| Mesure | Règle |
|---|---|
| Longueur du corps | doit égaler **exactement** la longueur du fichier local |
| Nombre de lignes | doit égaler **exactement** celui du fichier local |
| Dernière ligne | doit être l'appel `Deno.serve` attendu |
| Équilibre | nombre d'accolades ouvrantes = fermantes, idem parenthèses |

Un corps vide passe `status: ACTIVE` sans erreur : **c'est le piège principal**.

### Contrôle 3 — Les marqueurs de début et de fin

Définir, par fonction, une liste de marqueurs obligatoires :

| Fonction | Marqueurs |
|---|---|
| `jaspay-admin-users` | `ROLE_FILTER_TOO_LARGE`, `REVOCATION_NOT_EFFECTIVE`, `SESSIONS_NOT_EFFECTIVE`, `profiles: { email:`, `Deno.serve(handler)` |
| `jaspay-admin-config` | `.is('revoked_at', null)`, `.gt('expires_at'`, `Deno.serve(handler)` |

Un marqueur absent = refus d'envoi. Un marqueur en double là où il devait être
unique = refus également (signe de copie partielle).

### Contrôle 4 — La taille transmise correspond au fichier attendu

**Empreinte de référence** à consigner avant l'envoi :

```
sha256( corps ) == sha256( fichier local )     ← doit être VRAI
```

Puis, après envoi, `get_edge_function` renvoie le corps **tronqué** au-delà
d'environ 20 000 caractères (constaté : 55 024 car. → milieu omis). La
comparaison octet-à-octet est donc **impossible** par ce canal.

**Contournements, par ordre de préférence :**

| Option | Méthode | Vérifie |
|---|---|---|
| **A — Vérification fonctionnelle** (retenue) | `updated_at` change, `version` s'incrémente, marqueurs de tête et de queue intacts, toutes les routes répondent | que le code est du JavaScript valide et complet aux extrémités |
| **B — Découpage** | modules de < 20 000 car. | identité intégrale — mais impose une refonte et le connecteur ne déploie pas plusieurs fichiers |
| **C — Empreinte interne** | la fonction expose un `GET /__build` renvoyant `sha256` calculé sur son propre source | identité réelle — mais ajoute une route publique |

### Contrôle 5 — La version déployée est vérifiable après déploiement

Trois sources de vérité indépendantes :

1. `list_edge_functions` → `version` (doit passer de N à N+1) et `updated_at`
   (doit changer). **C'est le seul signal fort que le déploiement a eu lieu.**
2. `get_edge_function` → tête et queue du corps, marqueurs.
3. Tests d'appel en ligne (§3).

---

## 3. Le plan de vérification après déploiement

Ne jamais se contenter de `OPTIONS` et d'un 401 : ces deux tests passent aussi
sur un worker cassé si le runtime répond avant l'exécution du code.

| # | Test | Attendu | Ce qu'il détecte |
|---|---|---|---|
| 1 | `OPTIONS` | 200 + `Access-Control-Allow-Methods` complet | worker démarré |
| 2 | `GET` sans jeton | 401 (corps JSON avec message) | garde d'authentification |
| 3 | `GET` avec jeton falsifié | 401 « Token invalide » | vérification JWT effective |
| 4 | `DELETE …/sessions` sans jeton | **401** (et non 404) | route présente, pas perdue |
| 5 | **Toutes** les routes de la fonction, sans jeton | **401**, jamais 500 ni 404 | aucune route perdue au déploiement — **le test le plus discriminant** |
| 6 | Route inexistante | 404 « Route non trouvée » | routeur vivant, pas de plantage |
| 7 | `version` + `updated_at` | incrémentés | déploiement réellement effectué |
| 8 | Marqueurs dans la réponse `get_edge_function` | présents en tête et queue | corps complet aux extrémités |
| 9 | Test fonctionnel authentifié | 200 + contenu attendu | **la preuve complète** |

Le test 9 exige un compte administrateur réel. En son absence, **le déploiement
reste non prouvé de bout en bout** : c'est une limite à écrire noir sur blanc
dans le rapport, jamais à passer sous silence.

---

## 4. Le rollback doit être un fichier, pas une intention

Avant tout déploiement :

1. `get_edge_function` sur la version **actuellement en ligne**.
2. **Consigner le corps tel qu'il est en ligne**, pas `git show` : la version en
   ligne peut différer du dépôt. C'est le cas ici pour `jaspay-admin-users` :
   la v6 a été transmise manuellement.
3. Ce corps devient le fichier de rollback, prêt à être renvoyé en l'état.

`git show` ne suffit **jamais** seul. Il indique ce qui *devrait* tourner, pas ce
qui *tourne*.

---

## 5. Séquence complète, dans l'ordre

```
0. Relever l'état de référence
   - list_edge_functions (version, updated_at, verify_jwt)
   - get_edge_function  (corps en ligne -> fichier de rollback horodaté)
   - sha256 du fichier local à déployer

1. Contrôles préalables 1 à 4 sur le corps     -> si un seul échoue : ARRÊT

2. Envoi (corps réel, jamais de substitution)

3. Vérification immédiate                       -> si un seul échoue :
   - version incrémentée, updated_at changé        RENVOYER LE FICHIER DE
   - tête et queue du corps intactes               ROLLBACK, puis ARRÊT
   - marqueurs présents
   - tests 1 à 8 du §3

4. Test 9 (authentifié) si un compte est disponible
   Sinon : consigner explicitement la limite.

5. Rapport : version, updated_at, tests passés/échoués, limite du test 9.
```

---

## 6. Le point qui a réellement causé l'incident

Ce n'est pas le code, ni le connecteur : c'est d'avoir **envoyé sans relire le
corps**. Le contrôle 1 est trivial, il prend dix secondes, et il aurait suffi.

**Règle opérationnelle** : ne jamais transmettre un corps que l'on n'a pas
affiché au moins une fois, en entier, dans le même tour que l'envoi.
