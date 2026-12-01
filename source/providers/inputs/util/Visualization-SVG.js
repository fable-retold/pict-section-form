/**
 * Visualization-SVG.js
 *
 * Ingests SVG markup for a Visualization layer: parses it, strips anything executable, binds the
 * drawing's `data-region` / `data-label` elements to the current region state, and serializes the
 * result back to a string the provider composes into its drawing.
 *
 * SVG layers are content (often loaded from data), so they are always sanitized. Template layers
 * are configuration written by the form author and are not passed through here.
 */

const libGeometry = require('./Visualization-Geometry.js');

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const BLOCKED_ELEMENTS = [ 'script', 'foreignObject', 'iframe', 'object', 'embed', 'handler', 'listener' ];
const HREF_ATTRIBUTES = [ 'href', 'xlink:href' ];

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
function isScriptURL(pValue)
{
	// Browsers ignore control characters inside a URL scheme, so "java\tscript:" still runs.
	let tmpVisible = Array.from(String(pValue || '')).filter((pCharacter) => pCharacter.charCodeAt(0) > 31).join('');
	return /^\s*(javascript|vbscript|data\s*:\s*text\/html)/i.test(tmpVisible);
}

/**
 * Remove executable content from a parsed SVG tree in place.
 *
 * @param {Element} pRoot - The root element.
 */
