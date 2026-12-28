declare module 'gifenc' {
  export function GIFEncoder(): { writeFrame(index: Uint8Array, w: number, h: number, o?: { palette?: number[][]; delay?: number; transparent?: boolean; transparentIndex?: number; repeat?: number }): void; finish(): void; bytes(): Uint8Array }
  export function quantize(rgba: Uint8ClampedArray, maxColors: number, o?: { format?: string }): number[][]
  export function applyPalette(rgba: Uint8ClampedArray, palette: number[][], format?: string): Uint8Array
}
declare namespace JSX { interface IntrinsicElements { webview: any } }
