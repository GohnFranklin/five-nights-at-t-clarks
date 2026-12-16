import { CONFIG, AUDIO_FILES, randomBetween } from "./config.js";
import { AudioDirector } from "./audio.js";
import { loadSettings, saveSettings, loadProgress, saveProgress, freshProgress, makeSaveBundle, validateSaveBundle } from "./save.js";

const $ = id => document.getElementById(id);
const screens = {
  menu: $("menuScreen"), intro: $("introScreen"), settings: $("settingsScreen"),
  customNight: $("customNightScreen"), game: $("gameScreen"), over: $("gameOverScreen"),
  victory: $("victoryScreen"), final: $("finalScreen"), ending: $("endingVideoScreen"), extraCredit: $("extraCreditScreen")
};
const cameraFiles = {};
for (const [id, camera] of Object.entries(CONFIG.cameras)) cameraFiles[id] = "assets/images/" + camera.image;
const officeFiles = {
  "open-open": "assets/images/TClass.jpg",
  "closed-open": "assets/images/TClasslc.jpg",
  "open-closed": "assets/images/TClassrc.jpg",
  "closed-closed": "assets/images/TClassbc.jpg"
};
const meta = CONFIG.characters;
let settings = loadSettings();
let progress = loadProgress();
let run = null;
let screenName = "menu";
let introPhase = 0;
let introTimeout = null;
let debugOpen = false;
let lastFrame = performance.now();
let voiceFiles = [];
const diagnostics = [];
const diagnosticKeys = new Set();
const debugLevelSelection = { tclark: 6, tack: 6, kelly: 6, bonomi: 6 };
const audio = new AudioDirector(files => { voiceFiles = files; renderDebug(); });
audio.setSettings(settings);
const cameraOrder = ["CAM01", "CAM2A", "CAM2B", "CAM03", "CAM04", "CAM05", "CAM06"];
const doorRooms = { left: "LEFT_DOOR", right: "RIGHT_DOOR" };
const cameraAndDoorRooms = new Set([...cameraOrder, "LEFT_DOOR", "RIGHT_DOOR"]);

function preloadImages() {
  const names = new Set(["TClass.jpg", "TClasslc.jpg", "TClassrc.jpg", "TClassbc.jpg", "amphnight.jpg"]);
  for (const character of Object.values(meta)) {
    names.add(character.camera);
    names.add(character.doorway);
  }
  for (const camera of Object.values(CONFIG.cameras)) names.add(camera.image);
  for (const name of names) {
    const image = new Image();
    image.src = "assets/images/" + name;
    image.onerror = () => addDiagnostic("Missing image: " + name);
  }
}

function preloadAudio() {
  audio.preload([...CONFIG.voice.openings, ...CONFIG.voice.minusByNight, ...CONFIG.voice.warningByNight,
    ...CONFIG.voice.random, ...Object.values(CONFIG.voice.otherDoorWarning), CONFIG.voice.preVictory,
    "scream.mp3", ...Object.values(CONFIG.ambient.recordings)]);
}

function addDiagnostic(message, key = message) {
  const clean = String(message || "Unknown error").slice(0, 240);
  if (diagnosticKeys.has(key)) return;
  diagnosticKeys.add(key);
  if (diagnosticKeys.size > 40) diagnosticKeys.delete(diagnosticKeys.values().next().value);
  diagnostics.push(new Date().toLocaleTimeString() + " " + clean);
  if (diagnostics.length > 12) diagnostics.shift();
  if (debugOpen) renderDebug();
}

function showScreen(name) {
  screenName = name;
  for (const [key, element] of Object.entries(screens)) element.hidden = key !== name;
}

function random(range) {
  return randomBetween(range);
}

function currentChar(id) {
  if (id === "bonomi") return run?.bonomi;
  return run?.characters.find(character => character.id === id);
}

function updateContinue() {
  const button = $("continueBtn");
  button.disabled = !progress.hasSave;
  button.style.opacity = progress.hasSave ? "1" : "0.42";
  $("customNightBtn").hidden = progress.completedNight < 5;
  $("continueHint").textContent = progress.hasSave
    ? (progress.finalComplete ? "Five nights completed" : "Next shift: Night " + Math.min(5, progress.unlockedNight))
    : "No saved game";
}

function setSaveStatus(message, isError = false) {
  const status = $("saveStatus");
  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function exportSaveFile() {
  const content = JSON.stringify(makeSaveBundle(progress, settings), null, 2);
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "tclarks-save.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setSaveStatus("Save file exported. Keep a copy on your USB drive.");
}

async function importSaveFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error("Save file is too large.");
    const imported = validateSaveBundle(JSON.parse(await file.text()));
    if (!imported) throw new Error("Save file is invalid or unsupported.");
    progress = imported.progress;
    settings = imported.settings;
    saveProgress(progress);
    saveSettings(settings);
    audio.setSettings(settings);
    applySettingsUI();
    updateContinue();
    setSaveStatus("Save imported. Continue is ready.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not import this save.";
    addDiagnostic("Save import failed: " + message);
    setSaveStatus(message + " Your current progress was not changed.", true);
  } finally {
    event.target.value = "";
  }
}

function toggleMenuGlitch() {
  const characters = [...document.querySelectorAll(".menu-character")];
  const character = characters[Math.floor(Math.random() * characters.length)];
  character.classList.add("flicker");
  $("menuGlitch").classList.add("flash");
  setTimeout(() => character.classList.remove("flicker"), 450);
  setTimeout(() => $("menuGlitch").classList.remove("flash"), 400);
}

function distance(character) {
  if (character.room.endsWith("_DOOR")) return 4;
  return { CAM01: 0, CAM2A: 1, CAM2B: 1, CAM02: 1, CAM03: 1, CAM04: 2, CAM05: 2, CAM06: 3 }[character.room] ?? 0;
}

function voiceMix(character) {
  const location = character.room.endsWith("_DOOR") ? "DOOR" : character.room;
  return { ...CONFIG.voice.distance[location], token: location };
}

function imageFor(character, atDoor = false) {
  return "assets/images/" + (atDoor ? meta[character.id].doorway : meta[character.id].camera);
}

function updateOfficeBackground() {
  if (!run) return;
  const left = run.doors.left ? "closed" : "open";
  const right = run.doors.right ? "closed" : "open";
  const state = left + "-" + right;
  const background = $("officeBackground");
  if (background.dataset.state !== state) {
    background.dataset.state = state;
    background.src = officeFiles[state];
  }
}

function updateDoorSprites() {
  if (!run) return;
  for (const side of ["left", "right"]) {
    const light = $(side + "DoorLight");
    const box = $(side + "Doorway");
    const characters = [...run.characters, run.bonomi].filter(item => item.room === doorRooms[side]);
    const lit = !run.powerOut && run.lights[side];
    light.hidden = !lit;
    const doorOpen = !run.doors[side];
    const showCharacters = doorOpen && lit ? characters : [];
    const showCharacter = showCharacters.length > 0;
    box.hidden = !showCharacter;
    box.classList.remove("is-closed");
    const signature = showCharacters.map(character => character.id).join(":");
    if (box.dataset.signature === signature) continue;
    box.dataset.signature = signature;
    box.replaceChildren();
    for (const character of showCharacters) {
      const image = document.createElement("img");
      image.src = imageFor(character, true);
      image.alt = meta[character.id].name + " waiting outside the " + side + " doorway";
      box.appendChild(image);
    }
  }
}

