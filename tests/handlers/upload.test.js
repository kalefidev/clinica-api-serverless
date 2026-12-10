const { mockClient } = require('aws-sdk-client-mock');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

process.env.API_KEY = 'chave-de-teste';
process.env.TABELA_PACIENTES = 'tabela-pacientes';
process.env.TABELA_DOCUMENTOS = 'tabela-documentos';
process.env.BUCKET_DOCUMENTOS = 'bucket-documentos';

const { handler } = require('../../src/handlers/uploadDocumento');

const s3 = mockClient(S3Client);
const db = mockClient(DynamoDBDocumentClient);
beforeEach(() => {
  s3.reset();
  db.reset();
  s3.on(PutObjectCommand).resolves({});
  db.on(GetCommand).resolves({ Item: { id: 'pac-1' } });
  db.on(PutCommand).resolves({});
});

const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const pdf = b64('%PDF-1.4 teste');

const post = (over = {}, headers = { 'x-api-key': 'chave-de-teste' }) =>
  handler({
    headers,
    body: JSON.stringify({
      pacienteId: 'pac-1',
      nomeArquivo: 'exame.pdf',
      contentType: 'application/pdf',
      conteudoBase64: pdf,
      ...over,
    }),
  });
const corpo = (res) => JSON.parse(res.body);

test('PDF válido → 201, grava no S3 e depois os metadados', async () => {
  const res = await post();

  expect(res.statusCode).toBe(201);
  const { id, s3Key, tamanhoBytes } = corpo(res);
  expect(s3Key).toBe(`pacientes/pac-1/${id}-exame.pdf`);
  expect(tamanhoBytes).toBe(14);

  const objeto = s3.commandCalls(PutObjectCommand)[0].args[0].input;
  expect(objeto).toMatchObject({
    Bucket: 'bucket-documentos',
    Key: s3Key,
    ContentType: 'application/pdf',
  });
  expect(objeto.Body.toString()).toBe('%PDF-1.4 teste');

  const { input } = db.commandCalls(PutCommand)[0].args[0];
  expect(input.TableName).toBe('tabela-documentos');
  expect(input.Item).toMatchObject({
    id,
    pacienteId: 'pac-1',
    s3Key,
    nomeArquivo: 'exame.pdf',
    contentType: 'application/pdf',
    tamanhoBytes: 14,
  });
});

test.each([
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d]],
  ['image/jpeg', [0xff, 0xd8, 0xff, 0xe0]],
])('aceita %s', async (contentType, bytes) => {
  expect((await post({ contentType, conteudoBase64: b64(bytes) })).statusCode).toBe(201);
});

test.each([
  ['tipo proibido', { contentType: 'text/html' }],
  ['nome de propriedade herdada como tipo', { contentType: 'toString' }],
  ['arquivo disfarçado de PDF', { conteudoBase64: b64('<html></html>') }],
])('%s → 415 sem tocar no S3', async (_caso, over) => {
  const res = await post(over);
  expect(res.statusCode).toBe(415);
  expect(corpo(res).erro.codigo).toBe('TIPO_NAO_PERMITIDO');
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});

const arquivoDe = (tamanho) => {
  const bytes = Buffer.alloc(tamanho);
  bytes.write('%PDF-');
  return b64(bytes);
};

test('exatamente 4 MB → 201', async () => {
  expect((await post({ conteudoBase64: arquivoDe(4 * 1024 * 1024) })).statusCode).toBe(201);
});

test('4 MB + 1 byte → 413 sem tocar no S3', async () => {
  const res = await post({ conteudoBase64: arquivoDe(4 * 1024 * 1024 + 1) });
  expect(res.statusCode).toBe(413);
  expect(corpo(res).erro.codigo).toBe('ARQUIVO_GRANDE');
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});

test.each([['%%%'], [''], [undefined]])('conteudoBase64 %p → 400', async (conteudoBase64) => {
  const res = await post({ conteudoBase64 });
  expect(res.statusCode).toBe(400);
  expect(corpo(res).erro.codigo).toBe('VALIDACAO');
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});

test.each([['../../segredo.pdf'], ['..\\..\\segredo.pdf'], ['....//segredo.pdf']])(
  'nome %p não sai do prefixo do paciente',
  async (nomeArquivo) => {
    const { s3Key } = corpo(await post({ nomeArquivo }));
    expect(s3Key).toMatch(/^pacientes\/pac-1\/[A-Za-z0-9._-]+$/);
    expect(s3Key).not.toContain('..');
  },
);

test('paciente inexistente → 404; sem chave → 401', async () => {
  db.on(GetCommand).resolves({});
  expect((await post()).statusCode).toBe(404);
  expect((await post({}, {})).statusCode).toBe(401);
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});
