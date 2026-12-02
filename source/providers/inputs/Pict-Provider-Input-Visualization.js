/**
 * Pict-Provider-Input-Visualization.js
 *
 * A pict-section-form input type for interactive, data-bound drawings. One descriptor describes a
 * drawing as a stack of layers in one coordinate system:
 *
 *   - Image layers (PNG, JPEG, SVG files, data URIs) and SVG layers (markup, sanitized) as the basis,
 *   - Template layers (pict templates producing SVG) for overlays, annotations and handles,
 *   - Panels (pict templates producing HTML) above or below the drawing for legends and explanations.
 *
 * Scales map form values into the drawing (Linear, Ternary, Identity); Geometry entries apply them
 * to data (points, vertex lists, spans, axis ticks) and hand templates ready-to-draw coordinates.
 * Regions bind the basis drawing's `data-region` / `data-label` elements to values, with a status
 * per key from limits or from a solver. Layers and panels show or hide on solver results.
 *
 * The drawing is also an input: dragging a handle or clicking to place writes the values its
 * geometry is bound to; clicking a selectable element writes the input's own value. Every write
 * runs the form's solvers and remarshals, so overlays react to the change. The drawing never
 * decides anything itself; solvers decide, the drawing shows.
 *
 * Descriptor shape (see docs/input_providers/017-visualization.md for the full reference):
 *
 *   PictForm:
 *   {
 *     InputType: 'Visualization',
 *     Visualization:
 *     {
 *       ViewBox: '0 0 1000 600',
 *       Scales:   { Mix: { Type: 'Ternary', Corners: { A: [..], B: [..], C: [..] } } },
 *       Geometry: { Sample: { Scale: 'Mix', Point: [ 'Mix.A', 'Mix.B', 'Mix.C' ], Round: 0 } },
 *       Layers:   [ { Hash: 'Basis', Type: 'SVG', Markup: '<svg ...>' }, { Hash: 'Marker', Type: 'Template', Template: '...' } ],
 *       Interaction: { Pick: 'Sample' }
 *     }
 *   }
 */

const libPictSectionInputExtension = require('../Pict-Provider-InputExtension.js');

const libCSS = require('./Pict-Provider-Input-Visualization-CSS.js');
const libGeometry = require('./util/Visualization-Geometry.js');
const libRegions = require('./util/Visualization-Regions.js');
const libSVG = require('./util/Visualization-SVG.js');

const PROVIDER_HASH = 'Pict-Input-Visualization';

const MODE_RANK = { interactive: 1, static: 2, print: 3 };

/** @type {Record<string, any>} */
const _DefaultProviderConfiguration = (
{
	ProviderIdentifier: PROVIDER_HASH,

	AutoInitialize: true,
	AutoInitializeOrdinal: 0,

	AutoSolveWithApp: false
});

const _FrameTemplates =
{
	'Pict-Input-Visualization-Frame': /*html*/`<div class="pict-viz-frame" data-pict-viz-result="{~D:Record.ResultClass~}">{~TS:Pict-Input-Visualization-Panel:Record.PanelsBefore~}<svg class="pict-viz-svg{~D:Record.SVGClass~}" xmlns="http://www.w3.org/2000/svg" viewBox="{~D:Record.ViewBoxAttribute~}" preserveAspectRatio="{~D:Record.PreserveAspectRatio~}" role="img" aria-label="{~D:Record.Title~}"{~D:Record.SVGStyle~}><title>{~D:Record.Title~}</title>{~TS:Pict-Input-Visualization-Layer:Record.Layers~}</svg>{~TS:Pict-Input-Visualization-Panel:Record.PanelsAfter~}{~TS:Pict-Input-Visualization-Error:Record.Errors~}</div>`,
	'Pict-Input-Visualization-Layer': /*html*/`<g class="pict-viz-layer{~D:Record.Classes~}" data-pict-viz-layer="{~D:Record.Hash~}"{~D:Record.OpacityAttribute~}>{~D:Record.Content~}</g>`,
	'Pict-Input-Visualization-Panel': /*html*/`<div class="pict-viz-panel{~D:Record.Classes~}" data-pict-viz-panel="{~D:Record.Hash~}">{~D:Record.Content~}</div>`,
	'Pict-Input-Visualization-Error': /*html*/`<div class="pict-viz-error">{~D:Record.Message~}</div>`,
	'Pict-Input-Visualization-Editor': /*html*/`<div class="pict-viz-editor" role="group" aria-label="{~D:Record.Title~}">{~TS:Pict-Input-Visualization-Editor-Row:Record.Rows~}</div>`,
	'Pict-Input-Visualization-Editor-Row': /*html*/`<label class="pict-viz-editor-row pict-viz-status-{~D:Record.Status~}{~D:Record.ActiveClass~}" data-pict-viz-key="{~D:Record.Key~}"><span class="pict-viz-editor-key">{~D:Record.Key~}</span><span class="pict-viz-editor-label">{~D:Record.Label~}</span><span class="pict-viz-editor-entry"><input type="number" step="any" inputmode="decimal" value="{~D:Record.ValueAttribute~}" data-pict-viz-editor="{~D:Record.Key~}" aria-label="{~D:Record.Label~}" onfocus="{~D:Record.Provider~}.focusKey('{~D:Record.Input~}', '{~D:Record.Key~}')" onblur="{~D:Record.Provider~}.focusKey('{~D:Record.Input~}', null)" onchange="{~D:Record.Provider~}.editKey('{~D:Record.Input~}', '{~D:Record.Key~}', this.value)"><span class="pict-viz-editor-unit">{~D:Record.Unit~}</span></span><span class="pict-viz-editor-limit">{~D:Record.LimitText~}</span></label>`,
	'Pict-Input-Visualization-Readout': /*html*/`<table class="pict-viz-readout"><thead><tr><th></th><th>{~D:Record.Title~}</th><th>Value</th><th>Limit</th><th>Result</th></tr></thead><tbody>{~TS:Pict-Input-Visualization-Readout-Row:Record.Rows~}</tbody></table>`,
	'Pict-Input-Visualization-Readout-Row': /*html*/`<tr class="pict-viz-status-{~D:Record.Status~}"><td class="pict-viz-editor-key">{~D:Record.Key~}</td><td>{~D:Record.Label~}</td><td>{~D:Record.Display:—~}{~D:Record.UnitIfValue~}</td><td>{~D:Record.LimitText~}</td><td>{~D:Record.StatusLabel~}</td></tr>`
};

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
class PictInputVisualization extends libPictSectionInputExtension
{
	/**
	 * @param {import('fable')} pFable - The Fable/Pict instance.
	 * @param {Record<string, any>} [pOptions] - Provider options.
	 * @param {string} [pServiceHash] - The service hash.
	 */
	constructor(pFable, pOptions, pServiceHash)
	{
		let tmpOptions = Object.assign({}, JSON.parse(JSON.stringify(_DefaultProviderConfiguration)), pOptions);
		super(pFable, tmpOptions, pServiceHash);

		/** @type {any} */
		this.pict;
		/** @type {any} */
		this.log;

		/** @type {Record<string, VisualizationInstance>} */
		this.instances = {};

		/** @type {Record<string, string>} */
		this._registeredAuthorTemplates = {};

		this._focusTrackingInstalled = false;

		if (this.pict && this.pict.CSSMap && (typeof this.pict.CSSMap.addCSS === 'function'))
		{
			this.pict.CSSMap.addCSS('Pict-Input-Visualization-CSS', libCSS, 500);
		}
		if (this.pict && this.pict.TemplateProvider)
		{
			for (const tmpTemplateHash of Object.keys(_FrameTemplates))
			{
				if (!this.pict.TemplateProvider.templates[tmpTemplateHash])
				{
					this.pict.TemplateProvider.addTemplate(tmpTemplateHash, _FrameTemplates[tmpTemplateHash], 'Pict-Input-Visualization frame');
				}
			}
		}
	}

	// ------------------------------------------------------------------
	// Addressing
	// ------------------------------------------------------------------

	/**
	 * @param {string} pRawHTMLID - The RawHTMLID of the input.
	 * @returns {string} The selector of the element the drawing renders into.
	 */
	getContentDisplayHTMLID(pRawHTMLID)
	{
		return `#DISPLAY-FOR-${pRawHTMLID}`;
	}

	/**
	 * @returns {string} The browser address of this provider, for inline handlers.
	 */
	getBrowserAddress()
	{
		let tmpPictAddress = (this.pict && this.pict.browserAddress) ? this.pict.browserAddress : 'window._Pict';
		return `${tmpPictAddress}.providers['${PROVIDER_HASH}']`;
	}

	/**
	 * @param {Object} pView - The form view.
	 * @returns {Object} The object form addresses resolve against.
	 */
	_getDataRoot(pView)
	{
		if (pView && (typeof pView.getMarshalDestinationObject === 'function'))
		{
			let tmpRoot = pView.getMarshalDestinationObject();
			if (tmpRoot && (typeof tmpRoot === 'object'))
			{
				return tmpRoot;
			}
		}
		return this.pict.AppData;
	}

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
	buildScope(pView, pInput, pRow)
	{
		let tmpVisualization = (pInput && pInput.PictForm && pInput.PictForm.Visualization) || {};
		let tmpRoot = (typeof tmpVisualization.Root === 'string') ? tmpVisualization.Root.trim().replace(/\.$/, '') : '';
		return { IsVisualizationScope: true, View: pView || null, Row: (pRow && (typeof pRow === 'object')) ? pRow : null, Prefix: tmpRoot };
	}

	/**
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @returns {VisualizationScope} The instance's scope, with its row record looked up afresh (rows move).
	 */
	scopeForInstance(pInstance)
	{
		let tmpRowRecord = null;
		if (pInstance.Row && pInstance.View && (typeof pInstance.View.getTabularRecordData === 'function'))
		{
			tmpRowRecord = pInstance.View.getTabularRecordData(pInstance.Row.GroupIndex, pInstance.Row.RowIndex) || null;
		}
		return this.buildScope(pInstance.View, pInstance.Input, tmpRowRecord);
	}

	/**
	 * @param {any} pScopeOrView - A scope, or a bare form view (treated as a form-level scope).
	 * @returns {VisualizationScope} A scope.
	 */
	_asScope(pScopeOrView)
	{
		if (pScopeOrView && pScopeOrView.IsVisualizationScope)
		{
			return pScopeOrView;
		}
		return { IsVisualizationScope: true, View: pScopeOrView || null, Row: null, Prefix: '' };
	}

