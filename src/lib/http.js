const { createHash, timingSafeEqual } = require('node:crypto');
const { ErroApi } = require('./erros');

const hash = (v) => createHash('sha256').update(v).digest();

function lerCorpo(event) {
  if (!event.body) return undefined;
  const texto = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroApi(400, 'JSON_INVALIDO', 'O corpo não é um JSON válido');
  }
}

function conferirChave(event) {
  const esperada = process.env.API_KEY;
  const recebida = event.headers?.['x-api-key'] ?? '';
  if (!esperada || !timingSafeEqual(hash(recebida), hash(esperada))) {
    throw new ErroApi(401, 'NAO_AUTORIZADO', 'Informe um x-api-key válido');
  }
}

const resposta = (statusCode, dados) => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(dados),
});

function rota(fn, { protegida = false } = {}) {
  return async (event) => {
    try {
      if (protegida) conferirChave(event);
      const { status, dados } = await fn({
        body: lerCorpo(event),
        query: event.queryStringParameters || {},
        params: event.pathParameters || {},
      });
      return resposta(status, dados);
    } catch (err) {
      if (!(err instanceof ErroApi)) {
        console.error(err);
        err = new ErroApi(500, 'INTERNO', 'Erro inesperado');
      }
      return resposta(err.status, {
        erro: { codigo: err.codigo, mensagem: err.message, detalhes: err.detalhes },
      });
    }
  };
}

module.exports = { rota };
