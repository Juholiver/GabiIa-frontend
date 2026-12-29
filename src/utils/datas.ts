/**
 * Utilitários de data/hora em pt-BR (Fase 8).
 *
 * - Exibição: dd/mm/aaaa, hh:mm (fuso local do aparelho).
 * - Entrada de lembrete na tela de tarefas: campos DD/MM/AAAA e HH:MM,
 *   convertidos para `Date` local e enviados como ISO UTC para a API.
 */

const FORMATO_DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const DOIS_DIGITOS = (n: number) => String(n).padStart(2, '0');

/** Formata um ISO 8601 para "dd/mm/aaaa, hh:mm" no fuso do aparelho. */
export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '—';
  return FORMATO_DATA_HORA.format(data);
}

/** Converte um ISO 8601 para os campos de entrada da tela de tarefas. */
export function paraEntradaDataHora(iso: string | null | undefined): { data: string; hora: string } {
  if (!iso) return { data: '', hora: '' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { data: '', hora: '' };
  return {
    data: `${DOIS_DIGITOS(d.getDate())}/${DOIS_DIGITOS(d.getMonth() + 1)}/${d.getFullYear()}`,
    hora: `${DOIS_DIGITOS(d.getHours())}:${DOIS_DIGITOS(d.getMinutes())}`,
  };
}

export type ResultadoDataHora =
  | { ok: true; data: Date | null }
  | { ok: false; mensagem: string };

/**
 * Interpreta os campos "Data (DD/MM/AAAA)" e "Hora (HH:MM)".
 *
 * Ambos vazios → sem lembrete (`data: null`). Se apenas um estiver
 * preenchido, ou o formato/calendário for inválido, retorna mensagem amigável.
 */
export function interpretarDataHora(dataTexto: string, horaTexto: string): ResultadoDataHora {
  const dataLimpa = dataTexto.trim();
  const horaLimpa = horaTexto.trim();

  if (!dataLimpa && !horaLimpa) {
    return { ok: true, data: null };
  }
  if (!dataLimpa) {
    return { ok: false, mensagem: 'Informe a data do lembrete (DD/MM/AAAA).' };
  }
  if (!horaLimpa) {
    return { ok: false, mensagem: 'Informe a hora do lembrete (HH:MM).' };
  }

  const partesData = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dataLimpa);
  if (!partesData) {
    return { ok: false, mensagem: 'Data inválida. Use o formato DD/MM/AAAA.' };
  }

  const partesHora = /^(\d{1,2}):(\d{2})$/.exec(horaLimpa);
  if (!partesHora) {
    return { ok: false, mensagem: 'Hora inválida. Use o formato HH:MM.' };
  }

  const dia = Number(partesData[1]);
  const mes = Number(partesData[2]);
  const ano = Number(partesData[3]);
  const hora = Number(partesHora[1]);
  const minuto = Number(partesHora[2]);

  if (hora > 23 || minuto > 59) {
    return { ok: false, mensagem: 'Hora inválida. Use horas de 00 a 23 e minutos de 00 a 59.' };
  }

  const data = new Date(ano, mes - 1, dia, hora, minuto, 0, 0);
  if (
    data.getFullYear() !== ano ||
    data.getMonth() !== mes - 1 ||
    data.getDate() !== dia
  ) {
    return { ok: false, mensagem: 'Data inválida. Confira o dia e o mês.' };
  }

  return { ok: true, data };
}