	/**
	 * @param {any} pScopeOrView - A scope or view.
	 * @returns {Object} The object a scope's addresses are relative to (the row or the form, under Root).
	 */
	getScopeData(pScopeOrView)
	{
		let tmpScope = this._asScope(pScopeOrView);
		let tmpBase = tmpScope.Row || this._getDataRoot(tmpScope.View);
		if (!tmpScope.Prefix)
		{
			return tmpBase;
		}
		let tmpData = this.pict.manifest.getValueAtAddress(tmpBase, tmpScope.Prefix);
		return (tmpData && (typeof tmpData === 'object')) ? tmpData : {};
	}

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
	resolveValue(pScopeOrView, pAddress, pBase)
	{
		if (typeof pAddress !== 'string')
		{
			return pAddress;
		}
		let tmpAddress = pAddress.trim();
		if (tmpAddress.length < 1)
		{
			return undefined;
		}
		if (tmpAddress.indexOf('AppData.') === 0)
		{
			return this.pict.manifest.getValueAtAddress(this.pict.AppData, tmpAddress.substring(8));
		}
		if (pBase && (typeof pBase === 'object'))
		{
			return this.pict.manifest.getValueAtAddress(pBase, tmpAddress);
		}
		let tmpScope = this._asScope(pScopeOrView);
		let tmpScopedAddress = tmpScope.Prefix ? `${tmpScope.Prefix}.${tmpAddress}` : tmpAddress;
		if (tmpScope.Row)
		{
			return this.pict.manifest.getValueAtAddress(tmpScope.Row, tmpScopedAddress);
		}
		return this.pict.manifest.getValueByHash(this._getDataRoot(tmpScope.View), tmpScopedAddress);
	}

	/**
	 * Write a value, with the same addressing rules as resolveValue.
	 *
	 * @param {any} pScopeOrView - A scope, or a bare form view.
	 * @param {string} pAddress - The address.
	 * @param {any} pValue - The value.
	 * @param {Object} [pBase] - An item for relative addresses.
	 * @returns {boolean} True when written.
	 */
	writeValue(pScopeOrView, pAddress, pValue, pBase)
	{
		if ((typeof pAddress !== 'string') || (pAddress.trim().length < 1))
		{
			return false;
		}
		let tmpAddress = pAddress.trim();
		if (tmpAddress.indexOf('AppData.') === 0)
		{
			return this.pict.manifest.setValueAtAddress(this.pict.AppData, tmpAddress.substring(8), pValue);
		}
		if (pBase && (typeof pBase === 'object'))
		{
			return this.pict.manifest.setValueAtAddress(pBase, tmpAddress, pValue);
		}
		let tmpScope = this._asScope(pScopeOrView);
		let tmpScopedAddress = tmpScope.Prefix ? `${tmpScope.Prefix}.${tmpAddress}` : tmpAddress;
		if (tmpScope.Row)
		{
			return this.pict.manifest.setValueAtAddress(tmpScope.Row, tmpScopedAddress, pValue);
		}
		return this.pict.manifest.setValueByHash(this._getDataRoot(tmpScope.View), tmpScopedAddress, pValue);
	}

	/**
	 * Truthiness for visibility flags written by solvers: 0, '0', '', 'false', false, null,
	 * undefined, an empty array and an empty object are all false.
	 *
	 * @param {any} pValue - The value.
	 * @returns {boolean} The flag.
	 */
	isTruthy(pValue)
	{
		if ((pValue === null) || (pValue === undefined) || (pValue === false))
		{
			return false;
		}
		if (Array.isArray(pValue))
		{
			return pValue.length > 0;
		}
		if (typeof pValue === 'object')
		{
			if ((typeof pValue.toFixed === 'function') && (typeof pValue.toString === 'function'))
			{
				return libGeometry.toNumber(pValue.toString()) !== 0;
			}
			return Object.keys(pValue).length > 0;
		}
		if (typeof pValue === 'string')
		{
			let tmpTrimmed = pValue.trim().toLowerCase();
			if ((tmpTrimmed === '') || (tmpTrimmed === 'false'))
			{
				return false;
			}
			let tmpNumber = libGeometry.toNumber(tmpTrimmed);
			return (tmpNumber === null) ? true : (tmpNumber !== 0);
		}
		if (typeof pValue === 'number')
		{
			return pValue !== 0;
		}
		return Boolean(pValue);
	}

	// ------------------------------------------------------------------
	// Configuration
	// ------------------------------------------------------------------

	/**
	 * The effective configuration: the descriptor's Visualization block with the active variant
	 * (if any) laid over it. A variant replaces top-level properties wholesale, except Scales,
	 * Geometry, Templates and Regions, which merge one level deep.
	 *
	 * @param {Object} pView - The form view.
	 * @param {Object} pInput - The input descriptor.
	 * @returns {Record<string, any>} The configuration.
	 */
	getConfiguration(pView, pInput)
	{
		let tmpBase = (pInput && pInput.PictForm && pInput.PictForm.Visualization && (typeof pInput.PictForm.Visualization === 'object')) ? pInput.PictForm.Visualization : {};
		let tmpConfiguration = Object.assign({}, tmpBase);
		tmpConfiguration.ActiveVariant = '';

		let tmpVariants = tmpBase.Variants;
		if (!tmpVariants || (typeof tmpVariants !== 'object'))
		{
			return tmpConfiguration;
		}
		let tmpMap = tmpVariants.Map;
		if (tmpVariants.MapAddress)
		{
			let tmpResolvedMap = this.resolveValue(pView, tmpVariants.MapAddress);
			if (tmpResolvedMap && (typeof tmpResolvedMap === 'object'))
			{
				tmpMap = tmpResolvedMap;
			}
		}
		if (!tmpMap || (typeof tmpMap !== 'object'))
		{
			return tmpConfiguration;
		}
		let tmpVariantKey = tmpVariants.Address ? this.resolveValue(pView, tmpVariants.Address) : undefined;
		if (((tmpVariantKey === undefined) || (tmpVariantKey === null) || (tmpVariantKey === '') || !tmpMap[tmpVariantKey]) && tmpVariants.Default)
		{
			tmpVariantKey = tmpVariants.Default;
		}
		let tmpVariant = ((tmpVariantKey !== undefined) && (tmpVariantKey !== null)) ? tmpMap[tmpVariantKey] : null;
		if (!tmpVariant || (typeof tmpVariant !== 'object'))
		{
			return tmpConfiguration;
		}
		for (const tmpProperty of Object.keys(tmpVariant))
		{
			if ([ 'Scales', 'Geometry', 'Templates', 'Regions' ].indexOf(tmpProperty) >= 0)
			{
				tmpConfiguration[tmpProperty] = Object.assign({}, tmpConfiguration[tmpProperty] || {}, tmpVariant[tmpProperty] || {});
			}
			else
			{
				tmpConfiguration[tmpProperty] = tmpVariant[tmpProperty];
			}
		}
		tmpConfiguration.ActiveVariant = String(tmpVariantKey);
		return tmpConfiguration;
	}

	/**
	 * Register the author's named sub-templates (for {~TS:~} inside layers) once each.
	 *
	 * @param {Record<string, any>} pConfiguration - The configuration.
	 */
	registerAuthorTemplates(pConfiguration)
	{
		let tmpTemplates = pConfiguration.Templates;
		if (!tmpTemplates || (typeof tmpTemplates !== 'object') || !this.pict.TemplateProvider)
		{
			return;
		}
		for (const tmpTemplateHash of Object.keys(tmpTemplates))
		{
			let tmpTemplate = tmpTemplates[tmpTemplateHash];
			if (typeof tmpTemplate !== 'string')
			{
				continue;
			}
			if (this._registeredAuthorTemplates[tmpTemplateHash] === tmpTemplate)
			{
				continue;
			}
			if ((this._registeredAuthorTemplates[tmpTemplateHash] === undefined) && this.pict.TemplateProvider.templates[tmpTemplateHash])
			{
				this.log.warn(`[${PROVIDER_HASH}] Template [${tmpTemplateHash}] already exists outside this input; not overriding it.`);
				this._registeredAuthorTemplates[tmpTemplateHash] = tmpTemplate;
				continue;
			}
			this.pict.TemplateProvider.addTemplate(tmpTemplateHash, tmpTemplate, `${PROVIDER_HASH} author template`);
			this._registeredAuthorTemplates[tmpTemplateHash] = tmpTemplate;
		}
	}

	/**
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @param {Record<string, any>} pConfiguration - The configuration.
	 * @returns {string} 'interactive', 'static' or 'print': the strictest of the slot's
	 *   data-pict-viz-mode (set by the form theme's template) and the configured Mode.
	 */
	resolveMode(pInstance, pConfiguration)
	{
		let tmpMode = 'interactive';
		let tmpSlot = this._getSlotElement(pInstance);
		let tmpSlotMode = (tmpSlot && (typeof tmpSlot.getAttribute === 'function')) ? tmpSlot.getAttribute('data-pict-viz-mode') : null;
		for (const tmpCandidate of [ tmpSlotMode, pConfiguration.Mode ])
		{
			if (tmpCandidate && MODE_RANK[tmpCandidate] && (MODE_RANK[tmpCandidate] > MODE_RANK[tmpMode]))
			{
				tmpMode = tmpCandidate;
			}
		}
		return tmpMode;
	}

	// ------------------------------------------------------------------
	// Geometry
	// ------------------------------------------------------------------

	/**
	 * Build every configured scale.
	 *
	 * @param {Object} pView - The form view.
	 * @param {Record<string, any>} pConfiguration - The configuration.
	 * @param {Array<string>} pErrors - Collects configuration problems.
	 * @returns {Record<string, import('./util/Visualization-Geometry.js').VisualizationScale>} Scales by hash.
	 */
	buildScales(pView, pConfiguration, pErrors)
	{
		/** @type {Record<string, any>} */
		let tmpScales = {};
		let tmpConfigured = (pConfiguration.Scales && (typeof pConfiguration.Scales === 'object')) ? pConfiguration.Scales : {};
		for (const tmpScaleHash of Object.keys(tmpConfigured))
		{
			let tmpScale = libGeometry.createScale(tmpConfigured[tmpScaleHash], (pAddress) => this.resolveValue(pView, pAddress));
			if (tmpScale)
			{
				tmpScales[tmpScaleHash] = tmpScale;
			}
			else
			{
				pErrors.push(`Scale [${tmpScaleHash}] could not be built from its configuration (or its domain is empty).`);
			}
		}
		return tmpScales;
	}

	/**
	 * Map a list of coordinate sources (literals or addresses) through a scale.
	 *
	 * @param {Object} pView - The form view.
	 * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
	 * @param {Array<any>} pSources - One source per scale dimension.
	 * @param {Object} [pBase] - Base object for relative addresses.
	 * @returns {{ Values: Array<number|null>, Point: import('./util/Visualization-Geometry.js').ViewPoint|null }} The values and the mapped point.
	 */
	mapSources(pView, pScale, pSources, pBase)
	{
		let tmpValues = pSources.map((pSource) => libGeometry.toNumber(this.resolveValue(pView, pSource, pBase)));
		let tmpPoint = (tmpValues.some((pValue) => pValue === null)) ? null : pScale.forward(tmpValues);
		return { Values: tmpValues, Point: tmpPoint };
	}

	/**
	 * Map data values (not addresses) through a scale.
	 *
	 * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
	 * @param {Array<any>} pValues - One value per scale dimension.
	 * @returns {import('./util/Visualization-Geometry.js').ViewPoint|null} The mapped point.
	 */
	mapValues(pScale, pValues)
	{
		let tmpValues = pValues.map((pValue) => libGeometry.toNumber(pValue));
		return (tmpValues.some((pValue) => pValue === null)) ? null : pScale.forward(tmpValues);
	}

