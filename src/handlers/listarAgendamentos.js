const { QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { rota } = require('../lib/http');
const { doc, TABELAS } = require('../lib/db');
const { intervaloDoDia } = require('../lib/tempo');
const { validar, agendamentoListar } = require('../lib/schemas');

exports.handler = rota(async ({ query }) => {
  const { profissional, data } = validar(agendamentoListar, query);
  let condicao = 'profissionalId = :p';
  const valores = { ':p': profissional };
  if (data) {
    const { $gte, $lt } = intervaloDoDia(data);
    condicao += ' AND inicio BETWEEN :ini AND :fim';
    valores[':ini'] = $gte.toISOString();
    // BETWEEN inclui as pontas: o fim é o último milissegundo do dia local.
    valores[':fim'] = new Date($lt.getTime() - 1).toISOString();
  }
  const { Items } = await doc.send(
    new QueryCommand({
      TableName: TABELAS.agendamentos,
      KeyConditionExpression: condicao,
      ExpressionAttributeValues: valores,
      Limit: 100,
    }),
  );
  return { status: 200, dados: Items };
});
