// Dados fictícios de demonstração. Pode rodar várias vezes: o PutCommand sobrescreve pelo id.
const { PutCommand } = require('@aws-sdk/lib-dynamodb');
const { doc, TABELAS } = require('../src/lib/db');

const faixas = (dias, inicio, fim) => dias.map((diaSemana) => ({ diaSemana, inicio, fim }));
const semana = [1, 2, 3, 4, 5];

const profissionais = [
  {
    id: 'prof-ana',
    nome: 'Dra. Ana Souza',
    especialidade: 'Clínica Geral',
    duracaoConsultaMin: 30,
    agenda: [...faixas(semana, '08:00', '12:00'), ...faixas(semana, '14:00', '18:00')],
  },
  {
    id: 'prof-bruno',
    nome: 'Dr. Bruno Lima',
    especialidade: 'Dermatologia',
    duracaoConsultaMin: 30,
    agenda: faixas([1, 3, 5], '08:00', '12:00'),
  },
  {
    id: 'prof-carla',
    nome: 'Dra. Carla Mendes',
    especialidade: 'Cardiologia',
    duracaoConsultaMin: 60,
    agenda: faixas([2, 4], '13:00', '18:00'),
  },
];

async function main() {
  if (!TABELAS.profissionais) throw new Error('Defina TABELA_PROFISSIONAIS no .env');
  for (const item of profissionais) {
    await doc.send(new PutCommand({ TableName: TABELAS.profissionais, Item: item }));
    console.log(`Profissional: ${item.nome} (${item.id})`);
  }
}

main().catch((erro) => {
  console.error(erro.message);
  process.exitCode = 1;
});