	/**
	 * Turn a vertex (an array in scale order, or an object read through VertexFields) into the
	 * scale's coordinate values. Vertices are data, so their values are never read as addresses.
	 *
	 * @param {any} pVertex - The vertex.
	 * @param {Array<string>} [pVertexFields] - Field names for object vertices.
	 * @returns {Array<any>|null} The values, or null.
	 */
	_vertexSources(pVertex, pVertexFields)
	{
		if (Array.isArray(pVertex))
		{
			return pVertex;
		}
		if (pVertex && (typeof pVertex === 'object') && Array.isArray(pVertexFields))
		{
			return pVertexFields.map((pField) => pVertex[pField]);
		}
		return null;
	}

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
	buildGeometryEntry(pView, pHash, pSpecification, pScale, pItem, pIndex, pViz)
	{
		let tmpBase = pItem || null;
		let tmpEntry = { Hash: pHash, Index: pIndex, Item: pItem, Viz: pViz, Valid: true };

		if (Array.isArray(pSpecification.Point))
		{
			let tmpMapped = this.mapSources(pView, pScale, pSpecification.Point, tmpBase);
			tmpEntry.Values = tmpMapped.Values;
			if (tmpMapped.Point)
			{
				tmpEntry.X = libGeometry.roundCoordinate(tmpMapped.Point.X);
				tmpEntry.Y = libGeometry.roundCoordinate(tmpMapped.Point.Y);
			}
			else
			{
				tmpEntry.Valid = false;
			}
			tmpEntry.Draggable = (pSpecification.Draggable === true) && pSpecification.Point.some((pSource) => typeof pSource === 'string');
		}

		if (pSpecification.Vertices !== undefined)
		{
			let tmpVertices = (typeof pSpecification.Vertices === 'string') ? this.resolveValue(pView, pSpecification.Vertices, tmpBase) : pSpecification.Vertices;
			let tmpPoints = [];
			if (Array.isArray(tmpVertices))
			{
				for (let i = 0; i < tmpVertices.length; i++)
				{
					let tmpVertexValues = this._vertexSources(tmpVertices[i], pSpecification.VertexFields);
					let tmpPoint = tmpVertexValues ? this.mapValues(pScale, tmpVertexValues) : null;
					if (tmpPoint)
					{
						tmpPoints.push(tmpPoint);
					}
				}
			}
			tmpEntry.Vertices = tmpPoints.map((pPoint) => ({ X: libGeometry.roundCoordinate(pPoint.X), Y: libGeometry.roundCoordinate(pPoint.Y) }));
			tmpEntry.Points = libGeometry.formatPoints(tmpPoints);
			let tmpCentroid = libGeometry.centroid(tmpPoints);
			if (tmpCentroid)
			{
				tmpEntry.CX = tmpCentroid.X;
				tmpEntry.CY = tmpCentroid.Y;
			}
			if (tmpPoints.length < 2)
			{
				tmpEntry.Valid = false;
			}
		}

		if (Array.isArray(pSpecification.Start) && Array.isArray(pSpecification.End))
		{
			let tmpStart = this.mapSources(pView, pScale, pSpecification.Start, tmpBase).Point;
			let tmpEnd = this.mapSources(pView, pScale, pSpecification.End, tmpBase).Point;
			if (tmpStart && tmpEnd)
			{
				tmpEntry.X1 = libGeometry.roundCoordinate(tmpStart.X);
				tmpEntry.Y1 = libGeometry.roundCoordinate(tmpStart.Y);
				tmpEntry.X2 = libGeometry.roundCoordinate(tmpEnd.X);
				tmpEntry.Y2 = libGeometry.roundCoordinate(tmpEnd.Y);
				tmpEntry.RectX = Math.min(tmpEntry.X1, tmpEntry.X2);
				tmpEntry.RectY = Math.min(tmpEntry.Y1, tmpEntry.Y2);
				tmpEntry.RectWidth = libGeometry.roundCoordinate(Math.abs(tmpEntry.X2 - tmpEntry.X1));
				tmpEntry.RectHeight = libGeometry.roundCoordinate(Math.abs(tmpEntry.Y2 - tmpEntry.Y1));
				tmpEntry.MidX = libGeometry.roundCoordinate((tmpEntry.X1 + tmpEntry.X2) / 2);
				tmpEntry.MidY = libGeometry.roundCoordinate((tmpEntry.Y1 + tmpEntry.Y2) / 2);
			}
			else
			{
				tmpEntry.Valid = false;
			}
		}

		return tmpEntry;
	}

	/**
	 * Tick marks along one axis of a Linear scale.
	 *
	 * @param {Record<string, any>} pSpecification - { Scale, Ticks: { Axis, Count|Step|Values, Decimals, Prefix, Suffix } }.
	 * @param {import('./util/Visualization-Geometry.js').VisualizationScale} pScale - The scale.
	 * @param {Record<string, any>} pViz - The shared Viz record.
	 * @returns {Array<Record<string, any>>} One entry per tick: { Value, Label, X, Y, Index }.
	 */
	buildTicks(pSpecification, pScale, pViz)
	{
		if (!pScale || (pScale.Type !== 'Linear'))
		{
			return [];
		}
		let tmpTicks = pSpecification.Ticks || {};
		let tmpAxisName = (tmpTicks.Axis === 'Y') ? 'Y' : 'X';
		let tmpOtherName = (tmpAxisName === 'X') ? 'Y' : 'X';
		let tmpAxis = pScale.Axes[tmpAxisName];
		let tmpBaseline = pScale.Axes[tmpOtherName].Domain[0];
		let tmpDecimals = libGeometry.toNumber(tmpTicks.Decimals);
		return libGeometry.tickValues(tmpAxis.Domain, tmpTicks).map((pValue, pIndex) =>
		{
			let tmpValues = (tmpAxisName === 'X') ? [ pValue, tmpBaseline ] : [ tmpBaseline, pValue ];
			let tmpPoint = pScale.forward(tmpValues);
			let tmpLabel = (tmpDecimals !== null) ? pValue.toFixed(tmpDecimals) : String(pValue);
			return (
				{
					Index: pIndex,
					Value: pValue,
					Label: `${tmpTicks.Prefix || ''}${tmpLabel}${tmpTicks.Suffix || ''}`,
					X: libGeometry.roundCoordinate(tmpPoint.X),
					Y: libGeometry.roundCoordinate(tmpPoint.Y),
					Viz: pViz
				});
		});
	}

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
	buildGeometry(pView, pConfiguration, pScales, pViz, pErrors)
	{
		/** @type {Record<string, any>} */
		let tmpGeometry = {};
		/** @type {Record<string, Array<any>>} */
		let tmpSources = {};
		let tmpConfigured = (pConfiguration.Geometry && (typeof pConfiguration.Geometry === 'object')) ? pConfiguration.Geometry : {};
		for (const tmpHash of Object.keys(tmpConfigured))
		{
			let tmpSpecification = tmpConfigured[tmpHash];
			if (!tmpSpecification || (typeof tmpSpecification !== 'object'))
			{
				continue;
			}
			let tmpScale = tmpSpecification.Scale ? pScales[tmpSpecification.Scale] : libGeometry.createScale({ Type: 'Identity' });
			if (!tmpScale)
			{
				pErrors.push(`Geometry [${tmpHash}] uses scale [${tmpSpecification.Scale}], which is not defined.`);
				continue;
			}
			if (tmpSpecification.Ticks)
			{
				tmpGeometry[tmpHash] = this.buildTicks(tmpSpecification, tmpScale, pViz);
				continue;
			}
			if (tmpSpecification.From)
			{
				let tmpRows = this.resolveValue(pView, tmpSpecification.From);
				if (tmpRows && (typeof tmpRows === 'object') && !Array.isArray(tmpRows))
				{
					tmpRows = Object.keys(tmpRows).map((pKey) => tmpRows[pKey]);
				}
				tmpRows = Array.isArray(tmpRows) ? tmpRows : [];
				tmpSources[tmpHash] = tmpRows;
				let tmpEntries = [];
				for (let i = 0; i < tmpRows.length; i++)
				{
					let tmpRow = (tmpRows[i] && (typeof tmpRows[i] === 'object')) ? tmpRows[i] : { Value: tmpRows[i] };
					let tmpEntry = this.buildGeometryEntry(pView, tmpHash, tmpSpecification, tmpScale, tmpRow, i, pViz);
					if (tmpEntry.Valid || (tmpSpecification.KeepInvalid === true))
					{
						tmpEntries.push(tmpEntry);
					}
				}
				if (libGeometry.toNumber(tmpSpecification.Last) !== null)
				{
					tmpEntries = tmpEntries.slice(-Math.max(0, libGeometry.toNumber(tmpSpecification.Last)));
				}
				tmpGeometry[tmpHash] = tmpEntries;
				continue;
			}
			tmpGeometry[tmpHash] = this.buildGeometryEntry(pView, tmpHash, tmpSpecification, tmpScale, null, 0, pViz);
		}
		return { Geometry: tmpGeometry, Sources: tmpSources };
	}

	// ------------------------------------------------------------------
	// Rendering
	// ------------------------------------------------------------------

	/**
	 * @param {VisualizationInstance|Object} pInstanceOrInput - An instance (or, for a form-level drawing, its input descriptor).
	 * @returns {any} The slot element, or null when it is not in the DOM.
	 */
	_getSlotElement(pInstanceOrInput)
	{
		if (!pInstanceOrInput || !this.pict.ContentAssignment)
		{
			return null;
		}
		let tmpSelector = pInstanceOrInput.SlotSelector;
		if (!tmpSelector)
		{
			if (!pInstanceOrInput.Macro)
			{
				return null;
			}
			tmpSelector = this.getContentDisplayHTMLID(pInstanceOrInput.Macro.RawHTMLID);
		}
		let tmpElements = this.pict.ContentAssignment.getElement(tmpSelector);
		if (tmpElements && (typeof tmpElements.length === 'number') && (tmpElements.length > 0))
		{
			return tmpElements[0];
		}
		return null;
	}

	/**
	 * @param {Record<string, any>} pEntry - A layer or panel configuration.
	 * @param {Object} pView - The form view.
	 * @returns {boolean} True when its VisibleWhen / HiddenWhen flags allow it.
	 */
	isEntryVisible(pEntry, pView)
	{
		if (pEntry.VisibleWhen && !this.isTruthy(this.resolveValue(pView, pEntry.VisibleWhen)))
		{
			return false;
		}
		if (pEntry.HiddenWhen && this.isTruthy(this.resolveValue(pView, pEntry.HiddenWhen)))
		{
			return false;
		}
		return true;
	}

	/**
	 * @param {Record<string, any>} pEntry - A layer or panel configuration.
	 * @param {string} pMode - The render mode.
	 * @returns {string|null} Extra classes for the entry's media, or null to leave the entry out.
	 */
	mediaClasses(pEntry, pMode)
	{
		let tmpMedia = pEntry.Media || 'all';
		if (tmpMedia === 'screen')
		{
			return (pMode === 'print') ? null : ' pict-viz-media-screen';
		}
		if (tmpMedia === 'print')
		{
			return ' pict-viz-media-print';
		}
		return '';
	}

