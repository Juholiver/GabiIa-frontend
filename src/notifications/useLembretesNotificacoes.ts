import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { obterToken } from '@/storage/token';
import { verificarLembretesVencidos } from './lembretes';
import { configurarNotificacoes } from './notificacoes';

/** Intervalo de verificação de lembretes com o app em primeiro plano. */
export const INTERVALO_LEMBRETES_MS = 15_000;

type Assinante = {
  /** Chamado quando ao menos um lembrete foi disparado (ex.: recarregar a lista). */
  aoDisparar?: () => void;
};

type Opcoes = {
  aoDisparar?: () => void;
};

// Monitor único compartilhado por todas as telas montadas (Home + Tarefas):
// evita dois timers consultando o backend ao mesmo tempo.
const assinantes = new Set<Assinante>();
let timerGlobal: ReturnType<typeof setInterval> | null = null;
let assinaturaAppState: { remove: () => void } | null = null;

async function checarLembretesGlobais(): Promise<void> {
  const token = await obterToken();
  if (!token) return;
  const resultado = await verificarLembretesVencidos(token);
  if (resultado.disparados > 0) {
    assinantes.forEach((assinante) => assinante.aoDisparar?.());
  }
}

function iniciarMonitorSeNecessario(): void {
  if (timerGlobal) return;
  void checarLembretesGlobais();
  timerGlobal = setInterval(() => {
    if (AppState.currentState === 'active') {
      void checarLembretesGlobais();
    }
  }, INTERVALO_LEMBRETES_MS);
  assinaturaAppState = AppState.addEventListener('change', (estado) => {
    if (estado === 'active') {
      void checarLembretesGlobais();
    }
  });
}

function pararMonitorSeVazio(): void {
  if (assinantes.size > 0) return;
  if (timerGlobal) {
    clearInterval(timerGlobal);
    timerGlobal = null;
  }
  assinaturaAppState?.remove();
  assinaturaAppState = null;
}

/**
 * Mantém a verificação periódica de `GET /tasks/due-reminders` enquanto ao
 * menos uma tela que usa o hook está montada. Verifica imediatamente ao
 * montar, a cada 15 s (com o app ativo) e ao voltar do segundo plano.
 */
export function useLembretesNotificacoes(ativo = true, opcoes: Opcoes = {}): void {
  const assinanteRef = useRef<Assinante>({});
  const { aoDisparar } = opcoes;

  useEffect(() => {
    assinanteRef.current.aoDisparar = aoDisparar;
  }, [aoDisparar]);

  useEffect(() => {
    if (!ativo) return;

    const assinante = assinanteRef.current;
    assinantes.add(assinante);
    void configurarNotificacoes();
    iniciarMonitorSeNecessario();

    return () => {
      assinantes.delete(assinante);
      pararMonitorSeVazio();
    };
  }, [ativo]);
}
