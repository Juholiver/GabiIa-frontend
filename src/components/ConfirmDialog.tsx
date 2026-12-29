import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, font, radius, spacing } from '@/theme';

type Props = {
  visivel: boolean;
  titulo: string;
  mensagem: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  /** Botão de confirmação em vermelho (ex.: exclusão). */
  perigo?: boolean;
  /** Desabilita os botões enquanto a ação está em andamento. */
  ocupado?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
};

/**
 * Diálogo de confirmação (Fase 8) feito com `Modal` do React Native.
 * Funciona igual no Android/iOS e no web (onde `Alert.alert` não tem botões).
 */
export function ConfirmDialog({
  visivel,
  titulo,
  mensagem,
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  perigo = false,
  ocupado = false,
  onConfirmar,
  onCancelar,
}: Props) {
  return (
    <Modal
      visible={visivel}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!ocupado) onCancelar();
      }}
    >
      <View style={styles.fundo}>
        <View style={styles.caixa} accessibilityViewIsModal>
          <Text style={styles.titulo}>{titulo}</Text>
          <Text style={styles.mensagem}>{mensagem}</Text>

          <View style={styles.acoes}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={textoCancelar}
              disabled={ocupado}
              onPress={onCancelar}
              style={({ pressed }) => [
                styles.botao,
                styles.botaoCancelar,
                (pressed || ocupado) && styles.desabilitado,
              ]}
            >
              <Text style={styles.textoCancelar}>{textoCancelar}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ocupado ? 'Aguarde…' : textoConfirmar}
              disabled={ocupado}
              onPress={onConfirmar}
              style={({ pressed }) => [
                styles.botao,
                perigo ? styles.botaoPerigo : styles.botaoConfirmar,
                (pressed || ocupado) && styles.desabilitado,
              ]}
            >
              <Text style={perigo ? styles.textoPerigo : styles.textoConfirmar}>
                {ocupado ? 'Aguarde…' : textoConfirmar}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  caixa: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  titulo: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '700',
  },
  mensagem: {
    color: colors.textSecondary,
    fontSize: font.body,
    lineHeight: 21,
  },
  acoes: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  botao: {
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoCancelar: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  botaoConfirmar: {
    backgroundColor: colors.primary,
  },
  botaoPerigo: {
    backgroundColor: colors.danger,
  },
  textoCancelar: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
  },
  textoConfirmar: {
    color: '#04121F',
    fontSize: font.body,
    fontWeight: '700',
  },
  textoPerigo: {
    color: '#1B0B0B',
    fontSize: font.body,
    fontWeight: '700',
  },
  desabilitado: {
    opacity: 0.6,
  },
});
