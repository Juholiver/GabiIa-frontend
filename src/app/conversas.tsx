import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { conversasApi, type ConversaResumo } from '@/api/conversations';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { obterToken, removerToken } from '@/storage/token';
import { colors, font, radius, spacing } from '@/theme';
import { formatarDataHora } from '@/utils/datas';

/** Título exibido: usa `title` se existir; senão, data de criação por extenso. */
function tituloDaConversa(conversa: ConversaResumo): string {
  const titulo = conversa.title?.trim();
  if (titulo) return titulo;
  const referencia = conversa.created_at ?? conversa.updated_at;
  return referencia ? `Conversa de ${formatarDataHora(referencia)}` : 'Conversa sem título';
}

type ModoCarregamento = 'inicial' | 'fundo' | 'manual';

/**
 * Lista de conversas / histórico (Fase 8).
 *
 * - `GET /conversations?limit=50` (mais recentes primeiro)
 * - Abre o histórico em `/conversa/[id]` (últimas 20 mensagens)
 * - Exclui com confirmação via `DELETE /conversations/{id}`
 */
export default function ConversasScreen() {
  const [conversas, setConversas] = useState<ConversaResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<ConversaResumo | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const jaCarregouRef = useRef(false);

  const irParaLogin = useCallback(async () => {
    await removerToken();
    router.replace('/login');
  }, []);

  const carregar = useCallback(
    async (modo: ModoCarregamento = 'inicial') => {
      if (modo === 'inicial') setCarregando(true);
      if (modo === 'manual') setAtualizando(true);
      setErro(null);

      try {
        const token = await obterToken();
        if (!token) {
          await irParaLogin();
          return;
        }
        const lista = await conversasApi.listar(token);
        setConversas(lista);
        jaCarregouRef.current = true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await irParaLogin();
          return;
        }
        setErro(e instanceof ApiError ? e.message : 'Não foi possível carregar as conversas.');
      } finally {
        setCarregando(false);
        setAtualizando(false);
      }
    },
    [irParaLogin],
  );

  // Recarrega ao abrir e ao voltar do histórico/exclusão.
  useFocusEffect(
    useCallback(() => {
      void carregar(jaCarregouRef.current ? 'fundo' : 'inicial');
    }, [carregar]),
  );

  const confirmarExclusao = async () => {
    if (!paraExcluir || excluindo) return;
    setExcluindo(true);
    setErro(null);
    setAviso(null);

    try {
      const token = await obterToken();
      if (!token) {
        await irParaLogin();
        return;
      }
      await conversasApi.excluir(paraExcluir.id, token);
      setConversas((atual) => atual.filter((c) => c.id !== paraExcluir.id));
      setAviso('Conversa excluída.');
      setParaExcluir(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await irParaLogin();
        return;
      }
      setErro(e instanceof ApiError ? e.message : 'Não foi possível excluir a conversa.');
      setParaExcluir(null);
    } finally {
      setExcluindo(false);
    }
  };

  const abrirConversa = (id: string) => {
    router.push({ pathname: '/conversa/[id]', params: { id } });
  };

  const mostrarCarregandoInicial = carregando && conversas.length === 0;
  const mostrarVazio = !carregando && !erro && conversas.length === 0;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={() => {
              void carregar('manual');
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {mostrarCarregandoInicial && (
          <View style={styles.centro}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.textoAuxiliar}>Carregando conversas…</Text>
          </View>
        )}

        {erro && (
          <View style={styles.erroBox}>
            <Text style={styles.erroTexto}>{erro}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void carregar(conversas.length === 0 ? 'inicial' : 'manual');
              }}
              style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
            >
              <Text style={styles.botaoSecundarioTexto}>Tentar novamente</Text>
            </Pressable>
          </View>
        )}

        {aviso && (
          <View style={styles.avisoBox}>
            <Text style={styles.avisoTexto}>{aviso}</Text>
          </View>
        )}

        {mostrarVazio && (
          <View style={styles.vazio}>
            <Text style={styles.vazioEmoji}>🗂️</Text>
            <Text style={styles.vazioTitulo}>Nenhuma conversa ainda</Text>
            <Text style={styles.vazioDica}>
              Suas conversas com a Gabizinha aparecerão aqui assim que você começar a conversar.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/chat')}
              style={({ pressed }) => [styles.botaoPrimario, pressed && styles.pressed]}
            >
              <Text style={styles.botaoPrimarioTexto}>Começar a conversar</Text>
            </Pressable>
          </View>
        )}

        {conversas.length > 0 && (
          <>
            <View style={styles.cabecalhoLista}>
              <Text style={styles.contagem}>
                {conversas.length === 1
                  ? '1 conversa salva'
                  : `${conversas.length} conversas salvas`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Atualizar lista de conversas"
                onPress={() => {
                  void carregar('manual');
                }}
                style={({ pressed }) => [styles.botaoAtualizar, pressed && styles.pressed]}
              >
                <Text style={styles.botaoAtualizarTexto}>
                  {atualizando ? 'Atualizando…' : 'Atualizar'}
                </Text>
              </Pressable>
            </View>

            {conversas.map((conversa) => {
              const titulo = tituloDaConversa(conversa);
              return (
                <View key={conversa.id} style={styles.card}>
                  <Text style={styles.cardTitulo} numberOfLines={2}>
                    {titulo}
                  </Text>
                  <Text style={styles.cardData}>
                    Atualizada em {formatarDataHora(conversa.updated_at)}
                  </Text>

                  <View style={styles.acoesCard}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir histórico: ${titulo}`}
                      onPress={() => abrirConversa(conversa.id)}
                      style={({ pressed }) => [styles.botaoAbrir, pressed && styles.pressed]}
                    >
                      <Text style={styles.botaoAbrirTexto}>Abrir histórico</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Excluir conversa: ${titulo}`}
                      onPress={() => {
                        setAviso(null);
                        setParaExcluir(conversa);
                      }}
                      style={({ pressed }) => [styles.botaoExcluir, pressed && styles.pressed]}
                    >
                      <Text style={styles.botaoExcluirTexto}>Excluir</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visivel={paraExcluir !== null}
        titulo="Excluir conversa?"
        mensagem={
          paraExcluir
            ? `"${tituloDaConversa(paraExcluir)}" e todas as suas mensagens serão apagadas. Essa ação não pode ser desfeita.`
            : ''
        }
        textoConfirmar="Excluir"
        perigo
        ocupado={excluindo}
        onConfirmar={() => {
          void confirmarExclusao();
        }}
        onCancelar={() => setParaExcluir(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  centro: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  textoAuxiliar: {
    color: colors.textSecondary,
    fontSize: font.body,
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
  avisoBox: {
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    padding: spacing.sm,
  },
  avisoTexto: {
    color: colors.success,
    fontSize: font.small,
    textAlign: 'center',
  },
  vazio: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  vazioEmoji: {
    fontSize: 44,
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
    lineHeight: 19,
    maxWidth: 320,
  },
  botaoPrimario: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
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
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  botaoSecundarioTexto: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: '600',
  },
  cabecalhoLista: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  contagem: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  botaoAtualizar: {
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  botaoAtualizarTexto: {
    color: colors.primarySoft,
    fontSize: font.small,
    fontWeight: '600',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitulo: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
    lineHeight: 21,
  },
  cardData: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  acoesCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  botaoAbrir: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    alignItems: 'center',
  },
  botaoAbrirTexto: {
    color: colors.primarySoft,
    fontSize: font.small,
    fontWeight: '600',
  },
  botaoExcluir: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  botaoExcluirTexto: {
    color: colors.danger,
    fontSize: font.small,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
