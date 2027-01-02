import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { API_URL } from '@/api/client';
import { obterToken } from '@/storage/token';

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

/** Máximo de caracteres enviados ao backend (limite do endpoint /tts). */
const TEXTO_MAX_TTS = 800;

/** Espera máxima para o áudio começar antes de usar a voz do sistema (ms). */
const TIMEOUT_INICIO_MS = 15_000;

/** Intervalo de verificação de fim/erro do player (ms). */
const INTERVALO_POLL_MS = 250;

/**
 * Timeout do download do MP3 no navegador (ms). O Edge-TTS é intermitente
 * na primeira conexão (já vimos 4s a >15s), então o orçamento é generoso:
 * ouvir a Francisca vale mais esperar do que cair na voz robótica.
 */
const TIMEOUT_DOWNLOAD_MS = 30_000;

/**
 * Geração da fala atual. Cada nova fala (ou `pararFala`) incrementa o número;
 * callbacks de falas antigas são ignorados para nunca "vazar" estado.
 */
let geracaoAtual = 0;

/** Registro da fala ativa no momento (voz Francisca via expo-audio, se houver). */
type FalaAtiva = {
  /** Para o player, o polling e libera o blob — idempotente. */
  encerrar: () => void;
  /** Marca a fala como assumida por outra (para não disparar fallback). */
  abandonar: () => void;
};

let falaAtiva: FalaAtiva | null = null;

/** Normaliza o texto para uma fala mais natural (sem quebras de linha extras). */
export function limparTextoParaFala(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Trunca o texto no limite do endpoint /tts, cortando numa palavra. */
function truncarParaTts(texto: string): string {
  if (texto.length <= TEXTO_MAX_TTS) {
    return texto;
  }
  const cortado = texto.slice(0, TEXTO_MAX_TTS - 1);
  const ultimoEspaco = cortado.lastIndexOf(' ');
  const base = ultimoEspaco > TEXTO_MAX_TTS * 0.7 ? cortado.slice(0, ultimoEspaco) : cortado;
  return `${base.trimEnd()}…`;
}

/** Revoga a URL de blob criada no navegador (no nativo nunca existe). */
function liberarBlob(blobUrl: string | null): void {
  if (!blobUrl) {
    return;
  }
  try {
    URL.revokeObjectURL(blobUrl);
  } catch {
    // Só existe no navegador; no nativo não há o que liberar.
  }
}

/** Para o player da Francisca (se houver) e libera recursos. Idempotente. */
function encerrarFalaAtiva(): void {
  const atual = falaAtiva;
  falaAtiva = null;
  if (!atual) {
    return;
  }
  atual.abandonar();
  atual.encerrar();
}

/** Interrompe qualquer fala do sistema (expo-speech) sem esperar. */
function pararSpeechBestEffort(): void {
  try {
    const parada = Speech.stop();
    if (parada && typeof parada.then === 'function') {
      void parada.catch(() => undefined);
    }
  } catch {
    // Melhor esforço: não há o que fazer se o mecanismo de fala falhar.
  }
}

/**
 * Fala com a voz do sistema (expo-speech) — usado como fallback quando a
 * voz Francisca (Edge-TTS) não está disponível.
 */
function falarComExpoSpeech(conteudo: string, ativo: () => boolean, retornos: RetornosTts): void {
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
      if (ativo()) {
        retornos.aoErro?.(erro);
        retornos.aoTerminar?.();
      }
    }
  };

  // Interrompe qualquer fala do sistema em andamento antes de iniciar a nova.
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
 * Tenta falar com a voz Francisca (Edge-TTS) via GET /api/v1/tts.
 *
 * Resolve `true` quando o áudio assumiu a fala (ou quando outra fala mais
 * nova assumiu — aí não se faz fallback). Resolve `false` quando não foi
 * possível começar (sem token, rede, erro antes do início): nesse caso o
 * chamador usa a voz do sistema como fallback.
 */
