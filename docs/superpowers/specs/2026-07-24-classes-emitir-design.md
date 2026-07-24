# Refactor: hierarquia de classes Emitir — Design

## Objetivo

Substituir o `if (cliente.tipo === 'internacional')` espalhado por
`src/wizard.js` e `src/servico.js` por uma hierarquia de classes, uma por
tipo de cliente, deixando explícito o que cada fluxo faz e abrindo espaço
para adicionar um tipo novo (pessoa física nacional) sem inflar ainda mais
os condicionais existentes.

Este refactor também resolve uma lacuna descoberta durante o design: o
fluxo internacional hoje reaproveita o código de tributação nacional
(`01.03.01`) e nunca preenche o campo "Código Complementar Municipal" — mas
o código de tributação correto para internacional (`01.01.01 - Análise e
desenvolvimento de sistemas`, já configurado no `.env`) exige esse campo.

## Fora de escopo

- Qualquer mudança de comportamento no fluxo nacional PJ e internacional já
  validados ao vivo (Tomador, Serviço, Tributação) além da extração para
  classes e da correção do Código Complementar Municipal.
- Testar a emissão real (clicar em "Emitir NFS-e") para qualquer um dos três
  tipos como parte deste trabalho — a validação ao vivo vai até a tela de
  confirmação, como nos ciclos anteriores.
- Suporte a outros tipos de cliente além dos três listados aqui (ex: MEI,
  pessoa física internacional).

## Descobertas que motivam mudanças de comportamento (não só refactor)

1. **Pessoa física nacional (`EmitirNacionalParaPF`) é um tipo de cliente
   novo**, nunca implementado. Confirmado com o usuário:
   - Tomador e Serviço são idênticos ao fluxo nacional PJ (`cpfCnpj` aceita
     CPF do mesmo jeito que CNPJ, mesmo lookup automático do site).
   - Tributação difere em um único campo: "Tipo de retenção do
     PIS/COFINS/CSLL" é `Não Retido` em vez de `PIS/COFINS/CSLL Retidos`.
     IRRF (1,5% do valor bruto) e Contribuições Sociais Retidas (4,65%) são
     calculados e preenchidos exatamente como no PJ — não zeram.

2. **Internacional precisa de um código de tributação próprio e do campo
   "Código Complementar Municipal"**, que hoje não são preenchidos:
   - `CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL` /
     `CODIGO_TRIBUTACAO_NOME_INTERNACIONAL` substituem o uso das variáveis
     nacionais (`CODIGO_TRIBUTACAO_BUSCA`/`NOME`) para clientes
     internacionais.
   - `CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL` /
     `CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL` preenchem um campo
     "Código Complementar Municipal" que é condicionalmente obrigatório
     dependendo do código de tributação escolhido — obrigatório para
     `01.01.01`, e por isso nunca apareceu nos testes anteriores (que usavam
     `01.03.01`). **O widget deste campo (Select2 ou Chosen) ainda não foi
     confirmado ao vivo** — a convenção de nomes (`_BUSCA`/`_NOME`) sugere
     Select2, igual Município e Código de Tributação, mas isso será
     verificado com um teste ao vivo dedicado antes de fechar
     `EmitirInternacional.preencherServico`, sem bloquear o resto do plano.

3. **A descrição do serviço internacional passa a vir do `.env`**
   (`SERVICO_DESCRICAO_INTERNACIONAL`, com placeholder `{INVOICE}`) em vez
   da constante fixa hoje hardcoded em `src/servico.js` — mesmo padrão que
   `SERVICO_DESCRICAO` já usa para `{MES}`/`{ANO}`.

## Arquitetura

Hierarquia plana — as três classes estendem `Emitir` diretamente, nenhuma
estende as outras:

```
Emitir (base)
├── EmitirNacional
├── EmitirNacionalParaPF
└── EmitirInternacional
```

`Emitir` define o contrato (três métodos, cada um lança erro se não
sobrescrito) e guarda o estado comum:

```js
class Emitir {
  constructor({ config, cliente, servico }) { ... }
  async preencherTomador(page) { throw new Error('não implementado'); }
  async preencherServico(page) { throw new Error('não implementado'); }
  async preencherTributacao(page) { throw new Error('não implementado'); }
}
```

`EmitirNacional` e `EmitirNacionalParaPF` compartilham quase tudo, mas por
**funções livres importadas**, não por herança entre si (a hierarquia pedida
é plana):

