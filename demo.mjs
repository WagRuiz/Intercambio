import { comicWord, connectMotionControl } from './comic.mjs';

const form = document.querySelector('#demo-form');
const dialog = document.querySelector('#result');
const photo = dialog.querySelector('#result-photo');
const audio = dialog.querySelector('#demo-track');
const status = dialog.querySelector('#demo-status');
const setup = document.querySelector('#setup-status');
const selection = document.querySelector('#demo-name');
const button = form.querySelector('button');
const names = [...selection.options].map(option => option.value).filter(Boolean);
const selectionKey = 'sorteo-secreto:persona-elegida:v1';
let media = window.demoMedia;
let chosen;
try {
  const saved = localStorage.getItem(selectionKey);
  if (names.includes(saved)) chosen = saved;
} catch { /* Some browsers restrict storage for local HTML files. */ }

function updateForm() {
  if (chosen) {
    selection.value = chosen;
    selection.disabled = true;
  }
  button.disabled = !media;
  setup.textContent = chosen ? `Nombre elegido: ${chosen}.` : '';
}

async function loadFamilyMedia() {
  const access = new URLSearchParams(location.hash.slice(1)).get('familia');
  if (!access || !/^[A-Za-z0-9_-]{43}$/.test(access)) {
    setup.textContent = 'Abre el enlace familiar completo para cargar las fotos y el audio.';
    return;
  }
  setup.textContent = 'Cargando las fotos y el audio…';
  try {
    const keyBytes = Uint8Array.from(atob(access.replace(/-/g, '+').replace(/_/g, '/') + '='), char => char.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    const response = await fetch('./familia-cifrada.bin');
    if (!response.ok) throw new Error();
    const packet = new Uint8Array(await response.arrayBuffer());
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12));
    media = JSON.parse(new TextDecoder().decode(plaintext));
    updateForm();
  } catch {
    setup.textContent = 'No se pudieron abrir las fotos y el audio. Revisa que hayas abierto el enlace familiar completo.';
  }
}

connectMotionControl(dialog);
dialog.classList.add('demo-result');
updateForm();
if (!media) void loadFamilyMedia();

form.addEventListener('submit', async event => {
  event.preventDefault();
  const name = chosen ?? selection.value;
  if (!media || !names.includes(name)) return;
  if (!chosen) {
    try { localStorage.setItem(selectionKey, name); }
    catch {
      setup.textContent = 'Abre la prueba en un navegador que permita guardar tu elección.';
      return;
    }
    chosen = name;
  }
  updateForm();
  button.disabled = true;
  status.textContent = '';
  dialog.querySelector('#result-name').textContent = name;
  dialog.querySelector('#result-word').textContent = comicWord(name);
  photo.src = media.photos[name];
  photo.alt = `Foto de ${name}`;
  photo.hidden = false;
  audio.src = media.audio;
  audio.hidden = false;
  try { await audio.play(); }
  catch { status.textContent = 'Toca ▶ en el reproductor para iniciar el audio.'; }
  dialog.showModal();
  button.disabled = false;
});

dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  photo.removeAttribute('src');
});
