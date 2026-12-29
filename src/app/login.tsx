import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { authApi } from '@/api/auth';
import { salvarToken } from '@/storage/token';
import { colors, radius, spacing } from '@/theme';

type Modo = 'login' | 'registro';

/**
 * Tela de login/cadastro (Fase 2).
 *
 * - Entrar → POST /auth/login → salva o JWT → /home
 * - Criar conta → POST /auth/register → loga em seguida
 * - Erros de rede/401 aparecem como mensagem amigável em pt-BR
 */
export default function LoginScreen() {
  const [modo, setModo] = useState<Modo>('login');
  const [usuario, setUsuario] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const trocarModo = () => {
    setModo((m) => (m === 'login' ? 'registro' : 'login'));
    setErro(null);
  };

  const enviar = async () => {
    const usuarioLimpo = usuario.trim();
    const emailLimpo = email.trim();
    if (!usuarioLimpo || !senha) {
      setErro('Preencha o usuário e a senha.');
      return;
    }
    if (modo === 'registro' && !emailLimpo) {
      setErro('Preencha o e-mail para criar a conta.');
      return;
    }

    setCarregando(true);
    setErro(null);
    try {
      if (modo === 'registro') {
        await authApi.register({ username: usuarioLimpo, email: emailLimpo, password: senha });
      }
      const { access_token } = await authApi.login({ username: usuarioLimpo, password: senha });
      await salvarToken(access_token);
      router.replace('/home');
    } catch (e) {
      setErro(e instanceof ApiError ? e.message : 'Não foi possível conectar. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const rotulo = modo === 'login' ? 'Entrar' : 'Criar conta e entrar';

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
          <View style={styles.header}>
            <View style={styles.logoPlaceholder}>
              <Text style={styles.logoEmoji}>✨</Text>
            </View>
            <Text style={styles.title}>Gabizinha AI</Text>
            <Text style={styles.subtitle}>Sua assistente pessoal</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Usuário</Text>
            <TextInput
              style={styles.input}
              value={usuario}
              onChangeText={setUsuario}
              placeholder="Digite seu usuário"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!carregando}
            />

            {modo === 'registro' && (
              <>
                <Text style={styles.label}>E-mail</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="voce@email.com"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!carregando}
                />
              </>
            )}

            <Text style={styles.label}>Senha</Text>
            <TextInput
              style={styles.input}
              value={senha}
              onChangeText={setSenha}
              placeholder="Digite sua senha"
              placeholderTextColor={colors.textSecondary}
              secureTextEntry
              editable={!carregando}
            />

            {erro && (
              <View style={styles.erroBox}>
                <Text style={styles.erroTexto}>{erro}</Text>
              </View>
            )}

            <Pressable
              style={({ pressed }) => [
                styles.button,
                (pressed || carregando) && styles.buttonPressed,
              ]}
              onPress={enviar}
              disabled={carregando}
            >
              {carregando ? (
                <ActivityIndicator color="#04121F" />
              ) : (
                <Text style={styles.buttonText}>{rotulo}</Text>
              )}
            </Pressable>

            <Pressable onPress={trocarModo} disabled={carregando} style={styles.trocarModo}>
              <Text style={styles.trocarModoTexto}>
                {modo === 'login' ? 'Ainda não tem conta? Criar agora' : 'Já tem conta? Entrar'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.xl,
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  logoEmoji: {
    fontSize: 40,
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 15,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: spacing.sm,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 16,
  },
  erroBox: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  erroTexto: {
    color: colors.danger,
    fontSize: 14,
    textAlign: 'center',
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.lg,
    minHeight: 50,
    justifyContent: 'center',
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    color: '#04121F',
    fontSize: 16,
    fontWeight: '700',
  },
  trocarModo: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  trocarModoTexto: {
    color: colors.primary,
    fontSize: 14,
  },
});
