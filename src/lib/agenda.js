const { partesLocais, paraDate, hhmmParaMinutos, minutosParaHhmm } = require('./tempo');

// Grade do dia: faixa.inicio + n × duração, desde que a consulta termine até faixa.fim.
function slotsDoDia(prof, diaSemana) {
  const slots = [];
  for (const faixa of prof.agenda) {
    if (faixa.diaSemana !== diaSemana) continue;
    const fim = hhmmParaMinutos(faixa.fim);
    for (
      let m = hhmmParaMinutos(faixa.inicio);
      m + prof.duracaoConsultaMin <= fim;
      m += prof.duracaoConsultaMin
    ) {
      slots.push(m);
    }
  }
  return slots.sort((a, b) => a - b);
}

function slotValido(prof, inicio) {
  const { data, diaSemana, minutos } = partesLocais(inicio);
  // Comparar o instante inteiro recusa horários com segundos (08:00:30).
  return (
    slotsDoDia(prof, diaSemana).includes(minutos) &&
    paraDate(data, minutosParaHhmm(minutos)).getTime() === inicio.getTime()
  );
}

function calcularFim(prof, inicio) {
  return new Date(inicio.getTime() + prof.duracaoConsultaMin * 60000);
}

function horariosLivres(prof, data, ocupados, agora) {
  const { diaSemana } = partesLocais(paraDate(data, '12:00'));
  const tomados = new Set(ocupados.map((d) => d.getTime()));
  return slotsDoDia(prof, diaSemana)
    .map(minutosParaHhmm)
    .filter((hora) => {
      const instante = paraDate(data, hora).getTime();
      return instante > agora.getTime() && !tomados.has(instante);
    });
}

module.exports = { slotValido, calcularFim, horariosLivres };
