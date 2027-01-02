import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Configuração do Expo — Gabizinha AI (Android).
 *
 * Permissões necessárias:
 * - RECORD_AUDIO: voz estilo Alexa (STT) — Fase 7
 * - INTERNET: chamadas à API
 * - POST_NOTIFICATIONS: lembretes/notificações locais — Fase 8
 *
 * Nenhum segredo pode entrar aqui: só a URL pública da API, via
 * EXPO_PUBLIC_API_URL (com default de produção).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Gabizinha AI',
  slug: 'gabizinha-ai',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'gabizinha',
  userInterfaceStyle: 'dark',
  ios: {
    icon: './assets/expo.icon',
    supportsTablet: true,
    bundleIdentifier: 'com.gabizinha.ai',
  },
  android: {
    package: 'com.gabizinha.ai',
    adaptiveIcon: {
      backgroundColor: '#05070F',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: ['android.permission.RECORD_AUDIO', 'android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS'],
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'server',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-video',
    // Áudio falado da Gabizinha (voz Francisca via Edge-TTS — Fase 11).
    // Só reprodução: o plugin garante a configuração nativa de áudio.
    'expo-audio',
    [
      // STT (Fase 7): adiciona RECORD_AUDIO no Android e os textos de
      // permissão de microfone/reconhecimento de fala no iOS (pt-BR).
      '@react-native-voice/voice',
      {
        microphonePermission:
          'Permita que a Gabizinha AI use o microfone para você falar com ela.',
        speechRecognitionPermission:
          'Permita que a Gabizinha AI reconheça sua fala para conversar por voz.',
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#05070F',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    [
      // Notificações locais de lembretes (Fase 8): só locais — sem push remoto.
      // O canal "lembretes" é criado em runtime com o mesmo id (ver
      // src/notifications/notificacoes.ts).
      'expo-notifications',
      {
        color: '#4DA6FF',
        defaultChannel: 'lembretes',
        enableRemoteNotifications: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: {
      projectId: '069f0ca7-af5d-42e1-a945-762323f2cbcc',
    },
  },
});
