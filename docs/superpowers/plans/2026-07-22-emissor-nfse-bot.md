# Emissor NFS-e Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Node.js CLI (`emitir.js --cliente <id> --valor <valor>`) that logs into the Emissor Nacional NFS-e portal with Playwright, fills the "Emissão completa" wizard, and emits a note only after the user confirms a summary/screenshot in the terminal.

**Architecture:** Pure logic (config loading, alíquota selection, CLI parsing, summary formatting) lives in small, independently unit-tested modules with zero Playwright dependency. Browser-interaction modules (`auth.js`, `wizard.js`) wrap Playwright calls behind small functions that take a `page` and plain data objects — they cannot be exercised by automated tests (no sandbox environment exists for this government portal) and are instead verified by manual headed runs against the live site, as already validated during design (see `docs/superpowers/specs/2026-07-22-emissor-nfse-bot-design.md`).

**Tech Stack:** Node.js (>=20), Playwright (only external dependency), Node's built-in `node:test` runner, `node:util.parseArgs`, `process.loadEnvFile()` for `.env` — no `dotenv`/`commander`/test-framework dependencies needed.

---

## Known facts from live-site investigation (already confirmed during design)

These were confirmed by driving the real portal with a headed browser during brainstorming — reuse them, don't rediscover:

- Login page: `https://www.nfse.gov.br/EmissorNacional/Login` — fields `#Inscricao` (CPF/CNPJ), `#Senha`, submit button with text "Entrar". No CAPTCHA.
- On success, the page navigates away from any URL containing `/Login`.
- "Emissão completa" wizard entry point: `https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas`.
- Radio group `TipoEmitente` (who is filing this DPS): `1`=Prestador, `2`=Tomador, `3`=Intermediário. Normal use case is always `1`.
- Radio group `Tomador.LocalDomicilio`: `0`=Tomador não informado, `1`=Brasil, `2`=Exterior.
- Radio group `Tomador.NIFInformado`: `1`=Sim, `0`=Não. Brazilian clients never have a NIF, so this is always `0`.
- Tomador fields when `LocalDomicilio=1` (nacional): `#Tomador_Inscricao`, `#Tomador_Nome`, `#Tomador_Telefone`, `#Tomador_Email`, `#Tomador_EnderecoNacional_CEP`, `#Tomador_EnderecoNacional_Logradouro`, `#Tomador_EnderecoNacional_Numero`, `#Tomador_EnderecoNacional_Complemento`, `#Tomador_EnderecoNacional_Bairro`. Município is auto-filled from CEP (read-only field `#Tomador_EnderecoNacional_NomeMunicipio` + hidden `#Tomador_EnderecoNacional_CodigoMunicipio`) — needs a short wait after filling CEP.
- Tomador fields when `LocalDomicilio=2` (exterior): `#Tomador_EnderecoExterior_Logradouro`, `_Numero`, `_Complemento`, `_Bairro`, `_Cidade`, `_CodigoEnderecamentoPostal`, `_EstadoProvinciaRegiao`, and a country `<select>` `#Tomador_EnderecoExterior_CodigoPais`.
- **Open problem:** when landing fresh on `/DPS/Pessoas`, the `Tomador.LocalDomicilio` radio inputs render with the HTML `disabled` attribute. The leading hypothesis (not yet verified) is that the page's JS only runs its "enable dependent section" handler on the `change` event of `TipoEmitente`, and since `TipoEmitente=1` is pre-checked server-side without a synthetic change event, the enable logic never runs. Task 6 below starts by testing this hypothesis live.
- The "Serviço"/valor/tributação step (step 2 of the wizard) and the final review/"Emitir" step have **not** been reached yet — Tasks 6 and 7 include the live investigation needed to map them.

---

### Task 1: Project scaffolding

**Goal:** Create the Node project skeleton with dependencies, `.gitignore`, and config templates so later tasks only add source files.

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `clientes.example.json`
- Create: `src/` (empty dir, populated by later tasks)
- Create: `test/` (empty dir, populated by later tasks)

**Acceptance Criteria:**
- [ ] `npm install` succeeds and installs only `playwright` as a dependency.
- [ ] `npx playwright --version` runs inside the project.
- [ ] `.env` and `clientes.json` (the real, non-example files) are git-ignored.

**Verify:** `npm install && npx playwright --version` → prints a version number, no errors.

