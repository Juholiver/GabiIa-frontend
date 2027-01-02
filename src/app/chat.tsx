import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ApiError } from '@/api/client';
import { chatApi, type ChatResponse } from '@/api/chat';
import { conversasApi } from '@/api/conversations';
import { AvatarGabizinha, normalizarMood, type Mood } from '@/components/AvatarGabizinha';
import { MessageBubble } from '@/components/MessageBubble';
import { VoiceButton, type EstadoVoz } from '@/components/VoiceButton';
import { salvarMood } from '@/storage/mood';
import { obterToken, removerToken } from '@/storage/token';
import { colors, font, radius, spacing } from '@/theme';
import {
  MENSAGENS_VOZ,
  iniciarEscuta,
  liberarEscuta,
  pararEscuta,
  pedirPermissaoMicrofone,
  verificarDisponibilidade,
} from '@/voice/stt';
import { falar, pararFala } from '@/voice/tts';

type Mensagem = {
  id: string;
  papel: 'user' | 'assistant';
  texto: string;
};

function novoId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Chat por texto + voz estilo Alexa.
 *
 * - Fase 4: bolhas, "pensando…", `conversation_id` mantido entre mensagens.
 * - Fase 5: `mood` da resposta troca o vídeo do avatar (fallback: normal).
 * - Fase 7: segure o microfone para falar (STT pt-BR) → envia → a resposta
 *   é falada em pt-BR (TTS) enquanto o vídeo do humor toca. Sem voz, o chat
 *   por texto continua funcionando normalmente (degradação graciosa).
 * - Fase 8: aceita `conversationId` na rota (vindo do histórico) e carrega
 *   as últimas 20 mensagens para continuar a conversa com contexto.
 */
