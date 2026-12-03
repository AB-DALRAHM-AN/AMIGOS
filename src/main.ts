import './styles/main.css';
import { AdaptiveMusicEngine } from './audio/bgm';
import { SoundEngine } from './audio/sfx';
import { FIXED_DT, MAX_FRAME_DT } from './config/constants';
import { InputManager } from './input/inputManager';
import type { RollbackManager } from './netcode/rollbackManager';
import { ArenaRenderer } from './render/arenaRenderer';
import { GameEngine } from './sim/engine';
import { InputBit } from './sim/inputCodec';
import { ReplayPlayer, ReplayRecorder } from './sim/replay';
import { settingsStore } from './store/settingsStore';
import type { PlayerSide, ReplayData } from './types/game';
import { HudController } from './ui/hudController';
import { MenuController } from './ui/menuController';
import { OnlineModal } from './ui/onlineModal';
import { ReplayModal } from './ui/replayModal';
import { SettingsModal } from './ui/settingsModal';
import { TrainingOverlay } from './ui/trainingOverlay';

async function bootstrap(): Promise<void> {
  const stageWrap = document.getElementById('stage-wrap');
  const canvasEl = document.getElementById('three-canvas');
  if (!stageWrap || !(canvasEl instanceof HTMLCanvasElement)) {
    throw new Error('Missing #stage-wrap or #three-canvas');
  }

  await settingsStore.getState().hydrate();

  const sfx = new SoundEngine();
  const bgm = new AdaptiveMusicEngine(sfx);
  const engine = new GameEngine();
  const renderer = new ArenaRenderer(stageWrap, canvasEl);
  const hud = new HudController(sfx, bgm, renderer);
  const training = new TrainingOverlay(engine, renderer);
  const recorder = new ReplayRecorder();

  let activeReplay: ReplayPlayer | null = null;
  let activeOnlineRollback: RollbackManager | null = null;
  let activeOnlineSide: PlayerSide = 'p1';
  let accumulator = 0;

  const menu = new MenuController(engine, hud, sfx, bgm, {
    onMatchWillStart: () => {
      activeReplay = null;
      activeOnlineRollback = null;
      training.syncVisibility();
      if (engine.gameMode !== 'training') {
        recorder.start(
          engine.rng.getState(),
          engine.selectedP1,
          engine.selectedP2,
          engine.currentStageIdx,
          engine.ruleset,
          engine.partyMods
        );
      } else {
        recorder.cancel();
      }
    },
    onReturnToMenu: () => {
      activeReplay = null;
      activeOnlineRollback = null;
      recorder.cancel();
      training.syncVisibility();
      onlineModal.disconnect();
      replayModal.setBarVisible(false);
    },
  });

  const input = new InputManager(engine, canvasEl, {
    onEscape: () => menu.togglePause(),
    onBanterSkip: () => menu.skipBanterIfOpen(),
    onGamepadNav: (nav) => menu.handleGamepadNav(nav),
    onGamepadConnectionChange: () => {
      menu.updateGamepadBadge(input.getConnectedGamepadsInfo());
      settingsModal.refreshGamepadStatus();
    },
  });

  const settingsModal = new SettingsModal(engine, renderer, sfx, input, () => hud.sync(engine));
  menu.updateGamepadBadge(input.getConnectedGamepadsInfo());

  const replayModal = new ReplayModal({
    onWatchReplay: (rep: ReplayData) => {
      activeOnlineRollback = null;
      recorder.cancel();
      engine.setMode('replay');
      engine.setStage(rep.stageIdx);
      engine.setRuleset(rep.ruleset);
      engine.partyMods.bighead = rep.partyMods.bighead;
      engine.partyMods.sudden = rep.partyMods.sudden;
      engine.partyMods.turbo = rep.partyMods.turbo;
      engine.selectFighter('p1', rep.p1Char);
      engine.selectFighter('p2', rep.p2Char);
      engine.prepareNewMatch(rep.seed);
      activeReplay = new ReplayPlayer(rep);
      training.syncVisibility();
      menu.enterArenaView(false);
    },
    onExitReplay: () => {
      activeReplay = null;
      menu.openMenu();
    },
    onReplayTogglePause: () => {
      if (!activeReplay) return false;
      activeReplay.paused = !activeReplay.paused;
      return activeReplay.paused;
    },
    onReplayCycleSpeed: () => {
      if (!activeReplay) return 1;
      const speeds = [0.5, 1, 2];
      const next = speeds[(speeds.indexOf(activeReplay.speed) + 1) % speeds.length] ?? 1;
      activeReplay.speed = next;
      return next;
    },
    onReplayToggleBoxes: () => {
      engine.trainingConfig.showHitboxes = !engine.trainingConfig.showHitboxes;
      renderer.setShowHitboxes(engine.trainingConfig.showHitboxes);
      return engine.trainingConfig.showHitboxes;
    },
  });

  const onlineModal = new OnlineModal(engine, {
    onStartOnlineMatch: (msg, localSide, rollback) => {
      activeReplay = null;
      activeOnlineSide = localSide;
      activeOnlineRollback = rollback;
      engine.setMode('online');
      engine.setStage(msg.stageIdx);
      engine.setRuleset(msg.ruleset);
      engine.setPalettes(msg.p1Palette, msg.p2Palette);
      engine.selectFighter('p1', msg.p1Char);
      engine.selectFighter('p2', msg.p2Char);
      engine.prepareNewMatch(msg.seed);
      recorder.start(msg.seed, msg.p1Char, msg.p2Char, msg.stageIdx, msg.ruleset, engine.partyMods);
      training.syncVisibility();
      menu.enterArenaView(false);
    },
    onOnlinePeerLeft: () => {
      activeOnlineRollback = null;
      menu.openMenu();
    },
  });

  hud.onFrameData = (fd) => training.showFrameData(fd);
  hud.onMatchOver = (eng) => {
    menu.recordCompletionStats(eng);
    if (eng.gameMode !== 'replay' && eng.gameMode !== 'training') {
      const winnerSide = eng.p1.rounds > eng.p2.rounds ? 'p1' : eng.p2.rounds > eng.p1.rounds ? 'p2' : 'draw';
      const saved = recorder.finish(winnerSide);
      if (saved) settingsStore.getState().addReplay(saved);
    }
  };

  window.addEventListener('resize', () => renderer.handleResize());
  settingsModal.syncFromStore();

  let lastTs = 0;
  let hudTick = 0;
  let gpUiTick = 0;

  const loop = (ts: number): void => {
    window.requestAnimationFrame(loop);
    const rawDt = Math.min(MAX_FRAME_DT, (ts - lastTs) / 1000 || FIXED_DT);
    lastTs = ts;

    // Always poll gamepads once per rAF so menus, pause, banter skip, KO, and Settings remapping work
    // and combat taps are buffered cleanly until a fixed-timestep sim frame consumes them.
    input.pollFrame(rawDt);

    gpUiTick += rawDt;
    if (gpUiTick >= 0.12) {
      gpUiTick = 0;
      const padsInfo = input.getConnectedGamepadsInfo();
      menu.updateGamepadBadge(padsInfo);
      settingsModal.refreshGamepadStatus(padsInfo);
    }

    if (!engine.isPaused) {
      if (engine.gameMode === 'online' && activeOnlineRollback) {
        accumulator += rawDt;
        while (accumulator >= FIXED_DT) {
          accumulator -= FIXED_DT;
          let p1Mask = input.sampleMask('p1');
          const p2Mask = input.sampleMask('p2');
          if (input.consumeTouchClash()) {
            p1Mask |= InputBit.LIGHT;
          }
          const localMask = activeOnlineSide === 'p1' ? p1Mask : p2Mask;
          const stepped = activeOnlineRollback.tickFrame(localMask);
          if (stepped) {
            recorder.recordFrame(engine.p1.prevInputMask, engine.p2.prevInputMask);
          }
        }
        onlineModal.updateNetHud();
      } else if (engine.gameMode === 'replay' && activeReplay) {
        if (!activeReplay.paused) {
          accumulator += rawDt * activeReplay.speed;
          while (accumulator >= FIXED_DT) {
            accumulator -= FIXED_DT;
            const pair = activeReplay.nextFrame();
            if (pair) {
              engine.stepFrame(pair[0], pair[1]);
            } else {
              activeReplay.paused = true;
              break;
            }
          }
        }
        const prog = activeReplay.getProgress();
        replayModal.updateProgress(prog.frame, prog.total);
      } else {
        accumulator += rawDt;
        while (accumulator >= FIXED_DT) {
          accumulator -= FIXED_DT;
          let p1Mask = input.sampleMask('p1');
          const p2Mask = input.sampleMask('p2');
          if (input.consumeTouchClash()) {
            p1Mask |= InputBit.LIGHT;
          }
          if (engine.gameMode === 'training') {
            training.pushInputMask(p1Mask);
          }
          engine.stepFrame(p1Mask, p2Mask);
          if (engine.matchState === 'fighting') {
            recorder.recordFrame(p1Mask, p2Mask);
          }
        }
      }
    }

    hud.processEvents(engine.drainEvents(), engine);

    if (!engine.isPaused && engine.matchState === 'fighting') {
      hudTick += rawDt;
      if (hudTick >= 0.1) {
        hudTick = 0;
        hud.sync(engine);
      }
    }

    renderer.render(engine, rawDt);
  };

  window.requestAnimationFrame(loop);
}

window.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});
