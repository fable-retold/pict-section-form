# Visualization Form

**Visualization Form** is a bookstore workbench: one form, four sections and five kinds of drawing, all
built with the `Visualization` input type. It shows the input type doing the jobs it exists for:

- placing form values into a drawing through a scale and taking them back out by click and drag;
- showing different overlays as solver results change;
- binding the parts of a basis drawing (here a PNG floor plan) to measurements with limits;
- composing drawings with ordinary fields, tables, read-only results and explanations;
- repeating a drawing per record set entry, with each entry's verdict from a row solver;
- coming out clean in read-only and print.

See [the Visualization input type reference](../../input_providers/017-visualization.md) for every option.

Run it from `example_applications/visualization_form`:

```bash
npm run build      # then open dist/index.html
```

The header has **Editable**, **Read-only** and **Print** buttons.

## 1. Preorder campaign: progress against milestones

Fields: title, preorder goal, campaign length, chart ceiling, and a **Weekly preorders** table (week,
preorders, running total).

**Timeline** (`Linear` scale: weeks across, copies up):

| Element | Built from | Shown when |
|---------|------------|------------|
| Axes and gridlines | `Ticks` geometry on both axes | always |
| Milestone bands | `From: AppData.Campaign.Milestones`, `Point: [ 0, "Copies" ]` | always |
| Cumulative line and weekly dots | `Vertices` / `From` over `Campaign.Weekly` (`Week`, `Total`) | always |
| Goal line and handle | `Point: [ 0, "Campaign.Goal" ]`, `Draggable`, `Round: -1` | always; the handle is screen-only |
| Projection to the end of the campaign | `Start` at the latest week, `End` at the projected total | `Campaign.ShowProjection`: two weeks in and the goal not yet reached |
| Its label | `Point` at `Campaign.ProjectionLabelLevel`, a solver that lifts the label above the goal line when the two end close together | with the projection |
| "Behind pace: N short" banner | | `Campaign.BehindPace` |
| "Goal reached" banner | | `Campaign.GoalReached` |
| Week details panel | `{~TIf:~}` against the selected week | a week is selected |

Interaction: drag the goal handle (or focus it and use the arrow keys). The goal snaps to tens, the
goal field follows, and the solvers recompute the projection, the verdict and the colours. Click a week
dot to select it and read its details. Click it again to clear (`SelectToggle`).

**Thermometer** (`Linear` scale, Y only): the tube is a span to the goal, the fill is a span to the
preorders and is coloured by the pace verdict, and milestone marks get a ✓ once they are passed.

Section solvers:

```
CampaignCumulative = cumulativesummation(Campaign.Weekly, "Copies", "Total")
Campaign.Preorders = sum(Campaign.Weekly[].Copies)
Campaign.WeeksElapsed = count(Campaign.Weekly)
Campaign.Projected = round(Campaign.Pace * Campaign.Weeks, 0)
Campaign.GoalReached = Campaign.Preorders >= Campaign.Goal ? 1 :: 0
Campaign.ShowProjection = Campaign.WeeksElapsed >= 2 ? (Campaign.GoalReached ? 0 :: 1) :: 0
Campaign.BehindPace = Campaign.ShowProjection ? (Campaign.Projected < Campaign.Goal ? 1 :: 0) :: 0
Campaign.PaceClass = ... "reached" / "behind" / "ontrack"   (a CSS class the drawings use)
```

Editing the weekly table redraws both drawings: add a week of 300 and the banner switches to "on pace".

## 2. Audience mix: a classification chart with the data that decides it

Fields: children %, teen %, adult % and a computed total, then the shelf and **why**. Below them, an
**Earlier editions** table.

**Composition chart** (`Ternary` scale: children, teen and adult corners):

| Element | Built from | Shown when |
|---------|------------|------------|
| Shelf zones (four coloured regions) | `From: AppData.Bookstore.ShelfZones`, `Vertices` in composition coordinates | always |
| 10% gridlines | `From: AppData.Bookstore.CompositionGrid`, `Start` / `End` | always |
| Outline of the current shelf | `{~TIf:~}` comparing each zone with `Audience.Shelf` | the mix totals 100 |
| Earlier editions (last five) and their trail | `From: Audience.PastEditions`, `Last: 5`; `Vertices` | always |
| Arrow from the chosen edition to this one | `Start` from the solver lookup, `End` at the current mix | an edition is selected |
| The current mix | `Point` over the three fields, `Draggable`, `Round: 0` | always |
| "The mix totals N%" banner | | `Audience.MixInvalid` |

Interaction: click anywhere in the triangle to place the mix (`Interaction.Pick`), or drag the point.
The three values are rounded so they still total 100. Click an edition to compare with it, and click
again to clear. The zones and their thresholds are data. The verdict and its explanation come from
solvers, so they are stored with the record and read the same in print:

```
Audience.Shelf  = Audience.MixInvalid ? "Unclassified" :: (Audience.Children >= 60 ? "Picture Books" :: (...))
Audience.Reason = ... CONCAT("Teens are ", Audience.Teen, "% of readers (50% or more).") ...
Audience.CompareChildren = findfirstvaluebyexactmatch("AppData.Audience.PastEditions", "Edition", Audience.CompareEdition, "Children")
```

