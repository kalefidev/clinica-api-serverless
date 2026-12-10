const { z } = require('zod');
const { hojeLocal } = require('./tempo');

const texto = z.string().trim().min(1).max(200);
const id = z.string().trim().min(1).max(100);
const telefone = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^[1-9]{2}9?\d{8}$/, 'Telefone com DDD, 10 ou 11 dígitos'));

module.exports = {
  pacienteCriar: z.object({
    nome: texto,
    telefone,
    email: z.email().optional(),
    dataNascimento: z.iso.date().refine((d) => d <= hojeLocal(), 'Não pode ser futura').optional(),
  }),
  agendamentoCriar: z.object({
    pacienteId: id,
    profissionalId: id,
    inicio: z.iso.datetime({ offset: true }),
    observacoes: z.string().trim().max(500).optional(),
  }),
};
