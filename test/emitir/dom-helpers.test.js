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
