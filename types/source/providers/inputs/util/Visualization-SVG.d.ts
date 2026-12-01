declare namespace _exports {
    export { PreparedSVG, RegionBinding };
}
declare namespace _exports {
    export { SVG_NAMESPACE };
    export { isScriptURL };
    export { sanitizeMarkupWithoutDOM };
    export { prepareSVG };
    export { fitNestedSVG };
    export { escapeXML };
}
export = _exports;
type PreparedSVG = {
    /**
     * - The sanitized, bound markup to place inside the drawing.
     */
    Markup: string;
    /**
     * - The viewBox of a root <svg>, if the markup had one.
     */
    ViewBox: import("./Visualization-Geometry.js").ViewBox | null;
    /**
     * - Why the markup could not be used, or null.
     */
    Error: string | null;
};
type RegionBinding = {
    /**
     * - Rolled-up state per data-region name.
     */
    Regions: Record<string, {
        Status: string;
        Active: boolean;
        Keys: Array<Record<string, any>>;
    }>;
    /**
     * - Key state per data-label name.
     */
    Labels: Record<string, Record<string, any>>;
    /**
     * - Mark bound regions as clickable (focusable, role=button).
     */
    Clickable?: boolean;
    /**
     * - The data-region name that is currently selected, if any.
     */
    Selected?: string;
};
declare const SVG_NAMESPACE: "http://www.w3.org/2000/svg";
/**
 * @typedef {Object} PreparedSVG
 * @property {string} Markup - The sanitized, bound markup to place inside the drawing.
 * @property {import('./Visualization-Geometry.js').ViewBox|null} ViewBox - The viewBox of a root <svg>, if the markup had one.
 * @property {string|null} Error - Why the markup could not be used, or null.
 */
/**
 * @typedef {Object} RegionBinding
 * @property {Record<string, { Status: string, Active: boolean, Keys: Array<Record<string, any>> }>} Regions - Rolled-up state per data-region name.
 * @property {Record<string, Record<string, any>>} Labels - Key state per data-label name.
 * @property {boolean} [Clickable] - Mark bound regions as clickable (focusable, role=button).
 * @property {string} [Selected] - The data-region name that is currently selected, if any.
 */
/**
 * @param {any} pValue - A URL-ish attribute value.
 * @returns {boolean} True when the value would execute script.
 */
declare function isScriptURL(pValue: any): boolean;
/**
 * The fallback when there is no DOMParser (server-side rendering without a DOM): strip the obvious
 * executable content with patterns. Region binding needs a DOM and is skipped.
 *
 * @param {string} pMarkup - The markup.
 * @returns {string} The stripped markup.
 */
declare function sanitizeMarkupWithoutDOM(pMarkup: string): string;
/**
 * Prepare SVG markup for a layer: parse, sanitize, bind regions and serialize.
 *
 * Markup may be a whole `<svg>` document (its viewBox is reported so the drawing can adopt it, and
 * it is nested as its own coordinate system) or a fragment of SVG elements (drawn directly in the
 * drawing's coordinate system).
 *
 * @param {string} pMarkup - The SVG markup.
 * @param {RegionBinding|null} pBinding - Region state to bind, or null to only sanitize.
 * @param {{ DOMParser?: any, XMLSerializer?: any }} [pDOM] - DOM constructors (defaults to the globals).
 * @returns {PreparedSVG} The prepared layer.
 */
declare function prepareSVG(pMarkup: string, pBinding: RegionBinding | null, pDOM?: {
    DOMParser?: any;
    XMLSerializer?: any;
}): PreparedSVG;
/**
 * Size a nested <svg> document so it fills the drawing: its own viewBox maps itself into the box.
 *
 * @param {string} pMarkup - Serialized root <svg> markup.
 * @param {import('./Visualization-Geometry.js').ViewBox} pBox - The box to fill, in the drawing's coordinates.
 * @returns {string} The markup with x, y, width and height set on the root element.
 */
declare function fitNestedSVG(pMarkup: string, pBox: import("./Visualization-Geometry.js").ViewBox): string;
/**
 * Escape text for use inside an XML/HTML attribute or text node.
 *
 * @param {any} pValue - The value.
 * @returns {string} The escaped string.
 */
declare function escapeXML(pValue: any): string;
//# sourceMappingURL=Visualization-SVG.d.ts.map