import { register, reveal } from './draw.mjs';
import { comicWord, connectMotionControl } from './comic.mjs';

const $ = value => document.querySelector(value);
const selection = $('#demo-name');
const names = new Set([...selection.options].map(option => option.value).filter(Boolean));
const button = $('#join');
const status = $('#participation-status');
const dialog = $('#result');
const audio = $('#demo-track');
const storageKey = 'sorteo-secreto:llave-familiar:v1';
const access = new URLSearchParams(location.hash.slice(1)).get('familia');
let identity;
let result;
let soundtrack;

connectMotionControl(dialog);

function save(identityToSave) {
  try { localStorage.setItem(storageKey, JSON.stringify(identityToSave)); }
  catch { /* The participant can still download and restore the backup. */ }
  identity = identityToSave;
}

function download(selector, value, filename) {
  const link = $(selector);
  if (link.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
  link.href = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
  link.download = filename;
}

function validSecret(secret) {
  return secret?.version === 1 && secret.type === 'llave-privada' && names.has(secret.name) &&
    typeof secret.privateKey?.d === 'string' && typeof secret.privateKey?.n === 'string';
}

async function prepare() {
  selection.value = identity.secret.name;
  selection.disabled = true;
  $('#restore').hidden = true;
  download('#registration', identity.card, `inscripcion-${identity.secret.name}.json`);
  download('#backup', identity.secret, `llave-privada-${identity.secret.name}.json`);
  $('#downloads').hidden = false;
  button.disabled = true;
  button.textContent = 'Ver quién me tocó';
  status.textContent = 'Buscando tu resultado…';
  try {
    const response = await fetch('./sorteo.json', { cache: 'no-store' });
    if (response.status === 404) {
      status.textContent = 'El sorteo todavía está pendiente. Envía tu inscripción y vuelve cuando se publique.';
      return;
    }
    if (!response.ok) throw new Error('No se pudo cargar el resultado. Recarga para volver a intentar.');
    result = await reveal(await response.json(), identity.secret);
    status.textContent = 'Tu resultado ya está listo.';
    button.disabled = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

async function loadSoundtrack() {
  if (!/^[A-Za-z0-9_-]{43}$/.test(access ?? '')) return;
  try {
    const raw = Uint8Array.from(atob(access.replace(/-/g, '+').replace(/_/g, '/') + '='), character => character.charCodeAt(0));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const response = await fetch('./familia-cifrada.bin');
    if (!response.ok) return;
    const packet = new Uint8Array(await response.arrayBuffer());
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: packet.slice(0, 12) }, key, packet.slice(12));
    soundtrack = JSON.parse(new TextDecoder().decode(data)).audio;
  } catch { /* The result remains available if the optional soundtrack fails. */ }
}

if (access && /^[A-Za-z0-9_-]{43}$/.test(access)) {
  void loadSoundtrack();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (validSecret(saved?.secret)) identity = saved;
  } catch { /* A backup may be restored below. */ }
  if (identity) void prepare();
} else {
  $('#restore').hidden = true;
  selection.disabled = button.disabled = true;
  status.textContent = 'Abre el enlace familiar completo para participar.';
}

$('#demo-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (result) {
    const image = $('#result-photo');
    image.src = result.photo;
    image.alt = `Foto de ${result.name}`;
    $('#result-name').textContent = result.name;
    $('#result-word').textContent = comicWord(result.name);
    if (soundtrack) {
      audio.hidden = false;
      audio.src = soundtrack;
      void audio.play().catch(() => {});
    }
    dialog.showModal();
    return;
  }
  if (identity || !names.has(selection.value)) return;
  selection.disabled = button.disabled = true;
  $('#restore').hidden = true;
  status.textContent = 'Creando tu llave…';
  try {
    save(await register(selection.value, null));
    await prepare();
  } catch {
    status.textContent = 'No pudimos crear tu llave. Inténtalo de nuevo.';
    $('#restore').hidden = false;
    selection.disabled = button.disabled = false;
  }
});

$('#key-file').addEventListener('change', async event => {
  const file = event.currentTarget.files[0];
  if (identity || selection.disabled || !file) return;
  try {
    if (file.size > 10000) throw new Error();
    const secret = JSON.parse(await file.text());
    if (identity || selection.disabled) return;
    if (!validSecret(secret)) throw new Error();
    const { kty, n, e } = secret.privateKey;
    const publicKey = { kty, n, e, alg: 'RSA-OAEP-256', key_ops: ['wrapKey'], ext: true };
    const card = { version: 1, type: 'inscripcion', name: secret.name, photo: null, publicKey };
    save({ secret, card });
    await prepare();
  } catch { status.textContent = 'Elige el archivo de respaldo de tu llave privada.'; }
});

dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  $('#result-photo').removeAttribute('src');
  $('#result-name').textContent = '';
});
