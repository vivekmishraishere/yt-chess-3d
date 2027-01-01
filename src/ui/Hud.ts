// In-game HUD: player cards (name, clock, captured tray), turn indicator, move list, actions, toasts.
import { h, ICONS } from './dom';
import type { Match } from '../app/Match';
import { ChessClock, PIECE_NAME, type PieceType } from '../core';
import { TEAM_COLORS } from '../render/pieces/materials';
import { pieceIcon } from '../render/thumbnails';
import { settings } from '../app/settings';
import { KING } from '../core/types';

export interface HudActions {
  undo(): void;
  draw(): void;
  resign(): void;
  rotate(): void;
  topDown(): void;
  settings(): void;
  mute(): void;
}

export class Hud {
  readonly el: HTMLElement;
  private cards: HTMLElement[] = [];
  private clocks: HTMLElement[] = [];
  private trays: HTMLElement[] = [];
  private names: HTMLElement[] = [];
  private avatars: HTMLElement[] = [];
  private turn: HTMLElement;
  private moves: HTMLElement;
  private movesPanel: HTMLElement;
  private toasts: HTMLElement;
  private fps: HTMLElement;
  private btn: Record<string, HTMLButtonElement> = {};
  private match: Match | null = null;
  private lastMoveCount = -1;

  constructor(a: HudActions) {
    for (const i of [0, 1] as const) {
      this.names[i] = h('div', { class: 'nm' });
      this.clocks[i] = h('div', { class: 'clock hidden' });
      this.trays[i] = h('div', { class: 'tray', 'aria-label': 'Captured pieces' });
      this.avatars[i] = h('div', { class: 'avatar' });
      this.cards[i] = h('div', { class: `panel pcard p${i + 1}`, style: { '--team': TEAM_COLORS[i] } as unknown as Record<string, string> },
        h('div', { class: 'top' }, this.avatars[i],
          h('div', { class: 'who' }, this.names[i], h('div', { class: 'sub' }, h('span', { class: 'team-dot', style: { color: TEAM_COLORS[i], width: '8px', height: '8px' } }), i === 0 ? 'White' : 'Black')),
          this.clocks[i]),
        this.trays[i]);
      this.cards[i].style.setProperty('--team', TEAM_COLORS[i]);
    }
    this.turn = h('div', { class: 'panel turn-pill', role: 'status', 'aria-live': 'polite' });
    this.moves = h('div', { class: 'moves' });
    this.movesPanel = h('div', { class: 'panel moves-panel interactive' }, h('h4', {}, 'Moves', h('span', { class: 'muted', style: { letterSpacing: '0' } }, '')), this.moves);
    this.toasts = h('div', { class: 'toasts' });
    this.fps = h('div', { class: 'panel fps hidden' });

    const mk = (key: string, icon: string, label: string, fn: () => void, extra = '') => {
      const b = h('button', { class: `btn ${extra}`, title: label, 'aria-label': label, onClick: fn },
        h('span', { html: icon, style: { width: '18px', height: '18px', display: 'inline-flex' } }),
        label && !extra.includes('icon') ? h('span', { class: 'lbl' }, label) : null) as HTMLButtonElement;
      this.btn[key] = b;
      return b;
    };
    const actions = h('div', { class: 'panel actions interactive' },
      mk('undo', ICONS.undo, 'Undo', a.undo),
      mk('draw', ICONS.draw, 'Offer draw', a.draw),
      mk('resign', ICONS.flag, 'Resign', a.resign, 'danger'),
      h('span', { class: 'sep' }),
      mk('moves', ICONS.list, 'Moves', () => this.movesPanel.classList.toggle('open'), 'icon mobile-only'),
      mk('rotate', ICONS.rotate, 'Auto-rotate camera', a.rotate, 'icon'),
      mk('topdown', ICONS.topdown, 'Top-down 2D view', a.topDown, 'icon'),
      mk('mute', ICONS.sound, 'Mute', a.mute, 'icon'),
      mk('settings', ICONS.settings, 'Settings', a.settings, 'icon'),
    );
    this.el = h('div', { class: 'hud' }, this.cards[0], this.cards[1], this.turn, this.movesPanel, actions, this.toasts, this.fps);
  }

