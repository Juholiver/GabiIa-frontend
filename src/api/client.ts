/**
 * Cliente HTTP da API do Gabizinha AI.
 *
 * A URL vem da variável de ambiente `EXPO_PUBLIC_API_URL` com default para
 * produção. NENHUMA outra chave pode existir neste app — segredos ficam
 * apenas no backend.
 *
 * Erros de rede/HTTP viram `ApiError` com mensagem amigável em pt-BR:
 * stack traces nunca chegam à UI (regra do PROMPT.md).
 */

/** Base URL da API (produção por padrão). */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'https://gabiia-backend.onrender.com/api/v1';

/** Tempo máximo de uma requisição antes de desistir (ms). */
const DEFAULT_TIMEOUT_MS = 20_000;

/** Erro de API com status HTTP — mensagem sempre segura para o cliente. */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Traduz o status HTTP para uma mensagem amigável em português. */
function mensagemAmigavel(status: number, detail: string | null): string {
  if (detail && status !== 401 && status !== 403) {
    return detail;
  }
  switch (status) {
    case 0:
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    case 401:
      return 'Usuário ou senha inválidos.';
    case 403:
      return 'Você não tem permissão para isso.';
    case 404:
      return 'Não encontramos o que você procurou.';
    case 409:
      return 'Esse nome de usuário já está em uso.';
    case 429:
      return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
    case 408:
      return 'O servidor demorou para responder. Tente novamente.';
    default:
      if (status >= 500) {
        return 'Serviço temporariamente indisponível. Tente novamente em instantes.';
      }
      return 'Não foi possível completar a operação.';
  }
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Opcoes = {
  method?: Metodo;
  body?: unknown;
  /** Token JWT enviado no header Authorization. */
  token?: string | null;
  timeoutMs?: number;
};

/**
 * Faz uma requisição JSON à API.
 *
 * @param path caminho relativo à base (ex.: `/auth/login`)
 * @returns o JSON parseado
 * @throws {ApiError} com mensagem amigável em pt-BR
 */
export async function apiFetch<T>(path: string, opcoes: Opcoes = {}): Promise<T> {
  const { method = 'GET', body, token, timeoutMs = DEFAULT_TIMEOUT_MS } = opcoes;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const resposta = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    if (!resposta.ok) {
      let detail: string | null = null;
      try {
        const dados = await resposta.json();
        if (typeof dados?.detail === 'string') {
          detail = dados.detail;
        } else if (Array.isArray(dados?.detail)) {
          // Erro de validação do Pydantic: pega a primeira mensagem segura.
          detail = typeof dados.detail[0]?.msg === 'string' ? dados.detail[0].msg : null;
        }
      } catch {
        // Corpo sem JSON (ex.: 502 do proxy) — usa a mensagem genérica.
      }
      throw new ApiError(mensagemAmigavel(resposta.status, detail), resposta.status);
    }

    if (resposta.status === 204) {
      return undefined as T;
    }

    const texto = await resposta.text();
    if (!texto) {
      return undefined as T;
    }
    return JSON.parse(texto) as T;
  } catch (erro) {
    if (erro instanceof ApiError) {
      throw erro;
    }
    if (erro instanceof Error && erro.name === 'AbortError') {
      throw new ApiError(mensagemAmigavel(408, null), 408);
    }
    // Erro de rede (offline, DNS, CORS no web...) — nunca vaza stack trace.
    throw new ApiError(mensagemAmigavel(0, null), 0);
  } finally {
    clearTimeout(timer);
  }
}
