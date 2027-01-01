// Arena select: cards + live 3D preview (the main canvas shows the selected arena).
import { h, ICONS } from './dom';
import { availableArenas } from '../arenas/registry';
import type { ArenaDef, ArenaId } from '../arenas/types';
import { audio } from '../audio/AudioEngine';

export class ArenaScreen {
  readonly el: HTMLElement;
  private strip: HTMLElement;
  private titleEl: HTMLElement;
  private tagEl: HTMLElement;
  private loadingEl: HTMLElement;
  private playBtn: HTMLButtonElement;
  selected: ArenaId;

  constructor(initial: ArenaId, private onSelect: (id: ArenaId) => Promise<void>, onBack: () => void, onPlay: (id: ArenaId) => void) {
    this.selected = initial;
    this.titleEl = h('h2', {});
    this.tagEl = h('p', {});
    this.strip = h('div', { class: 'arena-strip', role: 'listbox', 'aria-label': 'Arenas' });
    this.loadingEl = h('div', { class: 'panel loading hidden' }, h('div', { class: 'spinner' }), 'Building arena…');
    this.playBtn = h('button', { class: 'btn primary', onClick: () => onPlay(this.selected) }, h('span', { html: ICONS.play, style: { width: '16px', display: 'inline-flex' } }), 'Start game') as HTMLButtonElement;
    this.el = h('div', { class: 'screen arena-screen' },
      h('div', { class: 'arena-head' }, h('div', {}, this.titleEl, this.tagEl)),
      this.loadingEl,
      h('div', { class: 'panel interactive', style: { margin: '0 auto', width: 'min(1180px, 100%)' } },
        this.strip,
        h('div', { class: 'arena-actions' },
          h('button', { class: 'btn', onClick: () => { audio.uiClick(); onBack(); } }, h('span', { html: ICONS.back, style: { width: '16px', display: 'inline-flex' } }), 'Players'),
          this.playBtn,
        ),
      ),
    );
    this.render();
  }

  private render() {
    const arenas = availableArenas();
    this.strip.replaceChildren(...arenas.map((a, i) => h('button', {
      class: `arena-card${a.id === this.selected ? ' sel' : ''}`, role: 'option', 'aria-selected': String(a.id === this.selected),
      style: { background: a.ui.backdrop, color: '#fff', fontFamily: a.ui.font },
      onClick: () => this.choose(a.id),
    }, h('span', { class: 'num' }, String(i + 1).padStart(2, '0')), h('span', { class: 'nm', style: { fontFamily: a.ui.titleFont } }, a.name))));
    const cur = arenas.find((a) => a.id === this.selected) as ArenaDef;
    this.titleEl.textContent = cur.name;
    this.titleEl.style.fontFamily = cur.ui.titleFont;
    this.tagEl.textContent = cur.tagline;
  }

  async choose(id: ArenaId) {
    if (id === this.selected && !this.loadingEl.classList.contains('hidden')) return;
    this.selected = id;
    audio.uiClick();
    this.render();
    this.loadingEl.classList.remove('hidden');
    this.playBtn.disabled = true;
    try { await this.onSelect(id); } finally {
      if (this.selected === id) { this.loadingEl.classList.add('hidden'); this.playBtn.disabled = false; }
    }
  }
}
