// Top-level flow: Start → Arena select → Game (+cinematics) → Game over (+Best Moments) → Rematch.
import { World } from './World';
import { Match, type Player } from './Match';
import { settings } from './settings';
import { PROFILES, detectTier, type Tier } from './quality';
import { ticker } from '../anim/Ticker';
import { Director } from '../cinematic/Director';
import { ReplayReel } from '../cinematic/ReplayReel';
import { audio } from '../audio/AudioEngine';
import { getArena } from '../arenas/registry';
import type { ArenaDef, ArenaId } from '../arenas/types';
import { StartScreen } from '../ui/StartScreen';
import { ArenaScreen } from '../ui/ArenaScreen';
import { Hud } from '../ui/Hud';
import { Modals } from '../ui/Modals';
import { h, ICONS, nextFrame } from '../ui/dom';
import { Position, RESULT_TEXT, selectBestMoments, type GameResult } from '../core';
import type { MaterialId } from '../render/pieces/materials';
import { TEAM_COLORS } from '../render/pieces/materials';
import { Picker } from '../render/Picker';

type Screen = 'start' | 'arena' | 'game' | 'over';

export class App {
  readonly world: World;
  readonly director: Director;
  readonly reel: ReplayReel;
  private ui: HTMLElement;
  private root: HTMLElement;
  private start!: StartScreen;
  private arenaScreen!: ArenaScreen;
  private hud: Hud;
  private modals = new Modals();
  private cineLayer: HTMLElement;
  private caption: HTMLElement;
  private overLayer: HTMLElement;
  match: Match | null = null;
  private players: [Player, Player];
  private arenaId: ArenaId;
  private screen: Screen = 'start';
  private tier: Tier;
  private topDown = false;
  private lowFpsTime = 0;
  picker!: Picker;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.ui = ui;
    this.root = document.getElementById('app')!;
    const s = settings.get();
    this.tier = s.quality === 'auto' ? detectTier() : s.quality;
    this.players = [
      { name: s.lastNames[0], material: s.lastMaterials[0] },
      { name: s.lastNames[1], material: s.lastMaterials[1] === s.lastMaterials[0] ? 'silver' : s.lastMaterials[1] },
    ];
    this.arenaId = s.lastArena;
    this.world = new World(canvas, PROFILES[this.tier], [this.players[0].material, this.players[1].material]);
    this.director = new Director(this.world, {
      letterbox: (on) => {
        this.root.classList.toggle('cine', on);
        if (on) this.world.stage.setViewShift(0); else this.updateViewShift();
      },
    });
    this.reel = new ReplayReel(this.world, this.director);

    this.cineLayer = h('div', { class: 'cine-layer' },
      h('div', { class: 'letterbox top' }), h('div', { class: 'letterbox bottom' }),
      h('div', { class: 'skip-hint' }, h('span', { class: 'kbd' }, 'Space'), 'or click to skip'));
    this.caption = h('div', { class: 'caption hidden' });
    this.overLayer = h('div', { class: 'over-layer' });
    this.hud = new Hud({
      undo: () => this.match?.undo(),
      draw: () => void this.offerDraw(),
      resign: () => void this.resign(),
      rotate: () => this.toggleRotate(),
      topDown: () => this.toggleTopDown(),
      settings: () => this.openSettings(),
      mute: () => { settings.set('muted', !settings.get().muted); this.applySettings(); },
    });
    ui.append(this.hud.el, this.cineLayer, this.caption, this.overLayer, this.modals.el);

