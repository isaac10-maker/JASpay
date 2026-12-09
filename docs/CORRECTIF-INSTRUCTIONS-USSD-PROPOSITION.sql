-- =============================================================================
-- JASpay — Correctif des instructions USSD (PROPOSITION)
-- =============================================================================
--
-- ETAT DE CE FICHIER : PROPOSITION. IL N'A PAS ETE EXECUTE.
--   * Aucune ecriture n'a ete faite en production.
--   * Aucune migration n'a ete appliquee.
--   * Ce fichier n'est pas dans `supabase/migrations/` : il n'est donc ramasse
--     par aucun `supabase db push`. C'est volontaire.
--
-- POURQUOI CE CORRECTIF EXISTE
--
--   Releve en lecture seule sur la production le 2026-11-16 :
--
--     operateur    direction  longueur  finit par '#'  structure
--     ----------   ---------  --------  -------------  ---------------------------
--     mixx         deposit         5    NON            *145*
--     moov_money   deposit        33    NON            *155*2*2*<num>*<num>*
--     (aucune instruction `withdrawal` n'existe)
--
--   Deux defauts distincts, tous deux bloquants pour l'utilisateur :
--
--   1. Les codes sont TRONQUES. `*145*` ne compose rien : il manque le
--      montant, le numero marchand et le `#` final. Un utilisateur qui le
--      compose obtient une erreur de son operateur, ou rien du tout, et
--      attribue la panne a la plateforme.
--
--   2. Ils ne contiennent AUCUN emplacement de montant. Or le gabarit fourni
--      par l'exploitant en attend un. Sans emplacement, le montant saisi par
--      l'utilisateur ne peut pas entrer dans la syntaxe : le depot serait
--      envoye avec une somme fausse ou nulle.
--
--   Le frontend ne peut pas reparer cela. Il n'invente aucune syntaxe : il
--   substitue `{MONTANT}` quand l'emplacement existe, et affiche un
--   avertissement explicite quand l'instruction est inutilisable. C'est
--   exactement ce qui se produit aujourd'hui. La correction est donc a faire
--   dans les DONNEES, pas dans le code.
--
-- CE QUE CE FICHIER NE CONTIENT PAS
--
--   Aucun numero marchand. Les deux numeros necessaires sont remplaces par
--   des emplacements nommes (`<NUMERO_MARCHAND_*>`). Ils doivent etre fournis
--   par l'exploitant au moment de l'application, et ne jamais etre versionnes
--   dans ce depot : un numero marchand dans un fichier public est une cible
--   de fraude (faux ordres de paiement, hameconnage par usurpation).
--
-- A FAIRE AVANT APPLICATION
--
--   Remplacer, dans les deux instructions ci-dessous :
--     <NUMERO_MARCHAND_MOOV>   par le numero marchand Moov Money
--     <NUMERO_MARCHAND_MIXX>   par le numero marchand Mixx by Yas
--   puis verifier CHAQUE code en le composant reellement sur un telephone,
--   avec un montant de test, avant de le declarer bon.
--
--   Le code ci-dessous est calque sur le gabarit fourni par l'exploitant.
--   Il n'a PAS ete valide sur un vrai telephone : a faire avant application.
--
-- ROLLBACK
--
--   Fourni plus bas (section ROLLBACK). Il restaure exactement les valeurs
--   relevees avant modification, y compris leur etat tronque. Reversible.
--
-- =============================================================================


BEGIN;

-- --- 1. Mixx by Yas : gabarit avec emplacement de montant -------------------
-- `requires_receipt = true` est CONSERVE : le depot n'est pas preleve
-- automatiquement, il reste annulable, donc la capture du recu reste exigee.
UPDATE public.payment_instructions pi
SET ussd_code     = '*145*1*{MONTANT}*<NUMERO_MARCHAND_MIXX>#',
    -- `merchant_number` doit recevoir le meme numero que ci-dessus. Il est
    -- laisse inchange ici : le renseigner demande la valeur reelle, que ce
    -- fichier ne contient pas.
    updated_at    = now()
WHERE pi.provider_id = (SELECT id FROM public.payment_providers WHERE technical_id = 'mixx')
  AND pi.direction   = 'deposit'
  AND pi.bookmaker_id IS NULL;


-- --- 2. Moov Money : gabarit avec emplacement de montant -------------------
-- `requires_receipt = false` est CONSERVE : la somme est prelevee
-- directement, aucun recu n'est exige.
UPDATE public.payment_instructions pi
SET ussd_code  = '*155*2*2*<NUMERO_MARCHAND_MOOV>*<NUMERO_MARCHAND_MOOV>*{MONTANT}#',
    updated_at = now()
WHERE pi.provider_id = (SELECT id FROM public.payment_providers WHERE technical_id = 'moov_money')
  AND pi.direction   = 'deposit'
  AND pi.bookmaker_id IS NULL;


-- --- 3. Controles apres application ----------------------------------------
-- Doivent renvoyer 2 lignes, toutes avec :
--   finit_par_diese = true, contient_marqueur_montant = true,
--   contient_espace = false
--
--   SELECT pp.technical_id,
--          length(pi.ussd_code) AS longueur,
--          pi.ussd_code LIKE '%#'          AS finit_par_diese,
--          pi.ussd_code LIKE '%{MONTANT}%' AS contient_marqueur_montant,
--          pi.ussd_code LIKE '% %'         AS contient_espace
--   FROM public.payment_instructions pi
--   JOIN public.payment_providers pp ON pp.id = pi.provider_id
--   WHERE pi.direction = 'deposit' AND pi.is_active;

COMMIT;


-- =============================================================================
-- ROLLBACK — restaure l'etat releve avant modification
-- =============================================================================
--
-- BEGIN;
--
-- UPDATE public.payment_instructions pi
-- SET ussd_code = '*145*', updated_at = now()
-- WHERE pi.provider_id = (SELECT id FROM public.payment_providers WHERE technical_id = 'mixx')
--   AND pi.direction = 'deposit' AND pi.bookmaker_id IS NULL;
--
-- -- Pour Moov, la valeur d'origine complete (33 caracteres) doit etre relevee
-- -- AVANT l'application et collee ici. Ne pas la reconstituer de memoire :
-- --   SELECT ussd_code FROM public.payment_instructions
-- --   WHERE provider_id = (SELECT id FROM payment_providers WHERE technical_id='moov_money')
-- --     AND direction='deposit';
--
-- COMMIT;
--
-- =============================================================================
-- POINT EN SUSPENS : AUCUNE INSTRUCTION DE RETRAIT
-- =============================================================================
--
--   Aucune ligne `direction = 'withdrawal'` n'existe, ni en production ni dans
--   le gabarit fourni. Ce fichier n'en cree AUCUNE.
--
--   Consequence assumee : le parcours de retrait n'affiche aujourd'hui aucune
--   syntaxe. Le composant `PaymentInstruction` affiche desormais un
--   avertissement explicite (« Consignes de retrait indisponibles ») au lieu de
--   disparaitre silencieusement.
--
--   Inventer une syntaxe de retrait serait dangereux : envoyer un retrait vers
--   un numero non verifie, c'est perdre l'argent de l'utilisateur. Si
--   l'exploitant fournit un jour un gabarit de retrait verifie, il suffira
--   d'ajouter une ligne `withdrawal` — le code n'a rien a changer.
--
-- =============================================================================
