import type { AnimKey, CharacterDef, CharacterId, StageDef, VfxKey } from '../types/game';

export const ROSTER_ORDER: readonly CharacterId[] = ['abdelrahman', 'ali', 'salah', 'tamer'] as const;

export const STAGE_MANIFEST: readonly StageDef[] = [
  {
    "id": "ain_shams_uni",
    "title": "Ain Shams University",
    "subtitle": "Zaafran Palace (Main)",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/ain_shams_uni.webp"
  },
  {
    "id": "citadel_moon",
    "title": "Cairo Skyline",
    "subtitle": "Full Moon Rooftop",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/citadel_moon.webp"
  },
  {
    "id": "old_cairo",
    "title": "Old Cairo (مصر)",
    "subtitle": "Sunset Archway",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/old_cairo.webp"
  },
  {
    "id": "khan_el_khalili",
    "title": "Khan El Khalili",
    "subtitle": "Lantern Bazaar",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/khan_el_khalili.webp"
  },
  {
    "id": "nile_corniche",
    "title": "Nile Corniche",
    "subtitle": "Pyramids Sunset",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/nile_corniche.webp"
  },
  {
    "id": "heliopolis_ahwa",
    "title": "Heliopolis Ahwa",
    "subtitle": "Midnight Café",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/heliopolis_ahwa.webp"
  },
  {
    "id": "pyramids_night",
    "title": "Pyramids & Sphinx",
    "subtitle": "Giza Midnight",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/pyramids_night.webp"
  },
  {
    "id": "downtown_cairo",
    "title": "Downtown Cairo",
    "subtitle": "Wust El Balad",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/downtown_cairo.webp"
  },
  {
    "id": "alex_corniche",
    "title": "Alexandria Stanley",
    "subtitle": "Mediterranean Night",
    "w": 1024,
    "h": 576,
    "src": "assets/stages/alex_corniche.webp"
  }
];

export const VFX_MANIFEST: Record<VfxKey, { readonly src: string }> = {
  "laptop_open": {
    "src": "assets/vfx/laptop_open.webp"
  },
  "laptop_closed": {
    "src": "assets/vfx/laptop_closed.webp"
  },
  "code_window": {
    "src": "assets/vfx/code_window.webp"
  },
  "glitch_burst": {
    "src": "assets/vfx/glitch_burst.webp"
  },
  "broken_heart": {
    "src": "assets/vfx/broken_heart.webp"
  },
  "soundwave": {
    "src": "assets/vfx/soundwave.webp"
  },
  "music_notes": {
    "src": "assets/vfx/music_notes.webp"
  },
  "mic": {
    "src": "assets/vfx/mic.webp"
  },
  "dumbbell": {
    "src": "assets/vfx/dumbbell.webp"
  },
  "ahwa_chair": {
    "src": "assets/vfx/ahwa_chair.webp"
  },
  "megaphone": {
    "src": "assets/vfx/megaphone.webp"
  },
  "paintbrush": {
    "src": "assets/vfx/paintbrush.webp"
  },
  "paint_splatter": {
    "src": "assets/vfx/paint_splatter.webp"
  },
  "clapperboard": {
    "src": "assets/vfx/clapperboard.webp"
  },
  "weight_plate": {
    "src": "assets/vfx/weight_plate.webp"
  },
  "charisma_flash": {
    "src": "assets/vfx/charisma_flash.webp"
  },
  "barbell": {
    "src": "assets/vfx/barbell.webp"
  },
  "calculator": {
    "src": "assets/vfx/calculator.webp"
  },
  "dictionary": {
    "src": "assets/vfx/dictionary.webp"
  },
  "audit_stamp": {
    "src": "assets/vfx/audit_stamp.webp"
  },
  "vip_card": {
    "src": "assets/vfx/vip_card.webp"
  },
  "asab_juice": {
    "src": "assets/vfx/asab_juice.webp"
  }
};

