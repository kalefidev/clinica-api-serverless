const { randomUUID } = require('node:crypto');
const { PutCommand } = require('@aws-sdk/lib-dynamodb');
const { rota } = require('../lib/http');
const { doc, TABELAS } = require('../lib/db');
const { validar, normalizar, pacienteCriar } = require('../lib/schemas');

exports.handler = rota(
  async ({ body }) => {
    const dados = validar(pacienteCriar, body);
    const paciente = { id: randomUUID(), ...dados, criadoEm: new Date().toISOString() };
    await doc.send(
      new PutCommand({
        TableName: TABELAS.pacientes,
        Item: { ...paciente, nomeBusca: normalizar(paciente.nome) },
      }),
    );
    return { status: 201, dados: paciente };
  },
  { protegida: true },
);
