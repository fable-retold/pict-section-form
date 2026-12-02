/*
	Tests for the Visualization input type:
	  - util/Visualization-Geometry.js (scales, inverse mapping, rounding, viewBox math, ticks)
	  - util/Visualization-Regions.js  (limits, roll-up, summary, labels)
	  - util/Visualization-SVG.js      (sanitizing, region binding, nesting)
	  - Pict-Provider-Input-Visualization.js against a browser-env DOM
	  - the visualization_form example manifest booted as a real form application
*/

const libBrowserEnv = require('browser-env');
libBrowserEnv();

const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');
const libPictSectionForm = require('../source/Pict-Section-Form.js');
const libVisualization = libPictSectionForm.VisualizationInput;
const libGeometry = libVisualization.Geometry;
const libRegions = libVisualization.Regions;
const libSVG = libVisualization.SVG;

const CORNERS = { A: [ 0, 100 ], B: [ 100, 100 ], C: [ 50, 0 ] };

/**
 * @param {string} pHash - Input hash.
 * @param {Record<string, any>} pVisualization - The Visualization block.
 * @returns {Record<string, any>} A descriptor shaped like one the form has prepared.
 */
function buildInput(pHash, pVisualization)
{
	return { Hash: pHash, Name: `${pHash} drawing`, DataType: 'String', Macro: { RawHTMLID: `${pHash}-input` }, PictForm: { InputType: 'Visualization', Visualization: pVisualization } };
}

/**
 * A pict with the provider registered and a slot in the DOM for each hash.
 *
 * @param {Array<string>} pHashes - Input hashes to make slots for.
 * @param {string} [pMode] - The slot's data-pict-viz-mode.
 * @returns {{ Pict: any, Provider: any }} The pict and provider.
 */
function setup(pHashes, pMode)
{
	document.body.innerHTML = pHashes.map((pHash) => `<div id="DISPLAY-FOR-${pHash}-input" class="pict-viz" data-pict-viz-mode="${pMode || 'interactive'}"></div>`).join('');
	let tmpPict = new libPict();
	tmpPict.LogNoisiness = 0;
	tmpPict.addProvider('Pict-Input-Visualization', libVisualization.default_configuration, libVisualization);
	return { Pict: tmpPict, Provider: tmpPict.providers['Pict-Input-Visualization'] };
}

/**
 * @param {string} pHash - Input hash.
 * @returns {Element} The slot element.
 */
function slot(pHash)
{
	return document.getElementById(`DISPLAY-FOR-${pHash}-input`);
}

