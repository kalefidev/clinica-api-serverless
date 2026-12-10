# Arquitetura

```mermaid
flowchart LR
  C[Cliente] -->|HTTPS| G[API Gateway<br/>HTTP API]
  G --> H[Lambda health]
  G --> P[Lambdas de pacientes<br/>criar / listar]
  G --> A[Lambdas de agendamentos<br/>criar / listar]
  G --> U[Lambda uploadDocumento]
  P --> TP[(DynamoDB<br/>Pacientes)]
  A --> TP
  A --> TR[(DynamoDB<br/>Profissionais)]
  A --> TA[(DynamoDB<br/>Agendamentos)]
  U --> TP
  U --> TD[(DynamoDB<br/>Documentos)]
  U --> S[(S3 privado)]
```

## Escolhas

- **Lambda, uma por rota:** não há servidor para manter, sem tráfego não há cobrança de execução, e cada função recebe só as permissões que usa.
- **API Gateway HTTP API:** mais simples e mais barata que a REST API, com limite de requisições (throttling) embutido.
- **DynamoDB on-demand:** paga por leitura e escrita, sem capacidade para dimensionar, e a escrita condicional resolve o conflito de horário no próprio banco.
- **S3 privado:** guarda os documentos com todo acesso público bloqueado e criptografia SSE-S3; o DynamoDB guarda só os metadados.
- **AWS SAM:** toda a infraestrutura fica em `template.yaml`, versionada, criada e apagada com um comando.

## Agendamentos sem reserva dupla

| Chave | Atributo | Exemplo |
|---|---|---|
| Partição | `profissionalId` | `prof-ana` |
| Ordenação | `inicio` (ISO 8601, UTC) | `2027-01-11T11:00:00.000Z` |

A gravação usa `ConditionExpression: 'attribute_not_exists(inicio)'`. Se duas requisições pedirem o mesmo horário ao mesmo tempo, o DynamoDB aceita uma e recusa a outra, que vira `409 CONFLITO_HORARIO`. Não existe o intervalo entre "consultar se está livre" e "gravar".

A mesma chave permite listar a agenda de um profissional, ou de um dia, com `Query`, sem varrer a tabela.

O fuso é America/Sao_Paulo (UTC−03:00 fixo). A Lambda roda em UTC e a conversão é feita no código.

## Limitações assumidas

- A listagem de pacientes usa `Scan` paginado. O filtro por nome roda depois do limite da página, então uma página pode vir com menos itens, ou vazia, e ainda ter `proximoCursor`. Com muitos pacientes, o caminho é um índice.
- O upload vai em base64 dentro do JSON, até 4 MB. Para arquivos maiores, a alternativa é uma URL pré-assinada do S3.
- Não há cancelamento de agendamento nesta versão.
- Não há verificação de telefone duplicado no cadastro.
- As leituras são abertas, inclusive a lista de pacientes. Serve para uma demonstração com dados fictícios; com dados reais, exigiriam autenticação.

## Custos e proteção

- Lambda, API Gateway, DynamoDB e S3 são cobrados por uso; no volume de uma demonstração o gasto tende a zero dentro do nível gratuito ou dos créditos da conta.
- Throttling de 10 requisições por segundo, com rajada de 20.
- As rotas de escrita exigem o header `x-api-key`.
- Vale criar um orçamento "Zero spend" no AWS Budgets para ser avisado por e-mail se algo começar a custar.
