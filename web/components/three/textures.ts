/* Shared by the intro scene and the snack builder. */

/* Deterministic random so server/client and re-renders agree. */
export function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}
