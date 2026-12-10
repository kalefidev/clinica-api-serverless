const { randomUUID } = require('node:crypto');
const { GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { rota } = require('../lib/http');
const { doc, TABELAS } = require('../lib/db');
const { ErroApi } = require('../lib/erros');
const { slotValido, calcularFim } = require('../lib/agenda');
const { validar, agendamentoCriar } = require('../lib/schemas');

async function buscar(tabela, id, nome) {
  const { Item } = await doc.send(new GetCommand({ TableName: tabela, Key: { id } }));
  if (!Item) throw new ErroApi(404, 'NAO_ENCONTRADO', `${nome} não encontrado`);
  return Item;
}

exports.handler = rota(
  async ({ body }) => {
    const { pacienteId, profissionalId, observacoes, ...dados } = validar(agendamentoCriar, body);
    const inicio = new Date(dados.inicio);

    const [, profissional] = await Promise.all([
      buscar(TABELAS.pacientes, pacienteId, 'Paciente'),
      buscar(TABELAS.profissionais, profissionalId, 'Profissional'),
    ]);
    if (inicio <= new Date()) {
      throw new ErroApi(422, 'DATA_PASSADA', 'O início precisa ser no futuro');
    }
    if (!slotValido(profissional, inicio)) {
      throw new ErroApi(422, 'FORA_DA_AGENDA', 'Horário fora da agenda do profissional');
    }

    const agendamento = {
      id: randomUUID(),
      pacienteId,
      profissionalId,
      inicio: inicio.toISOString(),
      fim: calcularFim(profissional, inicio).toISOString(),
      status: 'agendado',
      observacoes,
      criadoEm: new Date().toISOString(),
    };
    try {
      // A chave é (profissionalId, inicio): a condição faz o próprio banco recusar a
      // segunda reserva, mesmo com duas requisições simultâneas.
      await doc.send(
        new PutCommand({
          TableName: TABELAS.agendamentos,
          Item: agendamento,
          ConditionExpression: 'attribute_not_exists(inicio)',
        }),
      );
    } catch (err) {
      if (err.name !== 'ConditionalCheckFailedException') throw err;
      throw new ErroApi(409, 'CONFLITO_HORARIO', 'Horário já ocupado');
    }
    return { status: 201, dados: agendamento };
  },
  { protegida: true },
);
