import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors, radius } from '@/theme';

/** Estados visuais do botão de voz (fluxo estilo Alexa — Fase 7). */
export type EstadoVoz = 'ocioso' | 'ouvindo' | 'pensando' | 'falando';

type Props = {
  estado: EstadoVoz;
  /** `false` quando o STT não está disponível (web/Expo Go/sem motor). */
  disponivel: boolean;
  /** Desabilita o toque (ex.: durante o envio da mensagem). */
  bloqueado?: boolean;
  /** Usuário pressionou o botão (início do "segure para falar"). */
  onPressionarIniciar?: () => void;
  /** Usuário soltou o botão (fim da escuta). */
  onPressionarSoltar?: () => void;
  /** Toque quando a voz está indisponível — mostra aviso e degrada para texto. */
  onIndisponivel?: () => void;
  /** Toque no botão enquanto a Gabizinha está falando (interrompe a fala). */
  onInterromperFala?: () => void;
};

const ROTULOS: Record<EstadoVoz, string> = {
  ocioso: 'Segure para falar com a Gabizinha',
  ouvindo: 'Ouvindo. Solte para enviar sua fala',
  pensando: 'Gabizinha pensando na resposta',
  falando: 'Gabizinha falando. Segure para interromper e falar',
};

/**
 * Botão de microfone estilo Alexa (Fase 7).
 *
 * - **Segure para falar** (`onPressIn` inicia a escuta, `onPressOut` finaliza).
 * - Estados animados: `ouvindo` (anel ciano pulsante), `pensando` (spinner),
 *   `falando` (anel roxo pulsante com ícone de som).
 * - Indisponível: mantém o botão visível e apagado; o toque avisa o usuário
 *   e o chat continua funcionando por texto (degradação graciosa).
 */
export function VoiceButton({
  estado,
  disponivel,
  bloqueado = false,
  onPressionarIniciar,
  onPressionarSoltar,
  onIndisponivel,
  onInterromperFala,
}: Props) {
  // Animated.Values criados uma única vez (fora do render — regra react-hooks/refs).
  const [escala] = useState(() => new Animated.Value(1));
  const [opacidade] = useState(() => new Animated.Value(0.75));

  const animado = estado === 'ouvindo' || estado === 'falando';

  useEffect(() => {
    if (!animado) {
      escala.stopAnimation();
      opacidade.stopAnimation();
      escala.setValue(1);
      opacidade.setValue(0.75);
      return;
    }

    escala.setValue(1);
    opacidade.setValue(0.75);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(escala, {
            toValue: 1.65,
            duration: 750,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(opacidade, {
            toValue: 0,
            duration: 750,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(escala, { toValue: 1, duration: 0, useNativeDriver: true }),
          Animated.timing(opacidade, { toValue: 0.75, duration: 0, useNativeDriver: true }),
        ]),
      ]),
    );
    loop.start();

    return () => {
      loop.stop();
      escala.setValue(1);
      opacidade.setValue(0.75);
    };
  }, [animado, escala, opacidade]);

  const corAnel =
    estado === 'ouvindo'
      ? colors.primarySoft
      : estado === 'falando'
        ? colors.accent
        : colors.primary;

  const rotuloAcessivel = !disponivel
    ? 'Voz indisponível. Digite sua mensagem'
    : ROTULOS[estado];

  const aoPressionar = () => {
    if (!disponivel) {
      onIndisponivel?.();
      return;
    }
    if (bloqueado) {
      return;
    }
    if (estado === 'falando') {
      onInterromperFala?.();
    }
    onPressionarIniciar?.();
  };

  const aoSoltar = () => {
    if (disponivel && !bloqueado) {
      onPressionarSoltar?.();
    }
  };

  return (
    <View style={styles.wrapper}>
      {animado && disponivel && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulso,
            {
              borderColor: corAnel,
              opacity: opacidade,
              transform: [{ scale: escala }],
            },
          ]}
        />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rotuloAcessivel}
        accessibilityHint={
          disponivel
            ? 'Segure para falar e solte para enviar. Se preferir, digite sua mensagem.'
            : 'Toque para saber mais. O chat por texto continua funcionando.'
        }
        accessibilityState={{ disabled: bloqueado, busy: estado === 'pensando' }}
        disabled={bloqueado && disponivel}
        onPressIn={aoPressionar}
        onPressOut={aoSoltar}
        style={({ pressed }) => [
          styles.botao,
          estado === 'ouvindo' && styles.botaoOuvindo,
          estado === 'falando' && styles.botaoFalando,
          estado === 'pensando' && styles.botaoPensando,
          !disponivel && styles.botaoIndisponivel,
          pressed && disponivel && !bloqueado && styles.botaoPressionado,
        ]}
      >
        {estado === 'pensando' ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Text style={[styles.icone, !disponivel && styles.iconeIndisponivel]}>
            {estado === 'falando' ? '🔊' : '🎤'}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulso: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: radius.full,
    borderWidth: 2,
  },
  botao: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  botaoOuvindo: {
    backgroundColor: 'rgba(56, 189, 248, 0.22)',
    borderColor: colors.primarySoft,
  },
  botaoFalando: {
    backgroundColor: 'rgba(168, 85, 247, 0.22)',
    borderColor: colors.accent,
  },
  botaoPensando: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  botaoIndisponivel: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  botaoPressionado: {
    transform: [{ scale: 0.94 }],
  },
  icone: {
    fontSize: 20,
  },
  iconeIndisponivel: {
    opacity: 0.4,
  },
});