    this.applySettings();
    settings.subscribe(() => this.applySettings());
    this.bindInput(canvas);
    ticker.add((_dt, _t, realDt) => this.watchPerformance(realDt));
    ticker.start();
  }

  async boot() {
    this.applyTheme(getArena(this.arenaId));
    await this.world.loadArena(this.arenaId);
    this.world.pieces.sync(new Position());
    this.world.idleOrbit = true;
    this.world.rig.setSpherical(15, 1.0, 0.6);
    audio.setArena(this.arenaId);
    this.showStart();
    document.getElementById('boot')?.remove();
  }

  // ---------------------------------------------------------------- screens
  private clearScreens() {
    for (const el of this.ui.querySelectorAll('.screen')) {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 450);
    }
  }

  /** Centre the board in the space left of the move list on wide screens. */
  private updateViewShift() {
    const wide = window.innerWidth > 900 && (this.screen === 'game');
    this.world.stage.setViewShift(wide ? 142 : 0);
  }

  private showStart() {
    this.screen = 'start';
    this.world.stage.setViewShift(0);
    this.clearScreens();
    this.hud.show(false);
    this.overLayer.replaceChildren();
    this.world.idleOrbit = true;
    this.start = new StartScreen(
      (m) => this.setMaterials(m),
      (r) => {
        this.players = [{ name: r.names[0], material: r.materials[0] }, { name: r.names[1], material: r.materials[1] }];
        this.showArena();
      },
      () => this.openSettings(),
    );
    this.ui.append(this.start.el);
    nextFrame(() => this.start.el.classList.add('show'));
    this.setMaterials([this.players[0].material, this.players[1].material]);
  }

  private setMaterials(m: [MaterialId, MaterialId]) {
    this.players[0].material = m[0];
    this.players[1].material = m[1];
    this.world.setMaterials(m);
  }

  private showArena() {
    this.screen = 'arena';
    this.world.stage.setViewShift(0);
    this.clearScreens();
    this.world.idleOrbit = true;
    this.arenaScreen = new ArenaScreen(
      this.arenaId,
      (id) => this.selectArena(id),
      () => this.showStart(),
      (id) => void this.startGame(id),
    );
    this.ui.append(this.arenaScreen.el);
    nextFrame(() => this.arenaScreen.el.classList.add('show'));
  }

  private async selectArena(id: ArenaId) {
    this.arenaId = id;
    settings.set('lastArena', id);
    const def = getArena(id);
    this.applyTheme(def);
    await this.world.loadArena(id);
    if (this.arenaId === id) audio.setArena(id);
  }

  private applyTheme(def: ArenaDef) {
    const r = document.documentElement.style;
    const u = def.ui;
    r.setProperty('--accent', u.accent);
    r.setProperty('--accent2', u.accent2);
    r.setProperty('--panel', u.panel);
    r.setProperty('--panel-border', u.panelBorder);
    r.setProperty('--text', u.text);
    r.setProperty('--muted', u.muted);
    r.setProperty('--font', u.font);
    r.setProperty('--title-font', u.titleFont);
    r.setProperty('--p1', TEAM_COLORS[0]);
    r.setProperty('--p2', TEAM_COLORS[1]);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', u.accent2);
  }

  // ------------------------------------------------------------------- game
  async startGame(id: ArenaId = this.arenaId, fen?: string) {
    audio.unlock();
    if (this.arenaId !== id || this.world.arena?.id !== id) await this.selectArena(id);
    this.clearScreens();
    this.overLayer.replaceChildren();
    this.match?.dispose();
    this.world.idleOrbit = false;
    this.topDown = false;
    this.world.rig.controls.enableRotate = true;
    this.world.rig.topDown = false;
    const m = new Match(this.players, settings.get().clock, this.world, this.director, fen);
    this.match = m;
    m.pickPromotion = (color) => this.modals.promotion(this.players[color].material, this.players[color].name);
    m.events.on('gameOver', (r) => void this.gameOver(r));
    this.hud.bind(m);
    this.screen = 'game';
    this.hud.show(true);
    this.updateViewShift();
    this.hud.setToggles({ rotate: settings.get().autoRotate, topDown: false, muted: settings.get().muted, showFps: settings.get().showFps });
    // Ease the camera to the default view from the side to move.
    await this.world.rig.reset(m.turn, 1.4);
    m.start();
  }

  private async offerDraw() {
    const m = this.match;
    if (!m || m.over || this.director.running) return;
    const offerer = m.players[m.turn].name, other = m.players[m.turn ^ 1].name;
    const ok = await this.modals.confirm('Draw offered', `${offerer} offers a draw. ${other}, do you accept?`, 'Accept draw', 'Decline');
    if (ok) m.agreeDraw();
    else this.hud.toast(`${other} declined the draw`);
  }

  private async resign() {
    const m = this.match;
    if (!m || m.over || this.director.running) return;
    const who = m.players[m.turn].name;
    const ok = await this.modals.confirm('Resign?', `${who}, are you sure you want to resign this game?`, 'Resign', 'Keep playing', true);
    if (ok) m.resign(m.turn);
  }

  private async gameOver(r: GameResult) {
    const m = this.match;
    if (!m) return;
    this.screen = 'over';
    const winner = r.winner === null ? null : m.players[r.winner].name;
    const title = winner ? `${winner} wins` : 'Draw';
    const sub = winner
      ? `${RESULT_TEXT[r.reason]}${r.reason === 'checkmate' ? ` · ${Math.ceil(m.game.history.length / 2)} moves` : ''}`
      : RESULT_TEXT[r.reason];
    await new Promise((res) => setTimeout(res, 600));
    this.hud.show(false);
    this.world.stage.setViewShift(0);
    const banner = h('div', { class: 'banner' },
      h('div', { class: 'crown' }, winner ? 'Victory' : 'Game drawn'),
      h('h2', { style: winner ? { color: TEAM_COLORS[r.winner!] } : {} }, title),
      h('p', {}, sub));
    this.overLayer.replaceChildren(banner);
    if (winner && r.reason === 'checkmate') audio.victory();
    // Best Moments reel (top 3–5 moments through the cinematic system).
    const moments = selectBestMoments(m.game.history);
    if (moments.length) {
      await new Promise((res) => setTimeout(res, 2400));
      if (this.match !== m) return;
      banner.classList.add('hidden');
      const skipAll = h('button', { class: 'btn interactive', style: { position: 'absolute', top: 'calc(10vh + 14px)', right: '18px', zIndex: '8' }, onClick: () => this.reel.stop() },
        h('span', { html: ICONS.skip, style: { width: '16px', display: 'inline-flex' } }), 'Skip reel');
      this.overLayer.append(skipAll);
      this.root.classList.add('cine');
      await this.reel.play(moments, [m.players[0].name, m.players[1].name], {
        caption: (text, i, total) => {
          if (!text) { this.caption.classList.add('hidden'); return; }
          this.caption.classList.remove('hidden');
          this.caption.replaceChildren(h('div', { class: 'cmeta' }, `Best moments · ${i + 1} / ${total}`), h('div', { class: 'ctitle' }, text));
        },
      });
      this.root.classList.remove('cine');
      skipAll.remove();
      if (this.match !== m) return;
      // Restore the final position.
      this.world.pieces.sync(m.game.pos);
      const last = m.game.history.at(-1);
      if (last) {
        this.world.board?.setLastMove(last.move.from, last.move.to);
        if (last.mate) this.director.restoreToppled(m.game.pos.kings[m.game.turn], last.move.to);
      }
      this.world.board?.setCheck(m.game.inCheck() ? m.game.pos.kings[m.game.turn] : -1);
      banner.classList.remove('hidden');
    }
    this.showEndPanel(moments.length > 0);
  }

  private showEndPanel(hasMoments: boolean) {
    const panel = h('div', { class: 'panel end-panel interactive' },
      h('button', { class: 'btn primary', onClick: () => this.rematch() }, 'Rematch (swap sides)'),
      h('button', { class: 'btn', onClick: () => { this.match?.dispose(); this.match = null; this.world.pieces.sync(new Position()); this.showArena(); } }, 'Change arena'),
      hasMoments ? h('button', { class: 'btn', onClick: () => { panel.remove(); void this.replayAgain(); } }, h('span', { html: ICONS.film, style: { width: '16px', display: 'inline-flex' } }), 'Watch best moments') : null,
      h('button', { class: 'btn', onClick: () => { this.match?.dispose(); this.match = null; this.world.pieces.sync(new Position()); this.showStart(); } }, 'New players'),
    );
    this.overLayer.append(panel);
  }

  private async replayAgain() {
    const m = this.match;
    if (!m || !m.game.result) return;
    this.overLayer.replaceChildren();
    await this.gameOver(m.game.result);
  }

  private rematch() {
    this.players = [this.players[1], this.players[0]];
    this.world.setMaterials([this.players[0].material, this.players[1].material]);
    settings.set('lastNames', [this.players[0].name, this.players[1].name]);
    settings.set('lastMaterials', [this.players[0].material, this.players[1].material]);
    this.hud.toast(`${this.players[0].name} now plays White`);
    void this.startGame(this.arenaId);
  }

  // ------------------------------------------------------------- settings
  private openSettings() {
    this.modals.settings(() => this.applySettings(), this.screen === 'game', () => {
      this.match?.dispose();
      this.match = null;
      this.world.pieces.sync(new Position());
      this.showStart();
    });
  }

  private applySettings() {
    const s = settings.get();
    audio.setVolume(s.masterVolume);
    audio.setAmbientVolume(s.ambientVolume);
    audio.setMuted(s.muted);
    const wanted: Tier = s.quality === 'auto' ? this.tier : s.quality;
    if (wanted !== this.world.quality.tier) {
      this.tier = wanted;
      this.world.setQuality(PROFILES[wanted], this.match?.game.pos ?? new Position());
    }
    this.hud.setToggles({ rotate: s.autoRotate, topDown: this.topDown, muted: s.muted, showFps: s.showFps });
  }

  private toggleRotate() {
    const v = !settings.get().autoRotate;
    settings.set('autoRotate', v);
    this.hud.toast(v ? 'Camera follows the player to move' : 'Auto-rotate off');
    if (v && this.match) void this.world.rig.faceSide(this.match.turn);
  }

  private toggleTopDown() {
    this.topDown = !this.topDown;
    if (this.match) this.world.rig.side = this.match.turn;
    void this.world.rig.setTopDown(this.topDown);
    this.applySettings();
  }

  /** Auto quality: drop a tier if the frame rate stays low. */
  private watchPerformance(realDt: number) {
    if (settings.get().showFps && this.screen === 'game') {
      const st = this.world.stats();
      this.hud.setFps(`${st.fps} fps · ${this.world.quality.tier} · ${st.drawCalls} calls · ${(st.total / 1000).toFixed(0)}k tris`);
    }
    if (settings.get().quality !== 'auto' || this.director.running || document.hidden) return;
    if (ticker.fps < 38) this.lowFpsTime += realDt; else this.lowFpsTime = Math.max(0, this.lowFpsTime - realDt * 0.5);
    if (this.lowFpsTime > 5 && this.tier !== 'low') {
      this.lowFpsTime = 0;
      this.tier = this.tier === 'high' ? 'medium' : 'low';
      this.world.setQuality(PROFILES[this.tier], this.match?.game.pos ?? new Position());
      this.hud.toast(`Graphics lowered to ${this.tier} for smoother play`);
    }
  }

  // ---------------------------------------------------------------- input
  private bindInput(canvas: HTMLCanvasElement) {
    // Square picking (taps vs orbit drags handled by Picker).
    this.picker = new Picker(this.world.stage.camera, canvas, {
      onSquare: (sq) => {
        if (this.director.running) { this.director.skip(); return; }
        if (this.screen === 'game' && this.match && !this.modals.isOpen) this.match.onSquare(sq);
      },
      onHover: (sq) => { if (this.screen === 'game' && this.match && !this.match.over) this.world.board?.setHover(sq); },
      pickables: () => this.world.pieces.bodies(),
      preferSquare: (sq) => this.screen === 'game' && !!this.match?.isTarget(sq),
    });
    // Clicking anywhere during a cinematic skips it.
    this.root.addEventListener('pointerdown', (e) => {
      if (this.director.running && !(e.target as HTMLElement).closest('.interactive')) this.director.skip();
    });
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === ' ' || e.code === 'Space') {
        if (this.director.running) { e.preventDefault(); this.director.skip(); }
        return;
      }
      if (e.key === 'Escape') {
        if (this.modals.isOpen) this.modals.escape?.();
        else this.match?.deselect();
        return;
      }
      if (this.modals.isOpen || this.screen !== 'game') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.match?.undo(); }
      else if (e.key.toLowerCase() === 't') this.toggleTopDown();
      else if (e.key.toLowerCase() === 'r') this.toggleRotate();
      else if (e.key.toLowerCase() === 'm') { settings.set('muted', !settings.get().muted); }
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.lowFpsTime = 0; });
    window.addEventListener('resize', () => this.updateViewShift());
  }
}
