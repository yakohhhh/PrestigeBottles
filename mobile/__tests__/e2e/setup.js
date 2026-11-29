/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Réseau de React Native reproduit sous Node : un fichier ajouté au FormData
 * par son URI ({ uri, name, type }) est lu sur le disque et envoyé en
 * multipart, comme le fait le téléphone.
 */
const fs = require('fs');
const { fileURLToPath } = require('url');

const NodeFormData = globalThis.FormData;
const nodeFetch = globalThis.fetch;

class NativeFormData {
  constructor() {
    this.parts = [];
  }
  append(name, value) {
    this.parts.push([name, value]);
  }
}

globalThis.FormData = NativeFormData;
globalThis.fetch = (input, init = {}) => {
  if (init.body instanceof NativeFormData) {
    const form = new NodeFormData();
    for (const [name, value] of init.body.parts) {
      if (value && typeof value === 'object' && 'uri' in value) {
        const bytes = fs.readFileSync(value.uri.startsWith('file://') ? fileURLToPath(value.uri) : value.uri);
        form.append(name, new Blob([bytes], { type: value.type }), value.name);
      } else {
        form.append(name, String(value));
      }
    }
    return nodeFetch(input, { ...init, body: form });
  }
  return nodeFetch(input, init);
};
