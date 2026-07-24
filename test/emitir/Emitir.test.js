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
