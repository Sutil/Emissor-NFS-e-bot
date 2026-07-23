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
