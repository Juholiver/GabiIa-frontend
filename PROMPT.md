# PROMPT.md — Desenvolvimento do Frontend do Gabizinha AI (React Native)

> 📌 Este arquivo é o **plano de execução do frontend**. Ao iniciar a implementação,
> mova-o para a raiz do repositório como `PROMPT.md` (o backend já tem o seu em
> `PROMPT.md` — renomeie o antigo para `PROMPT-backend.md` se necessário).

## 1. Papel do agente de desenvolvimento

Você é um engenheiro de software sênior especializado em React Native, mobile,
animações 3D, integração de APIs REST, voz (STT/TTS) e build de APKs.

Sua missão é desenvolver **somente o frontend** do projeto **Gabizinha AI**: um
app Android feito **100% em React Native**, que consome o backend já existente
(`https://gabiia-backend.onrender.com`), exibe a assistente Gabizinha com
**vídeos de emoção** e permite **conversa por voz estilo Alexa**.

Trabalhe como um agente de programação (Opencode/Claude Code): inspecione o
repositório, planeje, crie e edite arquivos, execute comandos e testes reais.
Não afirme que executou algo se não tiver executado.

**O backend está pronto e NÃO deve ser reescrito.** Alterações nele são apenas
as pontuais indicadas nas fases (ex.: campo `mood`).

## 2. Objetivo do projeto

Criar o app **Gabizinha AI Android** que possa:

- Registrar/logar o usuário e manter sessão (JWT).
- Conversar por texto com a Gabizinha usando a API de chat existente.
- **Exibir a Gabizinha como avatar em vídeo**, trocando de vídeo conforme o
  humor da resposta: `feliz.mp4`, `brava.mp4` e `normal.mp4` (**padrão:
  `normal.mp4`**).
- Conversar **por voz como Alexa**: falar com o app (STT) e ouvir a resposta
  falada em português brasileiro (TTS).
- Animar a interface com **three.js** (via `expo-gl`) — partículas, brilho e
  transições de fundo.
- Seguir o **design da tela inicial a partir do `home.jpg`** (layout, cores e
  tipografia — o arquivo é a referência do design da Home).
- Histórico de conversas, tarefas/lembretes com notificação local.
- Gerar **APK** instalável no Android.

## 3. Tecnologias (obrigatórias)

- **React Native com Expo** (managed + development build) + **TypeScript**.
  Expo É React Native — é a forma mais rápida de chegar ao APK.
- **expo-av** (ou `expo-video`) para os vídeos do avatar (`*.mp4`, loop).
- **three.js + expo-gl** para animações 3D de fundo/transições.
- **expo-speech** para TTS (voz da Gabizinha, pt-BR).
- **@react-native-voice/voice** para STT (reconhecimento de fala) — exige
  development build (não roda no Expo Go).
- **expo-secure-store** (ou AsyncStorage) para o token JWT.
- **expo-notifications** para lembretes locais.
- **EAS Build** (`eas build -p android`) para gerar o APK.
- Navegação: **expo-router** ou **@react-navigation/native** (escolha um e
  mantenha).

Evite bibliotecas desnecessárias. Fixe versões. Não use soluções que exijam
forks não mantidos.

## 4. Assets (o usuário vai fornecer — verificar se existem antes de usar)

Colocar na estrutura abaixo (criar pastas se não existirem):

```text
assets/
├── images/
│   └── home.jpg        # referência do design da Home (extrair layout/cores/tipografia)
└── videos/
    ├── normal.mp4      # padrão — exibido por default
    ├── feliz.mp4       # quando mood = "feliz"
    └── brava.mp4       # quando mood = "brava"
```

Regras dos assets:

1. Se um arquivo estiver faltando, **pare e peça ao usuário** — não substitua
   por imagens/vídeos inventados.
2. Vídeos em H.264 `.mp4`, vertical (9:16) ou quadrado, < 10 MB cada.
3. O vídeo do avatar roda em **loop silencioso** (áudio do vídeo desligado — o
   áudio é do TTS).
4. `home.jpg` é **referência de design**: replicar cores, disposição dos
   blocos e estilo visual da Home (não é um asset de exibição em si).

## 5. Princípios obrigatórios

1. Fases pequenas, sequenciais e verificáveis — **uma fase, um teste real,
   só então avance**.
2. Não gere o app inteiro de uma vez. Não use pseudocode em algo declarado
   como implementado.
3. Não invente resultados de testes/builds.
4. **Nunca** coloque segredos no app: `NVIDIA_API_KEY`, `SECRET_KEY` etc.
   ficam só no backend. O app só tem a URL pública e o JWT do usuário.
5. Idioma de tudo: **português brasileiro** (telas, mensagens, voz TTS).
6. Trate erros de rede/offline com mensagens amigáveis; nunca vaze stack
   trace na UI.
7. Commit/push **somente com autorização do usuário**.
8. Respeite os limites da API documentada em `docs/api.md` (rate limit,
   formatos — lembre-se: `POST /tasks` e `POST /memory` usam **query
   parameters**, não body).

