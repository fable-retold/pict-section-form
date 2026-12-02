declare namespace _exports {
    export { RegionKeyState, RegionSummary };
}
declare namespace _exports {
    export { normalizeStatus };
    export { isEmptyValue };
    export { evaluateLimits };
    export { rollupStatus };
    export { formatDisplay };
    export { formatRange };
    export { formatLimitText };
    export { normalizeKeys };
    export { buildRegionState };
    export { defaultLabelText };
}
export = _exports;
type RegionKeyState = {
    /**
     * - The binding key.
     */
    Key: string;
    /**
     * - The data-region this key paints (defaults to Key).
     */
    Region: string;
    /**
     * - Human label for the key.
     */
    Label: string;
    /**
     * - Unit suffix.
     */
    Unit: string;
    /**
     * - The raw value from the form data.
     */
    Value: any;
    /**
     * - The formatted value ('' when empty).
     */
    Display: string;
    /**
     * - 'pass', 'fail', 'desired', 'empty' or a solver-provided status.
     */
    Status: string;
    /**
     * - The limits written out (e.g. "≤ 80 kg"), '' when none.
     */
    LimitText: string;
    /**
     * - The hard minimum, if any.
     */
    Min: number | null;
    /**
     * - The hard maximum, if any.
     */
    Max: number | null;
    /**
     * - The desired minimum, if any.
     */
    DesiredMin: number | null;
    /**
     * - The desired maximum, if any.
     */
    DesiredMax: number | null;
    /**
     * - The text a data-label element shows.
     */
    LabelText: string;
    /**
     * - True when this key is the focused/selected one.
     */
    Active: boolean;
    /**
     * - Hash of a form input that edits this key, if any.
     */
    Input?: string;
    /**
     * - The address the key's value is read from (and an editor writes to).
     */
    Address: string;
};
type RegionSummary = {
    /**
     * - Number of keys.
     */
    Total: number;
    /**
     * - Keys that pass.
     */
    Pass: number;
    /**
     * - Keys inside their hard limits but outside the desired ones.
     */
    Desired: number;
    /**
     * - Keys outside their hard limits.
     */
    Fail: number;
    /**
     * - Keys with no value.
     */
    Empty: number;
    /**
     * - Empty keys that are required (every key is, unless it says Required: false).
     */
    Missing: number;
    /**
     * - The failing keys, comma separated.
     */
    Failed: string;
    /**
     * - 'Fail' if any key fails, else 'Incomplete' if a required key is empty, else
     * 'Pass'; '' when there are no keys.
     */
    Result: string;
};
/**
 * Normalize a status into a CSS-safe token.
 *
 * @param {any} pStatus - The status.
 * @returns {string} Lowercase letters, digits and dashes only; '' for nothing usable.
 */
declare function normalizeStatus(pStatus: any): string;
/**
 * @param {any} pValue - A form value.
 * @returns {boolean} True when the value counts as not entered.
 */
declare function isEmptyValue(pValue: any): boolean;
/**
 * Evaluate one value against hard limits (Min/Max) and desired limits (DesiredMin/DesiredMax).
 *
 * @param {any} pValue - The value.
 * @param {Record<string, any>} pLimits - { Min, Max, DesiredMin, DesiredMax }, any of which may be omitted.
 * @returns {string} 'empty', 'fail', 'desired' or 'pass'.
 */
declare function evaluateLimits(pValue: any, pLimits: Record<string, any>): string;
/**
 * Pick the status that wins when several keys paint the same region: fail, then desired, then
 * pass, then empty. Statuses this module does not know (from a solver) rank with pass.
 *
 * @param {Array<string>} pStatuses - The statuses.
 * @returns {string} The winning status ('' for none).
 */
declare function rollupStatus(pStatuses: Array<string>): string;
/**
 * Format a value for display.
 *
 * @param {any} pValue - The value.
 * @param {any} [pDecimals] - Fixed decimal places for numbers; omit to show the value as entered.
 * @returns {string} The display string ('' when empty).
 */
declare function formatDisplay(pValue: any, pDecimals?: any): string;
/**
 * Write one pair of limits out for people ("≥ 25 cm", "≤ 80 kg", "2 – 4 kg").
 *
 * @param {any} pMin - The lower limit, if any.
 * @param {any} pMax - The upper limit, if any.
 * @param {string} pUnit - The unit, appended as written.
 * @returns {string} The text, '' when neither limit is set.
 */
declare function formatRange(pMin: any, pMax: any, pUnit: string): string;
/**
 * Write a key's limits out for people ("≥ 25 cm", "≤ 80 kg", "2 – 4 kg"). A key's own `LimitText` wins. With a
 * desired label, the desired limits follow the hard ones ("≤ 2 %, desired ≤ 1.5 %").
 *
 * @param {Record<string, any>} pKey - The key binding.
 * @param {string} [pDesiredLabel] - The word that introduces the desired limits; without one they are left out.
 * @returns {string} The limit text, '' when there are no limits to show.
 */
declare function formatLimitText(pKey: Record<string, any>, pDesiredLabel?: string): string;
/**
 * Normalize the Keys of a Regions configuration into a list. Keys may be an object keyed by KEY or
 * an array of { Key, ... }.
 *
 * @param {any} pKeys - The configured keys.
 * @returns {Array<Record<string, any>>} The key bindings, each with a Key.
 */
declare function normalizeKeys(pKeys: any): Array<Record<string, any>>;
/**
 * Build the state of every bound key, the rolled-up status of every region and the summary.
 *
 * @param {Array<Record<string, any>>} pKeys - Normalized key bindings (see normalizeKeys).
 * @param {function(string): any} fResolve - Resolves an address against the form data.
 * @param {Object} [pOptions] - { ActiveKey, Decimals, DesiredLimitLabel, LabelText: function(RegionKeyState): string }.
 * @returns {{ Keys: Array<RegionKeyState>, Regions: Record<string, { Status: string, Active: boolean, Keys: Array<RegionKeyState> }>, Summary: RegionSummary }} The state.
 */
declare function buildRegionState(pKeys: Array<Record<string, any>>, fResolve: (arg0: string) => any, pOptions?: any): {
    Keys: Array<RegionKeyState>;
    Regions: Record<string, {
        Status: string;
        Active: boolean;
        Keys: Array<RegionKeyState>;
    }>;
    Summary: RegionSummary;
};
/**
 * The default text for a data-label element: the bare key until a value is entered, then
 * "KEY = value unit".
 *
 * @param {RegionKeyState} pState - The key state.
 * @returns {string} The label text.
 */
declare function defaultLabelText(pState: RegionKeyState): string;
//# sourceMappingURL=Visualization-Regions.d.ts.map