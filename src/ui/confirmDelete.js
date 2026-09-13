/**
 * Kasowanie jest nieodwracalne — historia cofania nie sięga do magazynu.
 * Natywne okno przeglądarki wystarcza; własny modal nie kupiłby tu niczego.
 */
export const confirmDelete = (what) => window.confirm(`Usunąć ${what}? Tego nie da się cofnąć.`);
