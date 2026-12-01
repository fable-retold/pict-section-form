/**
 * CSS for the Visualization input type.
 *
 * Every colour is a `--pict-viz-*` custom property that falls back to the host theme's tokens and
 * then to a hex value, so a theme (including a print theme) can recolour a drawing without touching
 * its markup. Status rules repeat the plain hex before the var() so print engines without custom
 * property support still get the colour.
 */
module.exports = /*css*/`
.pict-viz
{
	--pict-viz-ink: var(--theme-color-text-primary, #1f2328);
	--pict-viz-muted: var(--theme-color-text-secondary, #5b6472);
	--pict-viz-surface: var(--theme-color-background-secondary, #f4f5f7);
	--pict-viz-grid: var(--theme-color-border-default, #c9ced6);
	--pict-viz-accent: var(--theme-color-brand-primary, #2563eb);
	--pict-viz-pass: var(--theme-color-status-success, #2f855a);
	--pict-viz-desired: var(--theme-color-status-warning, #b7791f);
	--pict-viz-fail: var(--theme-color-status-error, #c53030);
	--pict-viz-active: var(--theme-color-status-info, #0b7285);
	--pict-viz-region-fill-opacity: 0.28;
	--pict-viz-halo: var(--theme-color-background-panel, #ffffff);
	--pict-viz-halo-width: 4px;
	--pict-viz-print-max-height: 9in;
	display: block;
	width: 100%;
	color: var(--pict-viz-ink);
	-webkit-print-color-adjust: exact;
	print-color-adjust: exact;
}
.pict-viz-frame
{
	display: flex;
	flex-direction: column;
	gap: 0.5em;
	overflow-x: auto;
}
.pict-viz-svg
{
	display: block;
	box-sizing: border-box;
	width: 100%;
	height: auto;
	margin-left: auto;
	margin-right: auto;
	flex-shrink: 0;
	touch-action: none;
	user-select: none;
	-webkit-user-select: none;
	overflow: visible;
}
/* Zero specificity, so any class an author puts on their text wins. */
:where(.pict-viz-svg) text
{
	fill: #1f2328;
	fill: var(--pict-viz-ink);
	font-family: inherit;
}
.pict-viz[data-pict-viz-mode="interactive"] .pict-viz-svg.has-pick
{
	cursor: crosshair;
}
.pict-viz-panel
{
	font-size: 0.9em;
}
.pict-viz-error
{
	padding: 0.75em;
	border: 1px dashed #c53030;
	border: 1px dashed var(--pict-viz-fail);
	color: #c53030;
	color: var(--pict-viz-fail);
}

/* Bound regions in a drawing: data-region elements get a status class from their key's value. */
.pict-viz-region.pict-viz-bound,
.pict-viz-region.pict-viz-bound > *
{
	transition: fill 120ms ease-in-out, stroke 120ms ease-in-out;
}
.pict-viz[data-pict-viz-mode="interactive"] .pict-viz-region.is-clickable
{
	cursor: pointer;
}
.pict-viz[data-pict-viz-mode="interactive"] .pict-viz-region.is-clickable:hover > *
{
	stroke: #0b7285;
	stroke: var(--pict-viz-active);
}
.pict-viz-region.pict-viz-status-pass > *:not(title):not(text)
{
	fill: #2f855a;
	fill: var(--pict-viz-pass);
	fill-opacity: var(--pict-viz-region-fill-opacity);
}
.pict-viz-region.pict-viz-status-desired > *:not(title):not(text)
{
	fill: #b7791f;
	fill: var(--pict-viz-desired);
	fill-opacity: var(--pict-viz-region-fill-opacity);
	stroke-dasharray: 6 3;
}
.pict-viz-region.pict-viz-status-fail > *:not(title):not(text)
{
	fill: #c53030;
	fill: var(--pict-viz-fail);
	fill-opacity: var(--pict-viz-region-fill-opacity);
	stroke: #c53030;
	stroke: var(--pict-viz-fail);
	stroke-width: 2.5;
}
.pict-viz-region.is-active > *:not(title):not(text)
{
	stroke: #0b7285;
	stroke: var(--pict-viz-active);
	stroke-width: 3;
}
.pict-viz-region.is-selected > *:not(title):not(text)
{
	stroke: #2563eb;
	stroke: var(--pict-viz-accent);
	stroke-width: 3;
}
/* Labels sit on top of their regions; clicks must go through to the region underneath. */
.pict-viz-label
{
	pointer-events: none;
	font-weight: 700;
	text-anchor: middle;
	dominant-baseline: middle;
}
.pict-viz-svg text.pict-viz-label.pict-viz-status-fail
{
	fill: #c53030;
	fill: var(--pict-viz-fail);
}
.pict-viz-svg text.pict-viz-label.pict-viz-status-desired
{
	fill: #b7791f;
	fill: var(--pict-viz-desired);
}

/*
 * Text halo: a stroke in the background colour painted under the glyphs, so a label stays readable
 * where it crosses lines, borders and fills. Region labels get it by default; anything else opts in
 * with class="pict-viz-halo". Engines without paint-order would draw the stroke over the text, so the
 * whole rule is gated on support for it.
 */
@supports (paint-order: stroke)
{
	.pict-viz-svg text.pict-viz-halo,
	.pict-viz-svg .pict-viz-halo text,
	.pict-viz-svg text.pict-viz-label
	{
		paint-order: stroke fill;
		stroke: var(--pict-viz-halo);
		stroke-width: var(--pict-viz-halo-width);
		stroke-linejoin: round;
		stroke-opacity: 0.92;
	}
}

/* Conventional classes for author templates. */
.pict-viz-handle
{
	cursor: grab;
}
.pict-viz-handle:active
{
	cursor: grabbing;
}
.pict-viz[data-pict-viz-mode="static"] .pict-viz-handle,
.pict-viz[data-pict-viz-mode="print"] .pict-viz-handle
{
	cursor: default;
}
.pict-viz-select
{
	cursor: pointer;
}

/* Regions.Editor: one row per bound key, beside the drawing. */
.pict-viz-editor
{
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(16em, 1fr));
	gap: 0.4em 0.75em;
}
.pict-viz-editor-row
{
	display: grid;
	grid-template-columns: auto 1fr;
	grid-template-areas: "key label" "key entry" "key limit";
	column-gap: 0.5em;
	align-items: center;
	padding: 0.35em 0.5em;
	border-left: 4px solid #c9ced6;
	border-left: 4px solid var(--pict-viz-grid);
	border-radius: 3px;
	background: #f4f5f7;
	background: var(--pict-viz-surface);
	cursor: text;
}
.pict-viz-editor-row.pict-viz-status-pass { border-left-color: #2f855a; border-left-color: var(--pict-viz-pass); }
.pict-viz-editor-row.pict-viz-status-desired { border-left-color: #b7791f; border-left-color: var(--pict-viz-desired); }
.pict-viz-editor-row.pict-viz-status-fail { border-left-color: #c53030; border-left-color: var(--pict-viz-fail); }
.pict-viz-editor-row.is-active
{
	outline: 2px solid #0b7285;
	outline: 2px solid var(--pict-viz-active);
}
.pict-viz-editor-key
{
	grid-area: key;
	min-width: 2.2em;
	padding: 0.15em 0.35em;
	border-radius: 3px;
	text-align: center;
	font-weight: 700;
	color: #ffffff;
	background: #1f2328;
	background: var(--pict-viz-ink);
}
.pict-viz-editor-label { grid-area: label; font-size: 0.85em; }
.pict-viz-editor-entry { grid-area: entry; display: flex; align-items: center; gap: 0.35em; }
.pict-viz-editor-entry input { width: 7em; }
.pict-viz-editor-limit { grid-area: limit; font-size: 0.8em; color: #5b6472; color: var(--pict-viz-muted); }
.pict-viz-editor-row.pict-viz-status-fail .pict-viz-editor-limit { color: #c53030; color: var(--pict-viz-fail); font-weight: 700; }
.pict-viz-readout
{
	width: 100%;
	border-collapse: collapse;
	font-size: 0.9em;
}
.pict-viz-readout th,
.pict-viz-readout td
{
	padding: 0.25em 0.5em;
	border-bottom: 1px solid #c9ced6;
	border-bottom: 1px solid var(--pict-viz-grid);
	text-align: left;
}
.pict-viz-readout .pict-viz-editor-key { display: table-cell; }
.pict-viz-readout tr.pict-viz-status-fail td:not(.pict-viz-editor-key) { color: #c53030; color: var(--pict-viz-fail); font-weight: 700; }

/* Media: layers and panels can be screen-only or print-only. */
.pict-viz .pict-viz-media-print
{
	display: none;
}
.pict-viz[data-pict-viz-mode="print"] .pict-viz-media-print
{
	display: inline;
}
.pict-viz[data-pict-viz-mode="print"] div.pict-viz-media-print
{
	display: block;
}
@media print
{
	.pict-viz
	{
		break-inside: avoid;
		page-break-inside: avoid;
	}
	.pict-viz .pict-viz-media-screen
	{
		display: none !important;
	}
	.pict-viz g.pict-viz-media-print
	{
		display: inline !important;
	}
	.pict-viz div.pict-viz-media-print
	{
		display: block !important;
	}
	.pict-viz .pict-viz-handle
	{
		cursor: default;
	}
	.pict-viz .pict-viz-noprint
	{
		display: none !important;
	}
	/* An author's Height still applies; this only stops a tall drawing outgrowing the page. */
	.pict-viz-svg
	{
		max-height: var(--pict-viz-print-max-height);
	}
	.pict-viz-svg[style*="--pict-viz-print-height"]
	{
		max-height: var(--pict-viz-print-height) !important;
		max-width: var(--pict-viz-print-width) !important;
	}
}
`;
