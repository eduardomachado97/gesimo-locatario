# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Serviço de locatários (inquilinos) do GesImo (porta 3002, banco `db_locatarios`): pessoa física e jurídica, mais o catálogo de contas bancárias para depósito do aluguel. Comandos padrão, autenticação e Docker: [`../CLAUDE.md`](../CLAUDE.md). O [`README.md`](README.md) é o template padrão do Nest e não documenta nada deste serviço.

## Comandos (só o que difere do padrão da raiz)

- `start:prod` roda `dist/src/main`. Prisma client fica em `node_modules` (sem `src/generated`).
- Não há `prisma/migrations`: banco novo usa `npx prisma db push`. Tabelas novas ficam em `prisma/sql/*.sql` (hoje só `2026-conta-bancaria.sql`) e precisam ser aplicadas à mão em bancos existentes.
- `main.ts` escuta só em `127.0.0.1` e usa `ValidationPipe` com `whitelist` + `forbidNonWhitelisted` (campo fora do DTO devolve 400).

## Arquitetura

- Dois módulos de domínio: `locatario` (rota `/locatarios`) e `conta-bancaria` (`/contas-bancarias`). O gateway tem um módulo próprio `contas-bancarias` que aponta para cá, não para `api-locador`.
- Modelo: `Locatario` (email, endereço, telefone, status) com exatamente uma linha 1:1 em `PessoaFisica` ou `PessoaJuridica` (cascade na exclusão).
- `src/dto/login.dto.ts` e `refresh-token.dto.ts` são restos: nenhum controller os usa, e login/refresh vivem em `auth-api`. Ignore-os.
- `ResponseInterceptor` e `HttpExceptionFilter` existem em `src/common`, mas estão desligados (comentados em `main.ts`): as respostas são o objeto cru do Prisma.
- `pessoafisica` e `pessoajuridica` têm só um controller vazio.

## Regras de negócio

- **Sem escopo por usuário:** não há `usuario_id`; qualquer USER ou ADMIN vê e altera todos os locatários (diferente de `api-locador`).
- **Criação:** o discriminador no corpo é `tipo` (`FISICA` | `JURIDICA`), não `tipoPessoa`. `FISICA` exige `nome` + `cpf`; `JURIDICA` exige `razaoSocial` + `cnpj`. Os demais campos de cada tipo são opcionais.
- **CPF/CNPJ:** validados de verdade (dígitos verificadores, em `common/utils`) e gravados só com dígitos. Único no banco, e e-mail também é único. Duplicata não é tratada: estoura erro do Prisma (500), não 409.
- **ID manual:** `Locatario.id` não é auto-incremento. `create` lê o maior ID e soma 1 dentro da transação (bloco marcado "TEMPORÁRIO", à espera de `AUTO_INCREMENT` no banco). Dois cadastros simultâneos podem colidir.
- **Listagem:** paginada (`page`, `limit` padrão 10; resposta `{ data, meta }`, mais recentes primeiro). `busca` aceita até 5 palavras (nome, razão social, e-mail, telefone, CPF/CNPJ, com ou sem máscara). Sem `status`, só ATIVO.
- **Exclusão:** `DELETE /locatarios/:id` é lógica (INATIVO), `PATCH :id/reativar` volta para ATIVO, e `DELETE :id/hard` é só ADMIN e apaga de vez. Nenhuma delas confere se o locatário tem contrato ativo em `microsservico-imoveis`.
- **Edição (suspeita de bug, lida no código, não executada):** `update` repassa o corpo inteiro direto ao `prisma.locatario.update`, mas o front (`FormularioLocatario.jsx`) envia também `tipo`, `nome`, `cpf` etc., que não são colunas de `Locatario`. Só `email`, `endereco`, `telefone` e `status` parecem editáveis; dados de PF/PJ não são atualizados aqui. Confira antes de mexer na edição.
- **Contas bancárias:** USER e ADMIN podem cadastrar e editar. Só existe uma conta `padrao` por vez: marcar uma desmarca as outras (em transação). Inativar tira o `padrao`; `GET /contas-bancarias/padrao` devolve a conta padrão ativa. Não é dado de um locatário específico, e sim a conta onde o aluguel deve ser depositado.
- **Fronteiras:** contratos ficam em `microsservico-imoveis`, que referencia o locatário por ID simples (`idLocatario`), sem FK entre bancos. `id` (`BigInt`) sai como string no JSON (`BigInt.prototype.toJSON` em `main.ts`).