**Steps:**

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "emissor-nfse-bot",
  "version": "1.0.0",
  "private": true,
  "description": "CLI para emitir NFS-e no Emissor Nacional via Playwright",
  "main": "emitir.js",
  "scripts": {
    "test": "node --test test/",
    "emitir": "node emitir.js"
  },
  "dependencies": {
    "playwright": "^1.61.1"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `playwright` added to `node_modules`, `package-lock.json` created.

- [ ] **Step 3: Create `.gitignore`**

```
node_modules/
.env
clientes.json
debug/
```

- [ ] **Step 4: Create `.env.example`**

```
NFSE_LOGIN=00000000000
NFSE_SENHA=troque-por-sua-senha
SERVICO_CODIGO=0000
SERVICO_DESCRICAO=Descricao fixa do servico prestado
ALIQUOTA_NACIONAL=2.00
ALIQUOTA_INTERNACIONAL=0.00
```

- [ ] **Step 5: Create `clientes.example.json`**

```json
{
  "acme": {
    "cpfCnpj": "00000000000191",
    "nome": "Acme Ltda",
    "tipo": "nacional",
    "endereco": {
      "cep": "70040010",
      "numero": "1",
      "complemento": ""
    }
  },
  "acme-intl": {
    "cpfCnpj": "N/A",
    "nome": "Acme International Inc",
    "tipo": "internacional",
    "endereco": {
      "logradouro": "5th Avenue",
      "numero": "100",
      "complemento": "",
      "bairro": "Manhattan",
      "cidade": "New York",
      "codigoPostal": "10001",
      "estadoProvincia": "NY",
      "pais": "Estados Unidos"
    }
  }
}
```

- [ ] **Step 6: Create empty `src/` and `test/` directories**

Run: `mkdir -p src test`

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json .gitignore .env.example clientes.example.json
git commit -m "chore: scaffold emissor-nfse-bot project"
```

---

### Task 2: Config module (`.env` + `clientes.json` loading/validation)

**Goal:** Load and validate environment config and the client list, with clear errors for missing/malformed data — no browser involved, fully unit-testable.

**Files:**
- Create: `src/config.js`
- Test: `test/config.test.js`

**Acceptance Criteria:**
- [ ] `loadEnvConfig` throws a clear error listing every missing required variable.
- [ ] `loadClientes` throws a clear error for a missing file, invalid JSON, or a client with an invalid `tipo`.
- [ ] `getCliente` throws a clear error (listing available client ids) when the requested id doesn't exist.

**Verify:** `node --test test/config.test.js` → all tests pass.

**Steps:**

- [ ] **Step 1: Write the failing tests**

```javascript
// test/config.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnvConfig, loadClientes, getCliente } = require('../src/config');

test('loadEnvConfig returns parsed config when all vars present', () => {
  const env = {
    NFSE_LOGIN: '123',
    NFSE_SENHA: 'segredo',
    SERVICO_CODIGO: '0000',
    SERVICO_DESCRICAO: 'Consultoria',
    ALIQUOTA_NACIONAL: '2.5',
    ALIQUOTA_INTERNACIONAL: '0',
  };
  const config = loadEnvConfig(env);
  assert.equal(config.login, '123');
  assert.equal(config.senha, 'segredo');
  assert.equal(config.servicoCodigo, '0000');
  assert.equal(config.servicoDescricao, 'Consultoria');
  assert.equal(config.aliquotaNacional, 2.5);
  assert.equal(config.aliquotaInternacional, 0);
});

test('loadEnvConfig throws listing missing vars', () => {
  assert.throws(
    () => loadEnvConfig({ NFSE_LOGIN: '123' }),
    /NFSE_SENHA.*SERVICO_CODIGO.*SERVICO_DESCRICAO.*ALIQUOTA_NACIONAL.*ALIQUOTA_INTERNACIONAL/s
  );
});

function writeTempJson(content) {
  const file = path.join(os.tmpdir(), `clientes-test-${Date.now()}-${Math.random()}.json`);
  fs.writeFileSync(file, content);
  return file;
}

test('loadClientes parses a valid file', () => {
  const file = writeTempJson(JSON.stringify({
    acme: { cpfCnpj: '123', nome: 'Acme', tipo: 'nacional', endereco: { cep: '1', numero: '1' } },
  }));
  const clientes = loadClientes(file);
  assert.equal(clientes.acme.nome, 'Acme');
  fs.unlinkSync(file);
});

test('loadClientes throws for missing file', () => {
  assert.throws(() => loadClientes('/nao/existe.json'), /não encontrado/);
});

test('loadClientes throws for invalid JSON', () => {
  const file = writeTempJson('{ isso nao e json');
  assert.throws(() => loadClientes(file), /JSON inválido/);
  fs.unlinkSync(file);
});

test('loadClientes throws for invalid tipo', () => {
  const file = writeTempJson(JSON.stringify({
    acme: { cpfCnpj: '123', nome: 'Acme', tipo: 'estrangeiro' },
  }));
  assert.throws(() => loadClientes(file), /tipo inválido/);
  fs.unlinkSync(file);
});

test('getCliente returns the client when found', () => {
  const clientes = { acme: { nome: 'Acme' } };
  assert.equal(getCliente(clientes, 'acme').nome, 'Acme');
});

test('getCliente throws listing available ids when not found', () => {
  const clientes = { acme: { nome: 'Acme' }, beta: { nome: 'Beta' } };
  assert.throws(() => getCliente(clientes, 'gamma'), /acme, beta/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/config.test.js`
Expected: FAIL — `Cannot find module '../src/config'`

- [ ] **Step 3: Write the implementation**

```javascript
// src/config.js
const fs = require('node:fs');

const REQUIRED_ENV_VARS = [
  'NFSE_LOGIN',
  'NFSE_SENHA',
  'SERVICO_CODIGO',
  'SERVICO_DESCRICAO',
  'ALIQUOTA_NACIONAL',
  'ALIQUOTA_INTERNACIONAL',
];

function loadEnvConfig(env = process.env) {
  const missing = REQUIRED_ENV_VARS.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Variáveis de ambiente faltando no .env: ${missing.join(', ')}`);
  }
  return {
    login: env.NFSE_LOGIN,
    senha: env.NFSE_SENHA,
    servicoCodigo: env.SERVICO_CODIGO,
    servicoDescricao: env.SERVICO_DESCRICAO,
    aliquotaNacional: Number(env.ALIQUOTA_NACIONAL),
    aliquotaInternacional: Number(env.ALIQUOTA_INTERNACIONAL),
  };
}

function loadClientes(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Arquivo de clientes não encontrado: ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Arquivo de clientes com JSON inválido (${filePath}): ${err.message}`);
  }
  for (const [id, cliente] of Object.entries(data)) {
    if (!['nacional', 'internacional'].includes(cliente.tipo)) {
      throw new Error(`Cliente "${id}" tem tipo inválido: "${cliente.tipo}" (use "nacional" ou "internacional")`);
    }
    if (!cliente.cpfCnpj || !cliente.nome) {
      throw new Error(`Cliente "${id}" está sem cpfCnpj ou nome`);
    }
  }
  return data;
}

function getCliente(clientes, id) {
  const cliente = clientes[id];
  if (!cliente) {
    const disponiveis = Object.keys(clientes).join(', ') || '(nenhum cadastrado)';
    throw new Error(`Cliente "${id}" não encontrado em clientes.json. Disponíveis: ${disponiveis}`);
  }
  return cliente;
}

module.exports = { loadEnvConfig, loadClientes, getCliente };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/config.test.js`
Expected: PASS — 7 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/config.js test/config.test.js
git commit -m "feat: add config loader for .env and clientes.json"
```

---

### Task 3: Serviço/alíquota assembly module

**Goal:** Pure function that combines the fixed service data (from config), the selected client's type, and the per-invoice value into the data the wizard will submit — including automatic alíquota selection.

**Files:**
- Create: `src/servico.js`
- Test: `test/servico.test.js`

**Acceptance Criteria:**
- [ ] Nacional clients get `config.aliquotaNacional`; internacional clients get `config.aliquotaInternacional`.
- [ ] Invalid `valor` (non-number, zero, negative) throws a clear error.

**Verify:** `node --test test/servico.test.js` → all tests pass.

**Steps:**

- [ ] **Step 1: Write the failing tests**

```javascript
// test/servico.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { montarServico } = require('../src/servico');

const config = {
  servicoCodigo: '0000',
  servicoDescricao: 'Consultoria',
  aliquotaNacional: 2.5,
  aliquotaInternacional: 0,
};

test('usa aliquota nacional para cliente nacional', () => {
  const servico = montarServico({ config, cliente: { tipo: 'nacional' }, valor: 1000 });
  assert.equal(servico.aliquota, 2.5);
  assert.equal(servico.valor, 1000);
  assert.equal(servico.codigo, '0000');
  assert.equal(servico.descricao, 'Consultoria');
});

test('usa aliquota internacional para cliente internacional', () => {
  const servico = montarServico({ config, cliente: { tipo: 'internacional' }, valor: 1000 });
  assert.equal(servico.aliquota, 0);
});

test('rejeita valor zero', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: 0 }),
    /Valor inválido/
  );
});

test('rejeita valor negativo', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: -5 }),
    /Valor inválido/
  );
});

test('rejeita valor nao numerico', () => {
  assert.throws(
    () => montarServico({ config, cliente: { tipo: 'nacional' }, valor: NaN }),
    /Valor inválido/
  );
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/servico.test.js`
Expected: FAIL — `Cannot find module '../src/servico'`

- [ ] **Step 3: Write the implementation**

```javascript
// src/servico.js
function montarServico({ config, cliente, valor }) {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`Valor inválido: "${valor}". Informe um número maior que zero.`);
  }
  const aliquota = cliente.tipo === 'internacional'
    ? config.aliquotaInternacional
    : config.aliquotaNacional;

  return {
    codigo: config.servicoCodigo,
    descricao: config.servicoDescricao,
    valor,
    aliquota,
  };
}

module.exports = { montarServico };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/servico.test.js`
Expected: PASS — 5 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/servico.js test/servico.test.js
git commit -m "feat: add servico/aliquota assembly logic"
```

---

### Task 4: CLI argument parsing

**Goal:** Parse `--cliente` and `--valor` from `process.argv`, with clear usage errors, using Node's built-in `util.parseArgs` (no new dependency).

**Files:**
- Create: `src/args.js`
- Test: `test/args.test.js`

**Acceptance Criteria:**
- [ ] Missing `--cliente` or `--valor` throws a usage error.
- [ ] `--valor` accepts both `1500.00` and `1500,00` (comma as decimal separator, common in Brazilian input).
- [ ] Non-numeric or non-positive `--valor` throws a clear error.

**Verify:** `node --test test/args.test.js` → all tests pass.

**Steps:**

- [ ] **Step 1: Write the failing tests**

```javascript
// test/args.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCliArgs } = require('../src/args');

test('parseia cliente e valor com ponto decimal', () => {
  const result = parseCliArgs(['--cliente', 'acme', '--valor', '1500.00']);
  assert.equal(result.clienteId, 'acme');
  assert.equal(result.valor, 1500);
});

test('parseia valor com virgula decimal', () => {
  const result = parseCliArgs(['--cliente', 'acme', '--valor', '1500,50']);
  assert.equal(result.valor, 1500.5);
});

test('erro quando falta --cliente', () => {
  assert.throws(() => parseCliArgs(['--valor', '100']), /--cliente/);
});

test('erro quando falta --valor', () => {
  assert.throws(() => parseCliArgs(['--cliente', 'acme']), /--valor/);
});

test('erro quando --valor nao e numerico', () => {
  assert.throws(() => parseCliArgs(['--cliente', 'acme', '--valor', 'abc']), /--valor inválido/);
});

test('erro quando --valor e zero ou negativo', () => {
  assert.throws(() => parseCliArgs(['--cliente', 'acme', '--valor', '0']), /--valor inválido/);
  assert.throws(() => parseCliArgs(['--cliente', 'acme', '--valor', '-10']), /--valor inválido/);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/args.test.js`
Expected: FAIL — `Cannot find module '../src/args'`

- [ ] **Step 3: Write the implementation**

```javascript
// src/args.js
const { parseArgs } = require('node:util');

function parseCliArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      cliente: { type: 'string' },
      valor: { type: 'string' },
    },
  });

  if (!values.cliente) {
    throw new Error('Uso: node emitir.js --cliente <id> --valor <valor>\nFaltando: --cliente');
  }
  if (!values.valor) {
    throw new Error('Uso: node emitir.js --cliente <id> --valor <valor>\nFaltando: --valor');
  }

  const valorNormalizado = values.valor.replace(',', '.');
  const valor = Number(valorNormalizado);
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new Error(`--valor inválido: "${values.valor}". Use um número maior que zero, ex: 1500.00`);
  }

  return { clienteId: values.cliente, valor };
}

