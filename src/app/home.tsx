import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Scene3DWrapper } from '@/components/Scene3D';
import { authApi, type UserInfo } from '@/api/auth';
import { AvatarGabizinha, type Mood } from '@/components/AvatarGabizinha';
import { useLembretesNotificacoes } from '@/notifications/useLembretesNotificacoes';
import { obterMood } from '@/storage/mood';
import { obterToken, removerToken } from '@/storage/token';
import { colors, font, radius, spacing } from '@/theme';

/** Alturas da "onda" decorativa (estilo home.jpg, sob a saudação). */
const ONDA = [6, 14, 22, 12, 26, 9, 18, 7, 24, 15, 10, 21, 13, 26, 8, 17, 23, 11, 19, 6, 20, 14, 25, 9];

/**
 * Home (Fase 3) — design baseado no `assets/images/home.jpg`:
 * saudação com onda, card central com chip "AI ASSISTANT", avatar em vídeo
 * em loop e botões de ação. Mantém a validação de sessão da Fase 2.
 */
export default function HomeScreen() {
  const [usuario, setUsuario] = useState<UserInfo | null>(null);
  const [carregando, setCarregando] = useState(true);
  // Último humor do chat (persistido): a Home mostra o mesmo humor da conversa.
  const [mood, setMood] = useState<Mood>('normal');

  // Lembretes vencidos disparam notificação local enquanto a Home está montada (Fase 8).
  useLembretesNotificacoes(!carregando);

  // Recarrega o humor a cada foco (volta do chat) para refletir a última resposta.
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      void obterMood().then((m) => {
        if (ativo) setMood(m);
      });
      return () => {
        ativo = false;
      };
    }, []),
  );

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const token = await obterToken();
        if (!token) {
          router.replace('/login');
          return;
        }
        const dados = await authApi.me(token);
        if (ativo) setUsuario(dados);
      } catch {
        await removerToken();
        if (ativo) router.replace('/login');
      } finally {
        if (ativo) setCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, []);

  const sair = async () => {
    await removerToken();
    router.replace('/login');
  };

  if (carregando) {
    return (
      <View style={[styles.container, styles.centralizado]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.carregandoTexto}>Carregando…</Text>
      </View>
    );
  }

  return (
    <Scene3DWrapper mood={mood}>
      <ScrollView style={styles.container} contentContainerStyle={styles.conteudo}>
        {/* Saudação (home.jpg: "Hello, Alex / What would you like…") */}
        <View style={styles.card}>
          <Text style={styles.saudacao}>Olá, {usuario?.username ?? 'você'}! 👋</Text>
          <Text style={styles.pergunta}>O que vamos fazer hoje?</Text>
          <View style={styles.onda}>
            {ONDA.map((altura, i) => (
              <View
                key={i}
                style={[
                  styles.barra,
                  { height: altura },
                  i % 3 === 0 && styles.barraDestaque,
                ]}
              />
            ))}
          </View>
        </View>

        {/* Avatar (home.jpg: card central com chip "AI ASSISTANT" e brilho) */}
        <View style={styles.cardAvatar}>
          <View style={styles.chip}>
            <Text style={styles.chipTexto}>AI ASSISTANT</Text>
          </View>

          <View style={styles.anel}>
            <AvatarGabizinha mood={mood} />
          </View>

          <View style={styles.bolha}>
            <Text style={styles.bolhaTexto}>Olá! Como posso ajudar você hoje?</Text>
          </View>
        </View>

        {/* Ações */}
        <Pressable
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          onPress={() => router.push('/chat')}
          accessibilityRole="button"
          accessibilityLabel="Conversar por texto com a Gabizinha"
        >
          <Text style={styles.primaryButtonText}>Conversar</Text>
        </Pressable>

        {/* Voz direta (Fase 10): 🎤 abre o chat já com o microfone escutando */}
        <Pressable
          style={({ pressed }) => [styles.voiceButton, pressed && styles.pressed]}
          onPress={() => router.push('/chat?voz=1')}
          accessibilityRole="button"
          accessibilityLabel="Falar com a Gabizinha pelo microfone"
          accessibilityHint="Abre o chat e começa a ouvir você na hora"
        >
          <Text style={styles.voiceButtonText}>🎤  Falar com a Gabizinha</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          onPress={() => router.push('/tarefas')}
        >
          <Text style={styles.secondaryButtonText}>Tarefas e lembretes</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
          onPress={() => router.push('/conversas')}
        >
          <Text style={styles.secondaryButtonText}>Ver conversas</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
          onPress={sair}
        >
          <Text style={styles.logoutText}>Sair</Text>
        </Pressable>
      </ScrollView>
    </Scene3DWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Transparente para a cena 3D de fundo (Scene3DWrapper) aparecer atrás;
    // o fundo escuro vem do contentStyle do Stack (theme).
    backgroundColor: 'transparent',
  },
  conteudo: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  centralizado: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  carregandoTexto: {
    color: colors.textSecondary,
    fontSize: font.body,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  saudacao: {
    color: colors.text,
    fontSize: font.greeting,
    fontWeight: '700',
  },
  pergunta: {
    color: colors.textSecondary,
    fontSize: font.body,
    lineHeight: 22,
  },
  onda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: spacing.sm,
    height: 28,
  },
  barra: {
    width: 4,
    borderRadius: 2,
    backgroundColor: colors.accent,
    opacity: 0.75,
  },
  barraDestaque: {
    backgroundColor: colors.primarySoft,
    opacity: 1,
  },
  cardAvatar: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  chipTexto: {
    color: colors.primarySoft,
    fontSize: font.chip,
    fontWeight: '700',
    letterSpacing: 2,
  },
  anel: {
    width: 230,
    height: 230,
    borderRadius: 115,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primarySoft,
    backgroundColor: colors.surfaceAlt,
    // Brilho neon em volta do anel (como no home.jpg)
    shadowColor: colors.primarySoft,
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  bolha: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    maxWidth: '90%',
  },
  bolhaTexto: {
    color: colors.text,
    fontSize: font.body,
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#04121F',
    fontSize: font.button,
    fontWeight: '700',
  },
  voiceButton: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primarySoft,
    paddingVertical: 16,
    alignItems: 'center',
  },
  voiceButtonText: {
    color: colors.primarySoft,
    fontSize: font.button,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 16,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: font.button,
    fontWeight: '600',
  },
  logout: {
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  logoutText: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  pressed: {
    opacity: 0.8,
  },
});
