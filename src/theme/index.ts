/**
 * Tema visual do Gabizinha AI.
 *
 * Cores extraídas do design de referência (`assets/images/home.jpg`):
 * fundo azul-escuro quase preto, cards levemente mais claros com bordas
 * suaves, acentos neon em azul e roxo, texto branco e secundário acinzentado.
 *
 * Fase 3 aprofunda tipografia e spacing a partir do mesmo `home.jpg`.
 */
export const colors = {
  /** Fundo principal (quase preto, tom azulado) */
  background: '#05070F',
  /** Cards e superfícies */
  surface: '#0E1322',
  /** Superfície elevada (inputs, cards internos) */
  surfaceAlt: '#141B2E',
  /** Borda sutil dos cards */
  border: '#1E2740',
  /** Acento primário (azul neon) */
  primary: '#4DA6FF',
  /** Acento primário suave (ciano) */
  primarySoft: '#38BDF8',
  /** Acento secundário (roxo) */
  accent: '#A855F7',
  /** Acento magenta (gradientes/brilho) */
  accentMagenta: '#E040FB',
  /** Texto principal */
  text: '#FFFFFF',
  /** Texto secundário */
  textSecondary: '#8A93A8',
  /** Verde de sucesso */
  success: '#34D399',
  /** Vermelho de erro */
  danger: '#F87171',
  /** Amarelo de aviso */
  warning: '#FBBF24',
} as const;

/** Raio de borda padrão dos cards (arredondado, como no home.jpg) */
export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

/** Espaçamentos */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/**
 * Escala tipográfica (extraída do `home.jpg`: títulos fortes em branco,
 * corpo médio, rótulos pequenos em caixa alta com letter-spacing).
 */
export const font = {
  /** Saudação grande ("Olá, Alex!") */
  greeting: 26,
  /** Título de seção */
  title: 19,
  /** Texto de botão */
  button: 16,
  /** Corpo */
  body: 15,
  /** Texto secundário */
  small: 13,
  /** Rótulo em caixa alta ("AI ASSISTANT") */
  chip: 11,
} as const;
