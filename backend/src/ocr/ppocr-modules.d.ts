/** `@gutenye/ocr-models` ne publie pas de types : chemins des modèles livrés avec le paquet. */
declare module '@gutenye/ocr-models/node' {
  const models: { detectionPath: string; recognitionPath: string; dictionaryPath: string };
  export default models;
}
