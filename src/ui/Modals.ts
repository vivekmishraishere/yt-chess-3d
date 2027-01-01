// Modal dialogs: generic confirm, promotion picker, settings.
import { h, nextFrame } from './dom';
import { pieceIcon } from '../render/thumbnails';
import { BISHOP, KNIGHT, QUEEN, ROOK, type PieceType } from '../core/types';
import type { MaterialId } from '../render/pieces/materials';
import { settings, type QualitySetting } from '../app/settings';
import { audio } from '../audio/AudioEngine';

export class Modals {
  readonly el = h('div', { class: 'modals' });
  private openCount = 0;

  get isOpen() { return this.openCount > 0; }

  private open(content: HTMLElement, onBackdrop?: () => void): () => void {
    const wrap = h('div', { class: 'modal-wrap interactive', role: 'dialog', 'aria-modal': 'true' }, content);
    if (onBackdrop) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) onBackdrop(); });
    this.el.append(wrap);
    this.openCount++;
    nextFrame(() => wrap.classList.add('show'));
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      this.openCount--;
      wrap.classList.remove('show');
      setTimeout(() => wrap.remove(), 260);
    };
  }

  confirm(title: string, text: string, ok: string, cancel = 'Cancel', danger = false): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (v: boolean) => { close(); audio.uiClick(); resolve(v); };
      const okBtn = h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onClick: () => done(true) }, ok);
      const content = h('div', { class: 'panel modal' }, h('h3', {}, title), h('p', {}, text),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => done(false) }, cancel), okBtn));
      const close = this.open(content, () => done(false));
      this.escape = () => done(false);
      setTimeout(() => okBtn.focus(), 50);
    });
  }

  promotion(material: MaterialId, name: string): Promise<PieceType | null> {
    return new Promise((resolve) => {
      const done = (v: PieceType | null) => { close(); resolve(v); };
      const opts: [PieceType, string][] = [[QUEEN, 'Queen'], [ROOK, 'Rook'], [BISHOP, 'Bishop'], [KNIGHT, 'Knight']];
      const content = h('div', { class: 'panel modal' },
        h('h3', {}, 'Promote your pawn'), h('p', {}, `${name}, choose a piece.`),
        h('div', { class: 'promo-grid' }, ...opts.map(([t, label], i) => h('button', {
          class: 'promo-opt', 'aria-label': label, onClick: () => done(t), autofocus: i === 0,
        }, h('img', { src: pieceIcon(t, material), alt: '' }), h('span', {}, label)))),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onClick: () => done(null) }, 'Cancel')));
      const close = this.open(content, () => done(null));
      this.escape = () => done(null);
    });
  }

  settings(onChange: () => void, inGame: boolean, onMenu?: () => void): void {
    const s = settings.get();
    const toggle = (key: 'autoRotate' | 'cinematics' | 'showLegalMoves' | 'muted' | 'showFps', label: string, hint: string) => {
      const input = h('input', { type: 'checkbox', checked: s[key], 'aria-label': label, onChange: (e: Event) => { settings.set(key, (e.target as HTMLInputElement).checked); onChange(); } });
      return h('div', { class: 'set-row' }, h('label', {}, label, h('small', {}, hint)), h('label', { class: 'switch' }, input, h('span', {})));
    };
    const range = (key: 'masterVolume' | 'ambientVolume', label: string) => h('div', { class: 'set-row' }, h('label', {}, label),
      h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: s[key], 'aria-label': label,
        onInput: (e: Event) => { settings.set(key, Number((e.target as HTMLInputElement).value)); onChange(); } }));
    const quality = h('select', { 'aria-label': 'Graphics quality', onChange: (e: Event) => { settings.set('quality', (e.target as HTMLSelectElement).value as QualitySetting); onChange(); } },
      ...(['auto', 'high', 'medium', 'low'] as const).map((q) => h('option', { value: q, selected: s.quality === q }, q[0].toUpperCase() + q.slice(1))));
    const content = h('div', { class: 'panel modal', style: { width: 'min(480px, 100%)' } },
      h('h3', {}, 'Settings'),
      range('masterVolume', 'Master volume'),
      range('ambientVolume', 'Ambient volume'),
      toggle('muted', 'Mute', 'Silence all sound'),
      toggle('cinematics', 'Capture cinematics', 'Slow-motion leaps and shattering pieces'),
      toggle('autoRotate', 'Auto-rotate camera', 'Swing to the side of the player to move'),
      toggle('showLegalMoves', 'Show legal moves', 'Dots and rings on reachable squares'),
      toggle('showFps', 'Show FPS', 'Performance overlay'),
      h('div', { class: 'set-row' }, h('label', {}, 'Graphics quality', h('small', {}, 'Auto picks a tier for your device')), quality),
      h('p', { class: 'muted', style: { fontSize: '12px', margin: '12px 0 0' } }, 'Keys: Space skip cinematic · Ctrl/⌘+Z undo · T top-down · R auto-rotate · M mute · Esc cancel'),
      h('div', { class: 'btns' },
        inGame && onMenu ? h('button', { class: 'btn danger', onClick: () => { close(); onMenu(); } }, 'Quit to menu') : null,
        h('button', { class: 'btn primary', onClick: () => close() }, 'Done')));
    const close = this.open(content, () => close());
    this.escape = () => close();
  }

  /** Esc handler for the top-most modal. */
  escape: (() => void) | null = null;
}
