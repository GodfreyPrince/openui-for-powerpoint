declare module "roughjs/bundled/rough.esm.js" {
  interface RoughPathInfo {
    d: string;
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
  }
  interface RoughOptions {
    stroke?: string;
    strokeWidth?: number;
    fill?: string;
    fillStyle?: string;
    roughness?: number;
    bowing?: number;
    fillWeight?: number;
    hachureGap?: number;
    seed?: number;
  }
  interface RoughDrawable {
    shape: string;
  }
  interface RoughGenerator {
    rectangle(x: number, y: number, width: number, height: number, options?: RoughOptions): RoughDrawable;
    line(x1: number, y1: number, x2: number, y2: number, options?: RoughOptions): RoughDrawable;
    ellipse(x: number, y: number, width: number, height: number, options?: RoughOptions): RoughDrawable;
    toPaths(drawable: RoughDrawable): RoughPathInfo[];
  }
  const rough: {
    generator(): RoughGenerator;
  };
  export default rough;
}
