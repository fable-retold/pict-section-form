/**
 * Visualization-Form-Application.js
 *
 * A bookstore workbench that exercises the Visualization input type three ways:
 *
 *   1. Preorder campaign — a Linear timeline (cumulative preorders against a draggable goal line,
 *      milestone bands, a projection that only appears once there is a pace to project, and a
 *      goal-reached / behind-pace overlay chosen by solvers) beside a thermometer. Clicking a week
 *      selects it. The weekly table feeds both drawings.
 *   2. Audience mix — a Ternary chart (children / teen / adult share of a title's readers). Click or
 *      drag to set the mix; solvers pick the shelf, explain why, and flag a mix that does not total
 *      100%. The last five editions are overlaid; clicking one compares it with the current mix.
 *   3. Store floor — a PNG floor plan with an SVG hotspot layer. Each shelf is bound to the number
 *      of books on it, coloured against its capacity; clicking a shelf focuses its input and
 *      focusing an input highlights its shelf. A print-only panel lists every shelf.
 *
 * Everything here is configuration plus reference data. The drawing logic lives in the provider;
 * the decisions live in the solvers.
 */

const libPictSectionForm = require('../../source/Pict-Section-Form.js');

// ---------------------------------------------------------------------------
// Reference data (built as data, not markup)
// ---------------------------------------------------------------------------

const AUDIENCE_CORNERS = { A: [ 130, 700 ], B: [ 870, 700 ], C: [ 500, 59 ] };

/**
 * Gridlines every 10% for a three-part composition chart, as start/end compositions.
 *
 * @returns {Array<Record<string, number>>} One row per gridline.
 */
function buildCompositionGrid()
{
	let tmpLines = [];
	for (let tmpValue = 10; tmpValue < 100; tmpValue += 10)
	{
		let tmpRest = 100 - tmpValue;
		tmpLines.push({ C1: tmpValue, T1: tmpRest, A1: 0, C2: tmpValue, T2: 0, A2: tmpRest });
		tmpLines.push({ C1: tmpRest, T1: tmpValue, A1: 0, C2: 0, T2: tmpValue, A2: tmpRest });
		tmpLines.push({ C1: tmpRest, T1: 0, A1: tmpValue, C2: 0, T2: tmpRest, A2: tmpValue });
	}
	return tmpLines;
}

const SHELF_ZONES =
[
	{ Name: 'Picture Books', Rule: 'Children 60% or more', Color: '#f6d6a8', Vertices: [ [ 100, 0, 0 ], [ 60, 40, 0 ], [ 60, 0, 40 ] ] },
	{ Name: 'Young Adult', Rule: 'Teen 50% or more', Color: '#c9dff2', Vertices: [ [ 0, 100, 0 ], [ 0, 50, 50 ], [ 50, 50, 0 ] ] },
	{ Name: 'Adult Fiction', Rule: 'Adult 60% or more', Color: '#d9ccef', Vertices: [ [ 0, 0, 100 ], [ 40, 0, 60 ], [ 0, 40, 60 ] ] },
	{ Name: 'Family Reads', Rule: 'No audience reaches its threshold', Color: '#d4ecd5', Vertices: [ [ 60, 40, 0 ], [ 50, 50, 0 ], [ 0, 50, 50 ], [ 0, 40, 60 ], [ 40, 0, 60 ], [ 60, 0, 40 ] ] }
];

const SHELVES =
[
	{ Key: 'FAM', Hash: 'ShelfFictionAM', Label: 'Fiction A–M', Capacity: 240, Hotspot: { X: 70, Y: 70, Width: 260, Height: 60 }, LabelAt: [ 200, 180 ] },
	{ Key: 'FNZ', Hash: 'ShelfFictionNZ', Label: 'Fiction N–Z', Capacity: 240, Hotspot: { X: 370, Y: 70, Width: 260, Height: 60 }, LabelAt: [ 500, 180 ] },
	{ Key: 'MYS', Hash: 'ShelfMystery', Label: 'Mystery', Capacity: 240, Hotspot: { X: 670, Y: 70, Width: 260, Height: 60 }, LabelAt: [ 800, 180 ] },
	{ Key: 'POE', Hash: 'ShelfPoetry', Label: 'Poetry', Capacity: 160, Hotspot: { X: 70, Y: 230, Width: 60, Height: 220 }, LabelAt: [ 185, 340 ] },
	{ Key: 'TRV', Hash: 'ShelfTravel', Label: 'Travel', Capacity: 160, Hotspot: { X: 870, Y: 230, Width: 60, Height: 220 }, LabelAt: [ 790, 340 ] },
	{ Key: 'NEW', Hash: 'ShelfNewReleases', Label: 'New Releases', Capacity: 300, Hotspot: { X: 300, Y: 260, Width: 400, Height: 60 }, LabelAt: [ 500, 370 ] }
];

/**
 * An annulus (ring) path, for drawing round display tables as concentric slots.
 *
 * @param {number} pX - Centre x.
 * @param {number} pY - Centre y.
 * @param {number} pOuter - Outer radius.
 * @param {number} pInner - Inner radius (0 for a disc).
 * @returns {string} The path data (draw with fill-rule="evenodd").
 */
function ringPath(pX, pY, pOuter, pInner)
{
	let tmpPath = `M ${pX - pOuter},${pY} a ${pOuter},${pOuter} 0 1,0 ${pOuter * 2},0 a ${pOuter},${pOuter} 0 1,0 -${pOuter * 2},0 Z`;
	if (pInner > 0)
	{
		tmpPath += ` M ${pX - pInner},${pY} a ${pInner},${pInner} 0 1,1 ${pInner * 2},0 a ${pInner},${pInner} 0 1,1 -${pInner * 2},0 Z`;
	}
	return tmpPath;
}

/**
 * Display styles: each is a small drawing whose slots are regions, and the slots' limits. These are the
 * variants of the display drawing, chosen by each display's Style.
 */
