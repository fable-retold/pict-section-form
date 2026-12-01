/**
 * Visualization-Geometry.js
 *
 * Pure coordinate math for the Visualization input type: scales that map data values into the
 * drawing's viewBox (and back again, for click-to-place and dragging), viewBox parsing, client to
 * viewBox conversion, tick generation and sum-preserving rounding.
 *
 * Nothing in here touches the DOM, pict or the form, so all of it is unit tested directly.
 */

/**
 * @typedef {Object} ViewBox
 * @property {number} X - Minimum x of the drawing's coordinate system.
 * @property {number} Y - Minimum y of the drawing's coordinate system.
 * @property {number} Width - Width of the drawing's coordinate system.
 * @property {number} Height - Height of the drawing's coordinate system.
 */

/**
 * @typedef {Object} ViewPoint
 * @property {number} X - The x coordinate in viewBox units.
 * @property {number} Y - The y coordinate in viewBox units.
 */

/**
 * @callback ValueResolver
 * @param {any} pSource - A literal number, or an address string to resolve.
 * @returns {any} The resolved value.
 */

/**
 * @typedef {Object} VisualizationScale
 * @property {string} Type - 'Linear', 'Ternary' or 'Identity'.
 * @property {number} Dimensions - How many data values one point takes (2 for Linear, 3 for Ternary).
 * @property {function(Array<number>): (ViewPoint|null)} forward - Map data values to a viewBox point; null when the values cannot be placed.
 * @property {function(number, number): Array<number>} inverse - Map a viewBox point back to data values.
 * @property {Object} [Axes] - Linear only: the resolved { X: { Domain, Range }, Y: { Domain, Range } }.
 * @property {number} [Total] - Ternary only: what the three values sum to.
 */

const DEFAULT_VIEWBOX = { X: 0, Y: 0, Width: 1000, Height: 600 };

/**
 * Coerce a value into a finite number.
 *
 * @param {any} pValue - The value.
 * @returns {number|null} The number, or null for anything that is not a finite number (including '').
 */
function toNumber(pValue)
{
	if (typeof pValue === 'number')
	{
		return isFinite(pValue) ? pValue : null;
	}
	if (typeof pValue === 'string')
	{
		let tmpTrimmed = pValue.trim();
		if (tmpTrimmed.length < 1)
		{
			return null;
		}
		let tmpParsed = Number(tmpTrimmed);
		return isFinite(tmpParsed) ? tmpParsed : null;
	}
	if (pValue && (typeof pValue === 'object') && (typeof pValue.toString === 'function') && (typeof pValue.toFixed === 'function'))
	{
		// Arbitrary-precision numbers (the form's PreciseNumber values) stringify to a plain decimal.
		return toNumber(pValue.toString());
	}
	return null;
}

/**
 * Parse a viewBox given as a string ("0 0 1000 600"), an array ([0, 0, 1000, 600]) or an object
 * ({ X, Y, Width, Height }).
 *
 * @param {any} pViewBox - The viewBox description.
 * @returns {ViewBox} The parsed viewBox; the default 1000x600 when the input is unusable.
 */
function parseViewBox(pViewBox)
{
	let tmpParts = null;
	if (typeof pViewBox === 'string')
	{
		tmpParts = pViewBox.trim().split(/[\s,]+/).map(toNumber);
	}
	else if (Array.isArray(pViewBox))
	{
		tmpParts = pViewBox.map(toNumber);
	}
	else if (pViewBox && (typeof pViewBox === 'object'))
	{
		tmpParts = [ toNumber(pViewBox.X), toNumber(pViewBox.Y), toNumber(pViewBox.Width), toNumber(pViewBox.Height) ];
	}

	if (!tmpParts || (tmpParts.length !== 4) || tmpParts.some((pPart) => pPart === null) || (tmpParts[2] <= 0) || (tmpParts[3] <= 0))
	{
		return Object.assign({}, DEFAULT_VIEWBOX);
	}
	return { X: tmpParts[0], Y: tmpParts[1], Width: tmpParts[2], Height: tmpParts[3] };
}

/**
 * @param {ViewBox} pViewBox - A parsed viewBox.
 * @returns {string} The viewBox attribute value.
 */
function formatViewBox(pViewBox)
{
	return `${pViewBox.X} ${pViewBox.Y} ${pViewBox.Width} ${pViewBox.Height}`;
}

