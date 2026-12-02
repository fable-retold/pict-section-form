# Visualization Input Provider

The Visualization input type draws an interactive, data-bound picture inside a form field: an SVG or
image as the basis, pict-template overlays on top, and the form's own values placed into the drawing
through scales. It is not tied to any one kind of chart. A timeline, a thermometer, a composition
triangle, a floor plan with clickable parts and a diagram with measured regions are all the same
input type with different configuration.

It is an input as well as a display. Dragging a handle or clicking to place writes the values the
drawing reads, and clicking a selectable element writes the field's own value. Every write runs the
form's solvers and remarshals, so overlays that depend on solver results update straight away.

**The drawing never decides; solvers decide, the drawing shows.** Classifications, pass/fail verdicts,
projections and visibility flags belong in solvers, where they are stored with the record and can be
tested. The drawing reads those results through `VisibleWhen` / `HiddenWhen`, `StatusAddress` and
`Record.Data` in its templates.

## Provider Information

| Property | Value |
|----------|-------|
| Provider Hash | `Pict-Input-Visualization` |
| Input Type | `Visualization` |
| Supports Tabular | Yes: one drawing per row of a `Tabular` or `RecordSet` group (see [Record sets](#record-sets)) |
| Display Only | No: drag, click-to-place and selection write form data |
| Registered by | `DynamicSolver` (always available; no setup) |

## A first drawing

```javascript
"Mix.Selected":
{
	Name: "Composition",
	Hash: "MixChart",
	DataType: "String",
	PictForm:
	{
		Section: "Mix", Group: "Mix", Row: 2, Width: 8,
		InputType: "Visualization",
		Visualization:
		{
			ViewBox: "0 0 1000 780",
			Scales: { Mix: { Type: "Ternary", Corners: { A: [ 130, 700 ], B: [ 870, 700 ], C: [ 500, 59 ] } } },
			Geometry: { Sample: { Scale: "Mix", Point: [ "Mix.A", "Mix.B", "Mix.C" ], Draggable: true, Round: 0 } },
			Interaction: { Pick: "Sample" },
			Layers:
			[
				{ Hash: "Frame", Type: "SVG", Markup: "<polygon points=\"130,700 870,700 500,59\" fill=\"none\" stroke=\"#333\"/>" },
				{ Hash: "Point", Type: "Template", Template: "<circle class=\"pict-viz-handle\" data-pict-viz-drag=\"Sample\" tabindex=\"0\" cx=\"{~D:Record.Geometry.Sample.X~}\" cy=\"{~D:Record.Geometry.Sample.Y~}\" r=\"16\"/>" },
				{ Hash: "Warning", Type: "Template", VisibleWhen: "Mix.Invalid", Template: "<text x=\"500\" y=\"760\" text-anchor=\"middle\">The three values must total 100.</text>" }
			]
		}
	}
}
```

Clicking anywhere in the triangle sets `Mix.A`, `Mix.B` and `Mix.C`. The click is rounded to whole
numbers that still add up to 100. Dragging the handle (or focusing it and using the arrow keys) does
the same. A section solver such as `Mix.Invalid = Mix.A + Mix.B + Mix.C != 100 ? 1 :: 0` drives the
warning.

## Sizing

A drawing sizes like an image: **its width comes from the form**, and its height comes from the
`ViewBox`'s proportions.

- **Width** is the field's cell, set by `PictForm.Width` (1–12 columns) like any input. The drawing
  fills it.
- **Height** follows from the aspect ratio of `ViewBox`: a `0 0 1000 500` drawing in a 600px cell is
  300px tall. Pick a `ViewBox` with the proportions you want on screen; its units are only coordinates.
- **`Height` caps it.** A tall drawing in a wide cell (a gauge in a full-width row) would otherwise grow
  very tall. With `Height: 420`, it stops at 420px and its box narrows to match its proportions,
  centred in the cell, so nothing is letterboxed.
- **`MinWidth` keeps text readable.** Text, strokes and handles are drawn in viewBox units, so they
  shrink with the drawing. With `MinWidth: 600`, a phone-width cell scrolls sideways instead of making
  labels illegible. As a rule of thumb, make a viewBox unit about a pixel at the width you expect, and
  write font sizes in those units.
- **Print** keeps `Height`, or uses `PrintHeight` when it is set. Without either, a drawing is capped at
  `--pict-viz-print-max-height` (9in) so it can't outgrow a page. Drawings avoid page breaks inside
  themselves.

## Configuration reference

Everything lives in `PictForm.Visualization`.

### Drawing

| Property | Default | Description |
|----------|---------|-------------|
| `ViewBox` | the first whole `<svg>` layer's viewBox, else `0 0 1000 600` | The coordinate system every layer, scale and template shares. String, array or `{X, Y, Width, Height}`. |
| `PreserveAspectRatio` | `xMidYMid meet` | Passed to the drawing, and honoured when a click is converted back to drawing coordinates. |
| `Height` | none | Maximum height: a number (pixels) or a CSS length (`"50vh"`, `"4in"`). The box narrows to keep the drawing's proportions. See [Sizing](#sizing). |
| `MinWidth` | none | The narrowest the drawing may get (number or CSS length); below it the field scrolls sideways. See [Sizing](#sizing). |
| `PrintHeight` | `Height` | The height on paper, when it should differ from the screen (to fit a drawing and its table on one page). |
| `Root` | none | An address every form-relative address of the drawing is nested under, so one configuration can be reused (`Root: "Ramp"` makes `Measurements.A` read `Ramp.Measurements.A`). See [Record sets](#record-sets). |
| `Title` | the descriptor `Name` | The drawing's accessible name (`aria-label` and `<title>`). |
| `Mode` | `interactive` | `interactive`, `static` (no input) or `print`. The strictest of this and the template's `data-pict-viz-mode` wins. See [Modes and print](#modes-and-print). |
| `SelectToggle` | `false` | Clicking the selected element again clears the selection. |

### Layers

`Layers` is an array drawn in order, bottom first. Every layer accepts `Hash`, `CSSClass`, `Opacity`,
`VisibleWhen`, `HiddenWhen`, `Media` and `Print`.

| `Type` | Properties | Use for |
|--------|------------|---------|
| `Image` | `Href` or `HrefAddress`; `X`, `Y`, `Width`, `Height` (default the whole viewBox); `PreserveAspectRatio` | Raster or vector files as the basis: PNG, JPEG, an SVG file, a data URI (e.g. a photo held in the record). `javascript:` URLs are refused. |
| `SVG` | `Markup` or `MarkupAddress`; `X`, `Y`, `Width`, `Height` for a nested document | SVG as the basis. A whole `<svg>` document keeps its own coordinate system and is fitted to the box. A fragment is drawn in the drawing's coordinates. **Always sanitized:** scripts, `foreignObject`, `on*` attributes and script URLs are removed, so markup loaded from data is safe to show. |
| `Template` (default) | `Template` (inline) or `TemplateHash` | Overlays, annotations, handles, conditional marks. A pict template that produces SVG, rendered against the [template record](#the-template-record). Template layers are configuration and are not sanitized. |

`VisibleWhen` and `HiddenWhen` name a value, usually written by a solver. `0`, `'0'`, `''`, `'false'`,
`false`, `null`, `[]` and `{}` count as false. `Media` is `all` (default), `screen` or `print`.
`Print: false` hides a layer when printing.

### Panels

`Panels` are HTML templates rendered above (`Position: "Before"`) or below (the default) the drawing,
with the same record and the same `VisibleWhen` / `HiddenWhen` / `Media` / `Print` rules as layers.
Use them for legends, the explanation of a verdict, or a print-only table of every value.

### Templates

`Templates: { "My-Row": "<circle .../>" }` registers named sub-templates once, for `{~TS:My-Row:...~}`
and `{~TIf:My-Row:...~}` inside layers and panels. Template hashes are global, so prefix them.

### Scales

`Scales` maps a scale hash to a scale. A scale turns data values into drawing coordinates and back.

| `Type` | Configuration | Values per point |
|--------|---------------|------------------|
| `Linear` (default) | `X: { Domain: [min, max], Range: [x0, x1] }`, `Y: { ... }`, `Clamp` | 2: `[x, y]` |
| `Ternary` | `Corners: { A: [x, y], B: [x, y], C: [x, y] }`, `Total` (100), `Clamp` (true) | 3: `[a, b, c]`, a three-part composition |
| `Identity` | none | 2: already drawing coordinates |

A `Domain` or `Range` end can be an address (`[0, "Campaign.Weeks"]`). A reversed `Range` (`[420, 30]`)
puts larger values higher on the page. A ternary point that does not total `Total` is placed by its
proportions. A clamped ternary turns a click just outside the triangle into a point on its nearest edge.

### Geometry

`Geometry` maps a hash to an entry that applies a scale (default `Identity`) to data. Templates read
the result at `Record.Geometry.<Hash>`.

| Shape | Configuration | Gives templates |
|-------|---------------|-----------------|
| Point | `Point: [source, ...]` (one per scale value) | `X`, `Y`, `Values`, `Valid`, `Draggable` |
| Vertex list | `Vertices: address-or-array`, `VertexFields` for object rows | `Points` (an SVG `points` string), `Vertices`, `CX`, `CY` (centroid) |
| Span | `Start: [...]`, `End: [...]` | `X1`, `Y1`, `X2`, `Y2`, `RectX`, `RectY`, `RectWidth`, `RectHeight`, `MidX`, `MidY` |
| Axis ticks | `Ticks: { Axis: "X"\|"Y", Step \| Count \| Values, Decimals, Prefix, Suffix }` (Linear only) | an array of `{ Value, Label, X, Y }` |

A source is a number (a constant) or an address. Addresses resolve against the form data (a descriptor
hash or a data address); `AppData.`-prefixed addresses are absolute.

Add `From: address` to build one entry per row of a list (or per value of an object). The sources then
resolve **relative to each row** (`Point: [ "Week", "Total" ]`), and each entry also carries `Item` (the
row) and `Index`. Rows that cannot be placed are dropped unless `KeepInvalid: true`. `Last: 5` keeps the
last five, for "the latest results next to this one".

Every entry also carries `Viz`: `{ Provider, Input, Value, Data, ActiveKey, Mode, Interactive }`, so a
row template inside `{~TS:~}` can still compare against the form data (`Record.Viz.Data.…`) or the
current selection (`Record.Viz.Value`).

### Interaction

| What | How |
|------|-----|
| Drag a point | Mark any element with `data-pict-viz-drag="<GeometryHash>"` (plus `data-pict-viz-index="{~D:Record.Index~}"` for a `From` list). The geometry needs `Point` sources that are addresses; constant sources stay put, which is how a handle is held to one axis (`Point: [ 0, "Goal" ]` moves only vertically). `Round` sets decimals (negative rounds to tens, hundreds…); ternary values are rounded so they still sum to the total. `KeyStep` sets the arrow-key step in drawing units (default 1% of the width; Shift is ten times). |
| Click to place | `Interaction: { Pick: "<GeometryHash>" }` moves that point to wherever the drawing is clicked. |
| Select | Mark any element with `data-pict-viz-select="<value>"`. A click (or Enter/Space when it has focus) writes the value to the field's own data address. |
| Regions | See [Regions](#regions). |

These are `data-` attributes, not handlers, so they survive sanitizing: a drawing loaded from data can
mark its own selectable parts. The field's container carries the only handlers (inline `onclick`,
`onpointerdown`/`move`/`up`/`cancel` and `onkeydown`). Give handles and selectable elements a
`tabindex="0"` and an `aria-label` so they can be reached without a pointer. Every value a drawing
writes should also be an ordinary field in the form, so a drawing is never the only way to enter data.

### Regions

Regions bind the parts of a basis drawing to values. A drawing marks shapes with
`data-region="KEY"` and text with `data-label="KEY"`, and the configuration says what each key means:

```javascript
Regions:
{
	Keys:
	{
		A: { Address: "Shelf.Load", Label: "Load", Unit: " kg", Max: 80, DesiredMax: 70, Input: "ShelfLoad" },
		B: { Address: "Shelf.Depth", Label: "Depth", Unit: " cm", Min: 25, Decimals: 1 },
		C: { Address: "Shelf.Label", StatusAddress: "Shelf.LabelStatus", Region: "A" }
	},
	LabelTemplate: "{~D:Record.Key~} = {~D:Record.Display:—~}{~D:Record.Unit~}",
	Select: false
}
```

| Key property | Description |
|--------------|-------------|
| `Address` | The value the key shows. |
| `Min`, `Max` | Hard limits. Outside them the status is `fail`. |
| `DesiredMin`, `DesiredMax` | Advisory limits. Inside the hard limits but outside these, the status is `desired`. |
| `StatusAddress` | A status written by a solver. It wins over limits and becomes a CSS class, so any word works. |
| `Region` | Paint a different `data-region` (several keys can share one region; it shows the worst status, in the order fail, desired, pass, empty). |
| `Input` | The hash of the form field that edits this key. Clicking the region focuses that field, and focusing the field highlights the region (`is-active`). |
| `LimitText` | Replaces the limit text written from the limits. |
| `Unit`, `Label`, `Decimals` | Display. |

`Keys` can also come from data: `KeysAddress: "AppData.Catalog.Parts"`. That suits a catalog of drawings
whose limits are maintained as data rather than released as code.

Each bound region gets `pict-viz-region pict-viz-bound pict-viz-status-<status>`, a `<title>` tooltip
(key, label, value, limits), and `is-active` / `is-selected` when they apply. Each `data-label` element's
text becomes the `LabelTemplate` (default: the bare key until there is a value, then `KEY = value unit`).
With `Select: true`, clicking a region writes its name to the field.

The limit text (in the editors, the readout table and the tooltip) shows the hard limits. Set
`DesiredLimitLabel` on `Regions` to add the desired ones after them: with `DesiredLimitLabel: "desired"`,
key A above reads `≤ 80 kg, desired ≤ 70 kg`.

**`Editor`** (`true` or `{ Position: "Before" | "After", Title, StatusLabels }`) lists an input for
every key of the active configuration beside the drawing, labelled with the key, label, unit and
limits, and coloured by status. It suits a drawing whose set of measurements depends on a variant, which
ordinary fields can't follow because a form hides groups but not single fields. Focusing an editor
highlights its region, clicking a region focuses its editor, and a change writes the key's `Address`,
then runs the solvers (focus stays where the person put it). The same keys also render as a table of
key, label, value, limit and result: printing an interactive page prints the table instead of the
inputs, and in `static` and `print` modes the table is all there is.

**`visualizationregions("InputHash")`** is a solver function that returns a drawing's region summary
(`Result`, `Fail`, `Desired`, `Pass`, `Empty`, `Missing`, `Failed`, `Total`) evaluated against the current
data. Use it to store a verdict whose limits live in the drawing's configuration (or in data it loads):
`Part.Check = visualizationregions("PartDrawing")`, then bind fields to `Part.Check.Result`. A key with
`Required: false` can be empty without making the result `Incomplete`. Text where a key has limits (such
as "n/a") counts as not entered rather than failed.

Templates and panels see the state at `Record.Regions.Keys` (one entry per key: `Key`, `Label`, `Value`,
`Display`, `Unit`, `Status`, `LimitText`, `Min`, `Max`, …) and `Record.Regions.Summary`
(`Total`, `Pass`, `Desired`, `Fail`, `Empty` and `Result`, which is `Fail`, `Incomplete` or `Pass`). The
summary is for display. If a pass/fail result needs to be stored, compute it with a solver.

### Variants

One field can draw one of several drawings. Which one depends on a value:

```javascript
Variants: { Address: "Shelf.Style", Map: { Tall: { Layers: [...], Regions: {...} }, Wide: { ... } }, Default: "Tall" }
```

`MapAddress` loads the map from data instead of `Map`. The chosen variant replaces top-level properties.
`Scales`, `Geometry`, `Templates` and `Regions` merge one level deep. Templates see the choice as
`Record.Variant`. Changing the value (another field, a solver) redraws with the other variant, and the
values bound to keys the variants share are untouched.

## The template record

Layer and panel templates render against:

| Address | Contents |
|---------|----------|
| `Record.Data` | The form data (the marshal destination). `{~D:Record.Data.Campaign.Goal~}` |
| `AppData` | The application state (absolute, as in any pict template) |
| `Record.Geometry.<Hash>` | Geometry entries |
| `Record.Regions` | `Keys`, `Summary`, `ActiveKey` |
| `Record.Value`, `Record.Hash`, `Record.Name` | The field's own value, hash and name |
| `Record.Mode`, `Record.Interactive`, `Record.Variant`, `Record.ViewBox` | Render state |
| `Record.Viz` | The same `Viz` record every geometry entry carries |

`{~S:expression~}` solves arithmetic in place (`x2="{~S:X + 12~}"`, relative to the record), and
`{~TIf:Template:Record:Left^op^Right~}` draws a fragment conditionally.

## Modes and print

| Mode | Set by | Behaviour |
|------|--------|-----------|
| `interactive` | the default form templates | Everything works. |
| `static` | the read-only template set (`Pict-Forms-ReadOnly`), or `Mode: "static"` | Same drawing, no input: clicks, drags and keys are ignored, regions are not focusable. |
| `print` | a print theme's template (`data-pict-viz-mode="print"` on the slot), or `Mode: "print"` | Static, and `Media: "screen"` layers and panels are left out entirely. |

Print themes override `-Template-Input-InputType-Visualization` like any other input template; the
provider reads the slot's `data-pict-viz-mode` attribute. Without a print theme, printing the
interactive page still comes out right:

- under `@media print`, `screen` layers and panels hide, `print` ones show, and `Print: false` layers hide;
- the drawing avoids page breaks inside itself and drops its on-screen height cap;
- `print-color-adjust: exact` keeps status fills, and each status rule repeats its colour as plain hex
  before the custom property, so older print engines without custom property support still colour regions.

Status shading works without colour too (`desired` is dashed and `fail` has a heavy outline), so a
black and white print still distinguishes them. Text labels carry the value itself.

## Theming

Colours are custom properties on `.pict-viz` that fall back to the host theme's tokens, then to a hex:

| Property | Falls back to |
|----------|---------------|
| `--pict-viz-ink` | `--theme-color-text-primary` |
| `--pict-viz-muted` | `--theme-color-text-secondary` |
| `--pict-viz-surface` | `--theme-color-background-secondary` |
| `--pict-viz-grid` | `--theme-color-border-default` |
| `--pict-viz-accent` | `--theme-color-brand-primary` |
| `--pict-viz-pass` / `-desired` / `-fail` / `-active` | `--theme-color-status-success` / `-warning` / `-error` / `-info` |
| `--pict-viz-region-fill-opacity` | `0.28` |

The provider's default text fill has zero specificity, so any class an author puts on SVG text wins.

**Halos.** Region labels, and any text with `class="pict-viz-halo"` (or inside an element that has it),
get a stroke in `--pict-viz-halo` painted under the glyphs (`--pict-viz-halo-width`, default 4px). A
label that crosses a line, a border or a fill stays readable. Set `--pict-viz-halo` to the plot's
background so the halo reads as a small chip of it. The rule only applies where the browser supports
`paint-order`; older print engines would paint the stroke over the text.

Labels move with the data, so lay drawings out to avoid collisions rather than nudging pixels. Reserve
bands for banners and handles, label a line in a darker tone than the line itself, put messages in
panels, and when two labels can meet, let a solver choose where one goes (the example's
`ProjectionLabelLevel`).
Author overlays should take their own colours from CSS classes (or these properties), not inline hex,
so a print or dark theme can restyle them.

## Runtime API

```javascript
let tmpProvider = pict.providers['Pict-Input-Visualization'];

tmpProvider.selectValue('MixChart', 'Second');                       // set the field's value, solve, redraw
tmpProvider.assignFromViewPoint('MixChart', 'Sample', null, { X: 500, Y: 400 }); // place a point by drawing coordinates
tmpProvider.instances.MixChart.LastContext.Scales.Mix.forward([ 20, 30, 50 ]);  // data -> drawing
tmpProvider.instances.MixChart.LastContext.Scales.Mix.inverse(500, 400);        // drawing -> data
```

The math (`Geometry`), region evaluation (`Regions`) and SVG ingest (`SVG`) are exported on the provider
class for direct use and testing: `require('pict-section-form').VisualizationInput.Geometry`.

## Record sets

A Visualization can be a column of a `Tabular` or `RecordSet` group (for example, one drawing per
inspected item). Each row gets its own drawing, and everything resolves against that row:

- **Form-relative addresses are row-relative:** `VisibleWhen`, `Point`, region `Address`, `Variants.Address`
  and the rest name fields of the row's record. In templates, `Record.Data` is the row, `Record.Form` is the
  whole form and `Record.Row` is the row index. `AppData.` addresses stay absolute.
- **Writes go to the row.** Dragging, clicking to place and editors write into that row's record, and a
  selection sets the row's value of the field.
- **Bound fields come from the same row.** A region key's `Input` refers to a column of the same group, so
  clicking a region focuses that row's field.
- **Row solvers can read a row's verdict.** `visualizationregions("Hash")` called from a group's
  `RecordSetSolvers` evaluates the drawing for the row being solved: `Check = visualizationregions("PartDrawing")`,
  `Result = Check.Result`.
- **Instances are keyed "Hash#row".** Use that key with the runtime API (`selectValue('PartDrawing#2', …)`).

To print one entry per page, style the record set entry (`.RecordSetEntry { break-after: page; }`).

`Root` makes one configuration work at form level and in a record set: in a form, `Root: "Part"` nests
the drawing's addresses under `Part`; in a row, leave `Root` off (or nest under a sub-object of the row).

## Injected manifests

`createDistinctManifest` salts a Visualization's nested configuration along with the rest of the
manifest. It covers form addresses in scales, geometry, layer and panel flags, region keys and variants,
addresses inside its templates (`Record.Data.…`, `Viz.Data.…`), the hashes of its sub-templates, and the
input hashes regions focus. Fields of a `From` geometry are row-relative and are left alone.
Configuration loaded from data at run time (`MarkupAddress`, `KeysAddress`, `Variants.MapAddress`) is not
part of the manifest and is not rewritten, so keep addresses out of data-loaded catalogs or make them
absolute. With a `Root`, only the `Root` (and absolute `AppData.` addresses) is salted; the addresses under it
are relative to it and stay as they are. A drawing in a record set is row-relative already and needs no
salting. The injection conformance fixture carries a Visualization case.

## Limits

- Template rendering is synchronous, so `{~E:~}` entity templates do not resolve inside a drawing.
  Gather what a drawing needs into the form data first (an entity bundle, a solver).
- A drawing redraws its whole markup when anything it shows changes (unchanged renders are skipped).
  Drags are throttled to one write per animation frame, which is plenty for form-sized drawings but not
  for thousands of elements.

## Example

[Visualization Form](../examples/visualization_form/README.md) is a bookstore workbench with four
drawings bound to one form: a linear timeline with a draggable goal, milestones and a solver-driven
projection; a thermometer; a three-part composition chart with click-to-place, dragging, earlier
results and a compare arrow; and a PNG floor plan with bound, limit-coloured shelves that focus their
fields. It switches between editable, read-only and print.
