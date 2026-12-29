import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ApiError } from '@/api/client';
import { tarefasApi, type Tarefa } from '@/api/tasks';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { verificarLembretesVencidos } from '@/notifications/lembretes';
import {
  solicitarPermissaoNotificacoes,
  verificarPermissaoNotificacoes,
  type PermissaoNotificacao,
} from '@/notifications/notificacoes';
import { useLembretesNotificacoes } from '@/notifications/useLembretesNotificacoes';
import { obterToken, removerToken } from '@/storage/token';
import { colors, font, radius, spacing } from '@/theme';
import { formatarDataHora, interpretarDataHora, paraEntradaDataHora } from '@/utils/datas';

type ModoCarregamento = 'inicial' | 'fundo' | 'manual';

/**
 * Tarefas e lembretes (Fase 8).
 *
 * CRUD completo usando os query params do backend:
 * - GET    /tasks?include_completed=...&limit=100
 * - POST   /tasks?title=...&description=...&due_date=...&is_recurring=...
 * - PUT    /tasks/{id}?...&is_completed=...
 * - DELETE /tasks/{id}
 *
 * Notificação local: quando o lembrete vence, o app consulta
 * `GET /tasks/due-reminders`, mostra a notificação local e chama
 * `POST /tasks/{id}/notification-sent`.
 */