function sanitizeTree(pRoot)
{
	for (const tmpTag of BLOCKED_ELEMENTS)
	{
		let tmpBlocked = Array.from(pRoot.getElementsByTagName(tmpTag));
		for (let i = 0; i < tmpBlocked.length; i++)
		{
			if (tmpBlocked[i].parentNode)
			{
				tmpBlocked[i].parentNode.removeChild(tmpBlocked[i]);
			}
		}
	}
	let tmpElements = [ pRoot ].concat(Array.from(pRoot.getElementsByTagName('*')));
	for (let i = 0; i < tmpElements.length; i++)
	{
		let tmpElement = tmpElements[i];
		let tmpAttributes = Array.from(tmpElement.attributes || []);
		for (let j = 0; j < tmpAttributes.length; j++)
		{
			let tmpName = tmpAttributes[j].name.toLowerCase();
			if (tmpName.indexOf('on') === 0)
			{
				tmpElement.removeAttribute(tmpAttributes[j].name);
			}
			else if ((HREF_ATTRIBUTES.indexOf(tmpName) >= 0) && isScriptURL(tmpAttributes[j].value))
			{
				tmpElement.removeAttribute(tmpAttributes[j].name);
			}
			else if ((tmpName === 'style') && /javascript:|expression\s*\(/i.test(tmpAttributes[j].value))
			{
				tmpElement.removeAttribute(tmpAttributes[j].name);
			}
		}
	}
}

/**
 * The fallback when there is no DOMParser (server-side rendering without a DOM): strip the obvious
 * executable content with patterns. Region binding needs a DOM and is skipped.
 *
 * @param {string} pMarkup - The markup.
 * @returns {string} The stripped markup.
 */
function sanitizeMarkupWithoutDOM(pMarkup)
{
	return String(pMarkup)
		.replace(/<\s*(script|foreignObject|iframe|object|embed)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
		.replace(/<\s*(script|foreignObject|iframe|object|embed)\b[^>]*\/?>/gi, '')
		.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
		.replace(/\s(xlink:)?href\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
}

/**
 * Add class tokens to an element (works on SVG elements whose className is not a string).
 *
 * @param {Element} pElement - The element.
 * @param {Array<string>} pClasses - Classes to add.
 */
function addClasses(pElement, pClasses)
{
	let tmpExisting = (pElement.getAttribute('class') || '').split(/\s+/).filter((pClass) => pClass.length > 0);
	for (let i = 0; i < pClasses.length; i++)
	{
		if (pClasses[i] && (tmpExisting.indexOf(pClasses[i]) < 0))
		{
			tmpExisting.push(pClasses[i]);
		}
	}
	pElement.setAttribute('class', tmpExisting.join(' '));
}

/**
 * Apply region state to the drawing's data-region and data-label elements.
 *
 * @param {Element} pRoot - The root element.
 * @param {RegionBinding} pBinding - The region state and handlers.
 */
function bindRegions(pRoot, pBinding)
{
	let tmpDocument = pRoot.ownerDocument;
	let tmpRegionElements = [ pRoot ].concat(Array.from(pRoot.getElementsByTagName('*'))).filter((pElement) => pElement.hasAttribute && pElement.hasAttribute('data-region'));
	for (let i = 0; i < tmpRegionElements.length; i++)
	{
		let tmpElement = tmpRegionElements[i];
		let tmpName = tmpElement.getAttribute('data-region');
		let tmpRegion = pBinding.Regions[tmpName];
		let tmpClasses = [ 'pict-viz-region' ];
		if (tmpRegion)
		{
			tmpClasses.push('pict-viz-bound');
			if (tmpRegion.Status)
			{
				tmpClasses.push(`pict-viz-status-${tmpRegion.Status}`);
			}
			if (tmpRegion.Active)
			{
				tmpClasses.push('is-active');
			}
			if (pBinding.Clickable)
			{
				tmpClasses.push('is-clickable');
				tmpElement.setAttribute('tabindex', '0');
				tmpElement.setAttribute('role', 'button');
			}
			let tmpHasTitle = Array.from(tmpElement.childNodes).some((pChild) => (pChild.nodeType === 1) && (/** @type {Element} */ (pChild).localName === 'title'));
			if (!tmpHasTitle && tmpRegion.Keys.length > 0)
			{
				let tmpTitle = tmpDocument.createElementNS(SVG_NAMESPACE, 'title');
				tmpTitle.textContent = tmpRegion.Keys.map((pKey) => `${pKey.Key}: ${pKey.Label}${pKey.Display ? ` = ${pKey.Display}${pKey.Unit}` : ''}${pKey.LimitText ? ` (${pKey.LimitText})` : ''}`).join('\n');
				tmpElement.insertBefore(tmpTitle, tmpElement.firstChild);
			}
		}
		if ((pBinding.Selected !== undefined) && (pBinding.Selected !== null) && (String(pBinding.Selected) === tmpName))
		{
			tmpClasses.push('is-selected');
		}
		addClasses(tmpElement, tmpClasses);
	}

	let tmpLabelElements = Array.from(pRoot.getElementsByTagName('*')).filter((pElement) => pElement.hasAttribute && pElement.hasAttribute('data-label'));
	for (let i = 0; i < tmpLabelElements.length; i++)
	{
		let tmpElement = tmpLabelElements[i];
		let tmpKeyState = pBinding.Labels[tmpElement.getAttribute('data-label')];
		if (!tmpKeyState)
		{
			continue;
		}
		tmpElement.textContent = tmpKeyState.LabelText;
		addClasses(tmpElement, [ 'pict-viz-label', tmpKeyState.Status ? `pict-viz-status-${tmpKeyState.Status}` : '', tmpKeyState.Active ? 'is-active' : '' ]);
	}
}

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
function prepareSVG(pMarkup, pBinding, pDOM)
{
	if ((typeof pMarkup !== 'string') || (pMarkup.trim().length < 1))
	{
		return { Markup: '', ViewBox: null, Error: null };
	}
	let tmpDOMParser = (pDOM && pDOM.DOMParser) || ((typeof DOMParser !== 'undefined') ? DOMParser : null);
	let tmpXMLSerializer = (pDOM && pDOM.XMLSerializer) || ((typeof XMLSerializer !== 'undefined') ? XMLSerializer : null);

	let tmpTrimmed = pMarkup.trim().replace(/^<\?xml[^>]*>\s*/i, '').replace(/^<!DOCTYPE[^>]*>\s*/i, '');
	let tmpIsDocument = /^<svg[\s>]/i.test(tmpTrimmed);

	if (!tmpDOMParser || !tmpXMLSerializer)
	{
		let tmpViewBox = null;
		let tmpViewBoxMatch = tmpIsDocument ? /<svg[^>]*\sviewBox\s*=\s*["']([^"']+)["']/i.exec(tmpTrimmed) : null;
		if (tmpViewBoxMatch)
		{
			tmpViewBox = libGeometry.parseViewBox(tmpViewBoxMatch[1]);
		}
		return { Markup: sanitizeMarkupWithoutDOM(tmpTrimmed), ViewBox: tmpViewBox, Error: null };
	}

	let tmpSource = tmpIsDocument ? tmpTrimmed : `<svg xmlns="${SVG_NAMESPACE}">${tmpTrimmed}</svg>`;
	if (tmpIsDocument && !/^<svg[^>]*\sxmlns\s*=/i.test(tmpSource))
	{
		tmpSource = tmpSource.replace(/^<svg/i, `<svg xmlns="${SVG_NAMESPACE}"`);
	}
	let tmpParsed = new tmpDOMParser().parseFromString(tmpSource, 'image/svg+xml');
	let tmpRoot = tmpParsed && tmpParsed.documentElement;
	if (!tmpRoot || (tmpRoot.localName !== 'svg') || (tmpParsed.getElementsByTagName('parsererror').length > 0))
	{
		return { Markup: '', ViewBox: null, Error: 'The SVG markup could not be parsed.' };
	}

	sanitizeTree(tmpRoot);
	if (pBinding)
	{
		bindRegions(tmpRoot, pBinding);
	}

	let tmpSerializer = new tmpXMLSerializer();
	if (!tmpIsDocument)
	{
		let tmpMarkup = '';
		let tmpChildren = Array.from(tmpRoot.childNodes);
		for (let i = 0; i < tmpChildren.length; i++)
		{
			tmpMarkup += tmpSerializer.serializeToString(tmpChildren[i]);
		}
		return { Markup: stripNamespaceNoise(tmpMarkup), ViewBox: null, Error: null };
	}

	let tmpViewBox = tmpRoot.hasAttribute('viewBox') ? libGeometry.parseViewBox(tmpRoot.getAttribute('viewBox')) : null;
	return { Markup: stripNamespaceNoise(tmpSerializer.serializeToString(tmpRoot)), ViewBox: tmpViewBox, Error: null };
}

/**
 * XMLSerializer repeats the SVG namespace on every top-level child of a fragment; inside an inline
 * <svg> in HTML it is redundant.
 *
 * @param {string} pMarkup - Serialized markup.
 * @returns {string} The markup without redundant SVG namespace declarations on child elements.
 */
function stripNamespaceNoise(pMarkup)
{
	return pMarkup.replace(/(<(?!svg[\s>])[a-zA-Z][\w:-]*)\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '$1');
}

/**
 * Size a nested <svg> document so it fills the drawing: its own viewBox maps itself into the box.
 *
 * @param {string} pMarkup - Serialized root <svg> markup.
 * @param {import('./Visualization-Geometry.js').ViewBox} pBox - The box to fill, in the drawing's coordinates.
 * @returns {string} The markup with x, y, width and height set on the root element.
 */
function fitNestedSVG(pMarkup, pBox)
{
	let tmpOpenTagEnd = pMarkup.indexOf('>');
	if ((tmpOpenTagEnd < 0) || !/^<svg[\s>]/i.test(pMarkup))
	{
		return pMarkup;
	}
	let tmpOpenTag = pMarkup.substring(0, tmpOpenTagEnd)
		.replace(/\s(x|y|width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
	let tmpSelfClosing = /\/\s*$/.test(tmpOpenTag);
	if (tmpSelfClosing)
	{
		tmpOpenTag = tmpOpenTag.replace(/\/\s*$/, '');
	}
	return `${tmpOpenTag} x="${pBox.X}" y="${pBox.Y}" width="${pBox.Width}" height="${pBox.Height}"${tmpSelfClosing ? '/' : ''}${pMarkup.substring(tmpOpenTagEnd)}`;
}

/**
 * Escape text for use inside an XML/HTML attribute or text node.
 *
 * @param {any} pValue - The value.
 * @returns {string} The escaped string.
 */
function escapeXML(pValue)
{
	return String((pValue === null) || (pValue === undefined) ? '' : pValue)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

module.exports = (
	{
		SVG_NAMESPACE,
		isScriptURL,
		sanitizeMarkupWithoutDOM,
		prepareSVG,
		fitNestedSVG,
		escapeXML
	});
