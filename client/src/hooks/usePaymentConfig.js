/**
 * usePaymentConfig — chargement des données de configuration d'un parcours
 * de paiement (bookmakers, opérateurs, moyens de paiement par bookmaker).
 *
 * POURQUOI CE HOOK
 * ---------------------------------------------------------------------------
 * Deposit.jsx et Withdraw.jsx contenaient trois fonctions de chargement
 * rigoureusement identiques, copiées l'une de l'autre. Entretenir deux copies,
 * c'est garantir qu'une correction n'atterrisse que dans l'une des deux : la
 * correction des erreurs silencieuses en est l'exemple exact, elle devait être
 * écrite deux fois.
 *
 * CE QUE LE HOOK CORRIGE AUSSI
 * ---------------------------------------------------------------------------
 * L'ancien code faisait :
 *
 *     try { …invokeEdge… }
 *     catch { const { data, error } = await supabase…; if (!error) setX(data) }
 *
 * Si l'Edge échouait ET que le repli Supabase échouait, la liste restait vide
 * et AUCUN message n'était affiché. L'utilisateur voyait « aucun opérateur
 * disponible » alors que la cause était une panne. Ici les deux échecs
 * remontent une erreur explicite.
 *
 * Le repli direct sur Supabase reste légitime (RLS filtre `is_active`), mais
 * il ne renvoie PAS l'instruction de paiement : celle-ci n'est servie que par
 * l'Edge, qui est la source unique de vérité pour `requires_receipt`. Le hook
 * signale donc `degraded` pour que l'appelant sache que la règle de preuve
 * n'est pas connue et puisse refuser prudemment.
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { invokeEdge } from '../lib/edgeFunctions';

const MESSAGE_PANNE =
  "Impossible de charger la configuration de paiement. Vérifiez votre connexion, puis réessayez.";

export function usePaymentConfig(direction = 'deposit') {
  const [bookmakers, setBookmakers] = useState([]);
  const [providers, setProviders] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);

  const [loading, setLoading] = useState(true);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [error, setError] = useState('');
  // Vrai lorsque l'Edge n'a pas répondu et que les données viennent du repli
  // Supabase : l'instruction de paiement (donc `requires_receipt`) est alors
  // inconnue.
  const [degraded, setDegraded] = useState(false);

  const loadBookmakers = useCallback(async () => {
    const { data, error: err } = await invokeEdge('jaspay-config', '/api/bookmakers', 'GET');
    if (!err && Array.isArray(data?.bookmakers)) {
      return { rows: data.bookmakers, viaEdge: true };
    }

    const repli = await supabase
      .from('bookmakers')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (repli.error) throw new Error(MESSAGE_PANNE);
    return { rows: repli.data || [], viaEdge: false };
  }, []);

  const loadProviders = useCallback(async () => {
    const { data, error: err } = await invokeEdge(
      'jaspay-config',
      '/api/payment-providers',
      'GET'
    );
    if (!err && Array.isArray(data?.providers)) {
      return { rows: data.providers, viaEdge: true };
    }

    const repli = await supabase
      .from('payment_providers')
      .select('*')
      .eq('is_active', true);

    if (repli.error) throw new Error(MESSAGE_PANNE);
    return { rows: repli.data || [], viaEdge: false };
  }, []);

  /**
   * Charge les moyens de paiement d'un bookmaker, avec leur instruction.
   * `direction` est transmis à l'Edge : l'instruction renvoyée correspond au
   * sens de l'opération (dépôt ou retrait).
   */
  const loadPaymentMethods = useCallback(
    async (bookmakerId) => {
      if (!bookmakerId) {
        setPaymentMethods([]);
        setDegraded(false);
        return { rows: [], viaEdge: true };
      }

      setMethodsLoading(true);
      setError('');

      try {
        const { data, error: err } = await invokeEdge(
          'jaspay-config',
          `/api/payment-methods?bookmakerId=${encodeURIComponent(bookmakerId)}&direction=${direction}`,
          'GET'
        );

        if (!err && Array.isArray(data?.methods)) {
          setPaymentMethods(data.methods);
          setDegraded(false);
          return { rows: data.methods, viaEdge: true };
        }

        // Repli : les données de base sont lisibles directement, mais pas
        // l'instruction de paiement.
        const repli = await supabase
          .from('payment_methods')
          .select(`
            *,
            provider:payment_providers (*)
          `)
          .eq('bookmaker_id', bookmakerId)
          .eq('is_active', true);

        if (repli.error) throw new Error(MESSAGE_PANNE);

        setPaymentMethods(repli.data || []);
        setDegraded(true);
        return { rows: repli.data || [], viaEdge: false };
      } catch (err) {
        // Les deux sources ont échoué : on le dit, on ne laisse pas croire
        // qu'aucun opérateur n'est configuré.
        setPaymentMethods([]);
        setDegraded(true);
        setError(err.message || MESSAGE_PANNE);
        return { rows: [], viaEdge: false };
      } finally {
        setMethodsLoading(false);
      }
    },
    [direction]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [b, p] = await Promise.all([loadBookmakers(), loadProviders()]);
      setBookmakers(b.rows);
      setProviders(p.rows);
      setDegraded(!b.viaEdge || !p.viaEdge);
    } catch (err) {
      setBookmakers([]);
      setProviders([]);
      setError(err.message || MESSAGE_PANNE);
    } finally {
      setLoading(false);
    }
  }, [loadBookmakers, loadProviders]);

  useEffect(() => {
    reload();
  }, [reload]);

  return {
    bookmakers,
    providers,
    paymentMethods,
    loading,
    methodsLoading,
    error,
    degraded,
    loadPaymentMethods,
    reload,
    setError,
  };
}

export default usePaymentConfig;