/**
 * Round a coordinate for output, so markup stays short and stable between renders.
 *
 * @param {number} pValue - The coordinate.
 * @returns {number} The coordinate rounded to two decimals.
 */
function roundCoordinate(pValue)
{
	return Math.round(pValue * 100) / 100;
}

/**
 * Resolve the two-element [min, max] pair of a scale axis, where each element may be a literal or
 * an address.
 *
 * @param {any} pPair - The configured pair.
 * @param {ValueResolver} fResolve - Resolves addresses.
 * @returns {Array<number>|null} The resolved pair, or null when either end is not a number.
 */
function resolvePair(pPair, fResolve)
{
	if (!Array.isArray(pPair) || (pPair.length !== 2))
	{
		return null;
	}
	let tmpStart = toNumber((typeof pPair[0] === 'string') ? fResolve(pPair[0]) : pPair[0]);
	let tmpEnd = toNumber((typeof pPair[1] === 'string') ? fResolve(pPair[1]) : pPair[1]);
	if ((tmpStart === null) || (tmpEnd === null))
	{
		return null;
	}
	return [ tmpStart, tmpEnd ];
}

/**
 * @param {number} pValue - The value to clamp.
 * @param {number} pA - One end of the interval.
 * @param {number} pB - The other end of the interval.
 * @returns {number} The value clamped into the interval, in whichever order its ends were given.
 */
function clampBetween(pValue, pA, pB)
{
	let tmpMin = Math.min(pA, pB);
	let tmpMax = Math.max(pA, pB);
	return Math.min(tmpMax, Math.max(tmpMin, pValue));
}

/**
 * A two-axis linear scale: X and Y each map a data Domain onto a viewBox Range. A Range may run
 * backwards (e.g. [540, 60] puts larger values higher on the page).
 *
 * @param {Record<string, any>} pConfig - { X: { Domain, Range }, Y: { Domain, Range }, Clamp }.
 * @param {ValueResolver} fResolve - Resolves addresses used in Domain or Range.
 * @returns {VisualizationScale|null} The scale, or null when an axis cannot be resolved.
 */
function createLinearScale(pConfig, fResolve)
{
	let tmpAxes = {};
	for (const tmpAxisName of [ 'X', 'Y' ])
	{
		let tmpAxisConfig = pConfig[tmpAxisName];
		if (!tmpAxisConfig || (typeof tmpAxisConfig !== 'object'))
		{
			return null;
		}
		let tmpDomain = resolvePair(tmpAxisConfig.Domain, fResolve);
		let tmpRange = resolvePair(tmpAxisConfig.Range, fResolve);
		if (!tmpDomain || !tmpRange || (tmpDomain[0] === tmpDomain[1]))
		{
			return null;
		}
		tmpAxes[tmpAxisName] = { Domain: tmpDomain, Range: tmpRange };
	}
	let tmpClamp = (pConfig.Clamp === true);

	const fMap = (pAxis, pValue) =>
	{
		let tmpRatio = (pValue - pAxis.Domain[0]) / (pAxis.Domain[1] - pAxis.Domain[0]);
		let tmpResult = pAxis.Range[0] + (tmpRatio * (pAxis.Range[1] - pAxis.Range[0]));
		return tmpClamp ? clampBetween(tmpResult, pAxis.Range[0], pAxis.Range[1]) : tmpResult;
	};
	const fUnmap = (pAxis, pCoordinate) =>
	{
		if (pAxis.Range[0] === pAxis.Range[1])
		{
			return pAxis.Domain[0];
		}
		let tmpRatio = (pCoordinate - pAxis.Range[0]) / (pAxis.Range[1] - pAxis.Range[0]);
		let tmpResult = pAxis.Domain[0] + (tmpRatio * (pAxis.Domain[1] - pAxis.Domain[0]));
		return tmpClamp ? clampBetween(tmpResult, pAxis.Domain[0], pAxis.Domain[1]) : tmpResult;
	};

	return (
		{
			Type: 'Linear',
			Dimensions: 2,
			Axes: tmpAxes,
			forward: (pValues) =>
			{
				let tmpX = toNumber(pValues[0]);
				let tmpY = toNumber(pValues[1]);
				if ((tmpX === null) || (tmpY === null))
				{
					return null;
				}
				return { X: fMap(tmpAxes.X, tmpX), Y: fMap(tmpAxes.Y, tmpY) };
			},
			inverse: (pX, pY) =>
			{
				return [ fUnmap(tmpAxes.X, pX), fUnmap(tmpAxes.Y, pY) ];
			}
		});
}

