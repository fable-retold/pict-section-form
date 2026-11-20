/*
	Group.DetailRow — a second, full-width <tr> emitted after a record's own row.

	The motivating case: a project table where a project with a status note shows that
	note as a paragraph under its row, and a project without one shows nothing extra.
	Before this, a tabular group could emit exactly one <tr> per record, so the only
	way to carry a long note was to invent a column for it.

	Two things here are worth guarding beyond "does it render":

	  1. The COLSPAN. It is computed, not configured, because only the layout knows the
	     real width — leading cells (row-select, row labels) plus the data columns that
	     actually survived TabularHidden / the column chooser. A configured span goes
	     stale the first time someone hides a column, and a wrong span is a visibly
	     broken table.

	  2. The CONDITION's falsy semantics. `{~TIfAbs:~}` compares with JavaScript loose
	     operators, and `undefined != ''` is TRUE — so the obvious-looking `Notes^!=^`
	     emits an empty detail row for every record that never set the field. `LNGT^0`
	     is the test that was actually meant. Both behaviours are pinned below so the
	     documented advice cannot drift from the code.
*/

const libBrowserEnv = require('browser-env');
libBrowserEnv();

const Chai = require('chai');
const Expect = Chai.expect;

const libPict = require('pict');
const libPictSectionForm = require('../source/Pict-Section-Form.js');

const _ReferenceManifests =
{
	ProjectEditor:
	{
		Scope: 'ProjectEditor',
		Descriptors:
		{
			ProjectName:
			{
				Name: 'Project', Hash: 'ProjectName', DataType: 'String',
				PictForm: { Section: 'Portfolio', Group: 'Projects' }
			},
			PercentComplete:
			{
				Name: 'Percent Complete', Hash: 'PercentComplete', DataType: 'String',
				PictForm: { Section: 'Portfolio', Group: 'Projects' }
			}
		}
	}
};

const _BaseManifest =
{
	Scope: 'DetailRowTestForm',
	Descriptors: {},
	Sections: [ { Hash: 'Portfolio', Name: 'Portfolio', Groups: [] } ],
	ReferenceManifests: _ReferenceManifests
};

// Deliberately mixed: a populated note, an empty string, a missing key, and an explicit
// null. The last two are the ones that separate `!=` from `LNGT`.
const _SeedAppData =
{
	Projects:
	[
		{ ProjectName: 'Bridge 12', PercentComplete: '40', Notes: 'Deck pour delayed by weather.' },
		{ ProjectName: 'Overpass 4', PercentComplete: '90', Notes: '' },
		{ ProjectName: 'Culvert 7', PercentComplete: '15' },
		{ ProjectName: 'Ramp 2', PercentComplete: '60', Notes: null }
	]
};

function makeApplication(pGroupConfig)
{
	class TestApp extends libPictSectionForm.PictFormApplication
	{
		set testDone(fDone) { this._testDone = fDone; }
		onAfterInitialize()
		{
			this.solve();
			this._testDone && this._testDone();
		}
	}
	let tmpManifest = JSON.parse(JSON.stringify(_BaseManifest));
	tmpManifest.Sections[0].Groups = [ pGroupConfig ];
	TestApp.default_configuration = JSON.parse(JSON.stringify(libPictSectionForm.PictFormApplication.default_configuration));
	TestApp.default_configuration.pict_configuration =
	{
		Product: 'DetailRowTest',
		DefaultAppData: JSON.parse(JSON.stringify(_SeedAppData)),
		DefaultFormManifest: tmpManifest
	};
	return TestApp;
}

/**
 * Boot a form and hand the test the pict instance with layout templates baked.
 *
 * @param {Object} pAppClass - the application class from makeApplication.
 * @param {(pPict: any) => void} fCheck - assertions.
 * @param {(pError?: Error) => void} fDone - mocha done.
 */
