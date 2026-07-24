# Hierarquia de Classes Emitir — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir os condicionais `if (cliente.tipo === ...)` de `src/wizard.js`/`src/servico.js` por uma hierarquia de classes (`Emitir` base + `EmitirNacional`, `EmitirNacionalParaPF`, `EmitirInternacional`), corrigindo no processo duas lacunas do fluxo internacional (código de tributação e Código Complementar Municipal próprios) e adicionando o novo tipo de cliente pessoa física nacional.

**Architecture:** Hierarquia plana em `src/emitir/` — as três subclasses estendem `Emitir` diretamente. Comportamento compartilhado entre `EmitirNacional` e `EmitirNacionalParaPF` (Tomador, Serviço, e quase toda a Tributação) vive em funções livres (`fluxos-compartilhados.js`), não em herança entre as duas. `EmitirInternacional` tem implementação própria e dedicada (diverge o suficiente para não valer a pena compartilhar). Helpers de interação com o DOM (Select2/Chosen/radios) ficam em `dom-helpers.js`, usados por todas as classes.

**Tech Stack:** Node.js, Playwright, `node:test` (test runner nativo, sem dependências de teste externas).

---

## Contexto importante para quem for implementar

O código atual em `src/wizard.js`, `src/config.js` e `emitir.js` já está **parcialmente à frente** do último commit (mudanças não commitadas feitas pelo usuário testando ao vivo). Este plano usa esse estado não commitado como baseline correta — ou seja, os arquivos que este plano cria/substitui devem preservar exatamente esse comportamento, não o da versão commitada mais antiga. Os pontos relevantes:

- A etapa Serviço **não precisa mais** selecionar explicitamente País="Brasil" antes do Município — confirmado ao vivo nesta sessão que o campo já vem correto por padrão e a busca de Município funciona sem esse passo.
- A etapa Tributação **não é idêntica** entre nacional e internacional (uma suposição anterior, já superada): internacional usa outra "Situação Tributária" do PIS/COFINS, pula alíquota de PIS/COFINS e IRRF/CSLL (não há retenção em exportação isenta), e usa um percentual de tributos diferente.
- `EXPORTACAO_MODO_PRESTACAO` é `'Consumo no Exterior'`, não `'Transfronteiriço'` como na primeira versão.
- O widget "Código Complementar Municipal" é **Chosen**, confirmado ao vivo nesta sessão (não Select2, apesar do padrão de nome nas variáveis de ambiente sugerir o contrário).
- O botão final "Emitir NFS-e" tem `id="btnProsseguir"` — mais confiável que casar pelo texto.

Há um bug no código não commitado que este plano corrige: `#ValorTributos_PercentualTotalFederal` para nacional é preenchido com `config.tributosAproxFederal` (um número) em vez de `paraMoeda(config.tributosAproxFederal)` (a string formatada que `page.fill()` espera). Ver Task 3.

---

### Task 1: Helpers de DOM compartilhados

**Goal:** Extrair para `src/emitir/dom-helpers.js` todas as funções de interação com Playwright que não variam por tipo de cliente (Select2, Chosen, radios, avançar, formatação), sem nenhuma mudança de comportamento.

**Files:**
- Create: `src/emitir/dom-helpers.js`
- Test: `test/emitir/dom-helpers.test.js`

**Acceptance Criteria:**
- [ ] `paraMoeda` e `hojeFormatado` continuam se comportando exatamente como em `src/wizard.js` hoje.
- [ ] `selecionarSelect2`, `selecionarChosen`, `marcarRadio`, `avancar`, `lerErrosValidacao` são exportados com a mesma assinatura e comportamento do `src/wizard.js` atual (incluindo o retry de 3 tentativas do Chosen e a espera do placeholder "Buscando..." do Select2).

**Verify:** `node --test test/emitir/dom-helpers.test.js` → 2 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/dom-helpers.js`**

```js
const EMISSAO_COMPLETA_URL = 'https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas';

// Tempos de espera empiricos, necessarios porque varios campos deste
// formulario disparam lookups/validacoes assincronas sem nenhum sinal de
// "carregando" que o Playwright possa aguardar diretamente.
const AGUARDA_RADIO_MS = 300;
const AGUARDA_LOOKUP_CNPJ_MS = 4000;
const AGUARDA_WIDGET_MS = 500;
const AGUARDA_RADIOS_TRIBUTACAO_MS = 1500;
const AGUARDA_AVANCAR_MS = 500;
const AGUARDA_CHOSEN_TENTATIVA_MS = 250;
const AGUARDA_EXPORTACAO_MS = 1000;
const AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS = 1000;

function hojeFormatado() {
  const hoje = new Date();
  const dia = String(hoje.getDate()).padStart(2, '0');
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${hoje.getFullYear()}`;
}

function paraMoeda(valor) {
  return valor.toFixed(2).replace('.', ',');
}

// Assume-se que qualquer mensagem com uma dessas classes visiveis na pagina
// significa que o formulario rejeitou o que foi preenchido. Verificado ao
// vivo em varias execucoes; se o site passar a usar essas classes para outro
// tipo de aviso permanente, isso passaria a bloquear o fluxo incorretamente.
async function lerErrosValidacao(page) {
  return page.$$eval(
    '.field-validation-error, .alert-danger, .text-danger',
    (els) => els.map((e) => e.textContent.trim()).filter(Boolean)
  );
}

// Widget "Select2": input real fica com display:none, um <span class="select2-container">
// estilizado aparece ao lado. Clicar nesse span abre uma busca; digita-se o termo e
// clica-se no resultado. A busca e' assincrona (AJAX) e mostra um placeholder
// "Buscando..." enquanto carrega - e' preciso esperar esse placeholder sumir antes
// de procurar a opcao real, ou o match falha mesmo com a opcao certa a caminho.
async function selecionarSelect2(page, selectId, textoBusca, textoOpcao) {
  await page.locator(`#${selectId}`).locator('xpath=following-sibling::span[contains(@class,"select2-container")]').first().click();
  await page.locator('.select2-search__field').fill(textoBusca);
  await page.locator('.select2-results__option', { hasNotText: 'Buscando' }).first().waitFor({ state: 'visible', timeout: 8000 });
  const opcao = page.locator('.select2-results__option', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} buscando "${textoBusca}" (esperado: "${textoOpcao}")`);
  }
  await opcao.first().click({ timeout: 5000 });
}

// Widget "Chosen" (jQuery Chosen): mesma ideia do Select2, mas classes diferentes
// (div.chosen-container em vez de span.select2-container) e sem busca assíncrona -
// a lista de opções já vem pronta, só filtra pelo texto.
//
// Campos que só aparecem apos um toggle condicional (ex: um radio button) as vezes
// precisam de dois cliques - o primeiro so ativa o campo, o segundo de fato abre o
// dropdown (classe "chosen-with-drop"). Por isso o retry. A busca pela opcao e'
// escopada ao container "#id_chosen" especifico: a pagina pode ter mais de um
// widget Chosen com o mesmo texto de opcao (ex: Tomador e Intermediario), e um
// seletor global ".chosen-results li" acaba escolhendo o widget errado (fechado,
// fora da tela).
async function selecionarChosen(page, selectId, textoOpcao) {
  const container = page.locator(`#${selectId}_chosen`);
  const single = container.locator('a.chosen-single');
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    await single.click();
    await page.waitForTimeout(AGUARDA_CHOSEN_TENTATIVA_MS);
    const classe = await container.getAttribute('class');
    if (classe && classe.includes('chosen-with-drop')) break;
  }
  const opcao = container.locator('.chosen-results li', { hasText: textoOpcao });
  if ((await opcao.count()) === 0) {
    throw new Error(`Nenhuma opção encontrada em #${selectId} contendo "${textoOpcao}"`);
  }
  await opcao.first().click({ timeout: 5000 });
}

async function marcarRadio(page, name, value) {
  const label = page.locator(`label:has(input[name="${name}"][value="${value}"])`);
  if ((await label.count()) === 0) {
    throw new Error(`Radio "${name}" com valor "${value}" não encontrado`);
  }
  await label.first().click({ timeout: 10000 });
}