const DISPLAY_STYLES =
{
	Round:
	{
		Name: 'Round table',
		Markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">'
			+ `<g data-region="Rim"><path fill-rule="evenodd" d="${ringPath(200, 130, 115, 80)}"/></g>`
			+ `<g data-region="Ring"><path fill-rule="evenodd" d="${ringPath(200, 130, 78, 42)}"/></g>`
			+ `<g data-region="Centre"><path d="${ringPath(200, 130, 40, 0)}"/></g>`
			+ '<text data-label="Rim" x="200" y="34" font-size="15">Rim</text><text data-label="Ring" x="200" y="74" font-size="15">Ring</text><text data-label="Centre" x="200" y="131" font-size="15">Centre</text>'
			+ '</svg>',
		Slots: [ { Key: 'Rim', Label: 'Rim (face out)', Max: 30, DesiredMin: 18 }, { Key: 'Ring', Label: 'Middle ring', Max: 20, DesiredMin: 12 }, { Key: 'Centre', Label: 'Centre stack', Max: 10, DesiredMin: 4 } ]
	},
	Endcap:
	{
		Name: 'Endcap',
		Markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">'
			+ '<rect x="110" y="14" width="180" height="232" rx="6" fill="none" stroke="#5b4636" stroke-width="3"/>'
			+ '<g data-region="Top"><rect x="122" y="24" width="156" height="62"/></g>'
			+ '<g data-region="Eye"><rect x="122" y="98" width="156" height="62"/></g>'
			+ '<g data-region="Low"><rect x="122" y="172" width="156" height="62"/></g>'
			+ '<text data-label="Top" x="200" y="56" font-size="15">Top</text><text data-label="Eye" x="200" y="130" font-size="15">Eye</text><text data-label="Low" x="200" y="204" font-size="15">Low</text>'
			+ '</svg>',
		Slots: [ { Key: 'Top', Label: 'Top shelf', Max: 12, DesiredMin: 6 }, { Key: 'Eye', Label: 'Eye level', Max: 16, DesiredMin: 12 }, { Key: 'Low', Label: 'Low shelf', Max: 12, DesiredMin: 4 } ]
	}
};

/**
 * The display drawing's variants, built from the styles: one drawing and its slot keys each. The slot
 * addresses are relative to the display (each display is a record set row).
 *
 * @returns {Record<string, any>} Variants by style.
 */
function buildDisplayVariants()
{
	let tmpVariants = {};
	for (const tmpStyle of Object.keys(DISPLAY_STYLES))
	{
		tmpVariants[tmpStyle] =
		{
			Layers: [ { Hash: 'Display', Type: 'SVG', Markup: DISPLAY_STYLES[tmpStyle].Markup } ],
			Regions: { Keys: DISPLAY_STYLES[tmpStyle].Slots.map((pSlot) => Object.assign({ Address: `Slots.${pSlot.Key}`, Unit: ' books' }, pSlot)) }
		};
	}
	return tmpVariants;
}

/**
 * The hotspot drawing laid over the floor plan photo: one data-region and one data-label per shelf.
 *
 * @returns {string} SVG markup in the floor plan's 1000 x 600 coordinates.
 */
function buildShelfHotspots()
{
	let tmpMarkup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 600">';
	for (const tmpShelf of SHELVES)
	{
		let tmpBox = tmpShelf.Hotspot;
		tmpMarkup += `<g data-region="${tmpShelf.Key}"><rect x="${tmpBox.X - 6}" y="${tmpBox.Y - 6}" width="${tmpBox.Width + 12}" height="${tmpBox.Height + 12}" rx="6" fill="#ffffff" fill-opacity="0" stroke="#5b4636" stroke-opacity="0.35" stroke-width="2"/></g>`;
		tmpMarkup += `<text data-label="${tmpShelf.Key}" x="${tmpShelf.LabelAt[0]}" y="${tmpShelf.LabelAt[1]}" font-size="20">${tmpShelf.Key}</text>`;
	}
	return tmpMarkup + '</svg>';
}

// ---------------------------------------------------------------------------
// Descriptors
// ---------------------------------------------------------------------------

