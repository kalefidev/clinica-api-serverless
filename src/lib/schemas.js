const { z } = require('zod');
const { hojeLocal } = require('./tempo');
const { ErroApi } = require('./erros');

const texto = z.string().trim().min(1).max(200);
const id = z.string().trim().min(1).max(100);
const telefone = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^[1-9]{2}9?\d{8}$/, 'Telefone com DDD, 10 ou 11 dígitos'));

function validar(schema, valor) {
  const resultado = schema.safeParse(valor ?? {});
  if (!resultado.success) {
    const detalhes = resultado.error.issues.map((i) => ({
      campo: i.path.join('.'),
      mensagem: i.message,
    }));
    throw new ErroApi(400, 'VALIDACAO', 'Dados inválidos', detalhes);
  }
  return resultado.data;
}

// Minúsculo e sem acento: o DynamoDB só compara texto exato.
const normalizar = (v) => v.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Cursor = chave do último item lido, em base64url.
const cursor = z
  .string()
  .max(500)
  .transform((v, ctx) => {
    try {
      return z.strictObject({ id }).parse(JSON.parse(Buffer.from(v, 'base64url')));
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Cursor inválido' });
      return z.NEVER;
    }
  });

module.exports = {
  validar,
  normalizar,
  pacienteListar: z.object({
    nome: z.string().max(200).optional(),
    limite: z.coerce.number().int().min(1).max(100).default(20),
    cursor: cursor.optional(),
  }),
  pacienteCriar: z.object({
    nome: texto,
    telefone,
    email: z.email().optional(),
    dataNascimento: z.iso.date().refine((d) => d <= hojeLocal(), 'Não pode ser futura').optional(),
  }),
  documentoCriar: z.object({
    pacienteId: id,
    nomeArquivo: texto,
    contentType: texto,
    conteudoBase64: z.base64().min(1),
  }),
  agendamentoListar: z.object({ profissional: id, data: z.iso.date().optional() }),
  agendamentoCriar: z.object({
    pacienteId: id,
    profissionalId: id,
    inicio: z.iso.datetime({ offset: true }),
    observacoes: z.string().trim().max(500).optional(),
  }),
};