/**
 * A ternary (three-part composition) scale. Three values that share a total, such as percentages
 * of one whole, map to a point inside the triangle whose corners are A, B and C: a point at corner
 * A is all A, the middle of the opposite side is no A at all.
 *
 * Values that do not sum to the total are placed by their proportions (each divided by their sum),
 * which is the usual reading of a composition chart. Whether they SHOULD sum to the total is the
 * form's business; a solver can flag it and a layer can show the flag.
 *
 * @param {Record<string, any>} pConfig - { Corners: { A: [x, y], B: [x, y], C: [x, y] }, Total: 100, Clamp: true }.
 * @returns {VisualizationScale|null} The scale, or null when the corners are missing or degenerate.
 */
function createTernaryScale(pConfig)
{
	let tmpCorners = pConfig.Corners || {};
	let tmpPoints = [ tmpCorners.A, tmpCorners.B, tmpCorners.C ].map((pCorner) =>
	{
		if (!Array.isArray(pCorner) || (pCorner.length !== 2))
		{
			return null;
		}
		let tmpX = toNumber(pCorner[0]);
		let tmpY = toNumber(pCorner[1]);
		return ((tmpX === null) || (tmpY === null)) ? null : { X: tmpX, Y: tmpY };
	});
	if (tmpPoints.some((pPoint) => pPoint === null))
	{
		return null;
	}
	let [ tmpA, tmpB, tmpC ] = tmpPoints;
	let tmpDeterminant = ((tmpB.Y - tmpC.Y) * (tmpA.X - tmpC.X)) + ((tmpC.X - tmpB.X) * (tmpA.Y - tmpC.Y));
	if (Math.abs(tmpDeterminant) < 1e-9)
	{
		return null;
	}
	let tmpTotal = toNumber(pConfig.Total);
	if ((tmpTotal === null) || (tmpTotal <= 0))
	{
		tmpTotal = 100;
	}
	// Clamping keeps a click just outside the triangle on its nearest edge, which is almost always
	// what a person aiming at the edge meant.
	let tmpClamp = (pConfig.Clamp !== false);

	return (
		{
			Type: 'Ternary',
			Dimensions: 3,
			Total: tmpTotal,
			forward: (pValues) =>
			{
				let tmpValues = [ toNumber(pValues[0]), toNumber(pValues[1]), toNumber(pValues[2]) ];
				if (tmpValues.some((pValue) => (pValue === null) || (pValue < 0)))
				{
					return null;
				}
				let tmpSum = tmpValues[0] + tmpValues[1] + tmpValues[2];
				if (tmpSum <= 0)
				{
					return null;
				}
				let tmpWA = tmpValues[0] / tmpSum;
				let tmpWB = tmpValues[1] / tmpSum;
				let tmpWC = tmpValues[2] / tmpSum;
				return (
					{
						X: (tmpWA * tmpA.X) + (tmpWB * tmpB.X) + (tmpWC * tmpC.X),
						Y: (tmpWA * tmpA.Y) + (tmpWB * tmpB.Y) + (tmpWC * tmpC.Y)
					});
			},
			inverse: (pX, pY) =>
			{
				let tmpWA = (((tmpB.Y - tmpC.Y) * (pX - tmpC.X)) + ((tmpC.X - tmpB.X) * (pY - tmpC.Y))) / tmpDeterminant;
				let tmpWB = (((tmpC.Y - tmpA.Y) * (pX - tmpC.X)) + ((tmpA.X - tmpC.X) * (pY - tmpC.Y))) / tmpDeterminant;
				let tmpWC = 1 - tmpWA - tmpWB;
				let tmpWeights = [ tmpWA, tmpWB, tmpWC ];
				if (tmpClamp)
				{
					tmpWeights = tmpWeights.map((pWeight) => Math.max(0, pWeight));
					let tmpSum = tmpWeights[0] + tmpWeights[1] + tmpWeights[2];
					tmpWeights = tmpWeights.map((pWeight) => pWeight / tmpSum);
				}
				return tmpWeights.map((pWeight) => pWeight * tmpTotal);
			}
		});
}

/**
 * The identity scale: values are already viewBox coordinates.
 *
 * @returns {VisualizationScale} The scale.
 */
