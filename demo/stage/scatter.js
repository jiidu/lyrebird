/** A repeatable pseudo-random number in [0, 1) for a whole number: the same place always looks the same. */
export function scatter(index) {
  const value = Math.sin(index * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}