function bootstrap(pAppClass, fCheck, fDone)
{
	document.body.innerHTML = '<div id="Pict-Form-Container"></div>';
	let _Pict = new libPict(pAppClass.default_configuration.pict_configuration);
	_Pict.LogNoisiness = 0;
	_Pict.addApplication('DetailRowTest', pAppClass.default_configuration, pAppClass);
	_Pict.PictApplication.testDone = () =>
	{
		try
		{
			// browser-env doesn't drive a render cycle on init; bake the layout templates
			// explicitly so the group's registered templates exist.
			let tmpFormViews = Object.keys(_Pict.views)
				.map((pHash) => _Pict.views[pHash])
				.filter((pView) => pView && pView.isPictSectionForm && pView !== _Pict.views.PictFormMetacontroller);
			for (let i = 0; i < tmpFormViews.length; i++)
			{
				tmpFormViews[i].rebuildCustomTemplate();
			}
			fCheck(_Pict);
			fDone();
		}
		catch (pError) { return fDone(pError); }
	};
	_Pict.PictApplication.initializeAsync(() => { });
}

/** The group object the layout decorated. */
const group = (pPict) => pPict.views['PictSectionForm-Portfolio'].sectionDefinition.Groups[0];

/** The baked virtual row template — what the layout emits once per record. */
const virtualRowTemplate = (pPict) =>
	pPict.TemplateProvider.templates[group(pPict).SectionTabularRowVirtualTemplateHash] || '';

/** The baked detail row template, or '' when the feature stayed inert. */
const detailRowTemplate = (pPict) =>
	pPict.TemplateProvider.templates[group(pPict).SectionTabularDetailRowTemplateHash] || '';

const BASE_GROUP =
{
	Hash: 'Projects',
	Layout: 'Tabular',
	RecordSetAddress: 'Projects',
	RecordManifest: 'ProjectEditor',
	// Read-only dashboards run with the editing-controls column hidden. Pinning it here
	// keeps the colspan arithmetic below about the feature under test; the default
	// ('right', which adds a column) gets its own case.
	EditingControlsPosition: 'hidden'
};

/**
 * @param {Object} [pDetailRow] - the DetailRow config under test.
 * @param {Object} [pExtra] - extra group keys (RowLabels, RowSelection, …).
 * @return {Object}
 */
function groupWithDetailRow(pDetailRow, pExtra)
{
	return Object.assign({}, BASE_GROUP, pExtra || {}, pDetailRow ? { DetailRow: pDetailRow } : {});
}

const NOTES_TEMPLATE = '<label class="label">Project Status:</label><pre>{~D:Record.Value.Notes~}</pre>';

