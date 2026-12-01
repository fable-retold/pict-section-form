export = PictInputVisualization;
/**
 * @typedef {Object} VisualizationInstance
 * @property {string} Key - The instance key: the input hash, or "hash#row" in a record set.
 * @property {{ GroupIndex: number, RowIndex: number }|null} Row - The record set row, or null.
 * @property {string} SlotSelector - The selector of the element the drawing renders into.
 * @property {string} Hash - The input hash.
 * @property {Object} Input - The input descriptor.
 * @property {Object} View - The form section view that owns the input.
 * @property {any} Value - The last marshaled value of the input.
 * @property {string|null} LastMarkup - The markup last written to the slot.
 * @property {Object|null} LastContext - Scales, geometry and configuration from the last render.
 * @property {string|null} ActiveKey - The region key whose bound input has focus.
 * @property {Object|null} Drag - The drag in progress: { Geometry, Index, PointerId, Moved, ClientX, ClientY }.
 * @property {number} SuppressClickUntil - Swallow a click that arrives before this time (the tail of a drag).
 * @property {any} PendingFrame - A scheduled drag repaint.
 * @property {Object|null} Refocus - A drag handle to give focus back to after the next render.
 * @property {string|null} FocusKey - The region key whose editor has focus.
 * @property {any} PendingCommit - A scheduled commit after an editor change.
 */
/**
 * The Visualization input provider.
 */
