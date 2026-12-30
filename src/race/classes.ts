// Which classes play which part in a two-class endurance race. The rules for traffic, blue flags
// and class battles ask here, so LMP1 with GTE races by the same rules as LMP900 with GT1.
export const isGtClass = (classId: string) => classId === 'gt1' || classId === 'gte';
export const isPrototypeClass = (classId: string) => classId === 'lmp900' || classId === 'lmp1';
