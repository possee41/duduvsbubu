const socket = io();

const teamDudu = document.getElementById("equipoDudu");
const teamBubu = document.getElementById("equipoBubu");
const scoreDudu = document.getElementById("puntosDudu");
const scoreBubu = document.getElementById("puntosBubu");
const timer = document.getElementById("timer");
const statusText = document.getElementById("statusText");
const lastPlayer = document.getElementById("lastPlayer");
const winnerBanner = document.getElementById("winnerBanner");
const progressDudu = document.getElementById("progressDudu");
const progressBubu = document.getElementById("progressBubu");
const audioUnlock = document.getElementById("audioUnlock");
const battleLane = document.getElementById("battleLane");

let currentState = null;
let flowerTimer = null;

const music = {
  context: null,
  master: null,
  timer: null,
  step: 0,
  enabled: false,
  unlocked: false,
  volume: 0.35,
};

const melody = [
  392, 392, 523.25, 587.33, 659.25, 587.33, 523.25, 392,
  440, 440, 523.25, 659.25, 783.99, 659.25, 523.25, 440,
  329.63, 392, 493.88, 587.33, 659.25, 587.33, 493.88, 392,
  349.23, 440, 523.25, 659.25, 698.46, 659.25, 523.25, 440,
];

const bass = [
  98, 98, 130.81, 130.81, 110, 110, 146.83, 146.83,
];

function ensureMusicContext() {
  if (music.context) return music.context;

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;

  music.context = new AudioContext();
  music.master = music.context.createGain();
  music.master.gain.value = 0;
  music.master.connect(music.context.destination);

  return music.context;
}

function playTone(frequency, duration, type, gainValue, delay = 0) {
  const context = ensureMusicContext();
  if (!context || !music.master) return;

  const startTime = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(gainValue, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  oscillator.connect(gain);
  gain.connect(music.master);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.03);
}

function playStep() {
  if (!music.enabled) return;

  const melodyNote = melody[music.step % melody.length];
  const bassNote = bass[Math.floor(music.step / 2) % bass.length];

  playTone(melodyNote, 0.16, "square", 0.16);

  if (music.step % 2 === 0) {
    playTone(bassNote, 0.28, "triangle", 0.1);
  }

  if (music.step % 4 === 2) {
    playTone(1046.5, 0.04, "square", 0.05, 0.08);
  }

  music.step += 1;
}

async function unlockAudio() {
  const context = ensureMusicContext();
  if (!context) return false;

  if (context.state === "suspended") {
    await context.resume();
  }

  music.unlocked = context.state === "running";
  audioUnlock.hidden = music.unlocked;
  return music.unlocked;
}

function startMusic() {
  music.enabled = true;

  const context = ensureMusicContext();
  if (!context || !music.master) return;

  music.master.gain.setTargetAtTime(music.volume, context.currentTime, 0.04);

  if (music.timer) return;

  playStep();
  music.timer = setInterval(playStep, 180);
}

function stopMusic() {
  music.enabled = false;

  if (music.timer) {
    clearInterval(music.timer);
    music.timer = null;
  }

  if (music.context && music.master) {
    music.master.gain.setTargetAtTime(0, music.context.currentTime, 0.04);
  }
}

function setMusicVolume(volume) {
  music.volume = Math.min(1, Math.max(0, volume));

  if (music.context && music.master && music.enabled) {
    music.master.gain.setTargetAtTime(music.volume, music.context.currentTime, 0.04);
  }
}

function syncMusic(settings) {
  if (!settings) return;

  setMusicVolume(settings.volume ?? music.volume);

  if (settings.enabled) {
    startMusic();
    return;
  }

  stopMusic();
}

audioUnlock.addEventListener("click", async () => {
  const unlocked = await unlockAudio();
  if (unlocked && music.enabled) startMusic();
});

