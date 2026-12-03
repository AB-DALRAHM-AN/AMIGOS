import * as THREE from 'three';
import {
  GROUND_Y,
  MIRROR_P2_TINT,
  resolveAssetUrl,
} from '../config/constants';
import {
  ALL_ANIM_KEYS,
  CHARACTER_MANIFEST,
  ROSTER_ORDER,
  STAGE_MANIFEST,
  VFX_MANIFEST,
} from '../content/manifest';
import type { GameEngine } from '../sim/engine';
import type { FighterSim } from '../sim/fighter';
import type {
  AnimKey,
  CharacterId,
  FighterState,
  PlayerSide,
  QualityTier,
  VfxKey,
  WorldBox,
} from '../types/game';

interface FighterView {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  readonly shadow: THREE.Mesh;
  readonly bigHeadMesh: THREE.Mesh;
  readonly bigHeadMat: THREE.MeshBasicMaterial;
  lastCharId: CharacterId | null;
  lastAnimKey: AnimKey | null;
  ghostCooldown: number;
}

interface GhostEntry {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface StageTheme {
  readonly ambient: number;
  readonly floor: number;
  readonly flash: number;
}

const STAGE_THEMES: Record<string, StageTheme> = {
  ain_shams_uni: { ambient: 0xffd27d, floor: 0x1a1426, flash: 0xfacc15 },
  citadel_moon: { ambient: 0x93c5fd, floor: 0x0b1022, flash: 0x38bdf8 },
  old_cairo: { ambient: 0xfdba74, floor: 0x201318, flash: 0xf97316 },
  khan_el_khalili: { ambient: 0xfde047, floor: 0x1f1410, flash: 0xf59e0b },
  nile_corniche: { ambient: 0xfb923c, floor: 0x101828, flash: 0xfbbf24 },
  heliopolis_ahwa: { ambient: 0xf59e0b, floor: 0x19121e, flash: 0xfde047 },
  pyramids_night: { ambient: 0x818cf8, floor: 0x0d0b1a, flash: 0xa855f7 },
  downtown_cairo: { ambient: 0x22d3ee, floor: 0x101422, flash: 0x22d3ee },
  alex_corniche: { ambient: 0x38bdf8, floor: 0x0a1728, flash: 0x22d3ee },
};

const GHOST_STATES: readonly FighterState[] = ['dash_fwd', 'dash_bwd', 'special1', 'special2', 'ultimate'];

export class ArenaRenderer {
  private readonly stageWrap: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly bgMesh: THREE.Mesh;
  private readonly bgMat: THREE.MeshBasicMaterial;
  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly rimLight: THREE.PointLight;
  private readonly combatLight: THREE.PointLight;
  private readonly ambientLight: THREE.AmbientLight;

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustCount = 45;

  private readonly loader = new THREE.TextureLoader();
  private readonly stageTextures: Record<string, THREE.Texture> = {};
  private readonly charTextures: Record<CharacterId, Record<PlayerSide, Partial<Record<AnimKey, THREE.Texture>>>> = {
    abdelrahman: { p1: {}, p2: {} },
    ali: { p1: {}, p2: {} },
    salah: { p1: {}, p2: {} },
    tamer: { p1: {}, p2: {} },
  };
  private readonly bigheadTextures: Partial<Record<CharacterId, THREE.Texture>> = {};
  private readonly vfxTextures: Partial<Record<VfxKey, THREE.Texture>> = {};

  private readonly unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly fighterPlaneGeo = new THREE.PlaneGeometry(3.18, 2.32);
  private readonly bigheadPlaneGeo = new THREE.PlaneGeometry(1.18, 1.18);
  private readonly shadowGeo = new THREE.CircleGeometry(0.56, 24);
  private readonly chairGeo = new THREE.PlaneGeometry(0.96, 0.96);

