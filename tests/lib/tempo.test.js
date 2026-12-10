const {
  partesLocais,
  paraDate,
  hhmmParaMinutos,
  minutosParaHhmm,
  hojeLocal,
} = require('../../src/lib/tempo');

test('partesLocais converte UTC para o horário local', () => {
  expect(partesLocais(new Date('2026-12-14T11:00:00Z'))).toEqual({
    data: '2026-12-14',
    diaSemana: 1,
    minutos: 480,
  });
});

test('partesLocais respeita a virada de dia', () => {
  expect(partesLocais(new Date('2026-12-15T02:30:00Z'))).toEqual({
    data: '2026-12-14',
    diaSemana: 1,
    minutos: 1410,
  });
});

test('paraDate converte data e hora locais para UTC', () => {
  expect(paraDate('2026-12-14', '08:00').toISOString()).toBe('2026-12-14T11:00:00.000Z');
});

test('converte entre HH:MM e minutos', () => {
  expect(hhmmParaMinutos('08:30')).toBe(510);
  expect(minutosParaHhmm(510)).toBe('08:30');
  expect(minutosParaHhmm(840)).toBe('14:00');
});

test('hojeLocal usa o dia de São Paulo', () => {
  expect(hojeLocal(new Date('2026-12-15T02:30:00Z'))).toBe('2026-12-14');
});
