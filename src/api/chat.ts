import { apiFetch } from './client';

/** Resposta de POST /chat (contrato da Fase 0 do backend). */
export type ChatResponse = {
  conversation_id: string;
  message: string;
  /** Humor da resposta — usado para trocar o vídeo do avatar (Fase 5). */
  mood?: 'feliz' | 'normal' | 'brava';
  provider?: string;
  tools_used?: string[];
  sources?: string[];
};

export type ChatEnvio = {
  message: string;
  /** `null` cria conversa nova; depois, envie o ID retornado para manter o contexto. */
  conversation_id?: string | null;
};

/** Endpoints de chat (autenticado). */
export const chatApi = {
  /**
   * POST /chat — mensagem → resposta da Gabizinha.
   * Timeout bem maior que o padrão: o LLM (NVIDIA) pode demorar ~45–120s
   * para responder (já observei 118s em teste real); 180s dá margem sem
   * deixar o app pendurado.
   */
  enviar: (dados: ChatEnvio, token: string) =>
    apiFetch<ChatResponse>('/chat', { method: 'POST', body: dados, token, timeoutMs: 180_000 }),
};
