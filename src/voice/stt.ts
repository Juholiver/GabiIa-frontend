import { PermissionsAndroid, Platform } from 'react-native';
import Voice, { type SpeechErrorEvent, type SpeechResultsEvent } from '@react-native-voice/voice';

/** Idioma do reconhecimento de fala (pt-BR — regra do PROMPT.md). */
export const IDIOMA_ESCUTA = 'pt-BR';

/** Textos amigáveis exibidos na tela (pt-BR). */
export const MENSAGENS_VOZ = {
  indisponivel:
    'O reconhecimento de voz não está disponível neste aparelho. Você pode digitar sua mensagem normalmente.',
  naoEntendi: 'Não entendi o que você disse. Tente falar de novo ou digite sua mensagem.',
  nadaOuvido: 'Não ouvi nada. Segure o microfone e fale de novo, ou digite sua mensagem.',
  semPermissao:
    'Sem acesso ao microfone não consigo te ouvir. Você pode digitar sua mensagem normalmente.',
  permissaoBloqueada:
    'O microfone está bloqueado nas configurações do aparelho. Ative a permissão de microfone para o Gabizinha AI ou continue digitando.',
  generico: 'Não consegui reconhecer sua fala agora. Tente de novo ou digite sua mensagem.',
} as const;

export type RetornosEscuta = {
  /** O reconhecedor começou a ouvir. */
  aoIniciar?: () => void;
  /** Transcrição parcial (atualizada enquanto o usuário fala). */
  aoParcial?: (texto: string) => void;
  /** Transcrição final — dispara uma única vez por sessão. */
  aoResultado?: (texto: string) => void;
  /** Erro amigável (pt-BR) — dispara uma única vez por sessão. */
  aoErro?: (mensagem: string) => void;
  /** A sessão terminou (resultado, erro ou cancelamento). */
  aoFinalizar?: () => void;
};

export type ResultadoPermissao = {
  concedida: boolean;
  /** Mensagem amigável quando negada. */
  mensagem?: string;
};

export type ResultadoInicio = {
  ok: boolean;
  mensagem?: string;
};

type Sessao = {
  retornos: RetornosEscuta;
  ultimoParcial: string;
  finalizada: boolean;
  timerFinalizacao: ReturnType<typeof setTimeout> | null;
};

/** Sessão de escuta ativa (o STT nativo é global — uma por vez). */
let sessaoAtual: Sessao | null = null;

