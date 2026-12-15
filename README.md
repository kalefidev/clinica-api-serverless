# clinica-api-serverless

[![CI](https://github.com/kalefidev/clinica-api-serverless/actions/workflows/ci.yml/badge.svg)](https://github.com/kalefidev/clinica-api-serverless/actions/workflows/ci.yml)

API de agendamentos para clínicas, serverless na AWS: Lambda, API Gateway, DynamoDB e S3.

É um **projeto de demonstração**: a clínica não existe e todos os dados são fictícios. É a versão serverless da [clinica-api](https://github.com/kalefidev/clinica-api) (Express e MongoDB), com as mesmas regras de agenda e o mesmo formato de erro, em um conjunto menor de rotas.

**No ar:** https://uq0saofjki.execute-api.us-east-2.amazonaws.com/health

![Chamadas reais à API publicada: health, lista de pacientes e escrita recusada sem chave](docs/terminal.png)

## O problema

A mesma agenda de clínica da [clinica-api](https://github.com/kalefidev/clinica-api), mas sem servidor ligado o tempo todo: uma clínica pequena tem pouco movimento e não deveria pagar por uma máquina parada, nem cuidar de sistema operacional e atualizações.

## A solução

- Cadastro e busca de pacientes
- Marcação e listagem de consultas, respeitando a agenda de cada profissional
- Bloqueio de reserva dupla, inclusive em requisições simultâneas
- Upload de documentos (PDF, PNG ou JPEG) para um bucket privado

## Stack

- Node.js em AWS Lambda (runtime `nodejs24.x`, arm64)
- API Gateway HTTP API, DynamoDB e S3
- AWS SAM, com empacotamento por esbuild
- Zod para validação
- Jest e aws-sdk-client-mock
- GitHub Actions para os testes

Diagrama e decisões em [docs/arquitetura.md](docs/arquitetura.md).

## Testes

Precisa de Node.js 22+. Não precisa de conta na AWS.

```bash
git clone https://github.com/kalefidev/clinica-api-serverless.git
cd clinica-api-serverless
npm install
npm test
```

## Publicar na sua conta AWS

Precisa da AWS CLI configurada (`aws configure`), da AWS SAM CLI e do esbuild no PATH (`npm i -g esbuild`).

```bash
sam build
sam deploy --guided --parameter-overrides ApiKey=<SUA_API_KEY>   # primeira vez
```

A `ApiKey` precisa ter pelo menos 16 caracteres. A região padrão em `samconfig.toml` é `us-east-2`.

Depois, cadastre os profissionais de demonstração: copie `.env.example` para `.env`, preencha `TABELA_PROFISSIONAIS` com o valor do output `TabelaProfissionais` e rode:

```bash
npm run seed
```

Para apagar tudo, esvazie o bucket de documentos (output `BucketDocumentos`) e remova a stack:

```bash
aws s3 rm s3://<BUCKET_DOCUMENTOS> --recursive
sam delete
```

## Endpoints

Leituras são abertas. Rotas marcadas com 🔑 exigem o header `x-api-key`.

| Método | Rota | |
|---|---|---|
| GET | `/health` | Verifica se a API está no ar |
| POST | `/pacientes` | 🔑 Cadastra paciente |
| GET | `/pacientes?nome=&limite=&cursor=` | Lista pacientes |
| POST | `/agendamentos` | 🔑 Marca consulta |
| GET | `/agendamentos?profissional=&data=` | Agenda de um profissional (`data` é opcional) |
| POST | `/documentos` | 🔑 Envia documento de um paciente |

Profissionais de demonstração:

| id | Especialidade | Atende | Consulta |
|---|---|---|---|
| `prof-ana` | Clínica Geral | seg a sex, 08–12 e 14–18 | 30 min |
| `prof-bruno` | Dermatologia | seg, qua e sex, 08–12 | 30 min |
| `prof-carla` | Cardiologia | ter e qui, 13–18 | 60 min |

### Exemplos

```bash
API=https://uq0saofjki.execute-api.us-east-2.amazonaws.com

curl $API/health

curl -X POST $API/pacientes \
  -H "content-type: application/json" -H "x-api-key: <SUA_API_KEY>" \
  -d '{"nome":"Maria Exemplo","telefone":"(11) 91234-5678"}'

curl "$API/pacientes?nome=maria&limite=20"

# use o id devolvido no cadastro e um horário futuro dentro da agenda
curl -X POST $API/agendamentos \
  -H "content-type: application/json" -H "x-api-key: <SUA_API_KEY>" \
  -d '{"pacienteId":"<ID_DO_PACIENTE>","profissionalId":"prof-ana","inicio":"2027-01-11T08:00:00-03:00"}'

curl "$API/agendamentos?profissional=prof-ana&data=2027-01-11"

# "JVBERi0xLjQK" é o começo de um PDF em base64; troque pelo conteúdo do seu arquivo
curl -X POST $API/documentos \
  -H "content-type: application/json" -H "x-api-key: <SUA_API_KEY>" \
  -d '{"pacienteId":"<ID_DO_PACIENTE>","nomeArquivo":"exame.pdf","contentType":"application/pdf","conteudoBase64":"JVBERi0xLjQK"}'
```

A chave da API publicada não é distribuída: para testar as escritas, publique na sua conta.

### Erros

```json
{ "erro": { "codigo": "CONFLITO_HORARIO", "mensagem": "Horário já ocupado" } }
```

| Status | Códigos |
|---|---|
| 400 | `VALIDACAO`, `JSON_INVALIDO` |
| 401 | `NAO_AUTORIZADO` |
| 404 | `NAO_ENCONTRADO` |
| 409 | `CONFLITO_HORARIO` |
| 413 | `ARQUIVO_GRANDE` (mais de 4 MB) |
| 415 | `TIPO_NAO_PERMITIDO` |
| 422 | `DATA_PASSADA`, `FORA_DA_AGENDA` |
| 500 | `INTERNO` |

## Arquitetura

Uma Lambda por rota atrás de um API Gateway HTTP API, agendamentos e pacientes no DynamoDB e documentos num bucket S3 privado. Toda a infraestrutura está em `template.yaml` (AWS SAM). O diagrama e as escolhas estão em [docs/arquitetura.md](docs/arquitetura.md).

## Decisões e trade-offs

- **Reserva dupla resolvida pelo DynamoDB:** a chave da tabela é `profissionalId` + `inicio`, e a gravação usa `attribute_not_exists(inicio)`. Se dois pedidos chegam juntos, o banco aceita um e recusa o outro (`409 CONFLITO_HORARIO`), sem o intervalo entre "consultar" e "gravar".
- **Uma Lambda por rota:** cada função recebe só as permissões que usa, e sem tráfego não há cobrança de execução.
- **DynamoDB on-demand e HTTP API:** paga por uso, sem capacidade para dimensionar; o throttling (10 req/s, rajada de 20) fica no próprio API Gateway.
- **Limites assumidos:** a lista de pacientes usa `Scan` paginado, o upload vai em base64 no JSON (até 4 MB) e não há cancelamento nesta versão.

## O que eu faria a seguir

- Cancelamento de consulta, como na versão em Express.
- Upload por URL pré-assinada do S3, para arquivos maiores que 4 MB sem passar pela Lambda.
- Índice secundário no DynamoDB para buscar paciente por nome sem `Scan`.
- Autenticação por usuário (por exemplo, Cognito) no lugar da chave única, inclusive nas leituras.

## Licença

[MIT](LICENSE)