const _Descriptors =
{
	// ----- Section 1: preorder campaign -----
	'Campaign.Title': { Name: 'Title', Hash: 'CampaignTitle', DataType: 'String', Default: 'The Lighthouse Keeper\'s Atlas', PictForm: { Section: 'Campaign', Group: 'CampaignSetup', Row: 1, Width: 6 } },
	'Campaign.Goal': { Name: 'Preorder goal (copies)', Hash: 'CampaignGoal', DataType: 'Number', Default: 1200, PictForm: { Section: 'Campaign', Group: 'CampaignSetup', Row: 1, Width: 2 } },
	'Campaign.Weeks': { Name: 'Campaign length (weeks)', Hash: 'CampaignWeeks', DataType: 'Number', Default: 12, PictForm: { Section: 'Campaign', Group: 'CampaignSetup', Row: 1, Width: 2 } },
	'Campaign.ChartCeiling': { Name: 'Chart ceiling (copies)', Hash: 'CampaignChartCeiling', DataType: 'Number', Default: 2000, PictForm: { Section: 'Campaign', Group: 'CampaignSetup', Row: 1, Width: 2 } },

	'Campaign.SelectedWeek':
	{
		Name: 'Cumulative preorders', Hash: 'CampaignTimeline', DataType: 'String', Default: '',
		PictForm:
		{
			Section: 'Campaign', Group: 'CampaignCharts', Row: 1, Width: 8,
			InputType: 'Visualization',
			Visualization:
			{
				ViewBox: '0 0 1000 510',
				MinWidth: 640,
				SelectToggle: true,
				Scales:
				{
					Timeline: { Type: 'Linear', X: { Domain: [ 0, 'Campaign.Weeks' ], Range: [ 80, 850 ] }, Y: { Domain: [ 0, 'Campaign.ChartCeiling' ], Range: [ 450, 80 ] }, Clamp: true }
				},
				Geometry:
				{
					WeekTicks: { Scale: 'Timeline', Ticks: { Axis: 'X', Step: 1, Prefix: 'W' } },
					CopyTicks: { Scale: 'Timeline', Ticks: { Axis: 'Y', Count: 5 } },
					Milestones: { Scale: 'Timeline', From: 'AppData.Campaign.Milestones', Point: [ 0, 'Copies' ] },
					Goal: { Scale: 'Timeline', Point: [ 0, 'Campaign.Goal' ], Draggable: true, Round: -1 },
					Progress: { Scale: 'Timeline', Vertices: 'Campaign.Weekly', VertexFields: [ 'Week', 'Total' ] },
					WeekPoints: { Scale: 'Timeline', From: 'Campaign.Weekly', Point: [ 'Week', 'Total' ] },
					Projection: { Scale: 'Timeline', Start: [ 'Campaign.WeeksElapsed', 'Campaign.Preorders' ], End: [ 'Campaign.Weeks', 'Campaign.Projected' ] },
					ProjectionLabel: { Scale: 'Timeline', Point: [ 'Campaign.Weeks', 'Campaign.ProjectionLabelLevel' ] }
				},
				Templates:
				{
					'Bookstore-Timeline-XTick': /*html*/`<line x1="{~D:Record.X~}" y1="450" x2="{~D:Record.X~}" y2="456" class="bookstore-axis"/><text x="{~D:Record.X~}" y="476" class="bookstore-tick" text-anchor="middle">{~D:Record.Label~}</text>`,
					'Bookstore-Timeline-YTick': /*html*/`<line x1="80" y1="{~D:Record.Y~}" x2="850" y2="{~D:Record.Y~}" class="bookstore-grid"/><text x="70" y="{~D:Record.Y~}" class="bookstore-tick" text-anchor="end" dominant-baseline="middle">{~D:Record.Label~}</text>`,
					'Bookstore-Timeline-Milestone': /*html*/`<line x1="80" y1="{~D:Record.Y~}" x2="850" y2="{~D:Record.Y~}" class="bookstore-milestone"/><text x="92" y="{~D:Record.Y~}" dy="-7" class="bookstore-milestone-label pict-viz-halo">{~D:Record.Item.Label~} · {~D:Record.Item.Copies~}</text>`,
					'Bookstore-Timeline-Week': /*html*/`<circle cx="{~D:Record.X~}" cy="{~D:Record.Y~}" r="9" class="bookstore-week pict-viz-select" data-pict-viz-select="{~D:Record.Item.Week~}" tabindex="0" role="button" aria-label="Week {~D:Record.Item.Week~}: {~D:Record.Item.Total~} copies"><title>Week {~D:Record.Item.Week~}: {~D:Record.Item.Copies~} this week, {~D:Record.Item.Total~} total</title></circle>{~TIf:Bookstore-Timeline-Week-Selected:Record:Record.Item.Week^==^Record.Viz.Value~}`,
					'Bookstore-Timeline-Week-Selected': /*html*/`<circle cx="{~D:Record.X~}" cy="{~D:Record.Y~}" r="15" class="bookstore-week-selected"/>`,
					'Bookstore-Timeline-WeekDetail': /*html*/`{~TIf:Bookstore-Timeline-WeekDetail-Text:Record:Record.Item.Week^==^Record.Viz.Value~}`,
					'Bookstore-Timeline-WeekDetail-Text': /*html*/`<strong>Week {~D:Record.Item.Week~}</strong>: {~D:Record.Item.Copies~} preorders that week, {~D:Record.Item.Total~} in total. Click the dot again to clear.`
				},
				Layers:
				[
					{
						Hash: 'Axes', Type: 'Template',
						Template: /*html*/`<rect x="80" y="80" width="770" height="370" class="bookstore-plot"/>{~TS:Bookstore-Timeline-YTick:Record.Geometry.CopyTicks~}<line x1="80" y1="450" x2="850" y2="450" class="bookstore-axis"/>{~TS:Bookstore-Timeline-XTick:Record.Geometry.WeekTicks~}<text x="465" y="503" class="bookstore-axis-title" text-anchor="middle">Campaign week</text>`
					},
					{ Hash: 'Milestones', Type: 'Template', Template: /*html*/`{~TS:Bookstore-Timeline-Milestone:Record.Geometry.Milestones~}` },
					{
						Hash: 'Projection', Type: 'Template', VisibleWhen: 'Campaign.ShowProjection',
						Template: /*html*/`<line x1="{~D:Record.Geometry.Projection.X1~}" y1="{~D:Record.Geometry.Projection.Y1~}" x2="{~D:Record.Geometry.Projection.X2~}" y2="{~D:Record.Geometry.Projection.Y2~}" class="bookstore-projection bookstore-pace-{~D:Record.Data.Campaign.PaceClass~}"/><circle cx="{~D:Record.Geometry.Projection.X2~}" cy="{~D:Record.Geometry.Projection.Y2~}" r="5" class="bookstore-projection-end bookstore-pace-{~D:Record.Data.Campaign.PaceClass~}"/><text x="{~D:Record.Geometry.ProjectionLabel.X~}" y="{~D:Record.Geometry.ProjectionLabel.Y~}" dx="-10" dy="-12" text-anchor="end" class="bookstore-projection-label bookstore-pace-text-{~D:Record.Data.Campaign.PaceClass~} pict-viz-halo">Projected {~D:Record.Data.Campaign.Projected~}</text>`
					},
					{
						Hash: 'Progress', Type: 'Template',
						Template: /*html*/`<polyline points="{~D:Record.Geometry.Progress.Points~}" class="bookstore-progress"/>{~TS:Bookstore-Timeline-Week:Record.Geometry.WeekPoints~}`
					},
					{
						Hash: 'Goal', Type: 'Template',
						Template: /*html*/`<line x1="80" y1="{~D:Record.Geometry.Goal.Y~}" x2="850" y2="{~D:Record.Geometry.Goal.Y~}" class="bookstore-goal"/><text x="892" y="{~D:Record.Geometry.Goal.Y~}" dominant-baseline="middle" class="bookstore-goal-label pict-viz-halo">Goal {~D:Record.Data.Campaign.Goal~}</text><g class="pict-viz-media-screen"><rect x="856" y="{~D:Record.Geometry.Goal.Y~}" transform="translate(0,-13)" width="26" height="26" rx="6" class="pict-viz-handle bookstore-goal-handle" data-pict-viz-drag="Goal" tabindex="0" role="slider" aria-label="Preorder goal: drag or use the arrow keys"/></g>`
					},
					{
						Hash: 'GoalReached', Type: 'Template', VisibleWhen: 'Campaign.GoalReached',
						Template: /*html*/`<g class="bookstore-banner bookstore-banner-good"><rect x="300" y="14" width="400" height="40" rx="8"/><text x="500" y="34" text-anchor="middle" dominant-baseline="middle">Goal reached: {~D:Record.Data.Campaign.Preorders~} copies</text></g>`
					},
					{
						Hash: 'BehindPace', Type: 'Template', VisibleWhen: 'Campaign.BehindPace',
						Template: /*html*/`<g class="bookstore-banner bookstore-banner-warn"><rect x="300" y="14" width="400" height="40" rx="8"/><text x="500" y="34" text-anchor="middle" dominant-baseline="middle">Behind pace: {~D:Record.Data.Campaign.Shortfall~} short at this rate</text></g>`
					}
				],
				Panels:
				[
					{ Hash: 'WeekDetail', Position: 'After', VisibleWhen: 'Campaign.SelectedWeek', Template: /*html*/`{~TS:Bookstore-Timeline-WeekDetail:Record.Geometry.WeekPoints~}` },
					{ Hash: 'TimelineHint', Position: 'After', Media: 'screen', HiddenWhen: 'Campaign.SelectedWeek', Template: /*html*/`Drag the goal handle on the right to change the goal. Click a week to see it.` }
				]
			}
		}
	},

	'Campaign.ThermometerView':
	{
		Name: 'Progress to goal', Hash: 'CampaignThermometer', DataType: 'String', Default: '',
		PictForm:
		{
			Section: 'Campaign', Group: 'CampaignCharts', Row: 1, Width: 4,
			InputType: 'Visualization',
			Visualization:
			{
				ViewBox: '0 0 260 480',
				Height: 420,
				Scales:
				{
					Level: { Type: 'Linear', X: { Domain: [ 0, 1 ], Range: [ 0, 260 ] }, Y: { Domain: [ 0, 'Campaign.Goal' ], Range: [ 420, 40 ] }, Clamp: true }
				},
				Geometry:
				{
					Tube: { Scale: 'Level', Start: [ 0.2, 0 ], End: [ 0.4, 'Campaign.Goal' ] },
					Fill: { Scale: 'Level', Start: [ 0.2, 0 ], End: [ 0.4, 'Campaign.Preorders' ] },
					Marks: { Scale: 'Level', From: 'AppData.Campaign.Milestones', Point: [ 0.43, 'Copies' ] }
				},
				Templates:
				{
					'Bookstore-Thermometer-Mark': /*html*/`<line x1="{~D:Record.X~}" y1="{~D:Record.Y~}" x2="{~S:X + 12~}" y2="{~D:Record.Y~}" class="bookstore-axis"/><text x="{~S:X + 18~}" y="{~D:Record.Y~}" dominant-baseline="middle" class="bookstore-thermo-mark pict-viz-halo">{~D:Record.Item.Label~}{~TIf:Bookstore-Thermometer-Reached:Record:Record.Item.Copies^<=^Record.Viz.Data.Campaign.Preorders~}</text>`,
					'Bookstore-Thermometer-Reached': /*html*/` ✓`
				},
				Layers:
				[
					{
						Hash: 'Tube', Type: 'Template',
						Template: /*html*/`<rect x="{~D:Record.Geometry.Tube.RectX~}" y="{~D:Record.Geometry.Tube.RectY~}" width="{~D:Record.Geometry.Tube.RectWidth~}" height="{~S:RectHeight + 20:Record.Geometry.Tube~}" rx="10" class="bookstore-tube"/>`
					},
					{
						Hash: 'Fill', Type: 'Template',
						Template: /*html*/`<rect x="{~S:RectX + 6:Record.Geometry.Fill~}" y="{~D:Record.Geometry.Fill.RectY~}" width="{~S:RectWidth - 12:Record.Geometry.Fill~}" height="{~S:RectHeight + 20:Record.Geometry.Fill~}" class="bookstore-fill bookstore-pace-{~D:Record.Data.Campaign.PaceClass~}"/><circle cx="{~D:Record.Geometry.Tube.MidX~}" cy="448" r="30" class="bookstore-bulb bookstore-pace-{~D:Record.Data.Campaign.PaceClass~}"/><text x="{~D:Record.Geometry.Tube.MidX~}" y="449" text-anchor="middle" dominant-baseline="middle" class="bookstore-bulb-label">{~D:Record.Data.Campaign.Percent~}%</text>`
					},
					{ Hash: 'Marks', Type: 'Template', Template: /*html*/`{~TS:Bookstore-Thermometer-Mark:Record.Geometry.Marks~}` }
				]
			}
		}
	},

	'Campaign.Preorders': { Name: 'Preorders so far', Hash: 'CampaignPreorders', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignCharts', Row: 2, Width: 3, InputType: 'ReadOnly' } },
	'Campaign.Projected': { Name: 'Projected at this pace', Hash: 'CampaignProjected', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignCharts', Row: 2, Width: 3, InputType: 'ReadOnly' } },
	'Campaign.Percent': { Name: 'Percent of goal', Hash: 'CampaignPercent', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignCharts', Row: 2, Width: 3, InputType: 'ReadOnly' } },
	'Campaign.StatusText': { Name: 'Status', Hash: 'CampaignStatusText', DataType: 'String', PictForm: { Section: 'Campaign', Group: 'CampaignCharts', Row: 2, Width: 3, InputType: 'ReadOnly' } },

	// ----- Section 2: audience mix -----
	'Audience.Children': { Name: 'Children %', Hash: 'AudienceChildren', DataType: 'Number', Default: 20, PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 1, Width: 3 } },
	'Audience.Teen': { Name: 'Teen %', Hash: 'AudienceTeen', DataType: 'Number', Default: 55, PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 1, Width: 3 } },
	'Audience.Adult': { Name: 'Adult %', Hash: 'AudienceAdult', DataType: 'Number', Default: 25, PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 1, Width: 3 } },
	'Audience.Total': { Name: 'Total %', Hash: 'AudienceTotal', DataType: 'Number', PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 1, Width: 3, InputType: 'ReadOnly' } },

	'Audience.CompareEdition':
	{
		Name: 'Who reads it', Hash: 'AudienceChart', DataType: 'String', Default: '',
		PictForm:
		{
			Section: 'Audience', Group: 'AudienceMix', Row: 2, Width: 8,
			InputType: 'Visualization',
			Visualization:
			{
				ViewBox: '0 0 1000 780',
				Height: 560,
				MinWidth: 480,
				SelectToggle: true,
				Scales: { Mix: { Type: 'Ternary', Corners: AUDIENCE_CORNERS, Total: 100 } },
				Geometry:
				{
					Zones: { Scale: 'Mix', From: 'AppData.Bookstore.ShelfZones', Vertices: 'Vertices' },
					Grid: { Scale: 'Mix', From: 'AppData.Bookstore.CompositionGrid', Start: [ 'C1', 'T1', 'A1' ], End: [ 'C2', 'T2', 'A2' ] },
					Editions: { Scale: 'Mix', From: 'Audience.PastEditions', Point: [ 'Children', 'Teen', 'Adult' ], Last: 5 },
					EditionTrail: { Scale: 'Mix', Vertices: 'Audience.PastEditions', VertexFields: [ 'Children', 'Teen', 'Adult' ] },
					Compare: { Scale: 'Mix', Start: [ 'Audience.CompareChildren', 'Audience.CompareTeen', 'Audience.CompareAdult' ], End: [ 'Audience.Children', 'Audience.Teen', 'Audience.Adult' ] },
					Sample: { Scale: 'Mix', Point: [ 'Audience.Children', 'Audience.Teen', 'Audience.Adult' ], Draggable: true, Round: 0 }
				},
				Interaction: { Pick: 'Sample' },
				Templates:
				{
					'Bookstore-Zone': /*html*/`<polygon points="{~D:Record.Points~}" fill="{~D:Record.Item.Color~}" class="bookstore-zone"/>`,
					'Bookstore-Zone-Label': /*html*/`<text x="{~D:Record.CX~}" y="{~D:Record.CY~}" text-anchor="middle" class="bookstore-zone-label pict-viz-halo">{~D:Record.Item.Name~}</text>`,
					'Bookstore-Zone-Current': /*html*/`{~TIf:Bookstore-Zone-Highlight:Record:Record.Item.Name^==^Record.Viz.Data.Audience.Shelf~}`,
					'Bookstore-Zone-Highlight': /*html*/`<polygon points="{~D:Record.Points~}" class="bookstore-zone-current"/>`,
					'Bookstore-Grid-Line': /*html*/`<line x1="{~D:Record.X1~}" y1="{~D:Record.Y1~}" x2="{~D:Record.X2~}" y2="{~D:Record.Y2~}" class="bookstore-grid"/>`,
					'Bookstore-Edition': /*html*/`<circle cx="{~D:Record.X~}" cy="{~D:Record.Y~}" r="11" class="bookstore-edition pict-viz-select" data-pict-viz-select="{~D:Record.Item.Edition~}" tabindex="0" role="button" aria-label="Compare with the {~D:Record.Item.Edition~} edition"><title>{~D:Record.Item.Edition~} edition: {~D:Record.Item.Children~} / {~D:Record.Item.Teen~} / {~D:Record.Item.Adult~}</title></circle><text x="{~D:Record.X~}" y="{~D:Record.Y~}" dx="16" dy="5" class="bookstore-edition-label pict-viz-halo">{~D:Record.Item.Edition~}</text>{~TIf:Bookstore-Edition-Selected:Record:Record.Item.Edition^==^Record.Viz.Value~}`,
					'Bookstore-Edition-Selected': /*html*/`<circle cx="{~D:Record.X~}" cy="{~D:Record.Y~}" r="17" class="bookstore-week-selected"/>`
				},
				Layers:
				[
					{ Hash: 'Zones', Type: 'Template', Template: /*html*/`{~TS:Bookstore-Zone:Record.Geometry.Zones~}` },
					{ Hash: 'Grid', Type: 'Template', Template: /*html*/`{~TS:Bookstore-Grid-Line:Record.Geometry.Grid~}` },
					{ Hash: 'CurrentZone', Type: 'Template', HiddenWhen: 'Audience.MixInvalid', Template: /*html*/`{~TS:Bookstore-Zone-Current:Record.Geometry.Zones~}` },
					{
						Hash: 'Frame', Type: 'SVG',
						Markup: `<polygon points="${AUDIENCE_CORNERS.A.join(',')} ${AUDIENCE_CORNERS.B.join(',')} ${AUDIENCE_CORNERS.C.join(',')}" fill="none" stroke="#3b3a36" stroke-width="3"/>`
							+ `<text x="${AUDIENCE_CORNERS.A[0]}" y="${AUDIENCE_CORNERS.A[1] + 36}" text-anchor="middle" font-size="22">Children</text>`
							+ `<text x="${AUDIENCE_CORNERS.B[0]}" y="${AUDIENCE_CORNERS.B[1] + 36}" text-anchor="middle" font-size="22">Teen</text>`
							+ `<text x="${AUDIENCE_CORNERS.C[0]}" y="${AUDIENCE_CORNERS.C[1] - 18}" text-anchor="middle" font-size="22">Adult</text>`
					},
					{ Hash: 'ZoneLabels', Type: 'Template', Template: /*html*/`{~TS:Bookstore-Zone-Label:Record.Geometry.Zones~}` },
					{ Hash: 'History', Type: 'Template', Opacity: 0.85, Template: /*html*/`<polyline points="{~D:Record.Geometry.EditionTrail.Points~}" class="bookstore-trail"/>{~TS:Bookstore-Edition:Record.Geometry.Editions~}` },
					{
						Hash: 'Compare', Type: 'Template', VisibleWhen: 'Audience.CompareEdition',
						Template: /*html*/`<line x1="{~D:Record.Geometry.Compare.X1~}" y1="{~D:Record.Geometry.Compare.Y1~}" x2="{~D:Record.Geometry.Compare.X2~}" y2="{~D:Record.Geometry.Compare.Y2~}" class="bookstore-compare" marker-end="url(#bookstore-arrow)"/>`
					},
					{
						Hash: 'Sample', Type: 'Template',
						Template: /*html*/`<defs><marker id="bookstore-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="bookstore-arrowhead"/></marker></defs><circle cx="{~D:Record.Geometry.Sample.X~}" cy="{~D:Record.Geometry.Sample.Y~}" r="17" class="pict-viz-handle bookstore-sample" data-pict-viz-drag="Sample" tabindex="0" role="slider" aria-label="Audience mix: drag, or use the arrow keys"/><circle cx="{~D:Record.Geometry.Sample.X~}" cy="{~D:Record.Geometry.Sample.Y~}" r="6" class="bookstore-sample-dot"/>`
					},
					{
						Hash: 'MixWarning', Type: 'Template', VisibleWhen: 'Audience.MixInvalid',
						Template: /*html*/`<g class="bookstore-banner bookstore-banner-warn"><rect x="40" y="740" width="920" height="34" rx="8"/><text x="500" y="757" text-anchor="middle" dominant-baseline="middle">The mix totals {~D:Record.Data.Audience.Total~}%. Drag the point (or fix the numbers) to classify it.</text></g>`
					}
				],
				Panels:
				[
					{ Hash: 'Hint', Position: 'After', Media: 'screen', Template: /*html*/`Click anywhere in the triangle to place the mix, or drag the large point. Click an edition to compare it with this one.` }
				]
			}
		}
	},
	'Audience.Shelf': { Name: 'Shelf', Hash: 'AudienceShelf', DataType: 'String', PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 2, Width: 4, InputType: 'ReadOnly' } },
	'Audience.Reason': { Name: 'Why', Hash: 'AudienceReason', DataType: 'String', PictForm: { Section: 'Audience', Group: 'AudienceMix', Row: 3, Width: 12, InputType: 'ReadOnly' } },

	// ----- Section 3: store floor -----
	'Floor.SelectedShelf':
	{
		Name: 'Shelf load', Hash: 'FloorPlan', DataType: 'String', Default: '',
		PictForm:
		{
			Section: 'Floor', Group: 'FloorPlan', Row: 1, Width: 12,
			InputType: 'Visualization',
			Visualization:
			{
				// Every address below is relative to Floor (Shelves.FAM is Floor.Shelves.FAM).
				Root: 'Floor',
				ViewBox: '0 0 1000 600',
				MinWidth: 600,
				Regions:
				{
					Keys: SHELVES.map((pShelf) => (
						{
							Key: pShelf.Key,
							Label: pShelf.Label,
							Address: `Shelves.${pShelf.Key}`,
							Unit: ' books',
							Max: pShelf.Capacity,
							DesiredMax: Math.round(pShelf.Capacity * 0.85),
							Input: pShelf.Hash
						})),
					LabelTemplate: '{~D:Record.Display:—~} / {~D:Record.Max~}'
				},
				Templates:
				{
					'Bookstore-Floor-Row': /*html*/`<tr class="bookstore-status-{~D:Record.Status~}"><td>{~D:Record.Label~}</td><td>{~D:Record.Display:—~}</td><td>{~D:Record.LimitText~}</td><td>{~D:Record.Status~}</td></tr>`
				},
				Layers:
				[
					{ Hash: 'Photo', Type: 'Image', Href: 'store-floor.png' },
					{ Hash: 'Hotspots', Type: 'SVG', Markup: buildShelfHotspots() },
				],
				Panels:
				[
					{ Hash: 'Overloaded', Position: 'Before', VisibleWhen: 'HasOverloaded', CSSClass: 'bookstore-alert', Template: /*html*/`<strong>Over capacity:</strong> {~D:Record.Data.OverloadedCount~} shelf has more books than it holds.` },
					{ Hash: 'Summary', Position: 'After', Media: 'screen', Template: /*html*/`<strong>{~D:Record.Regions.Summary.Result~}</strong>: {~D:Record.Regions.Summary.Pass~} fine, {~D:Record.Regions.Summary.Desired~} nearly full, {~D:Record.Regions.Summary.Fail~} over capacity, {~D:Record.Regions.Summary.Empty~} not counted. Click a shelf to edit its count.` },
					{ Hash: 'PrintTable', Position: 'After', Media: 'print', Template: /*html*/`<table class="bookstore-print-table"><thead><tr><th>Shelf</th><th>Books</th><th>Capacity</th><th>Status</th></tr></thead><tbody>{~TS:Bookstore-Floor-Row:Record.Regions.Keys~}</tbody></table>` }
				]
			}
		}
	},
	'DisplaySummary.OverCapacity': { Name: 'Displays over capacity', Hash: 'DisplaysOverCapacity', DataType: 'Number', PictForm: { Section: 'Displays', Group: 'DisplayTotals', Row: 1, Width: 6, InputType: 'ReadOnly' } },
	'DisplaySummary.Thin': { Name: 'Displays looking thin', Hash: 'DisplaysThin', DataType: 'Number', PictForm: { Section: 'Displays', Group: 'DisplayTotals', Row: 1, Width: 6, InputType: 'ReadOnly' } },
	'Floor.TotalBooks': { Name: 'Books on the floor', Hash: 'FloorTotalBooks', DataType: 'Number', PictForm: { Section: 'Floor', Group: 'FloorCounts', Row: 2, Width: 4, InputType: 'ReadOnly' } },
	'Floor.OverloadedCount': { Name: 'Shelves over capacity', Hash: 'FloorOverloadedCount', DataType: 'Number', PictForm: { Section: 'Floor', Group: 'FloorCounts', Row: 2, Width: 4, InputType: 'ReadOnly' } },
	'Floor.Check.Result': { Name: 'Shelf check', Hash: 'FloorCheckResult', DataType: 'String', PictForm: { Section: 'Floor', Group: 'FloorCounts', Row: 2, Width: 4, InputType: 'ReadOnly' } }
};