async function avancar(page, contexto) {
  const botao = page.locator('button:has-text("Avançar"), a:has-text("Avançar")').first();
  try {
    await botao.click({ timeout: 10000 });
  } catch (err) {
    const mensagens = await lerErrosValidacao(page);
    if (mensagens.length > 0) {
      throw new Error(`${contexto}: formulário rejeitado pelo site: ${mensagens.join('; ')}`);
    }
    throw new Error(`${contexto}: não foi possível clicar em "Avançar": ${err.message}`);
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(AGUARDA_AVANCAR_MS);
  const erros = await lerErrosValidacao(page);
  if (erros.length > 0) {
    throw new Error(`${contexto}: formulário rejeitado pelo site: ${erros.join('; ')}`);
  }
}

module.exports = {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_LOOKUP_CNPJ_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  AGUARDA_EXPORTACAO_MS,
  AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  lerErrosValidacao,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
};
```

- [ ] **Step 2: Criar `test/emitir/dom-helpers.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { paraMoeda, hojeFormatado } = require('../../src/emitir/dom-helpers');

test('paraMoeda formata numero com virgula decimal', () => {
  assert.equal(paraMoeda(1500.5), '1500,50');
  assert.equal(paraMoeda(0), '0,00');
  assert.equal(paraMoeda(99.999), '100,00');
});

test('hojeFormatado retorna data no formato DD/MM/AAAA', () => {
  const resultado = hojeFormatado();
  assert.match(resultado, /^\d{2}\/\d{2}\/\d{4}$/);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/dom-helpers.test.js`
Expected: `# pass 2`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/dom-helpers.js test/emitir/dom-helpers.test.js
git commit -m "refactor: extract shared DOM helpers to src/emitir/dom-helpers.js"
```

---

### Task 2: Classe base `Emitir`

**Goal:** Definir o contrato comum (construtor + três métodos que lançam erro se não sobrescritos) que as três subclasses vão implementar.

**Files:**
- Create: `src/emitir/Emitir.js`
- Test: `test/emitir/Emitir.test.js`

**Acceptance Criteria:**
- [ ] Construtor guarda `config`, `cliente`, `servico` como propriedades da instância.
- [ ] Os três métodos (`preencherTomador`, `preencherServico`, `preencherTributacao`) lançam erro nomeando a classe quando chamados sem override.

**Verify:** `node --test test/emitir/Emitir.test.js` → 4 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/Emitir.js`**

```js
// Classe base da hierarquia de emissao de NFS-e. Cada subtipo de cliente
// (nacional PJ, nacional PF, internacional) estende Emitir diretamente -
// hierarquia plana, sem uma subclasse estender a outra. O comportamento
// realmente compartilhado entre subclasses (ex: nacional PJ e PF preenchem
// o Tomador do mesmo jeito) vive em funcoes livres importadas de
// fluxos-compartilhados.js, nao em metodos herdados.
class Emitir {
  constructor({ config, cliente, servico }) {
    this.config = config;
    this.cliente = cliente;
    this.servico = servico;
  }

  async preencherTomador(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherTomador`);
  }

  async preencherServico(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherServico`);
  }

  async preencherTributacao(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherTributacao`);
  }
}

module.exports = { Emitir };
```

- [ ] **Step 2: Criar `test/emitir/Emitir.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { Emitir } = require('../../src/emitir/Emitir');

test('guarda config, cliente e servico recebidos no construtor', () => {
  const config = { login: 'x' };
  const cliente = { nome: 'Acme' };
  const servico = { valor: 100 };
  const emissao = new Emitir({ config, cliente, servico });
  assert.equal(emissao.config, config);
  assert.equal(emissao.cliente, cliente);
  assert.equal(emissao.servico, servico);
});

test('preencherTomador lanca erro se nao sobrescrito', async () => {
  const emissao = new Emitir({ config: {}, cliente: {}, servico: {} });
  await assert.rejects(() => emissao.preencherTomador({}), /não implementa preencherTomador/);
});

test('preencherServico lanca erro se nao sobrescrito', async () => {
  const emissao = new Emitir({ config: {}, cliente: {}, servico: {} });
  await assert.rejects(() => emissao.preencherServico({}), /não implementa preencherServico/);
});

