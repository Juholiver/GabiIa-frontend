import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { authApi } from '@/api/auth';
import { obterToken, removerToken } from '@/storage/token';
import { colors, spacing } from '@/theme';

type Estado = 'checando' | 'logado' | 'sem-sessao';

/**
 * Rota raiz: valida a sessão com GET /auth/me antes de direcionar.
 * - tem token e é válido → /home (mantém logado ao reabrir o app)
 * - sem token ou token expirado → /login
 */
export default function Index() {
  const [estado, setEstado] = useState<Estado>('checando');

  useEffect(() => {
    let ativo = true;

    (async () => {
      try {
        const token = await obterToken();
        if (!token) {
          if (ativo) setEstado('sem-sessao');
          return;
        }
        // Confere o token contra o servidor (401 => sessão expirada).
        await authApi.me(token);
        if (ativo) setEstado('logado');
      } catch {
        await removerToken();
        if (ativo) setEstado('sem-sessao');
      }
    })();

    return () => {
      ativo = false;
    };
  }, []);

  if (estado === 'checando') {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.texto}>Verificando sessão…</Text>
      </View>
    );
  }

  return <Redirect href={estado === 'logado' ? '/home' : '/login'} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  texto: {
    color: colors.textSecondary,
    fontSize: 15,
  },
});