	/**
	 * @param {Record<string, any>} pEntry - A layer or panel configuration.
	 * @param {string} pMediaClasses - Its media classes.
	 * @param {string} pKind - 'layer' or 'panel'.
	 * @returns {string} The class suffix for the wrapper element.
	 */
	_entryClasses(pEntry, pMediaClasses, pKind)
	{
		let tmpHash = String(pEntry.Hash || '').replace(/[^A-Za-z0-9_-]+/g, '-');
		let tmpClasses = tmpHash ? ` pict-viz-${pKind}-${tmpHash}` : '';
		if (pEntry.CSSClass)
		{
			tmpClasses += ` ${libSVG.escapeXML(pEntry.CSSClass)}`;
		}
		if (pEntry.Print === false)
		{
			tmpClasses += ' pict-viz-noprint';
		}
		return tmpClasses + pMediaClasses;
	}

	/**
	 * Read a configured CSS length: a bare number is pixels; a string must be a plain length so it can
	 * be placed in a style attribute safely.
	 *
	 * @param {any} pValue - The configured value.
	 * @returns {string|null} The CSS length, or null when there is none or it is not a plain length.
	 */
	normalizeLength(pValue)
	{
		if ((typeof pValue === 'number') && isFinite(pValue) && (pValue > 0))
		{
			return `${pValue}px`;
		}
		if (typeof pValue !== 'string')
		{
			return null;
		}
		let tmpValue = pValue.trim();
		if (/^[0-9]+(\.[0-9]+)?$/.test(tmpValue))
		{
			return `${tmpValue}px`;
		}
		return /^[0-9]+(\.[0-9]+)?(px|em|rem|vh|vw|vmin|vmax|in|cm|mm|pt)$/.test(tmpValue) ? tmpValue : null;
	}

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
	buildSizeStyle(pConfiguration, pViewBox)
	{
		let tmpRules = [];
		let tmpHeight = this.normalizeLength(pConfiguration.Height);
		let tmpRatio = Math.round((pViewBox.Width / pViewBox.Height) * 10000) / 10000;
		if (tmpHeight)
		{
			tmpRules.push(`max-height:${tmpHeight}`);
			let tmpPixels = /px$/.test(tmpHeight) ? libGeometry.toNumber(tmpHeight.slice(0, -2)) : null;
			tmpRules.push((tmpPixels !== null) ? `max-width:${Math.round(tmpPixels * (pViewBox.Width / pViewBox.Height) * 100) / 100}px` : `max-width:calc(${tmpHeight} * ${tmpRatio})`);
		}
		let tmpMinWidth = this.normalizeLength(pConfiguration.MinWidth);
		if (tmpMinWidth)
		{
			tmpRules.push(`min-width:${tmpMinWidth}`);
		}
		// An inline style cannot be print-only, so PrintHeight travels as custom properties that the print rules read.
		let tmpPrintHeight = this.normalizeLength(pConfiguration.PrintHeight);
		if (tmpPrintHeight)
		{
			tmpRules.push(`--pict-viz-print-height:${tmpPrintHeight}`);
			tmpRules.push(`--pict-viz-print-width:calc(${tmpPrintHeight} * ${tmpRatio})`);
		}
		return (tmpRules.length > 0) ? ` style="${tmpRules.join(';')};"` : '';
	}

	/**
	 * Render an author template (inline Template, or a registered TemplateHash) against the record.
	 *
	 * @param {Record<string, any>} pEntry - The layer or panel configuration.
	 * @param {Record<string, any>} pRecord - The template record.
	 * @returns {string} The rendered markup.
	 */
	renderAuthorTemplate(pEntry, pRecord)
	{
		if (typeof pEntry.Template === 'string')
		{
			return this.pict.parseTemplate(pEntry.Template, pRecord, null, [ this ], this) || '';
		}
		if ((typeof pEntry.TemplateHash === 'string') && this.pict.TemplateProvider.templates[pEntry.TemplateHash])
		{
			return this.pict.parseTemplateByHash(pEntry.TemplateHash, pRecord, null, [ this ], this) || '';
		}
		return '';
	}

	/**
	 * Build everything one render needs: configuration, region state, prepared basis layers, scales,
	 * geometry and the record author templates render against.
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @returns {Record<string, any>} The render context.
	 */
	buildRenderContext(pInstance)
	{
		let tmpView = this.scopeForInstance(pInstance);
		let tmpInput = pInstance.Input;
		let tmpErrors = [];
		let tmpConfiguration = this.getConfiguration(tmpView, tmpInput);
		this.registerAuthorTemplates(tmpConfiguration);
		let tmpMode = this.resolveMode(pInstance, tmpConfiguration);
		let tmpInteractive = (tmpMode === 'interactive');

		// Regions: the drawing's data-region / data-label elements, bound to values.
		let tmpRegionsConfiguration = (tmpConfiguration.Regions && (typeof tmpConfiguration.Regions === 'object')) ? tmpConfiguration.Regions : {};
		let tmpKeySource = tmpRegionsConfiguration.KeysAddress ? this.resolveValue(tmpView, tmpRegionsConfiguration.KeysAddress) : tmpRegionsConfiguration.Keys;
		let tmpKeys = libRegions.normalizeKeys(tmpKeySource);
		let tmpLabelTemplate = (typeof tmpRegionsConfiguration.LabelTemplate === 'string') ? tmpRegionsConfiguration.LabelTemplate : null;
		let tmpRegionState = libRegions.buildRegionState(tmpKeys, (pAddress) => this.resolveValue(tmpView, pAddress),
			{
				ActiveKey: pInstance.ActiveKey,
				Decimals: tmpRegionsConfiguration.Decimals,
				DesiredLimitLabel: tmpRegionsConfiguration.DesiredLimitLabel,
				LabelText: tmpLabelTemplate ? (pKeyState) => this.pict.parseTemplate(tmpLabelTemplate, pKeyState, null, [ this ], this) : null
			});
		/** @type {Record<string, any>} */
		let tmpLabels = {};
		for (let i = 0; i < tmpRegionState.Keys.length; i++)
		{
			tmpLabels[tmpRegionState.Keys[i].Key] = tmpRegionState.Keys[i];
		}
		let tmpClickableRegions = tmpInteractive && ((tmpRegionsConfiguration.Select === true) || Boolean(tmpRegionsConfiguration.Editor) || tmpRegionState.Keys.some((pKey) => pKey.Input));
		let tmpBinding = (tmpKeys.length > 0) || (tmpRegionsConfiguration.Select === true)
			? { Regions: tmpRegionState.Regions, Labels: tmpLabels, Clickable: tmpClickableRegions, Selected: (tmpRegionsConfiguration.Select === true) ? pInstance.Value : undefined }
			: null;

		// Prepare SVG layers first: a whole <svg> basis can supply the viewBox.
		let tmpLayers = Array.isArray(tmpConfiguration.Layers) ? tmpConfiguration.Layers : [];
		let tmpPrepared = {};
		let tmpBasisViewBox = null;
		for (let i = 0; i < tmpLayers.length; i++)
		{
			let tmpLayer = tmpLayers[i];
			if (!tmpLayer || (tmpLayer.Type !== 'SVG'))
			{
				continue;
			}
			let tmpMarkup = tmpLayer.MarkupAddress ? this.resolveValue(tmpView, tmpLayer.MarkupAddress) : tmpLayer.Markup;
			let tmpPreparedLayer = libSVG.prepareSVG(tmpMarkup, tmpBinding);
			if (tmpPreparedLayer.Error)
			{
				tmpErrors.push(`Layer [${tmpLayer.Hash || i}]: ${tmpPreparedLayer.Error}`);
			}
			if (!tmpBasisViewBox && tmpPreparedLayer.ViewBox)
			{
				tmpBasisViewBox = tmpPreparedLayer.ViewBox;
			}
			tmpPrepared[i] = tmpPreparedLayer;
		}
		let tmpViewBox = (tmpConfiguration.ViewBox !== undefined) ? libGeometry.parseViewBox(tmpConfiguration.ViewBox) : (tmpBasisViewBox || libGeometry.parseViewBox(null));

		let tmpViz =
		{
			Provider: this.getBrowserAddress(),
			Input: pInstance.Key,
			Row: pInstance.Row ? pInstance.Row.RowIndex : null,
			Value: pInstance.Value,
			Data: this.getScopeData(tmpView),
			ActiveKey: pInstance.ActiveKey,
			Mode: tmpMode,
			Interactive: tmpInteractive
		};
		let tmpScales = this.buildScales(tmpView, tmpConfiguration, tmpErrors);
		let tmpGeometryResult = this.buildGeometry(tmpView, tmpConfiguration, tmpScales, tmpViz, tmpErrors);

		let tmpRecord =
		{
			Hash: tmpInput.Hash,
			Name: tmpInput.Name,
			Value: pInstance.Value,
			Mode: tmpMode,
			Interactive: tmpInteractive,
			Variant: tmpConfiguration.ActiveVariant,
			Data: this.getScopeData(tmpView),
			Form: this._getDataRoot(tmpView.View),
			Row: pInstance.Row ? pInstance.Row.RowIndex : null,
			AppData: this.pict.AppData,
			ViewBox: tmpViewBox,
			Geometry: tmpGeometryResult.Geometry,
			Regions: { Keys: tmpRegionState.Keys, Summary: tmpRegionState.Summary, ActiveKey: pInstance.ActiveKey },
			Viz: tmpViz
		};

		return (
			{
				Scope: tmpView,
				Configuration: tmpConfiguration,
				Mode: tmpMode,
				Interactive: tmpInteractive,
				ViewBox: tmpViewBox,
				PreserveAspectRatio: tmpConfiguration.PreserveAspectRatio || 'xMidYMid meet',
				Scales: tmpScales,
				Geometry: tmpGeometryResult.Geometry,
				GeometrySources: tmpGeometryResult.Sources,
				RegionState: tmpRegionState,
				PreparedLayers: tmpPrepared,
				Record: tmpRecord,
				Errors: tmpErrors
			});
	}

	/**
	 * Render one layer's content.
	 *
	 * @param {Record<string, any>} pLayer - The layer configuration.
	 * @param {number} pIndex - Its position in Layers.
	 * @param {Record<string, any>} pContext - The render context.
	 * @param {Object} pView - The form view.
	 * @returns {string} The layer's inner markup.
	 */
	renderLayerContent(pLayer, pIndex, pContext, pView)
	{
		let tmpViewBox = pContext.ViewBox;
		switch (pLayer.Type)
		{
			case 'Image':
			{
				let tmpHref = pLayer.HrefAddress ? this.resolveValue(pView, pLayer.HrefAddress) : pLayer.Href;
				if ((typeof tmpHref !== 'string') || (tmpHref.trim().length < 1) || libSVG.isScriptURL(tmpHref))
				{
					return '';
				}
				let tmpBox = libGeometry.parseViewBox([
					(pLayer.X !== undefined) ? pLayer.X : tmpViewBox.X,
					(pLayer.Y !== undefined) ? pLayer.Y : tmpViewBox.Y,
					(pLayer.Width !== undefined) ? pLayer.Width : tmpViewBox.Width,
					(pLayer.Height !== undefined) ? pLayer.Height : tmpViewBox.Height ]);
				let tmpAspect = libSVG.escapeXML(pLayer.PreserveAspectRatio || 'xMidYMid meet');
				return `<image href="${libSVG.escapeXML(tmpHref)}" x="${tmpBox.X}" y="${tmpBox.Y}" width="${tmpBox.Width}" height="${tmpBox.Height}" preserveAspectRatio="${tmpAspect}"/>`;
			}
			case 'SVG':
			{
				let tmpPrepared = pContext.PreparedLayers[pIndex];
				if (!tmpPrepared || !tmpPrepared.Markup)
				{
					return '';
				}
				if (tmpPrepared.ViewBox)
				{
					let tmpBox = libGeometry.parseViewBox([
						(pLayer.X !== undefined) ? pLayer.X : tmpViewBox.X,
						(pLayer.Y !== undefined) ? pLayer.Y : tmpViewBox.Y,
						(pLayer.Width !== undefined) ? pLayer.Width : tmpViewBox.Width,
						(pLayer.Height !== undefined) ? pLayer.Height : tmpViewBox.Height ]);
					return libSVG.fitNestedSVG(tmpPrepared.Markup, tmpBox);
				}
				return tmpPrepared.Markup;
			}
			case 'Template':
			default:
				return this.renderAuthorTemplate(pLayer, pContext.Record);
		}
	}

