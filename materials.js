// Reading a house's materials from photos: what the model is asked. The app
// (web/llm.js) and the eval that measured it (eval/capture/materials.mjs) both
// use this, so what runs is what was tested: a change here needs the eval run
// again. The facts of the house are read too, for the eval; the app uses only
// the materials, which the engine writes in (compiler/src/materials.rs).

const yesNo = ["yes", "no"];
const extRoof = ["none", "flat", "lean-to", "pitched", "hip", "gable", "continue-main"];
const openings = (where) =>
  `${where}: every window and door from left to right as seen from outside, separated by spaces, using only the words window, door, french, bifold, garage; a bay counts as one window; "none" if that wall is seen and has none`;

export const FACTS = {
  form: { values: ["detached", "semi-detached", "end-terrace", "mid-terrace"], about: "how the house joins its neighbours" },
  bungalow: { values: yesNo, about: "whether all the living space is on the ground floor or in the roof" },
  storeys: { values: ["1", "2", "3", "4"], about: "full storeys above ground, not counting rooms in the roof" },
  "rooms-in-roof": { values: yesNo, about: "whether there are rooms in the roof (dormers, rooflights or gable windows at that level)" },
  "roof-form": { values: ["hip", "gable", "half-hip", "flat", "mansard"], about: "the main roof's shape at the house's own free end" },
  ridge: { values: ["side-to-side", "front-to-back"], about: "which way the main roof's ridge runs, as seen from the front" },
  chimneys: { values: ["0", "1", "2", "3", "4"], about: "chimney stacks on this house, a shared one on the party wall included" },
  "chimney-place": { values: ["none", "left", "right", "middle", "both-sides"], about: "where the stack is, facing the front of the house" },
  porch: { values: yesNo, about: "whether an enclosed or open porch stands in front of the front door (a flat canopy alone is no)" },
  bay: { values: ["none", "curved", "angled", "square"], about: "the front bay window's shape" },
  "bay-storeys": { values: ["0", "1", "2", "3"], about: "how many storeys the front bay has" },
  "front-dormer": { values: yesNo, about: "whether the front roof slope has a dormer" },
  "rear-dormer": { values: yesNo, about: "whether the rear roof slope has a dormer" },
  garage: { values: ["none", "left", "right", "detached", "within"], about: "the garage: which side of the house it is attached to, facing the front; detached; or within the house" },
  conservatory: { values: yesNo, about: "whether there is a conservatory" },
  "side-extension": { values: ["none", "left", "right"], about: "an extension at the side that was added to the house, facing the front" },
  "side-extension-storeys": { values: ["0", "1", "2"], about: "its storeys" },
  "side-extension-roof": { values: extRoof, about: "its roof" },
  "rear-extension": { values: yesNo, about: "whether an extension was added at the rear" },
  "rear-extension-storeys": { values: ["0", "1", "2"], about: "its storeys" },
  "rear-extension-roof": { values: extRoof, about: "its roof" },
  "front-door-side": { values: ["left", "right", "middle"], about: "where the front door is on the front, facing it" },
  "front-ground": { openings: true, about: openings("the front, ground floor") },
  "front-first": { openings: true, about: openings("the front, first floor") },
  "rear-ground": { openings: true, about: openings("the rear, ground floor") },
  "rear-first": { openings: true, about: openings("the rear, first floor") },
};

