/**
 * Elimina recursivamente propiedades con valor `undefined` en objetos y arreglos
 * para cumplir con la restricción estricta de Firestore `setDoc()`.
 */
export function limpiarUndefinedProfundo<T>(valor: T): T {
  if (Array.isArray(valor)) {
    return valor
      .filter((item) => item !== undefined)
      .map((item) => limpiarUndefinedProfundo(item)) as unknown as T;
  }

  if (valor !== null && typeof valor === 'object' && !(valor instanceof Date)) {
    const limpio: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      if (v !== undefined) {
        limpio[k] = limpiarUndefinedProfundo(v);
      }
    }
    return limpio as T;
  }

  return valor;
}