async function tentarFrancisca(
  conteudo: string,
  geracao: number,
  ativo: () => boolean,
  retornos: RetornosTts,
): Promise<boolean> {
  let token: string | null = null;
  try {
    token = await obterToken();
  } catch {
    token = null;
  }
  if (!token) {
    return false;
  }
  if (!ativo()) {
    return true;
  }

  const url = `${API_URL}/tts?texto=${encodeURIComponent(truncarParaTts(conteudo))}`;
  const autorizacao = `Bearer ${token}`;

  let player: AudioPlayer;
  let blobUrl: string | null = null;

  try {
    if (Platform.OS === 'web') {
      // No navegador o <audio> não envia headers: baixa o MP3 com o JWT
      // e toca a partir de um blob local.
      const resposta = await fetch(url, {
        headers: { Authorization: autorizacao },
        signal: AbortSignal.timeout(TIMEOUT_DOWNLOAD_MS),
      });
      if (!resposta.ok) {
        return false;
      }
      const blob = await resposta.blob();
      if (!ativo()) {
        return true;
      }
      blobUrl = URL.createObjectURL(blob);
      player = createAudioPlayer(blobUrl);
    } else {
      // Nativo (Android/iOS): o player aplica os headers na requisição.
      player = createAudioPlayer({ uri: url, headers: { Authorization: autorizacao } });
    }
  } catch {
    return false;
  }

  if (!ativo()) {
    try {
      player.remove();
    } catch {
      // Melhor esforço: player recém-criado.
    }
    liberarBlob(blobUrl);
    return true;
  }

  return new Promise<boolean>((resolve) => {
    let decidido = false;
    let terminado = false;
    let poll: ReturnType<typeof setInterval> | null = null;
    let assinatura: { remove: () => void } | null = null;
    const inicio = Date.now();

    const liberar = () => {
      if (poll !== null) {
        clearInterval(poll);
        poll = null;
      }
      try {
        assinatura?.remove();
      } catch {
        // Melhor esforço: assinatura pode já ter sido removida.
      }
      assinatura = null;
      try {
        player.pause();
      } catch {
        // Melhor esforço: o player pode já ter sido liberado.
      }
      try {
        player.remove();
      } catch {
        // Melhor esforço: o player pode já ter sido liberado.
      }
      liberarBlob(blobUrl);
      blobUrl = null;
      falaAtiva = null;
    };

    const decidirComecou = () => {
      if (decidido) {
        return;
      }
      decidido = true;
      if (ativo()) {
        retornos.aoIniciar?.();
      }
      resolve(true);
    };

    const decidirFalhou = () => {
      if (decidido) {
        return;
      }
      decidido = true;
      resolve(false);
    };

    const concluir = () => {
      if (terminado || geracao !== geracaoAtual) {
        return;
      }
      terminado = true;
      liberar();
      if (ativo()) {
        retornos.aoTerminar?.();
      }
    };

    const tratarStatus = (st: AudioStatus) => {
      if (terminado || geracao !== geracaoAtual) {
        return;
      }
      if (st.error) {
        if (!decidido) {
          // Erro antes de começar: quem chamou passa para a voz do sistema.
          terminado = true;
          liberar();
          decidirFalhou();
        } else {
          // Erro com áudio já em andamento: só encerra (a resposta está na tela).
          concluir();
        }
        return;
      }
      if (st.didJustFinish) {
        decidirComecou();
        concluir();
        return;
      }
      if (st.playing) {
        decidirComecou();
      }
    };

    try {
      assinatura = player.addListener('playbackStatusUpdate', (st) => {
        try {
          tratarStatus(st);
        } catch {
          // Status vindo de um player já liberado: ignora.
        }
      });
    } catch {
      // Sem listener (improvável): o polling abaixo dá conta.
      assinatura = null;
    }

    // No navegador o fim do áudio (onended) não emite evento: por isso
    // também verificamos `currentStatus` em intervalo fixo.
    poll = setInterval(() => {
      if (terminado) {
        return;
      }
      if (geracao !== geracaoAtual) {
        // Outra fala assumiu: encerra sem disparar callbacks.
        terminado = true;
        liberar();
        return;
      }
      try {
        tratarStatus(player.currentStatus);
      } catch {
        // Player já liberado por outra via: ignora.
      }
      if (!decidido && Date.now() - inicio >= TIMEOUT_INICIO_MS) {
        // Demorou demais: desiste da Francisca e usa a voz do sistema.
        terminado = true;
        liberar();
        decidirFalhou();
      }
    }, INTERVALO_POLL_MS);

    falaAtiva = {
      encerrar: liberar,
      abandonar: () => {
        if (!decidido) {
          // Outra fala assumiu: não faz fallback (a nova fala cuida do áudio).
          decidido = true;
          resolve(true);
        }
      },
    };

    try {
      player.play();
    } catch (erro) {
      if (!terminado) {
        terminado = true;
        liberar();
        if (decidido) {
          retornos.aoErro?.(erro);
        } else {
          decidirFalhou();
        }
      }
    }
  });
}

/**
 * Fala `texto` em pt-BR (Fase 7).
 *
 * - Usa a voz Francisca (Edge-TTS) quando possível; cai para a voz do
 *   sistema (expo-speech) se o áudio não puder ser gerado/tocado.
 * - Sempre cancela a fala anterior antes de começar (TTS nunca sobrepõe).
 * - Falhas são comunicadas por `aoErro`/`aoTerminar` — nunca lançam exceção,
 *   pois a resposta já está visível na tela (degradação graciosa).
 */
export function falar(texto: string, retornos: RetornosTts = {}): void {
  const conteudo = limparTextoParaFala(texto);
  const geracao = ++geracaoAtual;

  // Interrompe qualquer fala em andamento antes de iniciar a nova.
  encerrarFalaAtiva();
  pararSpeechBestEffort();

  if (!conteudo) {
    retornos.aoTerminar?.();
    return;
  }

  const ativo = () => geracao === geracaoAtual;

  void tentarFrancisca(conteudo, geracao, ativo, retornos).then(
    (comecou) => {
      if (!comecou && ativo()) {
        falarComExpoSpeech(conteudo, ativo, retornos);
      }
    },
    () => {
      // Falha inesperada: degrada para a voz do sistema.
      if (ativo()) {
        falarComExpoSpeech(conteudo, ativo, retornos);
      }
    },
  );
}

/**
 * Cancela a fala atual (usado ao iniciar uma nova escuta, ao enviar nova
 * mensagem ou ao sair da tela). Idempotente e seguro se nada estiver falando.
 */
export async function pararFala(): Promise<void> {
  // Invalida callbacks de qualquer fala pendente.
  geracaoAtual++;
  encerrarFalaAtiva();
  pararSpeechBestEffort();
  try {
    await Speech.stop();
  } catch {
    // Melhor esforço: não há o que fazer se o mecanismo de fala falhar.
  }
}

/** Indica se o TTS está falando neste momento (para testes/diagnóstico). */
export async function estaFalando(): Promise<boolean> {
  if (falaAtiva) {
    return true;
  }
  try {
    return await Speech.isSpeakingAsync();
  } catch {
    return false;
  }
}
