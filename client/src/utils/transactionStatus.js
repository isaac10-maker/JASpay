/**
 * transactionStatus — libellés et classes d'affichage des statuts et types de
 * transaction.
 *
 * POURQUOI CE MODULE
 * ------------------
 * Ces trois tables vivaient en double dans Transactions.jsx et
 * TransactionDetail.jsx, avec exactement le même contenu. Deux copies, c'est
 * une correction qui n'atterrit que dans une seule des deux pages.
 *
 * POINT IMPORTANT SUR TAILWIND
 * ----------------------------
 * Les valeurs sont des noms de classes écrites EN TOUTES LETTRES. Tailwind
 * analyse le source pour décider quoi générer ; une classe assemblée à
 * l'exécution (`border-${x}`) n'existe dans aucun fichier et n'est donc jamais
 * produite. C'est ce qui rendait les badges de statut sans bordure.
 */

export const STATUS_LABELS = {
  pending: 'En attente',
  processing: 'En cours de traitement',
  awaiting_user_action: 'Action utilisateur requise',
  completed: 'Validée',
  rejected: 'Rejetée',
  cancelled: 'Annulée',
};

export const STATUS_COLORS = {
  pending: 'text-electric-500',
  processing: 'text-electric-500',
  awaiting_user_action: 'text-orange-400',
  completed: 'text-success-500',
  rejected: 'text-danger',
  cancelled: 'text-gray-400',
};

export const STATUS_BORDER = {
  pending: 'border-electric-500/40',
  processing: 'border-electric-500/40',
  awaiting_user_action: 'border-orange-400/40',
  completed: 'border-success-500/40',
  rejected: 'border-danger/40',
  cancelled: 'border-white/20',
};

export const TYPE_LABELS = {
  deposit: 'Dépôt',
  withdrawal: 'Retrait',
};

export const getStatusLabel = (status) => STATUS_LABELS[status] || status;
export const getStatusColor = (status) => STATUS_COLORS[status] || 'text-gray-400';
export const getStatusBorder = (status) => STATUS_BORDER[status] || 'border-white/20';
export const getTypeLabel = (type) => TYPE_LABELS[type] || type;
