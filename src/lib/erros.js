class ErroApi extends Error {
  constructor(status, codigo, mensagem, detalhes) {
    super(mensagem);
    Object.assign(this, { status, codigo, detalhes });
  }
}

module.exports = { ErroApi };
