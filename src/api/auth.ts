import { apiFetch } from './client';

/** Dados públicos do usuário (nunca inclui senha nem token). */
export type UserInfo = {
  id: string;
  username: string;
  email: string | null;
};

/** Resposta de POST /auth/login. */
export type LoginResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
};

export type Credenciais = {
  username: string;
  password: string;
};

export type Registro = {
  username: string;
  email: string;
  password: string;
};

/** Endpoints de autenticação (JWT). */
export const authApi = {
  /** POST /auth/register — 201 com UserInfo; 409 se o username existir. */
  register: (dados: Registro) =>
    apiFetch<UserInfo>('/auth/register', { method: 'POST', body: dados }),

  /** POST /auth/login — 200 com access_token; 401 se credenciais inválidas. */
  login: (dados: Credenciais) =>
    apiFetch<LoginResponse>('/auth/login', { method: 'POST', body: dados }),

  /** GET /auth/me — valida a sessão; 401 se o token expirou. */
  me: (token: string) => apiFetch<UserInfo>('/auth/me', { token }),
};
