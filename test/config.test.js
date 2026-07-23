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

test('loadEnvConfig throws for non-numeric aliquota nacional', () => {
  const env = {
    NFSE_LOGIN: '123', NFSE_SENHA: 'x', SERVICO_CODIGO: '0000',
    SERVICO_DESCRICAO: 'x', ALIQUOTA_NACIONAL: 'abc', ALIQUOTA_INTERNACIONAL: '0',
  };
  assert.throws(() => loadEnvConfig(env), /ALIQUOTA_NACIONAL inválida/);
});

test('loadEnvConfig throws for non-numeric aliquota internacional', () => {
  const env = {
    NFSE_LOGIN: '123', NFSE_SENHA: 'x', SERVICO_CODIGO: '0000',
    SERVICO_DESCRICAO: 'x', ALIQUOTA_NACIONAL: '2', ALIQUOTA_INTERNACIONAL: 'xyz',
  };
  assert.throws(() => loadEnvConfig(env), /ALIQUOTA_INTERNACIONAL inválida/);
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

test('loadClientes throws for missing nome', () => {
  const file = writeTempJson(JSON.stringify({
    acme: { cpfCnpj: '123', tipo: 'nacional' },
  }));
  assert.throws(() => loadClientes(file), /está sem cpfCnpj ou nome/);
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
