import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import * as THREE from 'three';

/** Humores que a cena reage (mesmos do avatar — Fase 5). */
export type Mood3D = 'normal' | 'feliz' | 'brava';

/** Cor das partículas por humor: ciano (normal), ouro (feliz), vermelho (brava). */
const CORES: Record<Mood3D, number> = {
  normal: 0x4da6ff,
  feliz: 0xffd700,
  brava: 0xff5f57,
};

const QUANTIDADE_PARTICULAS = 500;

const ESTILO_CANVAS: CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  zIndex: 0,
  pointerEvents: 'none',
};

/**
 * Cena 3D reativa ao humor (Fase 6).
 *
 * - 500 partículas em órbita com leve ondulação; a cor acompanha o `mood`.
 * - Renderizada em um `<canvas>` próprio, fixo atrás do conteúdo
 *   (`z-index: 0`, `pointer-events: none`) — nunca intercepta toques.
 * - `three` puro (WebGLRenderer) no web. Em plataformas nativas o `<canvas>`
 *   DOM não existe, então a cena não é montada (o app segue normal).
 */
export function Scene3D({ mood = 'normal' }: { mood?: Mood3D }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      // Sem WebGL disponível: o app continua funcionando sem a cena de fundo.
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 0, 2.4);

    // Sistema de partículas
    const cor = new THREE.Color(CORES[mood] ?? CORES.normal);
    const geometria = new THREE.BufferGeometry();
    const posicoes = new Float32Array(QUANTIDADE_PARTICULAS * 3);
    const cores = new Float32Array(QUANTIDADE_PARTICULAS * 3);
    const tamanhos = new Float32Array(QUANTIDADE_PARTICULAS);

    for (let i = 0; i < QUANTIDADE_PARTICULAS; i++) {
      const raio = 1.1 + Math.random() * 2.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      posicoes[i * 3] = raio * Math.sin(phi) * Math.cos(theta);
      posicoes[i * 3 + 1] = raio * Math.sin(phi) * Math.sin(theta);
      posicoes[i * 3 + 2] = raio * Math.cos(phi);

      cores[i * 3] = cor.r;
      cores[i * 3 + 1] = cor.g;
      cores[i * 3 + 2] = cor.b;

      tamanhos[i] = 4 + Math.random() * 5;
    }

    geometria.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
    geometria.setAttribute('aCor', new THREE.BufferAttribute(cores, 3));
    geometria.setAttribute('size', new THREE.BufferAttribute(tamanhos, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: { uTempo: { value: 0 } },
      vertexShader: `
        attribute float size;
        attribute vec3 aCor;
        varying vec3 vCor;
        uniform float uTempo;
        void main() {
          vCor = aCor;
          vec3 p = position;
          p.x += sin(uTempo * 0.4 + position.y * 2.0) * 0.06;
          p.y += cos(uTempo * 0.35 + position.x * 2.0) * 0.06;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = size * (2.4 / max(0.1, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vCor;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = 1.0 - smoothstep(0.15, 0.5, d);
          gl_FragColor = vec4(vCor, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const particulas = new THREE.Points(geometria, material);
    scene.add(particulas);

    const ajustar = () => {
      const largura = canvas.clientWidth || window.innerWidth;
      const altura = canvas.clientHeight || window.innerHeight;
      if (!largura || !altura) {
        return;
      }
      renderer.setSize(largura, altura, false);
      camera.aspect = largura / altura;
      camera.updateProjectionMatrix();
    };
    ajustar();

    const observador =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ajustar) : null;
    observador?.observe(canvas);
    window.addEventListener('resize', ajustar);

    // Loop de animação (~60fps)
    const relogio = new THREE.Clock();
    let frame = 0;
    const animar = () => {
      frame = requestAnimationFrame(animar);
      const tempo = relogio.getElapsedTime();
      material.uniforms.uTempo.value = tempo;
      particulas.rotation.y = tempo * 0.05;
      renderer.render(scene, camera);
    };
    animar();

    return () => {
      cancelAnimationFrame(frame);
      observador?.disconnect();
      window.removeEventListener('resize', ajustar);
      geometria.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, [mood]);

  if (Platform.OS !== 'web') {
    return null;
  }

  // `aria-hidden`: a cena é puramente decorativa.
  return <canvas ref={canvasRef} style={ESTILO_CANVAS} aria-hidden />;
}

type PropsWrapper = {
  mood?: Mood3D;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Envolve a tela com a cena 3D de fundo.
 *
 * O conteúdo fica em uma camada própria acima do canvas (`z-index: 1`), em
 * fluxo normal — os toques e a rolagem continuam funcionando. A cena fica
 * atrás, decorativa e sem capturar eventos (`pointer-events: none`).
 */
export function Scene3DWrapper({ mood = 'normal', children, style }: PropsWrapper) {
  return (
    <View style={[styles.wrapper, style]}>
      <Scene3D mood={mood} />
      <View style={styles.conteudo}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  conteudo: {
    flex: 1,
    zIndex: 1,
  },
});
