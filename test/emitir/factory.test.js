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
