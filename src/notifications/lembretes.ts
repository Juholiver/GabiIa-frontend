/**
 * Fluxo de lembretes locais (Fase 8) — contrato do backend:
 *
 * 1. GET /tasks/due-reminders → tarefas vencidas, não concluídas e ainda
 *    não notificadas (`notification_sent = false`).
 * 2. Para cada lembrete, dispara uma notificação local com título/descrição.
 * 3. Só depois de a notificação ser apresentada, chama
 *    POST /tasks/{id}/notification-sent (204) para não repetir.
 *
 * Se a notificação não puder ser apresentada (ex.: permissão negada), o
 * lembrete permanece pendente no backend e será tentado de novo depois.
 */
import { ApiError } from '@/api/client';
import { tarefasApi } from '@/api/tasks';
import { dispararNotificacaoLocal } from './notificacoes';

let executando = false;

export type ResultadoLembretes = {
  /** Quantos lembretes foram efetivamente notificados e marcados como enviados. */
  disparados: number;
  /** Mensagem amigável quando a consulta à API falhou (ex.: offline). */
  erro?: string;
};

/**
 * Verifica lembretes vencidos e dispara as notificações locais.
 * Nunca lança: falhas de rede/permissão viram `{ disparados: 0 }` silencioso
 * para o timer de fundo não gerar erros no console.
 */
export async function verificarLembretesVencidos(token: string): Promise<ResultadoLembretes> {
  if (executando) {
    return { disparados: 0 };
  }
  executando = true;

  try {
    const lembretes = await tarefasApi.lembretesVencidos(token);
    let disparados = 0;

    for (const lembrete of lembretes) {
      const descricao = lembrete.description?.trim();
      const corpo = descricao || `Sua tarefa "${lembrete.title}" está na hora.`;

      const apresentada = await dispararNotificacaoLocal({
        id: lembrete.id,
        titulo: `Lembrete: ${lembrete.title}`,
        corpo,
      });

      if (!apresentada) {
        // Sem permissão/suporte: não marca como enviado para tentar de novo.
        continue;
      }

      try {
        await tarefasApi.marcarNotificacaoEnviada(lembrete.id, token);
      } catch {
        // Notificação já foi mostrada; na próxima verificação o backend
        // ainda pode devolvê-la, mas o `tag` (web) evita duplicar o aviso.
      }
      disparados += 1;
    }

    return { disparados };
  } catch (erro) {
    return {
      disparados: 0,
      erro: erro instanceof ApiError ? erro.message : 'Não foi possível verificar os lembretes.',
    };
  } finally {
    executando = false;
  }
}
