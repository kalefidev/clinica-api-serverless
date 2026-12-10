const { hojeLocal } = require('../src/lib/tempo');

// Próxima ocorrência do dia da semana (0 = domingo), sempre a partir de amanhã.
function proximaData(diaSemana) {
  const dia = new Date(`${hojeLocal()}T00:00:00Z`);
  do dia.setUTCDate(dia.getUTCDate() + 1);
  while (dia.getUTCDay() !== diaSemana);
  return dia.toISOString().slice(0, 10);
}

const iso = (data, hora) => `${data}T${hora}:00-03:00`;

module.exports = { proximaData, iso };