function syncCameraFigures() {
  const box = $("cameraCharacters");
  const characters = run
    ? [...run.characters, ...(run.bonomi?.room === run.selectedCamera && run.bonomi.stage > 0 ? [run.bonomi] : [])]
      .filter(character => character.room === run.selectedCamera && character.room.startsWith("CAM"))
    : [];
  const signature = (run?.selectedCamera || "") + ":" + characters.map(character =>
    character.id + (character.id === "bonomi" ? "-" + character.stage + "-" + character.mode : "")).join(",");
  if (box.dataset.signature === signature) return;
  box.dataset.signature = signature;
  box.replaceChildren();
  for (const character of characters) {
    const placement = meta[character.id].cameraPlacement[run.selectedCamera];
    const image = document.createElement("img");
    image.className = "camera-figure " + character.id;
    if (character.id === "bonomi") image.classList.add("stage-" + character.stage);
    image.src = imageFor(character);
    image.alt = meta[character.id].name + " in " + CONFIG.cameras[run.selectedCamera].label;
    image.style.left = placement.x + "%";
    image.style.bottom = placement.bottom + "%";
    image.style.height = placement.height + "%";
    image.style.opacity = placement.opacity;
    image.style.setProperty("--figure-opacity", placement.opacity);
    image.style.filter = "brightness(" + placement.brightness + ") contrast(" + placement.contrast
      + ") saturate(" + placement.saturation + ") drop-shadow(0 3px 7px rgba(0,0,0,.9))";
    image.style.animationDelay = (characters.indexOf(character) * 0.8) + "s";
    box.appendChild(image);
  }
}

function updateCamera() {
  if (!run) return;
  $("cameraMonitor").hidden = !run.cameras || run.powerOut || run.blackout;
  $("cameraPicture").classList.toggle("monitoring", run.cameras && !run.powerOut && !run.blackout);
  audio.setCameraMode(run.cameras && !run.powerOut && !run.blackout);
  $("cameraBtn").setAttribute("aria-pressed", String(run.cameras));
  $("cameraBtn").firstChild.textContent = run.cameras ? "CLOSE CAMERAS " : "OPEN CAMERAS ";
  $("cameraStatus").textContent = run.powerOut ? "CAMERAS: OFFLINE" : "CAMERAS: " + (run.cameras ? "UP" : "DOWN");
  const background = $("cameraBackground");
  const camera = CONFIG.cameras[run.selectedCamera];
  const src = cameraFiles[run.selectedCamera];
  if (background.dataset.source !== src) {
    background.src = src;
    background.dataset.source = src;
    background.style.objectPosition = camera.objectPosition;
    $("cameraPicture").dataset.camera = run.selectedCamera;
  }
  const foreground = $("cameraForeground");
  foreground.classList.toggle("active", run.selectedCamera === "CAM03");
  foreground.style.backgroundImage = run.selectedCamera === "CAM03" ? 'url("assets/images/gymv2.jpg")' : "none";
  foreground.style.backgroundPosition = camera.objectPosition;
  $("cameraLabel").textContent = camera.label;
  document.querySelectorAll(".map-node").forEach(button => button.classList.toggle("active", button.dataset.camera === run.selectedCamera));
  syncCameraFigures();
}

function renderControls() {
  if (!run) return;
  const controlsDisabled = run.powerOut || run.blackout;
  for (const side of ["left", "right"]) {
    const door = $(side + "DoorBtn");
    const light = $(side + "LightBtn");
    door.disabled = controlsDisabled;
    light.disabled = controlsDisabled;
    door.setAttribute("aria-pressed", String(run.doors[side]));
    light.setAttribute("aria-pressed", String(run.lights[side]));
    door.setAttribute("aria-label", (run.doors[side] ? "Open" : "Close") + " the " + side + " red door button");
    light.setAttribute("aria-label", (run.lights[side] ? "Turn off" : "Turn on") + " the " + side + " white light button");
  }
  $("cameraBtn").disabled = controlsDisabled;
  $("blackoutOverlay").hidden = !run.blackout;
  updateOfficeBackground();
  updateDoorSprites();
  updateCamera();
}

function clockText() {
  const hour = Math.min(5, Math.floor(run.elapsed / CONFIG.nightDurationSeconds * 6));
  return (hour === 0 ? 12 : hour) + ":00 AM";
}

function renderHud() {
  if (!run) return;
  const power = Math.ceil(run.power);
  $("nightLabel").textContent = "NIGHT " + run.night;
  $("clockLabel").textContent = clockText();
  $("powerValue").textContent = power + "%";
  $("powerBar").style.width = Math.max(0, run.power) + "%";
  $("powerBar").style.background = run.power < 20 ? "#b93b2e" : "#d8d4c6";
  const active = (run.doors.left ? 1 : 0) + (run.doors.right ? 1 : 0)
    + (run.lights.left ? 1 : 0) + (run.lights.right ? 1 : 0) + (run.cameras ? 1 : 0);
  $("usageLabel").textContent = "USAGE " + "▮".repeat(Math.min(5, 1 + active));
  $("dangerStatus").textContent = run.powerOut ? "SYSTEMS OFFLINE" : "LISTEN FOR MOVEMENT";
  $("powerOutOverlay").hidden = !run.powerOut;
  $("officeBackground").style.filter = run.powerOut ? "brightness(.12)" : "";
  renderControls();
  renderDebug();
}

function nightRamp() {
  return Math.max(0, Math.min(1, (run.elapsed / CONFIG.nightDurationSeconds - 0.3) / 0.7));
}

function movementFor(character) {
  if (run.customNight) {
    const level = Number((run.debugOnly ? run.debugLevels : settings.customNight)?.[character.id] ?? 6);
    if (level <= 0) return { chance: 0, interval: [90, 120] };
    const shape = {
      tclark: { chance: .18, gain: .77, base: 98, rate: 3.7 },
      tack: { chance: .18, gain: .72, base: 106, rate: 3.9 },
      kelly: { chance: .08, gain: .7, base: 102, rate: 3.5 },
      bonomi: { chance: .1, gain: .74, base: 96, rate: 3.5 }
    }[character.id];
    const ramp = nightRamp();
    return {
      chance: Math.min(.96, shape.chance + shape.gain * level / 20 + .08 * ramp),
      interval: [Math.max(8, shape.base - shape.rate * level) * (1 - .14 * ramp), Math.max(14, shape.base + 14 - shape.rate * level) * (1 - .14 * ramp)]
    };
  }
  const profile = meta[character.id].movement[run.night];
  const ramp = nightRamp();
  return {
    chance: Math.min(0.985, profile.chance + 0.12 * ramp),
    interval: profile.interval.map(seconds => seconds * (1 - 0.2 * ramp))
  };
}

function makeCharacter(id) {
  return { id, room: meta[id].home || "CAM01", mode: "roaming", nextThink: 0, attackAt: null, attackLineDone: true, blockedUntil: null, roomSince: 0, lastWarning: false };
}