  private readonly p1View: FighterView;
  private readonly p2View: FighterView;
  private readonly vfxMeshes = new Map<number, THREE.Mesh>();
  private readonly ghosts: GhostEntry[] = [];
  private readonly hitboxGroup = new THREE.Group();
  private readonly hitboxMeshes: THREE.Mesh[] = [];
  private chairMesh: THREE.Mesh | null = null;
  private appliedStageIdx = -1;
  private visualTime = 0;
  private combatFlashPower = 0;
  private quality: QualityTier = 'medium';
  private showHitboxes = false;

  constructor(stageWrap: HTMLElement, canvasEl: HTMLCanvasElement) {
    this.stageWrap = stageWrap;
    this.renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false });
    this.setQuality('medium');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07050d);

    this.camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 100);
    this.camera.position.set(0, 1.85, 8.8);
    this.camera.lookAt(0, 1.65, 0);

    this.ambientLight = new THREE.AmbientLight(0xffe6cc, 0.9);
    this.scene.add(this.ambientLight);

    this.rimLight = new THREE.PointLight(0xfacc15, 2.5, 16);
    this.rimLight.position.set(0, 4.2, 2.2);
    this.scene.add(this.rimLight);

    this.combatLight = new THREE.PointLight(0x22d3ee, 0, 12);
    this.combatLight.position.set(0, 2.2, 1.8);
    this.scene.add(this.combatLight);

    const bgGeo = new THREE.PlaneGeometry(16, 9);
    this.bgMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bgMesh = new THREE.Mesh(bgGeo, this.bgMat);
    this.bgMesh.position.set(0, 2.05, -2.4);
    this.scene.add(this.bgMesh);

    const floorGeo = new THREE.PlaneGeometry(14, 4.5);
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x161124,
      roughness: 0.42,
      metalness: 0.28,
      transparent: true,
      opacity: 0.52,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, GROUND_Y - 0.03, 0.2);
    this.scene.add(this.floorMesh);

    const dustPos = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 11;
      dustPos[i * 3 + 1] = Math.random() * 4.2 + 0.3;
      dustPos[i * 3 + 2] = (Math.random() - 0.5) * 2.0;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xfbbf24, size: 0.045, transparent: true, opacity: 0.45 });
    this.scene.add(new THREE.Points(this.dustGeo, dustMat));

    this.scene.add(this.hitboxGroup);
    this.preloadTextures();

    this.p1View = this.createFighterView('tamer', false);
    this.p2View = this.createFighterView('abdelrahman', true);
    this.applyStage(0);
    this.handleResize();
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    const maxDpr = tier === 'low' ? 1 : tier === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    if (this.floorMesh) {
      this.floorMesh.visible = tier === 'high' || tier === 'ultra';
    }
  }

  setShowHitboxes(enabled: boolean): void {
    this.showHitboxes = enabled;
    this.hitboxGroup.visible = enabled;
    if (!enabled) {
      this.clearHitboxMeshes();
    }
  }

  triggerCombatFlash(x: number, colorHex: number, power = 4.5): void {
    this.combatLight.position.set(x, 1.8, 1.6);
    this.combatLight.color.setHex(colorHex);
    this.combatFlashPower = Math.max(this.combatFlashPower, power);
  }

  private makeCrispTex(assetPath: string, repeatX = 1): THREE.Texture {
    const tex = this.loader.load(resolveAssetUrl(assetPath));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (repeatX !== 1) tex.repeat.set(repeatX, 1);
    return tex;
  }

  private preloadTextures(): void {
    for (const st of STAGE_MANIFEST) {
      this.stageTextures[st.id] = this.makeCrispTex(st.src, 1);
    }

    for (const cid of ROSTER_ORDER) {
      const cdata = CHARACTER_MANIFEST[cid];
      this.bigheadTextures[cid] = this.makeCrispTex(cdata.bighead, 1);
      for (const ak of ALL_ANIM_KEYS) {
        const anim = cdata.anims[ak];
        this.charTextures[cid].p1[ak] = this.makeCrispTex(anim.src, 1 / anim.frames);
        this.charTextures[cid].p2[ak] = this.makeCrispTex(anim.src, 1 / anim.frames);
      }
    }

    for (const [k, v] of Object.entries(VFX_MANIFEST) as [VfxKey, { readonly src: string }][]) {
      this.vfxTextures[k] = this.makeCrispTex(v.src, 1);
    }
  }

  private createFighterView(charId: CharacterId, isP2: boolean): FighterView {
    const side: PlayerSide = isP2 ? 'p2' : 'p1';
    const shMat = new THREE.MeshBasicMaterial({
      color: 0x05030a,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(this.shadowGeo, shMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(isP2 ? 1.8 : -1.8, GROUND_Y - 0.02, 0);
    this.scene.add(shadow);

    const idleTex = this.charTextures[charId][side].idle ?? null;
    const mat = new THREE.MeshBasicMaterial({
      map: idleTex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      color: new THREE.Color(0xffffff),
    });
    const mesh = new THREE.Mesh(this.fighterPlaneGeo, mat);
    mesh.position.set(isP2 ? 1.8 : -1.8, GROUND_Y + 1.12, isP2 ? -0.02 : 0.02);
    this.scene.add(mesh);

    const bigHeadMat = new THREE.MeshBasicMaterial({
      map: this.bigheadTextures[charId] ?? null,
      transparent: true,
      alphaTest: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const bigHeadMesh = new THREE.Mesh(this.bigheadPlaneGeo, bigHeadMat);
    bigHeadMesh.position.set(isP2 ? 1.8 : -1.8, GROUND_Y + 2.02, isP2 ? 0.01 : 0.06);
    bigHeadMesh.visible = false;
    this.scene.add(bigHeadMesh);

    return {
      mesh,
      mat,
      shadow,
      bigHeadMesh,
      bigHeadMat,
      lastCharId: null,
      lastAnimKey: null,
      ghostCooldown: 0,
    };
  }

  applyStage(idx: number): void {
    if (this.appliedStageIdx === idx) return;
    const st = STAGE_MANIFEST[idx];
    if (!st) return;
    this.appliedStageIdx = idx;
    this.bgMat.map = this.stageTextures[st.id] ?? null;
    this.bgMat.needsUpdate = true;
    const theme = STAGE_THEMES[st.id] ?? STAGE_THEMES.ain_shams_uni;
    this.rimLight.color.setHex(theme.ambient);
    this.floorMat.color.setHex(theme.floor);
  }

  private fitBackdrop(): void {
    const dist = this.camera.position.z - this.bgMesh.position.z;
    const vH = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * dist;
    const vW = vH * this.camera.aspect;
    const imgAspect = 16 / 9;
    let w = vW * 1.12;
    let h = w / imgAspect;
    if (h < vH * 1.12) {
      h = vH * 1.12;
      w = h * imgAspect;
    }
    this.bgMesh.scale.set(w / 16, h / 9, 1);
  }

  handleResize(): void {
    const w = this.stageWrap.clientWidth || 800;
    const h = this.stageWrap.clientHeight || 450;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitBackdrop();
  }

  render(engine: GameEngine, rawDt: number): void {
    if (!engine.isPaused) {
      this.visualTime += rawDt;
      const posAttr = this.dustGeo.attributes.position;
      const pos = posAttr.array as Float32Array;
      for (let i = 0; i < this.dustCount; i++) {
        pos[i * 3 + 1] += rawDt * 0.12;
        if (pos[i * 3 + 1] > 4.4) pos[i * 3 + 1] = 0.25;
      }
      posAttr.needsUpdate = true;

      if (this.combatFlashPower > 0) {
        this.combatFlashPower = Math.max(0, this.combatFlashPower - rawDt * 12);
      }
      this.combatLight.intensity = this.combatFlashPower;
    }

    this.applyStage(engine.currentStageIdx);
    this.syncFighter(this.p1View, engine.p1, engine.p2, engine.partyMods.bighead, rawDt, engine.isPaused);
    this.syncFighter(this.p2View, engine.p2, engine.p1, engine.partyMods.bighead, rawDt, engine.isPaused);
    this.stepGhosts(rawDt, engine.isPaused);
    this.syncChair(engine);
    this.syncProjectiles(engine);
    this.syncDebugBoxes(engine);
    this.updateCamera(engine, rawDt);

    this.renderer.render(this.scene, this.camera);
  }

  private syncFighter(
    view: FighterView,
    f: FighterSim,
    opp: FighterSim,
    bigheadEnabled: boolean,
    rawDt: number,
    isPaused: boolean
  ): void {
    const visualAnimKey = f.getVisualAnimKey();
    const anim = f.getAnim(f.state);

    if (view.lastCharId !== f.charId) {
      view.lastCharId = f.charId;
      view.lastAnimKey = null;
      view.bigHeadMat.map = this.bigheadTextures[f.charId] ?? null;
      view.bigHeadMat.needsUpdate = true;
    }

    if (view.lastAnimKey !== visualAnimKey) {
      view.lastAnimKey = visualAnimKey;
      const bank = this.charTextures[f.charId][f.side];
      const tex = bank[visualAnimKey] ?? bank.idle ?? null;
      view.mat.map = tex;
      if (tex) {
        tex.repeat.set(1 / anim.frames, 1);
      }
      view.mat.needsUpdate = true;
    }

    if (view.mat.map) {
      view.mat.map.offset.x = f.animFrame / anim.frames;
    }

    // Visual expressiveness for new move states & hitstop shake
    let yOff = 0;
    let scaleY = 1;
    let rotZ = 0;
    let hitShakeX = 0;
    if (f.state === 'crouch_light' || f.state === 'crouch_heavy') {
      yOff = -0.22;
      scaleY = 0.88;
    } else if (f.state === 'command_overhead') {
      yOff = 0.12;
      rotZ = -0.09 * f.facing;
    } else if (f.state === 'dash_fwd') {
      rotZ = -0.14 * f.facing;
    } else if (f.state === 'dash_bwd') {
      rotZ = 0.14 * f.facing;
    } else if (f.state === 'guard_crush') {
      rotZ = 0.18 * f.facing;
    }
    if (f.flashFrames > 0 && !isPaused) {
      hitShakeX = Math.sin(this.visualTime * 90) * 0.05;
    }

    view.mesh.position.set(f.x + hitShakeX, f.y + 1.12 + yOff, f.isP2 ? -0.02 : 0.02);
    view.mesh.scale.set(f.facing, scaleY, 1);
    view.mesh.rotation.z = rotZ;

    const baseTint = f.isP2 && f.charId === opp.charId ? MIRROR_P2_TINT : f.team[f.activeIdx].tint;
    if (f.parryFlashFrames > 0) {
      view.mat.color.setHex(0xffe066);
    } else if (f.flashFrames > 0) {
      view.mat.color.setHex(0xff9999);
    } else if (f.armorHitsLeft > 0) {
      view.mat.color.setHex(0xfdba74);
    } else if (f.paintFrames > 0) {
      view.mat.color.setHSL((this.visualTime * 1.4) % 1.0, 0.85, 0.68);
    } else if (f.isAngry()) {
      view.mat.color.setHex(0xffc0aa);
    } else if (f.speedBoostFrames > 0) {
      view.mat.color.setHex(0xd9f99d);
    } else {
      view.mat.color.setHex(baseTint);
    }

    if (!isPaused && (this.quality === 'high' || this.quality === 'ultra')) {
      view.ghostCooldown = Math.max(0, view.ghostCooldown - rawDt);
      if (GHOST_STATES.includes(f.state) && view.ghostCooldown <= 0 && this.ghosts.length < 18) {
        view.ghostCooldown = 0.045;
        this.spawnGhost(view, f);
      }
    }

    const shScale = Math.max(0.45, 1 - (f.y - GROUND_Y) * 0.25);
    view.shadow.position.set(f.x, GROUND_Y - 0.02, 0);
    view.shadow.scale.set(shScale, shScale * 0.5, 1);

    const showBH = bigheadEnabled && f.state !== 'knockdown';
    view.bigHeadMesh.visible = showBH;
    if (showBH) {
      const bob = Math.sin(this.visualTime * 13 + (f.isP2 ? 1.8 : 0)) * 0.045;
      const crouchOff = f.state === 'crouch' || f.state === 'crouch_light' || f.state === 'crouch_heavy' ? -0.38 : 0;
      view.bigHeadMesh.position.set(
        f.x + f.facing * 0.06,
        f.y + 2.02 + bob + crouchOff,
        f.isP2 ? 0.01 : 0.06
      );
      view.bigHeadMesh.scale.set(f.facing, 1, 1);
      view.bigHeadMesh.rotation.z =
        Math.sin(this.visualTime * 11 + (f.isP2 ? 2 : 0)) * 0.1 - f.vx * 0.045;
      view.bigHeadMat.color.copy(view.mat.color);
    }
  }

  private spawnGhost(view: FighterView, f: FighterSim): void {
    const tex = view.mat.map;
    if (!tex) return;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
      color: f.isP2 ? 0x38bdf8 : 0xfacc15,
    });
    const mesh = new THREE.Mesh(this.fighterPlaneGeo, mat);
    mesh.position.copy(view.mesh.position);
    mesh.position.z -= 0.04;
    mesh.scale.copy(view.mesh.scale);
    mesh.rotation.copy(view.mesh.rotation);
    this.scene.add(mesh);
    this.ghosts.push({ mesh, mat, life: 0.2, maxLife: 0.2 });
  }

  private stepGhosts(rawDt: number, isPaused: boolean): void {
    if (isPaused) return;
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= rawDt;
      g.mat.opacity = Math.max(0, (g.life / g.maxLife) * 0.38);
      if (g.life <= 0) {
        this.scene.remove(g.mesh);
        g.mat.dispose();
        this.ghosts.splice(i, 1);
      }
    }
  }

  private syncChair(engine: GameEngine): void {
    const c = engine.chair;
    if (!c) {
      if (this.chairMesh) {
        this.scene.remove(this.chairMesh);
        (this.chairMesh.material as THREE.Material).dispose();
        this.chairMesh = null;
      }
      return;
    }

    if (!this.chairMesh) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.vfxTextures.ahwa_chair ?? null,
        transparent: true,
        depthWrite: false,
      });
      this.chairMesh = new THREE.Mesh(this.chairGeo, mat);
      this.scene.add(this.chairMesh);
    }

    this.chairMesh.position.set(c.x, c.y, 0.08);
    this.chairMesh.rotation.z = c.rotZ;
  }

  private syncProjectiles(engine: GameEngine): void {
    const activeIds = new Set<number>();

    for (const p of engine.projectiles) {
      activeIds.add(p.id);
      let mesh = this.vfxMeshes.get(p.id);
      if (!mesh) {
        const mat = p.isSpark
          ? new THREE.MeshBasicMaterial({
              color: p.sparkColor,
              transparent: true,
              opacity: 1,
            })
          : new THREE.MeshBasicMaterial({
              map: p.texKey ? (this.vfxTextures[p.texKey] ?? null) : null,
              transparent: true,
              depthWrite: false,
            });
        mesh = new THREE.Mesh(this.unitPlaneGeo, mat);
        this.scene.add(mesh);
        this.vfxMeshes.set(p.id, mesh);
      }

      mesh.position.set(p.x, p.y, p.isSpark ? 0.45 : 0.35);
      mesh.scale.set(p.scale, p.scale, 1);
      mesh.rotation.z = p.rotZ;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, p.life / p.maxLife);
      if (!p.isSpark) {
        mat.color.setHex(p.tintHex);
      }
    }

    for (const [id, mesh] of this.vfxMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.vfxMeshes.delete(id);
      }
    }
  }

  private clearHitboxMeshes(): void {
    while (this.hitboxMeshes.length > 0) {
      const m = this.hitboxMeshes.pop();
      if (m) {
        this.hitboxGroup.remove(m);
        (m.material as THREE.Material).dispose();
      }
    }
  }

  private syncDebugBoxes(engine: GameEngine): void {
    if (!this.showHitboxes) return;
    this.clearHitboxMeshes();
    const boxes: WorldBox[] = engine.getDebugBoxes();
    for (const b of boxes) {
      const color = b.kind === 'hitbox' ? 0xef4444 : b.kind === 'hurtbox' ? 0x22c55e : 0x38bdf8;
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: b.kind === 'hitbox' ? 0.42 : 0.2,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.unitPlaneGeo, mat);
      mesh.position.set(b.x, b.y, b.kind === 'hitbox' ? 0.52 : 0.48);
      mesh.scale.set(b.halfW * 2, b.halfH * 2, 1);
      this.hitboxGroup.add(mesh);
      this.hitboxMeshes.push(mesh);
    }
  }

  private updateCamera(engine: GameEngine, rawDt: number): void {
    if (engine.isPaused) return;

    if (engine.clashState) {
      const c = engine.clashState;
      const alpha = 1 - Math.exp(-10 * rawDt);
      const sx = (Math.random() - 0.5) * 0.08;
      const sy = (Math.random() - 0.5) * 0.06;
      this.camera.position.x += (c.x * 0.5 - this.camera.position.x) * alpha + sx;
      this.camera.position.y += (c.y + 0.25 - this.camera.position.y) * alpha + sy;
      this.camera.position.z += (7.1 - this.camera.position.z) * alpha;
      this.camera.lookAt(c.x * 0.45, c.y + 0.1, 0);
      this.bgMesh.position.x = this.camera.position.x * 0.45;
      this.fitBackdrop();
      return;
    }

    const koDrama = engine.koDrama;
    const midX = koDrama ? koDrama.focusX * 0.65 : (engine.p1.x + engine.p2.x) * 0.28;
    const targetY = koDrama ? Math.max(1.55, koDrama.focusY + 0.2) : 1.82;
    const dist = Math.abs(engine.p1.x - engine.p2.x);
    const aspectBoost =
      this.camera.aspect < 1.25 ? Math.min(1.85, 1.32 / Math.max(0.5, this.camera.aspect)) : 1.0;
    const baseZ = Math.max(8.2, Math.min(9.4, 7.2 + dist * 0.36)) * aspectBoost;
    const targetZ = koDrama ? baseZ / 1.35 : baseZ;

    let sx = 0;
    let sy = 0;
    if (engine.shakeFrames > 0) {
      engine.shakeFrames--;
      sx = (Math.random() - 0.5) * 0.22;
      sy = (Math.random() - 0.5) * 0.16;
    }

    const xyAlpha = 1 - Math.exp(-(koDrama ? 14 : 7.5) * rawDt);
    const zAlpha = 1 - Math.exp(-(koDrama ? 12 : 5.0) * rawDt);

    this.camera.position.x += (midX - this.camera.position.x) * xyAlpha + sx;
    this.camera.position.y += (targetY - this.camera.position.y) * xyAlpha + sy;
    this.camera.position.z += (targetZ - this.camera.position.z) * zAlpha;
    this.camera.lookAt(
      koDrama ? koDrama.focusX * 0.55 : this.camera.position.x * 0.5,
      koDrama ? koDrama.focusY : 1.62,
      0
    );
    this.bgMesh.position.x = this.camera.position.x * 0.45;
    this.fitBackdrop();
  }
}
