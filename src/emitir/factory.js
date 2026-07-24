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
