// Classe base da hierarquia de emissao de NFS-e. Cada subtipo de cliente
// (nacional PJ, nacional PF, internacional) estende Emitir diretamente -
// hierarquia plana, sem uma subclasse estender a outra. O comportamento
// realmente compartilhado entre subclasses (ex: nacional PJ e PF preenchem
// o Tomador do mesmo jeito) vive em funcoes livres importadas de
// fluxos-compartilhados.js, nao em metodos herdados.
class Emitir {
  constructor({ config, cliente, servico }) {
    this.config = config;
    this.cliente = cliente;
    this.servico = servico;
  }

  async preencherTomador(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherTomador`);
  }

  async preencherServico(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherServico`);
  }

  async preencherTributacao(_page) {
    throw new Error(`${this.constructor.name} não implementa preencherTributacao`);
  }
}

module.exports = { Emitir };
