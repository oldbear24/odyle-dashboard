// The skin a browser wears (skins.js): the account's once it chose one (users.skin, from 2.3.0,
// which its sign-in, every renewal and its news bring), else the browser's own choice. The browser
// keeps what it wears (odyle.skin), so public/skin.js puts it on before the next first paint.
import { applySkin, skinKey, skins } from '../skins.js';
import { storage } from './state.js';
import { pb } from './server.js';

export function wearSkin(value) {
  const id = applySkin(document, value);
  storage.setItem(skinKey, id);
  const choice = document.querySelector(`[data-skin-choice="${id}"]`);
  if (choice) choice.checked = true;
  return id;
}
// The account's record changes with a sign-in, a renewal, a sign-in in another tab, and a skin
// chosen here or on another device (keepAccountSkin); one that names a skin puts it on.
export function followAccountSkin() {
  pb.authStore.onChange((_, record) => {
    if (record?.collectionName === 'users' && skins.some(s => s.id === record.skin)) wearSkin(record.skin);
  }, true);
}
export function keepAccountSkin(skin) {
  if (pb.authStore.record) pb.authStore.save(pb.authStore.token, { ...pb.authStore.record, skin });
}
