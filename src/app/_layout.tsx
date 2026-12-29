import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { configurarNotificacoes } from '@/notifications/notificacoes';
import { colors } from '@/theme';

// Impede que a splash suma antes de a raiz montar.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync();
    // Handler/canal das notificações locais (Fase 8) prontos antes de qualquer lembrete.
    void configurarNotificacoes();
  }, []);

  return (
    <ThemeProvider value={DarkTheme}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="home" options={{ title: 'Gabizinha AI' }} />
        <Stack.Screen name="chat" options={{ title: 'Chat' }} />
        <Stack.Screen name="conversas" options={{ title: 'Conversas' }} />
        <Stack.Screen name="conversa/[id]" options={{ title: 'Histórico da conversa' }} />
        <Stack.Screen name="tarefas" options={{ title: 'Tarefas e lembretes' }} />
      </Stack>
    </ThemeProvider>
  );
}
