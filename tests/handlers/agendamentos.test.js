const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} = require('@aws-sdk/lib-dynamodb');
const { proximaData, iso } = require('../helpers');

process.env.API_KEY = 'chave-de-teste';
process.env.TABELA_PACIENTES = 'tabela-pacientes';
process.env.TABELA_PROFISSIONAIS = 'tabela-profissionais';
process.env.TABELA_AGENDAMENTOS = 'tabela-agendamentos';

const { handler: criar } = require('../../src/handlers/criarAgendamento');
const { handler: listar } = require('../../src/handlers/listarAgendamentos');

const ana = {
  id: 'prof-ana',
  nome: 'Dra. Ana Souza',
  especialidade: 'Clínica Geral',
  duracaoConsultaMin: 30,
  agenda: [1, 2, 3, 4, 5].flatMap((diaSemana) => [
    { diaSemana, inicio: '08:00', fim: '12:00' },
    { diaSemana, inicio: '14:00', fim: '18:00' },
  ]),
};
const segunda = proximaData(1);

const db = mockClient(DynamoDBDocumentClient);
beforeEach(() => {
  db.reset();
  db.on(GetCommand, { TableName: 'tabela-profissionais' }).resolves({ Item: ana });
  db.on(GetCommand, { TableName: 'tabela-pacientes' }).resolves({ Item: { id: 'pac-1' } });
  db.on(PutCommand).resolves({});
});

const post = (over = {}, headers = { 'x-api-key': 'chave-de-teste' }) =>
  criar({
    headers,
    body: JSON.stringify({
      pacienteId: 'pac-1',
      profissionalId: 'prof-ana',
      inicio: iso(segunda, '08:00'),
      ...over,
    }),
  });
const get = (query) => listar({ headers: {}, queryStringParameters: query });
const corpo = (res) => JSON.parse(res.body);

test('cria agendamento → 201 com escrita condicional', async () => {
  const res = await post();

  expect(res.statusCode).toBe(201);
  const { input } = db.commandCalls(PutCommand)[0].args[0];
  expect(input.TableName).toBe('tabela-agendamentos');
  expect(input.ConditionExpression).toBe('attribute_not_exists(inicio)');
  expect(input.Item).toMatchObject({
    profissionalId: 'prof-ana',
    pacienteId: 'pac-1',
    inicio: `${segunda}T11:00:00.000Z`,
    fim: `${segunda}T11:30:00.000Z`,
    status: 'agendado',
  });
  expect(corpo(res)).toEqual(input.Item);
});

test('horário já ocupado → 409 CONFLITO_HORARIO', async () => {
  db.on(PutCommand).rejects(
    Object.assign(new Error('condição falhou'), { name: 'ConditionalCheckFailedException' }),
  );
  const res = await post();
  expect(res.statusCode).toBe(409);
  expect(corpo(res).erro.codigo).toBe('CONFLITO_HORARIO');
});

test('outro erro do banco → 500, não 409', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  db.on(PutCommand).rejects(new Error('boom'));
  expect((await post()).statusCode).toBe(500);
});

test.each([
  ['profissional', 'tabela-profissionais'],
  ['paciente', 'tabela-pacientes'],
])('%s inexistente → 404', async (_quem, tabela) => {
  db.on(GetCommand, { TableName: tabela }).resolves({});
  const res = await post();
  expect(res.statusCode).toBe(404);
  expect(corpo(res).erro.codigo).toBe('NAO_ENCONTRADO');
  expect(db.commandCalls(PutCommand)).toHaveLength(0);
});

test.each([
  ['fora da grade', iso(segunda, '08:10'), 'FORA_DA_AGENDA'],
  ['no passado', iso('2020-01-06', '08:00'), 'DATA_PASSADA'],
])('%s → 422', async (_caso, inicio, codigo) => {
  const res = await post({ inicio });
  expect(res.statusCode).toBe(422);
  expect(corpo(res).erro.codigo).toBe(codigo);
  expect(db.commandCalls(PutCommand)).toHaveLength(0);
});

test('corpo inválido → 400; sem chave → 401', async () => {
  expect((await post({ inicio: 'amanhã' })).statusCode).toBe(400);
  expect((await post({}, {})).statusCode).toBe(401);
  expect(db.commandCalls(PutCommand)).toHaveLength(0);
});

test.each([
  ['sem profissional', undefined],
  ['com data inválida', { profissional: 'prof-ana', data: '14/12/2026' }],
])('listar %s → 400', async (_caso, query) => {
  const res = await get(query);
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('VALIDACAO');
});

test('lista o dia local do profissional com Query', async () => {
  db.on(QueryCommand).resolves({ Items: [{ id: 'ag-1' }] });
  const res = await get({ profissional: 'prof-ana', data: '2026-12-14' });

  expect(res.statusCode).toBe(200);
  expect(corpo(res)).toEqual([{ id: 'ag-1' }]);
  const { input } = db.commandCalls(QueryCommand)[0].args[0];
  expect(input.TableName).toBe('tabela-agendamentos');
  expect(input.KeyConditionExpression).toBe('profissionalId = :p AND inicio BETWEEN :ini AND :fim');
  expect(input.ExpressionAttributeValues).toEqual({
    ':p': 'prof-ana',
    ':ini': '2026-12-14T03:00:00.000Z',
    ':fim': '2026-12-15T02:59:59.999Z',
  });
});

test('lista sem data: só o profissional, no máximo 100', async () => {
  db.on(QueryCommand).resolves({ Items: [] });
  await get({ profissional: 'prof-ana' });
  const { input } = db.commandCalls(QueryCommand)[0].args[0];
  expect(input.KeyConditionExpression).toBe('profissionalId = :p');
  expect(input.ExpressionAttributeValues).toEqual({ ':p': 'prof-ana' });
  expect(input.Limit).toBe(100);
});
