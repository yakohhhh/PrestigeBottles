/**
 * Moteurs qui calculent la 3D sur le processeur, faute de carte graphique :
 * SwiftShader (Chrome), llvmpipe et softpipe (Mesa), Microsoft Basic Render (Windows).
 */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|basic render|software/i;

export function isSoftwareRenderer(renderer: string): boolean {
  return SOFTWARE_RENDERER.test(renderer);
}

/**
 * Vrai si la bouteille 3D peut s'afficher sans figer la page. Un rendu logiciel
 * bloque le fil principal pendant plusieurs secondes sur une machine modeste :
 * on garde alors la silhouette, comme sans WebGL (#374).
 */
export function canRender3d(): boolean {
  try {
    const canvas = document.createElement("canvas");
    // Refus demandé au navigateur lui-même ; Chrome sans carte graphique ne le
    // signale pas toujours, d'où la lecture du nom du moteur ensuite.
    const options = { failIfMajorPerformanceCaveat: true };
    const gl = (canvas.getContext("webgl2", options) ?? canvas.getContext("webgl", options)) as WebGLRenderingContext | null;
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !isSoftwareRenderer(renderer);
  } catch {
    return false;
  }
}
