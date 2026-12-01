declare namespace _exports {
    export { ViewBox, ViewPoint, ValueResolver, VisualizationScale };
}
declare namespace _exports {
    export { DEFAULT_VIEWBOX };
    export { toNumber };
    export { parseViewBox };
    export { formatViewBox };
    export { roundCoordinate };
    export { createScale };
    export { roundValues };
    export { roundToTotal };
    export { clientToViewBox };
    export { niceStep };
    export { tickValues };
    export { formatPoints };
    export { centroid };
}
export = _exports;
type ViewBox = {
    /**
     * - Minimum x of the drawing's coordinate system.
     */
    X: number;
    /**
     * - Minimum y of the drawing's coordinate system.
     */
    Y: number;
    /**
     * - Width of the drawing's coordinate system.
     */
    Width: number;
    /**
     * - Height of the drawing's coordinate system.
     */
    Height: number;
};
type ViewPoint = {
    /**
     * - The x coordinate in viewBox units.
     */
    X: number;
    /**
     * - The y coordinate in viewBox units.
     */
    Y: number;
};
type ValueResolver = (pSource: any) => any;
type VisualizationScale = {
    /**
     * - 'Linear', 'Ternary' or 'Identity'.
     */
    Type: string;
    /**
     * - How many data values one point takes (2 for Linear, 3 for Ternary).
     */
    Dimensions: number;
    /**
     * - Map data values to a viewBox point; null when the values cannot be placed.
     */
    forward: (arg0: Array<number>) => (ViewPoint | null);
    /**
     * - Map a viewBox point back to data values.
     */
    inverse: (arg0: number, arg1: number) => Array<number>;
    /**
     * - Linear only: the resolved { X: { Domain, Range }, Y: { Domain, Range } }.
     */
    Axes?: any;
    /**
     * - Ternary only: what the three values sum to.
     */
    Total?: number;
};
declare namespace DEFAULT_VIEWBOX {
    let X: number;
    let Y: number;
    let Width: number;
    let Height: number;
}
/**
 * Coerce a value into a finite number.
 *
 * @param {any} pValue - The value.
 * @returns {number|null} The number, or null for anything that is not a finite number (including '').
 */
declare function toNumber(pValue: any): number | null;
/**
 * Parse a viewBox given as a string ("0 0 1000 600"), an array ([0, 0, 1000, 600]) or an object
 * ({ X, Y, Width, Height }).
 *
 * @param {any} pViewBox - The viewBox description.
 * @returns {ViewBox} The parsed viewBox; the default 1000x600 when the input is unusable.
 */
declare function parseViewBox(pViewBox: any): ViewBox;
/**
 * @param {ViewBox} pViewBox - A parsed viewBox.
 * @returns {string} The viewBox attribute value.
 */
declare function formatViewBox(pViewBox: ViewBox): string;
/**
 * Round a coordinate for output, so markup stays short and stable between renders.
 *
 * @param {number} pValue - The coordinate.
 * @returns {number} The coordinate rounded to two decimals.
 */
declare function roundCoordinate(pValue: number): number;
/**
 * Build a scale from its configuration.
 *
 * @param {Record<string, any>} pConfig - The scale configuration; its Type picks the kind (default Linear).
 * @param {ValueResolver} [fResolve] - Resolves addresses used in the configuration.
 * @returns {VisualizationScale|null} The scale, or null when the configuration is unusable.
 */
declare function createScale(pConfig: Record<string, any>, fResolve?: ValueResolver): VisualizationScale | null;
/**
 * Round each value to a number of decimals. Negative decimals round to tens, hundreds, ...
 *
 * @param {Array<number>} pValues - The values.
 * @param {number} pDecimals - Decimal places (-1 rounds to the nearest 10).
 * @returns {Array<number>} The rounded values.
 */
declare function roundValues(pValues: Array<number>, pDecimals: number): Array<number>;
/**
 * Round values so the rounded values still add up to the given total (largest remainder method).
 * Rounding 33.4 / 33.3 / 33.3 independently gives 33 / 33 / 33, which no longer describes a whole;
 * this gives 34 / 33 / 33.
 *
 * @param {Array<number>} pValues - Values that sum (approximately) to pTotal.
 * @param {number} pDecimals - Decimal places to keep.
 * @param {number} pTotal - The sum to preserve.
 * @returns {Array<number>} The rounded values.
 */
declare function roundToTotal(pValues: Array<number>, pDecimals: number, pTotal: number): Array<number>;
/**
 * Convert a pointer position in client (CSS pixel) coordinates to the drawing's viewBox
 * coordinates, honouring preserveAspectRatio the way the browser lays the drawing out.
 *
 * @param {{ left: number, top: number, width: number, height: number }} pRect - The svg element's client rectangle.
 * @param {ViewBox} pViewBox - The svg's viewBox.
 * @param {number} pClientX - Pointer x in client coordinates.
 * @param {number} pClientY - Pointer y in client coordinates.
 * @param {string} [pPreserveAspectRatio] - The svg's preserveAspectRatio (default 'xMidYMid meet').
 * @returns {ViewPoint|null} The viewBox point, or null when the element has no size.
 */
declare function clientToViewBox(pRect: {
    left: number;
    top: number;
    width: number;
    height: number;
}, pViewBox: ViewBox, pClientX: number, pClientY: number, pPreserveAspectRatio?: string): ViewPoint | null;
/**
 * Pick a readable step for roughly pCount intervals across a span (1, 2, 2.5 or 5 times a power of ten).
 *
 * @param {number} pSpan - The size of the interval to divide.
 * @param {number} pCount - The approximate number of steps wanted.
 * @returns {number} The step.
 */
declare function niceStep(pSpan: number, pCount: number): number;
/**
 * Generate tick values for one axis of a linear scale: either the explicit Values, or every Step
 * across the Domain, or about Count nicely-spaced steps.
 *
 * @param {Array<number>} pDomain - The axis domain [start, end].
 * @param {Record<string, any>} pConfig - { Values } or { Step } or { Count } (default Count 5).
 * @returns {Array<number>} The tick values, inside the domain, in ascending order.
 */
declare function tickValues(pDomain: Array<number>, pConfig: Record<string, any>): Array<number>;
/**
 * @param {Array<ViewPoint>} pPoints - Polygon or polyline vertices.
 * @returns {string} The SVG points attribute ("x,y x,y ...").
 */
declare function formatPoints(pPoints: Array<ViewPoint>): string;
/**
 * The vertex average of a set of points (a good enough label anchor for the convex shapes these
 * drawings use).
 *
 * @param {Array<ViewPoint>} pPoints - Vertices.
 * @returns {ViewPoint|null} The average point, or null for no points.
 */
declare function centroid(pPoints: Array<ViewPoint>): ViewPoint | null;
//# sourceMappingURL=Visualization-Geometry.d.ts.map