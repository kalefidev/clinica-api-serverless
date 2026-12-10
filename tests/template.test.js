const { readFileSync, existsSync } = require('node:fs');

const template = readFileSync('template.yaml', 'utf8');
const capturar = (re) => [...template.matchAll(re)].map((m) => m[1]);

test('cada rota do template tem o caminho certo', () => {
  const metodos = capturar(/ Method: (\S+)/g);
  const caminhos = capturar(/Path: (.+?)\s*$/gm);
  expect(metodos.map((m, i) => `${m} ${caminhos[i]}`).sort()).toEqual([
    'GET /agendamentos',
    'GET /health',
    'GET /pacientes',
    'POST /agendamentos',
    'POST /documentos',
    'POST /pacientes',
  ]);
});

test('cada EntryPoint do template existe', () => {
  for (const arquivo of capturar(/- (src\/handlers\/\S+\.js)/g)) {
    expect(existsSync(arquivo)).toBe(true);
  }
});
