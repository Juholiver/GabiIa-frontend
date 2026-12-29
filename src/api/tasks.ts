import { apiFetch } from './client';

/** Item de GET /tasks. */
export type Tarefa = {
  id: string;
  title: string;
  description: string | null;
  /** ISO 8601 UTC ou null. */
  due_date: string | null;
  is_recurring: boolean;
  is_completed: boolean;
  notification_sent: boolean;
  created_at: string | null;
  updated_at: string | null;
};

/** Item de GET /tasks/due-reminders (lembretes vencidos ainda não notificados). */
export type LembreteVencido = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  is_recurring: boolean;
};

/** Campos de POST /tasks (enviados como query params, não JSON body). */
export type NovaTarefa = {
  title: string;
  description?: string | null;
  /** ISO 8601 com timezone; obrigatório estar no futuro. */
  due_date?: string | null;
  is_recurring?: boolean;
};

/** Campos de PUT /tasks/{id} (query params; só os enviados são alterados). */
export type AtualizacaoTarefa = {
  title?: string;
  description?: string;
  due_date?: string;
  is_recurring?: boolean;
  is_completed?: boolean;
};

type ValorQuery = string | number | boolean | null | undefined;

/**
 * Monta a query string manualmente (sem URLSearchParams, que tem suporte
 * irregular no React Native). Ignora valores nulos/indefinidos.
 */
function montarQuery(params: Record<string, ValorQuery>): string {
  const partes: string[] = [];
  for (const [chave, valor] of Object.entries(params)) {
    if (valor === null || valor === undefined || valor === '') continue;
    partes.push(`${encodeURIComponent(chave)}=${encodeURIComponent(String(valor))}`);
  }
  return partes.length > 0 ? `?${partes.join('&')}` : '';
}

/** Endpoints de tarefas/lembretes (Fase 8 — autenticados). */
export const tarefasApi = {
  /** GET /tasks?include_completed=false&limit=100 */
  listar: (
    token: string,
    opcoes: { includeCompleted?: boolean; limit?: number } = {},
  ) => {
    const { includeCompleted = false, limit = 100 } = opcoes;
    const query = montarQuery({
      include_completed: includeCompleted,
      limit: Math.min(Math.max(limit, 1), 500),
    });
    return apiFetch<Tarefa[]>(`/tasks${query}`, { token });
  },

  /** GET /tasks/{id} */
  obter: (id: string, token: string) =>
    apiFetch<Tarefa>(`/tasks/${encodeURIComponent(id)}`, { token }),

  /**
   * POST /tasks?... — cria (201). Os campos vão como query parameters.
   * `due_date` no passado → 400 com "A data de vencimento não pode estar no passado."
   */
  criar: (dados: NovaTarefa, token: string) => {
    const query = montarQuery({
      title: dados.title,
      description: dados.description ?? undefined,
      due_date: dados.due_date ?? undefined,
      is_recurring: dados.is_recurring ?? undefined,
    });
    return apiFetch<Tarefa>(`/tasks${query}`, { method: 'POST', token });
  },

  /** PUT /tasks/{id}?... — atualiza só os campos enviados (query parameters). */
  atualizar: (id: string, dados: AtualizacaoTarefa, token: string) => {
    const query = montarQuery({
      title: dados.title,
      description: dados.description,
      due_date: dados.due_date,
      is_recurring: dados.is_recurring,
      is_completed: dados.is_completed,
    });
    return apiFetch<Tarefa>(`/tasks/${encodeURIComponent(id)}${query}`, {
      method: 'PUT',
      token,
    });
  },

  /** DELETE /tasks/{id} — 204 */
  excluir: (id: string, token: string) =>
    apiFetch<void>(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', token }),

  /** GET /tasks/due-reminders — lembretes vencidos, não concluídos e ainda não notificados. */
  lembretesVencidos: (token: string) =>
    apiFetch<LembreteVencido[]>('/tasks/due-reminders', { token }),

  /** POST /tasks/{id}/notification-sent — 204; marca a notificação como processada. */
  marcarNotificacaoEnviada: (id: string, token: string) =>
    apiFetch<void>(`/tasks/${encodeURIComponent(id)}/notification-sent`, {
      method: 'POST',
      token,
    }),
};