function startNight(night, customNight = false, debugOnly = false) {
  preloadAudio();
  audio.unlock();
  audio.setBlackoutMultiplier(1);
  audio.setCameraMode(false);
  const blackoutRolled = Math.random() < 1 / 25;
  run = {
    night, elapsed: 0, power: 100, doors: { left: false, right: false }, lights: { left: false, right: false },
    cameras: false, selectedCamera: "CAM01", powerOut: false, outageNextStep: null,
    preVictoryAt: CONFIG.nightDurationSeconds - random([3, 12]), preVictoryPlayed: false, ended: false,
    customNight, debugOnly, debugLevels: { ...debugLevelSelection }, aiTicks: 0, blackoutAiTicks: 0, tackVoiceReadyAt: random([34, 62]),
    characters: ["tclark", "tack", "kelly"].map(id => makeCharacter(id)), nextVoiceAt: random([18, 28]),
    bonomi: { id: "bonomi", room: "CAM03", mode: "emerging", stage: 0,
      nextStageAt: random(customNight ? [30, 70] : [75, 115]), sprintAt: null, sprintStartedAt: null, nextFootstepAt: 0,
      returnAt: null, bangUntil: null, nextBangAt: null },
    blackoutRolled, blackoutTriggerAt: blackoutRolled ? random([45, 320]) : Infinity,
    blackoutTriggered: false, blackout: false, blackoutUntil: null,
    ambientNextAt: random([8, 18]), cameraBurstAt: random([15, 32]), officeFlickerAt: random([24, 50]),
    cameraAnomalyAt: random([90, 160])
  };
  run.characters.forEach(character => { scheduleThink(character); });
  if (!customNight && !debugOnly) {
    progress.hasSave = true;
    progress.currentNight = night;
    progress.unlockedNight = Math.max(progress.unlockedNight, night);
    saveProgress(progress);
  }
  $("officeAlert").hidden = true;
  $("jumpscareLayer").hidden = true;
  $("jumpscareLayer").className = "jumpscare-layer";
  $("blackoutMessage").textContent = "";
  $("officeFlicker").classList.remove("pulse");
  showScreen("game");
  renderHud();
  if (settings.fullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (night <= 3 && (night === 1 || Math.random() < 0.72)) {
    setTimeout(() => audio.play(CONFIG.voice.openings[0], { category: "voice", volume: 0.58, echo: 0.55, priority: 2 }), 700);
    setTimeout(() => audio.play(CONFIG.voice.openings[1], { category: "voice", volume: 0.62, echo: 0.42, priority: 2 }), 3000);
  }
}

function startIntroFallback() {
  if (introPhase !== 1) return;
  clearTimeout(introTimeout);
  $("introVideo").pause();
  screens.intro.classList.add("is-fallback", "is-walking");
  introTimeout = setTimeout(beginLetterHold, 3600);
}

function beginLetterHold() {
  if (introPhase !== 1) return;
  clearTimeout(introTimeout);
  introPhase = 2;
  $("introVideo").pause();
  screens.intro.classList.add("is-letter-hold");
  $("introCaption").hidden = true;
  $("letterHold").hidden = false;
  const deadline = performance.now() + 8000;
  const finish = () => {
    if (introPhase !== 2) return;
    const remaining = deadline - performance.now();
    if (remaining > 0) {
      introTimeout = setTimeout(finish, remaining);
      return;
    }
    introPhase = 0;
    progress.introSeen = true;
    saveProgress(progress);
    startNight(1);
  };
  introTimeout = setTimeout(finish, 8000);
}

function startNewGame() {
  preloadAudio();
  audio.stopVoices();
  progress = freshProgress();
  saveProgress(progress);
  updateContinue();
  run = null;
  introPhase = 1;
  clearTimeout(introTimeout);
  screens.intro.classList.remove("is-fallback", "is-walking", "is-letter-hold");
  $("letterHold").hidden = true;
  $("introCaption").hidden = false;
  showScreen("intro");
  audio.unlock();

  const video = $("introVideo");
  video.pause();
  try { video.currentTime = 0; } catch {}
  video.load();
  const playback = video.play();
  if (playback) playback.catch(startIntroFallback);
  introTimeout = setTimeout(() => {
    if (introPhase === 1 && video.currentTime < 0.15) startIntroFallback();
  }, 5000);
}

function continueGame() {
  preloadAudio();
  if (!progress.hasSave) return;
  audio.unlock();
  if (progress.finalComplete) {
    showScreen("final");
    return;
  }
  startNight(Math.max(1, Math.min(5, progress.unlockedNight || progress.currentNight)));
}

function beginBlocked(character) {
  const side = meta[character.id].side;
  if (!run.doors[side] || character.mode === "waiting") return;
  if (character.id === "tclark") audio.stopVoices();
  character.mode = "waiting";
  character.attackAt = null;
  character.attackLineDone = false;
  character.blockedUntil = run.elapsed + CONFIG.door.blockedSeconds;
  character.lastWarning = false;
  $("officeAlert").hidden = true;
}

function beginDoorAttack(character) {
  if (!run || run.ended || character.room !== doorRooms[meta[character.id].side]) return;
  const side = meta[character.id].side;
  if (run.doors[side]) {
    beginBlocked(character);
    return;
  }
  if (character.mode === "warning") return;
  character.mode = "warning";
  character.attackLineDone = false;
  if (character.id === "tclark") {
    character.attackAt = run.elapsed + random(CONFIG.door.tclarkWarningSeconds);
    const mix = voiceMix(character);
    audio.play(CONFIG.voice.warningByNight[run.night - 1], { category: "voice", ...mix, priority: 10,
      onEnded: () => { if (run && character.mode === "warning") character.attackLineDone = true; } }).then(handle => {
        if (handle === null && run && character.mode === "warning") character.attackLineDone = true;
      });
  } else {
    character.attackAt = run.elapsed + random(CONFIG.door.otherAttackSeconds);
    const file = character.id === "tack" ? CONFIG.voice.otherDoorWarning.tack : null;
    if (file && run.elapsed >= run.tackVoiceReadyAt) {
      run.tackVoiceReadyAt = run.elapsed + random([36, 64]);
      audio.play(file, { category: "voice", volume: .78, echo: .22, priority: 9,
        onEnded: () => { if (run && character.mode === "warning") character.attackLineDone = true; } }).then(handle => {
          if (handle === null && run && character.mode === "warning") character.attackLineDone = true;
        });
    }
    else character.attackLineDone = true;
  }
}

function retreat(character) {
  character.room = meta[character.id].home || "CAM01";
  character.mode = "roaming";
  character.attackAt = null;
  character.attackLineDone = true;
  character.blockedUntil = null;
  character.roomSince = run.elapsed;
  character.nextThink = run.elapsed + random(CONFIG.retreatCooldown);
  if (character.id === "tclark") audio.stopVoice();
}

function triggerJumpscare(id) {
  if (!run || run.ended) return;
  run.ended = true;
  run.cameras = false;
  run.blackout = false;
  audio.setBlackoutMultiplier(1);
  audio.setCameraMode(false);
  audio.stopVoices();
  audio.stopAll();
  $("jumpscareImage").src = "assets/images/" + meta[id].doorway;
  $("jumpscareImage").alt = meta[id].name;
  $("jumpscareLayer").className = "jumpscare-layer scare-" + id;
  $("jumpscareLayer").hidden = false;
  let screamEnded = false;
  audio.playJumpscare(id, () => {
    screamEnded = true;
    finishJumpscare(id);
  });
  renderControls();
  setTimeout(() => { if (!screamEnded && run?.ended) finishJumpscare(id); }, 6000);
}

function finishJumpscare(id) {
  if (!run?.ended || screenName === "over") return;
  $("lossMessage").textContent = meta[id].name + " found the office.";
  showScreen("over");
}

function characterAtDoor(side) {
  return [...(run?.characters || []), ...(run?.bonomi ? [run.bonomi] : [])].find(character => character.room === doorRooms[side]);
}

function toggleDoor(side) {
  if (!run || run.powerOut || run.blackout || run.ended) return;
  run.doors[side] = !run.doors[side];
  const bonomiTravel = run.bonomi?.mode === "sprinting" ? run.elapsed - run.bonomi.sprintStartedAt : 0;
  const leftDoorClosedEarly = run.bonomi?.mode !== "sprinting" || bonomiTravel < 4.5;
  if (side === "left" && run.bonomi && !run.bonomi.room.endsWith("_DOOR") && run.bonomi.stage > 0
      && run.doors.left && leftDoorClosedEarly && ["emerging", "revealed", "sprinting"].includes(run.bonomi.mode)) {
    beginBonomiRetreat();
  }
  const character = characterAtDoor(side);
  if (character) {
    if (character.id === "bonomi") {
      if (run.doors[side]) startBonomiDoorBang();
      else triggerJumpscare("bonomi");
    } else if (run.doors[side]) beginBlocked(character);
    else if (character.mode === "waiting" && run.elapsed < character.blockedUntil) triggerJumpscare(character.id);
    else if (character.mode === "waiting") retreat(character);
    else if (character.mode === "approach") beginDoorAttack(character);
  }
  renderHud();
}

function toggleLight(side) {
  if (!run || run.powerOut || run.blackout || run.ended) return;
  run.lights[side] = !run.lights[side];
  renderControls();
}

function cameraTransition(burst = 0.065) {
  $("staticOverlay").classList.add("active");
  audio.playStatic({ volume: burst });
  setTimeout(() => $("staticOverlay").classList.remove("active"), 230);
}

function toggleCameras() {
  if (!run || run.powerOut || run.blackout || run.ended) return;
  run.cameras = !run.cameras;
  renderControls();
  cameraTransition();
}

function selectCamera(id) {
  if (!CONFIG.cameras[id]) { addDiagnostic("Camera navigation requested an unknown camera: " + id); return; }
  if (!run || !run.cameras || run.powerOut || run.blackout) return;
  run.selectedCamera = id;
  renderControls();
  cameraTransition();
}

function scheduleThink(character) {
  const profile = movementFor(character);
  const interval = run.powerOut ? CONFIG.power.outageStep : profile.interval;
  character.nextThink = run.elapsed + random(interval);
}

function moveCharacter(character, forced = false) {
  if (!run || character.room.endsWith("_DOOR")) return;
  const config = meta[character.id];
  if (character.id === "kelly" && run.elapsed < CONFIG.nightDurationSeconds * config.lateStart[run.night]) {
    character.nextThink = CONFIG.nightDurationSeconds * config.lateStart[run.night] + random([4, 10]);
    return;
  }
  const movement = movementFor(character);
  if (!forced && !run.powerOut && Math.random() > movement.chance) {
    scheduleThink(character);
    return;
  }
  let next = null;
  if (character.id === "tack") {
    const options = config.graph[character.room] || [config.home];
    next = options[Math.floor(Math.random() * options.length)];
  } else {
    const index = config.route.indexOf(character.room);
    next = index < 0 ? config.route[0] : config.route[Math.min(index + 1, config.route.length - 1)];
  }
  if (!next) {
    scheduleThink(character);
    return;
  }
  character.room = next;
  character.mode = next.endsWith("_DOOR") ? "approach" : "roaming";
  character.roomSince = run.elapsed;
  if (character.id === "tack" && run.elapsed >= run.tackVoiceReadyAt && Math.random() < .48) {
    audio.play(CONFIG.voice.otherDoorWarning.tack, { category: "voice", volume: .67, echo: .3, priority: 2 });
    run.tackVoiceReadyAt = run.elapsed + random([36, 68]);
  }
  if (next.endsWith("_DOOR")) {
    const side = meta[character.id].side;
    if (run.doors[side]) beginBlocked(character);
    else beginDoorAttack(character);
  } else {
    scheduleThink(character);
  }
}

function resetBonomi() {
  if (!run?.bonomi) return;
  const bonomi = run.bonomi;
  bonomi.room = "CAM03";
  bonomi.mode = "emerging";
  bonomi.stage = 0;
  bonomi.nextStageAt = run.elapsed + random([48, 82]);
  bonomi.sprintAt = null;
  bonomi.sprintStartedAt = null;
  bonomi.nextFootstepAt = 0;
  bonomi.returnAt = null;
  bonomi.bangUntil = null;
  bonomi.nextBangAt = null;
  syncCameraFigures();
}

function beginBonomiRetreat() {
  if (!run?.bonomi || run.bonomi.mode === "retreating") return;
  const bonomi = run.bonomi;
  bonomi.room = "TRANSIT_LEFT";
  bonomi.mode = "retreating";
  bonomi.returnAt = run.elapsed + random([2.7, 4.1]);
  bonomi.sprintAt = null;
  bonomi.bangUntil = null;
  bonomi.nextBangAt = null;
  syncCameraFigures();
}

function startBonomiDoorBang() {
  if (!run?.bonomi || run.bonomi.mode === "banging") return;
  const bonomi = run.bonomi;
  bonomi.room = "LEFT_DOOR";
  bonomi.mode = "banging";
  bonomi.bangUntil = run.elapsed + 3.4;
  bonomi.nextBangAt = run.elapsed;
}

function updateBonomi() {
  if (!run?.bonomi || run.ended) return;
  const bonomi = run.bonomi;
  if (!(cameraAndDoorRooms.has(bonomi.room) || bonomi.room === "TRANSIT_LEFT")
      || !["emerging", "revealed", "sprinting", "retreating", "banging"].includes(bonomi.mode)) {
    addDiagnostic("Invalid AI state for Bonomi: " + bonomi.room + " / " + bonomi.mode,
      "invalid-state:bonomi:" + bonomi.room + ":" + bonomi.mode);
  }
  const level = Number((run.debugOnly ? run.debugLevels : settings.customNight)?.bonomi ?? 6);
  if (run.customNight && level === 0 && bonomi.mode === "emerging" && bonomi.stage === 0) return;
  if (bonomi.mode === "retreating") {
    if (run.elapsed >= bonomi.returnAt) {
      bonomi.room = "CAM03";
      bonomi.mode = "emerging";
      bonomi.stage = 0;
      bonomi.nextStageAt = run.elapsed + random([42, 68]);
      bonomi.sprintAt = null;
      bonomi.sprintStartedAt = null;
      bonomi.nextFootstepAt = 0;
      bonomi.returnAt = null;
      syncCameraFigures();
    }
    return;
  }
  if (bonomi.room === "CAM03" && run.doors.left && bonomi.stage > 0
      && ["emerging", "revealed", "sprinting"].includes(bonomi.mode)) {
    beginBonomiRetreat();
    return;
  }
  if (bonomi.room === "CAM03" && run.doors.left && bonomi.stage === 0) return;
  if (bonomi.room === "LEFT_DOOR") {
    if (!run.doors.left) triggerJumpscare("bonomi");
    else if (bonomi.mode !== "banging") startBonomiDoorBang();
    else if (run.elapsed >= bonomi.nextBangAt) {
      audio.playDoorBang(.72 + Math.random() * .16);
      bonomi.nextBangAt = run.elapsed + random([.65, .95]);
    }
    if (bonomi.mode === "banging" && run.elapsed >= bonomi.bangUntil) beginBonomiRetreat();
    return;
  }
  if (bonomi.mode === "emerging" && run.elapsed >= bonomi.nextStageAt) {
    if (bonomi.stage < 5) {
      bonomi.stage += 1;
      const emergenceLevel = run.customNight ? level : run.night * 2;
      const interval = run.customNight ? Math.max(13, 44 - emergenceLevel * 1.25) : Math.max(18, 40 - run.night * 3.2);
      if (bonomi.stage < 5) bonomi.nextStageAt = run.elapsed + random([interval * .78, interval * 1.18]);
      else {
        bonomi.mode = "revealed";
        bonomi.sprintAt = run.elapsed + random(run.customNight ? [8, 19] : [14, 30]);
      }
      if (run.cameras) audio.playAmbientEvent("metal", .2);
      syncCameraFigures();
    }
  } else if (bonomi.mode === "revealed" && run.elapsed >= bonomi.sprintAt) {
    bonomi.mode = "sprinting";
    bonomi.room = "TRANSIT_LEFT";
    bonomi.sprintStartedAt = run.elapsed;
    bonomi.nextFootstepAt = run.elapsed;
    audio.playFootstep(.55);
    syncCameraFigures();
  }

  if (bonomi.mode === "sprinting") {
    const travel = run.elapsed - bonomi.sprintStartedAt;
    if (run.doors.left && travel < 4.5) { beginBonomiRetreat(); return; }
    if (run.elapsed >= bonomi.nextFootstepAt) {
      audio.playFootstep(Math.min(.95, .38 + travel * .12));
      bonomi.nextFootstepAt = run.elapsed + Math.max(.22, .68 - travel * .09);
    }
    if (travel >= 5.4) {
      bonomi.room = "LEFT_DOOR";
      if (run.doors.left) startBonomiDoorBang();
      else triggerJumpscare("bonomi");
    }
  }
}

function startBlackout(force = false) {
  if (!run || run.blackout || (run.blackoutTriggered && !force)) return;
  run.blackoutTriggered = true;
  run.blackout = true;
  run.blackoutUntil = run.elapsed + 60;
  run.blackoutAiTicks = 0;
  $("blackoutMessage").textContent = "";
  audio.setCameraMode(false);
  audio.setBlackoutMultiplier(1.5);
  renderControls();
}

function endBlackout() {
  if (!run?.blackout) return;
  run.blackout = false;
  run.blackoutUntil = null;
  $("blackoutMessage").textContent = "";
  audio.setBlackoutMultiplier(1);
  renderControls();
}

function showBlackoutMessage() {
  if (!run?.blackout) return;
  $("blackoutMessage").textContent = "pibby glitch ennacted";
  clearTimeout(run.blackoutMessageTimer);
  run.blackoutMessageTimer = setTimeout(() => {
    if (run?.blackout) $("blackoutMessage").textContent = "";
  }, 1250);
}

function updateBlackout() {
  if (!run || run.ended) return;
  if (run.blackout) {
    if (!Number.isFinite(run.blackoutUntil)) {
      addDiagnostic("Blackout timer is invalid; blackout was ended safely.");
      endBlackout();
      return;
    }
    if (run.elapsed >= run.blackoutUntil) {
      endBlackout();
    }
  } else if (run.blackoutRolled && !run.blackoutTriggered && run.elapsed >= run.blackoutTriggerAt) {
    startBlackout();
  }
}

function updateAmbientEvents() {
  if (!run || run.ended) return;
  if (run.elapsed >= run.ambientNextAt) {
    if (!audio.hasAmbientRecording()) {
      const roll = Math.random();
      if (roll < .48) audio.play(CONFIG.ambient.recordings.pipes, { category: "ambient", volume: random([.2, .36]), echo: .08, duration: random([7, 11]), allowOverlap: true });
      else if (roll < .9) audio.play(CONFIG.ambient.recordings.wind, { category: "ambient", volume: random([.15, Math.random() < .14 ? .48 : .34]), echo: .06, allowOverlap: true });
      else audio.playAmbientEvent(["metal", "scrape", "distant"][Math.floor(Math.random() * 3)], random([.3, .6]));
    }
    run.ambientNextAt = run.elapsed + random(CONFIG.ambient.cueInterval);
  }
  if (run.cameras && !run.blackout && run.elapsed >= run.cameraBurstAt) {
    const amount = CONFIG.cameras[run.selectedCamera].static;
    $("staticOverlay").classList.add("active");
    audio.playStatic({ volume: .038 * amount });
    setTimeout(() => $("staticOverlay").classList.remove("active"), random([180, 330]));
    run.cameraBurstAt = run.elapsed + random(CONFIG.ambient.cameraBurstInterval);
    if (Math.random() < .12) {
      $("cameraPicture").classList.add("anomaly");
      setTimeout(() => $("cameraPicture").classList.remove("anomaly"), 420);
    }
  }
  if (!run.cameras && run.elapsed >= run.officeFlickerAt) {
    $("officeFlicker").classList.remove("pulse");
    void $("officeFlicker").offsetWidth;
    $("officeFlicker").classList.add("pulse");
    run.officeFlickerAt = run.elapsed + random(CONFIG.ambient.officeFlickerInterval);
  }
}

function updateCharacters() {
  for (const character of run.characters) {
    if (!cameraAndDoorRooms.has(character.room) || !["roaming", "approach", "warning", "waiting"].includes(character.mode)) {
      addDiagnostic("Invalid AI state for " + character.id + ": " + character.room + " / " + character.mode,
        "invalid-state:" + character.id + ":" + character.room + ":" + character.mode);
    }
    if (character.room.endsWith("_DOOR")) {
      const side = meta[character.id].side;
      if (run.doors[side]) {
        if (character.mode !== "waiting") beginBlocked(character);
        else if (run.elapsed >= character.blockedUntil) retreat(character);
      } else if (character.mode === "waiting") {
        triggerJumpscare(character.id);
      } else if (character.mode === "approach") {
        beginDoorAttack(character);
      } else if (character.attackAt !== null && run.elapsed >= character.attackAt && character.attackLineDone) {
        triggerJumpscare(character.id);
      }
    } else if (run.elapsed >= character.nextThink) {
      moveCharacter(character);
    }
  }
}

function startPowerOut() {
  if (run.powerOut) return;
  run.powerOut = true;
  run.power = 0;
  run.doors = { left: false, right: false };
  run.lights = { left: false, right: false };
  run.cameras = false;
  run.outageNextStep = run.elapsed + random(CONFIG.power.outageFirstStep);
  audio.playStatic();
  renderHud();
}

function updatePower(delta) {
  if (run.powerOut) return;
  const closedDoors = (run.doors.left ? 1 : 0) + (run.doors.right ? 1 : 0);
  const lights = (run.lights.left ? 1 : 0) + (run.lights.right ? 1 : 0);
  const cameras = run.cameras ? 1 : 0;
  const active = closedDoors + lights + cameras;
  let drain = CONFIG.power.idlePerSecond + closedDoors * CONFIG.power.closedDoorPerSecond
    + lights * CONFIG.power.lightPerSecond + cameras * CONFIG.power.camerasPerSecond;
  if (active > 1) drain *= 1 + CONFIG.power.extraPerSystem * (active - 1);
  drain *= CONFIG.power.nightScale[run.night - 1];
  run.power = Math.max(0, run.power - drain * delta);
  if (run.power <= 0) startPowerOut();
}

function updateOutage() {
  if (!run.powerOut || run.elapsed < run.outageNextStep) return;
  const character = currentChar("tclark");
  if (character && !character.room.endsWith("_DOOR")) {
    moveCharacter(character, true);
    run.outageNextStep = run.elapsed + random(CONFIG.power.outageStep);
  } else if (character) {
    beginDoorAttack(character);
    run.outageNextStep = run.elapsed + random(CONFIG.power.outageStep);
  }
}

function distanceVoiceUpdate() {
  const character = currentChar("tclark");
  if (!character) return;
  const mix = voiceMix(character);
  audio.updateVoiceMix(mix);
  if (character.mode === "warning" || run.elapsed < run.nextVoiceAt) return;
  const level = distance(character);
  const cooldown = level >= 3 ? CONFIG.voice.nearCooldown
    : level >= 2 ? CONFIG.voice.midCooldown : CONFIG.voice.farCooldown;
  const useMinus = Math.random() < 0.58;
  const file = useMinus ? CONFIG.voice.minusByNight[run.night - 1]
    : CONFIG.voice.random[Math.floor(Math.random() * CONFIG.voice.random.length)];
  audio.play(file, { category: "voice", ...mix, volume: mix.volume * (useMinus ? 0.78 : 1), priority: 1 });
  run.nextVoiceAt = run.elapsed + random(cooldown);
}

function updatePreVictory() {
  if (run.preVictoryPlayed || run.elapsed < run.preVictoryAt) return;
  run.preVictoryPlayed = true;
  const danger = [...run.characters, run.bonomi].some(character => character.room.endsWith("_DOOR") && character.mode === "warning");
  if (!danger && !run.powerOut) audio.play(CONFIG.voice.preVictory, { category: "voice", volume: 0.65, echo: 0.26, priority: 3 });
}

function finishNight() {
  if (!run || run.ended) return;
  run.ended = true;
  audio.stopVoices();
  if (run.customNight) {
    $("victoryHeading").textContent = "CUSTOM NIGHT COMPLETE";
    $("victoryMessage").textContent = "You survived your custom shift.";
    $("nextNightBtn").hidden = true;
    showScreen("victory");
    return;
  }
  $("nextNightBtn").hidden = false;
  progress.hasSave = true;
  progress.completedNight = Math.max(progress.completedNight, run.night);
  progress.unlockedNight = Math.min(5, Math.max(progress.unlockedNight, run.night + 1));
  progress.currentNight = run.night < 5 ? run.night + 1 : 5;
  progress.finalComplete = run.night === 5;
  progress.introSeen = true;
  saveProgress(progress);
  updateContinue();
  if (run.night === 5) {
    const video = $("endingVideo");
    try { video.currentTime = 0; } catch {}
    $("startEndingBtn").hidden = false;
    showScreen("ending");
    return;
  }
  $("victoryHeading").textContent = "NIGHT " + run.night + " COMPLETE";
  $("victoryMessage").textContent = "6:00 AM. Night " + (run.night + 1) + " is now unlocked.";
  $("nextNightBtn").textContent = "START NIGHT " + (run.night + 1);
  showScreen("victory");
}

function frame(now) {
  const delta = Math.min(0.25, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (screenName === "game" && run && !run.ended) {
    run.elapsed += delta;
    updateBlackout();
    updatePower(delta);
    updateCharacters();
    updateBonomi();
    run.aiTicks += 1;
    if (run.blackout) run.blackoutAiTicks += 1;
    updateOutage();
    updateAmbientEvents();
    distanceVoiceUpdate();
    updatePreVictory();
    if (run.elapsed >= CONFIG.nightDurationSeconds) finishNight();
    renderHud();
  }
  requestAnimationFrame(frame);
}

function renderDebug() {
  $("debugPanel").hidden = !debugOpen;
  if (!debugOpen) return;
  if (!run) {
    $("debugReadout").textContent = "No active night. Custom Night test can start here without changing saved progression.";
    const messages = [...diagnostics, ...audio.errors].slice(-6);
    $("runtimeError").hidden = messages.length === 0;
    $("runtimeError").textContent = messages.join("\n");
    return;
  }
  const lines = run.characters.map(character => {
    const cfg = meta[character.id].movement[run.night];
    const left = character.room.endsWith("_DOOR")
      ? (character.mode === "waiting" ? Math.max(0, character.blockedUntil - run.elapsed).toFixed(1) + "s retreat"
        : character.attackAt === null ? "--" : Math.max(0, character.attackAt - run.elapsed).toFixed(1) + "s attack")
      : Math.max(0, character.nextThink - run.elapsed).toFixed(1) + "s move";
    return meta[character.id].name + ": " + character.room + " | " + character.mode
      + " | chance " + Math.round(cfg.chance * 100) + "% | " + left;
  });
  const tclark = currentChar("tclark");
  const bonomi = currentChar("bonomi");
  if (bonomi) lines.push("Bonomi: " + bonomi.room + " | " + bonomi.mode + " | reveal stage " + bonomi.stage
    + (bonomi.sprintAt === null ? "" : " | sprint " + Math.max(0, bonomi.sprintAt - run.elapsed).toFixed(1) + "s"));
  const mix = tclark ? voiceMix(tclark) : null;
  lines.push("TClark distance mix: " + (mix ? Math.round(mix.volume * 100) + "% dry | " + Math.round(mix.echo * 100) + "% echo" : "offline"));
  lines.push("Power drain: " + (run.powerOut ? "OUTAGE" : run.power.toFixed(1) + "% left"));
  lines.push("Night " + run.night + " | " + clockText() + " | " + run.elapsed.toFixed(1) + " / " + CONFIG.nightDurationSeconds + " sec");
  lines.push("Active audio: " + (voiceFiles.length ? voiceFiles.join(", ") : "none"));
  lines.push("Blackout: " + (run.blackout ? "ACTIVE | " + Math.max(0, run.blackoutUntil - run.elapsed).toFixed(1) + "s remaining" : "inactive")
    + " | audio multiplier " + audio.blackoutMultiplier.toFixed(2) + "x | AI ticks " + (run.blackout ? run.blackoutAiTicks : run.aiTicks));
  if (run.debugOnly) lines.push("DEBUG CUSTOM NIGHT — no save progression will be written");
  $("debugReadout").textContent = lines.join("\n");
  const messages = [...diagnostics, ...audio.errors].slice(-6);
  $("runtimeError").hidden = messages.length === 0;
  $("runtimeError").textContent = messages.join("\n");
}

function forceMove(id) {
  const character = currentChar(id);
  if (!character) return;
  if (id === "bonomi") {
    character.room = "CAM03";
    character.stage = 5;
    character.mode = "revealed";
    character.sprintAt = run.elapsed + 1;
    syncCameraFigures();
  } else if (character.room.endsWith("_DOOR")) retreat(character);
  else moveCharacter(character, true);
  renderHud();
}

function forceCharacterDoor(id) {
  if (!run || run.ended) return;
  const character = currentChar(id);
  if (!character) return;
  if (id === "bonomi") {
    character.stage = 5;
    character.room = "LEFT_DOOR";
    if (run.doors.left) startBonomiDoorBang();
    else triggerJumpscare("bonomi");
  } else {
    character.room = doorRooms[meta[id].side];
    character.mode = "approach";
    if (run.doors[meta[id].side]) beginBlocked(character);
    else beginDoorAttack(character);
  }
  renderHud();
}

function forceRetreat(id) {
  if (!run) return;
  const character = currentChar(id);
  if (!character) return;
  if (id === "bonomi") beginBonomiRetreat();
  else retreat(character);
  renderHud();
}

function resetCharacterForDebug(id) {
  if (!run) return;
  if (id === "bonomi") resetBonomi();
  else {
    const character = currentChar(id);
    const fresh = makeCharacter(id);
    Object.assign(character, fresh);
    scheduleThink(character);
  }
  renderHud();
}

function advanceBonomiDebug(action) {
  if (!run?.bonomi) return;
  const bonomi = run.bonomi;
  if (action === "advance" && bonomi.mode === "emerging") {
    bonomi.stage = Math.min(5, bonomi.stage + 1);
    if (bonomi.stage >= 5) { bonomi.mode = "revealed"; bonomi.sprintAt = run.elapsed + 4; }
    else bonomi.nextStageAt = run.elapsed + 10;
    syncCameraFigures();
  } else if (action === "sprint") {
    bonomi.stage = 5; bonomi.mode = "sprinting"; bonomi.room = "TRANSIT_LEFT";
    bonomi.sprintStartedAt = run.elapsed; bonomi.nextFootstepAt = run.elapsed;
    syncCameraFigures();
  }
  renderHud();
}

function returnFromDebugCustom() {
  if (run?.debugOnly) {
    run.ended = true;
    run.blackout = false;
    audio.stopAll();
    audio.setBlackoutMultiplier(1);
    audio.setCameraMode(false);
    run = null;
    showScreen("menu");
    updateContinue();
  }
  renderDebug();
}

function applySettingsUI() {
  const pairs = {
    master: ["masterVolume", "masterValue"], voice: ["voiceVolume", "voiceValue"],
    sfx: ["sfxVolume", "sfxValue"], ambient: ["ambientVolume", "ambientValue"],
    brightness: ["brightness", "brightnessValue"]
  };
  for (const [key, [input, output]] of Object.entries(pairs)) {
    $(input).value = settings[key];
    $(output).value = Math.round(Number(settings[key]) * 100) + "%";
  }
  $("fullscreenBtn").textContent = "DISPLAY: " + (settings.fullscreen ? "FULLSCREEN" : "WINDOWED");
  $("reduceFlashing").checked = settings.reduceFlashing !== false;
  document.documentElement.classList.toggle("reduce-flashing", settings.reduceFlashing !== false);
  for (const id of ["tclark", "tack", "kelly", "bonomi"]) {
    const input = $("custom" + id[0].toUpperCase() + id.slice(1));
    const output = $("custom" + id[0].toUpperCase() + id.slice(1) + "Value");
    if (!input || !output) continue;
    input.value = settings.customNight[id];
    output.value = String(settings.customNight[id]);
  }
  document.documentElement.style.setProperty("--brightness", String(settings.brightness || 1));
  audio.setSettings(settings);
}

function saveCurrentSettings() {
  saveSettings(settings);
  applySettingsUI();
}

function initializeAudioTest() {
  for (const file of AUDIO_FILES) {
    const option = document.createElement("option");
    option.value = file;
    option.textContent = file;
    $("audioTestSelect").appendChild(option);
  }
}

function bind() {
  $("newGameBtn").addEventListener("click", startNewGame);
  $("continueBtn").addEventListener("click", continueGame);
  $("customNightBtn").addEventListener("click", () => {
    if (progress.completedNight >= 5) { applySettingsUI(); showScreen("customNight"); }
  });
  $("startCustomNightBtn").addEventListener("click", () => {
    if (progress.completedNight >= 5) startNight(5, true);
  });
  $("customNightBackBtn").addEventListener("click", () => { showScreen("menu"); updateContinue(); });
  $("settingsBtn").addEventListener("click", () => { audio.unlock(); showScreen("settings"); });
  $("exportSaveBtn").addEventListener("click", exportSaveFile);
  $("importSaveBtn").addEventListener("click", () => $("importSaveInput").click());
  $("importSaveInput").addEventListener("change", importSaveFile);
  $("settingsBackBtn").addEventListener("click", () => { showScreen("menu"); updateContinue(); });
  $("reduceFlashing").addEventListener("change", event => {
    settings.reduceFlashing = event.target.checked;
    saveCurrentSettings();
  });
  $("introVideo").addEventListener("ended", beginLetterHold);
  $("introVideo").addEventListener("error", () => { addDiagnostic("Intro video playback failed; using the letter fallback."); startIntroFallback(); });
  $("startEndingBtn").addEventListener("click", async () => {
    audio.unlock();
    const video = $("endingVideo");
    try {
      await video.play();
      $("startEndingBtn").hidden = true;
    } catch {
      $("startEndingBtn").textContent = "PLAY ENDING AGAIN";
    }
  });
  $("endingVideo").addEventListener("ended", () => showScreen("final"));
  $("endingVideo").addEventListener("error", () => {
    addDiagnostic("Ending video playback failed.");
    $("startEndingBtn").textContent = "RETRY ENDING VIDEO";
    $("startEndingBtn").hidden = false;
  });
  $("turnInTestBtn").addEventListener("click", () => showScreen("extraCredit"));
  $("returnTestBtn").addEventListener("click", () => { showScreen("menu"); updateContinue(); });
  $("extraCreditMenuBtn").addEventListener("click", () => { showScreen("menu"); updateContinue(); });

  $("leftDoorBtn").addEventListener("click", () => toggleDoor("left"));
  $("rightDoorBtn").addEventListener("click", () => toggleDoor("right"));
  $("leftLightBtn").addEventListener("click", () => toggleLight("left"));
  $("rightLightBtn").addEventListener("click", () => toggleLight("right"));
  $("cameraBtn").addEventListener("click", toggleCameras);
  document.querySelectorAll(".map-node").forEach(button =>
    button.addEventListener("click", () => selectCamera(button.dataset.camera)));

  $("retryBtn").addEventListener("click", () => startNight(run?.night || 1));
  for (const id of ["lossMenuBtn", "victoryMenuBtn"]) {
    $(id).addEventListener("click", () => { showScreen("menu"); updateContinue(); });
  }
  $("nextNightBtn").addEventListener("click", () => startNight(progress.unlockedNight));
  $("fullscreenBtn").addEventListener("click", async () => {
    settings.fullscreen = !settings.fullscreen;
    saveCurrentSettings();
    if (settings.fullscreen && !document.fullscreenElement) await document.documentElement.requestFullscreen?.().catch(() => {});
    else if (!settings.fullscreen && document.fullscreenElement) await document.exitFullscreen?.();
  });

  const pairs = {
    master: ["masterVolume", "masterValue"], voice: ["voiceVolume", "voiceValue"],
    sfx: ["sfxVolume", "sfxValue"], ambient: ["ambientVolume", "ambientValue"],
    brightness: ["brightness", "brightnessValue"]
  };
  for (const [key, [input, output]] of Object.entries(pairs)) {
    $(input).addEventListener("input", event => {
      settings[key] = Number(event.target.value);
      $(output).value = Math.round(settings[key] * 100) + "%";
      saveCurrentSettings();
    });
  }
  for (const id of ["tclark", "tack", "kelly", "bonomi"]) {
    const key = "custom" + id[0].toUpperCase() + id.slice(1);
    $(key).addEventListener("input", event => {
      settings.customNight[id] = Number(event.target.value);
      $(key + "Value").value = event.target.value;
      saveSettings(settings);
    });
  }

  $("audioTestPlay").addEventListener("click", () =>
    audio.play($("audioTestSelect").value, {
      category: ["wind.mp3", "pipes.mp3"].includes($("audioTestSelect").value) ? "ambient" : $("audioTestSelect").value === "scream.mp3" ? "sfx" : "voice",
      volume: .75, echo: .12, priority: 5, allowOverlap: true
    }));
  $("audioTestStop").addEventListener("click", () => audio.stopAll());
  document.querySelectorAll("[data-audio-test]").forEach(button => button.addEventListener("click", async () => {
    await audio.unlock();
    if (button.dataset.audioTest === "white") audio.playWhiteNoiseTest();
    else if (button.dataset.audioTest === "static") audio.playStatic({ volume: .075 });
    else if (button.dataset.audioTest === "footstep") audio.playFootstep(.78);
    else if (button.dataset.audioTest === "jumpscare") audio.playJumpscare("tclark");
  }));
  $("debugClose").addEventListener("click", () => { debugOpen = false; renderDebug(); });
  $("debugCustomStart").addEventListener("click", () => startNight(5, true, true));
  $("debugCustomReset").addEventListener("click", () => { if (run?.debugOnly) startNight(5, true, true); });
  $("debugCustomReturn").addEventListener("click", returnFromDebugCustom);
  $("debugBlackoutStart").addEventListener("click", () => startBlackout(true));
  $("debugBlackoutEnd").addEventListener("click", endBlackout);
  $("debugBlackoutMessage").addEventListener("click", showBlackoutMessage);
  $("debugBlackoutAmplify").addEventListener("click", () => {
    if (run?.blackout) audio.setBlackoutMultiplier(1.5);
    else addDiagnostic("Start blackout before testing its audio amplification.");
    renderDebug();
  });
  document.querySelectorAll("[data-debug-level]").forEach(input => input.addEventListener("input", () => {
    const id = input.dataset.debugLevel;
    debugLevelSelection[id] = Number(input.value);
    input.nextElementSibling.value = input.value;
    if (run?.debugOnly) run.debugLevels[id] = Number(input.value);
    renderDebug();
  }));
  document.querySelectorAll("[data-debug-move]").forEach(button =>
    button.addEventListener("click", () => forceMove(button.dataset.debugMove)));
  document.querySelectorAll("[data-debug-door]").forEach(button =>
    button.addEventListener("click", () => forceCharacterDoor(button.dataset.debugDoor)));
  document.querySelectorAll("[data-debug-scare]").forEach(button =>
    button.addEventListener("click", () => triggerJumpscare(button.dataset.debugScare)));
  document.querySelectorAll("[data-debug-retreat]").forEach(button =>
    button.addEventListener("click", () => forceRetreat(button.dataset.debugRetreat)));
  document.querySelectorAll("[data-debug-reset]").forEach(button =>
    button.addEventListener("click", () => resetCharacterForDebug(button.dataset.debugReset)));
  document.querySelectorAll("[data-debug-bonomi]").forEach(button =>
    button.addEventListener("click", () => advanceBonomiDebug(button.dataset.debugBonomi)));
  document.querySelectorAll("[data-debug-time]").forEach(button => button.addEventListener("click", () => {
    if (!run) return;
    run.elapsed += Number(button.dataset.debugTime);
    updateCharacters();
    updateOutage();
    renderHud();
  }));

  window.addEventListener("keydown", event => {
    if (event.key === "F2") {
      debugOpen = !debugOpen;
      renderDebug();
      return;
    }
    if (screenName !== "game" || !run) return;
    if (run.blackout) {
      if (event.key === " ") {
        event.preventDefault();
        showBlackoutMessage();
      }
      return;
    }
    if (event.key === " ") {
      event.preventDefault();
      toggleCameras();
    } else if (event.key === "a" || event.key === "A") toggleDoor("left");
    else if (event.key === "d" || event.key === "D") toggleDoor("right");
    else if (event.key === "q" || event.key === "Q") toggleLight("left");
    else if (event.key === "e" || event.key === "E") toggleLight("right");
    else if (event.key === "ArrowLeft" && run.cameras) {
      const index = cameraOrder.indexOf(run.selectedCamera);
      selectCamera(cameraOrder[(index + cameraOrder.length - 1) % cameraOrder.length]);
    } else if (event.key === "ArrowRight" && run.cameras) {
      const index = cameraOrder.indexOf(run.selectedCamera);
      selectCamera(cameraOrder[(index + 1) % cameraOrder.length]);
    } else if (/^[1-7]$/.test(event.key) && run.cameras) {
      selectCamera(cameraOrder[Number(event.key) - 1]);
    } else if (event.key === "Escape" && run.cameras) toggleCameras();
    else if (event.key === "f" || event.key === "F") $("fullscreenBtn").click();
  });

  setInterval(() => {
    if (screenName === "menu" && Math.random() < 0.58) toggleMenuGlitch();
  }, 11000);
  window.addEventListener("error", event => addDiagnostic("Runtime error: " + event.message));
  window.addEventListener("unhandledrejection", event => addDiagnostic("Audio/runtime error: " + String(event.reason)));
}

preloadImages();
initializeAudioTest();
applySettingsUI();
bind();
updateContinue();
showScreen("menu");
requestAnimationFrame(frame);