export const FACT_SCHEMA = {
  type: "object",
  description: "Facts about the house itself, from the photos only.",
  properties: Object.fromEntries(
    Object.entries(FACTS).map(([k, f]) => [
      k,
      {
        type: "object",
        description: f.about,
        properties: {
          seen: { type: "boolean", description: "false if no photo shows it clearly enough to say, either way" },
          value: { type: "string", ...(f.values ? { enum: [...f.values, "unknown"] } : { description: "the list, or unknown" }) },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["seen", "value", "confidence"],
      },
    ]),
  ),
  required: Object.keys(FACTS),
};

// The application form's materials (walls, roof, windows, doors, boundaries,
// hard standing) and the other things the drawings and 3D view need.
const ELEMENTS = {
  walls: "the main house's outside walls",
  "extension-walls": "the outside walls of any existing extension",
  "main-roof": "the main roof's covering",
  "extension-roof": "the roof covering of any existing single-storey extension",
  "porch-roof": "the porch roof's covering",
  windows: "most windows' frames",
  "bay-windows": "the bay windows' frames, if they differ from the rest",
  "front-door": "the front door",
  "rear-doors": "the doors to the garden",
  "rainwater-goods": "gutters and downpipes",
  fascias: "fascia boards (the boards along the roof edge that the gutters hang on)",
  soffits: "soffits (the boards under the roof's overhang)",
  chimney: "the chimney stack",
  "gable-detail": "any decoration on a gable (timbering, tile hanging)",
  driveway: "the front driveway or hard standing",
  patio: "the rear patio",
  boundaries: "fences, walls or gates on the boundaries",
};
export const TOOL = {
  name: "record_materials",
  description: "Record each element's material and colour, and the facts of the house, as seen in the photos.",
  input_schema: {
    type: "object",
    properties: { ...Object.fromEntries(
      Object.entries(ELEMENTS).map(([k, d]) => [
        k,
        {
          type: "object",
          description: d,
          properties: {
            seen: { type: "boolean", description: "false if no photo shows it clearly enough to say" },
            material: { type: "string", description: "plain words a planning form uses, e.g. 'white painted render', 'plain clay tiles', 'uPVC'" },
            colour: { type: "string", description: "a plain colour name; where it has two colours, both, saying which is which (e.g. 'black frame, white sashes')" },
            hex: { type: "string", description: "the colour as #rrggbb, as it would look in daylight" },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
            photos: { type: "array", items: { type: "integer" }, description: "which photos show it (1-based)" },
          },
          required: ["seen", "material", "colour", "hex", "confidence"],
        },
      ]),
    ), facts: FACT_SCHEMA },
    required: [...Object.keys(ELEMENTS), "facts"],
  },
};
export const SYSTEM = `You read a house's outside materials and colours from photos, for a UK householder planning application's materials section and for colouring a 3D model of the house.
Describe only what the photos show of this house, not its neighbours. Use the words a planning form uses: render, pebbledash, facing brick, plain clay tiles, concrete interlocking tiles, slate, uPVC, timber, composite, aluminium, block paving. Where an element is not visible or you cannot tell, set seen to false rather than guess. Give colours as they look in daylight, ignoring shadow and dirt. Look closely at window and door frames: an outer frame is often a different colour from the opening sashes or glazing bars, and a planning application must say so. A porch is not an extension. Gutters and downpipes are thin lines along the eaves and down the walls: look for them before saying they are not visible.
Then record the facts of the house itself. First settle where this house ends: one roof often covers a pair or a row, and each house has its own front door. Look for the line between them (a change of paint, brick, window frames or roof covering, a downpipe, a fence or hedge meeting the wall, a shared chimney on the ridge). A house joined to another is never detached. Count only this house's openings, and give left, right and middle within this house alone. Left and right are as you face the front from the street, except in a list of openings, which runs left to right as that wall is seen from outside. What the photos do not show is seen: false, also when the usual answer would be no: a front photo says nothing about the rear.`;

/** The request for one house. photos: [{media_type, data (base64)}]; about: which
 * house they are of, in words. */
export const request = (photos, about) => ({
  model: "claude-haiku-5-5",
  max_tokens: 8000,
  output_config: { effort: "medium" },
  system: SYSTEM,
  tools: [TOOL],
  messages: [{ role: "user", content: [
    ...photos.flatMap((p, i) => [
      { type: "text", text: `Photo ${i + 1}:` },
      { type: "image", source: { type: "base64", media_type: p.media_type, data: p.data } },
    ]),
    { type: "text", text: `Record the materials and facts of this house (${about}).` },
  ] }],
});