  bind(match: Match) {
    this.match = match;
    this.lastMoveCount = -1;
    for (const i of [0, 1] as const) {
      this.names[i].textContent = match.players[i].name;
      this.avatars[i].replaceChildren(h('img', { src: pieceIcon(KING, match.players[i].material), alt: '' }));
      this.clocks[i].classList.toggle('hidden', !match.clock);
    }
    match.events.on('update', () => this.refresh());
    match.events.on('clock', () => this.refreshClocks());
    match.events.on('toast', (t) => this.toast(t.text, t.kind));
    this.refresh();
  }

  setToggles(o: { rotate: boolean; topDown: boolean; muted: boolean; showFps: boolean }) {
    this.btn.rotate.classList.toggle('active', o.rotate);
    this.btn.topdown.classList.toggle('active', o.topDown);
    this.btn.mute.querySelector('span')!.innerHTML = o.muted ? ICONS.mute : ICONS.sound;
    this.btn.mute.classList.toggle('active', o.muted);
    this.fps.classList.toggle('hidden', !o.showFps);
  }

  setFps(text: string) { this.fps.textContent = text; }

  refresh() {
    const m = this.match;
    if (!m) return;
    const g = m.game;
    const turn = g.turn;
    for (const i of [0, 1] as const) this.cards[i].classList.toggle('active', !g.isOver && turn === i);
    const check = !g.isOver && g.inCheck();
    this.turn.classList.toggle('check', check);
    if (g.isOver) {
      this.turn.replaceChildren('Game over');
    } else {
      this.turn.replaceChildren(
        h('span', { class: 'team-dot', style: { color: TEAM_COLORS[turn] } }),
        `${m.players[turn].name} to move`,
        check ? h('span', { style: { color: '#ff6b6b' } }, ' · Check!') : '',
      );
    }
    // Captured trays
    const cap = m.captured();
    for (const i of [0, 1] as const) {
      const opp = m.players[i ^ 1].material;
      const imgs = cap.byColor[i].map((t: PieceType) => h('img', { src: pieceIcon(t, opp), alt: PIECE_NAME[t], title: PIECE_NAME[t] }));
      const adv = i === 0 ? cap.balance : -cap.balance;
      this.trays[i].replaceChildren(...imgs, adv > 0 ? h('span', { class: 'adv' }, `+${adv}`) : '');
    }
    // Move list
    if (g.history.length !== this.lastMoveCount) {
      this.lastMoveCount = g.history.length;
      const rows: HTMLElement[] = [];
      for (let i = 0; i < g.history.length; i += 2) {
        const w = g.history[i], b = g.history[i + 1];
        const last = g.history.length - 1;
        rows.push(h('div', { class: 'mrow' },
          h('span', { class: 'n' }, `${i / 2 + 1}.`),
          h('span', { class: `m${i === last ? ' last' : ''}` }, w.san),
          h('span', { class: `m${i + 1 === last ? ' last' : ''}` }, b ? b.san : '')));
      }
      this.moves.replaceChildren(...rows);
      this.moves.scrollTop = this.moves.scrollHeight;
    }
    this.btn.undo.disabled = !m.canUndo();
    this.btn.draw.disabled = g.isOver;
    this.btn.resign.disabled = g.isOver;
    this.refreshClocks();
  }

  refreshClocks() {
    const c = this.match?.clock;
    if (!c) return;
    for (const i of [0, 1] as const) {
      this.clocks[i].textContent = ChessClock.format(c.remaining[i]);
      this.clocks[i].classList.toggle('low', c.remaining[i] < 20_000 && c.active === i);
    }
  }

  toast(text: string, kind: 'check' | 'info' | 'warn' = 'info', ms = 2400) {
    const t = h('div', { class: `panel toast ${kind}` }, text);
    this.toasts.append(t);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, ms);
  }

  show(on: boolean) {
    this.el.classList.toggle('show', on);
    if (!on) this.movesPanel.classList.remove('open');
    this.setToggles({ rotate: settings.get().autoRotate, topDown: false, muted: settings.get().muted, showFps: settings.get().showFps });
  }
}
