import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Persistência do JWT (Fase 2).
 *
 * Usa AsyncStorage (multiplataforma, inclui web) para guardar o token
 * retornado por POST /auth/login. Nenhum outro segredo é persistido aqui.
 */
const CHAVE_TOKEN = 'gabizinha.token';

/** Salva o token do usuário. */
export async function salvarToken(token: string): Promise<void> {
  await AsyncStorage.setItem(CHAVE_TOKEN, token);
}

/** Recupera o token, ou `null` se não houver sessão. */
export async function obterToken(): Promise<string | null> {
  return AsyncStorage.getItem(CHAVE_TOKEN);
}

/** Descarta a sessão (logout). JWT é stateless: o servidor não invalida. */
export async function removerToken(): Promise<void> {
  await AsyncStorage.removeItem(CHAVE_TOKEN);
}
