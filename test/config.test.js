const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnvConfig, loadClientes, getCliente } = require('../src/config');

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
    CODIGO_COMPLEMENTAR_MUNICIPAL_NOME: '01.04.01.001',
    CODIGO_NBS_NOME: '115011000 - Serviços de consultoria em tecnologia da informação (TI)',
    CODIGO_INDOP_NOME: '100301 - Demais serviços, em operações onerosas - Local do domicílio principal do adquirente residente',
    CODIGO_INDOP_NOME_INTERNACIONAL: '100302 - Demais serviços, em operações onerosas - Local do domicílio principal do destinatário residente',
    CODIGO_SITUACAO_TRIBUTARIA_NOME: '000 - Tributação integral',
    CODIGO_SITUACAO_TRIBUTARIA_NOME_INTERNACIONAL: '410 - Imunidade e não incidência',
    CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME: '000001 - Situações tributadas integralmente pelo IBS e CBS.',
    CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME_INTERNACIONAL: '410027 - Exportação de serviço ou de bem imaterial',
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

test('loadEnvConfig returns parsed config when all vars present', () => {
  const config = loadEnvConfig(validEnv());
  assert.equal(config.login, '123');
  assert.equal(config.senha, 'segredo');
  assert.equal(config.municipioPrestacaoBusca, 'Maring');
  assert.equal(config.municipioPrestacaoNome, 'Maringá/PR');
  assert.equal(config.codigoTributacaoBusca, '01.03.01');
  assert.equal(config.codigoTributacaoNome, '01.03.01 - Processamento de dados');
  assert.equal(config.servicoDescricao, 'Referente ao mês de {MES} de {ANO}.');
  assert.equal(config.pisAliquota, 0.65);
  assert.equal(config.cofinsAliquota, 3.0);
  assert.equal(config.irrfPercentual, 1.5);
  assert.equal(config.contribuicoesSociaisPercentual, 4.65);
  assert.equal(config.tributosAproxFederal, 11.33);
  assert.equal(config.tributosAproxEstadual, 0);
  assert.equal(config.tributosAproxMunicipal, 3.0);
  assert.equal(config.aliquotaInternacional, 0);
});

test('loadEnvConfig throws listing missing vars', () => {
  assert.throws(
    () => loadEnvConfig({ NFSE_LOGIN: '123' }),
    /NFSE_SENHA.*MUNICIPIO_PRESTACAO_BUSCA.*MUNICIPIO_PRESTACAO_NOME.*CODIGO_TRIBUTACAO_BUSCA.*CODIGO_TRIBUTACAO_NOME.*CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL.*CODIGO_TRIBUTACAO_NOME_INTERNACIONAL.*CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL.*CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL.*CODIGO_COMPLEMENTAR_MUNICIPAL_NOME.*CODIGO_NBS_NOME.*CODIGO_INDOP_NOME.*CODIGO_INDOP_NOME_INTERNACIONAL.*CODIGO_SITUACAO_TRIBUTARIA_NOME.*CODIGO_SITUACAO_TRIBUTARIA_NOME_INTERNACIONAL.*CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME.*CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME_INTERNACIONAL.*SERVICO_DESCRICAO.*SERVICO_DESCRICAO_INTERNACIONAL.*PIS_ALIQUOTA.*COFINS_ALIQUOTA.*IRRF_PERCENTUAL.*CONTRIBUICOES_SOCIAIS_PERCENTUAL.*TRIBUTOS_APROX_FEDERAL.*TRIBUTOS_APROX_ESTADUAL.*TRIBUTOS_APROX_MUNICIPAL.*ALIQUOTA_INTERNACIONAL/s
  );
});

test('loadEnvConfig throws for non-numeric pis aliquota', () => {
  assert.throws(() => loadEnvConfig(validEnv({ PIS_ALIQUOTA: 'abc' })), /PIS_ALIQUOTA inválida/);
});

test('loadEnvConfig throws for non-numeric cofins aliquota', () => {
  assert.throws(() => loadEnvConfig(validEnv({ COFINS_ALIQUOTA: 'abc' })), /COFINS_ALIQUOTA inválida/);
});

test('loadEnvConfig throws for non-numeric irrf/contribuicoes percentuais', () => {
  assert.throws(() => loadEnvConfig(validEnv({ IRRF_PERCENTUAL: 'abc' })), /IRRF_PERCENTUAL inválida/);
  assert.throws(() => loadEnvConfig(validEnv({ CONTRIBUICOES_SOCIAIS_PERCENTUAL: 'abc' })), /CONTRIBUICOES_SOCIAIS_PERCENTUAL inválida/);
});

test('loadEnvConfig throws for non-numeric tributos aproximados', () => {
  assert.throws(() => loadEnvConfig(validEnv({ TRIBUTOS_APROX_FEDERAL: 'abc' })), /TRIBUTOS_APROX_FEDERAL inválida/);
  assert.throws(() => loadEnvConfig(validEnv({ TRIBUTOS_APROX_ESTADUAL: 'abc' })), /TRIBUTOS_APROX_ESTADUAL inválida/);
  assert.throws(() => loadEnvConfig(validEnv({ TRIBUTOS_APROX_MUNICIPAL: 'abc' })), /TRIBUTOS_APROX_MUNICIPAL inválida/);
});

test('loadEnvConfig throws for non-numeric aliquota internacional', () => {
  assert.throws(() => loadEnvConfig(validEnv({ ALIQUOTA_INTERNACIONAL: 'xyz' })), /ALIQUOTA_INTERNACIONAL inválida/);
});

function writeTempJson(content) {
  const file = path.join(os.tmpdir(), `clientes-test-${Date.now()}-${Math.random()}.json`);
  fs.writeFileSync(file, content);
  return file;
}

test('loadClientes parses a valid file', () => {
  const file = writeTempJson(JSON.stringify({
    acme: { cpfCnpj: '123', nome: 'Acme', tipo: 'nacional' },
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

test('loadClientes aceita tipo nacional_pf', () => {
  const file = writeTempJson(JSON.stringify({
    fulano: { cpfCnpj: '123.456.789-00', nome: 'Fulano de Tal', tipo: 'nacional_pf' },
  }));
  const clientes = loadClientes(file);
  assert.equal(clientes.fulano.tipo, 'nacional_pf');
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
