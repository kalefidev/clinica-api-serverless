const { randomUUID } = require('node:crypto');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { rota } = require('../lib/http');
const { doc, TABELAS } = require('../lib/db');
const { ErroApi } = require('../lib/erros');
const { validar, documentoCriar } = require('../lib/schemas');

const s3 = new S3Client({});
const LIMITE_BYTES = 4 * 1024 * 1024;

// Primeiros bytes de cada tipo aceito: o contentType informado não basta.
const ASSINATURAS = new Map([
  ['application/pdf', Buffer.from('%PDF-')],
  ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])],
]);

// Sem barras nem "..": o nome não consegue sair do prefixo do paciente.
const sanitizar = (nome) => nome.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.');

exports.handler = rota(
  async ({ body }) => {
    const { pacienteId, nomeArquivo, contentType, conteudoBase64 } = validar(documentoCriar, body);

    const assinatura = ASSINATURAS.get(contentType);
    const naoPermitido = () =>
      new ErroApi(415, 'TIPO_NAO_PERMITIDO', 'Envie um arquivo PDF, PNG ou JPEG');
    if (!assinatura) throw naoPermitido();

    const conteudo = Buffer.from(conteudoBase64, 'base64');
    if (conteudo.length > LIMITE_BYTES) {
      throw new ErroApi(413, 'ARQUIVO_GRANDE', 'O arquivo passa de 4 MB');
    }
    if (!conteudo.subarray(0, assinatura.length).equals(assinatura)) throw naoPermitido();

    const { Item } = await doc.send(
      new GetCommand({ TableName: TABELAS.pacientes, Key: { id: pacienteId } }),
    );
    if (!Item) throw new ErroApi(404, 'NAO_ENCONTRADO', 'Paciente não encontrado');

    const id = randomUUID();
    const s3Key = `pacientes/${pacienteId}/${id}-${sanitizar(nomeArquivo)}`;
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.BUCKET_DOCUMENTOS,
        Key: s3Key,
        Body: conteudo,
        ContentType: contentType,
      }),
    );
    const documento = {
      id,
      pacienteId,
      s3Key,
      nomeArquivo,
      contentType,
      tamanhoBytes: conteudo.length,
      criadoEm: new Date().toISOString(),
    };
    await doc.send(new PutCommand({ TableName: TABELAS.documentos, Item: documento }));
    return { status: 201, dados: documento };
  },
  { protegida: true },
);
