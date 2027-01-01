// Start screen: player names, piece materials, clock.
import { h, ICONS } from './dom';
import { MATERIALS, TEAM_COLORS, type MaterialId, materialInfo } from '../render/pieces/materials';
import { pieceIcon } from '../render/thumbnails';
import { KING } from '../core/types';
import { settings, type ClockSetting } from '../app/settings';
import { audio } from '../audio/AudioEngine';

export interface StartResult { names: [string, string]; materials: [MaterialId, MaterialId]; clock: ClockSetting }

export class StartScreen {
  readonly el: HTMLElement;
  private names: [string, string];
  private materials: [MaterialId, MaterialId];
  private clock: ClockSetting;
  private grids: HTMLElement[] = [];
  private warn: HTMLElement;

  constructor(
    private onMaterials: (m: [MaterialId, MaterialId]) => void,
    private onNext: (r: StartResult) => void,
    private onSettings: () => void,
  ) {
    const s = settings.get();
    this.names = [...s.lastNames] as [string, string];
    this.materials = [...s.lastMaterials] as [MaterialId, MaterialId];
    if (this.materials[0] === this.materials[1]) this.materials[1] = this.materials[0] === 'silver' ? 'gold' : 'silver';
    this.clock = s.clock;

    const col = (i: 0 | 1) => {
      const input = h('input', {
        class: 'name-input', value: this.names[i], maxlength: 18, placeholder: i === 0 ? 'Player 1' : 'Player 2',
        'aria-label': `Player ${i + 1} name`, spellcheck: 'false', autocomplete: 'off',
        onInput: (e: Event) => { this.names[i] = (e.target as HTMLInputElement).value; },
        onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') this.submit(); e.stopPropagation(); },
      }) as HTMLInputElement;
      const grid = h('div', { class: 'mat-grid', role: 'radiogroup', 'aria-label': `Player ${i + 1} material` });
      this.grids[i] = grid;
      return h('div', { class: 'player-col' },
        h('h3', {}, h('span', { class: 'team-dot', style: { color: TEAM_COLORS[i] } }), i === 0 ? 'Player 1 · White · moves first' : 'Player 2 · Black'),
        input, grid);
    };

    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Chess clock' });
    const clocks: [ClockSetting, string][] = [[0, 'No clock'], [5, '5 min'], [10, '10 min']];
    const renderSeg = () => {
      seg.replaceChildren(...clocks.map(([v, label]) => h('button', {
        class: this.clock === v ? 'on' : '', role: 'radio', 'aria-checked': String(this.clock === v),
        onClick: () => { this.clock = v; audio.uiClick(); renderSeg(); },
      }, label)));
    };
    renderSeg();

    this.warn = h('div', { class: 'contrast-warn' });
    this.el = h('div', { class: 'screen scrim start-screen' },
      h('div', { class: 'panel start-card interactive' },
        h('div', { class: 'brand' }, h('h1', {}, 'Chess Realms'), h('p', {}, 'Two players · one device · eight worlds')),
        h('div', { class: 'players' }, col(0), col(1)),
        this.warn,
        h('div', { class: 'start-foot' },
          h('div', { class: 'row' }, h('span', { class: 'muted', style: { fontSize: '13px' } }, 'Clock'), seg),
          h('div', { class: 'row' },
            h('button', { class: 'btn icon', title: 'Settings', 'aria-label': 'Settings', html: ICONS.settings, onClick: () => this.onSettings() }),
            h('button', { class: 'btn primary', onClick: () => this.submit() }, 'Choose arena', h('span', { html: ICONS.next, style: { width: '18px', display: 'inline-flex' } })),
          ),
        ),
      ),
    );
    this.renderGrids();
  }

  private renderGrids() {
    for (const i of [0, 1] as const) {
      const other = this.materials[i ^ 1];
      this.grids[i].replaceChildren(...MATERIALS.map((m) => {
        const taken = m.id === other;
        const sel = m.id === this.materials[i];
        return h('button', {
          class: `mat-opt${sel ? ' sel' : ''}${taken ? ' taken' : ''}`, title: taken ? `${m.name} (taken by the other player)` : m.name,
          role: 'radio', 'aria-checked': String(sel), disabled: taken, style: { '--sw': m.swatch },
          onClick: () => {
            if (taken) return;
            this.materials[i] = m.id;
            audio.uiClick();
            this.renderGrids();
            this.onMaterials([...this.materials] as [MaterialId, MaterialId]);
          },
        },
        h('i', { class: 'swatch', style: { background: m.swatch } }),
        h('img', { src: pieceIcon(KING, m.id), alt: '' }),
        h('span', {}, m.name));
      }));
    }
    const [a, b] = this.materials.map(materialInfo);
    this.warn.textContent = a.tone === b.tone
      ? `${a.name} and ${b.name} look alike in some light — team-coloured bases keep the sets apart.`
      : '';
  }

  private submit() {
    const names = this.names.map((n, i) => n.trim() || `Player ${i + 1}`) as [string, string];
    if (names[0] === names[1]) names[1] = `${names[1]} 2`;
    settings.set('lastNames', names);
    settings.set('lastMaterials', this.materials);
    settings.set('clock', this.clock);
    audio.unlock();
    audio.uiClick();
    this.onNext({ names, materials: this.materials, clock: this.clock });
  }
}
