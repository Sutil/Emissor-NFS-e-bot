const fs = require('node:fs');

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
  'CODIGO_COMPLEMENTAR_MUNICIPAL_NOME',
  'CODIGO_NBS_NOME',
  'CODIGO_INDOP_NOME',
  'CODIGO_INDOP_NOME_INTERNACIONAL',
  'CODIGO_SITUACAO_TRIBUTARIA_NOME',
  'CODIGO_SITUACAO_TRIBUTARIA_NOME_INTERNACIONAL',
  'CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME',
  'CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME_INTERNACIONAL',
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

const NUMERIC_ENV_VARS = [
  'PIS_ALIQUOTA',
  'COFINS_ALIQUOTA',
  'IRRF_PERCENTUAL',
  'CONTRIBUICOES_SOCIAIS_PERCENTUAL',
  'TRIBUTOS_APROX_FEDERAL',
  'TRIBUTOS_APROX_ESTADUAL',
  'TRIBUTOS_APROX_MUNICIPAL',
  'ALIQUOTA_INTERNACIONAL',
];

function loadEnvConfig(env = process.env) {
  const missing = REQUIRED_ENV_VARS.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Variáveis de ambiente faltando no .env: ${missing.join(', ')}`);
  }

  const numeros = {};
  for (const key of NUMERIC_ENV_VARS) {
    const valor = Number(env[key]);
    if (!Number.isFinite(valor)) {
      throw new Error(`${key} inválida: "${env[key]}"`);
    }
    numeros[key] = valor;
  }

  return {
    login: env.NFSE_LOGIN,
    senha: env.NFSE_SENHA,
    municipioPrestacaoBusca: env.MUNICIPIO_PRESTACAO_BUSCA,
    municipioPrestacaoNome: env.MUNICIPIO_PRESTACAO_NOME,
    codigoTributacaoBusca: env.CODIGO_TRIBUTACAO_BUSCA,
    codigoTributacaoNome: env.CODIGO_TRIBUTACAO_NOME,
    codigoTributacaoBuscaInternacional: env.CODIGO_TRIBUTACAO_BUSCA_INTERNACIONAL,
    codigoTributacaoNomeInternacional: env.CODIGO_TRIBUTACAO_NOME_INTERNACIONAL,
    codigoComplementarMunicipalBuscaInternacional: env.CODIGO_COMPLEMENTAR_MUNICIPAL_BUSCA_INTERNACIONAL,
    codigoComplementarMunicipalNomeInternacional: env.CODIGO_COMPLEMENTAR_MUNICIPAL_NOME_INTERNACIONAL,
    codigoComplementarMunicipalNome: env.CODIGO_COMPLEMENTAR_MUNICIPAL_NOME,
    codigoNbsNome: env.CODIGO_NBS_NOME,
    codigoIndOpNome: env.CODIGO_INDOP_NOME,
    codigoIndOpNomeInternacional: env.CODIGO_INDOP_NOME_INTERNACIONAL,
    codigoSituacaoTributariaNome: env.CODIGO_SITUACAO_TRIBUTARIA_NOME,
    codigoSituacaoTributariaNomeInternacional: env.CODIGO_SITUACAO_TRIBUTARIA_NOME_INTERNACIONAL,
    codigoClassificacaoTributariaNome: env.CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME,
    codigoClassificacaoTributariaNomeInternacional: env.CODIGO_CLASSIFICACAO_TRIBUTARIA_NOME_INTERNACIONAL,
    servicoDescricao: env.SERVICO_DESCRICAO,
    servicoDescricaoInternacional: env.SERVICO_DESCRICAO_INTERNACIONAL,
    pisAliquota: numeros.PIS_ALIQUOTA,
    cofinsAliquota: numeros.COFINS_ALIQUOTA,
    irrfPercentual: numeros.IRRF_PERCENTUAL,
    contribuicoesSociaisPercentual: numeros.CONTRIBUICOES_SOCIAIS_PERCENTUAL,
    tributosAproxFederal: numeros.TRIBUTOS_APROX_FEDERAL,
    tributosAproxEstadual: numeros.TRIBUTOS_APROX_ESTADUAL,
    tributosAproxMunicipal: numeros.TRIBUTOS_APROX_MUNICIPAL,
    aliquotaInternacional: numeros.ALIQUOTA_INTERNACIONAL,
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
    if (!['nacional', 'nacional_pf', 'internacional'].includes(cliente.tipo)) {
      throw new Error(`Cliente "${id}" tem tipo inválido: "${cliente.tipo}" (use "nacional", "nacional_pf" ou "internacional")`);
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
