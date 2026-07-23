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