function createIdentityScale()
{
	return (
		{
			Type: 'Identity',
			Dimensions: 2,
			forward: (pValues) =>
			{
				let tmpX = toNumber(pValues[0]);
				let tmpY = toNumber(pValues[1]);
				if ((tmpX === null) || (tmpY === null))
				{
					return null;
				}
				return { X: tmpX, Y: tmpY };
			},
			inverse: (pX, pY) =>
			{
				return [ pX, pY ];
			}
		});
}

/**
 * Build a scale from its configuration.
 *
 * @param {Record<string, any>} pConfig - The scale configuration; its Type picks the kind (default Linear).
 * @param {ValueResolver} [fResolve] - Resolves addresses used in the configuration.
 * @returns {VisualizationScale|null} The scale, or null when the configuration is unusable.
 */
function createScale(pConfig, fResolve)
{
	if (!pConfig || (typeof pConfig !== 'object'))
	{
		return createIdentityScale();
	}
	let tmpResolve = (typeof fResolve === 'function') ? fResolve : () => undefined;
	switch (pConfig.Type || 'Linear')
	{
		case 'Linear':
			return createLinearScale(pConfig, tmpResolve);
		case 'Ternary':
			return createTernaryScale(pConfig);
		case 'Identity':
			return createIdentityScale();
		default:
			return null;
	}
}

/**
 * Round each value to a number of decimals. Negative decimals round to tens, hundreds, ...
 *
 * @param {Array<number>} pValues - The values.
 * @param {number} pDecimals - Decimal places (-1 rounds to the nearest 10).
 * @returns {Array<number>} The rounded values.
 */
function roundValues(pValues, pDecimals)
{
	let tmpFactor = Math.pow(10, Math.abs(pDecimals));
	if (pDecimals < 0)
	{
		return pValues.map((pValue) => Math.round(pValue / tmpFactor) * tmpFactor);
	}
	return pValues.map((pValue) => Math.round(pValue * tmpFactor) / tmpFactor);
}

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
function roundToTotal(pValues, pDecimals, pTotal)
{
	if (pDecimals < 0)
	{
		return roundValues(pValues, pDecimals);
	}
	let tmpFactor = Math.pow(10, pDecimals);
	let tmpUnits = Math.round(pTotal * tmpFactor);
	let tmpScaled = pValues.map((pValue) => pValue * tmpFactor);
	let tmpFloors = tmpScaled.map((pValue) => Math.floor(pValue));
	let tmpShortfall = tmpUnits - tmpFloors.reduce((pSum, pValue) => pSum + pValue, 0);
	let tmpOrder = tmpScaled
		.map((pValue, pIndex) => ({ Index: pIndex, Remainder: pValue - Math.floor(pValue) }))
		.sort((pLeft, pRight) => (pRight.Remainder - pLeft.Remainder) || (pLeft.Index - pRight.Index));
	for (let i = 0; (i < tmpOrder.length) && (tmpShortfall > 0); i++)
	{
		tmpFloors[tmpOrder[i].Index] += 1;
		tmpShortfall--;
	}
	return tmpFloors.map((pValue) => pValue / tmpFactor);
}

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
function clientToViewBox(pRect, pViewBox, pClientX, pClientY, pPreserveAspectRatio)
{
	if (!pRect || !(pRect.width > 0) || !(pRect.height > 0))
	{
		return null;
	}
	let tmpParts = String(pPreserveAspectRatio || 'xMidYMid meet').trim().split(/\s+/);
	let tmpAlign = tmpParts[0];
	let tmpSlice = (tmpParts[1] === 'slice');

	let tmpScaleX = pRect.width / pViewBox.Width;
	let tmpScaleY = pRect.height / pViewBox.Height;
	let tmpOffsetX = 0;
	let tmpOffsetY = 0;
	if (tmpAlign !== 'none')
	{
		let tmpScale = tmpSlice ? Math.max(tmpScaleX, tmpScaleY) : Math.min(tmpScaleX, tmpScaleY);
		let tmpSpareX = pRect.width - (pViewBox.Width * tmpScale);
		let tmpSpareY = pRect.height - (pViewBox.Height * tmpScale);
		if (tmpAlign.indexOf('xMid') === 0)
		{
			tmpOffsetX = tmpSpareX / 2;
		}
		else if (tmpAlign.indexOf('xMax') === 0)
		{
			tmpOffsetX = tmpSpareX;
		}
		if (/YMid$/.test(tmpAlign))
		{
			tmpOffsetY = tmpSpareY / 2;
		}
		else if (/YMax$/.test(tmpAlign))
		{
			tmpOffsetY = tmpSpareY;
		}
		tmpScaleX = tmpScale;
		tmpScaleY = tmpScale;
	}
	return (
		{
			X: pViewBox.X + ((pClientX - pRect.left - tmpOffsetX) / tmpScaleX),
			Y: pViewBox.Y + ((pClientY - pRect.top - tmpOffsetY) / tmpScaleY)
		});
}

