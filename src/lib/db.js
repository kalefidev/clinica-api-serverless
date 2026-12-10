const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb');

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

// Os nomes vêm do template.yaml por variáveis de ambiente.
const TABELAS = {
  pacientes: process.env.TABELA_PACIENTES,
  profissionais: process.env.TABELA_PROFISSIONAIS,
  agendamentos: process.env.TABELA_AGENDAMENTOS,
  documentos: process.env.TABELA_DOCUMENTOS,
};

module.exports = { doc, TABELAS };
