# Emissor NFS-e Bot

CLI que emite NFS-e no [Emissor Nacional](https://www.nfse.gov.br/EmissorNacional) via Playwright,
preenchendo o fluxo "Emissão completa" (Pessoas → Serviço → Tributação → Emitir NFS-e). Você só
informa o cliente e o valor a cada nota — o resto vem de configuração fixa.

O fluxo cobre tanto **clientes nacionais** (CPF/CNPJ brasileiro) quanto **clientes internacionais**
(tomador no exterior). Para internacional, a nota é sempre classificada como exportação de serviço,
com um perfil fixo: sem vínculo societário com o tomador, sem mecanismo de apoio/fomento ao
Comércio Exterior, sem movimentação de bens e sem compartilhamento com o MDIC. Se algum cliente
precisar de uma classificação diferente, isso exigiria mudanças no código (`src/emitir/EmitirInternacional.js`).

## Pré-requisitos

- Node.js 20.12 ou superior (usa `process.loadEnvFile`)
- Uma conta no Emissor Nacional com login via **CPF/CNPJ + senha** (não gov.br nem certificado
  digital)

## Setup

1. `npm install`
2. `npx playwright install chromium` (baixa o navegador usado pela automação)
3. Copie `.env.example` para `.env` e preencha:
   - `NFSE_LOGIN` / `NFSE_SENHA`: login e senha do portal.
   - `MUNICIPIO_PRESTACAO_BUSCA` / `MUNICIPIO_PRESTACAO_NOME`: termo de busca e nome exato do
     município onde o serviço é prestado (ex: busca `Maring`, nome `Maringá/PR`).
   - `CODIGO_TRIBUTACAO_BUSCA` / `CODIGO_TRIBUTACAO_NOME`: idem para o Código de Tributação
     Nacional do seu serviço.
   - `SERVICO_DESCRICAO`: descrição do serviço **para clientes nacionais**. Aceita os placeholders
     `{MES}` e `{ANO}`, substituídos automaticamente pelo mês/ano atual a cada emissão. Clientes
     internacionais têm uma descrição fixa própria (ver `--invoice` abaixo), este valor não se
     aplica a eles.
   - `PIS_ALIQUOTA` / `COFINS_ALIQUOTA`: alíquotas de PIS e COFINS (%).
   - `IRRF_PERCENTUAL` / `CONTRIBUICOES_SOCIAIS_PERCENTUAL`: percentuais sobre o valor bruto da
     nota usados para calcular o IRRF retido e a soma de Contribuições Sociais retidas
     (PIS+COFINS+CSLL).
   - `TRIBUTOS_APROX_FEDERAL` / `TRIBUTOS_APROX_ESTADUAL` / `TRIBUTOS_APROX_MUNICIPAL`: percentuais
     aproximados de tributos (aviso obrigatório ao consumidor).
   - `ALIQUOTA_INTERNACIONAL`: alíquota exibida no resumo para clientes internacionais (a nota em si
     não tem ISSQN, por ser exportação de serviço).
4. Copie `clientes.example.json` para `clientes.json` e cadastre seus clientes recorrentes.
   - Nacional (pessoa jurídica): só é preciso `cpfCnpj`, `nome` e `"tipo": "nacional"` — o site
     preenche nome e endereço automaticamente a partir do CNPJ.
   - Nacional (pessoa física): mesma coisa, com `"tipo": "nacional_pf"` e `cpfCnpj` sendo um CPF —
     o único ponto que muda na nota é que não há retenção de PIS/COFINS/CSLL.
   - Internacional: `"tipo": "internacional"` e um objeto `endereco` com `logradouro`, `numero`,
     `complemento`, `bairro`, `cidade`, `codigoPostal`, `estadoProvincia` e `pais` (nome do país
     exatamente como aparece no dropdown do portal, ex: `"Estados Unidos"`).

Nenhum dos dois arquivos (`.env`, `clientes.json`) é versionado — ambos têm dados sensíveis
(credenciais e CPF/CNPJ de terceiros).

A alíquota do ISSQN **não** é configurada manualmente: o próprio site a calcula a partir do
Código de Tributação Nacional e do valor da nota.

## Uso

```
node emitir.js --cliente <id-do-cliente> --valor <valor>
```

Exemplo (cliente nacional):

```
node emitir.js --cliente acme --valor 1500.00
```

Para clientes internacionais, também informe `--valor-estrangeiro` (valor na moeda do tomador),
`--moeda` (código numérico ISO 4217, ex: `840` para USD, `978` para EUR) e `--invoice` (número do
invoice do contrato, usado na descrição do serviço: *"Serviço prestado ao exterior conforme
contrato. Emissão referente ao invoice \<invoice\>"*):

```
node emitir.js --cliente acme-intl --valor 1500.00 --valor-estrangeiro 300.00 --moeda 840 --invoice INV-2026-001
```

O bot loga sozinho, preenche as três etapas do formulário e, antes de emitir, mostra um resumo no
terminal e o caminho de um screenshot da tela final de revisão. **Nada é emitido até você
confirmar digitando `s`.**

## Erros

Qualquer falha (cliente não encontrado, sessão expirada, campo rejeitado pelo site) aborta sem
emitir nada. Se o navegador já tinha sido aberto, um screenshot do estado no momento do erro é
salvo em `debug/` para diagnóstico.
