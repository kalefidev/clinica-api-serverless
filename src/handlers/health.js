const { rota } = require('../lib/http');

exports.handler = rota(async () => ({ status: 200, dados: { status: 'ok' } }));