A point exactly on a zone border goes to the first rule that matches (children, then teen, then adult),
because the solver reads its thresholds in that order. That rule lives in one place, the solver, and
not in the geometry.

## 3. Book displays: one drawing per record set entry

A `RecordSet` group, one entry per display, with create / delete / reorder. Each entry has a name, a
style (round table or endcap) and a featured title, then its **Slots** drawing:

- **Variant per row:** `Variants.Address: "Style"` reads that entry's own style, so each display draws
  its own kind of fixture. The styles and their slot limits are reference data
  (`AppData.Bookstore.DisplayVariants`).
- **Editor per row:** each slot has an input beside the drawing (`Regions.Editor`). A slot over capacity
  (`Max`) fails, and one under its desired fill (`DesiredMin`) is marked as thin, dashed and amber.
- **Row solvers:** `Check = visualizationregions("DisplayDrawing")` and `Result = Check.Result` in
  `RecordSetSolvers` evaluate each entry's own drawing. `Books` sums its slots.
- **Section solvers** count the displays over capacity and the ones looking thin.
- **Print:** the editors become tables, and drawings print at `PrintHeight` so an entry stays together.

Everything in the drawing is relative to its row, so the same configuration works for every entry
(see [Record sets](../../input_providers/017-visualization.md#record-sets)).

## 4. Store floor: a picture with measured parts

Fields: one count per shelf, then books on the floor and shelves over capacity.

**Floor plan**: an `Image` layer (`store-floor.png`, a raster file) with an `SVG` hotspot layer over
it. Its addresses are written relative to `Root: "Floor"` (a shelf's count is `Shelves.FAM`, read from
`Floor.Shelves.FAM`). The hotspot layer has one `data-region` and one `data-label` per shelf. `Regions.Keys` binds each
shelf to its count with `Max` (the capacity) and `DesiredMax` (85% of it), and to its field with
`Input`.

- Regions colour by status: green fine, amber nearly full, red over capacity. Labels read `212 / 240`.
- Clicking a shelf focuses its count field. Focusing a count field outlines its shelf.
- An "over capacity" banner shows from `Floor.HasOverloaded`.
- A screen panel summarizes the regions (`Record.Regions.Summary`). A **print-only** panel lists every
  shelf, its count, its capacity and its status.

## Keeping it readable

Positions in these drawings move with the data, so the example avoids collisions by structure rather
than by nudging pixels:

- **Halos.** Labels over lines and fills carry `pict-viz-halo` (region labels have it by default): a
  stroke in the background colour painted under the glyphs. `--pict-viz-halo` matches the plot
  background, so a label reads as sitting on a small chip of it.
- **A label is darker than its line.** The projection line is a light red or green, and its label is a
  deep one, so the text never blends into the line it labels.
- **Reserved space.** Banners sit in a band above the plot, and the goal handle and its label sit in a
  gutter to the right of it, so neither can land on data.
- **A label's position can be data.** `Campaign.ProjectionLabelLevel` is a solver that moves the
  projection's label above the goal line when the two end close together.
- **Messages go in panels.** The over-capacity warning is a panel above the floor plan, not a box drawn
  over it.
- **Order matters.** The zone outline is drawn under the editions and labels, and the thermometer's bulb
  is drawn after its fill so the liquid flows into it.

## Read-only and print

**Read-only** switches the form to the `Pict-Forms-ReadOnly` template set. The drawings render in
`static` mode: the same picture with no input. **Print** (or the browser's print) hides the handles,
hints and screen-only panels, shows the print-only shelf table, and keeps each drawing on one page.

## What to check by hand

1. Drag the goal handle up to 1500: the goal field reads 1500, the banner reads "348 short", and the
   thermometer rescales.
2. Click near the children corner of the triangle: the fields read about 80 / 10 / 10, the shelf is
   Picture Books, and **Why** explains it.
3. Type 30 / 30 / 30: the "totals 90%" banner shows and the zone outline disappears.
4. Click the **2nd** edition dot: an arrow runs from it to the current mix. Click it again to clear.
5. In **Book displays**, type 15 for the endcap's eye-level slot: its pill turns to Pass and the
   over-capacity count drops to 0. Switch the front window to Endcap: its drawing and its slot inputs
   change, and its old slot values stay in the record.
6. Click the Mystery shelf: its field gets focus and the shelf is outlined. Type 200 and the shelf
   turns from red to green, and the banner goes.
7. Press **Read-only**: nothing in the drawings responds. Press **Editable** to come back.
8. Print preview: no handles, a shelf table under the floor plan, no drawing split across pages.

## Files

- `Visualization-Form-Application.js`: the manifest, reference data (zones, grid, shelves) and the
  editable/read-only switch. No drawing code.
- `html/index.html`: page chrome and the drawings' look (`.bookstore-*` classes).
- `html/store-floor.png`: the floor plan photo the hotspots sit on.
