/** How far a model is turned for its picture and its paper figure, in radians: a little to the left, or more where that hides what it's known by. */
const TURN: Record<string, number> = {
  'the-god-of-the-lake': -1.05, // its horn points straight ahead
  'rootless-wanderer': 0.6, // a fighting stance, best from the side
  nix: 0.3, // or the knives hide the face
  '23-liminal-blossom': 0.35, // or her hand does
};
export const turn = (key: string) => TURN[key] ?? -0.35;