test('preencherTributacao lanca erro se nao sobrescrito', async () => {
  const emissao = new Emitir({ config: {}, cliente: {}, servico: {} });
  await assert.rejects(() => emissao.preencherTributacao({}), /não implementa preencherTributacao/);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/Emitir.test.js`
Expected: `# pass 4`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/Emitir.js test/emitir/Emitir.test.js
git commit -m "refactor: add Emitir base class"
```

---

### Task 3: Fluxos compartilhados (nacional PJ + PF)

**Goal:** Extrair para `src/emitir/fluxos-compartilhados.js` a lógica de Tomador, Serviço e Tributação que é idêntica (ou quase) entre nacional PJ e PF, parametrizando o único ponto que difere entre elas (tipo de retenção do PIS/COFINS/CSLL). Corrige o bug do `paraMoeda()` faltando em `PercentualTotalFederal`.

**Files:**
- Create: `src/emitir/fluxos-compartilhados.js`

**Acceptance Criteria:**
- [ ] `preencherTomadorNacional` reproduz exatamente o fluxo atual (LocalDomicilio=1, preencher Inscricao, aguardar lookup, validar nome preenchido).
- [ ] `preencherServicoNacional` reproduz o fluxo atual sem o passo de seleção de País (removido - ver seção de contexto no topo do plano).
- [ ] `preencherTributacaoNacional` aceita `{ tipoRetencao }` e usa esse valor na seleção do "Tipo de retenção do PIS/COFINS/CSLL", mantendo o resto idêntico ao fluxo nacional atual.
- [ ] `#ValorTributos_PercentualTotalFederal` é preenchido com `paraMoeda(config.tributosAproxFederal)` (string), não o número cru.
- [ ] `montarServicoNacional` reproduz a mesma validação de valor e mesmo template de descrição (`config.servicoDescricao`, `{MES}`/`{ANO}`) que `montarServico` faz hoje para clientes nacionais.

**Verify:** Não há teste de unidade dedicado para as funções que dependem de `page` (Playwright) - consistente com o resto do projeto, onde a validação desses fluxos é sempre manual ao vivo (ver Task 11). `montarServicoNacional` é testado indiretamente via `EmitirNacional.test.js` e `EmitirNacionalParaPF.test.js` (Tasks 4 e 5).

**Steps:**

- [ ] **Step 1: Criar `src/emitir/fluxos-compartilhados.js`**

```js
const {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_LOOKUP_CNPJ_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
} = require('./dom-helpers');

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

// Usado pela descricao do servico nacional (com {MES}/{ANO}).
function montarDescricao(template, data = new Date()) {
  return template
    .replace('{MES}', MESES[data.getMonth()])
    .replace('{ANO}', String(data.getFullYear()));
}

// Compartilhado por EmitirNacional e EmitirNacionalParaPF: a alíquota do
// ISSQN nacional e' sempre calculada automaticamente pelo site a partir do
// código de tributação - nunca informamos um valor fixo.
function montarServicoNacional({ config, valor, data }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }
  return {
    descricao: montarDescricao(config.servicoDescricao, data),
    valor,
    aliquota: null,
  };
}

// Etapa "Pessoas": preenche o Tomador via CPF/CNPJ e aguarda o lookup
// automático (nome + endereço) que o site faz a partir do documento.
// Idêntico para nacional PJ e PF - o campo aceita os dois formatos.
async function preencherTomadorNacional(page, cliente) {
  await page.goto(EMISSAO_COMPLETA_URL);
  await page.waitForLoadState('networkidle');

  await page.fill('#DataCompetencia', hojeFormatado());
  await page.locator('#DataCompetencia').blur();

  await marcarRadio(page, 'Tomador.LocalDomicilio', '1');
  await page.waitForTimeout(AGUARDA_RADIO_MS);
  await page.fill('#Tomador_Inscricao', cliente.cpfCnpj);
  await page.locator('#Tomador_Inscricao').blur();
  // Aguarda o lookup automático (nome + endereço) que o site faz a partir do documento.
  await page.waitForTimeout(AGUARDA_LOOKUP_CNPJ_MS);
  const nomePreenchido = await page.inputValue('#Tomador_Nome');
  if (!nomePreenchido) {
    throw new Error(
      `Tomador não encontrado para o documento "${cliente.cpfCnpj}" - o site não retornou nome/endereço automaticamente.`
    );
  }

  await avancar(page, 'Etapa Pessoas');
}

// Etapa "Serviço": local de prestação (sempre o município do prestador,
// configurado em MUNICIPIO_PRESTACAO_*), código de tributação nacional e
// descrição. Sem exportação/imunidade - sempre "Não".
async function preencherServicoNacional(page, config, servico) {
  await selecionarSelect2(
    page,
    'LocalPrestacao_CodigoMunicipioPrestacao',
    config.municipioPrestacaoBusca,
    config.municipioPrestacaoNome
  );
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarSelect2(
    page,
    'ServicoPrestado_CodigoTributacaoNacional',
    config.codigoTributacaoBusca,
    config.codigoTributacaoNome
  );
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await marcarRadio(page, 'ServicoPrestado.HaExportacaoImunidadeNaoIncidencia', '0');

  await page.fill('#ServicoPrestado_Descricao', servico.descricao);
  await page.locator('#ServicoPrestado_Descricao').blur();

  await avancar(page, 'Etapa Serviço');
}

// Etapa "Tributação": valor do serviço, ISSQN (suspensão/retenção/benefício
// sempre "Não"), PIS/COFINS com alíquota básica, IRRF e Contribuições
// Sociais calculados por percentual fixo, e valores aproximados de
// tributos. O único ponto que varia entre nacional PJ e PF é o tipo de
// retenção do PIS/COFINS/CSLL - passado como parâmetro.
async function preencherTributacaoNacional(page, config, servico, { tipoRetencao }) {
  await page.fill('#Valores_ValorServico', paraMoeda(servico.valor));
  await page.locator('#Valores_ValorServico').blur();
  await page.waitForTimeout(1000);

  for (const nome of ['ISSQN.HaSuspensao', 'ISSQN.HaRetencao', 'ISSQN.HaBeneficioMunicipal']) {
    const jaMarcado = await page.locator(`input[name="${nome}"][value="0"]`).isChecked();
    if (!jaMarcado) {
      await marcarRadio(page, nome, '0');
    }
  }
  await page.waitForTimeout(AGUARDA_RADIOS_TRIBUTACAO_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_SituacaoTributaria', 'Operação Tributável com Alíquota Básica');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_BaseDeCalculo', paraMoeda(servico.valor));
  await page.fill('#TributacaoFederal_PISCofins_AliquotaPIS', paraMoeda(config.pisAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaPIS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#TributacaoFederal_PISCofins_AliquotaCOFINS', paraMoeda(config.cofinsAliquota));
  await page.locator('#TributacaoFederal_PISCofins_AliquotaCOFINS').blur();
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await selecionarChosen(page, 'TributacaoFederal_PISCofins_TipoRetencao', tipoRetencao);
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  const irrf = servico.valor * (config.irrfPercentual / 100);
  const contribuicoesSociais = servico.valor * (config.contribuicoesSociaisPercentual / 100);
  await page.fill('#TributacaoFederal_ValorIRRF', paraMoeda(irrf));
  await page.locator('#TributacaoFederal_ValorIRRF').blur();
  await page.fill('#TributacaoFederal_ValorCSLL', paraMoeda(contribuicoesSociais));
  await page.locator('#TributacaoFederal_ValorCSLL').blur();

  await marcarRadio(page, 'ValorTributos.TipoValorTributos', '2');
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await page.fill('#ValorTributos_PercentualTotalFederal', paraMoeda(config.tributosAproxFederal));
  await page.fill('#ValorTributos_PercentualTotalMunicipal', paraMoeda(config.tributosAproxMunicipal));
  await page.fill('#ValorTributos_PercentualTotalEstadual', paraMoeda(config.tributosAproxEstadual));
  await page.waitForTimeout(AGUARDA_WIDGET_MS);

  await avancar(page, 'Etapa Tributação');
}

module.exports = {
  montarDescricao,
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
};
```

- [ ] **Step 2: Commit**

```bash
git add src/emitir/fluxos-compartilhados.js
git commit -m "refactor: extract shared nacional PJ/PF flows, fix missing paraMoeda() on PercentualTotalFederal"
```

---

### Task 4: `EmitirNacional`

**Goal:** Classe para clientes nacionais pessoa jurídica, usando os fluxos compartilhados com `tipoRetencao = 'PIS/COFINS/CSLL Retidos'`.

**Files:**
- Create: `src/emitir/EmitirNacional.js`
- Test: `test/emitir/EmitirNacional.test.js`

**Acceptance Criteria:**
- [ ] `EmitirNacional.montarServico({ config, valor, data })` retorna o mesmo objeto que `montarServico` faz hoje para `tipo: 'nacional'` (descrição com `{MES}`/`{ANO}`, `aliquota: null`).
- [ ] Instância de `EmitirNacional` é uma instância de `Emitir`.

**Verify:** `node --test test/emitir/EmitirNacional.test.js` → 3 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/EmitirNacional.js`**

```js
const { Emitir } = require('./Emitir');
const {
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
} = require('./fluxos-compartilhados');

const TIPO_RETENCAO = 'PIS/COFINS/CSLL Retidos';

class EmitirNacional extends Emitir {
  static montarServico({ config, valor, data }) {
    return montarServicoNacional({ config, valor, data });
  }

  async preencherTomador(page) {
    return preencherTomadorNacional(page, this.cliente);
  }

  async preencherServico(page) {
    return preencherServicoNacional(page, this.config, this.servico);
  }

  async preencherTributacao(page) {
    return preencherTributacaoNacional(page, this.config, this.servico, { tipoRetencao: TIPO_RETENCAO });
  }
}

module.exports = { EmitirNacional };
```

- [ ] **Step 2: Criar `test/emitir/EmitirNacional.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirNacional } = require('../../src/emitir/EmitirNacional');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricao: 'Referente ao mês de {MES} de {ANO}.',
};