module.exports = { parseCliArgs };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/args.test.js`
Expected: PASS — 6 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/args.js test/args.test.js
git commit -m "feat: add CLI argument parsing for --cliente and --valor"
```

---

### Task 5: Auth module (login)

**Goal:** Playwright helper that logs into the portal with CPF/CNPJ + senha and throws a clear error on failure. No automated test (no sandbox exists) — verified manually against the live portal.

**Files:**
- Create: `src/auth.js`

**Acceptance Criteria:**
- [ ] `login(page, { login, senha })` fills `#Inscricao`/`#Senha`, submits, and resolves once the page navigates away from `/Login`.
- [ ] On bad credentials (still on `/Login` after 15s), it throws an error naming the likely cause.

**Verify:** Manual — see Step 3 below. No automated test exists for this module (requires live, authenticated access to a production government portal with no test/sandbox environment, as documented in the design spec's Testes section).

**Steps:**

- [ ] **Step 1: Write the implementation**

```javascript
// src/auth.js
const LOGIN_URL = 'https://www.nfse.gov.br/EmissorNacional/Login';

async function login(page, { login, senha }) {
  await page.goto(LOGIN_URL);
  await page.fill('#Inscricao', login);
  await page.fill('#Senha', senha);
  await page.click('button:has-text("Entrar")');
  try {
    await page.waitForURL((url) => !url.toString().includes('/Login'), { timeout: 15000 });
  } catch (err) {
    throw new Error(
      'Login falhou: a página continuou em /Login após 15s. Verifique NFSE_LOGIN e NFSE_SENHA no .env.'
    );
  }
}

module.exports = { login, LOGIN_URL };
```

- [ ] **Step 2: Manual smoke script**

```javascript
// scripts/smoke-login.js — throwaway script, not committed, delete after verifying
const { chromium } = require('playwright');
const { login } = require('../src/auth');

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newContext().then((c) => c.newPage());
  await login(page, { login: process.env.NFSE_LOGIN, senha: process.env.NFSE_SENHA });
  console.log('Login OK, URL:', page.url());
  await browser.close();
})();
```

- [ ] **Step 3: Run it with real credentials and confirm it logs in**

Run: `NFSE_LOGIN=<seu cpf/cnpj> NFSE_SENHA=<sua senha> node scripts/smoke-login.js`
Expected: prints `Login OK, URL: https://www.nfse.gov.br/EmissorNacional/...` (not `/Login`). Delete `scripts/smoke-login.js` after confirming.

- [ ] **Step 4: Commit**

```bash
git add src/auth.js
git commit -m "feat: add portal login via Playwright"
```

---

### Task 6: Wizard — Tomador step (investigate + implement)

**Goal:** Resolve the disabled-fields problem on the Tomador section of `/DPS/Pessoas` and implement `preencherTomador(page, cliente)`, handling both `nacional` and `internacional` client types.

**Files:**
- Create: `src/wizard.js`

**Acceptance Criteria:**
- [ ] For a `nacional` cliente, the function fills CPF/CNPJ, nome, and endereço nacional, then successfully clicks "Avançar" and lands on step 2 without a validation error banner appearing.
- [ ] For an `internacional` cliente, the function fills the endereço exterior fields instead, and also successfully advances.
- [ ] If any expected field is missing/disabled/not visible, the function throws an error naming the field — it does not silently skip it.

**Verify:** Manual, live, headed run (see Step 1). No automated test — same reasoning as Task 5.

**Steps:**

- [ ] **Step 1: Run the diagnostic script to test the "TipoEmitente change event" hypothesis**

This reuses the investigation pattern already validated during design (see the design spec's "Pontos em aberto" section). Requires a fresh manual login in a visible browser — ask the user to log in when the script prompts.

```javascript
// scripts/diagnose-tomador.js — throwaway script, not committed, delete after use
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newContext().then((c) => c.newPage());

  await page.goto('https://www.nfse.gov.br/EmissorNacional/Login?ReturnUrl=%2fEmissorNacional%2fDPS%2fPessoas');
  console.log('Aguardando login manual (ate 5 minutos)...');
  await page.waitForURL((u) => !u.toString().includes('/Login'), { timeout: 5 * 60 * 1000 });
  if (!page.url().includes('/DPS/Pessoas')) {
    await page.goto('https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas');
  }
  await page.waitForLoadState('networkidle');

  const before = await page.isEnabled('input[name="Tomador.LocalDomicilio"][value="1"]');
  console.log('Tomador.LocalDomicilio[value=1] habilitado ANTES do change:', before);

  // Hypothesis: clicking (not just checking) TipoEmitente fires the change
  // handler that enables the Tomador section.
  await page.click('input[name="TipoEmitente"][value="1"]');
  await page.waitForTimeout(500);

  const after = await page.isEnabled('input[name="Tomador.LocalDomicilio"][value="1"]');
  console.log('Tomador.LocalDomicilio[value=1] habilitado DEPOIS do click em TipoEmitente=1:', after);

  if (!after) {
    console.log('Hipotese errada. Inspecione manualmente: abra o DevTools nesta janela,');
    console.log('procure por um elemento clicavel (cabecalho de secao/accordion) perto de');
    console.log('"Tomador" que precise ser expandido, ou um evento JS diferente do change.');
    await page.pause(); // opens Playwright Inspector for manual DOM exploration
  } else {
    console.log('Hipotese confirmada — prossiga preenchendo os campos do Tomador normalmente.');
  }

  await browser.close();
})();
```

Run: `node scripts/diagnose-tomador.js`
Expected: prints whether the click-before-fill approach unblocks the field. If not, `page.pause()` opens the Playwright Inspector — use it to find the real trigger, then update Step 2's implementation accordingly before continuing.

- [ ] **Step 2: Write the implementation using whatever Step 1 confirmed**

Start from this version (encodes the primary hypothesis); adjust the enabling step if Step 1 found a different trigger:

```javascript
// src/wizard.js
const EMISSAO_COMPLETA_URL = 'https://www.nfse.gov.br/EmissorNacional/DPS/Pessoas';

function camposTomadorNacional(cliente) {
  return {
    '#Tomador_Inscricao': cliente.cpfCnpj,
    '#Tomador_Nome': cliente.nome,
    '#Tomador_EnderecoNacional_CEP': cliente.endereco.cep,
    '#Tomador_EnderecoNacional_Numero': cliente.endereco.numero,
    '#Tomador_EnderecoNacional_Complemento': cliente.endereco.complemento || '',
  };
}

function camposTomadorInternacional(cliente) {
  return {
    '#Tomador_Inscricao': cliente.cpfCnpj,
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

async function preencherCampo(page, seletor, valor) {
  const locator = page.locator(seletor);
  if ((await locator.count()) === 0) {
    throw new Error(`Campo do Tomador não encontrado no formulário: ${seletor}`);
  }
  await locator.fill(valor ?? '');
}

async function preencherTomador(page, cliente) {
  await page.goto(EMISSAO_COMPLETA_URL);
  await page.waitForLoadState('networkidle');

  // Dispara o handler de habilitação da seção do Tomador (ver diagnose-tomador.js).
  await page.click('input[name="TipoEmitente"][value="1"]');
  await page.waitForTimeout(500);

  const localDomicilioValue = cliente.tipo === 'internacional' ? '2' : '1';
  await page.check(`input[name="Tomador.LocalDomicilio"][value="${localDomicilioValue}"]`);
  await page.check('input[name="Tomador.NIFInformado"][value="0"]');

  const campos = cliente.tipo === 'internacional'
    ? camposTomadorInternacional(cliente)
    : camposTomadorNacional(cliente);

  for (const [seletor, valor] of Object.entries(campos)) {
    await preencherCampo(page, seletor, valor);
  }

  if (cliente.tipo === 'internacional') {
    await page.selectOption('#Tomador_EnderecoExterior_CodigoPais', { label: cliente.endereco.pais });
  } else {
    await page.waitForTimeout(1500); // aguarda autofill de municipio a partir do CEP
  }

  await page.click('button:has-text("Avançar")');
  await page.waitForLoadState('networkidle');

  const erroValidacao = page.locator('.field-validation-error:visible, .alert-danger:visible');
  if (await erroValidacao.count() > 0) {
    const mensagens = await erroValidacao.allTextContents();
    throw new Error(`Formulário do Tomador rejeitado pelo site: ${mensagens.join('; ')}`);
  }
}

module.exports = { preencherTomador, camposTomadorNacional, camposTomadorInternacional };
```

- [ ] **Step 3: Verify live with a real nacional client**

Run a short manual script (like `scripts/smoke-login.js` from Task 5, extended to call `preencherTomador` with a test client from `clientes.json`) in headed mode. Confirm the wizard advances to step 2 with no validation errors, then close the browser without submitting anything. Delete the throwaway script after.

- [ ] **Step 4: Delete throwaway diagnostic scripts and commit**

```bash
rm -f scripts/diagnose-tomador.js
git add src/wizard.js
git commit -m "feat: fill Tomador step of the Emissao completa wizard"
```

---

### Task 7: Wizard — Serviço step (investigate + implement)

**Goal:** Extend `src/wizard.js` with `preencherServico(page, servico)`, covering the value, service code/description, and alíquota fields on wizard step 2 (fields not yet mapped — this task's first step maps them).

**Files:**
- Modify: `src/wizard.js`

**Acceptance Criteria:**
- [ ] `preencherServico` fills valor, código de serviço, descrição, and alíquota, then advances to the next step (or the review step) without a validation error.
- [ ] Any field expected but not found throws a clear error, same pattern as Task 6.

**Verify:** Manual, live, headed run — same reasoning as Tasks 5 and 6.

**Steps:**

- [ ] **Step 1: Run a diagnostic dump of step 2's fields**

Reuse the same field-dumping pattern from design-time investigation: after `preencherTomador` (Task 6) successfully advances past step 1, dump every `input`/`select`/`textarea` on the resulting page:

```javascript
// scripts/diagnose-servico.js — throwaway script, not committed, delete after use
const { chromium } = require('playwright');
const { login } = require('../src/auth');
const { preencherTomador } = require('../src/wizard');

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newContext().then((c) => c.newPage());

  await login(page, { login: process.env.NFSE_LOGIN, senha: process.env.NFSE_SENHA });
  await preencherTomador(page, {
    tipo: 'nacional',
    cpfCnpj: '00000000000191',
    nome: 'TESTE INSPECAO - NAO EMITIR',
    endereco: { cep: '70040010', numero: '1' },
  });

  console.log('URL etapa 2:', page.url());
  const dump = await page.$$eval('input, select, textarea', (els) =>
    els.map((e) => ({
      tag: e.tagName,
      type: e.type || null,
      name: e.name || null,
      id: e.id || null,
      label: (e.closest('.form-group')?.querySelector('label')?.textContent || '').trim(),
    }))
  );
  console.log('CAMPOS etapa 2:', JSON.stringify(dump, null, 2));
  const botoes = await page.$$eval('button, a.btn', (els) => els.map((e) => e.textContent.trim()).filter(Boolean));
  console.log('BOTOES etapa 2:', JSON.stringify(botoes));

  await page.pause(); // explore manually in the Inspector if field purposes are unclear
  await browser.close();
})();
```

Run: `NFSE_LOGIN=<cpf/cnpj> NFSE_SENHA=<senha> node scripts/diagnose-servico.js`
Expected: a full field list for step 2, printed to the terminal. Use it to identify the exact selectors for valor, código de serviço, descrição, and alíquota.

- [ ] **Step 2: Implement `preencherServico` following the Task 6 pattern**

Using the field names discovered in Step 1, add a function to `src/wizard.js` with the same shape as `preencherTomador`: build a `seletor -> valor` map from the `servico` object, loop through it with the same `preencherCampo` helper (already defined in the file from Task 6), then click whatever "Avançar" or "Próximo" button step 2 has, and check for the same `.field-validation-error:visible, .alert-danger:visible` pattern before returning. Export it alongside the existing functions:

```javascript
// append to src/wizard.js, using the real selectors found in Step 1
async function preencherServico(page, servico) {
  const campos = {
    // '#<seletor-real-do-valor>': String(servico.valor),
    // '#<seletor-real-do-codigo>': servico.codigo,
    // '#<seletor-real-da-descricao>': servico.descricao,
    // '#<seletor-real-da-aliquota>': String(servico.aliquota),
  };

  for (const [seletor, valor] of Object.entries(campos)) {
    await preencherCampo(page, seletor, valor);
  }

  await page.click('button:has-text("Avançar")');
  await page.waitForLoadState('networkidle');

  const erroValidacao = page.locator('.field-validation-error:visible, .alert-danger:visible');
  if (await erroValidacao.count() > 0) {
    const mensagens = await erroValidacao.allTextContents();
    throw new Error(`Formulário de Serviço rejeitado pelo site: ${mensagens.join('; ')}`);
  }
}

module.exports = { preencherTomador, preencherServico, camposTomadorNacional, camposTomadorInternacional };
```

Replace the commented placeholder lines with the real selectors from Step 1's output before considering this task done — an empty `campos` map fails the acceptance criteria.

- [ ] **Step 3: Verify live**

Extend the Step 1 script (or write a new throwaway one) to call `preencherServico` after `preencherTomador` with a `servico` object built from `montarServico`. Confirm it advances past step 2 without validation errors, then close without submitting.

- [ ] **Step 4: Delete throwaway scripts and commit**

```bash
rm -f scripts/diagnose-servico.js
git add src/wizard.js
git commit -m "feat: fill Servico step of the Emissao completa wizard"
```

---

### Task 8: Review module (summary + confirmation prompt)

**Goal:** Format a human-readable summary of what's about to be emitted and prompt for explicit confirmation before any submission happens.

**Files:**
- Create: `src/review.js`
- Test: `test/review.test.js`

**Acceptance Criteria:**
- [ ] `formatarResumo` includes client name, CPF/CNPJ, tipo, valor (formatted as currency), alíquota, and service code/description.
- [ ] `confirmarEmissao` returns `true` only when the user types `s`/`S`, `false` for anything else (including empty input).

**Verify:** `node --test test/review.test.js` → all tests pass (only `formatarResumo` is unit tested; `confirmarEmissao` needs real stdin and is verified manually in Task 9's end-to-end run).

**Steps:**

- [ ] **Step 1: Write the failing test for `formatarResumo`**

```javascript
// test/review.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarResumo } = require('../src/review');

test('formatarResumo inclui todos os dados relevantes', () => {
  const resumo = formatarResumo({
    cliente: { nome: 'Acme Ltda', cpfCnpj: '00000000000191', tipo: 'nacional' },
    servico: { valor: 1500.5, aliquota: 2.5, codigo: '0000', descricao: 'Consultoria' },
  });
  assert.match(resumo, /Acme Ltda/);
  assert.match(resumo, /00000000000191/);
  assert.match(resumo, /nacional/);
  assert.match(resumo, /1500\.50/);
  assert.match(resumo, /2\.5%/);
  assert.match(resumo, /0000 - Consultoria/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/review.test.js`
Expected: FAIL — `Cannot find module '../src/review'`

- [ ] **Step 3: Write the implementation**

```javascript
// src/review.js
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

function formatarResumo({ cliente, servico }) {
  return [
    '--- Resumo da NFS-e a emitir ---',
    `Cliente: ${cliente.nome} (${cliente.cpfCnpj})`,
    `Tipo: ${cliente.tipo}`,
    `Valor: R$ ${servico.valor.toFixed(2)}`,
    `Alíquota: ${servico.aliquota}%`,
    `Serviço: ${servico.codigo} - ${servico.descricao}`,
    '---------------------------------',
  ].join('\n');
}

async function confirmarEmissao({ cliente, servico, screenshotPath }) {
  console.log(formatarResumo({ cliente, servico }));
  console.log(`Screenshot da revisão salvo em: ${screenshotPath}`);
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const resposta = await rl.question('Confirma a emissão? (s/N) ');
  rl.close();
  return resposta.trim().toLowerCase() === 's';
}

module.exports = { formatarResumo, confirmarEmissao };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/review.test.js`
Expected: PASS — 1 test passing.

- [ ] **Step 5: Commit**

```bash
git add src/review.js test/review.test.js
git commit -m "feat: add emission summary and confirmation prompt"
```

---

### Task 9: CLI orchestration (`emitir.js`)

**Goal:** Wire every module together into the actual entry point, with error handling that always leaves a debug screenshot on failure and never submits without confirmation.

**Files:**
- Create: `emitir.js`
- Create: `debug/` (empty dir, git-ignored, for failure screenshots)

**Acceptance Criteria:**
- [ ] Running with a nonexistent `--cliente` fails fast with a clear message, before any browser opens.
- [ ] Running with valid data opens the browser, fills both wizard steps, shows the summary + screenshot, and only submits after `s` is typed.
- [ ] Typing anything other than `s` at the confirmation prompt aborts without clicking the final submit button.
- [ ] Any exception during the run saves a screenshot to `debug/` and exits with code 1.

**Verify:** Manual end-to-end run against the live portal (see Step 3) — this is the first full run of the whole pipeline and doubles as final integration verification, consistent with the "Testes" section of the design spec (no sandbox exists; the confirmation step is the safety net).

**Steps:**

- [ ] **Step 1: Create the `debug/` directory**

Run: `mkdir -p debug && touch debug/.gitkeep`

- [ ] **Step 2: Write `emitir.js`**

```javascript
#!/usr/bin/env node
const path = require('node:path');
const { chromium } = require('playwright');
const { loadEnvConfig, loadClientes, getCliente } = require('./src/config');
const { montarServico } = require('./src/servico');
const { parseCliArgs } = require('./src/args');
const { login } = require('./src/auth');
const { preencherTomador, preencherServico } = require('./src/wizard');
const { confirmarEmissao } = require('./src/review');

async function main() {
  process.loadEnvFile(path.join(__dirname, '.env'));
  const config = loadEnvConfig(process.env);
  const clientes = loadClientes(path.join(__dirname, 'clientes.json'));

  const { clienteId, valor } = parseCliArgs(process.argv.slice(2));
  const cliente = getCliente(clientes, clienteId);
  const servico = montarServico({ config, cliente, valor });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await login(page, config);
    await preencherTomador(page, cliente);
    await preencherServico(page, servico);

    const screenshotPath = path.join(__dirname, 'debug', `revisao-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true });

    const confirmado = await confirmarEmissao({ cliente, servico, screenshotPath });
    if (!confirmado) {
      console.log('Emissão cancelada. Nada foi enviado.');
      return;
    }

    await page.click('button:has-text("Emitir")');
    await page.waitForLoadState('networkidle');
    console.log('NFS-e emitida. URL final:', page.url());
  } catch (err) {
    const debugPath = path.join(__dirname, 'debug', `erro-${Date.now()}.png`);
    await page.screenshot({ path: debugPath, fullPage: true }).catch(() => {});
    console.error(`Erro: ${err.message}`);
    console.error(`Screenshot salvo em: ${debugPath}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`Erro fatal: ${err.message}`);
  process.exitCode = 1;
});
```

Note: the final button text (`"Emitir"`) is carried over from the design spec's assumption and has not been observed live — confirm it during Step 3 and adjust the selector if the real wizard uses different text (e.g. "Transmitir", "Confirmar emissão").

- [ ] **Step 3: End-to-end verification with a real client and value**

1. Fill in a real `.env` (copy from `.env.example`) and a real `clientes.json` (copy from `clientes.example.json`) with one real client.
2. Run: `node emitir.js --cliente <id-real> --valor 1.00` (use the smallest plausible value for the first real test).
3. Confirm the browser logs in, fills both steps, and the terminal shows the summary + screenshot path.
4. Open the screenshot and check every field against what you intended.
5. Only if everything matches, type `s` to confirm. Otherwise type anything else and confirm the run aborts cleanly.
6. If the final button text doesn't match `"Emitir"`, update the selector in `emitir.js` and re-run from step 2.

- [ ] **Step 4: Commit**

```bash
git add emitir.js debug/.gitkeep
git commit -m "feat: wire up emitir.js CLI entry point"
```

---

### Task 10: README

**Goal:** Document setup and usage so the tool is usable without re-reading the design spec.

**Files:**
- Modify: `README.md`

**Acceptance Criteria:**
- [ ] Covers: prerequisites, `.env` setup, `clientes.json` setup, how to run, and what the confirmation step looks like.

**Verify:** Manual read-through — follow the README from a clean checkout and confirm nothing is missing.

**Steps:**

- [ ] **Step 1: Write `README.md`**

```markdown
# Emissor NFS-e Bot

CLI que emite NFS-e no [Emissor Nacional](https://www.nfse.gov.br/EmissorNacional) via Playwright,
preenchendo o fluxo "Emissão completa". Você só informa o cliente e o valor a cada nota — o resto
vem de configuração fixa.

## Setup

1. `npm install`
2. Copie `.env.example` para `.env` e preencha com seu login do portal e os dados fixos do serviço.
3. Copie `clientes.example.json` para `clientes.json` e cadastre seus clientes recorrentes.

Nenhum dos dois arquivos (`.env`, `clientes.json`) é versionado — ambos têm dados sensíveis.

## Uso

```
node emitir.js --cliente <id-do-cliente> --valor <valor>
```

Exemplo:

```
node emitir.js --cliente acme --valor 1500.00
```

O bot loga sozinho, preenche o formulário e, antes de emitir, mostra um resumo no terminal e o
caminho de um screenshot da tela de revisão. **Nada é emitido até você confirmar digitando `s`.**

## Erros

Qualquer falha (cliente não encontrado, sessão expirada, campo rejeitado pelo site) aborta sem
emitir nada e salva um screenshot em `debug/` para diagnóstico.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "docs: add setup and usage instructions"
```

---

## Plan self-review notes

- **Spec coverage:** every section of `2026-07-22-emissor-nfse-bot-design.md` maps to a task — stack/auth → Tasks 1, 5; dados/CLI → Tasks 2, 3, 4; fluxo de emissão/segurança → Tasks 6, 7, 8, 9; testes → addressed per-task via the "no sandbox, manual live verification" pattern; pontos em aberto (mapeamento de campos) → resolved as the first step of Tasks 6 and 7 instead of left open.
- **No blind guessing:** Tasks 6 and 7 are explicit about which selectors are confirmed (from live investigation) vs. hypothesized (Tomador enablement) vs. entirely unknown (Serviço step) — each unknown has a concrete script to run and a concrete acceptance check, not a vague instruction.
- **Type consistency:** `cliente` object shape (`cpfCnpj`, `nome`, `tipo`, `endereco`) and `servico` object shape (`codigo`, `descricao`, `valor`, `aliquota`) are defined once in Tasks 2/3 and reused with identical field names through Tasks 6–9.