## 6. Arquitetura de pastas desejada

```text
gabizinha-app/                 # raiz do app (pasta nova no repositório)
├── app.config.ts              # config Expo (nome, ícone, versão, permissões)
├── eas.json                   # perfis de build (development/preview/production)
├── package.json
├── tsconfig.json
├── assets/
│   ├── images/home.jpg
│   └── videos/{normal,feliz,brava}.mp4
├── src/
│   ├── api/
│   │   ├── client.ts          # fetch + base URL + Authorization
│   │   ├── auth.ts            # register/login/me
│   │   ├── chat.ts            # POST /chat (+ campo mood)
│   │   └── conversations.ts   # list/get conversas, tasks, memory
│   ├── storage/token.ts       # salvar/remover JWT
│   ├── components/
│   │   ├── AvatarGabizinha.tsx  # vídeo do humor (normal/feliz/brava)
│   │   ├── Scene3D.tsx          # three.js via expo-gl (fundo/partículas)
│   │   ├── MessageBubble.tsx
│   │   └── VoiceButton.tsx      # microfone estilo Alexa
│   ├── screens/
│   │   ├── LoginScreen.tsx
│   │   ├── HomeScreen.tsx     # design baseado no home.jpg
│   │   ├── ChatScreen.tsx
│   │   └── ConversasScreen.tsx
│   ├── voice/
│   │   ├── stt.ts             # reconhecimento de fala
│   │   └── tts.ts             # expo-speech (pt-BR)
│   └── theme/                 # cores/typografia extraídos do home.jpg
└── App.tsx
```

## 7. Integração com a API (backend já em produção)

**Base URL:**

| Ambiente | URL |
|---|---|
| Produção | `https://gabiia-backend.onrender.com/api/v1` |
| Desenvolvimento (emulador Android) | `http://10.0.2.2:8000/api/v1` |
| Desenvolvimento (celular na mesma rede) | `http://<IP-da-maquina>:8000/api/v1` |

A URL deve vir de variável de ambiente (`EXPO_PUBLIC_API_URL`), com default
para produção. **Nenhuma outra chave no app.**

**Endpoints que o app usa** (detalhes em `docs/api.md`):

| Endpoint | Uso no app |
|---|---|
| `POST /auth/register` | Cadastro |
| `POST /auth/login` | Login → salva `access_token` |
| `GET /auth/me` | Validar sessão ao abrir o app |
| `POST /chat` | Mensagem → resposta ({message, conversation_id, mood}) |
| `GET /conversations` | Lista de conversas |
| `GET /conversations/{id}` | Histórico (20 últimas mensagens) |
| `GET/POST /tasks`, `PUT /tasks/{id}` | Tarefas/lembretes |
| `GET /tasks/due-reminders` + `POST /tasks/{id}/notification-sent` | Notificação local |
| `GET /memory`, `POST /memory` | Memória explícita |
| `GET /health` | Checagem de status |

**Formato do chat:**

```json
POST /api/v1/chat
{ "message": "texto", "conversation_id": "uuid-ou-null" }
→ 200 { "conversation_id": "...", "message": "...", "mood": "feliz|normal|brava", ... }
```

## 8. Avatar com emoções (vídeos)

- Componente `AvatarGabizinha` renderiza um vídeo em **loop**.
- **Padrão: `normal.mp4`** — carrega assim que a Home/Chat abre.
- A resposta do `/chat` traz `mood`; ao receber:
  - `feliz` → `feliz.mp4`
  - `brava` → `brava.mp4`
  - `normal` (ou ausente) → `normal.mp4`
- Troca de vídeo com transição suave (fade via `Animated`/reanimated), sem
  piscar tela preta.
- **Dependência backend (Fase 0):** o campo `mood` ainda não existe na API —
  implementar conforme a Fase 0 abaixo antes desta etapa.
- Enquanto a Gabizinha "pensa" (request em andamento): vídeo em loop + indicador
  de pensando (partículas three.js ou bolha animada).

## 9. Animações com three.js

- Usar `three` + `expo-gl` + `expo-gl` render loop (`requestAnimationFrame`).
- Escopo: **fundo da Home e do Chat** — partículas suaves/brilho reagindo ao
  humor (ex.: partículas quentes no feliz, vermelhas no brava, azuis no normal).
- Limite de complexidade: 1 cena, ≤ 2000 partículas, sem modelos `.glb`
  pesados. Manter 60fps em dispositivo intermediário.
- Se `expo-gl` não inicializar no device de teste, registrar o erro e
  perguntar ao usuário antes de propor alternativa (ex.: reanimated).

## 10. Voz estilo Alexa

**Fluxo:**

1. Usuário toca e segura o botão de microfone (ou diz o wake word — ver
   opcional abaixo).
2. **STT** (`@react-native-voice/voice`): transcreve a fala → texto.
3. Texto vai para `POST /chat`.
4. Resposta chega → **TTS** (`expo-speech`, `language: "pt-BR"`) fala a
   resposta em voz alta enquanto o vídeo do humor toca.
