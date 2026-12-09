// Extra actor types for this folder's scenes. With the CLI:
//   tallao-stage render examples/custom-actor/counter.json --actors examples/custom-actor/actors.js
// In Svelte: <Player {scene} actors={{ counter: Counter }} />
import Counter from "./Counter.svelte";

export default { counter: Counter };
