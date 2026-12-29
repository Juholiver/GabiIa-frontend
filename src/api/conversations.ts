import { apiFetch } from './client';

/** Item de GET /conversations. */
export type ConversaResumo = {
  id: string;
  title: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type PapelMensagem = 'user' | 'assistant' | 'system';

/** Item de messages em GET /conversations/{id}. */
export type MensagemHistorico = {
  id: string;
  role: PapelMensagem;
  content: string;
  created_at: string | null;
};

/** Resposta de GET /conversations/{id} (últimas 20 mensagens). */
export type ConversaDetalhe = {
  conversation_id: string;
  messages: MensagemHistorico[];
};

/** Endpoints de conversas/histórico (Fase 8 — autenticados). */
export const conversasApi = {
  /** GET /conversations?limit=50 — mais recentes primeiro. */
  listar: (token: string, limit = 50) =>
    apiFetch<ConversaResumo[]>(`/conversations?limit=${Math.min(Math.max(limit, 1), 100)}`, {
      token,
    }),

  /** GET /conversations/{id} — últimas 20 mensagens; 404 se não existir/for de outro usuário. */
  obter: (id: string, token: string) =>
    apiFetch<ConversaDetalhe>(`/conversations/${encodeURIComponent(id)}`, { token }),

  /** DELETE /conversations/{id} — 204; 404 se não existir/for de outro usuário. */
  excluir: (id: string, token: string) =>
    apiFetch<void>(`/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    }),
};
