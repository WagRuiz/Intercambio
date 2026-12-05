const words = new Map([
  ['gilberth', '¡CRAC!'], ['juani', '¡PLAF!'], ['osva', '¡BOOM!'],
  ['paz', '¡ZAP!'], ['jefry', '¡CATAPLÚN!'], ['raque', '¡CLANG!'],
  ['wag', '¡ZAS!'], ['key', '¡FWOOSH!'], ['matteo', '¡KAPOW!'],
]);

export function comicWord(name) {
  return words.get(name.trim().toLocaleLowerCase('es')) ?? '¡BAM!';
}

export function connectMotionControl(dialog) {
  const control = dialog.querySelector('.motion-control');
  control.addEventListener('click', () => {
    const paused = dialog.classList.toggle('motion-paused');
    control.textContent = paused ? 'Reanudar rótulo' : 'Pausar rótulo';
  });
}