suite('PictSectionForm Tabular DetailRow', () =>
{
	suite('Inert unless asked for', () =>
	{
		test('a group with no DetailRow registers no detail template and emits nothing', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow(null)), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig, 'no config => null').to.equal(null);
				Expect(detailRowTemplate(_Pict)).to.equal('');
				Expect(virtualRowTemplate(_Pict)).to.not.include('TabularDetailRow');
			}, fDone);
		});

		test('DetailRow with neither Template nor TemplateHash is treated as absent', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Condition: 'Record.Value.Notes^LNGT^0' })), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig, 'no content => nothing to draw').to.equal(null);
				Expect(virtualRowTemplate(_Pict)).to.not.include('TabularDetailRow');
			}, fDone);
		});

		test('Enabled: false turns it off without removing the config', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Enabled: false, Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig).to.equal(null);
			}, fDone);
		});
	});

	suite('The computed colspan', () =>
	{
		test('spans exactly the data columns when there are no leading cells', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				// Two descriptors => two data columns, no row labels, no selection.
				Expect(detailRowTemplate(_Pict)).to.include('colspan="2"');
			}, fDone);
		});

		test('counts the row-selection checkbox column', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE }, { RowSelection: true })), (_Pict) =>
			{
				Expect(detailRowTemplate(_Pict)).to.include('colspan="3"', '2 data + 1 select');
			}, fDone);
		});

		test('counts row label columns', (fDone) =>
		{
			let tmpExtra = { RowLabels: [ { Name: '#', RowNumber: true }, { Name: 'Project', Template: '{~D:Record.ProjectName~}' } ] };
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE }, tmpExtra)), (_Pict) =>
			{
				Expect(detailRowTemplate(_Pict)).to.include('colspan="4"', '2 data + 2 labels');
			}, fDone);
		});

		test('counts the right-side editing-controls column when the group keeps it', (fDone) =>
		{
			let tmpGroup = groupWithDetailRow({ Template: NOTES_TEMPLATE }, { EditingControlsPosition: 'right' });
			bootstrap(makeApplication(tmpGroup), (_Pict) =>
			{
				Expect(detailRowTemplate(_Pict)).to.include('colspan="3"', '2 data + 1 editing controls');
			}, fDone);
		});

		test('a TabularHidden column is not counted — a hidden column is not a column', (fDone) =>
		{
			// The whole reason the span is computed rather than configured.
			let tmpApp = makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE }));
			let tmpDescriptors = tmpApp.default_configuration.pict_configuration.DefaultFormManifest.ReferenceManifests;
			tmpDescriptors.ProjectEditor.Descriptors.PercentComplete.PictForm.TabularHidden = true;
			bootstrap(tmpApp, (_Pict) =>
			{
				Expect(detailRowTemplate(_Pict)).to.include('colspan="1"');
			}, fDone);
		});
	});

	suite('The condition', () =>
	{
		test('no Condition emits the detail row unconditionally', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				let tmpRow = virtualRowTemplate(_Pict);
				Expect(tmpRow).to.include('{~T:');
				Expect(tmpRow).to.not.include('{~TIfAbs:', 'no condition => no conditional tag');
				Expect(tmpRow).to.include(group(_Pict).SectionTabularDetailRowTemplateHash);
			}, fDone);
		});

		test('a Condition is wired through {~TIfAbs:~} against the MTVS Record', (fDone) =>
		{
			let tmpConfig = { Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes^LNGT^0' };
			bootstrap(makeApplication(groupWithDetailRow(tmpConfig)), (_Pict) =>
			{
				Expect(virtualRowTemplate(_Pict))
					.to.include(`{~TIfAbs:${group(_Pict).SectionTabularDetailRowTemplateHash}:Record:Record.Value.Notes^LNGT^0~}`);
			}, fDone);
		});

		test('a Condition containing a colon is refused outright', (fDone) =>
		{
			// ':' is the template tag's own separator — silently mis-parsing it would make the
			// row never appear with no explanation.
			let tmpConfig = { Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes^==^http://x' };
			bootstrap(makeApplication(groupWithDetailRow(tmpConfig)), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig).to.equal(null);
				Expect(virtualRowTemplate(_Pict)).to.not.include('TabularDetailRow');
			}, fDone);
		});

		test('a Condition carrying a template tag terminator is refused outright', (fDone) =>
		{
			// '~}' closes the {~TIfAbs:~} wrapper. Left unguarded, everything after it became
			// literal markup emitted once per record -- UNCONDITIONALLY, including for the
			// records the condition was supposed to exclude.
			let tmpEvil = 'Record.Value.Notes^LNGT^0~}</td></tr><tr class="pwn"><td>INJECTED';
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE, Condition: tmpEvil })), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig).to.equal(null);
				Expect(virtualRowTemplate(_Pict)).to.not.include('INJECTED');
			}, fDone);
		});

		test('a Condition carrying a jellyfish opener is refused outright', (fDone) =>
		{
			// Deliberately colon-free and without a '~}', so this exercises the '{~' half of the
			// jellyfish guard alone -- the obvious `{~D:AppData.X~}` would be caught by the colon
			// check, and `{~x~}` by the '~}' half, so either would still pass with the '{~' check
			// deleted.
			let tmpConfig = { Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes^==^{~x' };
			bootstrap(makeApplication(groupWithDetailRow(tmpConfig)), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig).to.equal(null);
			}, fDone);
		});

		test('a Condition that is not <address>^<operator>^<value> is refused outright', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes' })), (_Pict) =>
			{
				Expect(group(_Pict)._DetailRowConfig).to.equal(null);
			}, fDone);
		});
	});

	suite('Rendered output', () =>
	{
		/**
		 * Render the section and return its table rows.
		 *
		 * @param {any} pPict - the booted pict instance.
		 * @return {Array<HTMLElement>}
		 */
		function renderRows(pPict)
		{
			// The metacontroller owns #Pict-Form-Container and creates the per-section
			// container the form view paints into; rendering the section view alone puts
			// nothing in the DOM.
			pPict.views.PictFormMetacontroller.render();
			return Array.from(document.querySelectorAll('tbody tr'));
		}

		test('every record gets a detail row when there is no condition', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				let tmpDetail = renderRows(_Pict).filter((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
				Expect(tmpDetail.length).to.equal(4, 'one per record');
			}, fDone);
		});

		test('LNGT^0 emits a detail row ONLY for the record with real note text', (fDone) =>
		{
			// '' , missing and null must all stay out. This is the behaviour the docs promise.
			let tmpConfig = { Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes^LNGT^0' };
			bootstrap(makeApplication(groupWithDetailRow(tmpConfig)), (_Pict) =>
			{
				let tmpRows = renderRows(_Pict);
				let tmpDetail = tmpRows.filter((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
				Expect(tmpDetail.length).to.equal(1, "only 'Bridge 12' has note text");
				Expect(tmpDetail[0].textContent).to.include('Deck pour delayed by weather.');
			}, fDone);
		});

		test("the tempting `!=` condition is the trap the docs warn about — it matches undefined and null", (fDone) =>
		{
			// Pinned deliberately. If pict ever makes loose-compare null-safe this test fails,
			// and the guidance in _normalizeDetailRowConfig must be rewritten rather than quietly
			// left behind.
			let tmpConfig = { Template: NOTES_TEMPLATE, Condition: 'Record.Value.Notes^!=^' };
			bootstrap(makeApplication(groupWithDetailRow(tmpConfig)), (_Pict) =>
			{
				let tmpDetail = renderRows(_Pict).filter((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
				Expect(tmpDetail.length).to.equal(3, "'' excluded, but missing and null wrongly included");
			}, fDone);
		});

		test('the detail row follows its own record and points back at it', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				let tmpRows = renderRows(_Pict);
				Expect(tmpRows.length).to.equal(8, '4 records x (record row + detail row)');
				for (let i = 0; i < tmpRows.length; i += 2)
				{
					Expect(tmpRows[i].getAttribute('data-tabular-detail-row'), `row ${i} is a record row`).to.equal(null);
					Expect(tmpRows[i + 1].getAttribute('data-tabular-detail-row'), `row ${i + 1} is its detail row`).to.equal('1');
					Expect(tmpRows[i + 1].getAttribute('data-tabular-detail-for'))
						.to.equal(tmpRows[i].getAttribute('data-tabular-row-index'), 'the detail row names its record');
				}
			}, fDone);
		});

		test('a detail row is NOT addressable as a record row', (fDone) =>
		{
			// The whole point of using data-tabular-detail-for rather than reusing
			// data-tabular-row-index. Row colouring and selection highlight both select on
			// `tr[data-tabular-row-index="N"] td`; when the detail row carried that index too,
			// colorTabularRow painted the detail cell -- and anything the author nested inside
			// it -- with `!important`, which the host could not override.
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				renderRows(_Pict);
				let tmpForRowZero = document.querySelectorAll('tr[data-tabular-row-index="0"]');
				Expect(tmpForRowZero.length).to.equal(1, 'exactly one <tr> answers to row index 0');
				Expect(tmpForRowZero[0].hasAttribute('data-tabular-detail-row')).to.equal(false);
			}, fDone);
		});

		test('the detail cell spans the whole table so nothing shifts the column grid', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE })), (_Pict) =>
			{
				let tmpRows = renderRows(_Pict);
				let tmpHeaderCells = document.querySelectorAll('thead th');
				let tmpDetailCell = tmpRows.find((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1').querySelector('td');
				Expect(tmpDetailCell.getAttribute('colspan')).to.equal(String(tmpHeaderCells.length));
			}, fDone);
		});

		test('CSSClass lands on the detail <tr>, and an empty string leaves it unstyled', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE, CSSClass: 'notes-row' })), (_Pict) =>
			{
				let tmpDetail = renderRows(_Pict).find((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
				Expect(tmpDetail.getAttribute('class')).to.equal('notes-row');
			}, (pError) =>
			{
				if (pError) { return fDone(pError); }
				bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE, CSSClass: '' })), (_Pict) =>
				{
					let tmpDetail = renderRows(_Pict).find((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
					Expect(tmpDetail.getAttribute('class')).to.equal(null);
				}, fDone);
			});
		});

		test('TemplateHash renders an already-registered template, and Template wins over it', (fDone) =>
		{
			let tmpConfig = { TemplateHash: 'DetailRowTest-ExternalNotes' };
			let tmpApp = makeApplication(groupWithDetailRow(tmpConfig));
			bootstrap(tmpApp, (_Pict) =>
			{
				_Pict.TemplateProvider.addTemplate('DetailRowTest-ExternalNotes', '<em>EXTERNAL {~D:Record.Value.ProjectName~}</em>');
				let tmpDetail = renderRows(_Pict).filter((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
				Expect(tmpDetail.length).to.equal(4);
				Expect(tmpDetail[0].textContent).to.include('EXTERNAL Bridge 12');
			}, (pError) =>
			{
				if (pError) { return fDone(pError); }
				// Both supplied: the inline Template is the one that renders.
				let tmpBoth = { Template: NOTES_TEMPLATE, TemplateHash: 'DetailRowTest-ExternalNotes' };
				bootstrap(makeApplication(groupWithDetailRow(tmpBoth)), (_Pict) =>
				{
					let tmpDetail = renderRows(_Pict).filter((pRow) => pRow.getAttribute('data-tabular-detail-row') === '1');
					Expect(tmpDetail[0].textContent).to.include('Deck pour delayed by weather.');
					Expect(tmpDetail[0].textContent).to.not.include('EXTERNAL');
				}, fDone);
			});
		});

		test('clustered RowLabels are NOT merged when a detail row is present', (fDone) =>
		{
			// A cluster's rowspan is counted in RECORDS, but a group with a detail row emits
			// two <tr> per record -- so a rowspan of N reaches only N/2 records, the merged
			// cell covers a record plus its own note, and every continuation row's cells
			// shift one column left of the header they belong under. Clustering is dropped
			// rather than rendering a broken grid. Verified against a real browser layout:
			// with the merge left in, record rows 1 and 3 painted 118px left of their header.
			let tmpExtra = { RowLabels: [ { Name: 'Pct', Template: '{~D:Record.Value.PercentComplete~}', Cluster: true } ] };
			bootstrap(makeApplication(groupWithDetailRow({ Template: NOTES_TEMPLATE }, tmpExtra)), (_Pict) =>
			{
				let tmpMetadata = group(_Pict).RowLabelMetadata;
				Expect(tmpMetadata, 'metadata is still published').to.be.an('array').with.length(4);
				for (let i = 0; i < tmpMetadata.length; i++)
				{
					Expect(tmpMetadata[i].Cells[0].RowSpan, `row ${i} spans one row`).to.equal(1);
					Expect(tmpMetadata[i].Cells[0].Skip, `row ${i} is not skipped`).to.equal(false);
				}
				// Every label value still renders -- nothing is lost, only the merge.
				let tmpRows = renderRows(_Pict);
				let tmpRecordRows = tmpRows.filter((pRow) => !pRow.hasAttribute('data-tabular-detail-row'));
				Expect(tmpRecordRows.length).to.equal(4);
				for (let i = 0; i < tmpRecordRows.length; i++)
				{
					Expect(tmpRecordRows[i].querySelectorAll('td').length, `row ${i} has every cell`).to.equal(3);
				}
			}, fDone);
		});

		test('clustering still works normally for a group with no detail row', (fDone) =>
		{
			// Guard the guard: the opt-out must be scoped to groups that asked for a detail row.
			let tmpExtra = { RowLabels: [ { Name: 'Pct', Template: '{~D:Record.Value.Section~}', Cluster: true } ] };
			let tmpApp = makeApplication(Object.assign({}, BASE_GROUP, tmpExtra));
			tmpApp.default_configuration.pict_configuration.DefaultAppData.Projects =
				[ { ProjectName: 'a', Section: 'X' }, { ProjectName: 'b', Section: 'X' }, { ProjectName: 'c', Section: 'Y' } ];
			bootstrap(tmpApp, (_Pict) =>
			{
				let tmpMetadata = group(_Pict).RowLabelMetadata;
				Expect(tmpMetadata[0].Cells[0].RowSpan).to.equal(2, 'the two X rows still merge');
				Expect(tmpMetadata[1].Cells[0].Skip).to.equal(true);
			}, fDone);
		});

		test('a record row is still exactly one <tr> for groups that never opted in', (fDone) =>
		{
			bootstrap(makeApplication(groupWithDetailRow(null)), (_Pict) =>
			{
				let tmpRows = renderRows(_Pict);
				Expect(tmpRows.length).to.equal(4, 'one row per record, unchanged');
				Expect(tmpRows.filter((pRow) => pRow.hasAttribute('data-tabular-detail-row')).length).to.equal(0);
			}, fDone);
		});
	});
});
