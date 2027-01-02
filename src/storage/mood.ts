import AsyncStorage from '@react-native-async-storage/async-storage';

import { normalizarMood, type Mood } from '@/components/AvatarGabizinha';

/**
 * Persistência do último humor da Gabizinha (após Fase 10).
 *
 * O POST /chat devolve o `mood` de cada resposta; guardamos o último aqui
 * para que a Home exiba o mesmo humor do chat (em vez de fixar `normal`).
 * Não é segredo: só o valor enum `normal | feliz | brava`.
 */
const CHAVE_MOOD = 'gabizinha.mood';

/** Salva o último humor retornado pela API (valores inválidos caem em `normal`). */
export async function salvarMood(mood: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE_MOOD, normalizarMood(mood));
  } catch {
    // Falha de persistência não deve quebrar o chat: humor fica só em memória.
  }
}

/** Recupera o último humor conhecido; sem registro → `normal` (regra do PROMPT.md). */
export async function obterMood(): Promise<Mood> {
  try {
    return normalizarMood(await AsyncStorage.getItem(CHAVE_MOOD));
  } catch {
    return 'normal';
  }
}