suite('Visualization input type', () =>
{
	suite('Geometry', () =>
	{
		test('parseViewBox accepts strings, arrays and objects and falls back on junk', () =>
		{
			Expect(libGeometry.parseViewBox('0 0 400 300')).to.deep.equal({ X: 0, Y: 0, Width: 400, Height: 300 });
			Expect(libGeometry.parseViewBox('10,20,30,40')).to.deep.equal({ X: 10, Y: 20, Width: 30, Height: 40 });
			Expect(libGeometry.parseViewBox([ 0, 0, 50, 60 ])).to.deep.equal({ X: 0, Y: 0, Width: 50, Height: 60 });
			Expect(libGeometry.parseViewBox({ X: 1, Y: 2, Width: 3, Height: 4 })).to.deep.equal({ X: 1, Y: 2, Width: 3, Height: 4 });
			Expect(libGeometry.parseViewBox('0 0 -5 10')).to.deep.equal(libGeometry.DEFAULT_VIEWBOX);
			Expect(libGeometry.parseViewBox('nope')).to.deep.equal(libGeometry.DEFAULT_VIEWBOX);
		});

		test('toNumber treats empty strings as missing and reads precise-number objects', () =>
		{
			Expect(libGeometry.toNumber('')).to.equal(null);
			Expect(libGeometry.toNumber('  12.5 ')).to.equal(12.5);
			Expect(libGeometry.toNumber('abc')).to.equal(null);
			Expect(libGeometry.toNumber({ toString: () => '7.25', toFixed: () => '7' })).to.equal(7.25);
		});

		test('a Linear scale maps both ways, with a reversed range and addresses in the domain', () =>
		{
			let tmpScale = libGeometry.createScale({ X: { Domain: [ 0, 'Weeks' ], Range: [ 100, 900 ] }, Y: { Domain: [ 0, 1000 ], Range: [ 500, 100 ] } }, (pAddress) => ({ Weeks: 8 })[pAddress]);
			Expect(tmpScale.forward([ 4, 500 ])).to.deep.equal({ X: 500, Y: 300 });
			Expect(tmpScale.forward([ 0, 1000 ])).to.deep.equal({ X: 100, Y: 100 });
			Expect(tmpScale.inverse(500, 300)).to.deep.equal([ 4, 500 ]);
			Expect(tmpScale.forward([ 'x', 1 ])).to.equal(null);
		});

		test('a Linear scale clamps when asked', () =>
		{
			let tmpScale = libGeometry.createScale({ X: { Domain: [ 0, 10 ], Range: [ 0, 100 ] }, Y: { Domain: [ 0, 10 ], Range: [ 100, 0 ] }, Clamp: true });
			Expect(tmpScale.forward([ 20, -5 ])).to.deep.equal({ X: 100, Y: 100 });
			Expect(tmpScale.inverse(-50, -50)).to.deep.equal([ 0, 10 ]);
		});

		test('a Linear scale with an empty or unresolvable domain is refused', () =>
		{
			Expect(libGeometry.createScale({ X: { Domain: [ 5, 5 ], Range: [ 0, 1 ] }, Y: { Domain: [ 0, 1 ], Range: [ 0, 1 ] } })).to.equal(null);
			Expect(libGeometry.createScale({ X: { Domain: [ 0, 'Missing' ], Range: [ 0, 1 ] }, Y: { Domain: [ 0, 1 ], Range: [ 0, 1 ] } }, () => undefined)).to.equal(null);
			Expect(libGeometry.createScale({ Type: 'Nonsense' })).to.equal(null);
		});

		test('a Ternary scale puts each pure composition at its corner and the even mix at the centroid', () =>
		{
			let tmpScale = libGeometry.createScale({ Type: 'Ternary', Corners: CORNERS });
			Expect(tmpScale.forward([ 100, 0, 0 ])).to.deep.equal({ X: 0, Y: 100 });
			Expect(tmpScale.forward([ 0, 100, 0 ])).to.deep.equal({ X: 100, Y: 100 });
			Expect(tmpScale.forward([ 0, 0, 100 ])).to.deep.equal({ X: 50, Y: 0 });
			let tmpCentroid = tmpScale.forward([ 1, 1, 1 ]);
			Expect(tmpCentroid.X).to.be.closeTo(50, 1e-9);
			Expect(tmpCentroid.Y).to.be.closeTo(66.6667, 1e-3);
			Expect(tmpScale.forward([ 0, 0, 0 ])).to.equal(null);
			Expect(tmpScale.forward([ -1, 50, 51 ])).to.equal(null);
		});

		test('a Ternary scale places values that miss the total by their proportions', () =>
		{
			let tmpScale = libGeometry.createScale({ Type: 'Ternary', Corners: CORNERS, Total: 100 });
			Expect(tmpScale.forward([ 30, 30, 30 ])).to.deep.equal(tmpScale.forward([ 1, 1, 1 ]));
		});

		test('a Ternary scale inverts, and clamps a point outside onto the triangle', () =>
		{
			let tmpScale = libGeometry.createScale({ Type: 'Ternary', Corners: CORNERS, Total: 100 });
			let tmpPoint = tmpScale.forward([ 20, 30, 50 ]);
			let tmpValues = tmpScale.inverse(tmpPoint.X, tmpPoint.Y);
			Expect(tmpValues[0]).to.be.closeTo(20, 1e-9);
			Expect(tmpValues[1]).to.be.closeTo(30, 1e-9);
			Expect(tmpValues[2]).to.be.closeTo(50, 1e-9);
			let tmpOutside = tmpScale.inverse(-40, 120);
			Expect(tmpOutside.every((pValue) => pValue >= 0)).to.equal(true);
			Expect(tmpOutside.reduce((pSum, pValue) => pSum + pValue, 0)).to.be.closeTo(100, 1e-9);
		});

		test('a degenerate Ternary triangle is refused', () =>
		{
			Expect(libGeometry.createScale({ Type: 'Ternary', Corners: { A: [ 0, 0 ], B: [ 10, 10 ], C: [ 20, 20 ] } })).to.equal(null);
		});

		test('roundToTotal keeps the sum; roundValues handles negative decimals without float noise', () =>
		{
			Expect(libGeometry.roundToTotal([ 33.4, 33.3, 33.3 ], 0, 100)).to.deep.equal([ 34, 33, 33 ]);
			Expect(libGeometry.roundToTotal([ 33.3333, 33.3333, 33.3334 ], 0, 100).reduce((pSum, pValue) => pSum + pValue, 0)).to.equal(100);
			Expect(libGeometry.roundToTotal([ 12.345, 37.655, 50 ], 1, 100)).to.deep.equal([ 12.3, 37.7, 50 ]);
			Expect(libGeometry.roundValues([ 1234.5, 1236 ], -1)).to.deep.equal([ 1230, 1240 ]);
			Expect(libGeometry.roundValues([ 1.2345 ], 2)).to.deep.equal([ 1.23 ]);
		});

		test('clientToViewBox honours letterboxing from xMidYMid meet, and none', () =>
		{
			let tmpViewBox = { X: 0, Y: 0, Width: 200, Height: 100 };
			// 400 x 400 box: scale 2, content 400 x 200 centred vertically (offset 100).
			let tmpRect = { left: 10, top: 20, width: 400, height: 400 };
			Expect(libGeometry.clientToViewBox(tmpRect, tmpViewBox, 10, 120)).to.deep.equal({ X: 0, Y: 0 });
			Expect(libGeometry.clientToViewBox(tmpRect, tmpViewBox, 410, 320)).to.deep.equal({ X: 200, Y: 100 });
			Expect(libGeometry.clientToViewBox(tmpRect, tmpViewBox, 410, 420, 'none')).to.deep.equal({ X: 200, Y: 100 });
			Expect(libGeometry.clientToViewBox({ left: 0, top: 0, width: 0, height: 10 }, tmpViewBox, 1, 1)).to.equal(null);
		});

		test('tickValues honours Values, Step and Count', () =>
		{
			Expect(libGeometry.tickValues([ 0, 12 ], { Step: 3 })).to.deep.equal([ 0, 3, 6, 9, 12 ]);
			Expect(libGeometry.tickValues([ 0, 2000 ], { Count: 4 })).to.deep.equal([ 0, 500, 1000, 1500, 2000 ]);
			Expect(libGeometry.tickValues([ 0, 1 ], { Step: 0.1 })).to.have.length(11);
			Expect(libGeometry.tickValues([ 0, 1 ], { Step: 0.1 })[3]).to.equal(0.3);
			Expect(libGeometry.tickValues([ 0, 10 ], { Values: [ 12, 5, 'x', 1 ] })).to.deep.equal([ 1, 5 ]);
		});
	});

	suite('Regions', () =>
	{
		test('evaluateLimits: empty, fail, desired, pass', () =>
		{
			let tmpLimits = { Max: 2, DesiredMax: 1.5 };
			Expect(libRegions.evaluateLimits('', tmpLimits)).to.equal('empty');
			Expect(libRegions.evaluateLimits(null, tmpLimits)).to.equal('empty');
			Expect(libRegions.evaluateLimits('2.1', tmpLimits)).to.equal('fail');
			Expect(libRegions.evaluateLimits(1.7, tmpLimits)).to.equal('desired');
			Expect(libRegions.evaluateLimits(2, tmpLimits)).to.equal('desired');
			Expect(libRegions.evaluateLimits(1, tmpLimits)).to.equal('pass');
			Expect(libRegions.evaluateLimits(4, { Min: 5 })).to.equal('fail');
			Expect(libRegions.evaluateLimits('n/a', { Min: 5 })).to.equal('empty', 'text is not a measurement');
			Expect(libRegions.evaluateLimits('anything', {})).to.equal('pass');
		});

		test('rollupStatus: fail over desired over pass over empty', () =>
		{
			Expect(libRegions.rollupStatus([ 'pass', 'fail', 'desired' ])).to.equal('fail');
			Expect(libRegions.rollupStatus([ 'pass', 'desired' ])).to.equal('desired');
			Expect(libRegions.rollupStatus([ 'empty', 'pass' ])).to.equal('pass');
			Expect(libRegions.rollupStatus([ 'empty' ])).to.equal('empty');
			Expect(libRegions.rollupStatus([])).to.equal('');
		});

		test('normalizeKeys accepts an object keyed by KEY or an array', () =>
		{
			Expect(libRegions.normalizeKeys({ A: { Address: 'X' } })).to.deep.equal([ { Key: 'A', Address: 'X' } ]);
			Expect(libRegions.normalizeKeys([ { Key: 7, Address: 'Y' }, { Address: 'no key' }, null ])).to.deep.equal([ { Key: '7', Address: 'Y' } ]);
			Expect(libRegions.normalizeKeys('junk')).to.deep.equal([]);
		});

		test('buildRegionState computes statuses, rolls regions up, labels and summarizes', () =>
		{
			let tmpData = { A: '91', B: '1.7', C: '', D: 'pass-by-solver', S: 'FAIL!' };
			let tmpKeys = libRegions.normalizeKeys(
				{
					A: { Address: 'A', Max: 80, Unit: ' kg', Label: 'Load' },
					B: { Address: 'B', Max: 2, DesiredMax: 1.5, Unit: '%', Region: 'Shared' },
					C: { Address: 'C', Min: 5, Region: 'Shared', Input: 'CInput' },
					D: { Address: 'D', StatusAddress: 'S' }
				});
			let tmpState = libRegions.buildRegionState(tmpKeys, (pAddress) => tmpData[pAddress], { ActiveKey: 'C' });
			let tmpByKey = {};
			tmpState.Keys.forEach((pKey) =>
			{
				tmpByKey[pKey.Key] = pKey;
			});
			Expect(tmpByKey.A.Status).to.equal('fail');
			Expect(tmpByKey.A.LabelText).to.equal('A = 91 kg');
			Expect(tmpByKey.A.LimitText).to.equal('≤ 80 kg');
			Expect(tmpByKey.A.Max).to.equal(80);
			Expect(tmpByKey.C.LabelText).to.equal('C');
			Expect(tmpByKey.C.Active).to.equal(true);
			Expect(tmpByKey.D.Status).to.equal('fail', 'a solver status is normalized into a CSS token');
			Expect(tmpState.Regions.Shared.Status).to.equal('desired');
			Expect(tmpState.Regions.Shared.Active).to.equal(true);
			Expect(tmpState.Summary).to.deep.equal({ Total: 4, Pass: 0, Desired: 1, Fail: 2, Empty: 1, Missing: 1, Failed: 'A,D', Result: 'Fail' });
		});

		test('Limit text shows desired limits only when the regions name a label for them', () =>
		{
			let tmpKeys = libRegions.normalizeKeys(
				{
					B: { Address: 'B', Max: 2, DesiredMax: 1.5, Unit: '%' },
					W: { Address: 'W', Min: 36, DesiredMin: 48, DesiredMax: 60, Unit: ' in' },
					O: { Address: 'O', DesiredMin: 3 },
					T: { Address: 'T', Max: 9, LimitText: 'see sheet 2' }
				});
		let fLimitText = (pOptions) =>
		{
			let tmpByKey = {};
			libRegions.buildRegionState(tmpKeys, () => '', pOptions).Keys.forEach((pKey) =>
			{
				tmpByKey[pKey.Key] = pKey.LimitText;
			});
			return tmpByKey;
		};
		Expect(fLimitText({})).to.deep.equal({ B: '≤ 2%', W: '≥ 36 in', O: '', T: 'see sheet 2' });
		Expect(fLimitText({ DesiredLimitLabel: 'desired' })).to.deep.equal({ B: '≤ 2%, desired ≤ 1.5%', W: '≥ 36 in, desired 48 – 60 in', O: 'desired ≥ 3', T: 'see sheet 2' });
		Expect(fLimitText({ DesiredLimitLabel: '  ' })).to.deep.equal({ B: '≤ 2%', W: '≥ 36 in', O: '', T: 'see sheet 2' });
		});

		test('buildRegionState reports Incomplete only for missing required keys, and nothing for no keys', () =>
		{
			let tmpState = libRegions.buildRegionState(libRegions.normalizeKeys({ A: { Address: 'A', Max: 5 }, B: { Address: 'B' } }), (pAddress) => ({ A: 3 })[pAddress]);
			Expect(tmpState.Summary.Result).to.equal('Incomplete');
			let tmpOptional = libRegions.buildRegionState(libRegions.normalizeKeys({ A: { Address: 'A', Max: 5 }, B: { Address: 'B', Required: false } }), (pAddress) => ({ A: 3 })[pAddress]);
			Expect(tmpOptional.Summary.Result).to.equal('Pass');
			Expect(tmpOptional.Summary.Empty).to.equal(1);
			Expect(libRegions.buildRegionState([], () => 1).Summary.Result).to.equal('');
		});

		test('a LabelText function and Decimals shape the label', () =>
		{
			let tmpState = libRegions.buildRegionState(libRegions.normalizeKeys({ A: { Address: 'A', Decimals: 1 } }), () => 2, { LabelText: (pKey) => `[${pKey.Display}]` });
			Expect(tmpState.Keys[0].Display).to.equal('2.0');
			Expect(tmpState.Keys[0].LabelText).to.equal('[2.0]');
		});
	});

	suite('SVG ingest', () =>
	{
		test('strips scripts, foreignObject, event attributes and script URLs', () =>
		{
			let tmpPrepared = libSVG.prepareSVG('<svg viewBox="0 0 10 10"><script>alert(1)</script><foreignObject><div>x</div></foreignObject><rect onclick="alert(2)" onmouseover="alert(3)" width="1"/><a href="javascript:alert(4)"><text>t</text></a><a href="https://example.com/"><text>ok</text></a></svg>', null);
			Expect(tmpPrepared.Error).to.equal(null);
			Expect(tmpPrepared.Markup).to.not.match(/script|foreignObject|onclick|onmouseover|javascript:/i);
			Expect(tmpPrepared.Markup).to.include('https://example.com/');
			Expect(tmpPrepared.ViewBox).to.deep.equal({ X: 0, Y: 0, Width: 10, Height: 10 });
		});

		test('binds data-region classes, titles and data-label text', () =>
		{
			let tmpState = libRegions.buildRegionState(libRegions.normalizeKeys({ A: { Address: 'A', Max: 8, Unit: '%', Label: 'Share' } }), () => 9);
			let tmpPrepared = libSVG.prepareSVG('<g data-region="A"><rect/></g><g data-region="Z"><rect/></g><text data-label="A">A</text>',
				{ Regions: tmpState.Regions, Labels: { A: tmpState.Keys[0] }, Clickable: true, Selected: 'Z' });
			let tmpHost = document.createElement('div');
			tmpHost.innerHTML = `<svg>${tmpPrepared.Markup}</svg>`;
			let tmpRegion = tmpHost.querySelector('[data-region="A"]');
			Expect(tmpRegion.getAttribute('class')).to.include('pict-viz-status-fail');
			Expect(tmpRegion.getAttribute('class')).to.include('is-clickable');
			Expect(tmpRegion.getAttribute('tabindex')).to.equal('0');
			Expect(tmpRegion.querySelector('title').textContent).to.equal('A: Share = 9% (≤ 8%)');
			Expect(tmpHost.querySelector('[data-region="Z"]').getAttribute('class')).to.include('is-selected');
			Expect(tmpHost.querySelector('[data-region="Z"]').getAttribute('class')).to.not.include('pict-viz-bound');
			Expect(tmpHost.querySelector('[data-label="A"]').textContent).to.equal('A = 9%');
			Expect(tmpPrepared.Markup).to.not.include('xmlns="http://www.w3.org/2000/svg"');
		});

		test('reports markup that does not parse', () =>
		{
			let tmpPrepared = libSVG.prepareSVG('<svg><g></svg>', null);
			Expect(tmpPrepared.Error).to.be.a('string');
			Expect(tmpPrepared.Markup).to.equal('');
		});

		test('falls back to pattern stripping without a DOM parser', () =>
		{
			let tmpPrepared = libSVG.prepareSVG('<svg viewBox="0 0 5 5"><script>x()</script><rect onclick="y()"/></svg>', null, { DOMParser: null, XMLSerializer: null });
			Expect(tmpPrepared.Markup).to.not.match(/script|onclick/);
		});

		test('fitNestedSVG sizes a nested document to the box', () =>
		{
			let tmpMarkup = libSVG.fitNestedSVG('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" width="50" height="50"><rect/></svg>', { X: 1, Y: 2, Width: 300, Height: 200 });
			Expect(tmpMarkup).to.equal('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" x="1" y="2" width="300" height="200"><rect/></svg>');
		});

		test('isScriptURL catches obfuscated schemes', () =>
		{
			Expect(libSVG.isScriptURL(' JavaScript:alert(1)')).to.equal(true);
			Expect(libSVG.isScriptURL('java\u0009script:alert(1)')).to.equal(true);
			Expect(libSVG.isScriptURL('data:text/html;base64,xx')).to.equal(true);
			Expect(libSVG.isScriptURL('data:image/png;base64,xx')).to.equal(false);
			Expect(libSVG.isScriptURL('./floor.png')).to.equal(false);
		});
	});

	suite('Provider', () =>
	{
		test('composes layers in order with visibility, media and opacity', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Flags = { On: 1, Off: '0' };
			let tmpInput = buildInput('Viz',
				{
					ViewBox: '0 0 100 50',
					Layers:
					[
						{ Hash: 'Basis', Type: 'SVG', Markup: '<rect class="basis"/>' },
						{ Hash: 'Shown', Type: 'Template', VisibleWhen: 'AppData.Flags.On', Template: '<circle class="shown"/>' },
						{ Hash: 'Hidden', Type: 'Template', VisibleWhen: 'AppData.Flags.Off', Template: '<circle class="hidden"/>' },
						{ Hash: 'NotHidden', Type: 'Template', HiddenWhen: 'AppData.Flags.Off', Opacity: 0.5, Template: '<circle class="nothidden"/>' },
						{ Hash: 'ScreenOnly', Type: 'Template', Media: 'screen', Template: '<circle class="screen"/>' },
						{ Hash: 'PrintOnly', Type: 'Template', Media: 'print', Print: true, Template: '<circle class="print"/>' }
					],
					Panels: [ { Hash: 'Top', Position: 'Before', Template: '<b>{~D:Record.Name~}</b>' }, { Hash: 'Bottom', Template: 'after' } ]
				});
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			let tmpLayers = Array.from(slot('Viz').querySelectorAll('[data-pict-viz-layer]')).map((pLayer) => pLayer.getAttribute('data-pict-viz-layer'));
			Expect(tmpLayers).to.deep.equal([ 'Basis', 'Shown', 'NotHidden', 'ScreenOnly', 'PrintOnly' ]);
			Expect(slot('Viz').querySelector('[data-pict-viz-layer="NotHidden"]').getAttribute('opacity')).to.equal('0.5');
			Expect(slot('Viz').querySelector('[data-pict-viz-layer="ScreenOnly"]').getAttribute('class')).to.include('pict-viz-media-screen');
			Expect(slot('Viz').querySelector('[data-pict-viz-layer="PrintOnly"]').getAttribute('class')).to.include('pict-viz-media-print');
			Expect(slot('Viz').querySelector('svg.pict-viz-svg').getAttribute('viewBox')).to.equal('0 0 100 50');
			let tmpFrame = slot('Viz').querySelector('.pict-viz-frame');
			Expect(tmpFrame.firstElementChild.getAttribute('data-pict-viz-panel')).to.equal('Top');
			Expect(tmpFrame.lastElementChild.getAttribute('data-pict-viz-panel')).to.equal('Bottom');
			Expect(tmpFrame.firstElementChild.textContent).to.equal('Viz drawing');
		});

		test('print mode leaves screen-only layers out entirely', () =>
		{
			let { Provider: tmpProvider } = setup([ 'Viz' ], 'print');
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', { Layers: [ { Hash: 'S', Media: 'screen', Template: '<g/>' }, { Hash: 'P', Media: 'print', Template: '<g/>' } ] }), '', '', '');
			Expect(slot('Viz').querySelector('[data-pict-viz-layer="S"]')).to.equal(null);
			Expect(slot('Viz').querySelector('[data-pict-viz-layer="P"]')).to.not.equal(null);
		});

		test('a whole <svg> basis supplies the viewBox and nests to fill it', () =>
		{
			let { Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', { Layers: [ { Type: 'SVG', Markup: '<svg viewBox="0 0 480 360"><rect/></svg>' } ] }), '', '', '');
			Expect(slot('Viz').querySelector('svg.pict-viz-svg').getAttribute('viewBox')).to.equal('0 0 480 360');
			let tmpNested = slot('Viz').querySelector('[data-pict-viz-layer] svg');
			Expect(tmpNested.getAttribute('width')).to.equal('480');
			Expect(tmpNested.getAttribute('height')).to.equal('360');
		});

		test('image layers take an href or an address and refuse script URLs', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz', 'Bad' ]);
			tmpPict.AppData.Photo = 'data:image/png;base64,AAAA';
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', { ViewBox: '0 0 10 10', Layers: [ { Type: 'Image', HrefAddress: 'AppData.Photo', X: 1, Width: 5 } ] }), '', '', '');
			let tmpImage = slot('Viz').querySelector('image');
			Expect(tmpImage.getAttribute('href')).to.equal('data:image/png;base64,AAAA');
			Expect(tmpImage.getAttribute('x')).to.equal('1');
			Expect(tmpImage.getAttribute('width')).to.equal('5');
			Expect(tmpImage.getAttribute('height')).to.equal('10');
			tmpProvider.onInputInitialize(null, null, null, buildInput('Bad', { Layers: [ { Type: 'Image', Href: 'javascript:alert(1)' } ] }), '', '', '');
			Expect(slot('Bad').querySelector('image')).to.equal(null);
		});

		test('geometry reaches templates: points, From lists with Last, vertices, spans and ticks', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Mix = { A: 0, B: 0, C: 100 };
			tmpPict.AppData.History = [ { A: 100, B: 0, C: 0 }, { A: 0, B: 100, C: 0 }, { A: 0, B: 0, C: 0 }, { A: 50, B: 50, C: 0 } ];
			tmpPict.AppData.Zone = [ [ 100, 0, 0 ], [ 0, 100, 0 ], [ 0, 0, 100 ] ];
			let tmpInput = buildInput('Viz',
				{
					ViewBox: '0 0 100 100',
					Scales: { Mix: { Type: 'Ternary', Corners: CORNERS }, Line: { X: { Domain: [ 0, 10 ], Range: [ 0, 100 ] }, Y: { Domain: [ 0, 10 ], Range: [ 100, 0 ] } } },
					Geometry:
					{
						Sample: { Scale: 'Mix', Point: [ 'AppData.Mix.A', 'AppData.Mix.B', 'AppData.Mix.C' ] },
						History: { Scale: 'Mix', From: 'AppData.History', Point: [ 'A', 'B', 'C' ], Last: 2 },
						Zone: { Scale: 'Mix', Vertices: 'AppData.Zone' },
						Bar: { Scale: 'Line', Start: [ 2, 0 ], End: [ 4, 5 ] },
						Ticks: { Scale: 'Line', Ticks: { Axis: 'X', Step: 5, Prefix: 'W' } }
					},
					Templates: { 'Test-History-Point': '<circle cx="{~D:Record.X~}" cy="{~D:Record.Y~}" data-i="{~D:Record.Index~}"/>' },
					Layers:
					[
						{ Hash: 'L', Template: '<circle id="s" cx="{~D:Record.Geometry.Sample.X~}" cy="{~D:Record.Geometry.Sample.Y~}"/>{~TS:Test-History-Point:Record.Geometry.History~}<polygon id="z" points="{~D:Record.Geometry.Zone.Points~}"/><rect id="b" x="{~D:Record.Geometry.Bar.RectX~}" y="{~D:Record.Geometry.Bar.RectY~}" width="{~D:Record.Geometry.Bar.RectWidth~}" height="{~D:Record.Geometry.Bar.RectHeight~}"/>' }
					]
				});
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			let tmpSlot = slot('Viz');
			Expect(tmpSlot.querySelector('#s').getAttribute('cx')).to.equal('50');
			Expect(tmpSlot.querySelector('#s').getAttribute('cy')).to.equal('0');
			let tmpHistory = Array.from(tmpSlot.querySelectorAll('[data-i]'));
			Expect(tmpHistory.map((pPoint) => pPoint.getAttribute('data-i'))).to.deep.equal([ '1', '3' ], 'the all-zero row is dropped, then the last two kept');
			Expect(tmpSlot.querySelector('#z').getAttribute('points')).to.equal('0,100 100,100 50,0');
			Expect([ 'x', 'y', 'width', 'height' ].map((pName) => tmpSlot.querySelector('#b').getAttribute(pName))).to.deep.equal([ '20', '50', '20', '50' ]);
			let tmpTicks = tmpProvider.instances.Viz.LastContext.Geometry.Ticks;
			Expect(tmpTicks.map((pTick) => pTick.Label)).to.deep.equal([ 'W0', 'W5', 'W10' ]);
			Expect(tmpTicks[1].X).to.equal(50);
			Expect(tmpTicks[1].Y).to.equal(100);
		});

		test('a scale that cannot be built is reported in the drawing, not thrown', () =>
		{
			let { Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', { Scales: { Bad: { Type: 'Ternary', Corners: {} } }, Geometry: { P: { Scale: 'Bad', Point: [ 1, 1, 1 ] }, Q: { Scale: 'Missing', Point: [ 1, 1 ] } } }), '', '', '');
			let tmpErrors = Array.from(slot('Viz').querySelectorAll('.pict-viz-error')).map((pError) => pError.textContent);
			Expect(tmpErrors).to.have.length(3);
			Expect(tmpErrors[0]).to.include('Scale [Bad]');
		});

		test('regions bind across a variant chosen from the data, and the summary reaches panels', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Thing = { Style: 'Tall', A: 12, B: 1 };
			tmpPict.AppData.Catalog =
			{
				Wide: { Layers: [ { Type: 'SVG', Markup: '<g data-region="W"><rect/></g>' } ] },
				Tall: { Layers: [ { Type: 'SVG', Markup: '<g data-region="A"><rect/></g><text data-label="A">A</text>' } ], Regions: { Keys: { A: { Address: 'AppData.Thing.A', Max: 10 } } } }
			};
			let tmpInput = buildInput('Viz',
				{
					Variants: { Address: 'AppData.Thing.Style', MapAddress: 'AppData.Catalog', Default: 'Wide' },
					Regions: { LabelTemplate: '{~D:Record.Key~}:{~D:Record.Status~}' },
					Panels: [ { Template: '{~D:Record.Variant~} {~D:Record.Regions.Summary.Result~}' } ]
				});
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			Expect(slot('Viz').querySelector('[data-region="A"]').getAttribute('class')).to.include('pict-viz-status-fail');
			Expect(slot('Viz').querySelector('[data-label="A"]').textContent).to.equal('A:fail');
			Expect(slot('Viz').querySelector('.pict-viz-panel').textContent).to.equal('Tall Fail');
			Expect(slot('Viz').querySelector('.pict-viz-frame').getAttribute('data-pict-viz-result')).to.equal('fail');
			tmpPict.AppData.Thing.Style = 'Unknown';
			tmpProvider.onDataMarshalToForm(null, null, null, tmpInput, '', '', '');
			Expect(slot('Viz').querySelector('[data-region="W"]')).to.not.equal(null, 'an unknown variant falls back to the Default');
		});

		test('an unchanged render does not touch the DOM', () =>
		{
			let { Provider: tmpProvider } = setup([ 'Viz' ]);
			let tmpInput = buildInput('Viz', { Layers: [ { Template: '<g/>' } ] });
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			Expect(tmpProvider.renderInstance(tmpProvider.instances.Viz)).to.equal(false);
			slot('Viz').innerHTML = '';
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			Expect(slot('Viz').querySelector('svg')).to.not.equal(null, 're-initializing (a section re-render) always repaints');
		});

		test('assignFromViewPoint writes through the scale, rounds ternaries to the total and respects literals', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Mix = { A: 10, B: 10, C: 80 };
			tmpPict.AppData.Goal = 100;
			let tmpInput = buildInput('Viz',
				{
					Scales: { Mix: { Type: 'Ternary', Corners: CORNERS }, Line: { X: { Domain: [ 0, 10 ], Range: [ 0, 100 ] }, Y: { Domain: [ 0, 1000 ], Range: [ 100, 0 ] }, Clamp: true } },
					Geometry:
					{
						Sample: { Scale: 'Mix', Point: [ 'AppData.Mix.A', 'AppData.Mix.B', 'AppData.Mix.C' ], Round: 0 },
						Goal: { Scale: 'Line', Point: [ 0, 'AppData.Goal' ], Round: -1 }
					}
				});
			tmpProvider.onInputInitialize(null, null, null, tmpInput, '', '', '');
			Expect(tmpProvider.assignFromViewPoint('Viz', 'Sample', null, { X: 50, Y: 66.6667 })).to.equal(true);
			Expect(tmpPict.AppData.Mix.A + tmpPict.AppData.Mix.B + tmpPict.AppData.Mix.C).to.equal(100);
			Expect([ tmpPict.AppData.Mix.A, tmpPict.AppData.Mix.B, tmpPict.AppData.Mix.C ].sort()).to.deep.equal([ 33, 33, 34 ]);
			tmpProvider.assignFromViewPoint('Viz', 'Goal', null, { X: 99, Y: 37.4 });
			Expect(tmpPict.AppData.Goal).to.equal(630);
			tmpProvider.assignFromViewPoint('Viz', 'Goal', null, { X: 0, Y: -500 });
			Expect(tmpPict.AppData.Goal).to.equal(1000, 'the clamped scale keeps the value inside the domain');
			Expect(tmpProvider.assignFromViewPoint('Viz', 'Nope', null, { X: 0, Y: 0 })).to.equal(false);
			Expect(slot('Viz').querySelector('svg')).to.not.equal(null, 'without a form application the write repaints the drawing directly');
		});

		test('dragging a From-list point writes into that row', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Rows = [ { X: 1, Y: 1 }, { X: 2, Y: 2 } ];
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', { Geometry: { Rows: { From: 'AppData.Rows', Point: [ 'X', 'Y' ], Round: 0 } } }), '', '', '');
			tmpProvider.assignFromViewPoint('Viz', 'Rows', 1, { X: 40.2, Y: 60.7 });
			Expect(tmpPict.AppData.Rows).to.deep.equal([ { X: 1, Y: 1 }, { X: 40, Y: 61 } ]);
			Expect(tmpProvider.assignFromViewPoint('Viz', 'Rows', 9, { X: 1, Y: 1 })).to.equal(false);
		});

		test('clicks select, toggle, place, and are ignored in static mode or right after a drag', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz', 'Static' ]);
			tmpPict.AppData.Spot = { X: 0, Y: 0 };
			let tmpWrites = [];
			let tmpView = { setDataByInput: (pInput, pValue) => tmpWrites.push(pValue), getMarshalDestinationObject: () => tmpPict.AppData };
			let tmpConfiguration =
			{
				ViewBox: '0 0 100 100',
				SelectToggle: true,
				Geometry: { Spot: { Point: [ 'AppData.Spot.X', 'AppData.Spot.Y' ], Round: 0 } },
				Interaction: { Pick: 'Spot' },
				Layers: [ { Template: '<rect id="pick" width="100" height="100"/><circle id="pickme" data-pict-viz-select="Blue"/>' } ]
			};
			tmpProvider.onInputInitialize(tmpView, null, null, buildInput('Viz', tmpConfiguration), '', '', '');
			tmpProvider.onInputInitialize(tmpView, null, null, buildInput('Static', Object.assign({ Mode: 'static' }, tmpConfiguration)), '', '', '');

			Expect(tmpProvider.onClick({ target: slot('Viz').querySelector('#pickme') }, 'Viz')).to.equal(true);
			Expect(tmpWrites).to.deep.equal([ 'Blue' ]);
			tmpProvider.onClick({ target: slot('Viz').querySelector('#pickme') }, 'Viz');
			Expect(tmpWrites).to.deep.equal([ 'Blue', '' ], 'SelectToggle clears a repeated selection');

			let tmpSVG = slot('Viz').querySelector('svg.pict-viz-svg');
			tmpSVG.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });
			Expect(tmpProvider.onClick({ target: slot('Viz').querySelector('#pick'), clientX: 50, clientY: 150 }, 'Viz')).to.equal(true);
			Expect(tmpPict.AppData.Spot).to.deep.equal({ X: 25, Y: 75 });

			tmpProvider.instances.Viz.SuppressClickUntil = Date.now() + 1000;
			Expect(tmpProvider.onClick({ target: slot('Viz').querySelector('#pick'), clientX: 0, clientY: 0 }, 'Viz')).to.equal(false);
			Expect(tmpProvider.onClick({ target: slot('Viz').querySelector('#pick'), clientX: 0, clientY: 0 }, 'Viz')).to.equal(true, 'only one click is swallowed');

			Expect(tmpProvider.onClick({ target: slot('Static').querySelector('#pickme') }, 'Static')).to.equal(false);
			Expect(tmpProvider.onPointerDown({ target: slot('Static').querySelector('#pickme') }, 'Static')).to.equal(false);
		});

		test('a pointer drag moves the handle and arms the click suppression', (fDone) =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Spot = { X: 10, Y: 10 };
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz',
				{
					ViewBox: '0 0 100 100',
					Geometry: { Spot: { Point: [ 'AppData.Spot.X', 'AppData.Spot.Y' ], Round: 0 } },
					Layers: [ { Template: '<circle id="h" data-pict-viz-drag="Spot" cx="{~D:Record.Geometry.Spot.X~}"/>' } ]
				}), '', '', '');
			// Every repaint replaces the svg, so the layout stub goes on the prototype.
			let fOriginalRect = window.Element.prototype.getBoundingClientRect;
			window.Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
			const fFinish = (pError) =>
			{
				window.Element.prototype.getBoundingClientRect = fOriginalRect;
				fDone(pError);
			};
			Expect(tmpProvider.onPointerDown({ target: slot('Viz').querySelector('#h'), pointerId: 1, clientX: 10, clientY: 10, preventDefault: () => {} }, 'Viz')).to.equal(true);
			tmpProvider.onPointerMove({ pointerId: 2, clientX: 99, clientY: 99 }, 'Viz');
			Expect(tmpProvider.instances.Viz.Drag.Moved).to.equal(false, 'another pointer is ignored');
			tmpProvider.onPointerMove({ pointerId: 1, clientX: 30, clientY: 40 }, 'Viz');
			setTimeout(() =>
			{
				try
				{
					Expect(tmpPict.AppData.Spot).to.deep.equal({ X: 30, Y: 40 }, 'the scheduled frame applied the move');
					tmpProvider.onPointerUp({ type: 'pointerup', pointerId: 1, clientX: 70, clientY: 20 }, 'Viz');
					Expect(tmpPict.AppData.Spot).to.deep.equal({ X: 70, Y: 20 });
					Expect(tmpProvider.instances.Viz.Drag).to.equal(null);
					Expect(tmpProvider.instances.Viz.SuppressClickUntil).to.be.greaterThan(Date.now());
					Expect(slot('Viz').querySelector('#h').getAttribute('cx')).to.equal('70');
					fFinish();
				}
				catch (pError)
				{
					fFinish(pError);
				}
			}, 60);
		});

		test('arrow keys nudge a focused handle and give focus back after the repaint', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Spot = { X: 50, Y: 50 };
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz',
				{
					ViewBox: '0 0 100 100',
					Geometry: { Spot: { Point: [ 'AppData.Spot.X', 'AppData.Spot.Y' ], Round: 0, KeyStep: 5 } },
					Layers: [ { Template: '<circle id="h" tabindex="0" data-pict-viz-drag="Spot" cx="{~D:Record.Geometry.Spot.X~}"/>' } ]
				}), '', '', '');
			let tmpPrevented = false;
			slot('Viz').querySelector('#h').focus();
			Expect(tmpProvider.onKeyDown({ key: 'ArrowRight', target: slot('Viz').querySelector('#h'), preventDefault: () => { tmpPrevented = true; } }, 'Viz')).to.equal(true);
			Expect(tmpPict.AppData.Spot).to.deep.equal({ X: 55, Y: 50 });
			Expect(tmpPrevented).to.equal(true);
			Expect(document.activeElement.id).to.equal('h');
			tmpProvider.onKeyDown({ key: 'ArrowUp', shiftKey: true, target: document.activeElement, preventDefault: () => {} }, 'Viz');
			Expect(tmpPict.AppData.Spot).to.deep.equal({ X: 55, Y: 0 });
			Expect(tmpProvider.onKeyDown({ key: 'q', target: document.activeElement, preventDefault: () => {} }, 'Viz')).to.equal(false);
		});

		test('Regions.Editor lists the active keys as inputs, or as a table when static', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz', 'Static' ]);
			tmpPict.AppData.Part = { A: 12, B: '' };
			let tmpConfiguration =
			{
				Regions: { Keys: { A: { Address: 'AppData.Part.A', Label: 'Load', Unit: ' kg', Max: 10 }, B: { Address: 'AppData.Part.B', Label: 'Depth', Min: 2 } }, Editor: { Title: 'Reading' } },
				Layers: [ { Type: 'SVG', Markup: '<g data-region="A"><rect/></g><g data-region="B"><rect/></g>' } ]
			};
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz', tmpConfiguration), '', '', '');
			tmpProvider.onInputInitialize(null, null, null, buildInput('Static', Object.assign({ Mode: 'static' }, tmpConfiguration)), '', '', '');
			let tmpEditors = Array.from(slot('Viz').querySelectorAll('[data-pict-viz-editor]'));
			Expect(tmpEditors.map((pEditor) => pEditor.getAttribute('data-pict-viz-editor'))).to.deep.equal([ 'A', 'B' ]);
			Expect(tmpEditors[0].value).to.equal('12');
			Expect(slot('Viz').querySelector('[data-pict-viz-key="A"]').getAttribute('class')).to.include('pict-viz-status-fail');
			Expect(slot('Viz').querySelector('[data-region="A"]').getAttribute('tabindex')).to.equal('0', 'an editor makes regions clickable');
			Expect(slot('Viz').querySelector('[data-pict-viz-panel="Editor"]').getAttribute('class')).to.include('pict-viz-media-screen');
			Expect(slot('Viz').querySelector('[data-pict-viz-panel="Readout"]').getAttribute('class')).to.include('pict-viz-media-print', 'an interactive drawing prints the table, not the inputs');
			Expect(slot('Static').querySelector('[data-pict-viz-editor]')).to.equal(null);
			Expect(slot('Static').querySelector('[data-pict-viz-panel="Readout"]').getAttribute('class')).to.not.include('pict-viz-media-print');
			let tmpCells = Array.from(slot('Static').querySelectorAll('.pict-viz-readout tbody tr:first-child td')).map((pCell) => pCell.textContent);
			Expect(tmpCells).to.deep.equal([ 'A', 'Load', '12 kg', '≤ 10 kg', 'Fail' ]);
			Expect(slot('Static').querySelector('.pict-viz-readout th:nth-child(2)').textContent).to.equal('Reading');
		});

		test('editing a key writes on change, commits on the next tick and keeps the editor focused', (fDone) =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Part = { A: 12, B: 3 };
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz',
				{
					Regions: { Keys: { A: { Address: 'AppData.Part.A', Max: 10 }, B: { Address: 'AppData.Part.B' } }, Editor: true },
					Layers: [ { Type: 'SVG', Markup: '<g data-region="A"><rect/></g><text data-label="A">A</text>' } ]
				}), '', '', '');
			let tmpEditor = slot('Viz').querySelector('[data-pict-viz-editor="A"]');
			tmpEditor.focus();
			tmpProvider.focusKey('Viz', 'A');
			Expect(slot('Viz').querySelector('[data-pict-viz-editor="A"]')).to.equal(tmpEditor, 'focusing does not repaint');
			Expect(slot('Viz').querySelector('[data-region="A"]').getAttribute('class')).to.include('is-active');
			Expect(slot('Viz').querySelector('[data-pict-viz-key="A"]').getAttribute('class')).to.include('is-active');
			Expect(tmpProvider.editKey('Viz', 'A', ' 8 ')).to.equal(true);
			// Tabbing on moves focus to B; its blur on the repaint must not lose track of it.
			slot('Viz').querySelector('[data-pict-viz-editor="B"]').focus();
			tmpProvider.focusKey('Viz', 'B');
			Expect(tmpPict.AppData.Part.A).to.equal(8);
			Expect(tmpProvider.editKey('Viz', 'Nope', '1')).to.equal(false);
			setTimeout(() =>
			{
				try
				{
					Expect(slot('Viz').querySelector('[data-pict-viz-key="A"]').getAttribute('class')).to.include('pict-viz-status-pass');
					Expect(slot('Viz').querySelector('[data-label="A"]').textContent).to.equal('A = 8');
					Expect(document.activeElement.getAttribute('data-pict-viz-editor')).to.equal('B', 'the repainted editor has focus back');
					tmpProvider.editKey('Viz', 'B', '');
					Expect(tmpPict.AppData.Part.B).to.equal('');
					fDone();
				}
				catch (pError)
				{
					fDone(pError);
				}
			}, 10);
		});

		test('clicking a region focuses its editor', () =>
		{
			let { Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpProvider.onInputInitialize(null, null, null, buildInput('Viz',
				{
					Regions: { Keys: { A: { Address: 'AppData.Nothing' } }, Editor: true },
					Layers: [ { Type: 'SVG', Markup: '<g data-region="A"><rect id="r"/></g>' } ]
				}), '', '', '');
			Expect(tmpProvider.onClick({ target: slot('Viz').querySelector('#r') }, 'Viz')).to.equal(true);
			Expect(document.activeElement.getAttribute('data-pict-viz-editor')).to.equal('A');
		});

		test('sizing: Height caps the height and narrows the box to the drawing; MinWidth keeps text readable', () =>
		{
			let { Provider: tmpProvider } = setup([]);
			let tmpTall = { X: 0, Y: 0, Width: 260, Height: 480 };
			Expect(tmpProvider.buildSizeStyle({}, tmpTall)).to.equal('');
			Expect(tmpProvider.buildSizeStyle({ Height: 420 }, tmpTall)).to.equal(' style="max-height:420px;max-width:227.5px;"');
			Expect(tmpProvider.buildSizeStyle({ Height: '50vh', MinWidth: '30em' }, { X: 0, Y: 0, Width: 1000, Height: 500 })).to.equal(' style="max-height:50vh;max-width:calc(50vh * 2);min-width:30em;"');
			Expect(tmpProvider.buildSizeStyle({ Height: '10px;background:url(x)', MinWidth: '50%' }, tmpTall)).to.equal('', 'anything but a plain length is ignored');
			Expect(tmpProvider.buildSizeStyle({ PrintHeight: '3in' }, { X: 0, Y: 0, Width: 400, Height: 300 })).to.equal(' style="--pict-viz-print-height:3in;--pict-viz-print-width:calc(3in * 1.3333);"');
		});

		test('in a record set, each row gets its own drawing that reads and writes its own row', () =>
		{
			document.body.innerHTML = [ 0, 1 ].map((pRow) => `<div id="DISPLAY-FOR-TABULAR-Viz-input-${pRow}" class="pict-viz" data-pict-viz-mode="interactive"></div>`).join('');
			let tmpPict = new libPict();
			tmpPict.LogNoisiness = 0;
			tmpPict.addProvider('Pict-Input-Visualization', libVisualization.default_configuration, libVisualization);
			let tmpProvider = tmpPict.providers['Pict-Input-Visualization'];
			tmpPict.AppData.Parts = [ { Load: 50, Spot: { X: 10, Y: 10 } }, { Load: 95, Spot: { X: 20, Y: 20 } } ];
			let tmpSelected = [];
			let tmpView =
			{
				getMarshalDestinationObject: () => tmpPict.AppData,
				getTabularRecordData: (pGroupIndex, pRowIndex) => tmpPict.AppData.Parts[pRowIndex],
				setDataTabularByHash: (pGroupIndex, pHash, pRowIndex, pValue) => tmpSelected.push([ pRowIndex, pValue ])
			};
			let tmpInput = buildInput('Viz',
				{
					ViewBox: '0 0 100 100',
					Geometry: { Spot: { Point: [ 'Spot.X', 'Spot.Y' ], Round: 0 } },
					Regions: { Keys: { L: { Address: 'Load', Max: 80 } }, Editor: true },
					Layers: [ { Type: 'SVG', Markup: '<g data-region="L"><rect/></g>' }, { Template: '<circle id="spot" cx="{~D:Record.Geometry.Spot.X~}" data-load="{~D:Record.Data.Load~}" data-row="{~D:Record.Row~}"/><circle id="pick" data-pict-viz-select="P{~D:Record.Row~}"/>' } ]
				});
			tmpInput.PictForm.GroupIndex = 3;
			tmpProvider.onInputInitializeTabular(tmpView, { GroupIndex: 3 }, tmpInput, '', '', 0, '');
			tmpProvider.onInputInitializeTabular(tmpView, { GroupIndex: 3 }, tmpInput, '', '', 1, '');
			let tmpRow = (pRow) => document.getElementById(`DISPLAY-FOR-TABULAR-Viz-input-${pRow}`);
			Expect(Object.keys(tmpProvider.instances).sort()).to.deep.equal([ 'Viz#0', 'Viz#1' ]);
			Expect(tmpRow(0).querySelector('#spot').getAttribute('data-load')).to.equal('50');
			Expect(tmpRow(1).querySelector('#spot').getAttribute('data-row')).to.equal('1');
			Expect(tmpRow(0).querySelector('[data-region="L"]').getAttribute('class')).to.include('pict-viz-status-pass');
			Expect(tmpRow(1).querySelector('[data-region="L"]').getAttribute('class')).to.include('pict-viz-status-fail');
			Expect(tmpRow(1).querySelector('[data-pict-viz-editor="L"]').getAttribute('onchange')).to.include("'Viz#1'");

			tmpProvider.assignFromViewPoint('Viz#1', 'Spot', null, { X: 61.2, Y: 40 });
			Expect(tmpPict.AppData.Parts[1].Spot).to.deep.equal({ X: 61, Y: 40 });
			Expect(tmpPict.AppData.Parts[0].Spot).to.deep.equal({ X: 10, Y: 10 }, 'the other row is untouched');
			tmpProvider.editKey('Viz#0', 'L', '81');
			Expect(tmpPict.AppData.Parts[0].Load).to.equal(81);
			tmpProvider.onClick({ target: tmpRow(1).querySelector('#pick') }, 'Viz#1');
			Expect(tmpSelected).to.deep.equal([ [ 1, 'P1' ] ], 'selection writes the row value');
		});

		test('Root nests every form-relative address, in a form or in a row', () =>
		{
			let { Pict: tmpPict, Provider: tmpProvider } = setup([ 'Viz' ]);
			tmpPict.AppData.Thing = { Parts: { A: 3 } };
			tmpProvider.onInputInitialize({ getMarshalDestinationObject: () => tmpPict.AppData }, null, null, buildInput('Viz',
				{
					Root: 'Thing',
					Regions: { Keys: { A: { Address: 'Parts.A', Max: 2 } }, Editor: true },
					Layers: [ { Template: '<text id="t">{~D:Record.Data.Parts.A~}/{~D:Record.Form.Thing.Parts.A~}</text>' } ]
				}), '', '', '');
			Expect(slot('Viz').querySelector('#t').textContent).to.equal('3/3');
			Expect(slot('Viz').querySelector('[data-pict-viz-key="A"]').getAttribute('class')).to.include('pict-viz-status-fail');
			tmpProvider.editKey('Viz', 'A', '1');
			Expect(tmpPict.AppData.Thing.Parts.A).to.equal(1);
			let tmpScope = tmpProvider.buildScope(null, buildInput('X', { Root: 'Inner' }), { Inner: { V: 7 } });
			Expect(tmpProvider.resolveValue(tmpScope, 'V')).to.equal(7);
			Expect(tmpProvider.resolveValue(tmpScope, 'AppData.Thing.Parts.A')).to.equal(1, 'absolute addresses ignore the scope');
		});

		test('an injected copy salts a Root, and leaves the addresses under it alone', () =>
		{
			const libMetacontroller = require('../source/views/Pict-View-Form-Metacontroller.js');
			const libBehaviors = require('../source/providers/Pict-Provider-DynamicFormSolverBehaviors.js');
			let tmpPict = new libPict({ Product: 'RootSalt', LogStreams: [ { streamtype: 'console', level: 'fatal' } ] });
			tmpPict.addProvider('DynamicFormSolverBehaviors', {}, libBehaviors);
			tmpPict.providers.DynamicFormSolverBehaviors.injectBehaviors(tmpPict.instantiateServiceProviderIfNotExists('ExpressionParser'));
			tmpPict.providers.DataBroker.marshalDestination = 'AppData.Form';
			let tmpMetacontroller = Object.create(libMetacontroller.prototype);
			Object.assign(tmpMetacontroller, { pict: tmpPict, fable: tmpPict, log: tmpPict.log, options: {} });
			let tmpManifest =
			{
				Scope: 'Rooted',
				Sections: [ { Hash: 'S', Groups: [ { Hash: 'G' } ] } ],
				Descriptors:
				{
					'Part.Load': { Hash: 'PartLoad', DataType: 'Number', PictForm: { Section: 'S', Group: 'G' } },
					'Part.Drawing': { Hash: 'PartDrawing', DataType: 'String', PictForm: { Section: 'S', Group: 'G', InputType: 'Visualization', Visualization:
						{
							Root: 'Part',
							Regions: { Keys: { L: { Address: 'Load', Max: 5 } } },
							Layers: [ { VisibleWhen: 'Load', Template: '{~D:Record.Data.Load~} {~D:Record.Form.Part.Load~}' } ]
						} } }
				}
			};
			let tmpVisualization = Object.values(tmpMetacontroller.createDistinctManifest(tmpManifest, 'salt').Descriptors).find((pDescriptor) => pDescriptor.OriginalHash === 'PartDrawing').PictForm.Visualization;
			Expect(tmpVisualization.Root).to.equal('salt.Part');
			Expect(tmpVisualization.Regions.Keys.L.Address).to.equal('Load');
			Expect(tmpVisualization.Layers[0].VisibleWhen).to.equal('Load');
			Expect(tmpVisualization.Layers[0].Template).to.equal('{~D:Record.Data.Load~} {~D:Record.Form.salt.Part.Load~}');
		});

		test('isTruthy reads solver flags the way people mean them', () =>
		{
			let { Provider: tmpProvider } = setup([]);
			for (const tmpFalse of [ 0, '0', '', ' ', 'false', false, null, undefined, [], {}, '0.000' ])
			{
				Expect(tmpProvider.isTruthy(tmpFalse), JSON.stringify(tmpFalse)).to.equal(false);
			}
			for (const tmpTrue of [ 1, '1', 'yes', 'Young Adult', [ 0 ], { A: 1 }, -1, '2.5' ])
			{
				Expect(tmpProvider.isTruthy(tmpTrue), JSON.stringify(tmpTrue)).to.equal(true);
			}
		});
	});

	suite('The visualization_form example as a form application', () =>
	{
		/**
		 * Boot the example's manifest and seed data as a form application.
		 *
		 * @param {function(any): void} fCheck - Assertions to run once solved.
		 * @param {function(Error=): void} fDone - Mocha callback.
		 */
		function bootExample(fCheck, fDone)
		{
			let libExample = require('../example_applications/visualization_form/Visualization-Form-Application.js');
			class TestApp extends libExample
			{
				set testDone(fCallback)
				{
					this._testDone = fCallback;
				}
				onAfterInitialize()
				{
					this.solve();
					if (this._testDone)
					{
						this._testDone();
					}
				}
			}
			TestApp.default_configuration = JSON.parse(JSON.stringify(libExample.default_configuration));
			let tmpPict = new libPict(TestApp.default_configuration.pict_configuration);
			tmpPict.LogNoisiness = 0;
			tmpPict.addApplication('VisualizationFormTest', TestApp.default_configuration, TestApp);
			tmpPict.PictApplication.testDone = () =>
			{
				try
				{
					fCheck(tmpPict);
					fDone();
				}
				catch (pError)
				{
					fDone(pError);
				}
			};
			tmpPict.PictApplication.initializeAsync(() => { });
		}

		/**
		 * @param {any} pPict - The pict.
		 * @param {string} pHash - A visualization input hash.
		 * @returns {any} The provider instance for it, tracked against its section view.
		 */
		function track(pPict, pHash)
		{
			let tmpProvider = pPict.providers['Pict-Input-Visualization'];
			let tmpView = Object.keys(pPict.views).map((pKey) => pPict.views[pKey]).find((pView) => pView && pView.isPictSectionForm && pView.getInputFromHash && pView.getInputFromHash(pHash));
			let tmpInput = tmpView.getInputFromHash(pHash);
			tmpInput.Macro = tmpInput.Macro || { RawHTMLID: `${pHash}-input` };
			document.body.innerHTML = `<div id="DISPLAY-FOR-${tmpInput.Macro.RawHTMLID}" class="pict-viz" data-pict-viz-mode="interactive"></div>`;
			let tmpInstance = tmpProvider._trackInstance(tmpView, tmpInput, '');
			tmpProvider.renderInstance(tmpInstance);
			return { Provider: tmpProvider, Instance: tmpInstance };
		}

		test('the seeded form solves into the values the overlays read', (fDone) =>
		{
			bootExample((pPict) =>
			{
				let tmpData = pPict.AppData;
				Expect(tmpData.Campaign.Preorders).to.equal('480');
				Expect(tmpData.Campaign.Projected).to.equal('1152');
				Expect(tmpData.Campaign.BehindPace).to.equal('1');
				Expect(tmpData.Campaign.StatusText).to.equal('Behind pace');
				Expect(tmpData.Campaign.Weekly[4].Total).to.equal('480');
				Expect(tmpData.Audience.Shelf).to.equal('Young Adult');
				Expect(tmpData.Floor.OverloadedCount).to.equal('1');
				Expect(tmpData.Floor.Check.Result).to.equal('Fail', 'visualizationregions() stores the drawing verdict');
				Expect(tmpData.Floor.Check.Failed).to.equal('MYS');
				Expect(tmpData.Floor.Check.Desired).to.equal(2);
				// Book displays: a record set with one drawing per display, verdicts from row solvers.
				Expect(tmpData.Displays.map((pDisplay) => pDisplay.Result)).to.deep.equal([ 'Pass', 'Fail' ]);
				Expect(tmpData.Displays[1].Check.Failed).to.equal('Eye');
				Expect(tmpData.Displays[1].Check.Desired).to.equal(1, 'the low shelf is under its desired fill');
				Expect(String(tmpData.Displays[1].Books)).to.equal('29');
				Expect(String(tmpData.DisplaySummary.OverCapacity)).to.equal('1');
				Expect(String(tmpData.DisplaySummary.Thin)).to.equal('1');
			}, fDone);
		});

		test('placing the mix in the drawing re-runs the solvers', (fDone) =>
		{
			bootExample((pPict) =>
			{
				let { Provider: tmpProvider, Instance: tmpInstance } = track(pPict, 'AudienceChart');
				let tmpScale = tmpInstance.LastContext.Scales.Mix;
				let tmpPoint = tmpScale.forward([ 70, 20, 10 ]);
				tmpProvider.assignFromViewPoint('AudienceChart', 'Sample', null, tmpPoint);
				Expect([ pPict.AppData.Audience.Children, pPict.AppData.Audience.Teen, pPict.AppData.Audience.Adult ]).to.deep.equal([ 70, 20, 10 ]);
				Expect(pPict.AppData.Audience.Shelf).to.equal('Picture Books');
				Expect(pPict.AppData.Audience.Reason).to.include('70%');
			}, fDone);
		});

		test('in a record set, visualizationregions() in a row solver gives each row its own verdict', (fDone) =>
		{
			class RowApp extends libPictSectionForm.PictFormApplication
			{
				set testDone(fCallback)
				{
					this._testDone = fCallback;
				}
				onAfterInitialize()
				{
					this.solve();
					if (this._testDone)
					{
						this._testDone();
					}
				}
			}
			RowApp.default_configuration = JSON.parse(JSON.stringify(libPictSectionForm.PictFormApplication.default_configuration));
			RowApp.default_configuration.pict_configuration =
			{
				Product: 'VisualizationRowTest',
				DefaultAppData: { Parts: [ { Load: 50, Depth: 30 }, { Load: 95, Depth: 30 }, { Load: 50 } ] },
				DefaultFormManifest:
				{
					Scope: 'VisualizationRows',
					Sections: [ { Hash: 'Parts', Name: 'Parts', Groups: [ { Hash: 'PartList', Name: 'Parts', Layout: 'RecordSet', RecordSetAddress: 'Parts', RecordManifest: 'Part', RecordSetSolvers: [ 'Check = visualizationregions("PartDrawing")', 'Result = Check.Result' ] } ] } ],
					Descriptors: {},
					ReferenceManifests:
					{
						Part:
						{
							Scope: 'Part',
							Descriptors:
							{
								Load: { Name: 'Load', Hash: 'Load', DataType: 'Number', PictForm: { Section: 'Parts', Group: 'PartList', Row: 1 } },
								Drawing: { Name: 'Drawing', Hash: 'PartDrawing', DataType: 'String', PictForm: { Section: 'Parts', Group: 'PartList', Row: 2, InputType: 'Visualization', Visualization: { Regions: { Keys: { L: { Address: 'Load', Max: 80 }, D: { Address: 'Depth', Min: 25 } } } } } }
							}
						}
					}
				}
			};
			let tmpPict = new libPict(RowApp.default_configuration.pict_configuration);
			tmpPict.LogNoisiness = 0;
			tmpPict.addApplication('VisualizationRowTest', RowApp.default_configuration, RowApp);
			tmpPict.PictApplication.testDone = () =>
			{
				try
				{
					Expect(tmpPict.AppData.Parts.map((pPart) => pPart.Result)).to.deep.equal([ 'Pass', 'Fail', 'Incomplete' ]);
					Expect(tmpPict.AppData.Parts[1].Check.Failed).to.equal('L');
					Expect(tmpPict.providers.DynamicFormSolverBehaviors.activeRecordSetRecord).to.equal(null, 'cleared after the row solvers');
					fDone();
				}
				catch (pError)
				{
					fDone(pError);
				}
			};
			tmpPict.PictApplication.initializeAsync(() => { });
		});

		test('the floor plan resolves under its Root, and a display drawing writes into its own row', (fDone) =>
		{
			bootExample((pPict) =>
			{
				let { Provider: tmpProvider, Instance: tmpFloor } = track(pPict, 'FloorPlan');
				Expect(tmpFloor.LastContext.RegionState.Keys.find((pKey) => pKey.Key === 'MYS').Value).to.equal(251, 'Shelves.MYS under Root Floor');
				tmpProvider.editKey('FloorPlan', 'MYS', '200');
				Expect(pPict.AppData.Floor.Shelves.MYS).to.equal(200);

				let tmpView = Object.keys(pPict.views).map((pKey) => pPict.views[pKey]).find((pView) => pView && pView.isPictSectionForm && pView.sectionDefinition && (pView.sectionDefinition.Hash === 'Displays'));
				let tmpGroup = tmpView.getGroupFromHash('DisplayList');
				let tmpInput = tmpView.getTabularRecordInputByHash('DisplayList', 'DisplayDrawing');
				tmpInput.Macro = tmpInput.Macro || { RawHTMLID: 'DisplayDrawing-input' };
				document.body.innerHTML = `<div id="DISPLAY-FOR-TABULAR-${tmpInput.Macro.RawHTMLID}-1" class="pict-viz" data-pict-viz-mode="interactive"></div>`;
				tmpProvider.onInputInitializeTabular(tmpView, tmpGroup, tmpInput, '', '', 1, '');
				Expect(document.querySelector('[data-pict-viz-editor]').getAttribute('data-pict-viz-editor')).to.equal('Top', 'the Endcap variant, from the row\'s Style');
				tmpProvider.editKey('DisplayDrawing#1', 'Eye', '14');
				Expect(pPict.AppData.Displays[1].Slots.Eye).to.equal(14);
				Expect(pPict.AppData.Displays[0].Slots.Eye).to.equal(undefined);
			}, fDone);
		});

		test('dragging the goal changes the pace verdict', (fDone) =>
		{
			bootExample((pPict) =>
			{
				let { Provider: tmpProvider, Instance: tmpInstance } = track(pPict, 'CampaignTimeline');
				let tmpY = tmpInstance.LastContext.Scales.Timeline.forward([ 0, 1004 ]).Y;
				tmpProvider.assignFromViewPoint('CampaignTimeline', 'Goal', null, { X: 900, Y: tmpY });
				Expect(pPict.AppData.Campaign.Goal).to.equal(1000);
				Expect(pPict.AppData.Campaign.StatusText).to.equal('On pace');
				Expect(document.querySelector('[data-pict-viz-layer="Projection"]')).to.not.equal(null);
				Expect(document.querySelector('[data-pict-viz-layer="BehindPace"]')).to.equal(null);
			}, fDone);
		});
	});
});
