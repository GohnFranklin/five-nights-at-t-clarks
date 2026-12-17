export const CONFIG = {
  nightDurationSeconds: 420,
  cameras: {
    CAM01: { label: "CAM 01 — AMPHITHEATER", image: "amphnight.jpg", objectPosition: "50% 62%", static: 0.84 },
    CAM2A: { label: "CAM 02A — TACK'S CLASS", image: "tackclass.jpg.jpeg", objectPosition: "50% 53%", static: 0.92 },
    CAM2B: { label: "CAM 02B — BIG GYM", image: "biggymv2.jpg", objectPosition: "50% 52%", static: 1.05 },
    CAM03: { label: "CAM 03 — SMALL GYM", image: "gymv2.jpg", objectPosition: "50% 52%", static: 1.1 },
    CAM04: { label: "CAM 04 — LIBRARY", image: "libraryv2.jpg", objectPosition: "50% 55%", static: 0.9 },
    CAM05: { label: "CAM 05 — DINING", image: "diningv2.jpg", objectPosition: "50% 53%", static: 0.96 },
    CAM06: { label: "CAM 06 — HALLWAY", image: "hallwayv2.jpg", objectPosition: "50% 50%", static: 1.16 }
  },
  power: {
    idlePerSecond: 0.07,
    closedDoorPerSecond: 0.08,
    lightPerSecond: 0.09,
    camerasPerSecond: 0.115,
    extraPerSystem: 0.32,
    nightScale: [1, 1.05, 1.1, 1.16, 1.22],
    outageFirstStep: [4, 7],
    outageStep: [3.5, 6]
  },
  door: { blockedSeconds: 15, tclarkWarningSeconds: [3, 12], otherAttackSeconds: [2.2, 4.4] },
  characters: {
    tclark: {
      name: "TClark", side: "left", camera: "tclark.jpg", doorway: "tclark.jpg", home: "CAM01",
      route: ["CAM01", "CAM2B", "CAM04", "CAM06", "LEFT_DOOR"],
      movement: {
        1: { interval: [22, 39], chance: 0.62 },
        2: { interval: [18, 32], chance: 0.71 },
        3: { interval: [14, 26], chance: 0.8 },
        4: { interval: [11, 21], chance: 0.87 },
        5: { interval: [8, 17], chance: 0.93 }
      },
      cameraPlacement: {
        CAM01: { x: 48, bottom: 29, height: 21, opacity: 0.88, brightness: 0.72, contrast: 1.13, saturation: 0.68 },
        CAM2A: { x: 78, bottom: 13, height: 31, opacity: 0.76, brightness: 0.52, contrast: 1.2, saturation: 0.62 },
        CAM2B: { x: 80, bottom: 13, height: 35, opacity: 0.86, brightness: 0.62, contrast: 1.2, saturation: 0.7 },
        CAM03: { x: 80, bottom: 15, height: 37, opacity: 0.84, brightness: 0.6, contrast: 1.2, saturation: 0.68 },
        CAM04: { x: 20, bottom: 9, height: 41, opacity: 0.86, brightness: 0.58, contrast: 1.22, saturation: 0.7 },
        CAM05: { x: 78, bottom: 17, height: 36, opacity: 0.84, brightness: 0.58, contrast: 1.2, saturation: 0.66 },
        CAM06: { x: 52, bottom: 18, height: 42, opacity: 0.9, brightness: 0.72, contrast: 1.16, saturation: 0.72 }
      }
    },
    tack: {
      name: "Tack", side: "left", camera: "tack.jpg", doorway: "tackjs.jpg", home: "CAM2A",
      graph: {
        CAM01: ["CAM2A", "CAM03"],
        CAM2A: ["CAM2B", "CAM03", "CAM04"],
        CAM2B: ["CAM2A", "CAM04", "CAM03", "CAM06"],
        CAM03: ["CAM01", "CAM05", "CAM2A", "CAM2B"],
        CAM04: ["CAM2B", "CAM06", "CAM05", "CAM2A"],
        CAM05: ["CAM03", "CAM06", "CAM04"],
        CAM06: ["CAM04", "CAM05", "LEFT_DOOR"]
      },
      movement: {
        1: { interval: [27, 51], chance: 0.49 },
        2: { interval: [22, 43], chance: 0.62 },
        3: { interval: [17, 35], chance: 0.74 },
        4: { interval: [13, 29], chance: 0.84 },
        5: { interval: [10, 23], chance: 0.92 }
      },
      cameraPlacement: {
        CAM01: { x: 56, bottom: 30, height: 20, opacity: 0.86, brightness: 0.65, contrast: 1.12, saturation: 0.62 },
        CAM2A: { x: 43, bottom: 12, height: 34, opacity: 0.9, brightness: 0.74, contrast: 1.12, saturation: 0.72 },
        CAM2B: { x: 18, bottom: 11, height: 31, opacity: 0.86, brightness: 0.58, contrast: 1.2, saturation: 0.64 },
        CAM03: { x: 72, bottom: 14, height: 30, opacity: 0.82, brightness: 0.58, contrast: 1.18, saturation: 0.62 },
        CAM04: { x: 75, bottom: 8, height: 38, opacity: 0.84, brightness: 0.55, contrast: 1.22, saturation: 0.64 },
        CAM05: { x: 23, bottom: 18, height: 31, opacity: 0.82, brightness: 0.56, contrast: 1.18, saturation: 0.62 },
        CAM06: { x: 39, bottom: 18, height: 34, opacity: 0.88, brightness: 0.68, contrast: 1.16, saturation: 0.66 }
      }
    },
    kelly: {
      name: "Kelly", side: "right", camera: "kelly.jpg", doorway: "kellyjs.jpeg", home: "CAM01",
      route: ["CAM01", "CAM03", "CAM05", "CAM06", "RIGHT_DOOR"],
      lateStart: { 1: 0.82, 2: 0.78, 3: 0.68, 4: 0.57, 5: 0.44 },
      movement: {
        1: { interval: [26, 48], chance: 0.25 },
        2: { interval: [22, 42], chance: 0.38 },
        3: { interval: [18, 35], chance: 0.58 },
        4: { interval: [14, 29], chance: 0.74 },
        5: { interval: [10, 23], chance: 0.86 }
      },
      cameraPlacement: {
        CAM01: { x: 41, bottom: 31, height: 20, opacity: 0.86, brightness: 0.78, contrast: 1.1, saturation: 0.65 },
        CAM2A: { x: 80, bottom: 12, height: 31, opacity: 0.76, brightness: 0.5, contrast: 1.18, saturation: 0.6 },
        CAM2B: { x: 84, bottom: 12, height: 31, opacity: 0.84, brightness: 0.58, contrast: 1.18, saturation: 0.6 },
        CAM03: { x: 88, bottom: 15, height: 32, opacity: 0.84, brightness: 0.6, contrast: 1.16, saturation: 0.62 },
        CAM04: { x: 82, bottom: 10, height: 39, opacity: 0.84, brightness: 0.56, contrast: 1.2, saturation: 0.64 },
        CAM05: { x: 82, bottom: 19, height: 33, opacity: 0.84, brightness: 0.56, contrast: 1.16, saturation: 0.62 },
        CAM06: { x: 62, bottom: 18, height: 36, opacity: 0.88, brightness: 0.7, contrast: 1.14, saturation: 0.68 }
      }
    },
    bonomi: {
      name: "Bonomi", side: "left", camera: "bonomi.jpg", doorway: "bonomi.jpg", home: "CAM03",
      cameraPlacement: {
        CAM03: { x: 17, bottom: 13, height: 37, opacity: 0.78, brightness: 0.47, contrast: 1.25, saturation: 0.55 },
        CAM06: { x: 39, bottom: 17, height: 44, opacity: 0.82, brightness: 0.52, contrast: 1.2, saturation: 0.58 }
      }
    }
  },
  voice: {
    minusByNight: ["minus points.mp3", "minuspoints.mp3", "oh minus points.mp3", "more minus points.mp3", "more minus points.mp3"],
    warningByNight: ["you fail.mp3", "oh you fail.mp3", "oh no you fail2.mp3", "oh no.mp3", "hello.mp3"],
    otherDoorWarning: { tack: "tackvl.mp3" },
    openings: ["get in your seat.mp3", "get to work.mp3"],
    random: ["calm down.mp3", "hello2.mp3", "oh hello.mp3", "oh yah.mp3", "ok.mp3", "ok2.mp3"],
    preVictory: "oh good job.mp3",
    optionalUnassigned: ["dont be a moron.mp3", "logoutlogout.mp3", "oh no you fail.mp3", "get to work2.mp3"],
    farCooldown: [27, 39],
    midCooldown: [16, 25],
    nearCooldown: [8, 14],
    distance: {
      CAM01: { volume: 0.19, echo: 0.9, cutoff: 2200 },
      CAM2A: { volume: 0.28, echo: 0.8, cutoff: 2500 },
      CAM2B: { volume: 0.32, echo: 0.77, cutoff: 3000 },
      CAM02: { volume: 0.32, echo: 0.77, cutoff: 3000 },
      CAM03: { volume: 0.34, echo: 0.76, cutoff: 3000 },
      CAM04: { volume: 0.53, echo: 0.58, cutoff: 4300 },
      CAM05: { volume: 0.51, echo: 0.59, cutoff: 4200 },
      CAM06: { volume: 0.81, echo: 0.34, cutoff: 7200 },
      DOOR: { volume: 0.9, echo: 0.27, cutoff: 8200 }
    }
  },
  ambient: {
    recordings: { wind: "wind.mp3", pipes: "pipes.mp3" },
    cueInterval: [9, 17],
    cameraBurstInterval: [28, 50],
    officeFlickerInterval: [25, 60]
  },
  retreatCooldown: [8, 18]
};

export const AUDIO_FILES = [
  "calm down.mp3", "get in your seat.mp3", "get to work.mp3", "hello.mp3", "hello2.mp3",
  "minus points.mp3", "minuspoints.mp3", "more minus points.mp3", "oh good job.mp3", "oh hello.mp3",
  "oh minus points.mp3", "oh no.mp3", "oh no you fail2.mp3", "oh yah.mp3", "oh you fail.mp3",
  "ok.mp3", "ok2.mp3", "you fail.mp3", "tackvl.mp3", "scream.mp3", "wind.mp3", "pipes.mp3"
];

export const randomBetween = range => range[0] + Math.random() * (range[1] - range[0]);
