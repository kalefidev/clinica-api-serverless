// America/Sao_Paulo é UTC−03:00 fixo (sem horário de verão desde 2019).
const OFFSET_MIN = -180;

// Desloca o instante pelo offset e lê com getUTC*: não depende do fuso da máquina.
function partesLocais(date) {
  const local = new Date(date.getTime() + OFFSET_MIN * 60000);
  return {
    data: local.toISOString().slice(0, 10),
    diaSemana: local.getUTCDay(),
    minutos: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

function paraDate(data, hhmm) {
  return new Date(Date.parse(`${data}T${hhmm}:00Z`) - OFFSET_MIN * 60000);
}

// Filtro do MongoDB para um dia local: [00:00, 00:00 do dia seguinte).
function intervaloDoDia(data) {
  const inicio = paraDate(data, '00:00');
  return { $gte: inicio, $lt: new Date(inicio.getTime() + 24 * 3600000) };
}

function hhmmParaMinutos(hhmm) {
  const [horas, minutos] = hhmm.split(':').map(Number);
  return horas * 60 + minutos;
}

function minutosParaHhmm(total) {
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return `${doisDigitos(Math.floor(total / 60))}:${doisDigitos(total % 60)}`;
}

function hojeLocal(agora = new Date()) {
  return partesLocais(agora).data;
}

module.exports = {
  OFFSET_MIN,
  partesLocais,
  paraDate,
  intervaloDoDia,
  hhmmParaMinutos,
  minutosParaHhmm,
  hojeLocal,
};
