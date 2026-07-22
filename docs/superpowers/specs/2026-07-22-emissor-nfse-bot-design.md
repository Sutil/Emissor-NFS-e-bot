# Emissor NFS-e Bot — Design

## Objetivo

CLI local que automatiza a emissão de NFS-e no Emissor Nacional
(`https://www.nfse.gov.br/EmissorNacional`) via Playwright, preenchendo o
fluxo "Emissão completa" (`/EmissorNacional/DPS/Pessoas`). O usuário informa
apenas o cliente e o valor a cada execução; todo o resto (credenciais, dados
do serviço, alíquotas) fica configurado previamente.

## Fora de escopo

- Consulta, download ou cancelamento de notas já emitidas.
- Emissão via certificado digital ou gov.br (login é sempre CPF/CNPJ + senha
  do próprio portal).
- Interface web/gráfica — é uma ferramenta de linha de comando.
- Emissão em lote/múltiplas notas em uma única execução.

## Stack

- **Node.js + Playwright**. Validado nesta máquina: Chromium/Firefox/WebKit já
  em cache local, navegação ao portal funciona, tela de login não tem
  CAPTCHA — login automatizado com usuário/senha é viável.

## Fluxo de dados

1. Usuário roda `node emitir.js --cliente <id> --valor <valor>`.
2. O bot valida que `<id>` existe em `clientes.json` e que `<valor>` é um
   número válido, antes de abrir qualquer navegador.
3. Carrega credenciais e dados fixos de serviço do `.env`.
4. Abre o navegador (Playwright), loga no portal com CPF/CNPJ + senha do
   `.env`.
5. Navega até "Emissão completa" (`/EmissorNacional/DPS/Pessoas`).
6. Preenche a etapa do Tomador (cliente) com os dados vindos de
   `clientes.json` (CPF/CNPJ, nome, endereço, tipo nacional/internacional).
   Dados do Prestador (emitente) já vêm pré-preenchidos pela conta — o bot
   não mexe neles.
7. Avança para a etapa de Serviço/Tributação e preenche: valor (do CLI),
   código/descrição do serviço (do `.env`), e a alíquota — escolhida
   automaticamente conforme o `tipo` (`nacional`/`internacional`) do
   cliente selecionado.
8. Chega na tela de revisão do próprio wizard do site. O bot tira um
   screenshot e imprime no terminal um resumo (cliente, CPF/CNPJ, valor,
   alíquota usada).
9. Pede confirmação interativa (`s/N`) no terminal antes de prosseguir.
10. Se confirmado, clica no botão final de emissão, aguarda a confirmação do
    site e imprime número da nota gerada + link para download do DANFS-e.
    Se não confirmado, encerra sem submeter nada.

## Componentes

```
Emissor-NFS-e-bot/
  package.json
  .env.example
  clientes.example.json
  .gitignore              (.env, clientes.json, screenshots de debug)
  src/
    cli.js                 - parse de argumentos (--cliente, --valor) e orquestração
    config.js               - carrega e valida .env e clientes.json
    auth.js                  - login no portal (Playwright)
    wizard.js                 - preenche as etapas do fluxo "Emissão completa"
    review.js                  - screenshot + resumo no terminal + prompt de confirmação
  README.md
```

Cada módulo tem uma responsabilidade única: `auth.js` só sabe logar,
`wizard.js` só sabe preencher etapas do formulário a partir de um objeto de
dados já validado, `review.js` só sabe mostrar e confirmar. `cli.js` é o
único lugar que conhece a ordem completa do fluxo.

## Modelo de dados

**`clientes.json`** (fora do git — contém CPF/CNPJ de terceiros):

```json
{
  "acme": {
    "cpfCnpj": "00000000000191",
    "nome": "Acme Ltda",
    "tipo": "nacional",
    "endereco": { "cep": "70040010", "numero": "1", "complemento": "" }
  }
}
```

Para clientes `internacional`, a estrutura de endereço muda (campos de
endereço no exterior em vez de CEP/município nacional) — a ser confirmado
durante a implementação, já que o formulário tem seções condicionais
diferentes para tomador nacional vs. exterior.

**`.env`** (fora do git):

```
NFSE_LOGIN=<CPF ou CNPJ do prestador>
NFSE_SENHA=<senha do portal>
SERVICO_CODIGO=<código do serviço prestado>
SERVICO_DESCRICAO=<descrição do serviço>
ALIQUOTA_NACIONAL=<alíquota para tomador nacional>
ALIQUOTA_INTERNACIONAL=<alíquota para tomador internacional>
```

## Tratamento de erros

Em qualquer um destes casos, o bot aborta com mensagem clara e **não**
submete a nota:

- `--cliente` não existe em `clientes.json`.
- `--valor` ausente ou não numérico.
- Falha de login (credenciais inválidas, portal fora do ar).
- Sessão expira no meio do fluxo.
- O site mostra erro de validação em algum campo da etapa preenchida.
- A estrutura da página não bate com o esperado (ex: o site mudou o
  formulário) — o bot não tenta adivinhar ou seguir preenchendo às cegas.

Em caso de abort após já ter aberto o navegador, um screenshot do estado no
momento da falha é salvo localmente (pasta ignorada pelo git) para facilitar
o diagnóstico.

## Segurança

- `.env` e `clientes.json` nunca são commitados (`.gitignore`).
- Nenhuma nota é emitida sem confirmação explícita do usuário no terminal.
- O bot roda com um contexto de navegador isolado (não usa o perfil real do
  Chrome/Safari do usuário).

## Testes

Não há ambiente de sandbox do Emissor Nacional — todo teste real acontece
contra produção. Por isso:

- O passo de confirmação (screenshot + resumo antes de emitir) funciona
  como "dry run" padrão: dá para preencher o formulário inteiro e abortar
  antes do envio final em qualquer execução, sem precisar de um modo
  especial.
- A primeira emissão real deve ser feita com atenção redobrada, conferindo
  o resumo e o screenshot antes de confirmar.

## Pontos em aberto (implementação)

- Mapear com precisão os campos da etapa de Serviço/Tributação (valor,
  código de serviço, alíquota) — a primeira tentativa de preenchimento
  automatizado esbarrou em um campo condicional (visibilidade depende de
  um radio button selecionado antes) que precisa de investigação mais
  cuidadosa em modo visível.
- Confirmar a estrutura exata de endereço para tomador `internacional`
  (campos diferentes de `nacional`, vistos no formulário mas não
  totalmente mapeados).
