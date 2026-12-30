/**
 * Un parcours du baccalauréat, toutes sections (`concours-bac-math`, `concours-bac-info`…).
 * Module à part, sans dépendance : le Hall le lit pour décider de charger la carte des
 * examens, et ne doit rien tirer d'autre de cette feature dans son chunk.
 */
export function isBacParcours(parcoursId: string | null | undefined): boolean {
  return parcoursId === "concours-bac" || (parcoursId?.startsWith("concours-bac-") ?? false);
}
