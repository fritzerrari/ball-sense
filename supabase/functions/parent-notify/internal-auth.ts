/** Vergleicht den mitgeschickten Prüfschlüssel zeitkonstant mit dem gespeicherten. */
export function isInternalCall(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!provided || !expected || expected.length < 32) return false;
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