export default function TarefasScreen() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [mostrarConcluidas, setMostrarConcluidas] = useState(false);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Formulário (criar/editar)
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [data, setData] = useState('');
  const [hora, setHora] = useState('');
  const [recorrente, setRecorrente] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [erroForm, setErroForm] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Ações da lista
  const [processandoId, setProcessandoId] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<Tarefa | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  // Notificações
  const [permissao, setPermissao] = useState<PermissaoNotificacao | null>(null);
  const [pedindoPermissao, setPedindoPermissao] = useState(false);

  const [agoraMs, setAgoraMs] = useState(0);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const jaCarregouRef = useRef(false);
  const mostrarConcluidasRef = useRef(mostrarConcluidas);
  const tokenRef = useRef<string | null>(null);
  const timerLembreteRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mostrarConcluidasRef.current = mostrarConcluidas;
  }, [mostrarConcluidas]);

  // Relógio para o rótulo "Lembrete pendente" (atualizado a cada 15 s).
  useEffect(() => {
    const timer = setInterval(() => setAgoraMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const irParaLogin = useCallback(async () => {
    await removerToken();
    router.replace('/login');
  }, []);

  const carregar = useCallback(
    async (
      modo: ModoCarregamento = 'inicial',
      opcoes?: { token?: string; incluirConcluidas?: boolean },
    ) => {
      if (modo === 'inicial') setCarregando(true);
      if (modo === 'manual') setAtualizando(true);
      if (modo !== 'fundo') setErroLista(null);

      try {
        const token = opcoes?.token ?? (await obterToken());
        if (!token) {
          await irParaLogin();
          return;
        }
        tokenRef.current = token;
        const lista = await tarefasApi.listar(token, {
          includeCompleted: opcoes?.incluirConcluidas ?? mostrarConcluidasRef.current,
        });
        setTarefas(lista);
        setAgoraMs(Date.now());
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await irParaLogin();
          return;
        }
        if (modo !== 'fundo') {
          setErroLista(e instanceof ApiError ? e.message : 'Não foi possível carregar as tarefas.');
        }
      } finally {
        setCarregando(false);
        setAtualizando(false);
      }
    },
    [irParaLogin],
  );

  const atualizarPermissao = useCallback(async () => {
    setPermissao(await verificarPermissaoNotificacoes());
  }, []);

  const recarregarAposNotificar = useCallback(() => {
    void carregar('fundo');
  }, [carregar]);

  // Verifica lembretes vencidos já ao abrir a tela (e a cada 15 s enquanto ativa).
  useLembretesNotificacoes(true, { aoDisparar: recarregarAposNotificar });

  useFocusEffect(
    useCallback(() => {
      void carregar(jaCarregouRef.current ? 'fundo' : 'inicial');
      jaCarregouRef.current = true;
      void atualizarPermissao();
    }, [carregar, atualizarPermissao]),
  );

  // Ao voltar das configurações do sistema, a permissão pode ter mudado.
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        void atualizarPermissao();
      }
    });
    return () => assinatura.remove();
  }, [atualizarPermissao]);

  // Limpa o timer de lembrete ao sair da tela.
  useEffect(() => {
    return () => {
      if (timerLembreteRef.current) {
        clearTimeout(timerLembreteRef.current);
        timerLembreteRef.current = null;
      }
    };
  }, []);

  const limparFormulario = useCallback(() => {
    setTitulo('');
    setDescricao('');
    setData('');
    setHora('');
    setRecorrente(false);
    setEditandoId(null);
    setErroForm(null);
  }, []);

  /**
   * Agenda uma verificação no instante do vencimento (precisão) — o timer
   * global de 15 s continua como rede de segurança.
   */
  const programarVerificacao = useCallback(
    (dataLembrete: Date) => {
      if (timerLembreteRef.current) {
        clearTimeout(timerLembreteRef.current);
        timerLembreteRef.current = null;
      }
      const atraso = dataLembrete.getTime() - Date.now();
      if (atraso < -60_000 || atraso > 24 * 60 * 60 * 1000) return;

      timerLembreteRef.current = setTimeout(
        () => {
          timerLembreteRef.current = null;
          void (async () => {
            const token = tokenRef.current ?? (await obterToken());
            if (!token) return;
            const resultado = await verificarLembretesVencidos(token);
            if (resultado.disparados > 0) {
              setAviso(
                resultado.disparados === 1
                  ? 'Lembrete disparado.'
                  : `${resultado.disparados} lembretes disparados.`,
              );
            }
            await carregar('fundo');
          })();
        },
        Math.max(0, atraso) + 700,
      );
    },
    [carregar],
  );

  const ativarNotificacoes = async () => {
    if (pedindoPermissao) return;
    setPedindoPermissao(true);
    setAviso(null);
    try {
      const resultado = await solicitarPermissaoNotificacoes();
      setPermissao(resultado);
      if (resultado.concedida) {
        setAviso('Notificações ativadas. Você receberá os lembretes neste aparelho.');
        const token = tokenRef.current ?? (await obterToken());
        if (token) {
          const verificacao = await verificarLembretesVencidos(token);
          if (verificacao.disparados > 0) {
            setAviso(
              verificacao.disparados === 1
                ? 'Lembrete disparado.'
                : `${verificacao.disparados} lembretes disparados.`,
            );
          }
          await carregar('fundo');
        }
      }
    } finally {
      setPedindoPermissao(false);
    }
  };

  const salvar = async () => {
    if (salvando) return;
    setErroForm(null);
    setAviso(null);

    const tituloLimpo = titulo.trim();
    if (!tituloLimpo) {
      setErroForm('Informe o título da tarefa.');
      return;
    }

    const leitura = interpretarDataHora(data, hora);
    if (!leitura.ok) {
      setErroForm(leitura.mensagem);
      return;
    }
    const dataLembrete = leitura.data;

    const token = await obterToken();
    if (!token) {
      await irParaLogin();
      return;
    }
    tokenRef.current = token;
    setSalvando(true);

    try {
      const descricaoLimpa = descricao.trim() || undefined;

      if (editandoId) {
        const original = tarefas.find((t) => t.id === editandoId);
        // PUT não aceita data no passado: só envia `due_date` se o usuário mudou o valor.
        let dueIsoParaEnvio: string | undefined;
        if (dataLembrete) {
          const originalMs = original?.due_date ? new Date(original.due_date).getTime() : null;
          if (originalMs !== dataLembrete.getTime()) {
            dueIsoParaEnvio = dataLembrete.toISOString();
          }
        }

        const atualizada = await tarefasApi.atualizar(
          editandoId,
          {
            title: tituloLimpo,
            description: descricaoLimpa,
            due_date: dueIsoParaEnvio,
            is_recurring: recorrente,
          },
          token,
        );
        setTarefas((atual) => atual.map((t) => (t.id === editandoId ? atualizada : t)));
        setAgoraMs(Date.now());
        setAviso('Tarefa atualizada.');
        if (dataLembrete && atualizada.due_date) {
          programarVerificacao(new Date(atualizada.due_date));
        }
        limparFormulario();
      } else {
        const nova = await tarefasApi.criar(
          {
            title: tituloLimpo,
            description: descricaoLimpa,
            due_date: dataLembrete ? dataLembrete.toISOString() : undefined,
            is_recurring: recorrente,
          },
          token,
        );
        setTarefas((atual) => [nova, ...atual]);
        setAgoraMs(Date.now());
        setAviso('Tarefa criada.');
        limparFormulario();

        if (dataLembrete) {
          programarVerificacao(dataLembrete);

          // Pedir permissão faz sentido logo após criar um lembrete.
          if (permissao && permissao.suportado && !permissao.concedida) {
            const resultado = await solicitarPermissaoNotificacoes();
            setPermissao(resultado);
          }

          // Se o horário já chegou (ex.: minuto corrente), verifica agora.
          if (dataLembrete.getTime() <= Date.now() + 1000) {
            void verificarLembretesVencidos(token).then(() => carregar('fundo'));
          }
        }
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await irParaLogin();
        return;
      }
      setErroForm(e instanceof ApiError ? e.message : 'Não foi possível salvar a tarefa.');
    } finally {
      setSalvando(false);
    }
  };

  const alternarConcluida = async (tarefa: Tarefa) => {
    if (processandoId) return;
    setProcessandoId(tarefa.id);
    setErroLista(null);
    setAviso(null);

    try {
      const token = tokenRef.current ?? (await obterToken());
      if (!token) {
        await irParaLogin();
        return;
      }
      tokenRef.current = token;
      const atualizada = await tarefasApi.atualizar(
        tarefa.id,
        { is_completed: !tarefa.is_completed },
        token,
      );

      if (!mostrarConcluidas && atualizada.is_completed) {
        setTarefas((atual) => atual.filter((t) => t.id !== tarefa.id));
      } else {
        setTarefas((atual) => atual.map((t) => (t.id === tarefa.id ? atualizada : t)));
      }
      setAviso(atualizada.is_completed ? 'Tarefa concluída.' : 'Tarefa reaberta.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await irParaLogin();
        return;
      }
      setErroLista(e instanceof ApiError ? e.message : 'Não foi possível atualizar a tarefa.');
    } finally {
      setProcessandoId(null);
    }
  };

  const confirmarExclusao = async () => {
    if (!paraExcluir || excluindo) return;
    setExcluindo(true);
    setErroLista(null);
    setAviso(null);

    try {
      const token = tokenRef.current ?? (await obterToken());
      if (!token) {
        await irParaLogin();
        return;
      }
      await tarefasApi.excluir(paraExcluir.id, token);
      setTarefas((atual) => atual.filter((t) => t.id !== paraExcluir.id));
      if (editandoId === paraExcluir.id) limparFormulario();
      setAviso('Tarefa excluída.');
      setParaExcluir(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await irParaLogin();
        return;
      }
      setErroLista(e instanceof ApiError ? e.message : 'Não foi possível excluir a tarefa.');
      setParaExcluir(null);
    } finally {
      setExcluindo(false);
    }
  };

  const iniciarEdicao = (tarefa: Tarefa) => {
    const entrada = paraEntradaDataHora(tarefa.due_date);
    setEditandoId(tarefa.id);
    setTitulo(tarefa.title);
    setDescricao(tarefa.description ?? '');
    setData(entrada.data);
    setHora(entrada.hora);
    setRecorrente(tarefa.is_recurring);
    setErroForm(null);
    setAviso(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const alternarMostrarConcluidas = () => {
    const novo = !mostrarConcluidas;
    setMostrarConcluidas(novo);
    mostrarConcluidasRef.current = novo;
    void carregar('manual', { incluirConcluidas: novo });
  };

  const totalConcluidas = tarefas.filter((t) => t.is_completed).length;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={() => {
              void carregar('manual');
              void atualizarPermissao();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Permissão de notificações */}
        {permissao && permissao.suportado && !permissao.concedida && (
          <View style={styles.permissaoBox}>
            <Text style={styles.permissaoTexto}>
              🔔 {permissao.mensagem ?? 'Ative as notificações para receber lembretes.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={pedindoPermissao}
              onPress={() => {
                void ativarNotificacoes();
              }}
              style={({ pressed }) => [
                styles.botaoPermissao,
                (pressed || pedindoPermissao) && styles.pressed,
              ]}
            >
              <Text style={styles.botaoPermissaoTexto}>
                {pedindoPermissao ? 'Ativando…' : 'Ativar notificações'}
              </Text>
            </Pressable>
          </View>
        )}
        {permissao?.concedida && (
          <View style={styles.permissaoOkBox}>
            <Text style={styles.permissaoOkTexto}>
              🔔 Notificações ativadas — os lembretes aparecem neste aparelho.
            </Text>
          </View>
        )}

        {/* Formulário de tarefa */}
        <View style={styles.card}>
          <Text style={styles.cardTitulo}>{editandoId ? 'Editar tarefa' : 'Nova tarefa'}</Text>

          <Text style={styles.rotulo}>Título *</Text>
          <TextInput
            style={styles.input}
            value={titulo}
            onChangeText={setTitulo}
            placeholder="Ex.: Estudar Python"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Título da tarefa"
            maxLength={200}
            editable={!salvando}
          />

          <Text style={styles.rotulo}>Descrição (opcional)</Text>
          <TextInput
            style={[styles.input, styles.inputMultilinha]}
            value={descricao}
            onChangeText={setDescricao}
            placeholder="Detalhes do lembrete"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Descrição da tarefa"
            multiline
            maxLength={1000}
            editable={!salvando}
          />

          <Text style={styles.rotulo}>Lembrete (opcional)</Text>
          <View style={styles.linhaDataHora}>
            <TextInput
              style={[styles.input, styles.inputData]}
              value={data}
              onChangeText={setData}
              placeholder="DD/MM/AAAA"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Data do lembrete"
              maxLength={10}
              editable={!salvando}
            />
            <TextInput
              style={[styles.input, styles.inputHora]}
              value={hora}
              onChangeText={setHora}
              placeholder="HH:MM"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Hora do lembrete"
              maxLength={5}
              editable={!salvando}
            />
          </View>
          <Text style={styles.dica}>
            Data e hora do seu aparelho. Deixe em branco para uma tarefa sem lembrete.
          </Text>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: recorrente }}
            accessibilityLabel="Repetir tarefa (recorrente)"
            onPress={() => setRecorrente((valor) => !valor)}
            disabled={salvando}
            style={styles.checkboxLinha}
          >
            <View style={[styles.checkbox, recorrente && styles.checkboxMarcado]}>
              {recorrente && <Text style={styles.checkboxCheck}>✓</Text>}
            </View>
            <Text style={styles.checkboxTexto}>Repetir (tarefa recorrente)</Text>
          </Pressable>

          {erroForm && (
            <View style={styles.erroBox}>
              <Text style={styles.erroTexto}>{erroForm}</Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void salvar();
            }}
            disabled={salvando}
            style={({ pressed }) => [
              styles.botaoPrimario,
              (pressed || salvando) && styles.pressed,
            ]}
          >
            {salvando ? (
              <ActivityIndicator size="small" color="#04121F" />
            ) : (
              <Text style={styles.botaoPrimarioTexto}>
                {editandoId ? 'Salvar alterações' : 'Adicionar tarefa'}
              </Text>
            )}
          </Pressable>

          {editandoId && (
            <Pressable
              accessibilityRole="button"
              onPress={limparFormulario}
              disabled={salvando}
              style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
            >
              <Text style={styles.botaoSecundarioTexto}>Cancelar edição</Text>
            </Pressable>
          )}
        </View>

        {aviso && (
          <View style={styles.avisoBox}>
            <Text style={styles.avisoTexto}>{aviso}</Text>
          </View>
        )}

        {erroLista && (
          <View style={styles.erroBox}>
            <Text style={styles.erroTexto}>{erroLista}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void carregar('manual');
              }}
              style={({ pressed }) => [styles.botaoSecundario, pressed && styles.pressed]}
            >
              <Text style={styles.botaoSecundarioTexto}>Tentar novamente</Text>
            </Pressable>
          </View>
        )}

        {/* Lista */}
        <View style={styles.cabecalhoLista}>
          <View style={styles.cabecalhoTexto}>
            <Text style={styles.secaoTitulo}>Minhas tarefas</Text>
            <Text style={styles.contagem}>
              {tarefas.length === 0
                ? 'Nenhuma tarefa nesta lista'
                : tarefas.length === 1
                  ? '1 tarefa'
                  : `${tarefas.length} tarefas`}
              {mostrarConcluidas && totalConcluidas > 0 ? ` (${totalConcluidas} concluídas)` : ''}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Atualizar tarefas"
            onPress={() => {
              void carregar('manual');
            }}
            style={({ pressed }) => [styles.botaoAtualizar, pressed && styles.pressed]}
          >
            <Text style={styles.botaoAtualizarTexto}>{atualizando ? 'Atualizando…' : 'Atualizar'}</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: mostrarConcluidas }}
          accessibilityLabel="Mostrar tarefas concluídas"
          onPress={alternarMostrarConcluidas}
          style={styles.checkboxLinha}
        >
          <View style={[styles.checkbox, mostrarConcluidas && styles.checkboxMarcado]}>
            {mostrarConcluidas && <Text style={styles.checkboxCheck}>✓</Text>}
          </View>
          <Text style={styles.checkboxTexto}>Mostrar concluídas</Text>
        </Pressable>

        {carregando && tarefas.length === 0 && (
          <View style={styles.centro}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.textoAuxiliar}>Carregando tarefas…</Text>
          </View>
        )}

        {!carregando && !erroLista && tarefas.length === 0 && (
          <View style={styles.vazio}>
            <Text style={styles.vazioEmoji}>📝</Text>
            <Text style={styles.vazioTitulo}>Nenhuma tarefa por aqui</Text>
            <Text style={styles.vazioDica}>
              {mostrarConcluidas
                ? 'Crie sua primeira tarefa no formulário acima.'
                : 'Crie uma tarefa acima. Se marcar um lembrete, a Gabizinha avisa você na hora.'}
            </Text>
          </View>
        )}

        {tarefas.map((tarefa) => {
          const feita = tarefa.is_completed;
          const processando = processandoId === tarefa.id;
          const emEdicao = editandoId === tarefa.id;
          const vencido = Boolean(
            tarefa.due_date && agoraMs > 0 && new Date(tarefa.due_date).getTime() <= agoraMs,
          );

          return (
            <View
              key={tarefa.id}
              style={[
                styles.cardTarefa,
                feita && styles.cardTarefaFeita,
                emEdicao && styles.cardTarefaEditando,
              ]}
            >
              <View style={styles.linhaTitulo}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: feita }}
                  accessibilityLabel={
                    feita ? `Reabrir tarefa: ${tarefa.title}` : `Concluir tarefa: ${tarefa.title}`
                  }
                  disabled={processando}
                  onPress={() => {
                    void alternarConcluida(tarefa);
                  }}
                  style={[styles.checkbox, feita && styles.checkboxMarcado]}
                >
                  {feita && <Text style={styles.checkboxCheck}>✓</Text>}
                </Pressable>
                <Text style={[styles.tarefaTitulo, feita && styles.tarefaTituloFeita]}>
                  {tarefa.title}
                </Text>
              </View>

              {tarefa.description ? (
                <Text style={styles.tarefaDescricao}>{tarefa.description}</Text>
              ) : null}

              <View style={styles.metadados}>
                {tarefa.due_date && (
                  <Text style={styles.metaTexto}>⏰ {formatarDataHora(tarefa.due_date)}</Text>
                )}
                {tarefa.is_recurring && <Text style={styles.metaTexto}>🔁 Recorrente</Text>}
                {feita ? (
                  <Text style={[styles.metaTexto, styles.metaSucesso]}>✓ Concluída</Text>
                ) : tarefa.due_date ? (
                  tarefa.notification_sent ? (
                    <Text style={[styles.metaTexto, styles.metaSucesso]}>🔔 Lembrete enviado</Text>
                  ) : vencido ? (
                    <Text style={[styles.metaTexto, styles.metaAviso]}>🔔 Lembrete pendente</Text>
                  ) : (
                    <Text style={[styles.metaTexto, styles.metaPendente]}>
                      🔔 Lembrete agendado
                    </Text>
                  )
                ) : null}
              </View>

              <View style={styles.acoesTarefa}>
                <Pressable
                  accessibilityRole="button"
                  disabled={processando}
                  onPress={() => {
                    void alternarConcluida(tarefa);
                  }}
                  style={({ pressed }) => [
                    styles.acaoBotao,
                    styles.acaoPrimaria,
                    (pressed || processando) && styles.pressed,
                  ]}
                >
                  <Text style={styles.acaoPrimariaTexto}>
                    {processando ? 'Aguarde…' : feita ? 'Reabrir' : 'Concluir'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={processando}
                  onPress={() => iniciarEdicao(tarefa)}
                  style={({ pressed }) => [
                    styles.acaoBotao,
                    styles.acaoNeutra,
                    (pressed || processando) && styles.pressed,
                  ]}
                >
                  <Text style={styles.acaoNeutraTexto}>Editar</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={processando}
                  onPress={() => {
                    setAviso(null);
                    setParaExcluir(tarefa);
                  }}
                  style={({ pressed }) => [
                    styles.acaoBotao,
                    styles.acaoPerigo,
                    (pressed || processando) && styles.pressed,
                  ]}
                >
                  <Text style={styles.acaoPerigoTexto}>Excluir</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <ConfirmDialog
        visivel={paraExcluir !== null}
        titulo="Excluir tarefa?"
        mensagem={
          paraExcluir
            ? `"${paraExcluir.title}" será removida da sua lista. Essa ação não pode ser desfeita.`
            : ''
        }
        textoConfirmar="Excluir"
        perigo
        ocupado={excluindo}
        onConfirmar={() => {
          void confirmarExclusao();
        }}
        onCancelar={() => setParaExcluir(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  centro: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  textoAuxiliar: {
    color: colors.textSecondary,
    fontSize: font.body,
  },
  permissaoBox: {
    backgroundColor: 'rgba(251, 191, 36, 0.10)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  permissaoTexto: {
    color: colors.warning,
    fontSize: font.small,
    textAlign: 'center',
    lineHeight: 19,
  },
  botaoPermissao: {
    backgroundColor: colors.warning,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  botaoPermissaoTexto: {
    color: '#2A1B00',
    fontSize: font.small,
    fontWeight: '700',
  },
  permissaoOkBox: {
    backgroundColor: 'rgba(52, 211, 153, 0.10)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    padding: spacing.sm,
  },
  permissaoOkTexto: {
    color: colors.success,
    fontSize: font.small,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitulo: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  rotulo: {
    color: colors.textSecondary,
    fontSize: font.small,
    marginTop: spacing.xs,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  inputMultilinha: {
    minHeight: 64,
    textAlignVertical: 'top',
  },
  linhaDataHora: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  inputData: {
    flex: 1.4,
  },
  inputHora: {
    flex: 1,
  },
  dica: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  checkboxLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxMarcado: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxCheck: {
    color: '#04121F',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 16,
  },
  checkboxTexto: {
    color: colors.text,
    fontSize: font.small,
    flexShrink: 1,
  },
  botaoPrimario: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  botaoPrimarioTexto: {
    color: '#04121F',
    fontSize: font.button,
    fontWeight: '700',
  },
  botaoSecundario: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  botaoSecundarioTexto: {
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
  },
  erroBox: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  erroTexto: {
    color: colors.danger,
    fontSize: font.small,
    textAlign: 'center',
  },
  avisoBox: {
    backgroundColor: 'rgba(52, 211, 153, 0.12)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    padding: spacing.sm,
  },
  avisoTexto: {
    color: colors.success,
    fontSize: font.small,
    textAlign: 'center',
  },
  cabecalhoLista: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cabecalhoTexto: {
    flex: 1,
    gap: 2,
  },
  secaoTitulo: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '700',
  },
  contagem: {
    color: colors.textSecondary,
    fontSize: font.small,
  },
  botaoAtualizar: {
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  botaoAtualizarTexto: {
    color: colors.primarySoft,
    fontSize: font.small,
    fontWeight: '600',
  },
  vazio: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  vazioEmoji: {
    fontSize: 40,
  },
  vazioTitulo: {
    color: colors.text,
    fontSize: font.title,
    fontWeight: '600',
  },
  vazioDica: {
    color: colors.textSecondary,
    fontSize: font.small,
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 19,
  },
  cardTarefa: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTarefaFeita: {
    opacity: 0.75,
  },
  cardTarefaEditando: {
    borderColor: colors.primarySoft,
  },
  linhaTitulo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  tarefaTitulo: {
    flex: 1,
    color: colors.text,
    fontSize: font.body,
    fontWeight: '600',
    lineHeight: 21,
  },
  tarefaTituloFeita: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
  },
  tarefaDescricao: {
    color: colors.textSecondary,
    fontSize: font.small,
    lineHeight: 19,
    marginLeft: 32,
  },
  metadados: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginLeft: 32,
    marginTop: 2,
  },
  metaTexto: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  metaSucesso: {
    color: colors.success,
  },
  metaAviso: {
    color: colors.warning,
  },
  metaPendente: {
    color: colors.primarySoft,
  },
  acoesTarefa: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  acaoBotao: {
    borderRadius: radius.md,
    paddingVertical: 9,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acaoPrimaria: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primarySoft,
  },
  acaoPrimariaTexto: {
    color: colors.primarySoft,
    fontSize: font.small,
    fontWeight: '600',
  },
  acaoNeutra: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  acaoNeutraTexto: {
    color: colors.text,
    fontSize: font.small,
    fontWeight: '600',
  },
  acaoPerigo: {
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
  },
  acaoPerigoTexto: {
    color: colors.danger,
    fontSize: font.small,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