for (const tmpShelf of SHELVES)
{
	_Descriptors[`Floor.Shelves.${tmpShelf.Key}`] = { Name: `${tmpShelf.Label} (of ${tmpShelf.Capacity})`, Hash: tmpShelf.Hash, DataType: 'Number', PictForm: { Section: 'Floor', Group: 'FloorCounts', Row: 1, Width: 2 } };
}

const _Manifest =
{
	Scope: 'BookstoreVisualWorkbench',
	Sections:
	[
		{
			Hash: 'Campaign',
			Name: 'Preorder campaign',
			Solvers:
			[
				'CampaignCumulative = cumulativesummation(Campaign.Weekly, "Copies", "Total")',
				'Campaign.Preorders = sum(Campaign.Weekly[].Copies)',
				'Campaign.WeeksElapsed = count(Campaign.Weekly)',
				'Campaign.Pace = Campaign.Preorders / Campaign.WeeksElapsed',
				'Campaign.Projected = round(Campaign.Pace * Campaign.Weeks, 0)',
				'Campaign.Percent = round(Campaign.Preorders / Campaign.Goal * 100, 1)',
				'Campaign.GoalReached = Campaign.Preorders >= Campaign.Goal ? 1 :: 0',
				'Campaign.ShowProjection = Campaign.WeeksElapsed >= 2 ? (Campaign.GoalReached ? 0 :: 1) :: 0',
				'Campaign.BehindPace = Campaign.ShowProjection ? (Campaign.Projected < Campaign.Goal ? 1 :: 0) :: 0',
				'Campaign.Shortfall = Campaign.Goal - Campaign.Projected',
				// Where the projection's label sits: at the end of its line, or, when the line ends near the goal
				// line, just above whichever of the two is higher, so the label never lands on the goal line.
				'Campaign.ProjectionLabelLevel = abs(Campaign.Projected - Campaign.Goal) < Campaign.ChartCeiling * 0.06 ? (Campaign.Projected > Campaign.Goal ? Campaign.Projected :: Campaign.Goal) :: Campaign.Projected',
				'Campaign.PaceClass = Campaign.GoalReached ? "reached" :: (Campaign.BehindPace ? "behind" :: "ontrack")',
				'Campaign.StatusText = Campaign.GoalReached ? "Goal reached" :: (Campaign.BehindPace ? "Behind pace" :: (Campaign.ShowProjection ? "On pace" :: "Too early to tell"))'
			],
			Groups:
			[
				{ Hash: 'CampaignSetup', Name: 'Campaign' },
				{ Hash: 'CampaignCharts', Name: 'Progress' },
				{ Hash: 'CampaignWeekly', Name: 'Weekly preorders', Layout: 'Tabular', RecordSetAddress: 'Campaign.Weekly', RecordManifest: 'WeeklyPreorderRow' }
			]
		},
		{
			Hash: 'Audience',
			Name: 'Audience mix',
			Solvers:
			[
				'Audience.Total = Audience.Children + Audience.Teen + Audience.Adult',
				'Audience.MixInvalid = Audience.Total != 100 ? 1 :: 0',
				'Audience.Shelf = Audience.MixInvalid ? "Unclassified" :: (Audience.Children >= 60 ? "Picture Books" :: (Audience.Teen >= 50 ? "Young Adult" :: (Audience.Adult >= 60 ? "Adult Fiction" :: "Family Reads")))',
				'Audience.Reason = Audience.MixInvalid ? CONCAT("The mix totals ", Audience.Total, "%, not 100%.") :: (Audience.Children >= 60 ? CONCAT("Children are ", Audience.Children, "% of readers (60% or more).") :: (Audience.Teen >= 50 ? CONCAT("Teens are ", Audience.Teen, "% of readers (50% or more).") :: (Audience.Adult >= 60 ? CONCAT("Adults are ", Audience.Adult, "% of readers (60% or more).") :: "No single audience reaches its threshold, so it goes with the family reads.")))',
				'Audience.CompareChildren = findfirstvaluebyexactmatch("AppData.Audience.PastEditions", "Edition", Audience.CompareEdition, "Children")',
				'Audience.CompareTeen = findfirstvaluebyexactmatch("AppData.Audience.PastEditions", "Edition", Audience.CompareEdition, "Teen")',
				'Audience.CompareAdult = findfirstvaluebyexactmatch("AppData.Audience.PastEditions", "Edition", Audience.CompareEdition, "Adult")'
			],
			Groups:
			[
				{ Hash: 'AudienceMix', Name: 'Reader survey' },
				{ Hash: 'AudienceEditions', Name: 'Earlier editions', Layout: 'Tabular', RecordSetAddress: 'Audience.PastEditions', RecordManifest: 'PastEditionRow' }
			]
		},
		{
			Hash: 'Displays',
			Name: 'Book displays',
			Solvers:
			[
				'DisplaySummary.FailFlags = MAP VAR d FROM Displays : d.Check.Fail > 0 ? 1 :: 0',
				'DisplaySummary.OverCapacity = sum(DisplaySummary.FailFlags)',
				'DisplaySummary.ThinFlags = MAP VAR d FROM Displays : d.Check.Desired > 0 ? 1 :: 0',
				'DisplaySummary.Thin = sum(DisplaySummary.ThinFlags)'
			],
			Groups:
			[
				{
					Hash: 'DisplayList',
					Name: 'Displays',
					Layout: 'RecordSet',
					RecordSetAddress: 'Displays',
					RecordManifest: 'DisplayEntry',
					RecordSetSolvers:
					[
						// visualizationregions() in a row solver reads this display's own drawing.
						'Check = visualizationregions("DisplayDrawing")',
						'Result = Check.Result',
						'Books = sum(objectvaluestoarray(Slots))'
					]
				},
				{ Hash: 'DisplayTotals', Name: 'Across all displays' }
			]
		},
		{
			Hash: 'Floor',
			Name: 'Store floor',
			Solvers:
			[
				`Floor.TotalBooks = ${SHELVES.map((pShelf) => `Floor.Shelves.${pShelf.Key}`).join(' + ')}`,
				`Floor.OverloadedCount = ${SHELVES.map((pShelf) => `(Floor.Shelves.${pShelf.Key} > ${pShelf.Capacity} ? 1 :: 0)`).join(' + ')}`,
				'Floor.HasOverloaded = Floor.OverloadedCount > 0 ? 1 :: 0',
				// The drawing's own limits, stored as a verdict: no capacity is repeated here.
				'Floor.Check = visualizationregions("FloorPlan")'
			],
			Groups:
			[
				{ Hash: 'FloorPlan', Name: 'Floor plan' },
				{ Hash: 'FloorCounts', Name: 'Books per shelf' }
			]
		}
	],
	Descriptors: _Descriptors,
	ReferenceManifests:
	{
		DisplayEntry:
		{
			Scope: 'DisplayEntry',
			Descriptors:
			{
				Name: { Name: 'Display', Hash: 'DisplayName', DataType: 'String', PictForm: { Section: 'Displays', Group: 'DisplayList', Row: 1 } },
				Style: { Name: 'Style', Hash: 'DisplayStyle', DataType: 'String', Default: 'Round', PictForm: { Section: 'Displays', Group: 'DisplayList', Row: 1, InputType: 'Option', SelectOptions: Object.keys(DISPLAY_STYLES).map((pStyle) => ({ id: pStyle, text: DISPLAY_STYLES[pStyle].Name })) } },
				Feature: { Name: 'Featured title', Hash: 'DisplayFeature', DataType: 'String', PictForm: { Section: 'Displays', Group: 'DisplayList', Row: 1 } },
				Drawing:
				{
					Name: 'Slots', Hash: 'DisplayDrawing', DataType: 'String', Default: '',
					PictForm:
					{
						Section: 'Displays', Group: 'DisplayList', Row: 2,
						InputType: 'Visualization',
						Visualization:
						{
							// One drawing per display: every address here is relative to the display's row.
							ViewBox: '0 0 400 260',
							Height: 260,
							PrintHeight: '2.2in',
							MinWidth: 280,
							Variants: { Address: 'Style', MapAddress: 'AppData.Bookstore.DisplayVariants', Default: 'Round' },
							Regions: { Editor: { Title: 'Slot' }, LabelTemplate: '{~D:Record.Key~} {~D:Record.Display:—~}/{~D:Record.Max~}' },
							Panels: [ { Hash: 'Verdict', Position: 'Before', Template: '<strong>{~D:Record.Data.Name~}</strong> <span class="bookstore-pill bookstore-pill-{~D:Record.Regions.Summary.Result~}">{~D:Record.Regions.Summary.Result~}</span> {~D:Record.Data.Feature~}' } ]
						}
					}
				},
				Result: { Name: 'Check', Hash: 'DisplayResult', DataType: 'String', PictForm: { Section: 'Displays', Group: 'DisplayList', Row: 3, InputType: 'ReadOnly' } },
				Books: { Name: 'Books', Hash: 'DisplayBooks', DataType: 'Number', PictForm: { Section: 'Displays', Group: 'DisplayList', Row: 3, InputType: 'ReadOnly' } }
			}
		},
		WeeklyPreorderRow:
		{
			Scope: 'WeeklyPreorderRow',
			Descriptors:
			{
				Week: { Name: 'Week', Hash: 'Week', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignWeekly' } },
				Copies: { Name: 'Preorders', Hash: 'Copies', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignWeekly' } },
				Total: { Name: 'Running total', Hash: 'Total', DataType: 'Number', PictForm: { Section: 'Campaign', Group: 'CampaignWeekly', InputType: 'ReadOnly' } }
			}
		},
		PastEditionRow:
		{
			Scope: 'PastEditionRow',
			Descriptors:
			{
				Edition: { Name: 'Edition', Hash: 'Edition', DataType: 'String', PictForm: { Section: 'Audience', Group: 'AudienceEditions' } },
				Children: { Name: 'Children %', Hash: 'Children', DataType: 'Number', PictForm: { Section: 'Audience', Group: 'AudienceEditions' } },
				Teen: { Name: 'Teen %', Hash: 'Teen', DataType: 'Number', PictForm: { Section: 'Audience', Group: 'AudienceEditions' } },
				Adult: { Name: 'Adult %', Hash: 'Adult', DataType: 'Number', PictForm: { Section: 'Audience', Group: 'AudienceEditions' } }
			}
		}
	}
};

// ---------------------------------------------------------------------------
// Application
// ---------------------------------------------------------------------------

/**
 * The workbench application: the stock form application plus a switch between the editable and
 * read-only template sets, so the drawings can be seen in both modes.
 */
class VisualizationFormApplication extends libPictSectionForm.PictFormApplication
{
	/**
	 * Re-render every form section with another template set.
	 *
	 * @param {string} pTemplatePrefix - The template set prefix.
	 */
	switchTemplateSet(pTemplatePrefix)
	{
		let tmpMetacontroller = this.pict.views.PictFormMetacontroller;
		tmpMetacontroller.formTemplatePrefix = pTemplatePrefix;
		tmpMetacontroller.generateMetatemplate();
		tmpMetacontroller.regenerateFormSectionTemplates();
		tmpMetacontroller.render();
		tmpMetacontroller.renderFormSections();
		this.solve();
		tmpMetacontroller.marshalFormSections();
	}

	/**
	 * Show the editable form.
	 */
	showEditable()
	{
		this.switchTemplateSet(this.pict.providers.MetatemplateGenerator.baseTemplatePrefix);
	}

	/**
	 * Show the read-only form (the drawings render in static mode).
	 */
	showReadOnly()
	{
		this.switchTemplateSet('Pict-Forms-ReadOnly');
	}
}

module.exports = VisualizationFormApplication;

module.exports.default_configuration = JSON.parse(JSON.stringify(libPictSectionForm.PictFormApplication.default_configuration));
module.exports.default_configuration.pict_configuration =
{
	Product: 'BookstoreVisualWorkbench',
	DefaultFormManifest: _Manifest,
	DefaultAppData:
	{
		Bookstore:
		{
			DisplayVariants: buildDisplayVariants(),
			ShelfZones: SHELF_ZONES,
			CompositionGrid: buildCompositionGrid()
		},
		Campaign:
		{
			Title: 'The Lighthouse Keeper\'s Atlas',
			Goal: 1200,
			Weeks: 12,
			ChartCeiling: 2000,
			Weekly:
			[
				{ Week: 1, Copies: 95 },
				{ Week: 2, Copies: 110 },
				{ Week: 3, Copies: 85 },
				{ Week: 4, Copies: 120 },
				{ Week: 5, Copies: 70 }
			],
			Milestones:
			[
				{ Label: 'Author signing', Copies: 300 },
				{ Label: 'Second printing', Copies: 750 },
				{ Label: 'Window display', Copies: 1000 }
			]
		},
		Audience:
		{
			Children: 20,
			Teen: 55,
			Adult: 25,
			PastEditions:
			[
				{ Edition: '1st', Children: 8, Teen: 32, Adult: 60 },
				{ Edition: '2nd', Children: 10, Teen: 38, Adult: 52 },
				{ Edition: 'Book club', Children: 5, Teen: 30, Adult: 65 },
				{ Edition: 'Paperback', Children: 15, Teen: 45, Adult: 40 },
				{ Edition: 'Illustrated', Children: 35, Teen: 40, Adult: 25 }
			]
		},
		Displays:
		[
			{ Name: 'Front window', Style: 'Round', Feature: 'The Lighthouse Keeper\'s Atlas', Slots: { Rim: 24, Ring: 14, Centre: 6 } },
			{ Name: 'Aisle 3 endcap', Style: 'Endcap', Feature: 'Staff picks', Slots: { Top: 8, Eye: 18, Low: 3 } }
		],
		Floor:
		{
			Shelves: { FAM: 212, FNZ: 198, MYS: 251, POE: 88, TRV: 141, NEW: 240 }
		}
	}
};

module.exports.Manifest = _Manifest;
module.exports.Shelves = SHELVES;