function formatTime(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getStatusLabel(state) {
  if (state.status === "playing") return "PARTIDA EN VIVO";
  if (state.status === "paused") return "PAUSADO";
  if (state.status === "finished") return "FINALIZADO";
  return "ESPERANDO INICIO";
}

function getWinnerLabel(winner) {
  if (winner === "dudu") return "GANA DUDU";
  if (winner === "bubu") return "GANA BUBU";
  if (winner === "empate") return "EMPATE";
  return "";
}

function fillTeam(container, players, maxPlayers) {
  container.innerHTML = "";

  for (let index = 0; index < maxPlayers; index += 1) {
    const player = players[index];
    const slot = document.createElement("div");
    slot.className = "slot";

    if (player) {
      const fallbackPhoto = `https://i.pravatar.cc/150?u=${encodeURIComponent(player.name)}`;
      slot.classList.add("ocupado");
      slot.style.backgroundImage = `url("${player.photo || fallbackPhoto}")`;
      slot.title = player.name;
    }

    container.appendChild(slot);
  }
}

function fighterPosition(team, index, total) {
  const sideIndex = index % 5;
  const rowIndex = Math.floor(index / 5);
  const xBase = team === "dudu" ? 14 : 86;
  const xStep = team === "dudu" ? 5.8 : -5.8;
  const y = 24 + sideIndex * 12 + rowIndex * 7;

  return {
    x: Math.max(8, Math.min(92, xBase + sideIndex * xStep + rowIndex * (team === "dudu" ? 3 : -3))),
    y: Math.max(14, Math.min(86, y + (total > 5 ? 2 : 0))),
  };
}

function renderFighters(state) {
  battleLane.querySelectorAll(".fighter").forEach((fighter) => fighter.remove());

  ["dudu", "bubu"].forEach((team) => {
    const players = state.players[team];

    players.forEach((player, index) => {
      const fighter = document.createElement("div");
      const position = fighterPosition(team, index, players.length);
      const fallbackPhoto = `https://i.pravatar.cc/150?u=${encodeURIComponent(player.name)}`;

      fighter.className = `fighter ${team}-fighter`;
      fighter.style.left = `${position.x}%`;
      fighter.style.top = `${position.y}%`;
      fighter.style.animationDelay = `${(index % 5) * -0.22}s`;
      fighter.style.backgroundImage = `url("${player.photo || fallbackPhoto}")`;
      fighter.title = player.name;

      battleLane.appendChild(fighter);
    });
  });
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function getAttackTeam() {
  if (!currentState) return "dudu";

  const duduCount = currentState.players.dudu.length;
  const bubuCount = currentState.players.bubu.length;

  if (duduCount === 0 && bubuCount === 0) return Math.random() > 0.5 ? "dudu" : "bubu";
  if (duduCount === 0) return "bubu";
  if (bubuCount === 0) return "dudu";

  return Math.random() > 0.5 ? "dudu" : "bubu";
}

function makeFlowerShot(team, powerful = false) {
  if (!battleLane) return;

  const shot = document.createElement("div");
  const fromX = team === "dudu" ? randomBetween(8, 28) : randomBetween(72, 92);
  const toX = team === "dudu" ? randomBetween(68, 92) : randomBetween(8, 32);
  const fromY = randomBetween(18, 82);
  const toY = randomBetween(18, 82);

  shot.className = powerful ? "flower-missile" : "flower-shot";
  shot.textContent = powerful ? "✿" : "❀";
  shot.style.setProperty("--from-x", `${fromX}%`);
  shot.style.setProperty("--from-y", `${fromY}%`);
  shot.style.setProperty("--to-x", `${toX}%`);
  shot.style.setProperty("--to-y", `${toY}%`);

  battleLane.appendChild(shot);

  setTimeout(() => {
    shot.remove();
    if (powerful) makeFlowerBurst(toX, toY);
  }, powerful ? 820 : 1050);
}

function makeFlowerBurst(x, y) {
  const burst = document.createElement("div");

  burst.className = "flower-burst";
  burst.style.left = `${x}%`;
  burst.style.top = `${y}%`;
  battleLane.appendChild(burst);

  setTimeout(() => burst.remove(), 620);
}

function startFlowerBattle() {
  if (flowerTimer) return;

  flowerTimer = setInterval(() => {
    if (!currentState || currentState.status !== "playing") return;
    makeFlowerShot(getAttackTeam());
  }, 420);
}

function stopFlowerBattle() {
  if (!flowerTimer) return;
  clearInterval(flowerTimer);
  flowerTimer = null;
}

function syncFlowerBattle(state) {
  if (state.status === "playing") {
    startFlowerBattle();
    return;
  }

  stopFlowerBattle();
}

function launchFlowerBarrage(effect) {
  const team = effect.team === "bubu" ? "bubu" : "dudu";
  const power = Math.min(16, Math.max(5, Number(effect.power) || 8));

  for (let index = 0; index < power; index += 1) {
    setTimeout(() => makeFlowerShot(team, true), index * 95);
  }
}

function renderState(state) {
  currentState = state;
  scoreDudu.textContent = state.scores.dudu;
  scoreBubu.textContent = state.scores.bubu;
  timer.textContent = formatTime(state.remaining);
  statusText.textContent = getStatusLabel(state);

  fillTeam(teamDudu, state.players.dudu, state.maxPlayersPerTeam);
  fillTeam(teamBubu, state.players.bubu, state.maxPlayersPerTeam);
  renderFighters(state);
  syncFlowerBattle(state);

  const totalSlots = state.maxPlayersPerTeam || 10;
  progressDudu.style.width = `${Math.min(100, (state.players.dudu.length / totalSlots) * 100)}%`;
  progressBubu.style.width = `${Math.min(100, (state.players.bubu.length / totalSlots) * 100)}%`;

  lastPlayer.textContent = state.lastPlayer
    ? `${state.lastPlayer.name} se unio a ${state.lastPlayer.team.toUpperCase()}`
    : "Todavia no hay jugadores";

  const winnerLabel = getWinnerLabel(state.winner);
  winnerBanner.textContent = winnerLabel;
  winnerBanner.hidden = !winnerLabel;

  syncMusic(state.music);
}

socket.on("gameState", renderState);
socket.on("battleEffect", launchFlowerBarrage);
