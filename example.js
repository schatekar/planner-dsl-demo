// What the engine adds to the 3D scene only to show how the house would look lived in:
// furniture, paving and planting. Never part of the design, so it can be hidden.
// The street stays: it is where the ground is.
const EXAMPLE = /^(furniture-.+|paving|beds|shrubs)$/;
export const isExample = (name) => EXAMPLE.test(name);
export const dressed = (meshes, on) => (on ? meshes : meshes.filter((m) => !isExample(m.name)));
