const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, PutCommand, ScanCommand } = require('@aws-sdk/lib-dynamodb');

process.env.API_KEY = 'chave-de-teste';
process.env.TABELA_PACIENTES = 'tabela-pacientes';

const { handler: criar } = require('../../src/handlers/criarPaciente');
const { handler: listar } = require('../../src/handlers/listarPacientes');

const db = mockClient(DynamoDBDocumentClient);
beforeEach(() => db.reset());

const post = (dados, headers = { 'x-api-key': 'chave-de-teste' }) =>
  criar({ headers, body: JSON.stringify(dados) });
const get = (query) => listar({ headers: {}, queryStringParameters: query });
const corpo = (res) => JSON.parse(res.body);

test('cria paciente → 201, com telefone só dígitos e nomeBusca no banco', async () => {
  db.on(PutCommand).resolves({});
  const res = await post({ nome: 'Maria Oliveira', telefone: '(11) 90000-0001' });

  expect(res.statusCode).toBe(201);
  const [{ args }] = db.commandCalls(PutCommand);
  const { TableName, Item } = args[0].input;
  expect(TableName).toBe('tabela-pacientes');
  expect(Item.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(Item.telefone).toBe('11900000001');
  expect(Item.nomeBusca).toBe('maria oliveira');
  expect(corpo(res)).toEqual({
    id: Item.id,
    nome: 'Maria Oliveira',
    telefone: '11900000001',
    criadoEm: Item.criadoEm,
  });
});

test.each([
  ['campos inválidos', { nome: '', telefone: '123' }],
  ['corpo ausente', undefined],
])('criar com %s → 400 VALIDACAO sem gravar', async (_caso, dados) => {
  const res = await post(dados);
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('VALIDACAO');
  expect(corpo(res).erro.detalhes.length).toBeGreaterThan(0);
  expect(db.commandCalls(PutCommand)).toHaveLength(0);
});

test('criar sem x-api-key → 401', async () => {
  const res = await post({ nome: 'Maria', telefone: '11900000001' }, {});
  expect(res.statusCode).toBe(401);
  expect(db.commandCalls(PutCommand)).toHaveLength(0);
});

test('lista com limite e devolve proximoCursor; o cursor volta como ExclusiveStartKey', async () => {
  db.on(ScanCommand).resolves({
    Items: [{ id: 'a', nome: 'Ana', nomeBusca: 'ana' }],
    LastEvaluatedKey: { id: 'a' },
  });
  const res = await get({ limite: '2' });

  expect(res.statusCode).toBe(200);
  expect(db.commandCalls(ScanCommand)[0].args[0].input.Limit).toBe(2);
  const { dados, proximoCursor } = corpo(res);
  expect(dados).toEqual([{ id: 'a', nome: 'Ana' }]);
  expect(proximoCursor).toBe(Buffer.from('{"id":"a"}').toString('base64url'));

  await get({ cursor: proximoCursor });
  expect(db.commandCalls(ScanCommand)[1].args[0].input.ExclusiveStartKey).toEqual({ id: 'a' });
});

test('lista sem query: limite 20 e proximoCursor null na última página', async () => {
  db.on(ScanCommand).resolves({ Items: [] });
  const res = await get(undefined);
  expect(db.commandCalls(ScanCommand)[0].args[0].input.Limit).toBe(20);
  expect(corpo(res)).toEqual({ dados: [], proximoCursor: null });
});

test('filtra por nome sem caixa nem acento', async () => {
  db.on(ScanCommand).resolves({ Items: [] });
  await get({ nome: 'Már' });
  const { input } = db.commandCalls(ScanCommand)[0].args[0];
  expect(input.FilterExpression).toBe('contains(nomeBusca, :n)');
  expect(input.ExpressionAttributeValues).toEqual({ ':n': 'mar' });
});

test.each([
  ['limite acima de 100', { limite: '101' }],
  ['cursor que não é base64 de JSON', { cursor: '%%%' }],
  ['cursor com chave estranha', { cursor: Buffer.from('{"x":1}').toString('base64url') }],
])('listar com %s → 400', async (_caso, query) => {
  const res = await get(query);
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('VALIDACAO');
  expect(db.commandCalls(ScanCommand)).toHaveLength(0);
});
