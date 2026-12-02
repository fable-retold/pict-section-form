/**
 * Visualization-Regions.js
 *
 * Region state for the Visualization input type. A drawing marks its parts with
 * `data-region="KEY"` (shapes) and `data-label="KEY"` (text); the descriptor's Regions.Keys bind each
 * KEY to a value in the form data. This module turns those bindings plus the current data into a
 * status per key (from limits, or from a solver-computed status), rolls the statuses up per region,
 * and summarizes the whole set.
 *
 * Pure functions: no DOM, no pict.
 */

const libGeometry = require('./Visualization-Geometry.js');

/**
 * @typedef {Object} RegionKeyState
 * @property {string} Key - The binding key.
 * @property {string} Region - The data-region this key paints (defaults to Key).
 * @property {string} Label - Human label for the key.
 * @property {string} Unit - Unit suffix.
 * @property {any} Value - The raw value from the form data.
 * @property {string} Display - The formatted value ('' when empty).
 * @property {string} Status - 'pass', 'fail', 'desired', 'empty' or a solver-provided status.
 * @property {string} LimitText - The limits written out (e.g. "≤ 80 kg"), '' when none.
 * @property {number|null} Min - The hard minimum, if any.
 * @property {number|null} Max - The hard maximum, if any.
 * @property {number|null} DesiredMin - The desired minimum, if any.
 * @property {number|null} DesiredMax - The desired maximum, if any.
 * @property {string} LabelText - The text a data-label element shows.
 * @property {boolean} Active - True when this key is the focused/selected one.
 * @property {string} [Input] - Hash of a form input that edits this key, if any.
 * @property {string} Address - The address the key's value is read from (and an editor writes to).
 */

/**
 * @typedef {Object} RegionSummary
 * @property {number} Total - Number of keys.
 * @property {number} Pass - Keys that pass.
 * @property {number} Desired - Keys inside their hard limits but outside the desired ones.
 * @property {number} Fail - Keys outside their hard limits.
 * @property {number} Empty - Keys with no value.
 * @property {number} Missing - Empty keys that are required (every key is, unless it says Required: false).
 * @property {string} Failed - The failing keys, comma separated.
 * @property {string} Result - 'Fail' if any key fails, else 'Incomplete' if a required key is empty, else
 *   'Pass'; '' when there are no keys.
 */

const STATUS_PRIORITY = { fail: 4, desired: 3, pass: 2, empty: 1 };

/**
 * Normalize a status into a CSS-safe token.
 *
 * @param {any} pStatus - The status.
 * @returns {string} Lowercase letters, digits and dashes only; '' for nothing usable.
 */
