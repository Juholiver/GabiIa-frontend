import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AssetRegistry,
  Platform,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

/** Humores disponíveis (campo `mood` do POST /chat — Fase 0/Fase 5). */
export type Mood = 'normal' | 'feliz' | 'brava';

/**
 * Fonte de vídeo local. O `require()` pode virar número (ID no AssetRegistry),
 * string (URI) ou objeto `{ uri }` dependendo da plataforma/modo do bundle.
 */
type FonteVideo = number | string | { uri?: string; assetId?: number };

/** Vídeos do avatar em assets/videos (padrão: normal.mp4). */
const FONTES: Record<Mood, FonteVideo> = {
  normal: require('../../assets/videos/normal.mp4'),
  feliz: require('../../assets/videos/feliz.mp4'),
  brava: require('../../assets/videos/brava.mp4'),
};

type Props = {
  /** Humor exibido. Padrão: `normal` (regra do PROMPT.md). */
  mood?: Mood;
  style?: StyleProp<ViewStyle>;
};

/** Humores válidos — tudo que não estiver aqui cai em `normal`. */
const MOODS_VALIDOS: readonly Mood[] = ['normal', 'feliz', 'brava'];

/**
 * Normaliza o `mood` vindo da API: só aceita os 3 humores conhecidos;
 * ausente ou inválido → `normal` (regra do PROMPT.md — Fase 5).
 */
export function normalizarMood(valor: unknown): Mood {
  return typeof valor === 'string' && (MOODS_VALIDOS as readonly string[]).includes(valor)
    ? (valor as Mood)
    : 'normal';
}

/** Resolve a URI de um asset pelo ID numérico do `AssetRegistry` (web). */
function uriDoAssetIdWeb(id: number): string | null {
  try {
    const asset = AssetRegistry.getAssetByID(id);
    if (!asset) {
      return null;
    }
    const tipo = asset.type ? `.${asset.type}` : '';
    const caminho = __DEV__
      ? `${asset.httpServerLocation}/${asset.name}${tipo}`
      : `${asset.httpServerLocation.replace(/\.\.\//g, '_')}/${asset.name}${tipo}`;
    const url = new URL(caminho, 'https://expo.dev');
    return url.toString().replace(url.origin, '');
  } catch {
    return null;
  }
}

/**
 * Resolve a URI de um vídeo no web (mesma lógica do `expo-video` web:
 * string, ID numérico, `{ uri }` ou `{ assetId }`).
 */
function uriDoVideoWeb(fonte: FonteVideo): string | null {
  if (typeof fonte === 'string') {
    return fonte;
  }
  if (typeof fonte === 'number') {
    return uriDoAssetIdWeb(fonte);
  }
  if (fonte && typeof fonte === 'object') {
    if (typeof fonte.uri === 'string') {
      return fonte.uri;
    }
    if (typeof fonte.assetId === 'number') {
      return uriDoAssetIdWeb(fonte.assetId);
    }
  }
  return null;
}

/**
 * Toca o `<video>` no web tratando a rejeição da Promise de `play()`.
 * Autoplay bloqueado ou `play()` interrompido por nova carga não é erro
 * fatal: o primeiro quadro continua visível.
 */
function tocarVideoWeb(video: HTMLVideoElement): void {
  try {
    const promessa = video.play();
    if (promessa && typeof promessa.catch === 'function') {
      promessa.catch(() => {});
    }
  } catch {
    // Melhor esforço.
  }
}

/**
 * Avatar da Gabizinha em vídeo (Fase 3).
 *
 * - Loop silencioso (`loop` + `muted`): o áudio é do TTS (Fase 7).
 * - Troca de humor com fade suave (sem piscar tela preta) — Fase 5.
 */
export function AvatarGabizinha({ mood = 'normal', style }: Props) {
  // O vídeo "visível" começa sempre em normal; se o prop já vier diferente
  // (ex.: brava), o efeito abaixo faz a primeira troca com fade.
  const [moodVisivel, setMoodVisivel] = useState<Mood>('normal');
  // Animated.Value criado uma única vez (fora do render, regra react-hooks/refs).
  const [opacidade] = useState(() => new Animated.Value(1));
  const trocandoRef = useRef(false);
  const montadoRef = useRef(true);
  const viewRef = useRef<VideoView>(null);

  // Fonte ESTÁVEL em React: no web o `player.src` não muda (a troca de humor
  // altera o <video> diretamente). Assim um re-render do React nunca reescreve
  // o atributo `src` nem abre uma segunda carga que abortaria um play()
  // pendente (AbortError) — causa do vídeo piscando/parado no web.
  const player = useVideoPlayer(FONTES.normal, (p) => {
    p.loop = true;
    p.muted = true;
    // Nativo: já começa a tocar. Web: no-op (o <video> ainda não montou).
    p.play();
  });

  // Web: depois que o <VideoView> monta o <video>, garante o play (mudo,
  // então o autoplay é permitido).
  useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }
    const video = viewRef.current?.nativeRef?.current as HTMLVideoElement | null | undefined;
    if (video) {
      tocarVideoWeb(video);
    }
  }, [player]);

  // Desmontou: a troca de humor em andamento não deve mexer em vídeo removido.
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (mood === moodVisivel || trocandoRef.current) {
      return;
    }
    trocandoRef.current = true;

    // 1) fade para fora, 2) troca o vídeo, 3) fade para dentro.
    Animated.timing(opacidade, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      void (async () => {
        try {
          if (Platform.OS === 'web') {
            if (!montadoRef.current) {
              return;
            }
            const video = viewRef.current?.nativeRef?.current as
              | HTMLVideoElement
              | null
              | undefined;
            const uri = uriDoVideoWeb(FONTES[mood]);
            if (video && uri) {
              video.pause();
              video.setAttribute('src', uri);
              video.load();
              tocarVideoWeb(video);
            }
          } else {
            await player.replaceAsync(FONTES[mood]);
            if (!montadoRef.current) {
              return;
            }
            player.play();
          }
          if (montadoRef.current) {
            setMoodVisivel(mood);
          }
        } catch {
          // Falha ao trocar o vídeo: mantém o humor anterior visível.
        } finally {
          trocandoRef.current = false;
          if (montadoRef.current) {
            Animated.timing(opacidade, {
              toValue: 1,
              duration: 260,
              useNativeDriver: true,
            }).start();
          }
        }
      })();
    });
  }, [mood, moodVisivel, opacidade, player]);

  return (
    <Animated.View style={[styles.container, style, { opacity: opacidade }]}>
      <VideoView
        ref={viewRef}
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
        playsInline
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  video: {
    flex: 1,
  },
});
