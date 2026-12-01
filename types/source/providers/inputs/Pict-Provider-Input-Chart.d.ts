export = CustomInputHandler;
/**
 * CustomInputHandler class.
 *
 * @class
 * @extends libPictSectionInputExtension
 * @memberof providers.inputs
 */
declare class CustomInputHandler extends libPictSectionInputExtension {
    /** @type {import('pict')} */
    pict: import("pict");
    /** @type {import('pict')} */
    fable: import("pict");
    defaultCoreParsingConfiguration: any;
    defaultLabelParsingConfiguration: any;
    defaultDataParsingConfiguration: any;
    currentChartObjects: {};
    currentChartDataObjects: {};
    currentChartLegendState: {};
    currentChartThemeColors: {};
    /**
     * Classify a dataset's line style for its legend swatch, so a reading, a
     * dashed control limit and an unconnected marker series are told apart at a
     * glance. Chart.js's own legend draws every entry as the same block.
     *
     * @param {Object} pDataset - The Chart.js dataset.
     * @return {string} A swatch modifier class.
     */
    _legendSwatchClass(pDataset: any): string;
    /**
     * Group the datasets for the legend. A dataset declares its group with
     * `LegendGroup` on the solver entry (carried onto the dataset as
     * `pictLegendGroup`); anything that does not is "Data". Group ORDER follows
     * first appearance, so configuration controls it rather than sort order.
     *
     * @param {Object} pChart - The Chart.js instance.
     * @return {Array<{Key: string, Items: Array<{Index: number, Dataset: Object}>}>}
     */
    _legendGroups(pChart: any): Array<{
        Key: string;
        Items: Array<{
            Index: number;
            Dataset: any;
        }>;
    }>;
    /**
     * Build (or rebuild) the grouped HTML legend beside a chart's canvas.
     *
     * The legend is created in the DOM rather than in the template because there
     * are several chart templates (the base set plus per-theme copies) and a
     * legend added to only some of them is the kind of divergence that goes
     * unnoticed. Chart.js's built-in legend is switched off whenever this runs.
     *
     * @param {string} pRawHTMLID - The input's Macro.RawHTMLID.
     * @param {Object} pChart - The Chart.js instance.
     * @param {Object} pLegendConfiguration - The resolved ChartLegend config.
     */
    renderChartLegend(pRawHTMLID: string, pChart: any, pLegendConfiguration: any): boolean;
    /**
     * Resolve the ChartLegend configuration for an input. Returns null when the
     * grouped legend is not in use, in which case Chart.js's own legend stands.
     *
     * @param {Object} pInput - The PictForm input object.
     * @return {Object|null}
     */
    resolveChartLegendConfiguration(pInput: any): any | null;
    /**
     * Resolve the ChartValueLabels configuration for an input, filled out with
     * defaults. Returns null when values are not drawn on the chart, in which
     * case they show only in the hover tooltip.
     *
     * @param {Object} pInput - The PictForm input object.
     * @return {Object|null}
     */
    resolveChartValueLabelConfiguration(pInput: any): any | null;
    /**
     * Build the Chart.js inline plugin that draws each point's value on the chart.
     *
     * @param {Object} pConfiguration - From resolveChartValueLabelConfiguration.
     * @return {Object} A Chart.js plugin.
     */
    createChartValueLabelPlugin(pConfiguration: any): any;
    /**
     * Format a value for its label: blanks and non-numbers draw nothing, and
     * floating-point noise (0.30000000000000004) is trimmed unless Decimals fixes
     * the places.
     *
     * @param {any} pValue - The parsed data value.
     * @param {Object} pConfiguration - From resolveChartValueLabelConfiguration.
     * @return {string|null} The label text, or null for no label.
     */
    _formatChartValueLabel(pValue: any, pConfiguration: any): string | null;
    /**
     * Work out every candidate value label for a drawn chart: its text, colour and
     * box. A box that would leave the plot area is flipped to the other side of
     * its point, then clamped inside.
     *
     * @param {Object} pChart - The Chart.js instance.
     * @param {Object} pConfiguration - From resolveChartValueLabelConfiguration.
     * @param {(pText: string) => number} fMeasureText - Returns the drawn width of a label's text.
     * @return {Array<{ Text: string, Color: string, X: number, Y: number, Left: number, Top: number, Width: number, Height: number, DatasetIndex: number, Index: number }>}
     */
    _collectChartValueLabels(pChart: any, pConfiguration: any, fMeasureText: (pText: string) => number): Array<{
        Text: string;
        Color: string;
        X: number;
        Y: number;
        Left: number;
        Top: number;
        Width: number;
        Height: number;
        DatasetIndex: number;
        Index: number;
    }>;
    /**
     * Keep the labels that fit. A label that would overlap one already kept moves
     * to the other side of its point if that is clear, and is hidden otherwise.
     * Earlier datasets win, then earlier points, so the series listed first keeps
     * its values when series crowd each other.
     *
     * @param {Array<Object>} pLabels - From _collectChartValueLabels.
     * @param {boolean} pHideOverlaps - False keeps every label where it was first placed.
     * @return {Array<Object>} The labels to draw.
     */
    _layoutChartValueLabels(pLabels: Array<any>, pHideOverlaps: boolean): Array<any>;
    /**
     * The halo drawn behind label text so it stays readable over grid lines and
     * other series: dark behind light text, light behind dark text.
     *
     * @param {string} pTextColor - The chart's text colour.
     * @return {string} The halo colour.
     */
    _chartValueLabelHaloColor(pTextColor: string): string;
    /**
     * Draw each point's value on a chart's canvas, after its datasets.
     *
     * @param {Object} pChart - The Chart.js instance.
     * @param {Object} pConfiguration - From resolveChartValueLabelConfiguration.
     * @return {number} How many labels were drawn.
     */
    drawChartValueLabels(pChart: any, pConfiguration: any): number;
    /**
     * Resolve the text and grid colours a chart should draw with from the page
     * around its canvas, so the canvas follows the host's light or dark theme the
     * way the surrounding HTML does. `--pict-chart-text-color` and
     * `--pict-chart-grid-color` win when set; otherwise the text colour is the
     * canvas's inherited CSS `color` and the grid is that colour faded.
     *
     * @param {Object} pInput - The PictForm input object.
     * @return {{ Text: string, Grid: string|null }|null} Null when there is no rendered canvas to read.
     */
    resolveChartThemeColors(pInput: any): {
        Text: string;
        Grid: string | null;
    } | null;
    /**
     * @param {string} pColor - A computed `rgb()` / `rgba()` colour.
     * @param {number} pAlpha - The opacity to give it.
     * @return {string|null} The faded colour, or null when the colour is in another notation.
     */
    _fadeChartColor(pColor: string, pAlpha: number): string | null;
    /**
     * Apply theme colours to a drawn chart, filling only the colour options the
     * manifest left unset, so an explicit colour always wins. Chart.js takes
     * tick, grid and title colours from its global defaults rather than the
     * chart's own `color`, so every scale the chart drew is coloured by id.
     *
     * @param {Object} pChart - The Chart.js instance.
     * @param {Object} pManifestOptions - The chart options as built from the manifest, before Chart.js filled in its defaults.
     * @param {{ Text: string, Grid: string|null }|null} pColors - From resolveChartThemeColors.
     * @return {boolean} True when a colour changed and the chart was updated.
     */
    applyChartThemeColors(pChart: any, pManifestOptions: any, pColors: {
        Text: string;
        Grid: string | null;
    } | null): boolean;
    /**
     * Re-read the theme colours around a chart and apply them when they differ
     * from the last ones applied to it (or always, when forced for a new chart).
     *
     * @param {Object} pInput - The PictForm input object.
     * @param {Object} pChart - The Chart.js instance.
     * @param {Object} pManifestOptions - The chart options as built from the manifest.
     * @param {boolean} [pForce] - Apply even if the colours have not changed.
     */
    refreshChartThemeColors(pInput: any, pChart: any, pManifestOptions: any, pForce?: boolean): void;
    /**
     * Copy the arrays and plain objects of a chart configuration fragment, so the
     * parsing steps can merge into it without writing back into the manifest or
     * application state it was read from. Anything else (functions such as
     * Chart.js callbacks, class instances) is carried across by reference.
     *
     * @param {any} pValue - The configuration fragment.
     * @return {any} The copy.
     */
    _cloneChartConfiguration(pValue: any): any;
    /**
     *
     * @param {Object} pInput - The PictForm input object
     * @param {*} pChartConfiguration - The current configuration object for the form
     * @param {*} pParsingConfiguration - The parsing configuration to apply
     * @param {*} pInputParsingConfigurationScope - The input-specific parsing configuration string address for additional configuration
     * @returns
     */
    applyInputParsingConfiguration(pInput: any, pChartConfiguration: any, pParsingConfiguration: any, pInputParsingConfigurationScope: any): boolean;
    getInputChartConfiguration(pView: any, pInput: any, pValue: any): any;
    initializeChartVisualization(pView: any, pGroup: any, pRow: any, pInput: any, pValue: any, pHTMLSelector: any): boolean;
    /**
     * Initializes a tabular input element.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pGroup - The group object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The input value.
     * @param {string} pHTMLSelector - The HTML selector.
     * @param {number} pRowIndex - The index of the row.
     * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
     * @returns {any} - The result of the initialization.
     */
    onInputInitializeTabular(pView: any, pGroup: any, pInput: any, pValue: any, pHTMLSelector: string, pRowIndex: number, pTransactionGUID: string): any;
    /**
     * Handles the change event for the data in the select input.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The new value of the input.
     * @param {string} pHTMLSelector - The HTML selector of the input.
     * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
     * @returns {any} - The result of the super.onDataChange method.
     */
    onDataChange(pView: any, pInput: any, pValue: any, pHTMLSelector: string, pTransactionGUID: string): any;
    /**
     * Handles the change event for tabular data.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The new value.
     * @param {string} pHTMLSelector - The HTML selector.
     * @param {number} pRowIndex - The index of the row.
     * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
     * @returns {any} - The result of the super method.
     */
    onDataChangeTabular(pView: any, pInput: any, pValue: any, pHTMLSelector: string, pRowIndex: number, pTransactionGUID: string): any;
    /**
     * Marshals data to the form for the given input.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pGroup - The group object.
     * @param {Object} pRow - The row object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The value to be marshaled.
     * @param {string} pHTMLSelector - The HTML selector.
     * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
     * @returns {boolean} - Returns true if the value is successfully marshaled to the form, otherwise false.
     */
    onDataMarshalToForm(pView: any, pGroup: any, pRow: any, pInput: any, pValue: any, pHTMLSelector: string, pTransactionGUID: string): boolean;
    /**
     * Marshals data to a form in tabular format.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pGroup - The group object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The value parameter.
     * @param {string} pHTMLSelector - The HTML selector parameter.
     * @param {number} pRowIndex - The row index parameter.
     * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
     * @returns {any} - The result of the data marshaling.
     */
    onDataMarshalToFormTabular(pView: any, pGroup: any, pInput: any, pValue: any, pHTMLSelector: string, pRowIndex: number, pTransactionGUID: string): any;
    /**
     * Handles the data request event for a select input in the PictProviderInputSelect class.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The value object.
     * @param {string} pHTMLSelector - The HTML selector object.
     * @returns {any} - The result of the onDataRequest method.
     */
    onDataRequest(pView: any, pInput: any, pValue: any, pHTMLSelector: string): any;
    /**
     * Handles the data request event for a tabular input.
     *
     * @param {Object} pView - The view object.
     * @param {Object} pInput - The input object.
     * @param {any} pValue - The value object.
     * @param {string} pHTMLSelector - The HTML selector.
     * @param {number} pRowIndex - The row index.
     * @returns {any} - The result of the data request.
     */
    onDataRequestTabular(pView: any, pInput: any, pValue: any, pHTMLSelector: string, pRowIndex: number): any;
}
import libPictSectionInputExtension = require("../Pict-Provider-InputExtension.js");
//# sourceMappingURL=Pict-Provider-Input-Chart.d.ts.map