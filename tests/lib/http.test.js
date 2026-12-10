const { rota } = require('../../src/lib/http');
const { ErroApi } = require('../../src/lib/erros');

const evento = (over = {}) => ({ headers: {}, ...over });
const corpo = (res) => JSON.parse(res.body);

beforeAll(() => {
  process.env.API_KEY = 'chave-de-teste';
});

test('rota protegida sem x-api-key → 401', async () => {
  const fn = jest.fn();
  const res = await rota(fn, { protegida: true })(evento());
  expect(res.statusCode).toBe(401);
  expect(corpo(res).erro.codigo).toBe('NAO_AUTORIZADO');
  expect(fn).not.toHaveBeenCalled();
});

test('rota protegida com x-api-key errada → 401', async () => {
  const res = await rota(jest.fn(), { protegida: true })(
    evento({ headers: { 'x-api-key': 'outra' } }),
  );
  expect(res.statusCode).toBe(401);
});

test('rota protegida com x-api-key certa chama fn', async () => {
  const fn = jest.fn().mockResolvedValue({ status: 200, dados: {} });
  const res = await rota(fn, { protegida: true })(
    evento({ headers: { 'x-api-key': 'chave-de-teste' } }),
  );
  expect(res.statusCode).toBe(200);
  expect(fn).toHaveBeenCalled();
});

test('JSON inválido → 400', async () => {
  const res = await rota(jest.fn())(evento({ body: '{x' }));
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('JSON_INVALIDO');
});

test('base64 inválido → 400', async () => {
  const res = await rota(jest.fn())(evento({ body: '%%%', isBase64Encoded: true }));
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('JSON_INVALIDO');
});

test('corpo em base64 chega decodificado em fn', async () => {
  const fn = jest.fn().mockResolvedValue({ status: 200, dados: {} });
  const body = Buffer.from(JSON.stringify({ nome: 'Ana' })).toString('base64');
  await rota(fn)(evento({ body, isBase64Encoded: true }));
  expect(fn.mock.calls[0][0].body).toEqual({ nome: 'Ana' });
});

test('repassa query e params, com {} quando ausentes', async () => {
  const fn = jest.fn().mockResolvedValue({ status: 200, dados: {} });
  await rota(fn)(evento({ queryStringParameters: { nome: 'a' } }));
  expect(fn.mock.calls[0][0]).toEqual({ body: undefined, query: { nome: 'a' }, params: {} });
});

test('ErroApi vira o status dele', async () => {
  const res = await rota(async () => {
    throw new ErroApi(404, 'NAO_ENCONTRADO', 'Não achei');
  })(evento());
  expect(res.statusCode).toBe(404);
  expect(corpo(res)).toEqual({ erro: { codigo: 'NAO_ENCONTRADO', mensagem: 'Não achei' } });
});

test('erro inesperado → 500 INTERNO', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const res = await rota(async () => {
    throw new Error('boom');
  })(evento());
  expect(res.statusCode).toBe(500);
  expect(corpo(res).erro.codigo).toBe('INTERNO');
  expect(console.error).toHaveBeenCalled();
});

test('sucesso devolve status, content-type e dados', async () => {
  const res = await rota(async () => ({ status: 201, dados: { id: '1' } }))(evento());
  expect(res.statusCode).toBe(201);
  expect(res.headers['content-type']).toBe('application/json');
  expect(corpo(res)).toEqual({ id: '1' });
});
