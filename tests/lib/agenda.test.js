const { slotValido, calcularFim, horariosLivres } = require('../../src/lib/agenda');
const { paraDate: p } = require('../../src/lib/tempo');

const profTeste = {
  duracaoConsultaMin: 30,
  agenda: [
    { diaSemana: 1, inicio: '08:00', fim: '12:00' },
    { diaSemana: 1, inicio: '14:00', fim: '18:00' },
    { diaSemana: 3, inicio: '08:00', fim: '12:00' },
  ],
};
// 2026-12-14 é segunda; 2026-12-15 é terça.
const antes = new Date('2026-12-01T00:00:00Z');

test.each(['08:00', '11:30', '14:00'])('slotValido aceita %s', (hora) => {
  expect(slotValido(profTeste, p('2026-12-14', hora))).toBe(true);
});

test.each(['08:15', '11:45', '12:00', '07:30'])('slotValido recusa %s', (hora) => {
  expect(slotValido(profTeste, p('2026-12-14', hora))).toBe(false);
});

test('slotValido recusa dia sem agenda', () => {
  expect(slotValido(profTeste, p('2026-12-15', '08:00'))).toBe(false);
});

test('calcularFim soma a duração da consulta', () => {
  expect(calcularFim(profTeste, p('2026-12-14', '08:00')).toISOString()).toBe(
    '2026-12-14T11:30:00.000Z'
  );
});

test('horariosLivres exclui os ocupados', () => {
  const livres = horariosLivres(profTeste, '2026-12-14', [p('2026-12-14', '08:30')], antes);

  expect(livres).toHaveLength(15);
  expect(livres.slice(0, 2)).toEqual(['08:00', '09:00']);
  expect(livres).not.toContain('08:30');
  expect(livres).toContain('17:30');
});

test('horariosLivres exclui os que já passaram', () => {
  const agora = p('2026-12-14', '10:05');
  const livres = horariosLivres(profTeste, '2026-12-14', [p('2026-12-14', '08:30')], agora);

  expect(livres[0]).toBe('10:30');
});

test('horariosLivres é vazio em dia sem agenda', () => {
  expect(horariosLivres(profTeste, '2026-12-15', [], antes)).toEqual([]);
});
