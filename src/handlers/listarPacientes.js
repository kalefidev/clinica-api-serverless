const { ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { rota } = require('../lib/http');
const { doc, TABELAS } = require('../lib/db');
const { validar, normalizar, pacienteListar } = require('../lib/schemas');

exports.handler = rota(async ({ query }) => {
  const { nome, limite, cursor } = validar(pacienteListar, query);
  // ponytail: Scan paginado; o filtro roda depois do Limit, então uma página pode vir com
  // menos itens (ou vazia) e ainda ter proximoCursor. Com muitos pacientes, criar um índice.
  const { Items, LastEvaluatedKey } = await doc.send(
    new ScanCommand({
      TableName: TABELAS.pacientes,
      Limit: limite,
      ExclusiveStartKey: cursor,
      ...(nome && {
        FilterExpression: 'contains(nomeBusca, :n)',
        ExpressionAttributeValues: { ':n': normalizar(nome) },
      }),
    }),
  );
  return {
    status: 200,
    dados: {
      dados: Items.map(({ nomeBusca, ...paciente }) => paciente),
      proximoCursor: LastEvaluatedKey
        ? Buffer.from(JSON.stringify(LastEvaluatedKey)).toString('base64url')
        : null,
    },
  };
});