/** O pacote nativo só existe em Android/iOS (no web não há módulo nativo). */
function plataformaSuportada(): boolean {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

/** Hipótese de transcrição da Web Speech API. */
type HipoteseWeb = { transcript?: string };

/** Um resultado do reconhecedor web (`isFinal` + primeira hipótese). */
type ResultadoWeb = { isFinal?: boolean; 0?: HipoteseWeb };

type EventoResultadoWeb = { results?: ArrayLike<ResultadoWeb> };
type EventoErroWeb = { error?: string };

/** Reconhecedor da Web Speech API (Chrome/Edge — web). */
type ReconhecedorWeb = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: ((evento: unknown) => void) | null;
  onresult: ((evento: EventoResultadoWeb) => void) | null;
  onerror: ((evento: EventoErroWeb) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

/** Instância web ativa (uma por vez, igual ao nativo). */
let reconhecedorWebAtual: ReconhecedorWeb | null = null;

/** Construtor da Web Speech API se o navegador expuser (Chrome/Edge). */
function construtorReconhecedorWeb(): (new () => ReconhecedorWeb) | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const janela = window as unknown as Record<string, unknown>;
  const construtor = janela.SpeechRecognition ?? janela.webkitSpeechRecognition;
  return typeof construtor === 'function' ? (construtor as new () => ReconhecedorWeb) : null;
}

/** Verifica se há motor de fala: nativo (`@react-native-voice/voice`) ou web. */
export async function verificarDisponibilidade(): Promise<boolean> {
  if (Platform.OS === 'web') {
    // Web: Web Speech API do navegador (Chrome/Edge).
    return construtorReconhecedorWeb() !== null;
  }
  if (!plataformaSuportada()) {
    return false;
  }
  try {
    const disponivel = await Voice.isAvailable();
    return Boolean(disponivel);
  } catch {
    // Módulo nativo ausente (ex.: Expo Go) ou motor indisponível.
    return false;
  }
}

/**
 * Pede a permissão de microfone com explicação amigável (Fase 7).
 *
 * - Android: diálogo do sistema com título/mensagem em pt-BR explicando o uso.
 * - iOS: o sistema pergunta no primeiro `Voice.start()` (texto do Info.plist
 *   configurado no plugin em `app.config.ts`).
 * - Web: reconhecimento indisponível — degrada para texto.
 */
export async function pedirPermissaoMicrofone(): Promise<ResultadoPermissao> {
  if (Platform.OS === 'web') {
    // O navegador pede a permissão no primeiro start() e responde 'not-allowed'
    // pelo evento de erro caso o usuário nego.
    return construtorReconhecedorWeb()
      ? { concedida: true }
      : { concedida: false, mensagem: MENSAGENS_VOZ.indisponivel };
  }
  if (!plataformaSuportada()) {
    return { concedida: false, mensagem: MENSAGENS_VOZ.indisponivel };
  }
  if (Platform.OS !== 'android') {
    return { concedida: true };
  }

  const permissao = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  try {
    if (await PermissionsAndroid.check(permissao)) {
      return { concedida: true };
    }
    const resultado = await PermissionsAndroid.request(permissao, {
      title: 'Microfone para falar com a Gabizinha',
      message:
        'A Gabizinha AI usa o microfone só enquanto você segura o botão de voz, para ouvir e entender o que você disse. Nada é gravado.',
      buttonPositive: 'Permitir',
      buttonNegative: 'Agora não',
    });
    if (resultado === PermissionsAndroid.RESULTS.GRANTED) {
      return { concedida: true };
    }
    if (resultado === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      return { concedida: false, mensagem: MENSAGENS_VOZ.permissaoBloqueada };
    }
    return { concedida: false, mensagem: MENSAGENS_VOZ.semPermissao };
  } catch {
    return { concedida: false, mensagem: MENSAGENS_VOZ.semPermissao };
  }
}

/** Extrai o primeiro texto não vazio da lista de hipóteses do reconhecedor. */
function extrairTexto(valores?: string[]): string | null {
  if (!Array.isArray(valores)) {
    return null;
  }
  for (const valor of valores) {
    if (typeof valor === 'string' && valor.trim()) {
      return valor.trim();
    }
  }
  return null;
}

function separarCodigo(bruto: string): { codigo: string; texto: string } {
  const limpo = bruto.trim();
  const comCodigo = /^(\d+)\s*\/\s*(.*)$/.exec(limpo);
  if (comCodigo) {
    return { codigo: comCodigo[1], texto: `${comCodigo[2]} ${limpo}`.toLowerCase() };
  }
  const soCodigo = /^(\d+)$/.exec(limpo);
  if (soCodigo) {
    return { codigo: soCodigo[1], texto: limpo };
  }
  return { codigo: '', texto: limpo.toLowerCase() };
}

function extrairInfoErro(entrada: unknown): { codigo: string; texto: string } {
  if (entrada == null) {
    return { codigo: '', texto: '' };
  }
  if (typeof entrada === 'string') {
    return separarCodigo(entrada);
  }
  if (entrada instanceof Error) {
    return separarCodigo(entrada.message ?? '');
  }
  if (typeof entrada === 'object') {
    const obj = entrada as { code?: unknown; message?: unknown; error?: unknown };
    if (obj.code != null || obj.message != null) {
      const base = separarCodigo(String(obj.message ?? ''));
      const codigo = obj.code != null ? String(obj.code).trim() : base.codigo;
      return { codigo, texto: base.texto };
    }
    if (obj.error != null) {
      return extrairInfoErro(obj.error);
    }
  }
  return separarCodigo(String(entrada));
}

/**
 * Traduz códigos/erros do reconhecedor em mensagens amigáveis em pt-BR.
 * Códigos Android (SpeechRecognizer): 1 timeout de rede, 2 rede, 3 áudio,
 * 4 servidor, 5 cliente, 6 silêncio, 7 não entendeu, 8 ocupado, 9 permissão,
 * 12/13 idioma indisponível.
 */
export function mensagemErroAmigavel(entrada: unknown): string {
  const { codigo, texto } = extrairInfoErro(entrada);
  const tem = (...codigos: string[]) => codigos.includes(codigo);
  const combina = (padrao: RegExp) => padrao.test(texto);

  if (tem('9') || combina(/permission|not permitted|denied|not-allowed|service-not-allowed/)) {
    return MENSAGENS_VOZ.semPermissao;
  }
  if (tem('7') || combina(/no match|no_match|no speech|no-speech/)) {
    return MENSAGENS_VOZ.naoEntendi;
  }
  if (tem('6') || combina(/speech timeout|timeout_no_speech/)) {
    return MENSAGENS_VOZ.nadaOuvido;
  }
  if (tem('1', '2') || combina(/network|offline|connection/)) {
    return 'Sem conexão para reconhecer a fala. Verifique a internet ou digite sua mensagem.';
  }
  if (tem('8') || combina(/busy/)) {
    return 'O reconhecimento de voz está ocupado. Aguarde um instante e tente de novo.';
  }
  if (tem('3') || combina(/audio/)) {
    return 'Não consegui acessar o microfone. Verifique se outro app está usando o microfone.';
  }
  if (tem('12', '13') || combina(/language|not supported|unavailable/)) {
    return 'O reconhecimento de voz em português não está disponível neste aparelho. Você pode digitar sua mensagem.';
  }
  return MENSAGENS_VOZ.generico;
}

function limparTimer(sessao: Sessao): void {
  if (sessao.timerFinalizacao) {
    clearTimeout(sessao.timerFinalizacao);
    sessao.timerFinalizacao = null;
  }
}

/** Encerra a sessão uma única vez e dispara os callbacks finais. */
function encerrarSessao(
  sessao: Sessao,
  motivo: 'resultado' | 'erro' | 'cancelada',
  texto?: string,
  mensagemErro?: string,
): void {
  if (sessao.finalizada) {
    return;
  }
  sessao.finalizada = true;
  limparTimer(sessao);
  if (sessaoAtual === sessao) {
    sessaoAtual = null;
  }

  if (motivo === 'resultado') {
    sessao.retornos.aoResultado?.(texto ?? '');
  } else if (motivo === 'erro') {
    sessao.retornos.aoErro?.(mensagemErro ?? MENSAGENS_VOZ.generico);
  }
  sessao.retornos.aoFinalizar?.();
}

/**
 * Inicia uma sessão de escuta no web via Web Speech API (Chrome/Edge).
 * O navegador reconhece em pt-BR e pede a permissão de microfone no start().
 */
function iniciarEscutaWeb(retornos: RetornosEscuta): ResultadoInicio {
  const Construtor = construtorReconhecedorWeb();
  if (!Construtor) {
    return { ok: false, mensagem: MENSAGENS_VOZ.indisponivel };
  }

  // Se houver sessão anterior presa (web ou nativa), encerra antes de começar.
  if (sessaoAtual) {
    void cancelarEscuta();
  }

  const sessao: Sessao = {
    retornos,
    ultimoParcial: '',
    finalizada: false,
    timerFinalizacao: null,
  };
  sessaoAtual = sessao;

  const reconhecedor = new Construtor();
  reconhecedor.lang = IDIOMA_ESCUTA;
  reconhecedor.continuous = true;
  reconhecedor.interimResults = true;

  reconhecedor.onstart = () => {
    if (sessaoAtual === sessao && !sessao.finalizada) {
      retornos.aoIniciar?.();
    }
  };

  reconhecedor.onresult = (evento) => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    const resultados = evento?.results;
    if (!resultados) {
      return;
    }
    let parcial: string | null = null;
    let final: string | null = null;
    for (let i = 0; i < resultados.length; i++) {
      const item = resultados[i];
      const texto = item?.[0]?.transcript?.trim();
      if (!texto) {
        continue;
      }
      if (item.isFinal) {
        final = texto;
      } else {
        parcial = texto;
      }
    }
    if (parcial) {
      sessao.ultimoParcial = parcial;
      retornos.aoParcial?.(parcial);
    }
    if (final) {
      encerrarSessao(sessao, 'resultado', final);
    }
  };

  reconhecedor.onerror = (evento) => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    const codigo = evento?.error;
    if (codigo === 'aborted' || codigo === 'canceled') {
      return; // cancelamento manual — quem chamou já tratou o fim.
    }
    encerrarSessao(sessao, 'erro', undefined, mensagemErroAmigavel(codigo));
  };

  reconhecedor.onend = () => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    // O motor parou sem resultado final: usa a última transcrição parcial.
    if (sessao.ultimoParcial) {
      encerrarSessao(sessao, 'resultado', sessao.ultimoParcial);
    } else {
      encerrarSessao(sessao, 'erro', undefined, MENSAGENS_VOZ.nadaOuvido);
    }
  };

  try {
    reconhecedor.start();
    reconhecedorWebAtual = reconhecedor;
    return { ok: true };
  } catch {
    if (sessaoAtual === sessao && !sessao.finalizada) {
      sessao.finalizada = true;
      limparTimer(sessao);
      sessaoAtual = null;
    }
    reconhecedorWebAtual = null;
    return { ok: false, mensagem: MENSAGENS_VOZ.generico };
  }
}