5. Botão fica animado "ouvindo" durante a fala e "pensando" durante a request.

**Regras:**

- Pedir permissão de microfone (`RECORD_AUDIO`) com explicação amigável.
- Cancelar fala atual ao iniciar nova (TTS não pode sobrepor).
- Se STT falhar/estiver indisponível, degradar graciosamente para texto.
- **Wake word "Oi Gabizinha" (opcional, fase final):** escuta contínua é cara
  e instável em RN — implementar só se pedido, com botão como comportamento
  garantido. Nunca prometer wake word sem testar no device.

## 11. APK (build Android)

- Conta **Expo/EAS** necessária (pedir ao usuário configurar `eas login`).
- `eas.json` com perfis:
  - `development` — dev client para testar voz/localmente;
  - `preview` — **APK** de teste (`android.buildType: "apk"`);
  - `production` — AAB para a Play Store.
- Comando final: `eas build -p android --profile preview` → gera link do APK.
- Permissões no `app.config.ts`: `RECORD_AUDIO`, `INTERNET`,
  `POST_NOTIFICATIONS`.
- Teste do APK: instalar no celular, logar e trocar uma mensagem de verdade.

## 12. Fases de desenvolvimento (com teste antes de avançar)

> Regra de ouro: **não passe de uma fase sem executar e documentar o teste.**

### Fase 0 — Backend: campo `mood` (pré-requisito)
- No `backend/app/agent/orchestrator.py`: instruir o modelo a terminar cada
  resposta com `MOOD: feliz|normal|brava`; o orquestrador lê, **remove da
  mensagem** e devolve `mood` no JSON do `/chat` (e salva na conversa se
  fizer sentido).
- **Teste:** 3 chamadas reais (elogio → feliz, pergunta → normal, provocação →
  brava) + `ruff` + `pytest` verdes. Commit só com autorização.

### Fase 1 — Scaffold do app
- Expo + TS + navegação + pastas da seção 6 + assets copiados.
- **Teste:** app roda (`npx expo start`), telas navegam, assets existem.

### Fase 2 — API client + autenticação
- client.ts, login/register, token persistido, `GET /auth/me` ao abrir.
- **Teste:** login real contra produção retorna 200 e o app guarda a sessão;
  reabrir o app mantém logado.

### Fase 3 — Home (design do `home.jpg`) + vídeo padrão
- Extrair cores/typografia/layout do `home.jpg` para `src/theme`; montar a
  Home; `AvatarGabizinha` com **normal.mp4** em loop.
- **Teste:** Home renderiza com o vídeo tolando em loop, visual fiel ao
  `home.jpg`, sem erros no console.

### Fase 4 — Chat por texto
- Bolhas, input, loading, histórico da conversa atual (`conversation_id`
  mantido entre mensagens).
- **Teste:** mensagem real → resposta da NVIDIA aparece; segunda mensagem
  mantém contexto (continuidade).

### Fase 5 — Troca de humor por `mood`
- Consumir `mood` da resposta e trocar o vídeo (normal/feliz/brava) com fade.
- **Teste:** elicita os 3 humores em produção (elogio/pergunta/provocação) e
  o vídeo muda corretamente; sem `mood` → cai em `normal.mp4`.

### Fase 6 — Animações three.js
- `Scene3D` com partículas de fundo reativas ao humor.
- **Teste:** roda no device/emulador sem crash, 60fps, e troca de cor com o
  humor.

### Fase 7 — Voz estilo Alexa
- STT + TTS pt-BR + botão de microfone animado + permissões.
- **Teste:** falar → transcreve → envia → responde **falando**; permissão
  negada mostra aviso amigável.

### Fase 8 — Conversas, tarefas e notificações
- Lista de conversas/histórico, CRUD de tarefas com query params, notificação
  local via `GET /tasks/due-reminders`.
- **Teste:** criar tarefa com lembrete → notificação local dispara no device.

### Fase 9 — Polimento
- Estados de erro/offline, rate limit 429 amigável, acessibilidade básica,
  ícone/nome do app.
- **Teste:** checklist manual passando (airplane mode → mensagem amigável,
  etc.).

### Fase 10 — APK
- `eas.json` + permissões + `eas build -p android --profile preview`.
- **Teste:** APK instalado no celular real: loga, conversa, voz e humor
  funcionam.

## 13. Critérios de pronto (definition of done)

- [ ] Todas as fases com teste executado e registrado.
- [ ] `npx tsc --noEmit` sem erros e lint do Expo sem erros.
- [ ] Nenhum segredo no código ou no bundle do app.
- [ ] Telas em pt-BR; TTS em pt-BR.
- [ ] Avatar padrão `normal.mp4`; humores felíz/brava trocam o vídeo.
- [ ] Voz: falar funciona e a Gabizinha responde falando.
- [ ] APK gerado e testado em dispositivo real.
- [ ] README do app com instruções de setup, dev e build.
