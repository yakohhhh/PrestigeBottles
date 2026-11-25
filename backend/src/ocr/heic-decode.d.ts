/** Types minimaux de `heic-decode` (libheif en WebAssembly), qui n'en publie pas. */
declare module 'heic-decode' {
  interface DecodedHeic {
    width: number;
    height: number;
    /** Pixels RGBA, 4 octets par pixel. */
    data: Uint8ClampedArray;
  }
  interface HeicImage {
    width: number;
    height: number;
    decode(): Promise<DecodedHeic>;
  }
  type HeicImages = HeicImage[] & { dispose(): void };
  function decode(input: { buffer: Uint8Array }): Promise<DecodedHeic>;
  namespace decode {
    function all(input: { buffer: Uint8Array }): Promise<HeicImages>;
  }
  export = decode;
}
