const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const { TikTokLiveConnection } = require("tiktok-live-connector");

const PORT = 3000;
const TIKTOK_USERNAME = "russians510";
const DEFAULT_DURATION = 60;
const MAX_DURATION = 5 * 60 * 60;
const MAX_PLAYERS_PER_TEAM = 10;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const tiktok = new TikTokLiveConnection(TIKTOK_USERNAME, {});

const game = {
  status: "waiting",
  duration: DEFAULT_DURATION,
  remaining: DEFAULT_DURATION,
  players: {
    dudu: [],
    bubu: [],
  },
  scores: {
    dudu: 0,
    bubu: 0,
  },
  lastPlayer: null,
  winner: null,
  music: {
    enabled: false,
    volume: 0.35,
  },
};

let timer = null;

function normalizeDuration(duration) {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  return Math.min(Math.floor(duration), MAX_DURATION);
}

function createPublicState() {
  return {
    status: game.status,
    duration: game.duration,
    remaining: game.remaining,
    players: game.players,
    scores: game.scores,
    lastPlayer: game.lastPlayer,
    winner: game.winner,
    music: game.music,
    maxPlayersPerTeam: MAX_PLAYERS_PER_TEAM,
  };
}

function broadcastState() {
  io.emit("gameState", createPublicState());
}

function stopTimer() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

function getWinner() {
  if (game.scores.dudu > game.scores.bubu) return "dudu";
  if (game.scores.bubu > game.scores.dudu) return "bubu";
  return "empate";
}

function finishGame() {
  stopTimer();
  game.status = "finished";
  game.remaining = Math.max(0, game.remaining);
  game.winner = getWinner();
  broadcastState();
}

function startTimer() {
  stopTimer();

  timer = setInterval(() => {
    if (game.status !== "playing") return;

    game.remaining -= 1;

    if (game.remaining <= 0) {
      finishGame();
      return;
    }

    broadcastState();
  }, 1000);
}

function startGame(duration) {
  if (game.status === "finished") return;

  const normalizedDuration = normalizeDuration(duration);
  if (normalizedDuration) {
    game.duration = normalizedDuration;
  }

  if (game.remaining <= 0) {
    game.remaining = game.duration;
    game.winner = null;
  }

  game.status = "playing";
  game.winner = null;
  startTimer();
  broadcastState();
}

function pauseGame() {
  if (game.status !== "playing") return;
  game.status = "paused";
  stopTimer();
  broadcastState();
}

function resetGame(duration) {
  stopTimer();

  const normalizedDuration = normalizeDuration(duration);
  if (normalizedDuration) {
    game.duration = normalizedDuration;
  }

  game.status = "waiting";
  game.remaining = game.duration;
  game.players.dudu = [];
  game.players.bubu = [];
  game.scores.dudu = 0;
  game.scores.bubu = 0;
  game.lastPlayer = null;
  game.winner = null;

  broadcastState();
}

function addPlayer(player) {
  console.log("=== ADD PLAYER ===");
console.log(player);
console.log("Estado:", game.status);
  if (game.status !== "playing") return;
  if (!["dudu", "bubu"].includes(player.team)) return;

  const alreadyJoined = [...game.players.dudu, ...game.players.bubu].some(
    (item) => item.name === player.name
  );

  if (alreadyJoined) return;
  if (game.players[player.team].length >= MAX_PLAYERS_PER_TEAM) return;

  game.players[player.team].push(player);
  game.scores[player.team] += 1;
  game.lastPlayer = player;

  broadcastState();
}

function updateMusic(settings = {}) {
  if (typeof settings.enabled === "boolean") {
    game.music.enabled = settings.enabled;
  }

  if (Number.isFinite(Number(settings.volume))) {
    game.music.volume = Math.min(1, Math.max(0, Number(settings.volume)));
  }

  broadcastState();
}

function emitGiftAttack(data) {
  const giftName = String(data.giftName || data.gift?.name || "").toLowerCase();
  const repeatCount = Number(data.repeatCount || 1);
  const isFlowerGift =
    giftName.includes("rose") ||
    giftName.includes("rosa") ||
    giftName.includes("flower") ||
    giftName.includes("flor");

  if (!isFlowerGift) return;

  const attackingTeam =
    game.scores.dudu >= game.scores.bubu ? "dudu" : "bubu";

  io.emit("battleEffect", {
    type: "flowerBarrage",
    team: attackingTeam,
    giftName: data.giftName || "Flor",
    sender: data.user?.nickname || "TikTok",
    power: Math.min(12, Math.max(4, repeatCount * 2)),
  });
}

function emitTestBattleEffect({ team } = {}) {
  io.emit("battleEffect", {
    type: "flowerBarrage",
    team: team === "bubu" ? "bubu" : "dudu",
    giftName: "Prueba",
    sender: "Panel",
    power: 10,
  });
}

io.on("connection", (socket) => {
  console.log("Client connected");
  socket.emit("gameState", createPublicState());

  socket.on("startGame", ({ duration } = {}) => {
    startGame(Number(duration));
  });

  socket.on("pauseGame", pauseGame);

  socket.on("resetGame", ({ duration } = {}) => {
    resetGame(Number(duration));
  });

  socket.on("finishGame", finishGame);

  socket.on("musicSettings", updateMusic);

  socket.on("testBattleEffect", emitTestBattleEffect);
});

tiktok
  .connect()
  .then(() => {
    console.log("Connected to TikTok LIVE");
  })
  .catch((err) => {
    console.log("TikTok connection error:", err);
  });

tiktok.on("chat", (data) => {
  const name = data.user.nickname;
  const message = data.content.toLowerCase().replace("!", "").trim();

  if (message !== "dudu" && message !== "bubu") return;

  addPlayer({
    name,
    team: message,
    photo: data.user.avatarThumb?.urlList?.[0] || "",
  });
});

tiktok.on("gift", emitGiftAttack);

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
