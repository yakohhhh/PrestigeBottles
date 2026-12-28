import { afterEach, describe, expect, it, vi } from "vitest";
import { canRender3d, isSoftwareRenderer } from "@/components/landing/scene/webgl-support";

function stubRenderer(renderer: string | null) {
  const gl = renderer === null ? null : {
    RENDERER: 1,
    getExtension: (name: string) => (name === "WEBGL_debug_renderer_info" ? { UNMASKED_RENDERER_WEBGL: 2 } : null),
    getParameter: (id: number) => (id === 2 ? renderer : "WebKit WebGL"),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(gl as never);
}

afterEach(() => vi.restoreAllMocks());

describe("bouteille 3D de la landing (#374)", () => {
  it.each([
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
  ])("rendu logiciel : silhouette à la place (%s)", (renderer) => {
    expect(isSoftwareRenderer(renderer)).toBe(true);
    stubRenderer(renderer);
    expect(canRender3d()).toBe(false);
  });

  it.each([
    "ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro, Unspecified Version)",
    "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)",
    "Adreno (TM) 640",
    "Mali-G78",
  ])("carte graphique : 3D affichée (%s)", (renderer) => {
    stubRenderer(renderer);
    expect(canRender3d()).toBe(true);
  });

  it("WebGL absent ou refusé par le navigateur : silhouette", () => {
    stubRenderer(null);
    expect(canRender3d()).toBe(false);
  });
});
