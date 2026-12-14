/** Have a form's values stayed as they were? (Field order doesn't matter.) */
export function sameValues<T extends object>(a: T, b: T): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T & string>
  return [...keys].every((k) => JSON.stringify(a[k] ?? '') === JSON.stringify(b[k] ?? ''))
}