/**
 * Inicia uma sessão de escuta em pt-BR (Fase 7).
 * Deve ser chamado após `pedirPermissaoMicrofone()` conceder.
 */
export async function iniciarEscuta(retornos: RetornosEscuta): Promise<ResultadoInicio> {
  if (Platform.OS === 'web') {
    return iniciarEscutaWeb(retornos);
  }
  if (!plataformaSuportada()) {
    return { ok: false, mensagem: MENSAGENS_VOZ.indisponivel };
  }
  if (!(await verificarDisponibilidade())) {
    return { ok: false, mensagem: MENSAGENS_VOZ.indisponivel };
  }

  // Se houver sessão anterior presa, encerra antes de começar outra.
  if (sessaoAtual) {
    await cancelarEscuta();
  }

  const sessao: Sessao = {
    retornos,
    ultimoParcial: '',
    finalizada: false,
    timerFinalizacao: null,
  };
  sessaoAtual = sessao;

  Voice.onSpeechStart = () => {
    if (sessaoAtual === sessao && !sessao.finalizada) {
      retornos.aoIniciar?.();
    }
  };

  Voice.onSpeechPartialResults = (evento: SpeechResultsEvent) => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    const parcial = extrairTexto(evento?.value);
    if (parcial) {
      sessao.ultimoParcial = parcial;
      retornos.aoParcial?.(parcial);
    }
  };

  Voice.onSpeechResults = (evento: SpeechResultsEvent) => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    const texto = extrairTexto(evento?.value) ?? sessao.ultimoParcial;
    if (texto) {
      encerrarSessao(sessao, 'resultado', texto);
    } else {
      encerrarSessao(sessao, 'erro', undefined, MENSAGENS_VOZ.naoEntendi);
    }
  };

  Voice.onSpeechError = (evento: SpeechErrorEvent) => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    encerrarSessao(sessao, 'erro', undefined, mensagemErroAmigavel(evento?.error));
  };

  try {
    await Voice.start(IDIOMA_ESCUTA);
    return { ok: true };
  } catch (erro) {
    // Falha ao iniciar: a sessão ainda não produziu eventos — retorna a mensagem
    // para quem chamou (os callbacks não são disparados neste caso).
    if (sessaoAtual === sessao && !sessao.finalizada) {
      sessao.finalizada = true;
      limparTimer(sessao);
      sessaoAtual = null;
    }
    return { ok: false, mensagem: mensagemErroAmigavel(erro) };
  }
}

