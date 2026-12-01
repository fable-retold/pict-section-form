export = RecordLayout;
declare class RecordLayout extends libPictSectionGroupLayout {
    constructor(pFable: any, pOptions: any, pServiceHash: any);
    /** @type {import('pict')} */
    pict: import("pict");
    /** @type {import('pict')} */
    fable: import("pict");
    /** @type {Array<(pInput: any) => boolean>} */
    layoutExcludedInputChecks: Array<(pInput: any) => boolean>;
    /**
     * Register a check that marks an input as taking no width in its row. An excluded
     * input gets `PictForm.LayoutExcluded = true` and a QuantizedWidth of 0, and the
     * other inputs in the row share its space.
     *
     * @param {(pInput: any) => boolean} fCheck - returns true when the input takes no width
     */
    registerLayoutExcludedInputCheck(fCheck: (pInput: any) => boolean): void;
    /**
     * @param {any} pInput
     * @returns {boolean} - true when any registered check excludes the input from row width
     */
    isLayoutExcludedInput(pInput: any): boolean;
}
import libPictSectionGroupLayout = require("../Pict-Provider-DynamicLayout.js");
//# sourceMappingURL=Pict-Layout-Record.d.ts.map