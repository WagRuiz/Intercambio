const rsa = { name: 'RSA-OAEP', hash: 'SHA-256' };
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const envelopeSize = 256 * 1024;

export const normalize = name => name.trim().normalize('NFKC').replace(/\s+/g, ' ').toLocaleLowerCase('es');

function encode(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export function validPhoto(photo) {
  return typeof photo === 'string' && photo.length < 250000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo);
}

async function keyId({ n, e }) {
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`${n}.${e}`))));
}

export async function register(name, photo) {
  const keys = await crypto.subtle.generateKey({
    ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ['wrapKey', 'unwrapKey']);
  const publicKey = await crypto.subtle.exportKey('jwk', keys.publicKey);
  const privateKey = await crypto.subtle.exportKey('jwk', keys.privateKey);
  return {
    card: { version: 1, type: 'inscripcion', name, photo, publicKey },
    secret: { version: 1, type: 'llave-privada', name, privateKey },
  };
}

export async function validateCard(card) {
  if (card?.version !== 1 || card.type !== 'inscripcion' || typeof card.name !== 'string' ||
      !normalize(card.name) || card.name.length > 80 || !validPhoto(card.photo) || card.publicKey?.d) {
    throw new Error('Uno de los archivos no es una inscripción válida.');
  }
  return {
    ...card,
    id: await keyId(card.publicKey),
    key: await crypto.subtle.importKey('jwk', card.publicKey, rsa, false, ['wrapKey']),
  };
}

function shuffle(items) {
  const value = new Uint32Array(1);
  for (let index = items.length - 1; index > 0; index--) {
    const range = index + 1;
    const limit = Math.floor(2 ** 32 / range) * range;
    do { crypto.getRandomValues(value); } while (value[0] >= limit);
    const swap = value[0] % range;
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

export function assign(ids, pairs) {
  const excluded = new Map(ids.map(id => [id, new Set([id])]));
  for (const [first, second] of pairs) {
    if (!excluded.has(first) || !excluded.has(second) || first === second) {
      throw new Error('Elige dos personas distintas en cada pareja.');
    }
    excluded.get(first).add(second);
    excluded.get(second).add(first);
  }
  const candidates = new Map(ids.map(id => [id, shuffle(ids.filter(other => !excluded.get(id).has(other)))]));
  const giverFor = new Map();
  function match(giver, seen) {
    for (const recipient of candidates.get(giver)) {
      if (seen.has(recipient)) continue;
      seen.add(recipient);
      if (!giverFor.has(recipient) || match(giverFor.get(recipient), seen)) {
        giverFor.set(recipient, giver);
        return true;
      }
    }
    return false;
  }
  for (const giver of shuffle([...ids])) {
    if (!match(giver, new Set())) throw new Error('Con estas parejas no hay un sorteo posible. Revisa las exclusiones o agrega participantes.');
  }
  return new Map([...giverFor].map(([recipient, giver]) => [giver, recipient]));
}

export async function draw(cards, pairs) {
  const people = new Map(cards.map(card => [card.id, card]));
  const assignments = assign([...people.keys()], pairs);
  const results = {};
  for (const [giver, recipient] of assignments) {
    const { name, photo } = people.get(recipient);
    const bytes = encoder.encode(JSON.stringify({ name, photo }));
    // Equal-size envelopes prevent photo size from identifying a recipient.
    const payload = new Uint8Array(envelopeSize);
    payload.set(bytes);
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const wrapped = await crypto.subtle.wrapKey('raw', key, people.get(giver).key, rsa);
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
    results[giver] = { key: encode(new Uint8Array(wrapped)), iv: encode(iv), data: encode(new Uint8Array(ciphertext)) };
  }
  return { version: 1, results };
}

export async function reveal(drawFile, secret) {
  if (drawFile?.version !== 1 || !drawFile.results) throw new Error('El archivo del sorteo no es válido.');
  try {
    const envelope = drawFile.results[await keyId(secret.privateKey)];
    const privateKey = await crypto.subtle.importKey('jwk', secret.privateKey, rsa, false, ['unwrapKey']);
    const key = await crypto.subtle.unwrapKey('raw', decode(envelope.key), privateKey, rsa, 'AES-GCM', false, ['decrypt']);
    const payload = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv) }, key, decode(envelope.data));
    const result = JSON.parse(decoder.decode(payload).replace(/\0+$/, ''));
    if (typeof result.name !== 'string' || !validPhoto(result.photo)) throw new Error();
    return result;
  } catch {
    throw new Error('Esta llave no abre un resultado. Usa la llave de la inscripción que enviaste.');
  }
}
