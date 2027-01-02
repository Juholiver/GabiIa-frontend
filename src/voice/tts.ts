import * as Speech from 'expo-speech';

/** Idioma da voz da Gabizinha (regra do PROMPT.md: pt-BR). */
export const IDIOMA_VOZ = 'pt-BR';

/** Configurações que deixam a voz mais natural (rate > 1 = mais rápido/natural; pitch > 1 = mais aguda/graciosa). */
export const CONFIG_VOZ: { rate: number; pitch: number } = {
  rate: 1.05,
  pitch: 1.1,
};

export type RetornosTts = {
  /** Chamado quando a fala realmente começa. */
  aoIniciar?: () => void;
  /** Chamado quando a fala termina (naturalmente, interrompida ou com erro). */
  aoTerminar?: () => void;
  /** Chamado se o TTS falhar (o app segue funcionando: a resposta fica na tela). */
  aoErro?: (erro: unknown) => void;
};

/**
 * Geração da fala atual. Cada nova fala (ou `pararFala`) incrementa o número;
 * callbacks de falas antigas são ignorados para nunca "vazar" estado.
 */
let geracaoAtual = 0;

/** Normaliza o texto para uma fala mais natural (sem quebras de linha extras). */
export function limparTextoParaFala(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * Fala `texto` em pt-BR (Fase 7).
 *
 * - Sempre cancela a fala anterior antes de começar (TTS nunca sobrepõe).
 * - Falhas são comunicadas por `aoErro`/`aoTerminar` — nunca lançam exceção,
 *   pois a resposta já está visível na tela (degradação graciosa).
 */
export function falar(texto: string, retornos: RetornosTts = {}): void {
  const conteudo = limparTextoParaFala(texto);
  const geracao = ++geracaoAtual;

  if (!conteudo) {
    retornos.aoTerminar?.();
    return;
  }

  const ativo = () => geracao === geracaoAtual;

  const iniciar = () => {
    if (!ativo()) {
      return;
    }
    try {
      Speech.speak(conteudo, {
        language: IDIOMA_VOZ,
        rate: CONFIG_VOZ.rate,
        pitch: CONFIG_VOZ.pitch,
        onStart: () => {
          if (ativo()) retornos.aoIniciar?.();
        },
        onDone: () => {
          if (ativo()) retornos.aoTerminar?.();
        },
        onStopped: () => {
          if (ativo()) retornos.aoTerminar?.();
        },
        onError: (erro) => {
          if (ativo()) {
            retornos.aoErro?.(erro);
            retornos.aoTerminar?.();
          }
        },
      });
    } catch (erro) {
      retornos.aoErro?.(erro);
      retornos.aoTerminar?.();
    }
  };

  // Interrompe qualquer fala em andamento antes de iniciar a nova.
  try {
    const parada = Speech.stop();
    if (parada && typeof parada.then === 'function') {
      void parada.then(iniciar, iniciar);
      return;
    }
  } catch {
    // Se o stop falhar, tenta falar mesmo assim.
  }
  iniciar();
}

/**
 * Cancela a fala atual (usado ao iniciar uma nova escuta, ao enviar nova
 * mensagem ou ao sair da tela). Idempotente e seguro se nada estiver falando.
 */
export async function pararFala(): Promise<void> {
  // Invalida callbacks de qualquer fala pendente.
  geracaoAtual++;
  try {
    await Speech.stop();
  } catch {
    // Melhor esforço: não há o que fazer se o mecanismo de fala falhar.
  }
}

/** Indica se o TTS está falando neste momento (para testes/diagnóstico). */
export async function estaFalando(): Promise<boolean> {
  try {
    return await Speech.isSpeakingAsync();
  } catch {
    return false;
  }
}