declare class PictInputVisualization extends libPictSectionInputExtension {
    /** @type {Record<string, VisualizationInstance>} */
    instances: Record<string, VisualizationInstance>;
    /** @type {Record<string, string>} */
    _registeredAuthorTemplates: Record<string, string>;
    _focusTrackingInstalled: boolean;
    /**
     * @param {string} pRawHTMLID - The RawHTMLID of the input.
     * @returns {string} The selector of the element the drawing renders into.
     */
    getContentDisplayHTMLID(pRawHTMLID: string): string;
    /**
     * @returns {string} The browser address of this provider, for inline handlers.
     */
    getBrowserAddress(): string;
    /**
     * @param {Object} pView - The form view.
     * @returns {Object} The object form addresses resolve against.
     */
    _getDataRoot(pView: any): any;
    /**
     * Where a drawing's addresses resolve: the form, or (in a record set) the row it is drawn for;
     * either one optionally under the configured Root.
     *
     * @typedef {Object} VisualizationScope
     * @property {boolean} IsVisualizationScope - Marks a scope (as opposed to a bare view).
     * @property {Object|null} View - The form view.
     * @property {Object|null} Row - The row record, for a drawing in a record set.
     * @property {string} Prefix - The configured Root, prefixed to every form-relative address.
     */
    /**
     * @param {Object} pView - The form view.
     * @param {Object} pInput - The input descriptor.
     * @param {Object|null} pRow - The row record, or null outside record sets.
     * @returns {VisualizationScope} The scope.
     */
    buildScope(pView: any, pInput: any, pRow: any | null): {
        /**
         * - Marks a scope (as opposed to a bare view).
         */
        IsVisualizationScope: boolean;
        /**
         * - The form view.
         */
        View: any | null;
        /**
         * - The row record, for a drawing in a record set.
         */
        Row: any | null;
        /**
         * - The configured Root, prefixed to every form-relative address.
         */
        Prefix: string;
    };
    /**
     * @param {VisualizationInstance} pInstance - The instance.
     * @returns {VisualizationScope} The instance's scope, with its row record looked up afresh (rows move).
     */
    scopeForInstance(pInstance: VisualizationInstance): {
        /**
         * - Marks a scope (as opposed to a bare view).
         */
        IsVisualizationScope: boolean;
        /**
         * - The form view.
         */
        View: any | null;
        /**
         * - The row record, for a drawing in a record set.
         */
        Row: any | null;
        /**
         * - The configured Root, prefixed to every form-relative address.
         */
        Prefix: string;
    };
    /**
     * @param {any} pScopeOrView - A scope, or a bare form view (treated as a form-level scope).
     * @returns {VisualizationScope} A scope.
     */
    _asScope(pScopeOrView: any): {
        /**
         * - Marks a scope (as opposed to a bare view).
         */
        IsVisualizationScope: boolean;
        /**
         * - The form view.
         */
        View: any | null;
        /**
         * - The row record, for a drawing in a record set.
         */
        Row: any | null;
        /**
         * - The configured Root, prefixed to every form-relative address.
         */
        Prefix: string;
    };
    /**
     * @param {any} pScopeOrView - A scope or view.
     * @returns {Object} The object a scope's addresses are relative to (the row or the form, under Root).
     */
    getScopeData(pScopeOrView: any): any;
    /**
     * Read a value. Anything that is not a string is a literal and comes back as is. Addresses starting
     * with `AppData.` are absolute. With an item (a row of a Geometry `From` list) the address is relative
     * to it. Otherwise it is relative to the scope: the row (in a record set) or the form, under Root;
     * at form level it may also be a descriptor hash.
     *
     * @param {any} pScopeOrView - A scope, or a bare form view.
     * @param {any} pAddress - The address (or a literal).
     * @param {Object} [pBase] - An item for relative addresses.
     * @returns {any} The value.
     */
    resolveValue(pScopeOrView: any, pAddress: any, pBase?: any): any;
    /**
     * Write a value, with the same addressing rules as resolveValue.
     *
     * @param {any} pScopeOrView - A scope, or a bare form view.
     * @param {string} pAddress - The address.
     * @param {any} pValue - The value.
     * @param {Object} [pBase] - An item for relative addresses.
     * @returns {boolean} True when written.
     */
    writeValue(pScopeOrView: any, pAddress: string, pValue: any, pBase?: any): boolean;
    /**
     * Truthiness for visibility flags written by solvers: 0, '0', '', 'false', false, null,
     * undefined, an empty array and an empty object are all false.
     *
     * @param {any} pValue - The value.
     * @returns {boolean} The flag.
     */
    isTruthy(pValue: any): boolean;
    /**
     * The effective configuration: the descriptor's Visualization block with the active variant
     * (if any) laid over it. A variant replaces top-level properties wholesale, except Scales,
     * Geometry, Templates and Regions, which merge one level deep.
     *
     * @param {Object} pView - The form view.
     * @param {Object} pInput - The input descriptor.
     * @returns {Record<string, any>} The configuration.
     */
    getConfiguration(pView: any, pInput: any): Record<string, any>;
    /**
     * Register the author's named sub-templates (for {~TS:~} inside layers) once each.
     *
     * @param {Record<string, any>} pConfiguration - The configuration.
     */
    registerAuthorTemplates(pConfiguration: Record<string, any>): void;
    /**
     * @param {VisualizationInstance} pInstance - The instance.
     * @param {Record<string, any>} pConfiguration - The configuration.
     * @returns {string} 'interactive', 'static' or 'print': the strictest of the slot's
     *   data-pict-viz-mode (set by the form theme's template) and the configured Mode.
     */
    resolveMode(pInstance: VisualizationInstance, pConfiguration: Record<string, any>): string;
    /**
     * Build every configured scale.
     *
     * @param {Object} pView - The form view.
     * @param {Record<string, any>} pConfiguration - The configuration.
     * @param {Array<string>} pErrors - Collects configuration problems.
     * @returns {Record<string, import('./util/Visualization-Geometry.js').VisualizationScale>} Scales by hash.
     */
    buildScales(pView: any, pConfiguration: Record<string, any>, pErrors: Array<string>): Record<string, import("./util/Visualization-Geometry.js").VisualizationScale>;
    /**
     * Map a list of coordinate sources (literals or addresses) through a scale.
     *
     * @param {Object} pView - The form view.
     * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
     * @param {Array<any>} pSources - One source per scale dimension.
     * @param {Object} [pBase] - Base object for relative addresses.
     * @returns {{ Values: Array<number|null>, Point: import('./util/Visualization-Geometry.js').ViewPoint|null }} The values and the mapped point.
     */
    mapSources(pView: any, pScale: import("./util/Visualization-Geometry.js").VisualizationScale, pSources: Array<any>, pBase?: any): {
        Values: Array<number | null>;
        Point: import("./util/Visualization-Geometry.js").ViewPoint | null;
    };
    /**
     * Map data values (not addresses) through a scale.
     *
     * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
     * @param {Array<any>} pValues - One value per scale dimension.
     * @returns {import('./util/Visualization-Geometry.js').ViewPoint|null} The mapped point.
     */
    mapValues(pScale: import("./util/Visualization-Geometry.js").VisualizationScale, pValues: Array<any>): import("./util/Visualization-Geometry.js").ViewPoint | null;
    /**
     * Turn a vertex (an array in scale order, or an object read through VertexFields) into the
     * scale's coordinate values. Vertices are data, so their values are never read as addresses.
     *
     * @param {any} pVertex - The vertex.
     * @param {Array<string>} [pVertexFields] - Field names for object vertices.
     * @returns {Array<any>|null} The values, or null.
     */
    _vertexSources(pVertex: any, pVertexFields?: Array<string>): Array<any> | null;
    /**
     * Build one geometry entry for one source row (or for the form itself).
     *
     * @param {Object} pView - The form view.
     * @param {string} pHash - The geometry hash.
     * @param {Record<string, any>} pSpecification - The geometry configuration.
     * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - Its scale.
     * @param {Object|null} pItem - The source row, for From lists.
     * @param {number} pIndex - The row index.
     * @param {Record<string, any>} pViz - The shared Viz record.
     * @returns {Record<string, any>} The geometry entry.
     */
    buildGeometryEntry(pView: any, pHash: string, pSpecification: Record<string, any>, pScale: import("./util/Visualization-Geometry.js").VisualizationScale, pItem: any | null, pIndex: number, pViz: Record<string, any>): Record<string, any>;
    /**
     * Tick marks along one axis of a Linear scale.
     *
     * @param {Record<string, any>} pSpecification - { Scale, Ticks: { Axis, Count|Step|Values, Decimals, Prefix, Suffix } }.
     * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
     * @param {Record<string, any>} pViz - The shared Viz record.
     * @returns {Array<Record<string, any>>} One entry per tick: { Value, Label, X, Y, Index }.
     */
    buildTicks(pSpecification: Record<string, any>, pScale: import("./util/Visualization-Geometry.js").VisualizationScale, pViz: Record<string, any>): Array<Record<string, any>>;
    /**
     * Build every configured geometry entry.
     *
     * @param {Object} pView - The form view.
     * @param {Record<string, any>} pConfiguration - The configuration.
     * @param {Record<string, any>} pScales - Scales by hash.
     * @param {Record<string, any>} pViz - The shared Viz record.
     * @param {Array<string>} pErrors - Collects configuration problems.
     * @returns {{ Geometry: Record<string, any>, Sources: Record<string, Array<any>> }} Entries by hash, and the source rows of From lists.
     */
    buildGeometry(pView: any, pConfiguration: Record<string, any>, pScales: Record<string, any>, pViz: Record<string, any>, pErrors: Array<string>): {
        Geometry: Record<string, any>;
        Sources: Record<string, Array<any>>;
    };
    /**
     * @param {VisualizationInstance|Object} pInstanceOrInput - An instance (or, for a form-level drawing, its input descriptor).
     * @returns {any} The slot element, or null when it is not in the DOM.
     */
    _getSlotElement(pInstanceOrInput: VisualizationInstance | any): any;
    /**
     * @param {Record<string, any>} pEntry - A layer or panel configuration.
     * @param {Object} pView - The form view.
     * @returns {boolean} True when its VisibleWhen / HiddenWhen flags allow it.
     */
    isEntryVisible(pEntry: Record<string, any>, pView: any): boolean;
    /**
     * @param {Record<string, any>} pEntry - A layer or panel configuration.
     * @param {string} pMode - The render mode.
     * @returns {string|null} Extra classes for the entry's media, or null to leave the entry out.
     */
    mediaClasses(pEntry: Record<string, any>, pMode: string): string | null;
    /**
     * @param {Record<string, any>} pEntry - A layer or panel configuration.
     * @param {string} pMediaClasses - Its media classes.
     * @param {string} pKind - 'layer' or 'panel'.
     * @returns {string} The class suffix for the wrapper element.
     */
    _entryClasses(pEntry: Record<string, any>, pMediaClasses: string, pKind: string): string;
    /**
     * Read a configured CSS length: a bare number is pixels; a string must be a plain length so it can
     * be placed in a style attribute safely.
     *
     * @param {any} pValue - The configured value.
     * @returns {string|null} The CSS length, or null when there is none or it is not a plain length.
     */
    normalizeLength(pValue: any): string | null;
    /**
     * The drawing's size: it fills its form cell and takes its height from the viewBox's aspect ratio.
     * Height caps the height and narrows the box to match, so a tall drawing in a wide cell sits at its
     * natural proportions (centred) instead of being letterboxed. MinWidth stops a wide drawing (and its
     * text, which is in viewBox units) shrinking past readability; the field scrolls sideways instead.
     * PrintHeight replaces Height on paper (to fit a drawing and its table on one page).
     *
     * @param {Record<string, any>} pConfiguration - The configuration.
     * @param {import('./util/Visualization-Geometry.js').ViewBox} pViewBox - The drawing's viewBox.
     * @returns {string} A style attribute (with its leading space), or ''.
     */
    buildSizeStyle(pConfiguration: Record<string, any>, pViewBox: import("./util/Visualization-Geometry.js").ViewBox): string;
    /**
     * Render an author template (inline Template, or a registered TemplateHash) against the record.
     *
     * @param {Record<string, any>} pEntry - The layer or panel configuration.
     * @param {Record<string, any>} pRecord - The template record.
     * @returns {string} The rendered markup.
     */
    renderAuthorTemplate(pEntry: Record<string, any>, pRecord: Record<string, any>): string;
    /**
     * Build everything one render needs: configuration, region state, prepared basis layers, scales,
     * geometry and the record author templates render against.
     *
     * @param {VisualizationInstance} pInstance - The instance.
     * @returns {Record<string, any>} The render context.
     */
    buildRenderContext(pInstance: VisualizationInstance): Record<string, any>;
    /**
     * Render one layer's content.
     *
     * @param {Record<string, any>} pLayer - The layer configuration.
     * @param {number} pIndex - Its position in Layers.
     * @param {Record<string, any>} pContext - The render context.
     * @param {Object} pView - The form view.
     * @returns {string} The layer's inner markup.
     */
    renderLayerContent(pLayer: Record<string, any>, pIndex: number, pContext: Record<string, any>, pView: any): string;
    /**
     * Compose the drawing's markup from a render context.
     *
     * @param {Record<string, any>} pContext - The render context.
     * @param {Object} pView - The form view.
     * @returns {string} The markup for the slot.
     */
    composeMarkup(pContext: Record<string, any>, pView: any): string;
    /**
     * The editor panels for Regions.Editor: an input per bound key of the active configuration, and a
     * table of values, limits and results. Interactive drawings show the inputs on screen and print the
     * table; static and print drawings show only the table.
     *
     * @param {Record<string, any>} pContext - The render context.
     * @returns {Array<Record<string, any>>} Panel records (none when there is no editor).
     */
    buildEditorPanels(pContext: Record<string, any>): Array<Record<string, any>>;
    /**
     * Render (or repaint) an instance into its slot. Skips the DOM write when nothing changed.
     *
     * @param {VisualizationInstance} pInstance - The instance.
     * @returns {boolean} True when the slot was written.
     */
    renderInstance(pInstance: VisualizationInstance): boolean;
    /**
     * The instance key: the input hash, or "hash#row" for a drawing in a record set row.
     *
     * @param {Object} pInput - The input descriptor.
     * @param {number|null} [pRowIndex] - The row.
     * @returns {string} The key.
     */
    getInstanceKey(pInput: any, pRowIndex?: number | null): string;
    /**
     * @param {Object} pView - The form view.
     * @param {Object} pInput - The input descriptor.
     * @param {any} pValue - The input value.
     * @param {Object} [pGroup] - The group, for a drawing in a record set row.
     * @param {number|null} [pRowIndex] - The row, for a drawing in a record set row.
     * @returns {VisualizationInstance} The (possibly new) instance for the input.
     */
    _trackInstance(pView: any, pInput: any, pValue: any, pGroup?: any, pRowIndex?: number | null): VisualizationInstance;
    /**
     * After the drawing wrote values: run the solvers and remarshal every section, exactly as a
     * typed change does, so dependent overlays, read-only fields and other drawings update.
     *
     * @param {VisualizationInstance} pInstance - The instance that wrote.
     */
    commitChanges(pInstance: VisualizationInstance): void;
    /**
     * Set the input's own value (what a click on a selectable element or region writes).
     *
     * @param {string} pInputHash - The input hash.
     * @param {any} pValue - The value.
     * @returns {boolean} True when written.
     */
    selectValue(pInputHash: string, pValue: any): boolean;
    /**
     * Write a viewBox point back through a Point geometry's scale into the addresses it reads.
     * Literal coordinates stay put, which is how a geometry is constrained to one axis.
     *
     * @param {string} pInputHash - The input hash.
     * @param {string} pGeometryHash - The Point geometry to move.
     * @param {number|null} pIndex - The row, for a geometry with a From list.
     * @param {import('./util/Visualization-Geometry.js').ViewPoint} pPoint - The point in viewBox units.
     * @returns {boolean} True when anything was written.
     */
    assignFromViewPoint(pInputHash: string, pGeometryHash: string, pIndex: number | null, pPoint: import("./util/Visualization-Geometry.js").ViewPoint): boolean;
    /**
     * @param {Record<string, any>} pConfiguration - The configuration.
     * @returns {string|null} The Point geometry a click on the drawing places, if any.
     */
    _getPickGeometryHash(pConfiguration: Record<string, any>): string | null;
    /**
     * @param {VisualizationInstance} pInstance - The instance.
     * @param {number} pClientX - Pointer x.
     * @param {number} pClientY - Pointer y.
     * @returns {import('./util/Visualization-Geometry.js').ViewPoint|null} The pointer in viewBox units.
     */
    clientPointToViewBox(pInstance: VisualizationInstance, pClientX: number, pClientY: number): import("./util/Visualization-Geometry.js").ViewPoint | null;
    /**
     * @param {VisualizationInstance} pInstance - The instance.
     * @returns {boolean} True when the drawing accepts input.
     */
    _isInteractive(pInstance: VisualizationInstance): boolean;
    /**
     * Pointer down on an element marked data-pict-viz-drag starts dragging that geometry.
     *
     * @param {any} pEvent - The pointer event.
     * @param {string} pInputHash - The input hash.
     * @returns {boolean} True when a drag started.
     */
    onPointerDown(pEvent: any, pInputHash: string): boolean;
    /**
     * @param {any} pEvent - The pointer event.
     * @param {string} pInputHash - The input hash.
     */
    onPointerMove(pEvent: any, pInputHash: string): void;
    /**
     * @param {any} pEvent - The pointer event.
     * @param {string} pInputHash - The input hash.
     */
    onPointerUp(pEvent: any, pInputHash: string): void;
    /**
     * A click selects (data-pict-viz-select), activates a region (data-region), or places the Pick
     * geometry at the pointer.
     *
     * @param {any} pEvent - The click event.
     * @param {string} pInputHash - The input hash.
     * @returns {boolean} True when the click did something.
     */
    onClick(pEvent: any, pInputHash: string): boolean;
    /**
     * Activate whatever selectable element or bound region contains the target.
     *
     * @param {VisualizationInstance} pInstance - The instance.
     * @param {any} pTarget - The event target.
     * @returns {boolean} True when something was activated.
     */
    activateTarget(pInstance: VisualizationInstance, pTarget: any): boolean;
    /**
     * A bound region was clicked: focus the form input that edits it (which highlights it), or
     * select it when Regions.Select is on.
     *
     * @param {string} pInputHash - The input hash.
     * @param {string} pRegion - The data-region name.
     * @returns {boolean} True when something happened.
     */
    activateRegion(pInputHash: string, pRegion: string): boolean;
    /**
     * Keyboard: Enter or Space activates a focused selectable element or region; arrow keys nudge a
     * focused drag handle (Shift for a bigger step).
     *
     * @param {any} pEvent - The keyboard event.
     * @param {string} pInputHash - The input hash.
     * @returns {boolean} True when the key was handled.
     */
    onKeyDown(pEvent: any, pInputHash: string): boolean;
    /**
     * Give focus back to the handle a keyboard nudge moved (the render replaced the element).
     *
     * @param {VisualizationInstance} pInstance - The instance.
     */
    _restoreHandleFocus(pInstance: VisualizationInstance): void;
    /**
     * The region summary of a Visualization input, evaluated against the current form data without
     * drawing anything: what the `visualizationregions("InputHash")` solver function returns, so a
     * solver can store a verdict whose limits live in the drawing's (often data-loaded) configuration.
     *
     * @param {string} pInputHash - The Visualization input's hash.
     * @returns {import('./util/Visualization-Regions.js').RegionSummary|null} The summary, or null when the input is unknown.
     */
    getRegionSummary(pInputHash: string, pRowRecord: any): import("./util/Visualization-Regions.js").RegionSummary | null;
    /**
     * Find an input descriptor by hash: a form field, or a column of a tabular / record set group.
     *
     * @param {string} pInputHash - The descriptor hash.
     * @returns {{ View: Object, Input: Object, Group: Object|null }|null} Where it was found.
     */
    findInputDescriptor(pInputHash: string): {
        View: any;
        Input: any;
        Group: any | null;
    } | null;
    /**
     * Mark a key active (or none) without a repaint, so the editor that has focus keeps it.
     *
     * @param {string} pInputHash - The input hash.
     * @param {string|null} pKey - The focused key, or null when focus left.
     */
    focusKey(pInputHash: string, pKey: string | null): void;
    /**
     * Focus the editor input for a key.
     *
     * @param {VisualizationInstance} pInstance - The instance.
     * @param {string|null} pKey - The key.
     * @returns {boolean} True when an editor took focus.
     */
    focusEditor(pInstance: VisualizationInstance, pKey: string | null): boolean;
    /**
     * An editor changed: write the value to the key's address, then commit on the next tick, after
     * the browser has moved focus (a Tab lands on the next editor before the repaint, and the repaint
     * gives it focus back).
     *
     * @param {string} pInputHash - The input hash.
     * @param {string} pKey - The key.
     * @param {any} pRawValue - The editor's value.
     * @returns {boolean} True when written.
     */
    editKey(pInputHash: string, pKey: string, pRawValue: any): boolean;
    /**
     * After a repaint replaced the focused editor, give focus back to the editor for the same key.
     *
     * @param {VisualizationInstance} pInstance - The instance.
     * @param {string|null} pFocusKey - The key whose editor had focus before the repaint.
     */
    _restoreEditorFocus(pInstance: VisualizationInstance, pFocusKey: string | null): void;
    /**
     * Find the DOM element of a form input by its descriptor hash, in any section (or, for a drawing
     * in a record set row, the field of that row).
     *
     * @param {string} pInputHash - The descriptor hash.
     * @param {VisualizationInstance} [pInstance] - The drawing asking.
     * @returns {any} The element, or null.
     */
    findInputElement(pInputHash: string, pInstance?: VisualizationInstance): any;
    /**
     * Highlight the region of whichever bound form input has focus.
     *
     * Focus lands in inputs this provider does not render, so there is no element of ours to put an
     * inline onfocus on; a single document-level focusin/focusout listener is the only way to see it.
     */
    _installFocusTracking(): void;
    /**
     * @param {any} pTarget - The newly focused element, or null when focus left.
     */
    onDocumentFocusChange(pTarget: any): void;
}
declare namespace PictInputVisualization {
    export { _DefaultProviderConfiguration as default_configuration, PROVIDER_HASH, libGeometry as Geometry, libRegions as Regions, libSVG as SVG, VisualizationInstance };
}
import libPictSectionInputExtension = require("../Pict-Provider-InputExtension.js");
/** @type {Record<string, any>} */
declare const _DefaultProviderConfiguration: Record<string, any>;
declare const PROVIDER_HASH: "Pict-Input-Visualization";
import libGeometry = require("./util/Visualization-Geometry.js");
import libRegions = require("./util/Visualization-Regions.js");
import libSVG = require("./util/Visualization-SVG.js");
type VisualizationInstance = {
    /**
     * - The instance key: the input hash, or "hash#row" in a record set.
     */
    Key: string;
    /**
     * - The record set row, or null.
     */
    Row: {
        GroupIndex: number;
        RowIndex: number;
    } | null;
    /**
     * - The selector of the element the drawing renders into.
     */
    SlotSelector: string;
    /**
     * - The input hash.
     */
    Hash: string;
    /**
     * - The input descriptor.
     */
    Input: any;
    /**
     * - The form section view that owns the input.
     */
    View: any;
    /**
     * - The last marshaled value of the input.
     */
    Value: any;
    /**
     * - The markup last written to the slot.
     */
    LastMarkup: string | null;
    /**
     * - Scales, geometry and configuration from the last render.
     */
    LastContext: any | null;
    /**
     * - The region key whose bound input has focus.
     */
    ActiveKey: string | null;
    /**
     * - The drag in progress: { Geometry, Index, PointerId, Moved, ClientX, ClientY }.
     */
    Drag: any | null;
    /**
     * - Swallow a click that arrives before this time (the tail of a drag).
     */
    SuppressClickUntil: number;
    /**
     * - A scheduled drag repaint.
     */
    PendingFrame: any;
    /**
     * - A drag handle to give focus back to after the next render.
     */
    Refocus: any | null;
    /**
     * - The region key whose editor has focus.
     */
    FocusKey: string | null;
    /**
     * - A scheduled commit after an editor change.
     */
    PendingCommit: any;
};
//# sourceMappingURL=Pict-Provider-Input-Visualization.d.ts.map