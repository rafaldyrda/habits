import { setup, base } from './harness.mjs';
const fx = base(); fx.profiles = [{ id: 'me', display_name: 'Raf', share_progress: false, avatar_path: null }];
const t = await setup(fx, { group_progress: [], group_streaks: [] });
let drawn; let revoked = 0;
globalThis.URL.createObjectURL = () => 'blob:x'; globalThis.URL.revokeObjectURL = () => { revoked++; };
globalThis.Image = class { set src(v) { this.naturalWidth = 1200; this.naturalHeight = 600; setTimeout(() => this.onload(), 0); } };
t.w.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: (...a) => { drawn = a.slice(1).map((n) => Math.round(n * 100) / 100); } });
t.w.HTMLCanvasElement.prototype.toBlob = function (cb, type) { cb(new t.w.Blob(['x'], { type })); };
const pick = async () => { await t.tab(4); const input = t.app.querySelector('input[type=file]'); Object.defineProperty(input, 'files', { value: [{ name: 'me.png' }], configurable: true }); input.dispatchEvent(new t.w.Event('change', { bubbles: true })); await t.tick(80); return t.doc.querySelector('dialog'); };
const key = (el, k) => el.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const pos = (d) => { const i = d.querySelector('.cropper img'); return [i.style.left, i.style.top, i.style.width, i.style.height].join(' '); };
// 1) default: centred square of a 1200x600 picture, window 300px -> scale 0.5
let dlg = await pick();
console.log('DIALOG:', t.text(dlg), '| start:', pos(dlg));
[...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Use this photo').click(); await t.tick(200);
console.log('default crop:', JSON.stringify(drawn), '(expect 300,0,600,600 -> 320)');
// 2) pan fully right with the keyboard, then crop -> right-hand square
dlg = await pick(); for (let i = 0; i < 20; i++) key(dlg.querySelector('.cropper'), 'ArrowRight');
console.log('after panning right:', pos(dlg));
[...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Use this photo').click(); await t.tick(200);
console.log('right crop:', JSON.stringify(drawn), '(expect 600,0,600,600)');
// 3) zoom 2x about the centre, pan cannot leave the picture
dlg = await pick(); const z = dlg.querySelector('.zoom'); z.value = '2'; z.dispatchEvent(new t.w.Event('input', { bubbles: true }));
console.log('after 2x zoom:', pos(dlg));
for (let i = 0; i < 40; i++) { key(dlg.querySelector('.cropper'), 'ArrowLeft'); key(dlg.querySelector('.cropper'), 'ArrowUp'); }
console.log('pan clamped at top-left:', pos(dlg));
[...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Use this photo').click(); await t.tick(200);
console.log('zoomed top-left crop:', JSON.stringify(drawn), '(expect 0,0,300,300)');
// 4) cancel uploads nothing
const before = t.calls.filter((c) => c[0] === 'upload').length;
dlg = await pick(); [...dlg.querySelectorAll('button')].find((b) => b.textContent === 'Cancel').click(); await t.tick(150);
console.log('uploads:', before, '-> after cancel:', t.calls.filter((c) => c[0] === 'upload').length, '| object URLs released:', revoked, 'of 4');
console.log('ERRORS:', t.errors.length ? t.errors : 'none');