/**
 * Pede ao reconhecedor para finalizar (usuário soltou o botão).
 * O resultado final chega por `onSpeechResults`; se o motor não responder
 * em 2,5 s, usa a última transcrição parcial ou avisa que não ouviu nada.
 */
export async function pararEscuta(): Promise<void> {
  const sessao = sessaoAtual;
  if (!sessao || sessao.finalizada) {
    return;
  }

  limparTimer(sessao);
  sessao.timerFinalizacao = setTimeout(() => {
    if (sessaoAtual !== sessao || sessao.finalizada) {
      return;
    }
    if (sessao.ultimoParcial) {
      encerrarSessao(sessao, 'resultado', sessao.ultimoParcial);
    } else {
      encerrarSessao(sessao, 'erro', undefined, MENSAGENS_VOZ.naoEntendi);
    }
  }, 2500);

  if (Platform.OS === 'web') {
    try {
      reconhecedorWebAtual?.stop();
    } catch {
      // O timer acima encerra a sessão mesmo se o stop falhar.
    }
    return;
  }

  try {
    await Voice.stop();
  } catch {
    // O timer acima encerra a sessão mesmo se o stop falhar.
  }
}

/** Cancela a escuta em andamento sem disparar `aoResultado`/`aoErro`. */
export async function cancelarEscuta(): Promise<void> {
  const sessao = sessaoAtual;
  if (sessao && !sessao.finalizada) {
    sessao.finalizada = true;
    limparTimer(sessao);
    sessaoAtual = null;
    sessao.retornos.aoFinalizar?.();
  }
  if (Platform.OS === 'web') {
    try {
      reconhecedorWebAtual?.abort();
    } catch {
      // Melhor esforço.
    }
    reconhecedorWebAtual = null;
    return;
  }
  if (!plataformaSuportada()) {
    return;
  }
  try {
    await Voice.cancel();
  } catch {
    // Nada a fazer: melhor esforço.
  }
}

/** Libera o reconhecedor nativo (chamar ao desmontar a tela). */
export async function liberarEscuta(): Promise<void> {
  await cancelarEscuta();
  if (!plataformaSuportada()) {
    return;
  }
  try {
    await Voice.destroy();
  } catch {
    // Melhor esforço.
  }
  try {
    Voice.removeAllListeners();
  } catch {
    // Melhor esforço.
  }
}