- `preencherTomadorNacional(page, cliente)` — usada pelas duas.
- `preencherServicoNacional(page, config, servico)` — usada pelas duas.
- `preencherTributacaoPadrao(page, config, servico, { tipoRetencao })` —
  usada pelas **três** classes, cada uma passando sua constante de
  `tipoRetencao` (`'PIS/COFINS/CSLL Retidos'` para Nacional/Internacional,
  `'Não Retido'` para PF).

`EmitirInternacional.preencherTomador` e `.preencherServico` continuam com
implementação própria (fluxo substancialmente diferente: NIF, endereço no
exterior, exportação de serviço, Comércio Exterior).

Cada classe ganha um `static montarServico({ config, cliente, valor, ... })`
que monta o objeto `servico` (descrição, alíquota, e os campos extras de
`EmitirInternacional`: `valorEstrangeiro`, `moeda`), substituindo os `if`
que hoje vivem em `src/servico.js`.

### Seleção da classe certa

```js
// src/emitir/factory.js
function criarEmitir({ config, cliente, servico }) {
  switch (cliente.tipo) {
    case 'nacional': return new EmitirNacional({ config, cliente, servico });
    case 'nacional_pf': return new EmitirNacionalParaPF({ config, cliente, servico });
    case 'internacional': return new EmitirInternacional({ config, cliente, servico });
    default: throw new Error(`Tipo de cliente desconhecido: "${cliente.tipo}"`);
  }
}
```

`clientes.json` ganha o novo valor `"tipo": "nacional_pf"`, validado em
`src/config.js` junto com `"nacional"`/`"internacional"`.

## Estrutura de arquivos

```
src/emitir/
  Emitir.js                    # classe base
  EmitirNacional.js
  EmitirNacionalParaPF.js
  EmitirInternacional.js
  fluxos-compartilhados.js     # preencherTomadorNacional, preencherServicoNacional, preencherTributacaoPadrao
  dom-helpers.js                # selecionarChosen, selecionarSelect2, marcarRadio, avancar, lerErrosValidacao, paraMoeda, hojeFormatado, constantes AGUARDA_*
  factory.js                    # criarEmitir(...)
```

`src/wizard.js` e a lógica de `src/servico.js` são removidos/absorvidos.
`emitir.js` passa a chamar `criarEmitir(...)` e os três métodos de instância
em vez das funções soltas de `wizard.js`. `test/servico.test.js` vira testes
por classe (`static montarServico`); `test/wizard.test.js` (se existir
algo equivalente) vira testes dos helpers em `dom-helpers.js`.

## Config (`.env`) — novas variáveis obrigatórias para internacional

Já adicionadas pelo usuário, faltando ligar em `src/config.js`:

- `CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL` / `CODIGO_TRIBUTACAO_NOME_INTERNACIONAL`
- `CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL` / `CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL`
- `SERVICO_DESCRICAO_INTERNACIONAL` (aceita `{INVOICE}`)

## Testes

- Testes de unidade dos `static montarServico` de cada classe (substituem
  `test/servico.test.js`), cobrindo: nacional usa `SERVICO_DESCRICAO`,
  internacional usa `SERVICO_DESCRICAO_INTERNACIONAL` + `{INVOICE}`, PF usa a
  mesma descrição do nacional.
- Testes de unidade dos helpers puros que não dependem de Playwright
  (`paraMoeda`, `hojeFormatado`) permanecem como estão, só mudam de arquivo.
- Sem testes de unidade para os métodos `preencherX` (dependem de Playwright
  e de uma sessão real) — validação continua sendo o teste ao vivo manual,
  como em todo o resto do projeto.

## Verificação ao vivo necessária antes de fechar o plano

1. Confirmar o widget do campo "Código Complementar Municipal" (Select2 vs
   Chosen) com o código de tributação `01.01.01`.
2. Rodar o fluxo `EmitirInternacional` completo (Tomador → Serviço →
   Tributação) até a tela de confirmação com o novo código de tributação e
   o Código Complementar Municipal preenchido, confirmando zero erros de
   validação.
3. Rodar o fluxo `EmitirNacionalParaPF` completo até a tela de confirmação
   com um cliente PF real, confirmando que "Não Retido" + IRRF/CSLL
   calculados normalmente passam sem erro.

(3) depende do usuário cadastrar um cliente PF real em `clientes.json`.
