// Whether the platform is open (AAP-66). The flag lives only in memory, so
// the app starts locked every time. Only the right code on the calculator
// sets it; a link such as simplecalc://home does not.
let unlocked = false;

export function isUnlocked(): boolean {
  return unlocked;
}

export function unlock(): void {
  unlocked = true;
}
