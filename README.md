# Emissor NFS-e (Padrão Nacional) — via API oficial

Projeto para **emitir NFS-e do Padrão Nacional** de forma programática, pela
**API oficial do Sefin Nacional** — sem automação de navegador. O fluxo é:

```
nota (JSON)  →  monta a DPS (XML)  →  assina com o certificado A1  →  gzip+base64
            →  envia por mTLS à API  →  recebe a NFS-e (chave de acesso)
```

## Por que API, e não Playwright no portal?

Antes de escrever este projeto foi feito um teste de viabilidade de automatizar
o portal `https://www.nfse.gov.br/EmissorNacional/Notas/Emitidas` com Playwright.
Conclusões:

- O portal **exige login gov.br** (senha ou, para emitir, **certificado digital
  e‑CPF/e‑CNPJ**), tem proteção anti‑bot e muda de layout — automação de
  navegador ali é **frágil e arriscada** para um documento fiscal.
- A **API oficial** foi feita exatamente para emissão automatizada: você assina
  o XML e envia. É o caminho robusto, e é o que este projeto implementa.

## ⚠️ O que você PRECISA confirmar na documentação oficial

Este código foi construído sem acesso à internet ao ambiente da NFS-e. A lógica
técnica (montar/assinar/compactar/enviar) está pronta e testada, mas alguns
**contratos exatos da API** precisam ser conferidos no **Swagger oficial da
“API do Contribuinte” do Sefin Nacional** e no **Manual/XSD do leiaute**:

| O quê | Onde está no projeto | Ação |
|---|---|---|
| URLs base (produção / produção restrita) | `src/config.js`, `.env` | Confirmar hosts |
| Caminho base da API (`/sefinnacional`) e rotas (`/nfse`, `/danfse`) | `src/config.js`, `src/client.js` | Confirmar |
| Nome do campo do corpo (`dpsXmlGZipB64`) | `src/client.js` | Confirmar |
| Campos/domínios e **versão vigente** do leiaute da DPS | `src/dps.js`, `NFSE_VERSAO_LEIAUTE` | Validar contra o XSD |
| Algoritmos da assinatura (SHA‑256/C14N) | `src/assinar.js` | Confirmar no manual |

Tudo isso é **configurável por variável de ambiente** ou está isolado em um
arquivo, para você ajustar sem reescrever a lógica.

## Pré-requisitos

- **Node.js 20+**
- **Certificado digital A1** (arquivo `.pfx`/`.p12`) do e‑CNPJ/e‑CPF.
  Certificados **A3** (token/cartão) **não** são suportados aqui.
- Inscrição e credenciamento do emitente no Sistema Nacional NFS-e.

> **Este projeto roda na SUA máquina**, não em nuvem: a API usa **mTLS**
> (autenticação com certificado de cliente) e o certificado nunca deve sair do
> seu computador.

## Instalação

```bash
npm install
cp .env.example .env      # edite com o caminho/senha do seu certificado
```

Preencha o `.env`:

```env
NFSE_AMBIENTE=producao-restrita        # comece SEMPRE pelo ambiente de testes
NFSE_CERT_PATH=./meu-certificado.pfx
NFSE_CERT_SENHA=sua-senha
```

## Uso

**1. Monte o XML sem enviar (recomendado primeiro):**

```bash
node src/emitir.js notas/exemplo.json --dry-run
```

Isso gera o XML da DPS em `saida/` para você **validar contra o XSD oficial**.

**2. Emita em produção restrita (testes):**

```bash
node src/emitir.js notas/minha-nota.json
```

Saída em caso de sucesso: a **chave de acesso** da NFS-e e os arquivos
(DPS assinada, resposta da API) salvos em `saida/`.

**3. Consulte uma NFS-e pela chave:**

```bash
node src/consultar.js <chave-de-acesso-50-digitos>
```

**4. Só quando tudo estiver validado**, troque para produção real no `.env`:

```env
NFSE_AMBIENTE=producao
```

## A “nota” (arquivo JSON)

Veja `notas/exemplo.json`. Campos principais:

- `serie`, `numero` (nDPS — **sequencial por série**), `competencia`
- `prestador` — CNPJ/CPF, inscrição municipal, endereço (com `codMunicipio` IBGE),
  regime tributário. Pode ficar em um `emitente.json` compartilhado (carregado
  automaticamente quando a nota não traz `prestador`).
- `tomador` — dados do cliente
- `servico` — `codTributacaoNacional`, `descricao`, município de prestação
- `valores` — `valorServico`, `aliquotaISSQN`, `issRetido`, etc.

> Valores monetários em reais com ponto decimal. Códigos de município = **IBGE
> (7 dígitos)**. O código de tributação nacional segue a tabela do Padrão Nacional.

## Estrutura

```
src/
  config.js       carrega .env e resolve o ambiente/endpoints
  certificado.js  lê o .pfx (A1) e extrai chave+certificado
  dps.js          monta o XML da DPS a partir da nota
  assinar.js      assinatura XML-DSig (SHA-256) com o certificado
  client.js       gzip+base64 e POST por mTLS à API
  emitir.js       CLI: nota -> DPS -> assina -> envia -> salva
  consultar.js    CLI: consulta NFS-e por chave de acesso
notas/exemplo.json
.env.example
```

## Segurança

- `.env`, `*.pfx`, `emitente.json` e suas notas reais **não são versionados**
  (ver `.gitignore`). **Nunca** comite certificado ou senha.
- A verificação TLS **nunca** deve ser desativada.

## Situação atual / próximos passos

- ✅ Geração da DPS, assinatura ICP-Brasil (SHA-256) e compactação — testados.
- ⏳ Confirmar endpoints/campos no Swagger oficial e validar o XML contra o XSD.
- ⏳ (Opcional) tratar eventos como **cancelamento** e decodificar o
  `nfseXmlGZipB64`/DANFSe retornados.