function normalizeStatus(pStatus)
{
	if ((pStatus === null) || (pStatus === undefined))
	{
		return '';
	}
	return String(pStatus).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * @param {any} pValue - A form value.
 * @returns {boolean} True when the value counts as not entered.
 */
function isEmptyValue(pValue)
{
	return (pValue === null) || (pValue === undefined) || ((typeof pValue === 'string') && (pValue.trim().length < 1));
}

/**
 * Evaluate one value against hard limits (Min/Max) and desired limits (DesiredMin/DesiredMax).
 *
 * @param {any} pValue - The value.
 * @param {Record<string, any>} pLimits - { Min, Max, DesiredMin, DesiredMax }, any of which may be omitted.
 * @returns {string} 'empty', 'fail', 'desired' or 'pass'.
 */
function evaluateLimits(pValue, pLimits)
{
	if (isEmptyValue(pValue))
	{
		return 'empty';
	}
	let tmpValue = libGeometry.toNumber(pValue);
	let tmpLimits = pLimits || {};
	let tmpMin = libGeometry.toNumber(tmpLimits.Min);
	let tmpMax = libGeometry.toNumber(tmpLimits.Max);
	let tmpDesiredMin = libGeometry.toNumber(tmpLimits.DesiredMin);
	let tmpDesiredMax = libGeometry.toNumber(tmpLimits.DesiredMax);
	if (tmpValue === null)
	{
		// Text such as "n/a" where limits expect a number is not a measurement: the key reads as not
		// entered rather than failed. Text on a key without limits is simply its value.
		let tmpHasLimits = (tmpMin !== null) || (tmpMax !== null) || (tmpDesiredMin !== null) || (tmpDesiredMax !== null);
		return tmpHasLimits ? 'empty' : 'pass';
	}
	if (((tmpMin !== null) && (tmpValue < tmpMin)) || ((tmpMax !== null) && (tmpValue > tmpMax)))
	{
		return 'fail';
	}
	if (((tmpDesiredMin !== null) && (tmpValue < tmpDesiredMin)) || ((tmpDesiredMax !== null) && (tmpValue > tmpDesiredMax)))
	{
		return 'desired';
	}
	return 'pass';
}

/**
 * Pick the status that wins when several keys paint the same region: fail, then desired, then
 * pass, then empty. Statuses this module does not know (from a solver) rank with pass.
 *
 * @param {Array<string>} pStatuses - The statuses.
 * @returns {string} The winning status ('' for none).
 */
function rollupStatus(pStatuses)
{
	let tmpBest = '';
	let tmpBestRank = 0;
	for (let i = 0; i < pStatuses.length; i++)
	{
		let tmpStatus = pStatuses[i];
		if (!tmpStatus)
		{
			continue;
		}
		let tmpRank = STATUS_PRIORITY[tmpStatus] || STATUS_PRIORITY.pass;
		if (tmpRank > tmpBestRank)
		{
			tmpBest = tmpStatus;
			tmpBestRank = tmpRank;
		}
	}
	return tmpBest;
}

/**
 * Format a value for display.
 *
 * @param {any} pValue - The value.
 * @param {any} [pDecimals] - Fixed decimal places for numbers; omit to show the value as entered.
 * @returns {string} The display string ('' when empty).
 */
function formatDisplay(pValue, pDecimals)
{
	if (isEmptyValue(pValue))
	{
		return '';
	}
	let tmpDecimals = libGeometry.toNumber(pDecimals);
	let tmpNumber = libGeometry.toNumber(pValue);
	if ((tmpDecimals !== null) && (tmpNumber !== null))
	{
		return tmpNumber.toFixed(Math.max(0, Math.min(10, tmpDecimals)));
	}
	return String(pValue);
}

/**
 * Write one pair of limits out for people ("≥ 25 cm", "≤ 80 kg", "2 – 4 kg").
 *
 * @param {any} pMin - The lower limit, if any.
 * @param {any} pMax - The upper limit, if any.
 * @param {string} pUnit - The unit, appended as written.
 * @returns {string} The text, '' when neither limit is set.
 */
function formatRange(pMin, pMax, pUnit)
{
	let tmpMin = libGeometry.toNumber(pMin);
	let tmpMax = libGeometry.toNumber(pMax);
	if ((tmpMin !== null) && (tmpMax !== null))
	{
		return `${tmpMin} – ${tmpMax}${pUnit}`;
	}
	if (tmpMin !== null)
	{
		return `≥ ${tmpMin}${pUnit}`;
	}
	if (tmpMax !== null)
	{
		return `≤ ${tmpMax}${pUnit}`;
	}
	return '';
}

/**
 * Write a key's limits out for people ("≥ 25 cm", "≤ 80 kg", "2 – 4 kg"). A key's own `LimitText` wins. With a
 * desired label, the desired limits follow the hard ones ("≤ 2 %, desired ≤ 1.5 %").
 *
 * @param {Record<string, any>} pKey - The key binding.
 * @param {string} [pDesiredLabel] - The word that introduces the desired limits; without one they are left out.
 * @returns {string} The limit text, '' when there are no limits to show.
 */
function formatLimitText(pKey, pDesiredLabel)
{
	if (typeof pKey.LimitText === 'string')
	{
		return pKey.LimitText;
	}
	let tmpUnit = pKey.Unit ? String(pKey.Unit) : '';
	let tmpHard = formatRange(pKey.Min, pKey.Max, tmpUnit);
	let tmpDesired = ((typeof pDesiredLabel === 'string') && pDesiredLabel.trim()) ? formatRange(pKey.DesiredMin, pKey.DesiredMax, tmpUnit) : '';
	if (!tmpDesired)
	{
		return tmpHard;
	}
	tmpDesired = `${pDesiredLabel.trim()} ${tmpDesired}`;
	return tmpHard ? `${tmpHard}, ${tmpDesired}` : tmpDesired;
}

/**
 * Normalize the Keys of a Regions configuration into a list. Keys may be an object keyed by KEY or
 * an array of { Key, ... }.
 *
 * @param {any} pKeys - The configured keys.
 * @returns {Array<Record<string, any>>} The key bindings, each with a Key.
 */
function normalizeKeys(pKeys)
{
	if (Array.isArray(pKeys))
	{
		return pKeys.filter((pKey) => pKey && (typeof pKey === 'object') && pKey.Key).map((pKey) => Object.assign({}, pKey, { Key: String(pKey.Key) }));
	}
	if (pKeys && (typeof pKeys === 'object'))
	{
		return Object.keys(pKeys).filter((pKey) => pKeys[pKey] && (typeof pKeys[pKey] === 'object')).map((pKey) => Object.assign({ Key: pKey }, pKeys[pKey]));
	}
	return [];
}

/**
 * Build the state of every bound key, the rolled-up status of every region and the summary.
 *
 * @param {Array<Record<string, any>>} pKeys - Normalized key bindings (see normalizeKeys).
 * @param {function(string): any} fResolve - Resolves an address against the form data.
 * @param {Object} [pOptions] - { ActiveKey, Decimals, DesiredLimitLabel, LabelText: function(RegionKeyState): string }.
 * @returns {{ Keys: Array<RegionKeyState>, Regions: Record<string, { Status: string, Active: boolean, Keys: Array<RegionKeyState> }>, Summary: RegionSummary }} The state.
 */
function buildRegionState(pKeys, fResolve, pOptions)
{
	let tmpOptions = pOptions || {};
	let tmpKeys = [];
	/** @type {Record<string, { Status: string, Active: boolean, Keys: Array<RegionKeyState> }>} */
	let tmpRegions = {};
	let tmpSummary = { Total: 0, Pass: 0, Desired: 0, Fail: 0, Empty: 0, Missing: 0, Failed: '', Result: '' };
	let tmpFailed = [];

	for (let i = 0; i < pKeys.length; i++)
	{
		let tmpBinding = pKeys[i];
		let tmpValue = tmpBinding.Address ? fResolve(tmpBinding.Address) : undefined;
		let tmpStatus = '';
		if (tmpBinding.StatusAddress)
		{
			tmpStatus = normalizeStatus(fResolve(tmpBinding.StatusAddress));
		}
		if (!tmpStatus)
		{
			tmpStatus = evaluateLimits(tmpValue, tmpBinding);
		}
		let tmpDecimals = (tmpBinding.Decimals !== undefined) ? tmpBinding.Decimals : tmpOptions.Decimals;
		/** @type {RegionKeyState} */
		let tmpState = (
			{
				Key: tmpBinding.Key,
				Region: tmpBinding.Region ? String(tmpBinding.Region) : tmpBinding.Key,
				Label: tmpBinding.Label ? String(tmpBinding.Label) : tmpBinding.Key,
				Unit: tmpBinding.Unit ? String(tmpBinding.Unit) : '',
				Value: tmpValue,
				Display: formatDisplay(tmpValue, tmpDecimals),
				Status: tmpStatus,
				LimitText: formatLimitText(tmpBinding, tmpOptions.DesiredLimitLabel),
				Min: libGeometry.toNumber(tmpBinding.Min),
				Max: libGeometry.toNumber(tmpBinding.Max),
				DesiredMin: libGeometry.toNumber(tmpBinding.DesiredMin),
				DesiredMax: libGeometry.toNumber(tmpBinding.DesiredMax),
				LabelText: '',
				Active: (tmpOptions.ActiveKey !== undefined) && (tmpOptions.ActiveKey !== null) && (String(tmpOptions.ActiveKey) === tmpBinding.Key),
				Input: tmpBinding.Input ? String(tmpBinding.Input) : '',
				Address: tmpBinding.Address ? String(tmpBinding.Address) : ''
			});
		tmpState.LabelText = (typeof tmpOptions.LabelText === 'function') ? tmpOptions.LabelText(tmpState) : defaultLabelText(tmpState);
		tmpKeys.push(tmpState);

		if (!tmpRegions[tmpState.Region])
		{
			tmpRegions[tmpState.Region] = { Status: '', Active: false, Keys: [] };
		}
		tmpRegions[tmpState.Region].Keys.push(tmpState);
		tmpRegions[tmpState.Region].Active = tmpRegions[tmpState.Region].Active || tmpState.Active;

		tmpSummary.Total++;
		switch (tmpStatus)
		{
			case 'fail':
				tmpSummary.Fail++;
				tmpFailed.push(tmpBinding.Key);
				break;
			case 'desired':
				tmpSummary.Desired++;
				break;
			case 'empty':
				tmpSummary.Empty++;
				if (tmpBinding.Required !== false)
				{
					tmpSummary.Missing++;
				}
				break;
			default:
				tmpSummary.Pass++;
				break;
		}
	}

	for (const tmpRegionName of Object.keys(tmpRegions))
	{
		tmpRegions[tmpRegionName].Status = rollupStatus(tmpRegions[tmpRegionName].Keys.map((pKey) => pKey.Status));
	}

	tmpSummary.Failed = tmpFailed.join(',');
	if (tmpSummary.Fail > 0)
	{
		tmpSummary.Result = 'Fail';
	}
	else if (tmpSummary.Missing > 0)
	{
		tmpSummary.Result = 'Incomplete';
	}
	else if (tmpSummary.Total > 0)
	{
		tmpSummary.Result = 'Pass';
	}

	return { Keys: tmpKeys, Regions: tmpRegions, Summary: tmpSummary };
}

/**
 * The default text for a data-label element: the bare key until a value is entered, then
 * "KEY = value unit".
 *
 * @param {RegionKeyState} pState - The key state.
 * @returns {string} The label text.
 */
function defaultLabelText(pState)
{
	if (!pState.Display)
	{
		return pState.Key;
	}
	return `${pState.Key} = ${pState.Display}${pState.Unit}`;
}

module.exports = (
	{
		normalizeStatus,
		isEmptyValue,
		evaluateLimits,
		rollupStatus,
		formatDisplay,
		formatRange,
		formatLimitText,
		normalizeKeys,
		buildRegionState,
		defaultLabelText
	});