test('montarServico usa o template SERVICO_DESCRICAO e aliquota nula', () => {
  const servico = EmitirNacional.montarServico({ config, valor: 1000, data: new Date(2026, 0, 15) });
  assert.equal(servico.descricao, 'Referente ao mês de janeiro de 2026.');
  assert.equal(servico.valor, 1000);
  assert.equal(servico.aliquota, null);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(() => EmitirNacional.montarServico({ config, valor: 0 }), /Valor inválido/);
  assert.throws(() => EmitirNacional.montarServico({ config, valor: -5 }), /Valor inválido/);
  assert.throws(() => EmitirNacional.montarServico({ config, valor: NaN }), /Valor inválido/);
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirNacional({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/EmitirNacional.test.js`
Expected: `# pass 3`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/EmitirNacional.js test/emitir/EmitirNacional.test.js
git commit -m "refactor: add EmitirNacional class"
```

---

### Task 5: `EmitirNacionalParaPF`

**Goal:** Classe para clientes nacionais pessoa física — mesmos fluxos de Tomador/Serviço de `EmitirNacional`, mas com `tipoRetencao = 'PIS/COFINS/CSLL Não Retidos'` na Tributação (IRRF e Contribuições Sociais continuam calculados normalmente, só a retenção do PIS/COFINS/CSLL muda).

**Files:**
- Create: `src/emitir/EmitirNacionalParaPF.js`
- Test: `test/emitir/EmitirNacionalParaPF.test.js`

**Acceptance Criteria:**
- [ ] `EmitirNacionalParaPF.montarServico` se comporta igual a `EmitirNacional.montarServico` (mesmo template de descrição, mesma alíquota nula).
- [ ] `preencherTributacao` usa `tipoRetencao: 'PIS/COFINS/CSLL Não Retidos'` ao chamar `preencherTributacaoNacional`.

**Verify:** `node --test test/emitir/EmitirNacionalParaPF.test.js` → 3 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/EmitirNacionalParaPF.js`**

```js
const { Emitir } = require('./Emitir');
const {
  montarServicoNacional,
  preencherTomadorNacional,
  preencherServicoNacional,
  preencherTributacaoNacional,
} = require('./fluxos-compartilhados');

// Pessoa física nacional: Tomador e Serviço são preenchidos exatamente como
// para PJ (o campo de documento aceita CPF do mesmo jeito que CNPJ). A única
// diferença é a etapa Tributação: não há retenção de PIS/COFINS/CSLL - IRRF
// e Contribuições Sociais continuam calculados normalmente (1,5% e 4,65% do
// valor bruto), só o tipo de retenção muda.
const TIPO_RETENCAO = 'PIS/COFINS/CSLL Não Retidos';

class EmitirNacionalParaPF extends Emitir {
  static montarServico({ config, valor, data }) {
    return montarServicoNacional({ config, valor, data });
  }

  async preencherTomador(page) {
    return preencherTomadorNacional(page, this.cliente);
  }

  async preencherServico(page) {
    return preencherServicoNacional(page, this.config, this.servico);
  }

  async preencherTributacao(page) {
    return preencherTributacaoNacional(page, this.config, this.servico, { tipoRetencao: TIPO_RETENCAO });
  }
}

module.exports = { EmitirNacionalParaPF };
```

- [ ] **Step 2: Criar `test/emitir/EmitirNacionalParaPF.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirNacionalParaPF } = require('../../src/emitir/EmitirNacionalParaPF');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricao: 'Referente ao mês de {MES} de {ANO}.',
};

test('montarServico usa o mesmo template do nacional PJ e aliquota nula', () => {
  const servico = EmitirNacionalParaPF.montarServico({ config, valor: 1000, data: new Date(2026, 0, 15) });
  assert.equal(servico.descricao, 'Referente ao mês de janeiro de 2026.');
  assert.equal(servico.aliquota, null);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(() => EmitirNacionalParaPF.montarServico({ config, valor: 0 }), /Valor inválido/);
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirNacionalParaPF({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/EmitirNacionalParaPF.test.js`
Expected: `# pass 3`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/EmitirNacionalParaPF.js test/emitir/EmitirNacionalParaPF.test.js
git commit -m "feat: add EmitirNacionalParaPF class for national individual clients"
```

---

### Task 6: `EmitirInternacional`

**Goal:** Classe dedicada para clientes internacionais, com implementação própria (não compartilhada) de Tomador, Serviço e Tributação, incluindo o código de tributação e o Código Complementar Municipal próprios.

**Files:**
- Create: `src/emitir/EmitirInternacional.js`
- Test: `test/emitir/EmitirInternacional.test.js`

**Acceptance Criteria:**
- [ ] `preencherServico` seleciona o Código de Tributação Nacional usando `config.codigoTributacaoBuscaInternacional`/`codigoTributacaoNomeInternacional` (não os campos nacionais), seguido da seleção via Chosen do Código Complementar Municipal (`config.codigoComplementarMunicipalNomeInternacional`).
- [ ] `preencherServico` **não** seleciona explicitamente País="Brasil" antes do Município (removido, ver contexto no topo do plano).
- [ ] `EXPORTACAO_MODO_PRESTACAO` é `'Consumo no Exterior'`.
- [ ] `preencherTributacao` usa `'Operação sem Incidência da Contribuição'` como Situação Tributária, **não** preenche alíquota de PIS/COFINS nem IRRF/CSLL, usa `'PIS/COFINS/CSLL Não Retidos'` como tipo de retenção, e preenche `PercentualTotalFederal` com `config.aliquotaInternacional` e `PercentualTotalMunicipal` com `'0'`.
- [ ] `EmitirInternacional.montarServico` usa `config.servicoDescricaoInternacional` com `{INVOICE}` substituído (não `config.servicoDescricao`), `aliquota: config.aliquotaInternacional`, e inclui `valorEstrangeiro`/`moeda` no objeto retornado.

**Verify:** `node --test test/emitir/EmitirInternacional.test.js` → 4 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/EmitirInternacional.js`**

```js
const { Emitir } = require('./Emitir');
const {
  EMISSAO_COMPLETA_URL,
  AGUARDA_RADIO_MS,
  AGUARDA_WIDGET_MS,
  AGUARDA_RADIOS_TRIBUTACAO_MS,
  AGUARDA_EXPORTACAO_MS,
  AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS,
  hojeFormatado,
  paraMoeda,
  selecionarSelect2,
  selecionarChosen,
  marcarRadio,
  avancar,
} = require('./dom-helpers');

// Perfil fixo de classificação usado para toda exportação de serviço a
// clientes internacionais: sem vínculo societário com o tomador, sem uso de
// mecanismos de apoio/fomento ao Comércio Exterior e sem movimentação de
// bens. Ver docs/superpowers/plans para o contexto da decisão.
const TOMADOR_MOTIVO_NIF = 'Não exigência do NIF';
const EXPORTACAO_MOTIVO_NAO_TRIBUTACAO = 'Exportação de Serviço';
const EXPORTACAO_CODIGO_NBS = 'Serviços de consultoria em tecnologia da informação (TI)';
const EXPORTACAO_MODO_PRESTACAO = 'Consumo no Exterior';
const EXPORTACAO_VINCULO_PRESTACAO = 'Sem vínculo';
const EXPORTACAO_MECANISMO_APOIO = 'Nenhum';
const EXPORTACAO_MOVIMENTACAO_BENS = 'Não';
const TRIBUTACAO_SITUACAO = 'Operação sem Incidência da Contribuição';
const TRIBUTACAO_TIPO_RETENCAO = 'PIS/COFINS/CSLL Não Retidos';

function camposTomadorInternacional(cliente) {
  return {
    '#Tomador_Nome': cliente.nome,
    '#Tomador_EnderecoExterior_Logradouro': cliente.endereco.logradouro,
    '#Tomador_EnderecoExterior_Numero': cliente.endereco.numero,
    '#Tomador_EnderecoExterior_Complemento': cliente.endereco.complemento || '',
    '#Tomador_EnderecoExterior_Bairro': cliente.endereco.bairro,
    '#Tomador_EnderecoExterior_Cidade': cliente.endereco.cidade,
    '#Tomador_EnderecoExterior_CodigoEnderecamentoPostal': cliente.endereco.codigoPostal,
    '#Tomador_EnderecoExterior_EstadoProvinciaRegiao': cliente.endereco.estadoProvincia,
  };
}

class EmitirInternacional extends Emitir {
  static montarServico({ config, valor, valorEstrangeiro, moeda, invoice }) {
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
      throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
    }
    return {
      descricao: config.servicoDescricaoInternacional.replace('{INVOICE}', invoice),
      valor,
      aliquota: config.aliquotaInternacional,
      valorEstrangeiro,
      moeda,
    };
  }

  async preencherTomador(page) {
    const { cliente } = this;
    await page.goto(EMISSAO_COMPLETA_URL);
    await page.waitForLoadState('networkidle');

    await page.fill('#DataCompetencia', hojeFormatado());
    await page.locator('#DataCompetencia').blur();

    await marcarRadio(page, 'Tomador.LocalDomicilio', '2');
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await marcarRadio(page, 'Tomador.NIFInformado', '0');
    await page.waitForTimeout(AGUARDA_RADIO_MS);
    await selecionarChosen(page, 'Tomador_MotivoNaoInformacaoNIF', TOMADOR_MOTIVO_NIF);

    const campos = camposTomadorInternacional(cliente);
    for (const [seletor, valor] of Object.entries(campos)) {
      const locator = page.locator(seletor);
      if ((await locator.count()) === 0) {
        throw new Error(`Campo do Tomador (internacional) não encontrado: ${seletor}`);
      }
      await locator.fill(valor ?? '');
    }
    await selecionarChosen(page, 'Tomador_EnderecoExterior_CodigoPais', cliente.endereco.pais);

    await avancar(page, 'Etapa Pessoas');
  }

  async preencherServico(page) {
    const { config, cliente, servico } = this;

    await selecionarSelect2(
      page,
      'LocalPrestacao_CodigoMunicipioPrestacao',
      config.municipioPrestacaoBusca,
      config.municipioPrestacaoNome
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarSelect2(
      page,
      'ServicoPrestado_CodigoTributacaoNacional',
      config.codigoTributacaoBuscaInternacional,
      config.codigoTributacaoNomeInternacional
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarChosen(
      page,
      'ServicoPrestado_CodigoComplementarMunicipal',
      config.codigoComplementarMunicipalNomeInternacional
    );
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await marcarRadio(page, 'ServicoPrestado.HaExportacaoImunidadeNaoIncidencia', '1');
    await page.waitForTimeout(AGUARDA_EXPORTACAO_MS);

    await selecionarChosen(page, 'ServicoPrestado_MotivoNaoTributacao', EXPORTACAO_MOTIVO_NAO_TRIBUTACAO);
    await page.waitForTimeout(AGUARDA_MOTIVO_NAO_TRIBUTACAO_MS);

    await selecionarChosen(page, 'ServicoPrestado_CodigoPaisResultado', cliente.endereco.pais);
    await selecionarChosen(page, 'ServicoPrestado_CodigoNBS', EXPORTACAO_CODIGO_NBS);

    await page.fill('#ServicoPrestado_Descricao', servico.descricao);
    await page.locator('#ServicoPrestado_Descricao').blur();

    await selecionarChosen(page, 'ComercioExterior_ModoPrestacao', EXPORTACAO_MODO_PRESTACAO);
    await selecionarChosen(page, 'ComercioExterior_VinculoPrestacao', EXPORTACAO_VINCULO_PRESTACAO);
    await page.fill('#ComercioExterior_TipoMoeda', servico.moeda);
    await page.fill('#ComercioExterior_ValorServicoMoedaEstrangeira', paraMoeda(servico.valorEstrangeiro));
    await selecionarChosen(page, 'ComercioExterior_MecanismoApoioPrestador', EXPORTACAO_MECANISMO_APOIO);
    await selecionarChosen(page, 'ComercioExterior_MecanismoApoioTomador', EXPORTACAO_MECANISMO_APOIO);
    await selecionarChosen(page, 'ComercioExterior_MovimentacaoTempBens', EXPORTACAO_MOVIMENTACAO_BENS);
    await marcarRadio(page, 'ComercioExterior.CompartilharComMDIC', '0');

    await avancar(page, 'Etapa Serviço');
  }

  async preencherTributacao(page) {
    const { config, servico } = this;

    await page.fill('#Valores_ValorServico', paraMoeda(servico.valor));
    await page.locator('#Valores_ValorServico').blur();
    await page.waitForTimeout(1000);

    for (const nome of ['ISSQN.HaSuspensao', 'ISSQN.HaRetencao', 'ISSQN.HaBeneficioMunicipal']) {
      const jaMarcado = await page.locator(`input[name="${nome}"][value="0"]`).isChecked();
      if (!jaMarcado) {
        await marcarRadio(page, nome, '0');
      }
    }
    await page.waitForTimeout(AGUARDA_RADIOS_TRIBUTACAO_MS);

    await selecionarChosen(page, 'TributacaoFederal_PISCofins_SituacaoTributaria', TRIBUTACAO_SITUACAO);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await selecionarChosen(page, 'TributacaoFederal_PISCofins_TipoRetencao', TRIBUTACAO_TIPO_RETENCAO);
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await marcarRadio(page, 'ValorTributos.TipoValorTributos', '2');
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await page.fill('#ValorTributos_PercentualTotalFederal', paraMoeda(config.aliquotaInternacional));
    await page.fill('#ValorTributos_PercentualTotalMunicipal', '0');
    await page.fill('#ValorTributos_PercentualTotalEstadual', paraMoeda(config.tributosAproxEstadual));
    await page.waitForTimeout(AGUARDA_WIDGET_MS);

    await avancar(page, 'Etapa Tributação');
  }
}

module.exports = { EmitirInternacional };
```

- [ ] **Step 2: Criar `test/emitir/EmitirInternacional.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { EmitirInternacional } = require('../../src/emitir/EmitirInternacional');
const { Emitir } = require('../../src/emitir/Emitir');

const config = {
  servicoDescricaoInternacional: 'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice {INVOICE}.',
  aliquotaInternacional: 0,
};

test('montarServico usa o template internacional com o invoice, nao o SERVICO_DESCRICAO', () => {
  const servico = EmitirInternacional.montarServico({
    config,
    valor: 1000,
    valorEstrangeiro: 200,
    moeda: '840',
    invoice: 'INV-2026-001',
  });
  assert.equal(
    servico.descricao,
    'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice INV-2026-001.'
  );
  assert.equal(servico.valorEstrangeiro, 200);
  assert.equal(servico.moeda, '840');
});

test('montarServico usa a aliquota fixa do config', () => {
  const servico = EmitirInternacional.montarServico({
    config: { ...config, aliquotaInternacional: 5 },
    valor: 1000,
    valorEstrangeiro: 200,
    moeda: '840',
    invoice: 'INV-1',
  });
  assert.equal(servico.aliquota, 5);
});

test('montarServico rejeita valor invalido', () => {
  assert.throws(
    () => EmitirInternacional.montarServico({ config, valor: 0, invoice: 'X' }),
    /Valor inválido/
  );
});

test('instancia e uma Emitir', () => {
  const emissao = new EmitirInternacional({ config, cliente: {}, servico: {} });
  assert.ok(emissao instanceof Emitir);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/EmitirInternacional.test.js`
Expected: `# pass 4`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/EmitirInternacional.js test/emitir/EmitirInternacional.test.js
git commit -m "refactor: add EmitirInternacional class with dedicated Tributacao flow"
```

---

### Task 7: Factory

**Goal:** Resolver a classe certa a partir de `cliente.tipo` e instanciar.

**Files:**
- Create: `src/emitir/factory.js`
- Test: `test/emitir/factory.test.js`

**Acceptance Criteria:**
- [ ] `resolverClasse('nacional')` → `EmitirNacional`, `resolverClasse('nacional_pf')` → `EmitirNacionalParaPF`, `resolverClasse('internacional')` → `EmitirInternacional`.
- [ ] `resolverClasse` lança erro claro para tipo desconhecido.
- [ ] `criarEmitir({ config, cliente, servico })` retorna uma instância da classe certa, com `cliente`/`config`/`servico` acessíveis.

**Verify:** `node --test test/emitir/factory.test.js` → 3 testes passam.

**Steps:**

- [ ] **Step 1: Criar `src/emitir/factory.js`**

```js
const { EmitirNacional } = require('./EmitirNacional');
const { EmitirNacionalParaPF } = require('./EmitirNacionalParaPF');
const { EmitirInternacional } = require('./EmitirInternacional');

const CLASSES_POR_TIPO = {
  nacional: EmitirNacional,
  nacional_pf: EmitirNacionalParaPF,
  internacional: EmitirInternacional,
};

function resolverClasse(tipo) {
  const Classe = CLASSES_POR_TIPO[tipo];
  if (!Classe) {
    throw new Error(`Tipo de cliente desconhecido: "${tipo}" (use "nacional", "nacional_pf" ou "internacional")`);
  }
  return Classe;
}

function criarEmitir({ config, cliente, servico }) {
  const Classe = resolverClasse(cliente.tipo);
  return new Classe({ config, cliente, servico });
}

module.exports = { resolverClasse, criarEmitir };
```

- [ ] **Step 2: Criar `test/emitir/factory.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolverClasse, criarEmitir } = require('../../src/emitir/factory');
const { EmitirNacional } = require('../../src/emitir/EmitirNacional');
const { EmitirNacionalParaPF } = require('../../src/emitir/EmitirNacionalParaPF');
const { EmitirInternacional } = require('../../src/emitir/EmitirInternacional');

test('resolverClasse mapeia cada tipo para a classe certa', () => {
  assert.equal(resolverClasse('nacional'), EmitirNacional);
  assert.equal(resolverClasse('nacional_pf'), EmitirNacionalParaPF);
  assert.equal(resolverClasse('internacional'), EmitirInternacional);
});

test('resolverClasse lanca erro para tipo desconhecido', () => {
  assert.throws(() => resolverClasse('estrangeiro'), /Tipo de cliente desconhecido/);
});

test('criarEmitir retorna uma instancia da classe certa', () => {
  const cliente = { tipo: 'nacional' };
  const emissao = criarEmitir({ config: {}, cliente, servico: {} });
  assert.ok(emissao instanceof EmitirNacional);
  assert.equal(emissao.cliente, cliente);
});
```

- [ ] **Step 3: Rodar os testes**

Run: `node --test test/emitir/factory.test.js`
Expected: `# pass 3`, `# fail 0`

- [ ] **Step 4: Commit**

```bash
git add src/emitir/factory.js test/emitir/factory.test.js
git commit -m "refactor: add Emitir factory (resolverClasse/criarEmitir)"
```

---

### Task 8: Atualizar `src/config.js` para `nacional_pf` e novas variáveis obrigatórias

**Goal:** Aceitar `"tipo": "nacional_pf"` em `clientes.json` e exigir (com erro claro, antes de abrir o navegador) as variáveis de ambiente internacionais que hoje já são lidas por `EmitirInternacional` mas não são validadas.

**Files:**
- Modify: `src/config.js`
- Modify: `test/config.test.js`

**Acceptance Criteria:**
- [ ] `loadClientes` aceita `tipo: "nacional_pf"` sem erro.
- [ ] `loadEnvConfig` lança erro listando `CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL`, `CODIGO_TRIBUTACAO_NOME_INTERNACIONAL`, `CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL`, `CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL` e `SERVICO_DESCRICAO_INTERNACIONAL` quando ausentes.
- [ ] Testes existentes continuam passando com o `validEnv()` atualizado.

**Verify:** `node --test test/config.test.js` → todos os testes passam (10 + 1 novo).

**Steps:**

- [ ] **Step 1: Editar `src/config.js` — lista de variáveis obrigatórias**

Old:
```js
const REQUIRED_ENV_VARS = [
  'NFSE_LOGIN',
  'NFSE_SENHA',
  'MUNICIPIO_PRESTACAO_BUSCA',
  'MUNICIPIO_PRESTACAO_NOME',
  'CODIGO_TRIBUTACAO_BUSCA',
  'CODIGO_TRIBUTACAO_NOME',
  'SERVICO_DESCRICAO',
  'PIS_ALIQUOTA',
  'COFINS_ALIQUOTA',
  'IRRF_PERCENTUAL',
  'CONTRIBUICOES_SOCIAIS_PERCENTUAL',
  'TRIBUTOS_APROX_FEDERAL',
  'TRIBUTOS_APROX_ESTADUAL',
  'TRIBUTOS_APROX_MUNICIPAL',
  'ALIQUOTA_INTERNACIONAL',
];
```

New:
```js
const REQUIRED_ENV_VARS = [
  'NFSE_LOGIN',
  'NFSE_SENHA',
  'MUNICIPIO_PRESTACAO_BUSCA',
  'MUNICIPIO_PRESTACAO_NOME',
  'CODIGO_TRIBUTACAO_BUSCA',
  'CODIGO_TRIBUTACAO_NOME',
  'CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL',
  'CODIGO_TRIBUTACAO_NOME_INTERNACIONAL',
  'CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL',
  'CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL',
  'SERVICO_DESCRICAO',
  'SERVICO_DESCRICAO_INTERNACIONAL',
  'PIS_ALIQUOTA',
  'COFINS_ALIQUOTA',
  'IRRF_PERCENTUAL',
  'CONTRIBUICOES_SOCIAIS_PERCENTUAL',
  'TRIBUTOS_APROX_FEDERAL',
  'TRIBUTOS_APROX_ESTADUAL',
  'TRIBUTOS_APROX_MUNICIPAL',
  'ALIQUOTA_INTERNACIONAL',
];
```

- [ ] **Step 2: Editar `src/config.js` — validação de tipo**

Old:
```js
    if (!['nacional', 'internacional'].includes(cliente.tipo)) {
      throw new Error(`Cliente "${id}" tem tipo inválido: "${cliente.tipo}" (use "nacional" ou "internacional")`);
    }
```

New:
```js
    if (!['nacional', 'nacional_pf', 'internacional'].includes(cliente.tipo)) {
      throw new Error(`Cliente "${id}" tem tipo inválido: "${cliente.tipo}" (use "nacional", "nacional_pf" ou "internacional")`);
    }
```

- [ ] **Step 3: Editar `test/config.test.js` — `validEnv()` com as novas chaves**

Old:
```js
function validEnv(overrides = {}) {
  return {
    NFSE_LOGIN: '123',
    NFSE_SENHA: 'segredo',
    MUNICIPIO_PRESTACAO_BUSCA: 'Maring',
    MUNICIPIO_PRESTACAO_NOME: 'Maringá/PR',
    CODIGO_TRIBUTACAO_BUSCA: '01.03.01',
    CODIGO_TRIBUTACAO_NOME: '01.03.01 - Processamento de dados',
    SERVICO_DESCRICAO: 'Referente ao mês de {MES} de {ANO}.',
    PIS_ALIQUOTA: '0.65',
    COFINS_ALIQUOTA: '3.00',
    IRRF_PERCENTUAL: '1.5',
    CONTRIBUICOES_SOCIAIS_PERCENTUAL: '4.65',
    TRIBUTOS_APROX_FEDERAL: '11.33',
    TRIBUTOS_APROX_ESTADUAL: '0.00',
    TRIBUTOS_APROX_MUNICIPAL: '3.00',
    ALIQUOTA_INTERNACIONAL: '0',
    ...overrides,
  };
}
```

New:
```js
function validEnv(overrides = {}) {
  return {
    NFSE_LOGIN: '123',
    NFSE_SENHA: 'segredo',
    MUNICIPIO_PRESTACAO_BUSCA: 'Maring',
    MUNICIPIO_PRESTACAO_NOME: 'Maringá/PR',
    CODIGO_TRIBUTACAO_BUSCA: '01.03.01',
    CODIGO_TRIBUTACAO_NOME: '01.03.01 - Processamento de dados',
    CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL: '01.01.01',
    CODIGO_TRIBUTACAO_NOME_INTERNACIONAL: '01.01.01 - Análise e desenvolvimento de sistemas',
    CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL: '01.01.01.002',
    CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL: '01.01.01.002 - Desenvolvimento de sistemas',
    SERVICO_DESCRICAO: 'Referente ao mês de {MES} de {ANO}.',
    SERVICO_DESCRICAO_INTERNACIONAL: 'Serviço prestado ao exterior conforme contrato. Emissão referente ao invoice {INVOICE}.',
    PIS_ALIQUOTA: '0.65',
    COFINS_ALIQUOTA: '3.00',
    IRRF_PERCENTUAL: '1.5',
    CONTRIBUICOES_SOCIAIS_PERCENTUAL: '4.65',
    TRIBUTOS_APROX_FEDERAL: '11.33',
    TRIBUTOS_APROX_ESTADUAL: '0.00',
    TRIBUTOS_APROX_MUNICIPAL: '3.00',
    ALIQUOTA_INTERNACIONAL: '0',
    ...overrides,
  };
}
```

- [ ] **Step 4: Editar `test/config.test.js` — regex de variáveis faltando**

Old:
```js
test('loadEnvConfig throws listing missing vars', () => {
  assert.throws(
    () => loadEnvConfig({ NFSE_LOGIN: '123' }),
    /NFSE_SENHA.*MUNICIPIO_PRESTACAO_BUSCA.*MUNICIPIO_PRESTACAO_NOME.*CODIGO_TRIBUTACAO_BUSCA.*CODIGO_TRIBUTACAO_NOME.*SERVICO_DESCRICAO.*PIS_ALIQUOTA.*COFINS_ALIQUOTA.*IRRF_PERCENTUAL.*CONTRIBUICOES_SOCIAIS_PERCENTUAL.*TRIBUTOS_APROX_FEDERAL.*TRIBUTOS_APROX_ESTADUAL.*TRIBUTOS_APROX_MUNICIPAL.*ALIQUOTA_INTERNACIONAL/s
  );
});
```

New:
```js
test('loadEnvConfig throws listing missing vars', () => {
  assert.throws(
    () => loadEnvConfig({ NFSE_LOGIN: '123' }),
    /NFSE_SENHA.*MUNICIPIO_PRESTACAO_BUSCA.*MUNICIPIO_PRESTACAO_NOME.*CODIGO_TRIBUTACAO_BUSCA.*CODIGO_TRIBUTACAO_NOME.*CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL.*CODIGO_TRIBUTACAO_NOME_INTERNACIONAL.*CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL.*CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL.*SERVICO_DESCRICAO.*SERVICO_DESCRICAO_INTERNACIONAL.*PIS_ALIQUOTA.*COFINS_ALIQUOTA.*IRRF_PERCENTUAL.*CONTRIBUICOES_SOCIAIS_PERCENTUAL.*TRIBUTOS_APROX_FEDERAL.*TRIBUTOS_APROX_ESTADUAL.*TRIBUTOS_APROX_MUNICIPAL.*ALIQUOTA_INTERNACIONAL/s
  );
});
```

- [ ] **Step 5: Adicionar teste para `nacional_pf` em `test/config.test.js`**

Adicionar após o teste `'loadClientes throws for invalid tipo'`:

```js
test('loadClientes aceita tipo nacional_pf', () => {
  const file = writeTempJson(JSON.stringify({
    fulano: { cpfCnpj: '123.456.789-00', nome: 'Fulano de Tal', tipo: 'nacional_pf' },
  }));
  const clientes = loadClientes(file);
  assert.equal(clientes.fulano.tipo, 'nacional_pf');
  fs.unlinkSync(file);
});
```

- [ ] **Step 6: Rodar os testes**

Run: `node --test test/config.test.js`
Expected: `# pass 11`, `# fail 0`

- [ ] **Step 7: Commit**

```bash
git add src/config.js test/config.test.js
git commit -m "feat: accept nacional_pf tipo, require internacional-specific env vars"
```

---

### Task 9: Atualizar `emitir.js`, `.env.example` e `clientes.example.json`

**Goal:** Trocar as importações de `src/wizard.js`/`src/servico.js` pela factory de `src/emitir/`, usar o seletor `#btnProsseguir` (mais confiável que casar pelo texto) para o clique final, e completar os arquivos de exemplo com as novas variáveis/tipo.

**Files:**
- Modify: `emitir.js`
- Modify: `.env.example`
- Modify: `clientes.example.json`

**Acceptance Criteria:**
- [ ] `emitir.js` não importa mais `./src/wizard` nem `./src/servico`.
- [ ] `emitir.js` usa `resolverClasse`/`Classe.montarServico`/`criarEmitir` da factory.
- [ ] `.env.example` inclui `CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL`/`CODIGO_TRIBUTACAO_NOME_INTERNACIONAL` (hoje ausentes, só o Código Complementar Municipal está lá).
- [ ] `clientes.example.json` tem um exemplo de cliente `nacional_pf`.

**Verify:** `node -e "require('./emitir.js')"` não lança erro de módulo não encontrado (smoke test de import). `node --test` continua passando (ver Task 10).

**Steps:**

- [ ] **Step 1: Reescrever `emitir.js`**

```js
#!/usr/bin/env node
const path = require('node:path');
const { chromium } = require('playwright');
const { loadEnvConfig, loadClientes, getCliente } = require('./src/config');
const { parseCliArgs } = require('./src/args');
const { login } = require('./src/auth');
const { resolverClasse, criarEmitir } = require('./src/emitir/factory');
const { confirmarEmissao } = require('./src/review');

async function main() {
  try {
    process.loadEnvFile(path.join(__dirname, '.env'));
  } catch (err) {
    throw new Error(`Não foi possível ler .env (copie .env.example para .env): ${err.message}`);
  }
  const config = loadEnvConfig(process.env);
  const clientes = loadClientes(path.join(__dirname, 'clientes.json'));

  const { clienteId, valor, valorEstrangeiro, moeda, invoice } = parseCliArgs(process.argv.slice(2));
  const cliente = getCliente(clientes, clienteId);
  if (cliente.tipo === 'internacional' && (valorEstrangeiro === undefined || !moeda || !invoice)) {
    throw new Error(
      'Cliente internacional requer --valor-estrangeiro, --moeda e --invoice (ex: --valor-estrangeiro 100.00 --moeda 840 --invoice INV-2026-001)'
    );
  }
  const Classe = resolverClasse(cliente.tipo);
  const servico = Classe.montarServico({ config, valor, valorEstrangeiro, moeda, invoice });
  const emissao = criarEmitir({ config, cliente, servico });

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    // Sem handler, o Playwright cancela automaticamente qualquer dialog nativo
    // (confirm/alert) em vez de aceitar - o que cancelaria silenciosamente a
    // emissão se o site pedir confirmação via window.confirm().
    page.on('dialog', (dialog) => dialog.accept());

    try {
      await login(page, config);
      await emissao.preencherTomador(page);
      await emissao.preencherServico(page);
      await emissao.preencherTributacao(page);

      const screenshotPath = path.join(__dirname, 'debug', `revisao-${Date.now()}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: true });

      const confirmado = await confirmarEmissao({ cliente, servico, screenshotPath });
      if (!confirmado) {
        console.log('Emissão cancelada. Nada foi enviado.');
        return;
      }

      await page.locator('#btnProsseguir').first().click({ timeout: 10000 });
      await page.waitForLoadState('networkidle');

      // Se o botão "Emitir NFS-e" ainda estiver na tela, a emissão não foi
      // efetivada (ex: um dialog de confirmação foi cancelado) - sem essa
      // checagem o script reportaria sucesso mesmo sem nada ter sido enviado.
      const aindaNaTelaDeEmissao = await page.locator('#btnProsseguir').count();
      if (aindaNaTelaDeEmissao > 0) {
        throw new Error(
          'A tela de emissão continua a mesma após o clique - a NFS-e provavelmente não foi enviada.'
        );
      }

      const sucessoPath = path.join(__dirname, 'debug', `sucesso-${Date.now()}.png`);
      await page.screenshot({ path: sucessoPath, fullPage: true });
      console.log('NFS-e emitida. URL final:', page.url());
      console.log(`Screenshot salvo em: ${sucessoPath}`);
    } catch (err) {
      const debugPath = path.join(__dirname, 'debug', `erro-${Date.now()}.png`);
      await page.screenshot({ path: debugPath, fullPage: true }).catch(() => {});
      console.error(`Erro: ${err.message}`);
      console.error(`Screenshot salvo em: ${debugPath}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`Erro fatal: ${err.message}`);
  process.exitCode = 1;
});
```

- [ ] **Step 2: Editar `.env.example` — adicionar as variáveis de tributação internacional que faltam**

Old:
```
CODIGO_TRIBUTACAO_BUSCA=01.03.01
CODIGO_TRIBUTACAO_NOME=01.03.01 - Processamento de dados, textos, imagens, videos, paginas eletronicas, aplicativos e sistemas de informacao, entre outros formatos, e congeneres.
CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL=01.01.01.002
CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL=01.01.01.002 - Desenvolvimento de sistemas.
```

New:
```
CODIGO_TRIBUTACAO_BUSCA=01.03.01
CODIGO_TRIBUTACAO_NOME=01.03.01 - Processamento de dados, textos, imagens, videos, paginas eletronicas, aplicativos e sistemas de informacao, entre outros formatos, e congeneres.
CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL=01.01.01
CODIGO_TRIBUTACAO_NOME_INTERNACIONAL=01.01.01 - Analise e desenvolvimento de sistemas.
CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL=01.01.01.002
CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL=01.01.01.002 - Desenvolvimento de sistemas.
```

- [ ] **Step 3: Editar `clientes.example.json` — adicionar exemplo `nacional_pf`**

Old:
```json
{
  "acme": {
    "cpfCnpj": "00.000.000/0001-91",
    "nome": "Acme Ltda",
    "tipo": "nacional"
  },
  "acme-intl": {
```

New:
```json
{
  "acme": {
    "cpfCnpj": "00.000.000/0001-91",
    "nome": "Acme Ltda",
    "tipo": "nacional"
  },
  "acme-pf": {
    "cpfCnpj": "000.000.000-00",
    "nome": "Fulano de Tal",
    "tipo": "nacional_pf"
  },
  "acme-intl": {
```

- [ ] **Step 4: Smoke test de import**

Run: `node -e "require('./emitir.js')" 2>&1 | head -5`
Expected: nenhum erro `Cannot find module` (o script tenta rodar `main()` e vai falhar em `process.loadEnvFile` se não houver `.env` local, o que é esperado - o importante é não haver erro de módulo).

- [ ] **Step 5: Commit**

```bash
git add emitir.js .env.example clientes.example.json
git commit -m "refactor: wire emitir.js to the Emitir class factory"
```

---

### Task 10: Remover código antigo e ajustar suíte de testes

**Goal:** Apagar `src/wizard.js`, `src/servico.js` e `test/servico.test.js` (totalmente substituídos), garantir que `node --test` descobre os testes em `test/emitir/` mesmo sem globstar habilitado no shell.

**Files:**
- Delete: `src/wizard.js`
- Delete: `src/servico.js`
- Delete: `test/servico.test.js`
- Modify: `package.json`

**Acceptance Criteria:**
- [ ] Nenhum arquivo do projeto importa mais `./src/wizard` ou `./src/servico` (checagem por `grep`).
- [ ] `npm test` roda todos os testes, incluindo os de `test/emitir/`.

**Verify:** `npm test` → todos os testes (Task 1 a 8, mais os pré-existentes de `args`/`review`) passam, nenhum arquivo referencia módulos apagados.

**Steps:**

- [ ] **Step 1: Confirmar que nada mais importa os módulos antigos**

Run: `grep -rn "require('./src/wizard')\|require('../src/wizard')\|require('./src/servico')\|require('../src/servico')" --include="*.js" .`
Expected: nenhum resultado (todas as referências já devem ter sido migradas nas tasks anteriores).

- [ ] **Step 2: Apagar os arquivos antigos**

```bash
git rm src/wizard.js src/servico.js test/servico.test.js
```

- [ ] **Step 3: Editar `package.json` — script de teste com descoberta recursiva nativa**

Old:
```json
  "scripts": {
    "test": "node --test test/**/*.test.js",
    "emitir": "node emitir.js",
    "debug": "DEBUG=pw:api node emitir.js"
  },
```

New:
```json
  "scripts": {
    "test": "node --test",
    "emitir": "node emitir.js",
    "debug": "DEBUG=pw:api node emitir.js"
  },
```

(O runner nativo do Node descobre `*.test.js` recursivamente por padrão; o glob antigo `test/**/*.test.js` depende de `globstar` estar habilitado no shell e não pegaria `test/emitir/*.test.js` em todo ambiente.)

- [ ] **Step 4: Rodar a suíte completa**

Run: `npm test`
Expected: todos os testes passam, nenhuma falha de módulo não encontrado.

- [ ] **Step 5: Commit**

```bash
git add package.json
git commit -m "chore: remove src/wizard.js and src/servico.js, fix test discovery glob"
```

---

### Task 11: Atualizar README e validar ao vivo

**Goal:** Documentar o novo tipo `nacional_pf` no README e confirmar ao vivo (só até a tela de confirmação, sem emitir) que `EmitirInternacional` e `EmitirNacionalParaPF` se comportam exatamente como o código não commitado que serviu de baseline para este plano — a extração para classes não deve ter mudado nenhum comportamento observável.

**Files:**
- Modify: `README.md`

**Acceptance Criteria:**
- [ ] README menciona `nacional_pf` como terceira opção de `tipo` em `clientes.json`.
- [ ] Teste ao vivo do fluxo `EmitirInternacional` (Tomador → Serviço → Tributação) chega à tela de confirmação sem erro de validação, usando o cliente internacional real já cadastrado.
- [ ] Teste ao vivo do fluxo `EmitirNacionalParaPF` chega à tela de confirmação sem erro de validação, usando um cliente PF (cadastrado pelo usuário para este teste).

**Verify:** Screenshots das telas de confirmação salvos em `debug/`, sem mensagens de erro de validação em nenhuma das duas execuções.

**Steps:**

- [ ] **Step 1: Atualizar `README.md` — mencionar `nacional_pf`**

Encontrar o trecho:
```
4. Copie `clientes.example.json` para `clientes.json` e cadastre seus clientes recorrentes.
   - Nacional: só é preciso `cpfCnpj`, `nome` e `"tipo": "nacional"` — o site preenche nome e
     endereço automaticamente a partir do CNPJ.
   - Internacional: `"tipo": "internacional"` e um objeto `endereco` com `logradouro`, `numero`,
     `complemento`, `bairro`, `cidade`, `codigoPostal`, `estadoProvincia` e `pais` (nome do país
     exatamente como aparece no dropdown do portal, ex: `"Estados Unidos"`).
```

Substituir por:
```
4. Copie `clientes.example.json` para `clientes.json` e cadastre seus clientes recorrentes.
   - Nacional (pessoa jurídica): só é preciso `cpfCnpj`, `nome` e `"tipo": "nacional"` — o site
     preenche nome e endereço automaticamente a partir do CNPJ.
   - Nacional (pessoa física): mesma coisa, com `"tipo": "nacional_pf"` e `cpfCnpj` sendo um CPF —
     único ponto que muda é que não há retenção de PIS/COFINS/CSLL na nota.
   - Internacional: `"tipo": "internacional"` e um objeto `endereco` com `logradouro`, `numero`,
     `complemento`, `bairro`, `cidade`, `codigoPostal`, `estadoProvincia` e `pais` (nome do país
     exatamente como aparece no dropdown do portal, ex: `"Estados Unidos"`).
```

- [ ] **Step 2: Validar ao vivo o fluxo internacional até a tela de confirmação**

Rodar manualmente (headed, sem confirmar a emissão no final):
```bash
node emitir.js --cliente fsl --valor 100.00 --valor-estrangeiro 20.00 --moeda 840 --invoice PLANO-TESTE-001
```
Quando chegar no prompt "Confirma a emissão? (s/N)", responder `N`. Confirmar no log que não houve nenhum erro nas três etapas antes do prompt.

- [ ] **Step 3: Validar ao vivo o fluxo PF até a tela de confirmação**

Pré-requisito: usuário cadastra um cliente `nacional_pf` real em `clientes.json` antes deste passo.

```bash
node emitir.js --cliente <id-do-cliente-pf> --valor 100.00
```
Responder `N` na confirmação. Confirmar no log que não houve erro.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: document nacional_pf client type"
```

---

## Resumo de arquivos

**Criados:**
- `src/emitir/dom-helpers.js`, `src/emitir/Emitir.js`, `src/emitir/fluxos-compartilhados.js`, `src/emitir/EmitirNacional.js`, `src/emitir/EmitirNacionalParaPF.js`, `src/emitir/EmitirInternacional.js`, `src/emitir/factory.js`
- `test/emitir/dom-helpers.test.js`, `test/emitir/Emitir.test.js`, `test/emitir/EmitirNacional.test.js`, `test/emitir/EmitirNacionalParaPF.test.js`, `test/emitir/EmitirInternacional.test.js`, `test/emitir/factory.test.js`

**Modificados:** `src/config.js`, `test/config.test.js`, `emitir.js`, `.env.example`, `clientes.example.json`, `package.json`, `README.md`

**Removidos:** `src/wizard.js`, `src/servico.js`, `test/servico.test.js`
