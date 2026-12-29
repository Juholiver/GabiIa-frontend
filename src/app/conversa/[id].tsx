import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { conversasApi, type MensagemHistorico } from '@/api/conversations';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { MessageBubble } from '@/components/MessageBubble';
import { obterToken, removerToken } from '@/storage/token';
import { colors, font, radius, spacing } from '@/theme';
import { formatarDataHora } from '@/utils/datas';

/**
 * Histórico de uma conversa (Fase 8).
 *
 * `GET /conversations/{id}` devolve as últimas 20 mensagens do usuário.
 * Permite continuar a conversa no chat (mantendo o `conversation_id`) ou
 * excluir a conversa com confirmação.
 */
export default function ConversaDetalheScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [mensagens, setMensagens] = useState<MensagemHistorico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [naoEncontrada, setNaoEncontrada] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const irParaLogin = useCallback(async () => {
    await removerToken();
    router.replace('/login');
  }, []);

  const tentarNovamente = () => {
    setCarregando(true);
    setErro(null);
    setNaoEncontrada(false);
    setTentativa((n) => n + 1);
  };

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const token = id ? await obterToken() : null;
        if (!ativo) return;

        if (!id) {
          setNaoEncontrada(true);
          setErro('Conversa não encontrada.');
          return;
        }
        if (!token) {
          router.replace('/login');
          return;
        }

        const detalhe = await conversasApi.obter(id, token);
        if (!ativo) return;
        setMensagens(detalhe.messages);
      } catch (e) {
        if (!ativo) return;
        if (e instanceof ApiError && e.status === 401) {
          await removerToken();
          router.replace('/login');
          return;
        }
        if (e instanceof ApiError && e.status === 404) {
          setNaoEncontrada(true);
          setErro('Conversa não encontrada. Ela pode ter sido excluída.');
          return;
        }
        setErro(e instanceof ApiError ? e.message : 'Não foi possível carregar a conversa.');
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [id, tentativa]);

  const voltarParaLista = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/conversas');
    }
  };

  const continuarConversa = () => {
    if (!id) return;
    router.push({ pathname: '/chat', params: { conversationId: id } });
  };

  const confirmarExclusao = async () => {
    if (!id || excluindo) return;
    setExcluindo(true);
    setErro(null);
    try {
      const token = await obterToken();
      if (!token) {
        await irParaLogin();
        return;
      }
      await conversasApi.excluir(id, token);
      setConfirmandoExclusao(false);
      voltarParaLista();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await irParaLogin();
        return;
      }
      setErro(e instanceof ApiError ? e.message : 'Não foi possível excluir a conversa.');
      setConfirmandoExclusao(false);
    } finally {
      setExcluindo(false);
    }
  };

  if (carregando) {
    return (
      <View style={[styles.container, styles.centro]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.textoAuxiliar}>Carregando histórico…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {erro && (
          <View style={styles.erroBox}>
            <Text style={styles.erroTexto}>{erro}</Text>
            {!naoEncontrada && (
              <Pressable
                accessibilityRole="button"
                onPress={tentarNovamente}
                style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
              >
                <Text style={styles.botaoSecundarioTexto}>Tentar novamente</Text>
              </Pressable>
            )}
          </View>
        )}

        {naoEncontrada && (
          <Pressable
            accessibilityRole="button"
            onPress={voltarParaLista}
            style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
          >
            <Text style={styles.botaoSecundarioTexto}>Voltar para conversas</Text>
          </Pressable>
        )}

        {!erro && (
          <>
            <View style={styles.info}>
              <Text style={styles.infoTitulo}>Últimas 20 mensagens</Text>
              {mensagens.length > 0 && (
                <Text style={styles.infoData}>
                  De {formatarDataHora(mensagens[0]?.created_at)} até{' '}
                  {formatarDataHora(mensagens[mensagens.length - 1]?.created_at)}
                </Text>
              )}
            </View>

            {mensagens.length === 0 ? (
              <View style={styles.vazio}>
                <Text style={styles.vazioEmoji}>💬</Text>
                <Text style={styles.vazioTitulo}>Conversa sem mensagens</Text>
                <Text style={styles.vazioDica}>
                  Envie uma mensagem para continuar esta conversa com a Gabizinha.
                </Text>
              </View>
            ) : (
              mensagens.map((m) => (
                <MessageBubble
                  key={m.id}
                  papel={m.role === 'user' ? 'user' : 'assistant'}
                  texto={m.content}
                />
              ))
            )}

            {id && (
              <View style={styles.acoesFinais}>
                <Pressable
                  accessibilityRole="button"
                  onPress={continuarConversa}
                  style={({ pressed }) => [styles.botaoPrimario, pressed && styles.pressed]}
                >
                  <Text style={styles.botaoPrimarioTexto}>Continuar conversando</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setConfirmandoExclusao(true)}
                  style={({ pressed }) => [styles.botaoPerigo, pressed && styles.pressed]}
                >
                  <Text style={styles.botaoPerigoTexto}>Excluir conversa</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={voltarParaLista}
                  style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
                >
                  <Text style={styles.botaoSecundarioTexto}>Voltar para conversas</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visivel={confirmandoExclusao}
        titulo="Excluir conversa?"
        mensagem="Todas as mensagens desta conversa serão apagadas. Essa ação não pode ser desfeita."
        textoConfirmar="Excluir"
        perigo
        ocupado={excluindo}
        onConfirmar={() => {
          void confirmarExclusao();
        }}
        onCancelar={() => setConfirmandoExclusao(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centro: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  textoAuxiliar: {
    color: colors.textSecondary,
    fontSize: font.body,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  info: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.xs,
    gap: 2,
  },
  infoTitulo: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
  },
  infoData: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  erroBox: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  erroTexto: {
    color: colors.danger,
    fontSize: font.small,
    textAlign: 'center',
  },
  vazio: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  vazioEmoji: {
    fontSize: 40,
  },
  vazioTitulo: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '600',
  },
  vazioDica: {
    color: colors.textSecondary,
    fontSize: font.small,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 19,
  },
  acoesFinais: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  botaoPrimario: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  botaoPrimarioTexto: {
    color: '#04121F',
    fontSize: font.button,
    fontWeight: '700',
  },
  botaoSecundario: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  botaoSecundarioTexto: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
  },
  botaoPerigo: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    paddingVertical: 12,
    alignItems: 'center',
  },
  botaoPerigoTexto: {
    color: colors.danger,
    fontSize: font.body,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
