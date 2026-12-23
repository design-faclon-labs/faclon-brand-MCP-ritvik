export type ProductLogo = { id: string; name: string; aliases?: string[]; file: string; art: string };
export type ProductLogos = { summary: string; items: ProductLogo[]; rules: string[] };
/** The product with this id, name or alias. */
export function findProduct(products: ProductLogo[] | undefined, name: string | undefined): ProductLogo | undefined;
/** Products named in a title such as "Forge & Foundry"; empty when any part is something else. */
export function productsIn(products: ProductLogo[] | undefined, title: string | undefined): ProductLogo[];
/** SVG content at x, y, size × size, to place inside another SVG. */
export function productMark(p: ProductLogo, x: number, y: number, size: number): string;
/** Standalone SVG. */
export function productSvg(p: ProductLogo, size?: number, style?: string): string;
export type TechnologyLogo = ProductLogo & { source: string };
export type TechnologyLogos = { summary: string; items: TechnologyLogo[]; rules: string[] };