export const CHARACTER_MANIFEST: Record<CharacterId, CharacterDef> = {
  "abdelrahman": {
    "id": "abdelrahman",
    "name": "ABDELRAHMAN AHMED",
    "role": "THE PROGRAMMER",
    "portrait": "assets/characters/abdelrahman/portrait.webp",
    "bighead": "assets/characters/abdelrahman/bighead.webp",
    "moves": {
      "eLabel": "BUG CODE",
      "qLabel": "LAPTOP",
      "sp1Label": "BIG HAND",
      "sp2Label": "YA HABIBTY",
      "ultLabel": "HACK ULT"
    },
    "anims": {
      "idle": {
        "frames": 2,
        "fps": 3.2,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/idle.webp"
      },
      "angry_idle": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/angry_idle.webp"
      },
      "walk_fwd": {
        "frames": 2,
        "fps": 6,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/walk_fwd.webp"
      },
      "walk_bwd": {
        "frames": 2,
        "fps": 5.5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/walk_bwd.webp"
      },
      "crouch": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/crouch.webp"
      },
      "jump": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/jump.webp"
      },
      "guard": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/guard.webp"
      },
      "light": {
        "frames": 3,
        "fps": 7,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/light.webp",
        "frameDurations": [
          0.09,
          0.22,
          0.13
        ]
      },
      "heavy": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/heavy.webp",
        "frameDurations": [
          0.16,
          0.34,
          0.22
        ]
      },
      "throw": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/throw.webp",
        "frameDurations": [
          0.1,
          0.32,
          0.16
        ]
      },
      "hit": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/hit.webp"
      },
      "capture": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/capture.webp"
      },
      "knockdown": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/knockdown.webp",
        "frameDurations": [
          0.3,
          0.85
        ]
      },
      "recover": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/recover.webp",
        "frameDurations": [
          0.3,
          0.22
        ]
      },
      "victory": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/victory.webp"
      },
      "special1": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/special1.webp",
        "frameDurations": [
          0.42,
          0.54,
          0.32
        ]
      },
      "special2": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/special2.webp",
        "frameDurations": [
          0.44,
          0.82,
          0.52
        ]
      },
      "ultimate": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/abdelrahman/anims/ultimate.webp",
        "frameDurations": [
          0.64,
          0.78,
          0.68
        ]
      }
    }
  },
  "ali": {
    "id": "ali",
    "name": "ALI MUBARAK",
    "role": "THE LOUD DIRECTOR",
    "portrait": "assets/characters/ali/portrait.webp",
    "bighead": "assets/characters/ali/bighead.webp",
    "moves": {
      "eLabel": "CLAPPER",
      "qLabel": "PAINTBRUSH",
      "sp1Label": "200dB VOICE",
      "sp2Label": "COLOR SPLASH",
      "ultLabel": "DIRECTOR CUT"
    },
    "anims": {
      "idle": {
        "frames": 2,
        "fps": 3.2,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/idle.webp"
      },
      "angry_idle": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/angry_idle.webp"
      },
      "walk_fwd": {
        "frames": 2,
        "fps": 6,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/walk_fwd.webp"
      },
      "walk_bwd": {
        "frames": 2,
        "fps": 5.5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/walk_bwd.webp"
      },
      "crouch": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/crouch.webp"
      },
      "jump": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/jump.webp"
      },
      "guard": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/guard.webp"
      },
      "light": {
        "frames": 3,
        "fps": 7,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/light.webp",
        "frameDurations": [
          0.09,
          0.22,
          0.13
        ]
      },
      "heavy": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/heavy.webp",
        "frameDurations": [
          0.16,
          0.34,
          0.22
        ]
      },
      "throw": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/throw.webp",
        "frameDurations": [
          0.1,
          0.32,
          0.16
        ]
      },
      "hit": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/hit.webp"
      },
      "capture": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/capture.webp"
      },
      "knockdown": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/knockdown.webp",
        "frameDurations": [
          0.3,
          0.85
        ]
      },
      "recover": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/recover.webp",
        "frameDurations": [
          0.3,
          0.22
        ]
      },
      "victory": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/victory.webp"
      },
      "special1": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/special1.webp",
        "frameDurations": [
          0.28,
          0.78,
          0.28
        ]
      },
      "special2": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/special2.webp",
        "frameDurations": [
          0.28,
          0.72,
          0.3
        ]
      },
      "ultimate": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/ali/anims/ultimate.webp",
        "frameDurations": [
          0.32,
          0.9,
          0.56
        ]
      }
    }
  },
  "salah": {
    "id": "salah",
    "name": "SALAH OSAMA",
    "role": "CHARISMA GYM BEAST",
    "portrait": "assets/characters/salah/portrait.webp",
    "bighead": "assets/characters/salah/bighead.webp",
    "moves": {
      "eLabel": "DUMBBELL",
      "qLabel": "WEIGHT PLATE",
      "sp1Label": "CHARISMA",
      "sp2Label": "TWIN DUMBBELL",
      "ultLabel": "BARBELL SLAM"
    },
    "anims": {
      "idle": {
        "frames": 2,
        "fps": 3.2,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/idle.webp"
      },
      "angry_idle": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/angry_idle.webp"
      },
      "walk_fwd": {
        "frames": 2,
        "fps": 6,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/walk_fwd.webp"
      },
      "walk_bwd": {
        "frames": 2,
        "fps": 5.5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/walk_bwd.webp"
      },
      "crouch": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/crouch.webp"
      },
      "jump": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/jump.webp"
      },
      "guard": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/guard.webp"
      },
      "light": {
        "frames": 3,
        "fps": 7,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/light.webp",
        "frameDurations": [
          0.09,
          0.22,
          0.13
        ]
      },
      "heavy": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/heavy.webp",
        "frameDurations": [
          0.16,
          0.34,
          0.22
        ]
      },
      "throw": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/throw.webp",
        "frameDurations": [
          0.1,
          0.32,
          0.16
        ]
      },
      "hit": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/hit.webp"
      },
      "capture": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/capture.webp"
      },
      "knockdown": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/knockdown.webp",
        "frameDurations": [
          0.3,
          0.85
        ]
      },
      "recover": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/recover.webp",
        "frameDurations": [
          0.3,
          0.22
        ]
      },
      "victory": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/victory.webp"
      },
      "special1": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/special1.webp",
        "frameDurations": [
          0.28,
          0.78,
          0.28
        ]
      },
      "special2": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/special2.webp",
        "frameDurations": [
          0.28,
          0.76,
          0.3
        ]
      },
      "ultimate": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/salah/anims/ultimate.webp",
        "frameDurations": [
          0.34,
          0.92,
          0.56
        ]
      }
    }
  },
  "tamer": {
    "id": "tamer",
    "name": "ABDELRAHMAN TAMER",
    "role": "THE SILENT AUTHORITY",
    "portrait": "assets/characters/tamer/portrait.webp",
    "bighead": "assets/characters/tamer/bighead.webp",
    "moves": {
      "eLabel": "CALCULATOR",
      "qLabel": "DICTIONARY",
      "sp1Label": "RED AUDIT",
      "sp2Label": "5 LANGUAGES",
      "ultLabel": "VIP CARD"
    },
    "anims": {
      "idle": {
        "frames": 2,
        "fps": 3.2,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/idle.webp"
      },
      "angry_idle": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/angry_idle.webp"
      },
      "walk_fwd": {
        "frames": 2,
        "fps": 6,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/walk_fwd.webp"
      },
      "walk_bwd": {
        "frames": 2,
        "fps": 5.5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/walk_bwd.webp"
      },
      "crouch": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/crouch.webp"
      },
      "jump": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/jump.webp"
      },
      "guard": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/guard.webp"
      },
      "light": {
        "frames": 3,
        "fps": 7,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/light.webp",
        "frameDurations": [
          0.09,
          0.22,
          0.13
        ]
      },
      "heavy": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/heavy.webp",
        "frameDurations": [
          0.16,
          0.34,
          0.22
        ]
      },
      "throw": {
        "frames": 3,
        "fps": 5,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/throw.webp",
        "frameDurations": [
          0.1,
          0.32,
          0.16
        ]
      },
      "hit": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/hit.webp"
      },
      "capture": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/capture.webp"
      },
      "knockdown": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/knockdown.webp",
        "frameDurations": [
          0.3,
          0.85
        ]
      },
      "recover": {
        "frames": 2,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/recover.webp",
        "frameDurations": [
          0.28,
          0.22
        ]
      },
      "victory": {
        "frames": 1,
        "fps": 4,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/victory.webp"
      },
      "special1": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/special1.webp",
        "frameDurations": [
          0.28,
          0.78,
          0.28
        ]
      },
      "special2": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/special2.webp",
        "frameDurations": [
          0.28,
          0.78,
          0.28
        ]
      },
      "ultimate": {
        "frames": 3,
        "fps": 3,
        "w": 440,
        "h": 320,
        "src": "assets/characters/tamer/anims/ultimate.webp",
        "frameDurations": [
          0.36,
          1.05,
          0.56
        ]
      }
    }
  }
};

export const ALL_ANIM_KEYS: readonly AnimKey[] = ["idle","angry_idle","walk_fwd","walk_bwd","crouch","jump","guard","light","heavy","throw","hit","capture","knockdown","recover","victory","special1","special2","ultimate"];
