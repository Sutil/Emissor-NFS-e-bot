// Assinatura digital do XML da DPS no padrão XML-DSig exigido pela NFS-e:
//   - assinatura ENVELOPADA, referenciando o Id do elemento infDPS
//   - canonicalização C14N e digest SHA-256, assinatura RSA-SHA256
//   - <KeyInfo> com o certificado (X509Certificate)
//
// Confirme no manual oficial os algoritmos exigidos pela versão vigente do
// leiaute (historicamente SHA-1 em documentos fiscais antigos; o Padrão
// Nacional adota SHA-256).

import { SignedXml } from 'xml-crypto';

/**
 * Assina o XML da DPS referenciando o Id do infDPS.
 * @param {string} xml            XML da DPS (não assinado)
 * @param {string} idInfDps       valor do atributo Id do infDPS
 * @param {string} chavePrivadaPem
 * @param {string} certificadoPem
 * @returns {string} XML assinado
 */
export function assinarDps(xml, idInfDps, chavePrivadaPem, certificadoPem) {
  const sig = new SignedXml({
    privateKey: chavePrivadaPem,
    publicCert: certificadoPem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  });

  sig.addReference({
    xpath: `//*[local-name(.)='infDPS']`,
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    uri: `#${idInfDps}`,
  });

  // Inclui o certificado dentro de <KeyInfo><X509Data><X509Certificate>
  sig.keyInfoProvider = {
    getKeyInfo: () => {
      const corpo = certificadoPem
        .replace(/-----BEGIN CERTIFICATE-----/g, '')
        .replace(/-----END CERTIFICATE-----/g, '')
        .replace(/\s+/g, '');
      return `<X509Data><X509Certificate>${corpo}</X509Certificate></X509Data>`;
    },
  };

  // A assinatura deve ficar como último filho do elemento DPS (irmã de infDPS)
  sig.computeSignature(xml, {
    location: { reference: `//*[local-name(.)='infDPS']`, action: 'after' },
  });

  return sig.getSignedXml();
}
