// fontkit 3 ships without type definitions. This declares only the part we
// use: reading a font file. What comes back is checked against ShapingFont
// in core/layout/fontMeasure.ts where it is used.
declare module "fontkit" {
  export function create(buffer: Uint8Array): unknown;
}