	/**
	 * Compose the drawing's markup from a render context.
	 *
	 * @param {Record<string, any>} pContext - The render context.
	 * @param {Object} pView - The form view.
	 * @returns {string} The markup for the slot.
	 */
	composeMarkup(pContext, pView)
	{
		let tmpConfiguration = pContext.Configuration;
		let tmpLayerRecords = [];
		let tmpLayers = Array.isArray(tmpConfiguration.Layers) ? tmpConfiguration.Layers : [];
		for (let i = 0; i < tmpLayers.length; i++)
		{
			let tmpLayer = tmpLayers[i];
			if (!tmpLayer || (typeof tmpLayer !== 'object') || !this.isEntryVisible(tmpLayer, pView))
			{
				continue;
			}
			let tmpMediaClasses = this.mediaClasses(tmpLayer, pContext.Mode);
			if (tmpMediaClasses === null)
			{
				continue;
			}
			let tmpOpacity = libGeometry.toNumber(tmpLayer.Opacity);
			tmpLayerRecords.push(
				{
					Hash: libSVG.escapeXML(tmpLayer.Hash || `Layer${i}`),
					Classes: this._entryClasses(tmpLayer, tmpMediaClasses, 'layer'),
					OpacityAttribute: (tmpOpacity !== null) ? ` opacity="${tmpOpacity}"` : '',
					Content: this.renderLayerContent(tmpLayer, i, pContext, pView)
				});
		}

		let tmpPanelsBefore = [];
		let tmpPanelsAfter = [];
		let tmpPanels = Array.isArray(tmpConfiguration.Panels) ? tmpConfiguration.Panels : [];
		for (let i = 0; i < tmpPanels.length; i++)
		{
			let tmpPanel = tmpPanels[i];
			if (!tmpPanel || (typeof tmpPanel !== 'object') || !this.isEntryVisible(tmpPanel, pView))
			{
				continue;
			}
			let tmpMediaClasses = this.mediaClasses(tmpPanel, pContext.Mode);
			if (tmpMediaClasses === null)
			{
				continue;
			}
			let tmpPanelRecord =
			{
				Hash: libSVG.escapeXML(tmpPanel.Hash || `Panel${i}`),
				Classes: this._entryClasses(tmpPanel, tmpMediaClasses, 'panel'),
				Content: this.renderAuthorTemplate(tmpPanel, pContext.Record)
			};
			if (tmpPanel.Position === 'Before')
			{
				tmpPanelsBefore.push(tmpPanelRecord);
			}
			else
			{
				tmpPanelsAfter.push(tmpPanelRecord);
			}
		}

		let tmpEditorPanels = this.buildEditorPanels(pContext);
		for (let i = tmpEditorPanels.length - 1; i >= 0; i--)
		{
			if (tmpEditorPanels[i].Position === 'Before')
			{
				tmpPanelsBefore.unshift(tmpEditorPanels[i]);
			}
			else
			{
				tmpPanelsAfter.unshift(tmpEditorPanels[i]);
			}
		}

		let tmpPick = this._getPickGeometryHash(tmpConfiguration);
		let tmpTitle = tmpConfiguration.Title || pContext.Record.Name || pContext.Record.Hash || 'Visualization';
		let tmpFrameRecord =
		{
			ResultClass: pContext.RegionState.Summary.Total > 0 ? pContext.RegionState.Summary.Result.toLowerCase() : '',
			SVGClass: (pContext.Interactive && tmpPick) ? ' has-pick' : '',
			ViewBoxAttribute: libGeometry.formatViewBox(pContext.ViewBox),
			PreserveAspectRatio: libSVG.escapeXML(pContext.PreserveAspectRatio),
			SVGStyle: this.buildSizeStyle(tmpConfiguration, pContext.ViewBox),
			Title: libSVG.escapeXML(tmpTitle),
			Layers: tmpLayerRecords,
			PanelsBefore: tmpPanelsBefore,
			PanelsAfter: tmpPanelsAfter,
			Errors: pContext.Errors.map((pMessage) => ({ Message: libSVG.escapeXML(pMessage) }))
		};
		return this.pict.parseTemplateByHash('Pict-Input-Visualization-Frame', tmpFrameRecord);
	}

	/**
	 * The editor panels for Regions.Editor: an input per bound key of the active configuration, and a
	 * table of values, limits and results. Interactive drawings show the inputs on screen and print the
	 * table; static and print drawings show only the table.
	 *
	 * @param {Record<string, any>} pContext - The render context.
	 * @returns {Array<Record<string, any>>} Panel records (none when there is no editor).
	 */
	buildEditorPanels(pContext)
	{
		let tmpRegions = pContext.Configuration.Regions || {};
		let tmpEditor = tmpRegions.Editor;
		if (!tmpEditor || (pContext.RegionState.Keys.length < 1))
		{
			return [];
		}
		let tmpOptions = (typeof tmpEditor === 'object') ? tmpEditor : {};
		let tmpProvider = this.getBrowserAddress();
		let tmpStatusLabels = Object.assign({ pass: 'Pass', fail: 'Fail', desired: 'Pass (outside desired)', empty: '—' }, tmpOptions.StatusLabels || {});
		let tmpRows = pContext.RegionState.Keys.map((pKey) => Object.assign({}, pKey,
			{
				Provider: tmpProvider,
				Input: pContext.Record.Viz.Input,
				ValueAttribute: libSVG.escapeXML(libRegions.isEmptyValue(pKey.Value) ? '' : pKey.Value),
				ActiveClass: pKey.Active ? ' is-active' : '',
				UnitIfValue: pKey.Display ? pKey.Unit : '',
				StatusLabel: (tmpStatusLabels[pKey.Status] !== undefined) ? tmpStatusLabels[pKey.Status] : pKey.Status
			}));
		let tmpRecord = { Title: libSVG.escapeXML(tmpOptions.Title || 'Measurement'), Rows: tmpRows };
		let tmpPosition = (tmpOptions.Position === 'Before') ? 'Before' : 'After';
		let tmpPanels = [];
		if (pContext.Interactive)
		{
			tmpPanels.push({ Hash: 'Editor', Position: tmpPosition, Classes: ' pict-viz-panel-Editor pict-viz-media-screen', Content: this.pict.parseTemplateByHash('Pict-Input-Visualization-Editor', tmpRecord) });
		}
		tmpPanels.push({ Hash: 'Readout', Position: tmpPosition, Classes: ` pict-viz-panel-Readout${pContext.Interactive ? ' pict-viz-media-print' : ''}`, Content: this.pict.parseTemplateByHash('Pict-Input-Visualization-Readout', tmpRecord) });
		return tmpPanels;
	}

	/**
	 * Render (or repaint) an instance into its slot. Skips the DOM write when nothing changed.
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @returns {boolean} True when the slot was written.
	 */
	renderInstance(pInstance)
	{
		let tmpContext = this.buildRenderContext(pInstance);
		pInstance.LastContext = tmpContext;
		for (let i = 0; i < tmpContext.Errors.length; i++)
		{
			this.log.warn(`[${PROVIDER_HASH}] [${pInstance.Key}] ${tmpContext.Errors[i]}`);
		}
		let tmpMarkup = this.composeMarkup(tmpContext, tmpContext.Scope);
		if (tmpMarkup === pInstance.LastMarkup)
		{
			return false;
		}
		// Replacing the markup removes a focused editor, whose blur handler then clears FocusKey; keep it.
		let tmpFocusKey = pInstance.FocusKey;
		this.pict.ContentAssignment.assignContent(pInstance.SlotSelector, tmpMarkup);
		pInstance.LastMarkup = tmpMarkup;
		this._restoreHandleFocus(pInstance);
		this._restoreEditorFocus(pInstance, tmpFocusKey);
		return true;
	}

	/**
	 * The instance key: the input hash, or "hash#row" for a drawing in a record set row.
	 *
	 * @param {Object} pInput - The input descriptor.
	 * @param {number|null} [pRowIndex] - The row.
	 * @returns {string} The key.
	 */
	getInstanceKey(pInput, pRowIndex)
	{
		return ((pRowIndex === null) || (pRowIndex === undefined)) ? pInput.Hash : `${pInput.Hash}#${pRowIndex}`;
	}

	/**
	 * @param {Object} pView - The form view.
	 * @param {Object} pInput - The input descriptor.
	 * @param {any} pValue - The input value.
	 * @param {Object} [pGroup] - The group, for a drawing in a record set row.
	 * @param {number|null} [pRowIndex] - The row, for a drawing in a record set row.
	 * @returns {VisualizationInstance} The (possibly new) instance for the input.
	 */
	_trackInstance(pView, pInput, pValue, pGroup, pRowIndex)
	{
		let tmpTabular = (pRowIndex !== null) && (pRowIndex !== undefined);
		let tmpKey = this.getInstanceKey(pInput, tmpTabular ? pRowIndex : null);
		let tmpInstance = this.instances[tmpKey];
		if (!tmpInstance)
		{
			let tmpGroupIndex = (pGroup && (pGroup.GroupIndex !== undefined)) ? pGroup.GroupIndex : (pInput.PictForm ? pInput.PictForm.GroupIndex : undefined);
			tmpInstance =
			{
				Key: tmpKey,
				Row: tmpTabular ? { GroupIndex: tmpGroupIndex, RowIndex: pRowIndex } : null,
				SlotSelector: tmpTabular ? `#DISPLAY-FOR-TABULAR-${pInput.Macro.RawHTMLID}-${pRowIndex}` : this.getContentDisplayHTMLID(pInput.Macro.RawHTMLID),
				Hash: pInput.Hash,
				Input: pInput,
				View: pView,
				Value: pValue,
				LastMarkup: null,
				LastContext: null,
				ActiveKey: null,
				Drag: null,
				SuppressClickUntil: 0,
				PendingFrame: null,
				Refocus: null,
				FocusKey: null,
				PendingCommit: null
			};
			this.instances[tmpKey] = tmpInstance;
		}
		tmpInstance.Input = pInput;
		if (pView)
		{
			tmpInstance.View = pView;
		}
		tmpInstance.Value = pValue;
		return tmpInstance;
	}

