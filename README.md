# Gabizinha AI — Frontend (React Native / Expo)

App Android da assistente **Gabizinha AI**, feito 100% em React Native com
Expo (SDK 58) + TypeScript. Consome o backend em
`https://gabiia-backend.onrender.com/api/v1`.

## Requisitos

- Node.js 20+ (testado com Node 24)
- Conta no [Expo](https://expo.dev) (para EAS Build) — `npx eas-cli@latest login`
- Celular com Android 8+ (ou emulador) para testar

## Setup

```bash
npm install
cp .env.example .env   # opcional: o default já é a API de produção
```

Variáveis de ambiente (`.env`):

| Variável | Default | Descrição |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | `https://gabiia-backend.onrender.com/api/v1` | Base URL da API |

> **Nenhuma outra chave pode existir no app.** Segredos (`NVIDIA_API_KEY`,
> `SECRET_KEY` etc.) ficam só no backend.

## Desenvolvimento

```bash
npx expo start          # Metro + Expo Go (QR code / emulador)
npx expo start --android
npx expo start --web    # navegador (Chrome/Edge) em http://localhost:8081
```

Para apontar o web/dev para um backend local (ver `CORS_ORIGINS` nele):

```powershell
$env:EXPO_PUBLIC_API_URL='http://127.0.0.1:8000/api/v1'; npx expo start --web
```

Comandos de verificação (usados como "porta" entre as fases):

```bash
npx @expo/agent-cli typecheck   # TypeScript sem erros
npx @expo/agent-cli lint        # ESLint sem erros
npx @expo/agent-cli status      # estado do projeto/dispositivo
```

> **Voz (Fase 7 + voz no PC):**
> - **Web (Chrome/Edge):** o STT usa a **Web Speech API** do navegador
>   (`pt-BR`, `src/voice/stt.ts`) — funciona direto, sem build. O botão 🎤 do
>   chat diz "Segure para falar com a Gabizinha"; a Home tem um botão
>   **"Falar com a Gabizinha pelo microfone"** que abre o chat já escutando
>   (`/chat?voz=1`).
> - **Nativo (Android):** `@react-native-voice/voice` não roda no Expo Go:
>   exige development build (`npx expo run:android` ou perfil `development`
>   do EAS).
> - **TTS:** `expo-speech` em `pt-BR` (`src/voice/tts.ts`, `rate 1.05` /
>   `pitch 1.1` para soar menos robótica).
>
> As notificações locais de lembrete (`expo-notifications`) também exigem
> development build para funcionar no dispositivo; no Expo Go/web usam a
> API do navegador (`window.Notification`) como fallback.

## Idioma e humores

- **Português puro:** o prompt do sistema do backend
  (`GABIZINHA_SYSTEM_PROMPT`) manda responder **sempre em pt-BR** e nunca
  misturar inglês, salvo pedido explícito do usuário.
- **Humor "feliz" em qualquer elogio:** qualquer mensagem positiva
  (elogio, agradecimento, "obrigada", "gostei", cumprimento animado…) →
  humor `feliz`; ofensas/rudeza → `brava`; resto → `normal`. O chat e a
  Home trocam o vídeo do avatar conforme o `mood` retornado por `POST /chat`
  (o último humor fica salvo em `src/storage/mood.ts`).

## Notificações de lembrete (Fase 8)

- Canal nativo `lembretes` configurado via config plugin em `app.config.ts`
  (`color: '#4DA6FF'`, `defaultChannel: 'lembretes'`, `enableRemoteNotifications: false`).
- O app consulta `GET /tasks/due-reminders` a cada 15 s e, quando há um
  lembrete vencido, dispara uma notificação local e chama
  `POST /tasks/{id}/notification-sent` (só se a notificação foi apresentada).
- Polling com mutex (`executando`) para evitar disparos duplicados.

## Estrutura

```text
assets/
├── images/home.jpg        # referência do design da Home
└── videos/{normal,feliz,brava}.mp4   # vídeos do avatar por humor
src/
├── app/                   # rotas (expo-router): index, login, home, chat, conversas, conversa/[id], tarefas
├── api/client.ts          # base URL + erros amigáveis
├── components/            # componentes reutilizáveis (ConfirmDialog)
├── notifications/         # expo-notifications + monitor de lembretes (Fase 8)
├── storage/               # persistência do JWT (Fase 2) e do último humor (Fase 10)
├── utils/                 # datas (Fase 8)
├── voice/                 # STT/TTS pt-BR (Fase 7): @react-native-voice/voice + Web Speech API no web
└── theme/                 # cores/spacing extraídos do home.jpg
app.config.ts              # config Expo (nome, ícone, permissões + plugin expo-notifications)
eas.json                   # perfis de build (development/preview/production)
```

## Build do APK

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # gera APK instalável
```

Perfis do `eas.json`:

- `development` — dev client para testar voz/localmente
- `preview` — **APK** de teste (`android.buildType: "apk"`)
- `production` — AAB para a Play Store

> **Nota (Fase 10):** o `@react-native-voice/voice@3.2.4` (versão mais nova)
> ainda usa `jcenter()` e DSL antiga de AGP, quebrando o Gradle 9 do EAS Build.
> O `patches/@react-native-voice+voice+3.2.4.patch` (via `patch-package`, roda
> no `postinstall`) corrige `build.gradle`/`AndroidManifest.xml` do pacote.

## Roteiro de fases

O plano completo está em [`PROMPT.md`](./PROMPT.md) — 11 fases, cada uma com
teste real antes de avançar:

0. Backend: campo `mood` ✅
1. Scaffold do app ✅
2. API client + autenticação ✅
3. Home (design do `home.jpg`) + vídeo padrão ✅
4. Chat por texto ✅
5. Troca de humor por `mood` ✅
6. Animações three.js ✅
7. Voz estilo Alexa ✅ (STT/TTS pt-BR + Web Speech API no PC)
8. Conversas, tarefas e notificações ✅ (testado E2E no web headless)
   - Lista de conversas/histórico, continuar conversa (`conversation_id`), excluir com confirmação
   - CRUD de tarefas com query params (sem body JSON): criar, concluir/reabrir, editar, excluir
   - Notificação local de lembrete: `GET /tasks/due-reminders` → `window.Notification` → `POST /tasks/{id}/notification-sent`
   - Backend: `GET /conversations/{id}` retorna `404` para conversa inexistente/alheia (correção pontual, commit 3967174)
9. Polimento ✅
   - Estados de erro/offline: `client.ts` traduz status 0 (sem rede) e 429 (rate limit) em mensagens amigáveis pt-BR; todas as telas exibem `erroBox`
   - Acessibilidade: `accessibilityRole`/`accessibilityLabel`/`accessibilityState`/`accessibilityHint` em VoiceButton, ConfirmDialog, MessageBubble, tarefas e conversas
   - Ícone/nome do app: `app.config.ts` (`name: 'Gabizinha AI'`, `slug`, `icon`, `adaptiveIcon`)
10. APK ✅ (build `preview` gerado no EAS — **pendente: instalar e testar no celular real**)
