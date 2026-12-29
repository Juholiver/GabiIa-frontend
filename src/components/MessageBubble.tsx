import { StyleSheet, Text, View } from 'react-native';

import { colors, font, radius, spacing } from '@/theme';

type Props = {
  /** Quem falou: `user` (direita) ou `assistant` (esquerda). */
  papel: 'user' | 'assistant';
  texto: string;
};

/**
 * Bolha de mensagem do chat (Fase 4).
 * Usuário à direita em azul; Gabizinha à escura, à esquerda.
 */
export function MessageBubble({ papel, texto }: Props) {
  const isUser = papel === 'user';

  return (
    <View
      style={[styles.linha, isUser ? styles.linhaUser : styles.linhaBot]}
      accessibilityLabel={isUser ? 'Sua mensagem' : 'Resposta da Gabizinha'}
    >
      <View style={[styles.bolha, isUser ? styles.bolhaUser : styles.bolhaBot]}>
        <Text style={[styles.texto, isUser && styles.textoUser]}>{texto}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    marginBottom: spacing.sm,
  },
  linhaUser: {
    justifyContent: 'flex-end',
  },
  linhaBot: {
    justifyContent: 'flex-start',
  },
  bolha: {
    maxWidth: '82%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  bolhaUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: radius.sm,
  },
  bolhaBot: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.sm,
  },
  texto: {
    color: colors.text,
    fontSize: font.body,
    lineHeight: 21,
  },
  textoUser: {
    color: '#04121F',
  },
});