export default function ChatScreen() {
  const params = useLocalSearchParams<{
    conversationId?: string | string[];
    voz?: string | string[];
  }>();
  const conversationIdInicial = Array.isArray(params.conversationId)
    ? params.conversationId[0]
    : params.conversationId;
  /** `?voz=1` (botão 🎤 da home): chega no chat com o microfone já escutando. */
  const vozDireta = (Array.isArray(params.voz) ? params.voz[0] : params.voz) === '1';

  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(
    conversationIdInicial ?? null,
  );
  const [carregandoHistorico, setCarregandoHistorico] = useState(
    Boolean(conversationIdInicial),
  );
  const [mood, setMood] = useState<Mood>('normal');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Voz (Fase 7)
  const [escutando, setEscutando] = useState(false);
  const [falando, setFalando] = useState(false);
  const [vozDisponivel, setVozDisponivel] = useState<boolean | null>(null);
  const pressionadoRef = useRef(false);
  const solicitandoRef = useRef(false);

  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [mensagens, enviando, escutando]);

  // Descobre se o STT está disponível (web/Expo Go/sem motor → false).
  useEffect(() => {
    let ativo = true;
    void verificarDisponibilidade().then((disponivel) => {
      if (ativo) setVozDisponivel(disponivel);
    });
    return () => {
      ativo = false;
    };
  }, []);

  // Ao sair da tela: cancela fala e libera o reconhecedor nativo.
  useEffect(() => {
    return () => {
      void pararFala();
      void liberarEscuta();
    };
  }, []);

  // Fase 8: continuar conversa salva aberta pelo histórico (/conversa/[id]).
  useEffect(() => {
    if (!conversationIdInicial) return;
    let ativo = true;

    (async () => {
      try {
        const token = await obterToken();
        if (!token) {
          if (ativo) router.replace('/login');
          return;
        }
        if (ativo) setConversationId(conversationIdInicial);
        const detalhe = await conversasApi.obter(conversationIdInicial, token);
        if (!ativo) return;
        setMensagens(
          detalhe.messages
            .filter((m) => m.content.trim().length > 0)
            .map((m) => ({
              id: m.id,
              papel: m.role === 'user' ? ('user' as const) : ('assistant' as const),
              texto: m.content,
            })),
        );
      } catch (e) {
        if (!ativo) return;
        if (e instanceof ApiError && e.status === 401) {
          await removerToken();
          router.replace('/login');
          return;
        }
        if (e instanceof ApiError && e.status === 404) {
          // Conversa removida: segue como conversa nova, sem travar o chat.
          setConversationId(null);
          setErro('Conversa não encontrada. Uma nova conversa será iniciada.');
        } else {
          setErro(e instanceof ApiError ? e.message : 'Não foi possível carregar o histórico.');
        }
      } finally {
        if (ativo) setCarregandoHistorico(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [conversationIdInicial]);

  const enviar = async (conteudoBruto?: string, falarResposta = false) => {
    const conteudo = (conteudoBruto ?? texto).trim();
    if (!conteudo || enviando || carregandoHistorico) {
      return;
    }

    // Nova mensagem sempre interrompe fala em andamento (TTS nunca sobrepõe).
    void pararFala();
    setFalando(false);

    setErro(null);
    setEnviando(true);
    setTexto('');
    setMensagens((atual) => [...atual, { id: novoId(), papel: 'user', texto: conteudo }]);

    try {
      const token = await obterToken();
      if (!token) {
        router.replace('/login');
        return;
      }

      const resposta: ChatResponse = await chatApi.enviar(
        { message: conteudo, conversation_id: conversationId },
        token,
      );

      setConversationId(resposta.conversation_id);
      // Ausente/inválido → normal (Fase 5).
      const moodResposta = normalizarMood(resposta.mood);
      setMood(moodResposta);
      // Persiste para a Home exibir o mesmo humor ao voltar.
      void salvarMood(moodResposta);
      setMensagens((atual) => [
        ...atual,
        { id: novoId(), papel: 'assistant', texto: resposta.message },
      ]);

      // Resposta falada em pt-BR enquanto o vídeo do humor toca (Fase 7).
      // Se o TTS falhar, a resposta já está visível na tela (degradação graciosa).
      if (falarResposta) {
        falar(resposta.message, {
          aoIniciar: () => setFalando(true),
          aoTerminar: () => setFalando(false),
          aoErro: () => setFalando(false),
        });
      }
    } catch (e) {
      setErro(
        e instanceof ApiError
          ? e.message
          : 'Não foi possível enviar a mensagem. Tente novamente.',
      );
    } finally {
      setEnviando(false);
    }
  };

  /** Início do "segure para falar": permissão → STT pt-BR. */
  const iniciarVoz = async () => {
    if (enviando || escutando || solicitandoRef.current) {
      return;
    }
    solicitandoRef.current = true;
    pressionadoRef.current = true;

    // Interrompe a fala atual antes de ouvir (TTS não pode sobrepor/atrapalhar o STT).
    void pararFala();
    setFalando(false);
    setErro(null);

    try {
      const permissao = await pedirPermissaoMicrofone();
      if (!permissao.concedida) {
        setErro(permissao.mensagem ?? MENSAGENS_VOZ.semPermissao);
        return;
      }

      // Revalida a disponibilidade se a checagem inicial ainda não terminou.
      let disponivel = vozDisponivel;
      if (disponivel !== true) {
        disponivel = await verificarDisponibilidade();
        setVozDisponivel(disponivel);
      }
      if (!disponivel) {
        setErro(MENSAGENS_VOZ.indisponivel);
        return;
      }

      // Soltou o botão enquanto a permissão/checagem acontecia.
      if (!pressionadoRef.current) {
        return;
      }

      setEscutando(true);
      const resultado = await iniciarEscuta({
        aoParcial: (parcial) => setTexto(parcial),
        aoResultado: (transcrito) => {
          setEscutando(false);
          setTexto('');
          // Transcrição vai direto para POST /chat e a resposta é falada.
          void enviar(transcrito, true);
        },
        aoErro: (mensagem) => {
          // Degradação graciosa: o texto parcial (se houver) fica no campo
          // para o usuário editar/enviar digitando.
          setEscutando(false);
          setErro(mensagem);
        },
        aoFinalizar: () => setEscutando(false),
      });

      if (!resultado.ok) {
        setEscutando(false);
        if (resultado.mensagem) setErro(resultado.mensagem);
        return;
      }

      // Soltou o botão enquanto o reconhecedor iniciava: finaliza agora.
      if (!pressionadoRef.current) {
        void pararEscuta();
      }
    } finally {
      solicitandoRef.current = false;
    }
  };

  /** Fim do "segure para falar": pede o resultado final ao reconhecedor. */
  const soltarVoz = () => {
    pressionadoRef.current = false;
    void pararEscuta();
  };

  /** Botão de voz indisponível: avisa e mantém o chat por texto. */
  const avisarVozIndisponivel = () => {
    setErro(MENSAGENS_VOZ.indisponivel);
  };

  // Voz direta da home (?voz=1): inicia a escuta uma única vez, sem toque.
  // O toque seguinte no 🎤 finaliza (press-out → pararEscuta) e envia a fala.
  const vozAutoIniciadaRef = useRef(false);
  useEffect(() => {
    if (!vozDireta || vozAutoIniciadaRef.current || carregandoHistorico) {
      return;
    }
    vozAutoIniciadaRef.current = true;
    const timer = setTimeout(() => {
      void iniciarVoz();
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- iniciarVoz é estável na prática (guardado por refs); roda só ao montar com ?voz=1.
  }, [vozDireta, carregandoHistorico]);

  /** Toque no botão enquanto a Gabizinha fala: interrompe a fala. */
  const interromperFala = () => {
    void pararFala();
    setFalando(false);
  };

  const estadoVoz: EstadoVoz = escutando
    ? 'ouvindo'
    : enviando
      ? 'pensando'
      : falando
        ? 'falando'
        : 'ocioso';

  const rotuloStatus = escutando
    ? 'ouvindo…'
    : enviando
      ? 'pensando…'
      : falando
        ? 'falando…'
        : 'pronta para ajudar';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      {/* Cabeçalho com avatar (humor do vídeo acompanha a resposta) */}
      <View style={styles.topo}>
        <View style={styles.anelMini}>
          <AvatarGabizinha mood={mood} />
        </View>
        <View>
          <Text style={styles.nome}>Gabizinha</Text>
          <Text style={[styles.status, estadoVoz !== 'ocioso' && styles.statusAtivo]}>
            {rotuloStatus}
          </Text>
        </View>
      </View>

      <ScrollView ref={scrollRef} style={styles.messages} contentContainerStyle={styles.messagesContent}>
        {carregandoHistorico && (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.emptyHint}>Carregando conversa…</Text>
          </View>
        )}

        {mensagens.length === 0 && !enviando && !carregandoHistorico && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>💬</Text>
            <Text style={styles.emptyTitle}>Comece a conversar</Text>
            <Text style={styles.emptyHint}>
              Digite uma mensagem ou segure o microfone para falar com a Gabizinha.
            </Text>
          </View>
        )}

        {mensagens.map((m) => (
          <MessageBubble key={m.id} papel={m.papel} texto={m.texto} />
        ))}

        {enviando && (
          <View style={styles.linhaPensando}>
            <View style={styles.bolhaPensando}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.pensandoTexto}>pensando…</Text>
            </View>
          </View>
        )}

        {erro && (
          <View style={styles.erroBox}>
            <Text style={styles.erroTexto}>{erro}</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={texto}
          onChangeText={setTexto}
          placeholder="Digite ou segure o 🎤 para falar…"
          placeholderTextColor={colors.textSecondary}
          multiline
          editable={!enviando && !carregandoHistorico}
        />
        <VoiceButton
          estado={estadoVoz}
          disponivel={vozDisponivel === true}
          bloqueado={enviando || carregandoHistorico}
          onPressionarIniciar={() => {
            void iniciarVoz();
          }}
          onPressionarSoltar={soltarVoz}
          onIndisponivel={avisarVozIndisponivel}
          onInterromperFala={interromperFala}
        />
        <Pressable
          style={({ pressed }) => [
            styles.sendButton,
            (pressed || !texto.trim() || enviando || carregandoHistorico) &&
              styles.sendButtonDisabled,
          ]}
          onPress={() => {
            void enviar();
          }}
          disabled={!texto.trim() || enviando || carregandoHistorico}
        >
          <Text style={styles.sendButtonText}>➤</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  anelMini: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: colors.primarySoft,
    backgroundColor: colors.surfaceAlt,
  },
  nome: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '700',
  },
  status: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  statusAtivo: {
    color: colors.primarySoft,
  },
  messages: {
    flex: 1,
  },
  messagesContent: {
    padding: spacing.md,
    paddingBottom: spacing.lg,
  },
  emptyState: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xl,
  },
  emptyEmoji: {
    fontSize: 44,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '600',
  },
  emptyHint: {
    color: colors.textSecondary,
    fontSize: font.small,
    textAlign: 'center',
  },
  linhaPensando: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginBottom: spacing.sm,
  },
  bolhaPensando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderBottomLeftRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pensandoTexto: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  erroBox: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  erroTexto: {
    color: colors.danger,
    fontSize: font.small,
    textAlign: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 120,
  },
  sendButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    color: '#04121F',
    fontSize: 18,
    fontWeight: '700',
  },
});