/**
 * Pick a readable step for roughly pCount intervals across a span (1, 2, 2.5 or 5 times a power of ten).
 *
 * @param {number} pSpan - The size of the interval to divide.
 * @param {number} pCount - The approximate number of steps wanted.
 * @returns {number} The step.
 */
function niceStep(pSpan, pCount)
{
	let tmpRaw = Math.abs(pSpan) / Math.max(1, pCount);
	if (!(tmpRaw > 0))
	{
		return 1;
	}
	let tmpMagnitude = Math.pow(10, Math.floor(Math.log10(tmpRaw)));
	let tmpNormalized = tmpRaw / tmpMagnitude;
	let tmpNice = 10;
	if (tmpNormalized <= 1)
	{
		tmpNice = 1;
	}
	else if (tmpNormalized <= 2)
	{
		tmpNice = 2;
	}
	else if (tmpNormalized <= 2.5)
	{
		tmpNice = 2.5;
	}
	else if (tmpNormalized <= 5)
	{
		tmpNice = 5;
	}
	return tmpNice * tmpMagnitude;
}

/**
 * Generate tick values for one axis of a linear scale: either the explicit Values, or every Step
 * across the Domain, or about Count nicely-spaced steps.
 *
 * @param {Array<number>} pDomain - The axis domain [start, end].
 * @param {Record<string, any>} pConfig - { Values } or { Step } or { Count } (default Count 5).
 * @returns {Array<number>} The tick values, inside the domain, in ascending order.
 */
function tickValues(pDomain, pConfig)
{
	let tmpMin = Math.min(pDomain[0], pDomain[1]);
	let tmpMax = Math.max(pDomain[0], pDomain[1]);
	if (Array.isArray(pConfig.Values))
	{
		return pConfig.Values.map(toNumber).filter((pValue) => (pValue !== null) && (pValue >= tmpMin) && (pValue <= tmpMax)).sort((pLeft, pRight) => pLeft - pRight);
	}
	let tmpStep = toNumber(pConfig.Step);
	if ((tmpStep === null) || (tmpStep <= 0))
	{
		tmpStep = niceStep(tmpMax - tmpMin, toNumber(pConfig.Count) || 5);
	}
	let tmpTicks = [];
	let tmpFirst = Math.ceil((tmpMin / tmpStep) - 1e-9) * tmpStep;
	for (let tmpValue = tmpFirst; (tmpValue <= tmpMax + 1e-9) && (tmpTicks.length < 1000); tmpValue += tmpStep)
	{
		// Strip floating point fuzz (0.30000000000000004) from accumulated steps.
		tmpTicks.push(Number(tmpValue.toPrecision(12)));
	}
	return tmpTicks;
}

/**
 * @param {Array<ViewPoint>} pPoints - Polygon or polyline vertices.
 * @returns {string} The SVG points attribute ("x,y x,y ...").
 */
function formatPoints(pPoints)
{
	return pPoints.map((pPoint) => `${roundCoordinate(pPoint.X)},${roundCoordinate(pPoint.Y)}`).join(' ');
}

/**
 * The vertex average of a set of points (a good enough label anchor for the convex shapes these
 * drawings use).
 *
 * @param {Array<ViewPoint>} pPoints - Vertices.
 * @returns {ViewPoint|null} The average point, or null for no points.
 */
function centroid(pPoints)
{
	if (!Array.isArray(pPoints) || (pPoints.length < 1))
	{
		return null;
	}
	let tmpX = 0;
	let tmpY = 0;
	for (let i = 0; i < pPoints.length; i++)
	{
		tmpX += pPoints[i].X;
		tmpY += pPoints[i].Y;
	}
	return { X: roundCoordinate(tmpX / pPoints.length), Y: roundCoordinate(tmpY / pPoints.length) };
}

module.exports = (
	{
		DEFAULT_VIEWBOX,
		toNumber,
		parseViewBox,
		formatViewBox,
		roundCoordinate,
		createScale,
		roundValues,
		roundToTotal,
		clientToViewBox,
		niceStep,
		tickValues,
		formatPoints,
		centroid
	});
