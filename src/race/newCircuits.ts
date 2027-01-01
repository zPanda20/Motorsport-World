/** Circuits from Parc Fermé's newest revision (`parc-ferme-circuits` in content/sources.json): their scenery and their barriers come from there. */
const NEW = ['shuto-c1', 'lava-coast', 'pedras-negras', 'chongqing'];
export const isNewCircuit = (id: string) => NEW.includes(id);
