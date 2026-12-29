/**
 * Notificações locais de lembretes (Fase 8).
 *
 * - Android/iOS: `expo-notifications` (handler em primeiro plano, canal
 *   Android "lembretes" e permissão POST_NOTIFICATIONS no Android 13+).
 * - Web: API `Notification` do navegador quando o usuário conceder permissão
 *   (degradação graciosa: sem suporte/permissão, retorna false e o lembrete
 *   não é marcado como enviado).
 *
 * O `expo-notifications` é carregado tardiamente (`require`) apenas fora do
 * web: no navegador o agendamento local não é implementado pela biblioteca.
 */
import { Platform } from 'react-native';

type ModuloNotificacoes = typeof import('expo-notifications');

/** Canal Android usado pelos lembretes (criado antes de pedir permissão). */
export const CANAL_LEMBRETES = 'lembretes';

/** Textos amigáveis em pt-BR (nunca mostram erro técnico). */
export const MENSAGENS_NOTIFICACAO = {
  naoSuportado: 'Notificações não são suportadas neste ambiente.',
  permissaoNegada:
    'Você bloqueou as notificações. Libere nas configurações para receber lembretes.',
  pedirPermissao: 'Ative as notificações para receber os lembretes das suas tarefas.',
  falhaAoPedir: 'Não foi possível pedir permissão para notificações. Tente novamente.',
} as const;

export type PermissaoNotificacao = {
  concedida: boolean;
  suportado: boolean;
  mensagem?: string;
};

export type ConteudoNotificacao = {
  /** ID da tarefa — usado como `tag` no web para não duplicar o aviso. */
  id: string;
  titulo: string;
  corpo: string;
};

function moduloNativo(): ModuloNotificacoes | null {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as ModuloNotificacoes;
  } catch {
    return null;
  }
}

let handlerConfigurado = false;
let canalConfigurado = false;

/** Mostra banner/lista/som quando a notificação chega com o app aberto. */
function garantirHandler(mod: ModuloNotificacoes): void {
  if (handlerConfigurado) return;
  mod.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerConfigurado = true;
}

/** No Android o canal precisa existir para o app poder notificar (e pedir permissão). */
async function garantirCanal(mod: ModuloNotificacoes): Promise<void> {
  if (Platform.OS !== 'android' || canalConfigurado) return;
  await mod.setNotificationChannelAsync(CANAL_LEMBRETES, {
    name: 'Lembretes de tarefas',
    description: 'Avisos quando uma tarefa chega na hora marcada.',
    importance: mod.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 200, 250],
    lightColor: '#4DA6FF',
    sound: 'default',
  });
  canalConfigurado = true;
}

function permissaoConcedida(mod: ModuloNotificacoes, settings: Awaited<ReturnType<ModuloNotificacoes['getPermissionsAsync']>>): boolean {
  return Boolean(
    settings.granted || settings.ios?.status === mod.IosAuthorizationStatus.PROVISIONAL,
  );
}

/**
 * Configura handler e canal nativos. Seguro de chamar várias vezes e em
 * qualquer plataforma; no web não faz nada (a permissão é do navegador).
 */
export async function configurarNotificacoes(): Promise<void> {
  const mod = moduloNativo();
  if (!mod) return;
  try {
    garantirHandler(mod);
    await garantirCanal(mod);
  } catch {
    // Nunca bloqueia o app por causa de notificações.
  }
}

/** Consulta o estado atual da permissão, sem abrir o diálogo do sistema. */
export async function verificarPermissaoNotificacoes(): Promise<PermissaoNotificacao> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.naoSuportado };
    }
    const estado = window.Notification.permission;
    if (estado === 'granted') {
      return { concedida: true, suportado: true };
    }
    return {
      concedida: false,
      suportado: true,
      mensagem:
        estado === 'denied'
          ? MENSAGENS_NOTIFICACAO.permissaoNegada
          : MENSAGENS_NOTIFICACAO.pedirPermissao,
    };
  }

  const mod = moduloNativo();
  if (!mod) {
    return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.naoSuportado };
  }

  try {
    const settings = await mod.getPermissionsAsync();
    if (permissaoConcedida(mod, settings)) {
      return { concedida: true, suportado: true };
    }
    return {
      concedida: false,
      suportado: true,
      mensagem: settings.canAskAgain
        ? MENSAGENS_NOTIFICACAO.pedirPermissao
        : MENSAGENS_NOTIFICACAO.permissaoNegada,
    };
  } catch {
    return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.naoSuportado };
  }
}

/** Pede permissão ao usuário (Android 13+, iOS, ou navegador no web). */
export async function solicitarPermissaoNotificacoes(): Promise<PermissaoNotificacao> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.naoSuportado };
    }
    const estado = window.Notification.permission;
    if (estado === 'granted') {
      return { concedida: true, suportado: true };
    }
    if (estado === 'denied') {
      return { concedida: false, suportado: true, mensagem: MENSAGENS_NOTIFICACAO.permissaoNegada };
    }
    try {
      const resultado = await window.Notification.requestPermission();
      if (resultado === 'granted') {
        return { concedida: true, suportado: true };
      }
      return {
        concedida: false,
        suportado: true,
        mensagem:
          resultado === 'denied'
            ? MENSAGENS_NOTIFICACAO.permissaoNegada
            : MENSAGENS_NOTIFICACAO.pedirPermissao,
      };
    } catch {
      return { concedida: false, suportado: true, mensagem: MENSAGENS_NOTIFICACAO.falhaAoPedir };
    }
  }

  const mod = moduloNativo();
  if (!mod) {
    return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.naoSuportado };
  }

  try {
    garantirHandler(mod);
    // O canal precisa existir antes do prompt no Android 13+.
    await garantirCanal(mod);
    const settings = await mod.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: true },
    });
    if (permissaoConcedida(mod, settings)) {
      return { concedida: true, suportado: true };
    }
    return {
      concedida: false,
      suportado: true,
      mensagem: settings.canAskAgain
        ? MENSAGENS_NOTIFICACAO.pedirPermissao
        : MENSAGENS_NOTIFICACAO.permissaoNegada,
    };
  } catch {
    return { concedida: false, suportado: false, mensagem: MENSAGENS_NOTIFICACAO.falhaAoPedir };
  }
}

/**
 * Apresenta a notificação local imediatamente.
 * Retorna `true` apenas se a notificação foi de fato entregue ao sistema —
 * o chamador só deve marcar `/notification-sent` nesse caso.
 */
export async function dispararNotificacaoLocal(conteudo: ConteudoNotificacao): Promise<boolean> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (window.Notification.permission !== 'granted') return false;
    try {
      // `tag` substitui um aviso anterior da mesma tarefa (não duplica).
      new window.Notification(conteudo.titulo, {
        body: conteudo.corpo,
        tag: `lembrete-${conteudo.id}`,
      });
      return true;
    } catch {
      return false;
    }
  }

  const mod = moduloNativo();
  if (!mod) return false;

  try {
    const permissao = await verificarPermissaoNotificacoes();
    if (!permissao.concedida) return false;

    garantirHandler(mod);
    await garantirCanal(mod);

    await mod.scheduleNotificationAsync({
      content: {
        title: conteudo.titulo,
        body: conteudo.corpo,
        data: { tarefaId: conteudo.id },
        sound: 'default',
        color: '#4DA6FF',
      },
      // Android: entrega imediata no canal "lembretes". iOS: trigger null.
      trigger: Platform.OS === 'android' ? { channelId: CANAL_LEMBRETES } : null,
    });
    return true;
  } catch {
    return false;
  }
}