	// ------------------------------------------------------------------
	// Writing values
	// ------------------------------------------------------------------

	/**
	 * After the drawing wrote values: run the solvers and remarshal every section, exactly as a
	 * typed change does, so dependent overlays, read-only fields and other drawings update.
	 *
	 * @param {VisualizationInstance} pInstance - The instance that wrote.
	 */
	commitChanges(pInstance)
	{
		if (this.pict.PictApplication && (typeof this.pict.PictApplication.solve === 'function'))
		{
			this.pict.PictApplication.solve();
		}
		if (this.pict.views.PictFormMetacontroller && (typeof this.pict.views.PictFormMetacontroller.marshalFormSections === 'function'))
		{
			this.pict.views.PictFormMetacontroller.marshalFormSections();
		}
		else if (pInstance.View && (typeof pInstance.View.marshalToView === 'function'))
		{
			pInstance.View.marshalToView();
		}
		else
		{
			this.renderInstance(pInstance);
		}
		if (this.pict.providers.FormPersistence && (typeof this.pict.providers.FormPersistence.onFormDataChanged === 'function'))
		{
			this.pict.providers.FormPersistence.onFormDataChanged();
		}
	}

	/**
	 * Set the input's own value (what a click on a selectable element or region writes).
	 *
	 * @param {string} pInputHash - The input hash.
	 * @param {any} pValue - The value.
	 * @returns {boolean} True when written.
	 */
	selectValue(pInputHash, pValue)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.View)
		{
			return false;
		}
		let tmpConfiguration = (tmpInstance.LastContext && tmpInstance.LastContext.Configuration) || {};
		let tmpValue = pValue;
		if ((tmpConfiguration.SelectToggle === true) && (String(tmpInstance.Value) === String(pValue)))
		{
			tmpValue = '';
		}
		if (tmpInstance.Row && (typeof tmpInstance.View.setDataTabularByHash === 'function'))
		{
			tmpInstance.View.setDataTabularByHash(tmpInstance.Row.GroupIndex, tmpInstance.Input.Hash, tmpInstance.Row.RowIndex, tmpValue);
		}
		else
		{
			tmpInstance.View.setDataByInput(tmpInstance.Input, tmpValue);
		}
		tmpInstance.Value = tmpValue;
		this.commitChanges(tmpInstance);
		return true;
	}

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
	assignFromViewPoint(pInputHash, pGeometryHash, pIndex, pPoint)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.LastContext || !pPoint)
		{
			return false;
		}
		let tmpContext = tmpInstance.LastContext;
		let tmpSpecification = (tmpContext.Configuration.Geometry || {})[pGeometryHash];
		if (!tmpSpecification || !Array.isArray(tmpSpecification.Point))
		{
			return false;
		}
		let tmpScale = tmpSpecification.Scale ? tmpContext.Scales[tmpSpecification.Scale] : libGeometry.createScale({ Type: 'Identity' });
		if (!tmpScale)
		{
			return false;
		}
		let tmpValues = tmpScale.inverse(pPoint.X, pPoint.Y);
		let tmpDecimals = libGeometry.toNumber(tmpSpecification.Round);
		if (tmpDecimals !== null)
		{
			tmpValues = (tmpScale.Type === 'Ternary') ? libGeometry.roundToTotal(tmpValues, tmpDecimals, tmpScale.Total) : libGeometry.roundValues(tmpValues, tmpDecimals);
		}
		let tmpBase = null;
		if (tmpSpecification.From)
		{
			let tmpRows = tmpContext.GeometrySources[pGeometryHash] || [];
			tmpBase = ((pIndex !== null) && (pIndex !== undefined)) ? tmpRows[pIndex] : null;
			if (!tmpBase || (typeof tmpBase !== 'object'))
			{
				return false;
			}
		}
		let tmpWrote = false;
		for (let i = 0; i < tmpSpecification.Point.length; i++)
		{
			if (typeof tmpSpecification.Point[i] === 'string')
			{
				tmpWrote = this.writeValue(tmpContext.Scope, tmpSpecification.Point[i], tmpValues[i], tmpBase) || tmpWrote;
			}
		}
		if (tmpWrote)
		{
			this.commitChanges(tmpInstance);
		}
		return tmpWrote;
	}

	/**
	 * @param {Record<string, any>} pConfiguration - The configuration.
	 * @returns {string|null} The Point geometry a click on the drawing places, if any.
	 */
	_getPickGeometryHash(pConfiguration)
	{
		let tmpInteraction = pConfiguration.Interaction || {};
		let tmpPick = tmpInteraction.Pick;
		if (typeof tmpPick === 'string')
		{
			return tmpPick;
		}
		if (tmpPick && (typeof tmpPick === 'object') && (typeof tmpPick.Geometry === 'string'))
		{
			return tmpPick.Geometry;
		}
		return null;
	}

	/**
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @param {number} pClientX - Pointer x.
	 * @param {number} pClientY - Pointer y.
	 * @returns {import('./util/Visualization-Geometry.js').ViewPoint|null} The pointer in viewBox units.
	 */
	clientPointToViewBox(pInstance, pClientX, pClientY)
	{
		let tmpSlot = this._getSlotElement(pInstance);
		let tmpSVG = tmpSlot ? tmpSlot.querySelector('svg.pict-viz-svg') : null;
		if (!tmpSVG || !pInstance.LastContext)
		{
			return null;
		}
		return libGeometry.clientToViewBox(tmpSVG.getBoundingClientRect(), pInstance.LastContext.ViewBox, pClientX, pClientY, pInstance.LastContext.PreserveAspectRatio);
	}

	// ------------------------------------------------------------------
	// Pointer and keyboard (called from the slot's inline handlers)
	// ------------------------------------------------------------------

	/**
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @returns {boolean} True when the drawing accepts input.
	 */
	_isInteractive(pInstance)
	{
		return Boolean(pInstance && pInstance.LastContext && pInstance.LastContext.Interactive);
	}

	/**
	 * Pointer down on an element marked data-pict-viz-drag starts dragging that geometry.
	 *
	 * @param {any} pEvent - The pointer event.
	 * @param {string} pInputHash - The input hash.
	 * @returns {boolean} True when a drag started.
	 */
	onPointerDown(pEvent, pInputHash)
	{
		let tmpInstance = this.instances[pInputHash];
		if (tmpInstance)
		{
			// A new press is a new gesture; whatever click it produces is not the tail of an old drag.
			tmpInstance.SuppressClickUntil = 0;
		}
		if (!this._isInteractive(tmpInstance) || !pEvent || !pEvent.target || (typeof pEvent.target.closest !== 'function'))
		{
			return false;
		}
		let tmpHandle = pEvent.target.closest('[data-pict-viz-drag]');
		if (!tmpHandle)
		{
			return false;
		}
		let tmpIndex = libGeometry.toNumber(tmpHandle.getAttribute('data-pict-viz-index'));
		tmpInstance.Drag = { Geometry: tmpHandle.getAttribute('data-pict-viz-drag'), Index: tmpIndex, PointerId: pEvent.pointerId, Moved: false, ClientX: pEvent.clientX, ClientY: pEvent.clientY };
		if (pEvent.currentTarget && (typeof pEvent.currentTarget.setPointerCapture === 'function') && (pEvent.pointerId !== undefined))
		{
			try
			{
				pEvent.currentTarget.setPointerCapture(pEvent.pointerId);
			}
			catch
			{
				// A synthetic or already-released pointer cannot be captured; the drag still works while the pointer stays over the drawing.
			}
		}
		if (typeof pEvent.preventDefault === 'function')
		{
			pEvent.preventDefault();
		}
		return true;
	}

	/**
	 * @param {any} pEvent - The pointer event.
	 * @param {string} pInputHash - The input hash.
	 */
	onPointerMove(pEvent, pInputHash)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.Drag || !pEvent)
		{
			return;
		}
		if ((tmpInstance.Drag.PointerId !== undefined) && (pEvent.pointerId !== undefined) && (tmpInstance.Drag.PointerId !== pEvent.pointerId))
		{
			return;
		}
		tmpInstance.Drag.Moved = true;
		tmpInstance.Drag.ClientX = pEvent.clientX;
		tmpInstance.Drag.ClientY = pEvent.clientY;
		if (tmpInstance.PendingFrame)
		{
			return;
		}
		const fApply = () =>
		{
			tmpInstance.PendingFrame = null;
			if (tmpInstance.Drag)
			{
				this.assignFromViewPoint(pInputHash, tmpInstance.Drag.Geometry, tmpInstance.Drag.Index, this.clientPointToViewBox(tmpInstance, tmpInstance.Drag.ClientX, tmpInstance.Drag.ClientY));
			}
		};
		tmpInstance.PendingFrame = (typeof window !== 'undefined' && (typeof window.requestAnimationFrame === 'function')) ? window.requestAnimationFrame(fApply) : setTimeout(fApply, 16);
	}

	/**
	 * @param {any} pEvent - The pointer event.
	 * @param {string} pInputHash - The input hash.
	 */
	onPointerUp(pEvent, pInputHash)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.Drag)
		{
			return;
		}
		let tmpDrag = tmpInstance.Drag;
		tmpInstance.Drag = null;
		if (tmpInstance.PendingFrame)
		{
			if ((typeof window !== 'undefined') && (typeof window.cancelAnimationFrame === 'function'))
			{
				window.cancelAnimationFrame(tmpInstance.PendingFrame);
			}
			clearTimeout(tmpInstance.PendingFrame);
			tmpInstance.PendingFrame = null;
		}
		if (tmpDrag.Moved)
		{
			// The browser may or may not follow a drag with a click (it does not when the pressed
			// element was re-rendered away), so a short window is the reliable way to ignore it.
			tmpInstance.SuppressClickUntil = Date.now() + 400;
		}
		if (tmpDrag.Moved && pEvent && (pEvent.type !== 'pointercancel'))
		{
			this.assignFromViewPoint(pInputHash, tmpDrag.Geometry, tmpDrag.Index, this.clientPointToViewBox(tmpInstance, pEvent.clientX, pEvent.clientY));
		}
		if (pEvent && pEvent.currentTarget && (typeof pEvent.currentTarget.releasePointerCapture === 'function') && (pEvent.pointerId !== undefined))
		{
			try
			{
				pEvent.currentTarget.releasePointerCapture(pEvent.pointerId);
			}
			catch
			{
				// Already released.
			}
		}
	}

	/**
	 * A click selects (data-pict-viz-select), activates a region (data-region), or places the Pick
	 * geometry at the pointer.
	 *
	 * @param {any} pEvent - The click event.
	 * @param {string} pInputHash - The input hash.
	 * @returns {boolean} True when the click did something.
	 */
	onClick(pEvent, pInputHash)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance)
		{
			return false;
		}
		if (Date.now() < tmpInstance.SuppressClickUntil)
		{
			tmpInstance.SuppressClickUntil = 0;
			return false;
		}
		if (!this._isInteractive(tmpInstance) || !pEvent || !pEvent.target || (typeof pEvent.target.closest !== 'function'))
		{
			return false;
		}
		if (this.activateTarget(tmpInstance, pEvent.target))
		{
			return true;
		}
		let tmpPick = this._getPickGeometryHash(tmpInstance.LastContext.Configuration);
		if (!tmpPick || !pEvent.target.closest('svg.pict-viz-svg'))
		{
			return false;
		}
		return this.assignFromViewPoint(pInputHash, tmpPick, null, this.clientPointToViewBox(tmpInstance, pEvent.clientX, pEvent.clientY));
	}

	/**
	 * Activate whatever selectable element or bound region contains the target.
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @param {any} pTarget - The event target.
	 * @returns {boolean} True when something was activated.
	 */
	activateTarget(pInstance, pTarget)
	{
		let tmpSelectable = pTarget.closest('[data-pict-viz-select]');
		if (tmpSelectable)
		{
			return this.selectValue(pInstance.Key, tmpSelectable.getAttribute('data-pict-viz-select'));
		}
		let tmpRegionElement = pTarget.closest('[data-region]');
		if (tmpRegionElement)
		{
			return this.activateRegion(pInstance.Key, tmpRegionElement.getAttribute('data-region'));
		}
		return false;
	}

	/**
	 * A bound region was clicked: focus the form input that edits it (which highlights it), or
	 * select it when Regions.Select is on.
	 *
	 * @param {string} pInputHash - The input hash.
	 * @param {string} pRegion - The data-region name.
	 * @returns {boolean} True when something happened.
	 */
	activateRegion(pInputHash, pRegion)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.LastContext)
		{
			return false;
		}
		let tmpRegion = tmpInstance.LastContext.RegionState.Regions[pRegion];
		let tmpEditable = tmpRegion ? tmpRegion.Keys.filter((pKey) => pKey.Input) : [];
		if (tmpEditable.length > 0)
		{
			let tmpElement = this.findInputElement(tmpEditable[0].Input, tmpInstance);
			if (tmpElement && (typeof tmpElement.focus === 'function'))
			{
				tmpElement.focus();
				tmpInstance.ActiveKey = tmpEditable[0].Key;
				this.renderInstance(tmpInstance);
				return true;
			}
		}
		let tmpRegions = tmpInstance.LastContext.Configuration.Regions || {};
		if (tmpRegions.Editor && this.focusEditor(tmpInstance, tmpRegion ? tmpRegion.Keys[0].Key : null))
		{
			return true;
		}
		if (tmpRegions.Select === true)
		{
			return this.selectValue(pInputHash, pRegion);
		}
		return false;
	}

	/**
	 * Keyboard: Enter or Space activates a focused selectable element or region; arrow keys nudge a
	 * focused drag handle (Shift for a bigger step).
	 *
	 * @param {any} pEvent - The keyboard event.
	 * @param {string} pInputHash - The input hash.
	 * @returns {boolean} True when the key was handled.
	 */
	onKeyDown(pEvent, pInputHash)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!this._isInteractive(tmpInstance) || !pEvent || !pEvent.target || (typeof pEvent.target.closest !== 'function'))
		{
			return false;
		}
		if ((pEvent.key === 'Enter') || (pEvent.key === ' '))
		{
			if (this.activateTarget(tmpInstance, pEvent.target))
			{
				pEvent.preventDefault();
				return true;
			}
			return false;
		}
		let tmpDirections = { ArrowLeft: [ -1, 0 ], ArrowRight: [ 1, 0 ], ArrowUp: [ 0, -1 ], ArrowDown: [ 0, 1 ] };
		let tmpDirection = tmpDirections[pEvent.key];
		let tmpHandle = tmpDirection ? pEvent.target.closest('[data-pict-viz-drag]') : null;
		if (!tmpHandle)
		{
			return false;
		}
		let tmpGeometryHash = tmpHandle.getAttribute('data-pict-viz-drag');
		let tmpIndex = libGeometry.toNumber(tmpHandle.getAttribute('data-pict-viz-index'));
		let tmpEntry = tmpInstance.LastContext.Geometry[tmpGeometryHash];
		if (Array.isArray(tmpEntry))
		{
			tmpEntry = tmpEntry.find((pCandidate) => pCandidate.Index === tmpIndex);
		}
		if (!tmpEntry || !tmpEntry.Valid || (tmpEntry.X === undefined))
		{
			return false;
		}
		let tmpSpecification = (tmpInstance.LastContext.Configuration.Geometry || {})[tmpGeometryHash] || {};
		let tmpStep = libGeometry.toNumber(tmpSpecification.KeyStep) || (tmpInstance.LastContext.ViewBox.Width / 100);
		if (pEvent.shiftKey)
		{
			tmpStep *= 10;
		}
		pEvent.preventDefault();
		tmpInstance.Refocus = { Geometry: tmpGeometryHash, Index: tmpIndex };
		return this.assignFromViewPoint(pInputHash, tmpGeometryHash, tmpIndex, { X: tmpEntry.X + (tmpDirection[0] * tmpStep), Y: tmpEntry.Y + (tmpDirection[1] * tmpStep) });
	}

	/**
	 * Give focus back to the handle a keyboard nudge moved (the render replaced the element).
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 */
	_restoreHandleFocus(pInstance)
	{
		let tmpRefocus = pInstance.Refocus;
		pInstance.Refocus = null;
		if (!tmpRefocus)
		{
			return;
		}
		let tmpSlot = this._getSlotElement(pInstance);
		if (!tmpSlot)
		{
			return;
		}
		let tmpSelector = `[data-pict-viz-drag="${tmpRefocus.Geometry}"]`;
		if (tmpRefocus.Index !== null)
		{
			tmpSelector += `[data-pict-viz-index="${tmpRefocus.Index}"]`;
		}
		let tmpHandle = tmpSlot.querySelector(tmpSelector);
		if (tmpHandle && (typeof tmpHandle.focus === 'function'))
		{
			tmpHandle.focus();
		}
	}

	/**
	 * The region summary of a Visualization input, evaluated against the current form data without
	 * drawing anything: what the `visualizationregions("InputHash")` solver function returns, so a
	 * solver can store a verdict whose limits live in the drawing's (often data-loaded) configuration.
	 *
	 * @param {string} pInputHash - The Visualization input's hash.
	 * @returns {import('./util/Visualization-Regions.js').RegionSummary|null} The summary, or null when the input is unknown.
	 */
	getRegionSummary(pInputHash, pRowRecord)
	{
		let tmpFound = this.findInputDescriptor(pInputHash);
		if (!tmpFound)
		{
			this.log.warn(`[${PROVIDER_HASH}] visualizationregions: no Visualization input [${pInputHash}].`);
			return null;
		}
		let tmpScope = this.buildScope(tmpFound.View, tmpFound.Input, (pRowRecord && (typeof pRowRecord === 'object')) ? pRowRecord : null);
		let tmpConfiguration = this.getConfiguration(tmpScope, tmpFound.Input);
		let tmpRegions = (tmpConfiguration.Regions && (typeof tmpConfiguration.Regions === 'object')) ? tmpConfiguration.Regions : {};
		let tmpKeySource = tmpRegions.KeysAddress ? this.resolveValue(tmpScope, tmpRegions.KeysAddress) : tmpRegions.Keys;
		return libRegions.buildRegionState(libRegions.normalizeKeys(tmpKeySource), (pAddress) => this.resolveValue(tmpScope, pAddress)).Summary;
	}

	/**
	 * Find an input descriptor by hash: a form field, or a column of a tabular / record set group.
	 *
	 * @param {string} pInputHash - The descriptor hash.
	 * @returns {{ View: Object, Input: Object, Group: Object|null }|null} Where it was found.
	 */
	findInputDescriptor(pInputHash)
	{
		let tmpViews = this.pict.views || {};
		let tmpColumn = null;
		for (const tmpViewHash of Object.keys(tmpViews))
		{
			let tmpView = tmpViews[tmpViewHash];
			if (!tmpView || !tmpView.isPictSectionForm || (typeof tmpView.getInputFromHash !== 'function'))
			{
				continue;
			}
			let tmpDescriptor = tmpView.getInputFromHash(pInputHash);
			if (tmpDescriptor)
			{
				return { View: tmpView, Input: tmpDescriptor, Group: null };
			}
			let tmpGroups = (tmpView.sectionDefinition && Array.isArray(tmpView.sectionDefinition.Groups)) ? tmpView.sectionDefinition.Groups : [];
			for (let i = 0; (i < tmpGroups.length) && !tmpColumn; i++)
			{
				let tmpManifest = tmpGroups[i].supportingManifest;
				let tmpColumnDescriptor = (tmpManifest && (typeof tmpManifest.getDescriptorByHash === 'function')) ? tmpManifest.getDescriptorByHash(pInputHash) : null;
				if (tmpColumnDescriptor)
				{
					tmpColumn = { View: tmpView, Input: tmpColumnDescriptor, Group: tmpGroups[i] };
				}
			}
		}
		return tmpColumn;
	}

	// ------------------------------------------------------------------
	// Regions.Editor (called from the editor's inline handlers)
	// ------------------------------------------------------------------

	/**
	 * Mark a key active (or none) without a repaint, so the editor that has focus keeps it.
	 *
	 * @param {string} pInputHash - The input hash.
	 * @param {string|null} pKey - The focused key, or null when focus left.
	 */
	focusKey(pInputHash, pKey)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!tmpInstance || !tmpInstance.LastContext)
		{
			return;
		}
		tmpInstance.FocusKey = pKey;
		tmpInstance.ActiveKey = pKey;
		let tmpActiveRegion = null;
		let tmpKeys = tmpInstance.LastContext.RegionState.Keys;
		for (let i = 0; i < tmpKeys.length; i++)
		{
			if (tmpKeys[i].Key === pKey)
			{
				tmpActiveRegion = tmpKeys[i].Region;
			}
		}
		let tmpSlot = this._getSlotElement(tmpInstance);
		if (!tmpSlot)
		{
			return;
		}
		const fToggle = (pSelector, fIsActive) =>
		{
			let tmpElements = tmpSlot.querySelectorAll(pSelector);
			for (let i = 0; i < tmpElements.length; i++)
			{
				let tmpActive = fIsActive(tmpElements[i]);
				let tmpClasses = (tmpElements[i].getAttribute('class') || '').split(/\s+/).filter((pClass) => pClass && (pClass !== 'is-active'));
				if (tmpActive)
				{
					tmpClasses.push('is-active');
				}
				tmpElements[i].setAttribute('class', tmpClasses.join(' '));
			}
		};
		fToggle('[data-region].pict-viz-bound', (pElement) => (tmpActiveRegion !== null) && (pElement.getAttribute('data-region') === tmpActiveRegion));
		fToggle('[data-label]', (pElement) => (pKey !== null) && (pElement.getAttribute('data-label') === pKey));
		fToggle('[data-pict-viz-key]', (pElement) => (pKey !== null) && (pElement.getAttribute('data-pict-viz-key') === pKey));
	}

	/**
	 * Focus the editor input for a key.
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @param {string|null} pKey - The key.
	 * @returns {boolean} True when an editor took focus.
	 */
	focusEditor(pInstance, pKey)
	{
		let tmpSlot = (pKey !== null) ? this._getSlotElement(pInstance) : null;
		let tmpEditor = tmpSlot ? tmpSlot.querySelector(`[data-pict-viz-editor="${pKey}"]`) : null;
		if (!tmpEditor || (typeof tmpEditor.focus !== 'function'))
		{
			return false;
		}
		tmpEditor.focus();
		return true;
	}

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
	editKey(pInputHash, pKey, pRawValue)
	{
		let tmpInstance = this.instances[pInputHash];
		if (!this._isInteractive(tmpInstance))
		{
			return false;
		}
		let tmpKey = tmpInstance.LastContext.RegionState.Keys.find((pCandidate) => pCandidate.Key === pKey);
		if (!tmpKey || !tmpKey.Address)
		{
			return false;
		}
		let tmpRaw = (pRawValue === null || pRawValue === undefined) ? '' : String(pRawValue).trim();
		let tmpNumber = libGeometry.toNumber(tmpRaw);
		this.writeValue(this.scopeForInstance(tmpInstance), tmpKey.Address, (tmpRaw === '') ? '' : ((tmpNumber === null) ? tmpRaw : tmpNumber));
		if (tmpInstance.PendingCommit)
		{
			clearTimeout(tmpInstance.PendingCommit);
		}
		tmpInstance.PendingCommit = setTimeout(() =>
		{
			tmpInstance.PendingCommit = null;
			this.commitChanges(tmpInstance);
		}, 0);
		return true;
	}

	/**
	 * After a repaint replaced the focused editor, give focus back to the editor for the same key.
	 *
	 * @param {VisualizationInstance} pInstance - The instance.
	 * @param {string|null} pFocusKey - The key whose editor had focus before the repaint.
	 */
	_restoreEditorFocus(pInstance, pFocusKey)
	{
		if (!pFocusKey || (typeof document === 'undefined'))
		{
			return;
		}
		let tmpActive = document.activeElement;
		if (tmpActive && (tmpActive !== document.body) && document.contains(tmpActive))
		{
			return;
		}
		let tmpKey = pFocusKey;
		if (this.focusEditor(pInstance, tmpKey))
		{
			let tmpSlot = this._getSlotElement(pInstance);
			let tmpEditor = tmpSlot ? tmpSlot.querySelector(`[data-pict-viz-editor="${tmpKey}"]`) : null;
			if (tmpEditor && (typeof tmpEditor.select === 'function'))
			{
				tmpEditor.select();
			}
		}
	}

	// ------------------------------------------------------------------
	// Bound form inputs (region <-> input focus)
	// ------------------------------------------------------------------

	/**
	 * Find the DOM element of a form input by its descriptor hash, in any section (or, for a drawing
	 * in a record set row, the field of that row).
	 *
	 * @param {string} pInputHash - The descriptor hash.
	 * @param {VisualizationInstance} [pInstance] - The drawing asking.
	 * @returns {any} The element, or null.
	 */
	findInputElement(pInputHash, pInstance)
	{
		if (pInstance && pInstance.Row && pInstance.View && (typeof pInstance.View.getGroup === 'function'))
		{
			// A drawing in a record set row edits that row's fields.
			let tmpGroup = pInstance.View.getGroup(pInstance.Row.GroupIndex);
			let tmpColumn = (tmpGroup && (typeof pInstance.View.getTabularRecordInputByHash === 'function')) ? pInstance.View.getTabularRecordInputByHash(tmpGroup.Hash, pInputHash) : null;
			if (tmpColumn && tmpColumn.Macro && tmpColumn.Macro.HTMLSelectorTabular)
			{
				let tmpRowElements = this.pict.ContentAssignment.getElement(`${tmpColumn.Macro.HTMLSelectorTabular}[data-i-index="${pInstance.Row.RowIndex}"]`);
				return (tmpRowElements && (tmpRowElements.length > 0)) ? tmpRowElements[0] : null;
			}
		}
		let tmpViews = this.pict.views || {};
		for (const tmpViewHash of Object.keys(tmpViews))
		{
			let tmpView = tmpViews[tmpViewHash];
			if (!tmpView || !tmpView.isPictSectionForm || (typeof tmpView.getInputFromHash !== 'function'))
			{
				continue;
			}
			let tmpDescriptor = tmpView.getInputFromHash(pInputHash);
			if (!tmpDescriptor || !tmpDescriptor.Macro || !tmpDescriptor.Macro.HTMLSelector)
			{
				continue;
			}
			let tmpElements = this.pict.ContentAssignment.getElement(tmpDescriptor.Macro.HTMLSelector);
			if (tmpElements && (tmpElements.length > 0))
			{
				return tmpElements[0];
			}
		}
		return null;
	}

	/**
	 * Highlight the region of whichever bound form input has focus.
	 *
	 * Focus lands in inputs this provider does not render, so there is no element of ours to put an
	 * inline onfocus on; a single document-level focusin/focusout listener is the only way to see it.
	 */
	_installFocusTracking()
	{
		if (this._focusTrackingInstalled || (typeof document === 'undefined') || (typeof document.addEventListener !== 'function'))
		{
			return;
		}
		this._focusTrackingInstalled = true;
		document.addEventListener('focusin', (pEvent) => this.onDocumentFocusChange(pEvent && pEvent.target));
		document.addEventListener('focusout', () => this.onDocumentFocusChange(null));
	}

	/**
	 * @param {any} pTarget - The newly focused element, or null when focus left.
	 */
	onDocumentFocusChange(pTarget)
	{
		for (const tmpHash of Object.keys(this.instances))
		{
			let tmpInstance = this.instances[tmpHash];
			if (!tmpInstance.LastContext)
			{
				continue;
			}
			let tmpActiveKey = null;
			if (pTarget)
			{
				let tmpKeys = tmpInstance.LastContext.RegionState.Keys;
				for (let i = 0; i < tmpKeys.length; i++)
				{
					if (!tmpKeys[i].Input)
					{
						continue;
					}
					let tmpElement = this.findInputElement(tmpKeys[i].Input, tmpInstance);
					if (tmpElement && ((tmpElement === pTarget) || ((typeof tmpElement.contains === 'function') && tmpElement.contains(pTarget))))
					{
						tmpActiveKey = tmpKeys[i].Key;
						break;
					}
				}
			}
			if (tmpActiveKey !== tmpInstance.ActiveKey)
			{
				tmpInstance.ActiveKey = tmpActiveKey;
				this.renderInstance(tmpInstance);
			}
		}
	}

	// ------------------------------------------------------------------
	// Lifecycle hooks
	// ------------------------------------------------------------------

	/**
	 * @param {Object} pView - The view object.
	 * @param {Object} pGroup - The group definition object.
	 * @param {Object} pRow - The row index.
	 * @param {Object} pInput - The input object.
	 * @param {any} pValue - The value of the input object.
	 * @param {string} pHTMLSelector - The HTML selector for the input object.
	 * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
	 * @returns {boolean} The result of the base hook.
	 */
	onInputInitialize(pView, pGroup, pRow, pInput, pValue, pHTMLSelector, pTransactionGUID)
	{
		let tmpInstance = this._trackInstance(pView, pInput, pValue);
		// The section was (re)rendered, so the slot is empty whatever was written last time.
		tmpInstance.LastMarkup = null;
		this.renderInstance(tmpInstance);
		if (tmpInstance.LastContext && tmpInstance.LastContext.RegionState.Keys.some((pKey) => pKey.Input))
		{
			this._installFocusTracking();
		}
		return super.onInputInitialize(pView, pGroup, pRow, pInput, pValue, pHTMLSelector, pTransactionGUID);
	}

	/**
	 * A drawing in a tabular row or record set entry: one instance per row, whose form-relative
	 * addresses resolve against that row's record.
	 *
	 * @param {Object} pView - The view object.
	 * @param {Object} pGroup - The group definition object.
	 * @param {Object} pInput - The input object.
	 * @param {any} pValue - The value of the input object.
	 * @param {string} pHTMLSelector - The HTML selector for the input object.
	 * @param {number} pRowIndex - The row index of the tabular data.
	 * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
	 * @returns {boolean} The result of the base hook.
	 */
	onInputInitializeTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID)
	{
		let tmpInstance = this._trackInstance(pView, pInput, pValue, pGroup, pRowIndex);
		tmpInstance.LastMarkup = null;
		this.renderInstance(tmpInstance);
		if (tmpInstance.LastContext && tmpInstance.LastContext.RegionState.Keys.some((pKey) => pKey.Input))
		{
			this._installFocusTracking();
		}
		return super.onInputInitializeTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID);
	}

	/**
	 * @param {Object} pView - The view object.
	 * @param {Object} pGroup - The group definition object.
	 * @param {Object} pInput - The input object.
	 * @param {any} pValue - The value to marshal.
	 * @param {string} pHTMLSelector - The HTML selector.
	 * @param {number} pRowIndex - The row index.
	 * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
	 * @returns {boolean} The result of the base hook.
	 */
	onDataMarshalToFormTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID)
	{
		let tmpInstance = this._trackInstance(pView, pInput, pValue, pGroup, pRowIndex);
		this.renderInstance(tmpInstance);
		return super.onDataMarshalToFormTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID);
	}

	/**
	 * Rows were reordered: the slot for a row index now shows another record, so repaint it outright.
	 *
	 * @param {Object} pView - The view object.
	 * @param {Object} pGroup - The group definition object.
	 * @param {Object} pInput - The input object.
	 * @param {any} pValue - The value to display.
	 * @param {string} pHTMLSelector - The HTML selector.
	 * @param {number} pRowIndex - The row index.
	 * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
	 * @returns {boolean} True.
	 */
	onTabularRowReorderRepaintTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID)
	{
		let tmpInstance = this._trackInstance(pView, pInput, pValue, pGroup, pRowIndex);
		tmpInstance.LastMarkup = null;
		tmpInstance.ActiveKey = null;
		tmpInstance.FocusKey = null;
		this.renderInstance(tmpInstance);
		return super.onTabularRowReorderRepaintTabular(pView, pGroup, pInput, pValue, pHTMLSelector, pRowIndex, pTransactionGUID);
	}

	/**
	 * @param {Object} pView - The view object.
	 * @param {Object} pGroup - The group definition object.
	 * @param {number} pRow - The Row index.
	 * @param {Object} pInput - The input object.
	 * @param {any} pValue - The value to marshal.
	 * @param {string} pHTMLSelector - The HTML selector.
	 * @param {string} pTransactionGUID - The transaction GUID for the event dispatch.
	 * @returns {boolean} The result of the base hook.
	 */
	onDataMarshalToForm(pView, pGroup, pRow, pInput, pValue, pHTMLSelector, pTransactionGUID)
	{
		let tmpInstance = this._trackInstance(pView, pInput, pValue);
		this.renderInstance(tmpInstance);
		return super.onDataMarshalToForm(pView, pGroup, pRow, pInput, pValue, pHTMLSelector, pTransactionGUID);
	}
}

module.exports = PictInputVisualization;
module.exports.default_configuration = _DefaultProviderConfiguration;
module.exports.PROVIDER_HASH = PROVIDER_HASH;
module.exports.Geometry = libGeometry;
module.exports.Regions = libRegions;
module.exports.SVG = libSVG;
