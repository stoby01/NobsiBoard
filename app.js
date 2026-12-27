const AI_LEVELS = [
  {
    name: "Anfänger",
    averages: {
      301: { straight: "17–27", double: "12–22" },
      501: { straight: "16–26", double: "13–23" }
    },
    precision: .02,
    single: .18,
    nickname: "Der Neuling"
  },
  {
    name: "Gelegenheitsspieler",
    averages: {
      301: { straight: "26–36", double: "21–31" },
      501: { straight: "25–35", double: "22–32" }
    },
    precision: .06,
    single: .28,
    nickname: "Feierabend"
  },
  {
    name: "Freizeitspieler",
    averages: {
      301: { straight: "37–47", double: "29–39" },
      501: { straight: "38–48", double: "32–42" }
    },
    precision: .11,
    single: .40,
    nickname: "Die ruhige Hand"
  },
  {
    name: "Stammspieler",
    averages: {
      301: { straight: "48–58", double: "39–49" },
      501: { straight: "50–60", double: "43–53" }
    },
    precision: .18,
    single: .50,
    nickname: "Der Kapitän"
  },
  {
    name: "Vereinsspieler",
    averages: {
      301: { straight: "60–70", double: "50–60" },
      501: { straight: "62–72", double: "56–66" }
    },
    precision: .25,
    single: .60,
    nickname: "Triple Trouble"
  },
  {
    name: "Experte",
    averages: {
      301: { straight: "70–80", double: "63–73" },
      501: { straight: "73–83", double: "70–80" }
    },
    precision: .34,
    single: .65,
    nickname: "Deadeye"
  },
  {
    name: "Meister",
    averages: {
      301: { straight: "81–91", double: "76–86" },
      501: { straight: "87–97", double: "82–92" }
    },
    precision: .43,
    single: .70,
    nickname: "The Finisher"
  }
];
const aiCheckoutRouteCache = new Map();
const AI_FIRST_NAMES = ["Ben", "Tobi", "Jan", "Frank", "Mara", "Alex", "Viktor", "Lena", "Sam", "Nico", "Jule", "Robin", "Kim", "Luca", "Sven", "Nina", "Tom", "Lea", "Max", "Emil"];

function renderAiSetup() {
  return `<div><p class="hint">Gegner</p><div class="segmented">
    <button class="choice ${!state.setup.aiEnabled ? "active" : ""}" data-action="set-ai-enabled" data-enabled="false" aria-pressed="${!state.setup.aiEnabled}">Mitspielende / Solo</button>
    <button class="choice ${state.setup.aiEnabled ? "active" : ""}" data-action="set-ai-enabled" data-enabled="true" aria-pressed="${state.setup.aiEnabled}">KI-Gegner</button>
    </div>${state.setup.aiEnabled ? `<div class="ai-levels" role="group" aria-label="KI-Spielstärke">${AI_LEVELS.map((level, index) => `<button class="choice ${state.setup.aiLevel === index + 1 ? "active" : ""}" data-action="set-ai-level" data-level="${index + 1}" aria-pressed="${state.setup.aiLevel === index + 1}"><strong>${index + 1} · ${level.name}</strong><span>Ø ca. ${getAiAverage(index + 1, state.setup.checkout, state.setup.startScore)}</span></button>`).join("")}</div><p class="hint">Geschätzter 3-Dart-Schnitt inklusive Checkout für ${state.setup.startScore} ${state.setup.checkout === "double" ? "Double Out" : "Single Out"}.</p>` : ""}</div>`;
}

function createAiPlayer(level) {
  const definition = AI_LEVELS[level - 1];
  const saved = state.setup.aiNameBags[level] || {};
  let remaining = Array.isArray(saved.remaining) ? saved.remaining.filter((name) => AI_FIRST_NAMES.includes(name)) : [];
  if (!remaining.length) {
    remaining = [...AI_FIRST_NAMES];
    for (let index = remaining.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [remaining[index], remaining[other]] = [remaining[other], remaining[index]];
    }
    if (remaining.at(-1) === saved.last) [remaining[0], remaining[remaining.length - 1]] = [remaining.at(-1), remaining[0]];
  }
  const first = remaining.pop();
  state.setup.aiNameBags[level] = { remaining, last: first };
  return { ...createPlayer(`${first} „${definition.nickname}“`, colors[(level - 1) % colors.length]), id: `ai-${createId()}`, aiLevel: level, guest: true };
}

function isAiTurn(game) {
  return Boolean(game && !game.finishedAt && !game.startSelection?.winnerId && game.players[game.currentIndex]?.aiLevel);
}

function getAiAverage(level, checkout, startScore) {
  const values = AI_LEVELS[level - 1].averages;
  return values?.[startScore === 301 ? 301 : 501]?.[checkout === "double" ? "double" : "straight"];
}

function aiTargetProbability(target, level) {
  const ability = AI_LEVELS[level - 1];
  if (target.type === "single") return .35 + ability.precision;
  if (target.type === "double") return [0.08, 0.12, 0.16][level - 1] || ability.precision;
  return ability.precision;
}

function simulateAiDart(target, level, random) {
  const ability = AI_LEVELS[level - 1];
  const number = target.value / ({ single: 1, double: 2, triple: 3 }[target.type] || 1);
  if (random() < aiTargetProbability(target, level)) return { ...target };
  const board = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const index = board.indexOf(number);
  const neighbor = () => board[(index + (random() < .5 ? 1 : 19)) % 20];
  const miss = { value: 0, label: "0", type: "miss" };
  if (target.type === "double") {
    const scatter = random();
    if (scatter < .40) return miss;
    if (scatter < .85) return { value: number, label: String(number), type: "single" };
    const adjacent = neighbor();
    return scatter < .95 ? { value: adjacent, label: String(adjacent), type: "single" }
      : { value: adjacent * 2, label: `D${adjacent}`, type: "double" };
  }
  if (random() < .12) return miss;
  if (target.type === "bull" || target.type === "bullseye") {
    if (target.type === "bull" && random() < .05) return { value: 50, label: "Bullseye", type: "bullseye" };
    if (target.type === "bullseye" && random() < .25) return { value: 25, label: "Bull", type: "bull" };
    const value = 1 + Math.floor(random() * 20);
    return { value, label: String(value), type: "single" };
  }
  const value = random() < ability.single ? number : neighbor();
  const scatter = random();
  if (target.type === "triple" && value !== number && scatter < .06) return { value: value * 3, label: `T${value}`, type: "triple" };
  if (target.type === "single" && scatter < .02) return { value: value * 2, label: `D${value}`, type: "double" };
  if (target.type === "single" && scatter < .04) return { value: value * 3, label: `T${value}`, type: "triple" };
  return { value, label: String(value), type: "single" };
}

function getAiCheckoutRoute(remaining, dartsLeft, checkout, level = 3) {
  if (!Number.isInteger(remaining) || remaining <= 0 || dartsLeft < 1 || dartsLeft > 3 || remaining > 180) return [];
  const key = `${remaining}:${dartsLeft}:${checkout}:${level}`;
  if (aiCheckoutRouteCache.has(key)) return aiCheckoutRouteCache.get(key);
  const candidates = [...getCheckoutRoutes(remaining, dartsLeft, checkout)];
  // Include large-single setups which the short human suggestion list may omit.
  const addSingleSetups = (rest, prefix) => {
    checkoutDarts.filter((dart) => dart.value === rest && (checkout !== "double" || ["double", "bullseye"].includes(dart.type)))
      .forEach((finish) => candidates.push([...prefix, finish]));
    if (prefix.length + 1 >= dartsLeft) return;
    for (let value = 20; value >= 1; value--) {
      if (value < rest) addSingleSetups(rest - value, [...prefix, { value, label: String(value), type: "single" }]);
    }
  };
  addSingleSetups(remaining, []);
  const probability = (route) => route.reduce((chance, dart) => {
    const direct = aiTargetProbability(dart, level);
    const singleFallback = dart.type === "single" ? (1 - direct) * .88 * AI_LEVELS[level - 1].single * .96 : 0;
    return chance * (direct + singleFallback);
  }, 1);
  // Break equally likely setups towards doubles that can be halved again.
  const finishPreference = (route) => [32, 40, 16, 8, 4, 2].indexOf(route.at(-1).value);
  candidates.sort((a, b) => probability(b) - probability(a) || a.length - b.length
    || (finishPreference(a) < 0 ? 99 : finishPreference(a)) - (finishPreference(b) < 0 ? 99 : finishPreference(b)));
  const route = candidates[0] || [];
  aiCheckoutRouteCache.set(key, route);
  return route;
}

function planAiTurn(game) {
  // Replaying the same turn after reload must not roll a different result.
  let seed = 2166136261;
  for (const character of `${game.id}:${game.currentIndex}:${game.revision}:${game.players[game.currentIndex].roundDetails.length}:${game.players[game.currentIndex].remaining}`) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const trial = { ...game, currentThrows: [] };
  const level = game.players[game.currentIndex].aiLevel;
  if (game.startSelection) return [simulateAiDart({ value: 50, label: "Bullseye", type: "bullseye" }, level, random)];
  for (let index = 0; index < 3; index++) {
    const turn = evaluateTurn(trial);
    if (turn.terminal) break;
    const route = getAiCheckoutRoute(turn.remaining, 3 - index, game.checkout, level);
    const target = route?.[0] || (turn.remaining > 60
      ? { value: 60, label: "T20", type: "triple" }
      : { value: Math.min(20, Math.max(1, turn.remaining - (game.checkout === "double" ? 2 : 0))), type: "single" });
    target.label = target.label || String(target.value);
    trial.currentThrows.push(simulateAiDart(target, level, random));
  }
  return trial.currentThrows;
}

function renderAiTurn(game) {
  const player = game.players[game.currentIndex];
  const playback = aiPlayback?.key === `${game.id}:${game.revision}` ? aiPlayback : null;
  const visibleThrows = playback ? playback.darts.slice(0, playback.revealed) : [];
  const projection = evaluateTurn({ ...game, currentThrows: visibleThrows });
  const route = !game.startSelection && !projection.terminal
    ? getAiCheckoutRoute(projection.remaining, 3 - visibleThrows.length, game.checkout, player.aiLevel) : [];
  return `<section class="panel panel-pad ai-turn" aria-label="KI-Aufnahme"><h2>${escapeHtml(player.name)}</h2><p class="hint">KI Stufe ${player.aiLevel} · Ø ca. ${getAiAverage(player.aiLevel, game.checkout, game.startScore)}</p>
    ${route.length ? `<div class="checkout-assist" aria-label="Möglicher KI-Checkout"><span>Checkout möglich</span><strong>${escapeHtml(formatCheckoutRoute(route))}</strong></div>` : ""}
    <div class="ai-darts" aria-live="polite">${(game.startSelection ? [0] : [0, 1, 2]).map((index) => `<span class="ai-dart ${playback && index < playback.revealed ? "revealed" : ""}">${playback && index < playback.revealed ? escapeHtml(playback.darts[index]?.label || "–") : "·"}</span>`).join("")}</div>
    <div class="actions"><button class="secondary" data-action="skip-ai">Animation überspringen</button><button class="danger" data-action="cancel-game">Spiel abbrechen</button></div></section>`;
}

function getAiPlaybackDelay(game, playback, initial = false) {
  const normalDelay = initial ? 650 : 900;
  if (game.startSelection) return normalDelay;
  const visibleThrows = playback.darts.slice(0, playback.revealed);
  const projection = evaluateTurn({ ...game, currentThrows: visibleThrows });
  const remaining = projection.bust ? game.players[game.currentIndex].remaining : projection.remaining;
  if (remaining <= 100) return 1800;
  if (remaining <= 170) return 1300;
  return normalDelay;
}

function scheduleAiTurn() {
  const game = state.activeGame;
  if (!isAiTurn(game)) {
    window.clearTimeout(aiTimer);
    aiPlayback = null;
    return;
  }
  const key = `${game.id}:${game.revision}`;
  if (aiPlayback?.key === key) return;
  window.clearTimeout(aiTimer);
  aiPlayback = { key, darts: planAiTurn(game), revealed: 0 };
  aiTimer = window.setTimeout(advanceAiPlayback, getAiPlaybackDelay(game, aiPlayback, true));
}

function advanceAiPlayback() {
  const game = state.activeGame;
  if (!isAiTurn(game) || aiPlayback?.key !== `${game.id}:${game.revision}`) return;
  if (aiPlayback.revealed < aiPlayback.darts.length) {
    aiPlayback.revealed++;
    renderMainOnly();
    aiTimer = window.setTimeout(advanceAiPlayback, getAiPlaybackDelay(game, aiPlayback));
  } else finishAiTurn();
}

function finishAiTurn() {
  const game = state.activeGame;
  if (!isAiTurn(game) || aiPlayback?.key !== `${game.id}:${game.revision}`) return;
  window.clearTimeout(aiTimer);
  if (game.aiOwnerId !== DEVICE_ID) {
    state.message = "Die KI-Aufnahme wird auf dem Gerät abgeschlossen, auf dem das Spiel gestartet wurde.";
    renderMainOnly();
    return;
  }
  game.currentThrows = clone(aiPlayback.darts);
  submitRound(true);
}

const STORAGE_KEY = "dartabend.local.v1";
const DEVICE_ID_KEY = "nobsiboard.device.id";
const DEFAULT_FAMILY_CODE = "NOBSI-DART-8K4P";

const firebaseConfig = {
  apiKey: "AIzaSyAXzYL6c9-XyN_zv7K8VTyAfclxSx4Ta4Y",
  authDomain: "nobsiboard.firebaseapp.com",
  projectId: "nobsiboard",
  storageBucket: "nobsiboard.firebasestorage.app",
  messagingSenderId: "71935410937",
  appId: "1:71935410937:web:523dc03a75ecbc89cbd828"
};

const colors = ["#0f766e", "#dc2626", "#2563eb", "#ca8a04", "#7c3aed", "#16a34a"];
const dartNumbers = Array.from({ length: 20 }, (_, index) => index + 1);
const checkoutDarts = [
  ...dartNumbers.map((number) => ({ label: String(number), value: number, type: "single" })),
  ...dartNumbers.map((number) => ({ label: `D${number}`, value: number * 2, type: "double" })),
  ...dartNumbers.map((number) => ({ label: `T${number}`, value: number * 3, type: "triple" })),
  { label: "Bull", value: 25, type: "bull" },
  { label: "Bullseye", value: 50, type: "bullseye" }
];
const checkoutRouteCache = new Map();
const featuredHistoryDarts = [
  { label: "T20", type: "triple" },
  { label: "T19", type: "triple" },
  { label: "T18", type: "triple" },
  { label: "Bull", type: "bull" },
  { label: "Bullseye", type: "bullseye" }
];
const globalTrackedDarts = [
  { label: "T18", type: "triple" },
  { label: "T17", type: "triple" },
  { label: "T20", type: "triple" },
  { label: "Bull", type: "bull" },
  { label: "Bullseye", type: "bullseye" }
];
const avatarOptions = {
  skin: ["#f2c29b", "#d99a6c", "#8d5524", "#f7d7b5", "#c68642", "#ffdbac"],
  hair: ["short", "spike", "side", "cap", "bald", "mohawk", "curls", "sweep"],
  hairColor: ["#111827", "#5b341f", "#9a6a2f", "#d6a33a", "#e5e7eb", "#7f1d1d"],
  hairTexture: ["plain", "shine", "streaks", "salt"],
  brows: ["soft", "thick", "focus", "wild"],
  eyes: ["normal", "happy", "focus", "sleepy", "wide"],
  mouth: ["smile", "grin", "focus", "open", "smirk"],
  facialHair: ["none", "stache", "goatee", "beard", "full", "chops"],
  beardTexture: ["plain", "shine", "streaks", "salt"],
  shirt: ["#0f766e", "#dc2626", "#2563eb", "#ca8a04", "#7c3aed", "#16a34a", "#111827", "#f97316"],
  shirtPattern: ["plain", "stripe", "sash", "dots"],
  glasses: ["no", "round", "square", "sun"],
  accessory: ["none", "dart", "medal", "star"]
};

const gameModes = [
  { id: "classic-301", kind: "classic", category: "classic", name: "301", subtitle: "Kurz", startScore: 301, minPlayers: 1, fixedCheckout: null },
  { id: "classic-501", kind: "classic", category: "classic", name: "501", subtitle: "Klassisch", startScore: 501, minPlayers: 1, fixedCheckout: null },
  { id: "restjagd", kind: "restjagd", category: "dartmix", name: "Restjagd", subtitle: "DartMix", minPlayers: 1, fixedCheckout: null },
  { id: "dartroulette", kind: "dartroulette", category: "dartmix", name: "DartRoulette", subtitle: "DartMix", minPlayers: 1, fixedCheckout: null }
];
const RESTJAGD_MIN_NUMBER = 2;
const RESTJAGD_MAX_NUMBER = 180;
const RESTJAGD_REEL_DURATION = 2800;
const RESTJAGD_REEL_BRAKE_DURATION = 1800;
const RESTJAGD_REEL_CARD_COUNT = 87;
const RESTJAGD_REEL_FINAL_INDEX = 83;
const RESTJAGD_REEL_SLOWDOWN = "cubic-bezier(.333333, .666667, .666667, 1)";

const defaultState = {
  activeView: "game",
  players: [
    createPlayer("Papa", colors[0]),
    createPlayer("Piet", colors[1])
  ],
  matches: [],
  setup: {
    mode: "classic",
    startScore: 501,
    checkout: "straight",
    checkoutHelp: true,
    rouletteScope: "single",
    aiEnabled: false,
    aiLevel: 3,
    aiNameBags: {},
    selectedPlayerIds: []
  },
  sync: {
    enabled: true,
    familyCode: DEFAULT_FAMILY_CODE,
    lastSyncedAt: "",
    lastResetAt: "",
    deletedPlayerIds: [],
    matchTombstones: {},
    retiredGameIds: [],
    pending: { players: false, matches: [], activeGame: null, activeClear: null }
  },
  activeGame: null,
  welcomeSeen: false,
  message: ""
};

let state = loadState();
let guestPlayers = [];
let aiPlayback = null;
let aiTimer = null;
let startingPlayerTimer = null;
let startingPlayerTimerKey = "";
let avatarEditorPlayerId = null;
let activeStatsPlayerId = null;
let activeMatchId = null;
let activeGlobalHitCategory = "";
let checkoutHelpOpen = false;
let selectedDartIndex = -1;
let replaceSelectedDart = false;
let inputGameId = "";
let dartFeedback = null;
let dartFeedbackTimer = null;
let rouletteHitTimer = null;
let checkoutWasReopened = false;
let deferredInstallPrompt = null;
let installHelpOpen = false;
let familyCodeEditorOpen = false;
let welcomeOpen = !state.welcomeSeen;
let helpOpen = false;
let helpStep = 0;
let helpDemoType = "single";
let helpReturnFocus = null;
let modePickerOpen = false;
let modePickerCategory = "classic";
let pendingModeId = "";
let restjagdIntro = null;
let restjagdIntroTimers = [];
let restjagdIntroRunId = 0;
let rouletteIntro = null;
let rouletteIntroTimer = null;
let rouletteIntroRunId = 0;
let updateReady = false;
let updateApplying = false;
let updateError = "";
let updateWorker = null;
let updateReloading = false;
let updateCheckRunning = false;
let updateCheckQueued = false;
let serviceWorkerRegistration = null;
let serviceWorkerWatchAttached = false;
let firebaseApp = null;
let firebaseAuth = null;
let firebaseDb = null;
let firebasePersistenceTried = false;
let familyResetUnsubscribe = null;
let familyResetListenCode = "";
let familyDataUnsubscribes = [];
let familyDataListenCode = "";
let familyListenerFailure = "";
let activeGameUnsubscribe = null;
let activeGameListenCode = "";
let activeGameListenerFailure = "";
let activeGameSyncTimer = null;
let activeGameSyncRunning = false;
let activeGameSyncGameId = "";
let activeGameSyncPendingRevision = null;
let syncTimer = null;
let syncRunning = false;
let familySyncRevision = 0;
let knownRemoteMatchIds = new Set();
let localSaveFailed = false;
let syncRuntime = {
  status: navigator.onLine ? "syncing" : "offline",
  detail: navigator.onLine ? "Familien-Daten werden geladen." : "Offline. Ergebnisse werden spaeter automatisch gesendet.",
  error: ""
};

if (state.setup.selectedPlayerIds.length === 0) {
  state.setup.selectedPlayerIds = state.players.slice(0, 2).map((player) => player.id);
  saveState();
}

const app = document.querySelector("#app");

function createPlayer(name, color) {
  const now = new Date().toISOString();
  return {
    id: createId(),
    name,
    color,
    avatar: createDefaultAvatar(color),
    createdAt: now,
    updatedAt: now
  };
}

function createDefaultAvatar(shirtColor) {
  return {
    skin: "#f2c29b",
    hair: "short",
    hairColor: "#111827",
    eyes: "normal",
    mouth: "smile",
    facialHair: "none",
    hairTexture: "plain",
    beardTexture: "plain",
    brows: "soft",
    glasses: "no",
    shirt: shirtColor || colors[0],
    shirtPattern: "plain",
    accessory: "none"
  };
}

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getDeviceId() {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const deviceId = createId();
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
    return deviceId;
  } catch {
    return createId();
  }
}

const DEVICE_ID = getDeviceId();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return clone(defaultState);
    const parsed = JSON.parse(saved);
    return {
      ...clone(defaultState),
      ...parsed,
      setup: normalizeSetup(parsed.setup),
      sync: normalizeSync(parsed.sync),
      players: Array.isArray(parsed.players) ? normalizePlayers(parsed.players) : normalizePlayers(clone(defaultState.players)),
      matches: Array.isArray(parsed.matches) ? parsed.matches.filter(isClassicMatch) : [],
      activeGame: parsed.activeGame || null,
      message: parsed.message || ""
    };
  } catch {
    return clone(defaultState);
  }
}

function normalizeSetup(setup = {}) {
  const result = { ...defaultState.setup, ...setup };
  result.mode = ["restjagd", "dartroulette"].includes(result.mode) ? result.mode : "classic";
  result.startScore = Number(result.startScore) === 301 ? 301 : 501;
  result.checkout = result.checkout === "double" ? "double" : "straight";
  result.checkoutHelp = result.checkoutHelp !== false;
  result.aiEnabled = result.aiEnabled === true;
  result.aiLevel = Math.max(1, Math.min(7, Math.round(Number(result.aiLevel) || 3)));
  result.aiNameBags = result.aiNameBags && typeof result.aiNameBags === "object" ? result.aiNameBags : {};
  result.rouletteScope = result.rouletteScope === "all" ? "all" : "single";
  result.selectedPlayerIds = Array.isArray(result.selectedPlayerIds) ? result.selectedPlayerIds : [];
  return result;
}

function getSetupMode() {
  const id = ["restjagd", "dartroulette"].includes(state.setup.mode) ? state.setup.mode : `classic-${state.setup.startScore}`;
  return gameModes.find((mode) => mode.id === id) || gameModes[1];
}

function isRestjagd(game) {
  return Boolean(game && game.mode === "restjagd");
}

function isDartRoulette(game) {
  return Boolean(game && game.mode === "dartroulette");
}

function getRouletteTargets(scope) {
  const singles = dartNumbers.map((number) => ({ label: String(number), type: "single", number }));
  if (scope !== "all") return singles;
  return [...singles,
    ...dartNumbers.map((number) => ({ label: `D${number}`, type: "double", number })),
    ...dartNumbers.map((number) => ({ label: `T${number}`, type: "triple", number })),
    { label: "Bull", type: "bull", number: 25 },
    { label: "Bullseye", type: "bullseye", number: 50 }];
}

function drawRouletteTarget(scope) {
  const targets = getRouletteTargets(scope);
  return targets[Math.floor(Math.random() * targets.length)];
}

function rouletteTargetName(target) {
  return target && target.type === "single" ? `S${target.number}` : target?.label || "";
}

function isRouletteHit(dart, target) {
  return Boolean(dart && target && dart.label === target.label && dart.type === target.type);
}

function drawRestjagdNumber() {
  return RESTJAGD_MIN_NUMBER + Math.floor(Math.random() * (RESTJAGD_MAX_NUMBER - RESTJAGD_MIN_NUMBER + 1));
}

function isClassicMatch(match) {
  return Boolean(match && (!match.mode || match.mode === "classic"));
}

function getClassicMatches() {
  return (state.matches || []).filter((match) => isClassicMatch(match) && !match.deleted);
}

function getGameRemaining(game) {
  return isRestjagd(game) ? game.sharedRemaining : game.players[game.currentIndex].remaining;
}

// Stop at the first checkout or bust: later darts cannot undo a terminal result.
function evaluateTurn(game, darts = game.currentThrows || []) {
  let remaining = getGameRemaining(game);
  let score = 0;
  let bust = false;
  let finished = false;
  const usedDarts = [];
  for (const dart of darts.slice(0, 3)) {
    usedDarts.push(dart);
    score += Number(dart.value);
    remaining -= Number(dart.value);
    const doubleFinish = dart.type === "double" || dart.type === "bullseye";
    bust = remaining < 0 || (game.checkout === "double"
      && (remaining === 1 || (remaining === 0 && !doubleFinish)));
    finished = remaining === 0 && !bust;
    if (bust || finished) break;
  }
  return { remaining, score, bust, finished, usedDarts, terminal: bust || finished || usedDarts.length === 3 };
}

function getCheckoutRoutes(remaining, dartsLeft, checkout) {
  if (!Number.isInteger(remaining) || remaining <= 0 || dartsLeft < 1 || dartsLeft > 3
    || remaining > (checkout === "double" ? 170 : 180)) return [];
  const key = `${remaining}:${dartsLeft}:${checkout}`;
  if (checkoutRouteCache.has(key)) return checkoutRouteCache.get(key);
  const finishes = checkout === "double"
    ? checkoutDarts.filter((dart) => dart.type === "double" || dart.type === "bullseye")
    : checkoutDarts;
  const byValue = new Map();
  checkoutDarts.forEach((dart) => {
    if (!byValue.has(dart.value)) byValue.set(dart.value, []);
    byValue.get(dart.value).push(dart);
  });
  const routes = [];
  const seen = new Set();
  const add = (darts) => {
    const first = darts.slice(0, -1).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    const route = [...first, darts[darts.length - 1]];
    const routeKey = route.map((dart) => dart.label).join("-");
    if (!seen.has(routeKey)) {
      seen.add(routeKey);
      routes.push(route);
    }
  };
  finishes.forEach((finish) => {
    const beforeFinish = remaining - finish.value;
    if (beforeFinish < 0) return;
    if (beforeFinish === 0) add([finish]);
    if (dartsLeft >= 2) (byValue.get(beforeFinish) || []).forEach((first) => add([first, finish]));
    if (dartsLeft >= 3) checkoutDarts.forEach((first) => {
      (byValue.get(beforeFinish - first.value) || []).forEach((second) => add([first, second, finish]));
    });
  });
  const preferredDoubles = [20, 16, 18, 12, 10, 8, 4, 6, 14, 2, 1, 19, 17, 15, 13, 11, 9, 7, 5, 3];
  const finishRank = (dart) => dart.type === "double"
    ? preferredDoubles.indexOf(dart.value / 2)
    : dart.type === "bullseye" ? 25 : dart.type === "single" ? 30 - dart.value / 20 : 40;
  routes.sort((a, b) => a.length - b.length
    || finishRank(a.at(-1)) - finishRank(b.at(-1))
    || b[0].value - a[0].value
    || a.map((dart) => dart.label).join().localeCompare(b.map((dart) => dart.label).join()));
  const best = routes.slice(0, 5);
  checkoutRouteCache.set(key, best);
  return best;
}

function formatCheckoutRoute(route) {
  return route.map((dart) => dart.label).join(" → ");
}

function normalizeSync(sync) {
  const familyCode = normalizeFamilyCode(sync && sync.familyCode ? sync.familyCode : DEFAULT_FAMILY_CODE);
  const pending = sync && sync.pending || {};
  return {
    ...defaultState.sync,
    ...(sync || {}),
    enabled: true,
    familyCode,
    lastResetAt: sync && sync.lastResetAt ? normalizeDateValue(sync.lastResetAt) : "",
    deletedPlayerIds: Array.isArray(sync && sync.deletedPlayerIds) ? sync.deletedPlayerIds : [],
    matchTombstones: sync && sync.matchTombstones && typeof sync.matchTombstones === "object" ? sync.matchTombstones : {},
    retiredGameIds: Array.isArray(sync?.retiredGameIds) ? [...new Set(sync.retiredGameIds.map(String))].slice(-64) : [],
    pending: {
      players: Boolean(pending.players),
      matches: Array.isArray(pending.matches) ? [...new Set(pending.matches.map(String))] : [],
      activeGame: pending.activeGame && pending.activeGame.id ? {
        id: String(pending.activeGame.id),
        revision: Number(pending.activeGame.revision || 0),
        baseRevision: Number(pending.activeGame.baseRevision ?? Number(pending.activeGame.revision || 0) - 1)
      } : null,
      activeClear: pending.activeClear && pending.activeClear.id ? { id: String(pending.activeClear.id), revision: Number(pending.activeClear.revision || 0) } : null
    }
  };
}

function normalizePlayers(players) {
  return players.map((player, index) => ({
    ...player,
    id: player.id || createId(),
    name: String(player.name || "Spieler").slice(0, 18),
    color: player.color || colors[index % colors.length],
    avatar: normalizeAvatar(player.avatar, player.color || colors[index % colors.length]),
    createdAt: normalizeDateValue(player.createdAt) || player.createdAt || new Date().toISOString(),
    updatedAt: normalizeDateValue(player.updatedAt) || normalizeDateValue(player.createdAt) || player.updatedAt || player.createdAt || new Date().toISOString()
  }));
}

function normalizeAvatar(avatar, fallbackColor) {
  const base = createDefaultAvatar(fallbackColor);
  const source = { ...(avatar || {}) };
  if (source.glasses === "yes") source.glasses = "round";
  Object.keys(avatarOptions).forEach((field) => {
    if (avatarOptions[field].includes(source[field])) {
      base[field] = source[field];
    }
  });
  return base;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, matches: getClassicMatches() }));
    localSaveFailed = false;
  } catch {
    localSaveFailed = true;
    state.message = "Speicher ist voll. Bitte alte Browserdaten pruefen.";
  }
}

function normalizeFamilyCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 36);
}

function normalizeDateValue(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (Number.isFinite(value.seconds)) return new Date(value.seconds * 1000).toISOString();
  return "";
}

function isSyncEnabled() {
  return Boolean(state.sync && state.sync.enabled && state.sync.familyCode);
}

function getSyncLabel() {
  return getSyncDisplay().label;
}

function getSyncDisplay() {
  if (localSaveFailed) return { status: "error", label: "Speichern fehlgeschlagen", detail: "Gerätespeicher prüfen. Die letzte Eingabe wurde nicht sicher gespeichert." };
  if (!isSyncEnabled()) return { status: "pending", label: "Nur lokal", detail: "Familien-Sync ist nicht eingerichtet." };
  const pending = state.sync.pending || {};
  const parts = [];
  if (pending.players || (state.sync.deletedPlayerIds || []).length) parts.push("Spieleränderungen");
  if ((pending.matches || []).length) parts.push(`${pending.matches.length} ${pending.matches.length === 1 ? "Spiel" : "Spiele"}`);
  if (pending.activeGame) parts.push("laufende Partie");
  if (pending.activeClear) parts.push("Partieabschluss");
  const localInput = Boolean(state.activeGame && !state.activeGame.finishedAt && (state.activeGame.currentThrows || []).length);
  const waiting = parts.length ? `Noch nicht online bestätigt: ${parts.join(" · ")}.` : "";
  if (!navigator.onLine) return {
    status: "offline",
    label: parts.length || localInput ? "Offline · lokal gespeichert" : "Offline bereit",
    detail: waiting || (localInput ? "Aktuelle Eingabe ist nur auf diesem Gerät." : "Verbindung fehlt. Beim nächsten Start wird erneut geprüft.")
  };
  if (familyListenerFailure || activeGameListenerFailure) return {
    status: "error", label: "Sync-Fehler", detail: familyListenerFailure || activeGameListenerFailure
  };
  if (syncRuntime.status === "error") return { status: "error", label: "Sync-Fehler", detail: syncRuntime.detail || "Bitte erneut prüfen." };
  if (syncRunning || activeGameSyncRunning || syncRuntime.status === "syncing") return { status: "syncing", label: "Wird synchronisiert", detail: waiting || syncRuntime.detail || "Online-Bestätigung wird geprüft." };
  if (parts.length || localInput) return { status: "pending", label: "Lokal gespeichert", detail: waiting || "Aktuelle Eingabe ist noch nicht online bestätigt." };
  if (!state.sync.lastSyncedAt) return { status: "pending", label: "Noch nicht abgeglichen", detail: "Die erste Online-Bestätigung steht noch aus." };
  return { status: "synced", label: "Alles synchron", detail: getLastSyncText() };
}

function renderSyncBadge() {
  const display = getSyncDisplay();
  const pending = state.sync.pending || {};
  const retry = navigator.onLine && !localSaveFailed
    && (display.status === "error" || (display.status === "pending"
      && (pending.players || (pending.matches || []).length || pending.activeGame || pending.activeClear)));
  return `<div class="sync-badge ${display.status}" role="status" aria-live="polite"><span class="sync-dot ${display.status}" aria-hidden="true"></span><strong>${escapeHtml(display.label)}</strong><span>${escapeHtml(display.detail)}</span>${retry ? '<button class="sync-retry" data-action="sync-now">Jetzt prüfen</button>' : ""}</div>`;
}

function getLastSyncText() {
  if (!state.sync.lastSyncedAt) return "Noch nicht synchronisiert.";
  return `Zuletzt: ${new Date(state.sync.lastSyncedAt).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`;
}

function setSyncRuntime(status, detail, error = "", shouldRender = true) {
  syncRuntime = { status, detail, error };
  if (shouldRender && app && app.innerHTML) renderMainOnly();
}

function render() {
  const helpBackdrop = helpOpen ? app.querySelector(".help-backdrop") : null;
  const runningIntro = isRestjagdIntroVisible() && !restjagdIntro.settled
    ? app.querySelector(".restjagd-intro-backdrop") : isRouletteIntroVisible() && !rouletteIntro.settled
      ? app.querySelector(".roulette-intro-backdrop") : null;
  const openAvatarBackdrop = avatarEditorPlayerId ? app.querySelector(".avatar-backdrop") : null;
  const avatarScrollTop = openAvatarBackdrop?.querySelector(".avatar-fields")?.scrollTop || 0;
  const focusedAvatarChoice = openAvatarBackdrop?.contains(document.activeElement) ? document.activeElement : null;
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <div>
            <h1 class="header-logo">
              <img src="./header-transparent.png" alt="NobsiBoard">
            </h1>
          </div>
        </div>
        ${renderInstallButton()}
      </header>

      <nav class="tabs" aria-label="Hauptbereiche">
        ${tabButton("game", "Spiel")}
        ${tabButton("stats", "Statistik")}
        ${tabButton("players", "Spieler")}
        ${tabButton("connection", "Verbindung")}
      </nav>
      <div class="help-access"><button class="ghost" data-action="open-help">Neuigkeiten &amp; Hilfe</button></div>
      ${renderUpdateNotice()}

      <main class="main">
        ${renderMainContent()}
      </main>
      <div id="overlay-root">
        ${renderOverlays()}
      </div>
    </div>
  `;
  if (runningIntro) app.querySelector(`.${runningIntro.classList[0]}`)?.replaceWith(runningIntro);
  if (openAvatarBackdrop) {
    app.querySelector(".avatar-backdrop")?.replaceWith(openAvatarBackdrop);
    openAvatarBackdrop.querySelector(".avatar-fields").scrollTop = avatarScrollTop;
    focusedAvatarChoice?.focus({ preventScroll: true });
  }
  if (helpBackdrop) app.querySelector(".help-backdrop")?.replaceWith(helpBackdrop);
  syncModePickerUI();
  scheduleAiTurn();
  scheduleStartingPlayer();
}

function renderMainContent() {
  return renderHelpNotice() + renderViewContent();
}

function renderViewContent() {
  if (state.activeView === "game") return renderGameView();
  if (state.activeView === "stats") return renderStatsView();
  if (state.activeView === "players") return renderPlayersView();
  if (state.activeView === "connection") return renderConnectionView();
  return "";
}

function renderOverlays() {
  return `
    ${welcomeOpen ? renderWelcomePopup() : ""}
    ${helpOpen ? renderHelpGuide() : ""}
    ${modePickerOpen ? renderModePicker() : ""}
    ${isRestjagdIntroVisible() ? renderRestjagdIntro() : ""}
    ${isRouletteIntroVisible() ? renderRouletteIntro() : ""}
    ${avatarEditorPlayerId ? renderAvatarEditor() : ""}
    ${installHelpOpen ? renderInstallHelp() : ""}
    ${familyCodeEditorOpen ? renderFamilyCodeEditor() : ""}
    ${activeMatchId ? renderMatchDetails() : ""}
    ${activeGlobalHitCategory ? renderGlobalHitDetails() : ""}
    ${checkoutHelpOpen ? renderCheckoutHelpDetails() : ""}
  `;
}

function renderMainOnly() {
  const main = app.querySelector(".main");
  if (!main) {
    render();
    return;
  }
  main.innerHTML = renderMainContent();
  const overlayRoot = app.querySelector("#overlay-root");
  if (overlayRoot && !helpOpen && !isRestjagdIntroVisible() && !isRouletteIntroVisible()
    && !(avatarEditorPlayerId && overlayRoot.querySelector(".avatar-editor"))) overlayRoot.innerHTML = renderOverlays();
  syncModePickerUI();
  scheduleAiTurn();
  scheduleStartingPlayer();
}

function renderInstallButton() {
  if (isStandaloneApp()) {
    return "";
  }
  return `<button class="install-button" data-action="install-app">App installieren</button>`;
}

function renderUpdateNotice() {
  if (!updateReady) return "";
  return `
    <div class="update-notice" role="status">
      <div>
        <strong>${updateApplying ? "Update wird geladen" : "Update bereit"}</strong>
        <p>${updateError ? escapeHtml(updateError) : updateApplying ? "NobsiBoard startet gleich neu." : "Neue Version laden?"}</p>
      </div>
      <button class="primary compact-button" data-action="apply-update" ${updateApplying ? "disabled" : ""}>${updateApplying ? "Laedt" : updateError ? "Erneut versuchen" : "Laden"}</button>
    </div>
  `;
}

function renderWelcomePopup() {
  return `
    <div class="modal-backdrop">
      <section class="install-card welcome-card" role="dialog" aria-modal="true" aria-label="Willkommen">
        <div class="welcome-mark">
          <img src="./logo-512.png" alt="">
        </div>
        <div>
          <h2>Willkommen zu NobsiBoard</h2>
          <p class="welcome-copy">Eine waschechte Stobbez Entwicklung. Viel Spass beim Darten!</p>
        </div>
        <button class="primary" data-action="close-welcome">Los geht's</button>
      </section>
    </div>
  `;
}

function renderInstallHelp() {
  const isiOS = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  return `
    <div class="modal-backdrop">
      <section class="install-card" role="dialog" aria-modal="true" aria-label="App installieren">
        <div class="editor-head">
          <div>
            <h2>App installieren</h2>
            <p class="hint">${isiOS ? "Auf dem iPhone geht das ueber das Teilen-Menue." : "Falls kein Installationsfenster erscheint, nutze das Browser-Menue."}</p>
          </div>
          <button class="icon-button" data-action="close-install-help" aria-label="Schliessen">X</button>
        </div>
        <div class="install-steps">
          ${isiOS ? `
            <div><strong>1</strong><span>In Safari oeffnen.</span></div>
            <div><strong>2</strong><span>Teilen-Symbol antippen.</span></div>
            <div><strong>3</strong><span>Zum Home-Bildschirm waehlen.</span></div>
          ` : `
            <div><strong>1</strong><span>Browser-Menue oeffnen.</span></div>
            <div><strong>2</strong><span>App installieren oder Zum Startbildschirm waehlen.</span></div>
            <div><strong>3</strong><span>NobsiBoard ueber das neue Symbol starten.</span></div>
          `}
        </div>
        <button class="primary" data-action="close-install-help">Verstanden</button>
      </section>
    </div>
  `;
}

function isStandaloneApp() {
  return Boolean(
    (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
    || (window.navigator && window.navigator.standalone === true)
    || navigator.standalone === true
  );
}

function tabButton(view, label) {
  return `<button class="tab ${state.activeView === view ? "active" : ""}" data-action="set-view" data-view="${view}">${label}</button>`;
}

function renderGameView() {
  if (state.activeGame) return renderActiveGame();
  const playerCount = state.setup.selectedPlayerIds.length + guestPlayers.length;
  const mode = getSetupMode();
  const checkout = mode.fixedCheckout || state.setup.checkout;

  return `
    <section class="grid">
      <div class="panel panel-pad">
        <div class="section-title">
          <h2>Neues Spiel</h2>
          <span class="small-pill">${mode.category === "dartmix" ? "DartMix" : "Klassisch"}</span>
        </div>
        <div class="grid">
          <div>
            <button class="mode-button" data-action="open-mode-picker" aria-haspopup="dialog">
              <span class="mode-button-mark"><img src="./logo-512.png" alt=""></span>
              <span class="mode-button-copy"><span class="hint">Modus</span><strong>${mode.name} &middot; ${mode.subtitle}</strong></span>
              <span class="mode-chevron" aria-hidden="true">&rsaquo;</span>
            </button>
            ${mode.kind === "restjagd" ? `<p class="mode-description">Zufallszahl von 2 bis 180. Ein gemeinsamer Rest. Wer auf null kommt, gewinnt. Auch solo spielbar.</p>` : ""}
            ${mode.kind === "dartroulette" ? `<p class="mode-description">Jeder bekommt ein eigenes Zufallsfeld. Triff es mit hoechstens drei Darts, sonst scheidest du aus. Auch solo spielbar.</p>` : ""}
          </div>

          ${mode.kind === "dartroulette" ? `<div>
            <p class="hint">Zielfelder</p>
            <div class="segmented" role="group" aria-label="Zielfelder fuer DartRoulette">
              <button class="choice ${state.setup.rouletteScope === "single" ? "active" : ""}" data-action="set-roulette-scope" data-scope="single" aria-pressed="${state.setup.rouletteScope === "single"}">Nur Single<span>1 bis 20</span></button>
              <button class="choice ${state.setup.rouletteScope === "all" ? "active" : ""}" data-action="set-roulette-scope" data-scope="all" aria-pressed="${state.setup.rouletteScope === "all"}">Alle Felder<span>Single, Double, Triple, Bull</span></button>
            </div>
            <p class="hint">Das genaue Feld muss getroffen werden. Bull und Bullseye zaehlen getrennt.</p>
          </div>` : ""}

          ${mode.kind === "classic" ? renderAiSetup() : ""}
          <div>
            <p class="hint">Checkout</p>
            <div class="segmented" role="group" aria-label="Checkout-Regel">
              <button class="choice ${mode.kind !== "dartroulette" && checkout === "straight" ? "active" : ""}" data-action="set-checkout" data-checkout="straight" aria-pressed="${mode.kind !== "dartroulette" && checkout === "straight"}" ${mode.fixedCheckout || mode.kind === "dartroulette" ? "disabled" : ""}>Einfach<span>genau 0</span></button>
              <button class="choice ${mode.kind !== "dartroulette" && checkout === "double" ? "active" : ""}" data-action="set-checkout" data-checkout="double" aria-pressed="${mode.kind !== "dartroulette" && checkout === "double"}" ${mode.fixedCheckout || mode.kind === "dartroulette" ? "disabled" : ""}>Double Out<span>Double / Bullseye</span></button>
            </div>
            ${mode.kind === "dartroulette" ? '<p class="hint">DartRoulette hat keinen Checkout: Es zaehlt nur dein ausgelostes Zielfeld.</p>' : mode.fixedCheckout ? `<p class="hint">Dieser Modus wird immer mit ${checkout === "double" ? "Double Out" : "Einfach"} gespielt.</p>` : `<p class="hint checkout-hint">${checkout === "double" ? "Genau auf 0. Der letzte Dart muss ein Double oder Bullseye sein." : "Genau auf 0. Jedes Feld darf den Abschluss bringen."}</p>`}
          </div>

          <div>
            <div class="section-title">
              <h2>Spieler</h2>
              <span class="small-pill">${playerCount} dabei</span>
            </div>
            <div class="player-list">
              ${state.players.map((player) => renderPlayerOption(player)).join("")}
              ${guestPlayers.map((player) => renderGuestOption(player)).join("")}
            </div>
            ${playerCount < mode.minPlayers ? `<p class="footer-note">Waehle mindestens ${mode.minPlayers === 1 ? "einen Spieler" : "zwei Spieler"} oder fuege Gaeste hinzu.</p>` : ""}
            ${mode.kind === "classic" && playerCount === 1 && !state.setup.aiEnabled ? '<p class="hint">Solo-Runde: Wuerfe und Bestwerte werden gespeichert, aber keine Siege oder Ranglistenpunkte vergeben.</p>' : ""}
          </div>

          <form class="form-row compact-form" data-action="add-guest-form">
            <input class="text-input" name="guestName" maxlength="18" autocomplete="off" placeholder="Gastname" aria-label="Gastspieler fuer dieses Spiel">
            <button class="secondary" type="submit">Gast dazu</button>
          </form>

          <button class="primary" data-action="start-game" ${playerCount < mode.minPlayers ? "disabled" : ""}>Spiel starten</button>
        </div>
      </div>

    </section>
  `;
}

function renderModePicker() {
  return `
    <div class="modal-backdrop mode-picker-backdrop">
      <section class="mode-picker" role="dialog" aria-modal="true" aria-labelledby="mode-picker-title">
        <div class="mode-picker-head">
          <img src="./header-transparent.png" alt="NobsiBoard">
          <button class="icon-button" data-action="close-mode-picker" aria-label="Modusauswahl schliessen">X</button>
        </div>
        <h2 id="mode-picker-title">Modus waehlen</h2>
        <div class="mode-tabs" role="tablist" aria-label="Moduskategorien">
          ${[["classic", "Klassisch"], ["dartmix", "DartMix"]].map(([category, name]) => `
            <button id="mode-tab-${category}" class="mode-tab ${modePickerCategory === category ? "active" : ""}" role="tab"
              aria-selected="${modePickerCategory === category}" aria-controls="mode-options" tabindex="${modePickerCategory === category ? 0 : -1}"
              data-action="mode-category" data-category="${category}">${name}</button>`).join("")}
        </div>
        <div id="mode-options" class="mode-options" role="tabpanel" aria-labelledby="mode-tab-${modePickerCategory}">
          ${gameModes.filter((mode) => mode.category === modePickerCategory).map((mode) => `
            <button class="mode-option ${pendingModeId === mode.id ? "selected" : ""}" data-action="pick-mode" data-mode-id="${mode.id}" aria-pressed="${pendingModeId === mode.id}">
              <span class="mode-option-heading"><strong>${mode.name}</strong><span>${mode.subtitle}</span><span class="mode-check" aria-hidden="true">${pendingModeId === mode.id ? "&#10003;" : ""}</span></span>
              <span class="mode-option-description">${mode.kind === "restjagd" ? "Eine Zufallszahl. Ein Zaehler. Wer auf null kommt, gewinnt." : mode.kind === "dartroulette" ? "Pro Spieler ein eigenes Zielfeld. Drei Versuche, sonst raus." : `Jeder spielt seinen eigenen Rest von ${mode.startScore} auf null.`}</span>
              ${mode.kind === "restjagd" ? '<span class="mode-option-detail">2–180 Punkte &middot; ab 1 Spieler &middot; ohne Statistik</span>' : mode.kind === "dartroulette" ? '<span class="mode-option-detail">Single oder alle Felder &middot; ab 1 Spieler &middot; ohne Statistik</span>' : ""}
            </button>`).join("")}
        </div>
        <button class="primary" data-action="apply-mode">Uebernehmen</button>
      </section>
    </div>`;
}

function syncModePickerUI() {
  document.body.classList.toggle("help-open", helpOpen);
  document.body.classList.toggle("mode-picker-open", modePickerOpen);
  document.body.classList.toggle("restjagd-intro-open", isRestjagdIntroVisible());
  document.body.classList.toggle("roulette-intro-open", isRouletteIntroVisible());
  const picker = app.querySelector(".mode-picker");
  if (picker && !picker.contains(document.activeElement)) picker.querySelector('[aria-selected="true"]').focus();
}

function isRestjagdIntroVisible() {
  return Boolean(restjagdIntro && state.activeGame && isRestjagd(state.activeGame)
    && restjagdIntro.gameId === state.activeGame.id);
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function renderRestjagdIntro() {
  return `
    <div class="restjagd-intro-backdrop" data-action="skip-restjagd-intro">
      <section class="restjagd-intro-card ${restjagdIntro.settled ? "settled" : "rolling"}" role="dialog" aria-modal="true" aria-labelledby="restjagd-intro-title" aria-describedby="restjagd-intro-caption">
        <p class="restjagd-intro-kicker">DartMix</p>
        <h2 id="restjagd-intro-title">RESTJAGD</h2>
        <div class="restjagd-reel-window" aria-hidden="true">
          <div class="restjagd-reel-track">${restjagdIntro.numbers.map((number, index) => `
            <span class="restjagd-reel-number ${index === restjagdIntro.finalIndex ? "winning-number" : ""}">${number}</span>`).join("")}</div>
        </div>
        <p id="restjagd-intro-caption" class="restjagd-intro-caption" aria-live="polite">${restjagdIntro.settled ? "Euer gemeinsamer Rest" : "Euer Rest wird ausgelost ..."}</p>
        <button class="restjagd-intro-skip" data-action="skip-restjagd-intro">${restjagdIntro.settled ? "Los geht's" : "Antippen zum &Uuml;berspringen"}</button>
      </section>
    </div>`;
}

function renderOverlayRoot() {
  const overlay = app.querySelector("#overlay-root");
  if (overlay) overlay.innerHTML = renderOverlays();
  syncModePickerUI();
  positionRestjagdReel();
}

function clearRestjagdIntroTimers() {
  restjagdIntroTimers.forEach((timer) => window.clearTimeout(timer));
  restjagdIntroTimers = [];
}

function scheduleRestjagdIntro(callback, delay, runId = restjagdIntroRunId) {
  const timer = window.setTimeout(() => {
    restjagdIntroTimers = restjagdIntroTimers.filter((entry) => entry !== timer);
    if (runId === restjagdIntroRunId) callback();
  }, delay);
  restjagdIntroTimers.push(timer);
}

function positionRestjagdReel() {
  if (!isRestjagdIntroVisible()) return null;
  const viewport = app.querySelector(".restjagd-reel-window");
  const track = viewport?.querySelector(".restjagd-reel-track");
  const cards = track?.querySelectorAll(".restjagd-reel-number");
  if (!viewport || !track || !cards.length) return null;
  const first = cards[0];
  const winner = cards[restjagdIntro.finalIndex];
  const start = (viewport.clientWidth - first.clientWidth) / 2 - first.offsetLeft;
  const finish = (viewport.clientWidth - winner.clientWidth) / 2 - winner.offsetLeft;
  track.style.transform = `translate3d(${restjagdIntro.settled ? finish : start}px, 0, 0)`;
  return { track, start, finish };
}

function startRestjagdReel(runId) {
  const positions = positionRestjagdReel();
  if (!positions) {
    settleRestjagdIntro();
    return;
  }
  const { track, start, finish } = positions;
  const cruiseDuration = RESTJAGD_REEL_DURATION - RESTJAGD_REEL_BRAKE_DURATION;
  const cruiseFraction = cruiseDuration / (cruiseDuration + RESTJAGD_REEL_BRAKE_DURATION / 2);
  const cruise = start + (finish - start) * cruiseFraction;
  if (typeof track.animate !== "function") {
    track.style.transition = `transform ${cruiseDuration}ms linear`;
    window.requestAnimationFrame(() => {
      if (runId === restjagdIntroRunId) track.style.transform = `translate3d(${cruise}px, 0, 0)`;
    });
    scheduleRestjagdIntro(() => {
      track.style.transition = `transform ${RESTJAGD_REEL_DURATION - cruiseDuration}ms ${RESTJAGD_REEL_SLOWDOWN}`;
      track.style.transform = `translate3d(${finish}px, 0, 0)`;
    }, cruiseDuration, runId);
  } else {
    restjagdIntro.animation = track.animate([
      { transform: `translate3d(${start}px, 0, 0)`, offset: 0, easing: "linear" },
      { transform: `translate3d(${cruise}px, 0, 0)`, offset: cruiseDuration / RESTJAGD_REEL_DURATION, easing: RESTJAGD_REEL_SLOWDOWN },
      { transform: `translate3d(${finish}px, 0, 0)`, offset: 1 }
    ], { duration: RESTJAGD_REEL_DURATION, fill: "forwards" });
  }
  scheduleRestjagdIntro(() => settleRestjagdIntro(), RESTJAGD_REEL_DURATION, runId);
}

function settleRestjagdIntro(autoCloseDelay = 1700) {
  if (!isRestjagdIntroVisible() || restjagdIntro.settled) return;
  clearRestjagdIntroTimers();
  restjagdIntro.animation?.cancel();
  restjagdIntro.settled = true;
  renderOverlayRoot();
  app.querySelector(".restjagd-intro-skip")?.focus();
  scheduleRestjagdIntro(closeRestjagdIntro, autoCloseDelay);
}

function closeRestjagdIntro() {
  if (!restjagdIntro) return;
  clearRestjagdIntroTimers();
  restjagdIntro.animation?.cancel();
  restjagdIntroRunId += 1;
  restjagdIntro = null;
  renderOverlayRoot();
  scrollToActiveScore();
}

function skipRestjagdIntro() {
  if (!isRestjagdIntroVisible()) return;
  if (restjagdIntro.settled) closeRestjagdIntro();
  else settleRestjagdIntro();
}

function openRestjagdIntro(game) {
  if (!isRestjagd(game) || game.startSelection) return;
  clearRestjagdIntroTimers();
  restjagdIntroRunId += 1;
  const runId = restjagdIntroRunId;
  const reducedMotion = prefersReducedMotion();
  const finalIndex = reducedMotion ? 0 : RESTJAGD_REEL_FINAL_INDEX;
  const numbers = Array.from({ length: reducedMotion ? 1 : RESTJAGD_REEL_CARD_COUNT }, (_, index) => {
    if (index === finalIndex) return game.startScore;
    return drawRestjagdNumber();
  });
  restjagdIntro = {
    gameId: game.id,
    numbers,
    finalIndex,
    settled: reducedMotion
  };
  renderOverlayRoot();
  app.querySelector(".restjagd-intro-skip")?.focus();

  if (reducedMotion) {
    scheduleRestjagdIntro(closeRestjagdIntro, 2000, runId);
    return;
  }
  startRestjagdReel(runId);
}

const ROULETTE_BOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

function rouletteSectorPath(number, inner, outer) {
  const index = ROULETTE_BOARD_ORDER.indexOf(number);
  if (index < 0) return "";
  const start = (-99 + index * 18) * Math.PI / 180;
  const end = start + Math.PI / 10;
  const point = (radius, angle) => `${(150 + radius * Math.cos(angle)).toFixed(2)} ${(150 + radius * Math.sin(angle)).toFixed(2)}`;
  return `M ${point(outer, start)} A ${outer} ${outer} 0 0 1 ${point(outer, end)} L ${point(inner, end)} A ${inner} ${inner} 0 0 0 ${point(inner, start)} Z`;
}

function rouletteHighlightPath(target) {
  if (!target) return "";
  if (target.type === "bullseye" || target.type === "bull") {
    const radius = target.type === "bullseye" ? 14 : 27;
    const circle = (r) => `M ${150 - r} 150 a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 -${r * 2} 0`;
    return target.type === "bull" ? `${circle(radius)} ${circle(14)}` : circle(radius);
  }
  if (target.type === "double") return rouletteSectorPath(target.number, 112, 122);
  if (target.type === "triple") return rouletteSectorPath(target.number, 70, 79);
  return `${rouletteSectorPath(target.number, 27, 70)} ${rouletteSectorPath(target.number, 79, 112)}`;
}

function renderRouletteBoard(target) {
  return `<svg class="roulette-board" viewBox="0 0 300 300" role="img" aria-label="Dartscheibe, markiert: ${escapeHtml(rouletteTargetName(target))}">
    <circle cx="150" cy="150" r="124" fill="#0b1220" stroke="#cbd5e1" stroke-width="3"/>
    ${ROULETTE_BOARD_ORDER.map((number, index) => `<path d="${rouletteSectorPath(number, 27, 122)}" fill="${index % 2 ? "#e9dfc9" : "#1e293b"}" stroke="#64748b" stroke-width=".6"/>`).join("")}
    <circle cx="150" cy="150" r="117" fill="none" stroke="#c03935" stroke-width="10" opacity=".8"/>
    <circle cx="150" cy="150" r="74.5" fill="none" stroke="#0f766e" stroke-width="9" opacity=".9"/>
    <circle cx="150" cy="150" r="27" fill="#0f766e" stroke="#d4af37" stroke-width="1"/>
    <circle cx="150" cy="150" r="14" fill="#b91c1c" stroke="#d4af37" stroke-width="1"/>
    <path class="roulette-highlight" d="${rouletteHighlightPath(target)}" fill="#fbbf24" fill-rule="evenodd" stroke="#fff7cf" stroke-width="1.5"/>
    ${ROULETTE_BOARD_ORDER.map((number, index) => {
      const angle = (-90 + index * 18) * Math.PI / 180;
      return `<text x="${(150 + 139 * Math.cos(angle)).toFixed(1)}" y="${(150 + 139 * Math.sin(angle)).toFixed(1)}" text-anchor="middle" dominant-baseline="central">${number}</text>`;
    }).join("")}
  </svg>`;
}

function isRouletteIntroVisible() {
  const game = state.activeGame;
  return Boolean(rouletteIntro && isDartRoulette(game) && !game.finishedAt
    && rouletteIntro.gameId === game.id && rouletteIntro.playerId === game.players[game.currentIndex]?.id
    && rouletteIntro.targetLabel === game.rouletteTarget?.label);
}

function renderRouletteIntro() {
  const game = state.activeGame;
  const player = game.players[game.currentIndex];
  const target = rouletteIntro.settled ? game.rouletteTarget : rouletteIntro.currentTarget;
  return `<div class="roulette-intro-backdrop">
    <section class="roulette-intro-card" role="dialog" aria-modal="true" aria-labelledby="roulette-intro-title" aria-describedby="roulette-intro-caption">
      <p class="roulette-kicker">DartMix &middot; Runde ${game.rouletteRound}</p>
      <h2 id="roulette-intro-title">${escapeHtml(player.name)}: Dein Zielfeld</h2>
      ${renderRouletteBoard(target)}
      <p id="roulette-intro-caption" class="roulette-caption" aria-live="polite">${rouletteIntro.settled ? `Treffe ${escapeHtml(rouletteTargetName(game.rouletteTarget))} in drei Darts` : "Das Zielfeld wird ausgelost ..."}</p>
      <button class="roulette-intro-skip" data-action="skip-roulette-intro">${rouletteIntro.settled ? "Los geht's" : "Animation ueberspringen"}</button>
    </section>
  </div>`;
}

function clearRouletteIntro() {
  rouletteIntroRunId += 1;
  window.clearTimeout(rouletteIntroTimer);
  rouletteIntroTimer = null;
  rouletteIntro = null;
}

function closeRouletteIntro() {
  if (!rouletteIntro) return;
  clearRouletteIntro();
  renderOverlayRoot();
  window.scrollTo?.(0, 0);
}

function settleRouletteIntro(runId = rouletteIntroRunId) {
  if (runId !== rouletteIntroRunId || !isRouletteIntroVisible() || rouletteIntro.settled) return;
  window.clearTimeout(rouletteIntroTimer);
  rouletteIntroTimer = null;
  rouletteIntro.settled = true;
  rouletteIntro.currentTarget = state.activeGame.rouletteTarget;
  const path = app.querySelector(".roulette-highlight");
  if (path) path.setAttribute("d", rouletteHighlightPath(rouletteIntro.currentTarget));
  const board = app.querySelector(".roulette-board");
  if (board) board.setAttribute("aria-label", `Dartscheibe, markiert: ${rouletteTargetName(rouletteIntro.currentTarget)}`);
  const caption = app.querySelector(".roulette-caption");
  if (caption) caption.textContent = `Treffe ${rouletteTargetName(rouletteIntro.currentTarget)} in drei Darts`;
  const button = app.querySelector(".roulette-intro-skip");
  if (button) button.textContent = "Los geht's";
  rouletteIntroTimer = window.setTimeout(() => {
    if (runId === rouletteIntroRunId) closeRouletteIntro();
  }, 950);
}

function skipRouletteIntro() {
  if (!isRouletteIntroVisible()) return;
  if (rouletteIntro.settled) closeRouletteIntro();
  else settleRouletteIntro();
}

function openRouletteIntro(game) {
  if (!isDartRoulette(game) || game.finishedAt || game.startSelection) return;
  clearRouletteIntro();
  const runId = rouletteIntroRunId;
  const targets = getRouletteTargets(game.rouletteScope);
  const reducedMotion = prefersReducedMotion();
  rouletteIntro = {
    gameId: game.id,
    playerId: game.players[game.currentIndex].id,
    targetLabel: game.rouletteTarget.label,
    currentTarget: reducedMotion ? game.rouletteTarget : targets[Math.floor(Math.random() * targets.length)],
    settled: reducedMotion
  };
  renderOverlayRoot();
  app.querySelector(".roulette-intro-skip")?.focus();
  if (reducedMotion) {
    rouletteIntroTimer = window.setTimeout(() => {
      if (runId === rouletteIntroRunId) closeRouletteIntro();
    }, 1000);
    return;
  }
  let step = 0;
  const delays = [...Array(19).fill(42), 65, 85, 110, 145, 190, 250, 320];
  const advance = () => {
    if (runId !== rouletteIntroRunId || !isRouletteIntroVisible() || rouletteIntro.settled) return;
    if (step >= delays.length) {
      settleRouletteIntro(runId);
      return;
    }
    const target = targets[Math.floor(Math.random() * targets.length)];
    rouletteIntro.currentTarget = target;
    app.querySelector(".roulette-highlight")?.setAttribute("d", rouletteHighlightPath(target));
    step += 1;
    rouletteIntroTimer = window.setTimeout(advance, delays[step - 1]);
  };
  advance();
}

function refreshModePicker(focusSelector) {
  const overlay = app.querySelector("#overlay-root");
  if (overlay) overlay.innerHTML = renderOverlays();
  syncModePickerUI();
  if (focusSelector) app.querySelector(focusSelector)?.focus();
}

function openModePicker() {
  if (state.activeGame) return;
  const mode = getSetupMode();
  pendingModeId = mode.id;
  modePickerCategory = mode.category;
  modePickerOpen = true;
  refreshModePicker();
}

function closeModePicker(apply = false) {
  if (apply) {
    const mode = gameModes.find((item) => item.id === pendingModeId);
    if (mode) {
      state.setup.mode = mode.kind;
      if (mode.startScore) state.setup.startScore = mode.startScore;
      if (mode.fixedCheckout) state.setup.checkout = mode.fixedCheckout;
    }
  }
  modePickerOpen = false;
  saveAndRenderMain();
  app.querySelector('[data-action="open-mode-picker"]')?.focus();
}

function renderConnectionView() {
  return `<section class="panel panel-pad connection-panel"><h2>Verbindung</h2>${renderSyncPanel()}</section>`;
}

function renderSyncPanel() {
  const display = getSyncDisplay();
  return `
    <div class="sync-panel">
      <div class="sync-row">
        <span class="sync-dot ${display.status}"></span>
        <div>
          <strong>${escapeHtml(display.label)}</strong>
          <p class="hint">${escapeHtml(display.detail)}</p>
        </div>
      </div>
      <div class="sync-code">Familie ${escapeHtml(state.sync.familyCode)}</div>
      <div class="sync-actions">
        <button class="secondary compact-button" data-action="sync-now" ${syncRunning ? "disabled" : ""}>Jetzt pruefen</button>
        <button class="ghost compact-button" data-action="open-family-code">Code aendern</button>
      </div>
    </div>
  `;
}

function renderFamilyCodeEditor() {
  return `
    <div class="modal-backdrop">
      <section class="install-card" role="dialog" aria-modal="true" aria-label="Familien-Code aendern">
        <div class="editor-head">
          <div>
            <h2>Familien-Code</h2>
            <p class="hint">Alle Geraete mit demselben Code teilen Spieler und Statistiken.</p>
          </div>
          <button class="icon-button" data-action="close-family-code" aria-label="Schliessen">X</button>
        </div>
        <form class="sync-form" data-action="family-code-form">
          <input class="text-input" name="familyCode" maxlength="36" autocomplete="off" autocapitalize="characters" value="${escapeHtml(state.sync.familyCode)}" aria-label="Familien-Code">
          <button class="primary" type="submit">Code speichern</button>
        </form>
        <p class="footer-note">Aktuelle Daten bleiben auf diesem Handy und werden mit dem neuen Code abgeglichen.</p>
        <details class="admin-reset">
          <summary>Admin</summary>
          <button class="danger compact-button" data-action="reset-family-tree">Familie komplett zuruecksetzen</button>
        </details>
      </section>
    </div>
  `;
}

function renderPlayerOption(player) {
  const selected = state.setup.selectedPlayerIds.includes(player.id);
  return `
    <button class="player-option ${selected ? "active" : ""}" data-action="toggle-player" data-player-id="${player.id}">
      <span class="player-name">
        ${renderAvatar(player, "tiny")}
        <span>${escapeHtml(player.name)}</span>
      </span>
      <span class="small-pill">${selected ? "dabei" : "waehlen"}</span>
    </button>
  `;
}

function renderGuestOption(player) {
  return `
    <div class="player-option guest-option">
      <span class="player-name">
        ${renderAvatar(player, "tiny")}
        <span>${escapeHtml(player.name)}</span>
      </span>
      <button class="small-remove" data-action="remove-guest" data-player-id="${player.id}" aria-label="${escapeHtml(player.name)} entfernen">X</button>
    </div>
  `;
}

function renderActiveGame() {
  const game = state.activeGame;
  if (game.startSelection) return renderStartSelection(game);
  if (isDartRoulette(game)) return renderRouletteGame(game);
  const entryGame = getDartEntryGame(game);
  const current = game.players[game.currentIndex];
  const isFinished = Boolean(game.finishedAt);
  const throws = entryGame.currentThrows || [];
  const roundTotal = throws.reduce((sum, dart) => sum + dart.value, 0);
  const projection = evaluateTurn(entryGame);
  const projectedRemaining = projection.remaining;
  const projectedBust = projection.bust;
  const checkoutRoutes = !isRestjagd(game) && state.setup.checkoutHelp && !projection.terminal
    ? getCheckoutRoutes(projectedRemaining, 3 - throws.length, game.checkout) : [];

  return `
    <section class="game-board">
      ${isFinished ? renderWinner(game) : ""}
      ${isFinished && game.checkoutEdit ? "" : isRestjagd(game) ? renderSharedScore(game) : `<div class="scorecards">
        ${game.players.map((player, index) => renderScoreCard(player, index === game.currentIndex && !isFinished)).join("")}
      </div>`}

      ${current.aiLevel && !isFinished ? renderAiTurn(game) : ""}
      ${(!isFinished || game.checkoutEdit) && !current.aiLevel ? `
        <div class="turn-panel">
          <div class="turn-head">
            <div>
              <p class="hint" style="color:rgba(255,255,255,.72)">${isFinished ? "Gewinnwurf bearbeiten" : "Am Zug"}</p>
              <div class="turn-player">${escapeHtml(current.name)}</div>
            </div>
            <div class="turn-rules">
              <span class="small-pill">${isRestjagd(game) ? `Restjagd · Start ${game.startScore}` : game.startScore}</span>
              <span class="small-pill">${game.checkout === "double" ? "Double Out" : "Einfach"}</span>
              ${!isRestjagd(game) ? `<button class="checkout-help-toggle" data-action="toggle-checkout-help" aria-label="Checkout-Hilfe ${state.setup.checkoutHelp ? "an" : "aus"}" aria-pressed="${state.setup.checkoutHelp}">Hilfe ${state.setup.checkoutHelp ? "an" : "aus"}</button>` : ""}
            </div>
          </div>

          <div class="throw-summary" aria-label="Aktuelle Eingabe und Restpunkte">
            <div class="throw-entry">
              <span class="throw-label">Eingabe &middot; Runde <b>${roundTotal}</b></span>
              <div class="throw-list" aria-label="Geworfene Darts">
                ${renderDartSlots(game)}
              </div>
            </div>
            <div class="throw-projection ${projectedBust ? "is-bust" : ""}">
              <span class="throw-label">Rest</span>
              <strong>${projectedBust ? "Bust" : projectedRemaining}</strong>
            </div>
            ${renderDartModifiers(game)}
            ${checkoutRoutes.length ? `<div class="checkout-assist" aria-label="Checkout-Vorschlag"><span>Checkout</span><strong>${escapeHtml(formatCheckoutRoute(checkoutRoutes[0]))}</strong>${checkoutRoutes.length > 1 ? '<button data-action="open-checkout-help">Weitere</button>' : ""}</div>` : ""}
          </div>

          ${!isFinished && game.lastSavedRound && game.lastSavedRound.length ? `
            <div class="last-round-preview" aria-label="Letzte gespeicherte Runde">
              <span class="throw-label">Letzte Runde</span>
              <div class="last-round-darts">
                ${game.lastSavedRound.map((dart) => `<span class="last-round-chip ${dart.type || "single"}">${escapeHtml(dart.label)}</span>`).join("")}
              </div>
            </div>
          ` : ""}

          ${renderDartPad(game)}

          <div class="actions">
            ${!isFinished ? `<button class="primary ${projectedBust ? "bust-action" : ""}" data-action="submit-round" ${throws.length === 0 ? "disabled" : ""}>${projectedBust ? "BUST!" : "Runde speichern"}</button>` : ""}
            <button class="secondary" data-action="remove-last-dart" ${throws.length === 0 ? "disabled" : ""}>Wurf zurueck</button>
            ${!isFinished ? `<button class="secondary" data-action="undo" ${game.history.length === 0 ? "disabled" : ""}>Runde zurueck</button>` : ""}
            <button class="ghost" data-action="clear-throws">Runde leeren</button>
            <button class="danger" data-action="cancel-game">Spiel abbrechen</button>
          </div>
        </div>
      ` : ""}

      ${state.message ? `<div class="message">${escapeHtml(state.message)}</div>` : ""}
    </section>
  `;
}

function renderCheckoutHelpDetails() {
  const game = state.activeGame;
  if (!game || !isClassicMatch(game) || game.finishedAt || !state.setup.checkoutHelp) return "";
  const turn = evaluateTurn(game);
  if (turn.terminal) return "";
  const routes = getCheckoutRoutes(turn.remaining, 3 - (game.currentThrows || []).length, game.checkout);
  if (!routes.length) return "";
  return `
    <div class="modal-backdrop">
      <section class="install-card checkout-help-card" role="dialog" aria-modal="true" aria-label="Checkout-Wege">
        <div class="editor-head"><h2>Checkout bei ${turn.remaining}</h2><button class="icon-button" data-action="close-checkout-help" aria-label="Schliessen">X</button></div>
        <p class="hint">${3 - (game.currentThrows || []).length} Darts uebrig · ${game.checkout === "double" ? "Double Out" : "Einfach"}</p>
        <div class="checkout-route-list">${routes.map((route, index) => `<div class="checkout-route"><span>${index + 1}.</span><strong>${escapeHtml(formatCheckoutRoute(route))}</strong></div>`).join("")}</div>
        <button class="secondary" data-action="close-checkout-help">Schliessen</button>
      </section>
    </div>
  `;
}

function renderRouletteGame(game) {
  const current = game.players[game.currentIndex];
  const throws = game.currentThrows || [];
  const hit = throws.some((dart) => isRouletteHit(dart, game.rouletteTarget));
  const solo = game.players.length === 1;
  const winner = game.players.find((player) => player.id === game.winnerId);
  return `<section class="game-board roulette-game">
    ${game.finishedAt ? `<div class="winner">
      <div class="winner-line">${winner ? renderAvatar(winner, "small", "winner") : ""}<h2>${winner ? `${escapeHtml(winner.name)} gewinnt!` : "DartRoulette beendet"}</h2></div>
      <p>${solo ? `${game.players[0].rouletteSurvived} ${game.players[0].rouletteSurvived === 1 ? "Runde" : "Runden"} geschafft. ` : ""}DartMix wird ohne Statistik und Spielhistorie gespielt.</p>
      <div class="actions"><button class="primary" data-action="roulette-rematch">Noch eine Runde</button><button class="secondary" data-action="new-game">Neues Spiel</button></div>
    </div>` : ""}
    <section class="roulette-status" aria-label="DartRoulette Spielstand">
      <div class="roulette-status-head"><span class="small-pill">DartRoulette</span><strong>Runde ${game.rouletteRound}</strong><span class="small-pill">${game.rouletteScope === "all" ? "Alle Felder" : "Nur Single"}</span></div>
      ${!game.finishedAt ? `<div class="roulette-target-line"><span>${escapeHtml(current.name)} &middot; Zielfeld</span><strong>${escapeHtml(rouletteTargetName(game.rouletteTarget))}</strong></div>` : ""}
      <div class="roulette-player-list">${game.players.map((player, index) => `<div class="roulette-player ${index === game.currentIndex && !game.finishedAt ? "active" : ""} ${player.rouletteEliminated ? "eliminated" : ""}">
        ${renderAvatar(player, "tiny")}<strong>${escapeHtml(player.name)}</strong><span>${player.rouletteEliminated ? "Raus" : game.roulettePending.includes(player.id) ? "Noch dran" : "Weiter"}</span>
      </div>`).join("")}</div>
    </section>
    ${!game.finishedAt ? `<div class="turn-panel">
      <div class="turn-head"><div><p class="hint" style="color:rgba(255,255,255,.72)">Am Zug</p><div class="turn-player">${escapeHtml(current.name)}</div></div><span class="small-pill">${hit ? "Getroffen!" : `${3 - throws.length} Darts uebrig`}</span></div>
      <div class="throw-summary" aria-label="Zielfeld und aktuelle Eingabe">
        <div class="throw-entry"><span class="throw-label">Eingabe</span><div class="throw-list">${renderDartSlots(game)}</div></div>
        <div class="throw-projection"><span class="throw-label">Ziel</span><strong>${escapeHtml(rouletteTargetName(game.rouletteTarget))}</strong></div>
        ${renderDartModifiers(game)}
      </div>
      <p class="roulette-rule">${game.rouletteScope === "all" ? "Nur genau dieses Feld zaehlt: Single, Double, Triple, Bull und Bullseye sind verschieden." : "Nur das ausgeloste Single-Feld zaehlt."}</p>
      ${renderDartPad(game)}
      <div class="actions"><button class="primary" data-action="submit-round" ${!hit && throws.length < 3 ? "disabled" : ""}>${hit ? "Treffer bestaetigen" : "Drei Wuerfe bestaetigen"}</button>
        <button class="secondary" data-action="remove-last-dart" ${throws.length ? "" : "disabled"}>Wurf zurueck</button>
        <button class="secondary" data-action="undo" ${game.history.length ? "" : "disabled"}>Runde zurueck</button>
        <button class="ghost" data-action="clear-throws" ${throws.length ? "" : "disabled"}>Runde leeren</button>
        <button class="danger" data-action="cancel-game">Spiel abbrechen</button></div>
    </div>` : ""}
    ${state.message ? `<div class="message">${escapeHtml(state.message)}</div>` : ""}
  </section>`;
}

function renderSharedScore(game) {
  return `
    <section class="shared-score" aria-label="Gemeinsamer Rest">
      <div class="shared-score-head"><span class="small-pill">Restjagd</span><span class="hint">Start ${game.startScore} &middot; ${game.checkout === "double" ? "Double Out" : "Einfach"}</span></div>
      <p class="hint">Gemeinsamer Rest</p>
      <div class="remaining">${game.sharedRemaining}</div>
      <div class="shared-players" aria-label="Spielreihenfolge">
        ${game.players.map((player, index) => `<div class="shared-player ${index === game.currentIndex && !game.finishedAt ? "active" : ""}">
          ${renderAvatar(player, "tiny")}<strong>${escapeHtml(player.name)}</strong>
          ${index === game.currentIndex && !game.finishedAt ? '<span class="turn-badge">DRAN</span>' : ""}
        </div>`).join("")}
      </div>
    </section>`;
}

function renderDartButton(value, label, type, enabled) {
  const pressed = dartFeedback && dartFeedback.gameId === state.activeGame?.id && dartFeedback.inputLabel === label;
  return `<button class="dart-button ${type}${pressed ? " dart-feedback" : ""}" data-action="add-dart" data-value="${value}" data-label="${label}" data-type="${type}" ${enabled ? "" : "disabled"}>${label}</button>`;
}

function getDartEntryGame(game) {
  return game.finishedAt && game.checkoutEdit ? game.checkoutEdit.before : game;
}

function getSelectedDartIndex(game) {
  const darts = getDartEntryGame(game).currentThrows || [];
  if (inputGameId !== game.id) {
    inputGameId = game.id;
    selectedDartIndex = darts.length - 1;
    replaceSelectedDart = false;
  }
  if (selectedDartIndex < 0 || selectedDartIndex >= darts.length) selectedDartIndex = darts.length - 1;
  return selectedDartIndex;
}

function renderDartSlots(game) {
  const entry = getDartEntryGame(game);
  const darts = entry.currentThrows || [];
  const selected = getSelectedDartIndex(game);
  const scoredDarts = isDartRoulette(game) ? darts.length : evaluateTurn(entry).usedDarts.length;
  return [0, 1, 2].map((index) => `<button class="dart-slot${darts[index] ? "" : " is-empty"}${selected === index ? " selected" : ""}${dartFeedback?.gameId === game.id && selected === index ? " dart-change-pop" : ""}${darts[index] && index >= scoredDarts ? " is-unscored" : ""}" data-action="select-dart" data-index="${index}" aria-label="${index + 1}. Dart${darts[index] ? `: ${escapeHtml(darts[index].label)} bearbeiten${index >= scoredDarts ? ", zählt nach Checkout oder Bust nicht" : ""}` : ""}" aria-pressed="${selected === index}" ${darts[index] ? "" : "disabled"}>${darts[index] ? escapeHtml(darts[index].label) : `${index + 1}. Dart`}</button>`).join("");
}

function renderDartModifiers(game) {
  const dart = getDartEntryGame(game).currentThrows[getSelectedDartIndex(game)];
  const editable = dart && ["single", "double", "triple"].includes(dart.type);
  const feedback = dartFeedback && dartFeedback.gameId === game.id;
  return `<div class="dart-modifiers" role="group" aria-label="Ausgewählten Dart ändern">${[["single", "Einfach"], ["double", "Double"], ["triple", "Triple"]].map(([type, label]) => `<button class="dart-modifier ${type}${feedback && dartFeedback.modifier === type ? " dart-feedback" : ""}" data-action="set-dart-type" data-type="${type}" aria-pressed="${Boolean(editable && dart.type === type)}" ${editable ? "" : "disabled"}>${label}</button>`).join("")}${feedback ? `<span class="input-announcement" role="status">${escapeHtml(dartFeedback.label)}</span>` : ""}</div>`;
}

function renderDartPad(game) {
  const entry = getDartEntryGame(game);
  const darts = entry.currentThrows || [];
  const selected = getSelectedDartIndex(game);
  const canReplace = Boolean(game.startSelection) || (selected >= 0 && (replaceSelectedDart || Boolean(game.checkoutEdit)));
  const terminal = isDartRoulette(game) ? darts.some((item) => isRouletteHit(item, game.rouletteTarget)) || darts.length >= 3 : evaluateTurn(entry).terminal;
  const enabled = canReplace || (!game.finishedAt && !terminal && darts.length < 3);
  return `<div class="dart-pad compact-dart-pad" aria-label="Dartfelder">
    <div class="dart-grid">${dartNumbers.map((number) => renderDartButton(number, String(number), "single", enabled)).join("")}</div>
    <div class="bull-grid">${renderDartButton(0, "Vorbei", "miss", enabled)}${renderDartButton(25, "Bull", "bull", enabled)}${renderDartButton(50, "Bullseye", "bullseye", enabled)}</div>
  </div>`;
}

function renderScoreCard(player, active) {
  const average = player.totalDarts > 0
    ? (3 * player.throwsTotal / player.totalDarts).toFixed(1).replace(".", ",")
    : "–";
  const reaction = state.activeGame && state.activeGame.lastReaction && state.activeGame.lastReaction.playerId === player.id
    ? state.activeGame.lastReaction.type
    : "";
  return `
    <article class="scorecard ${active ? "active" : ""}" style="--player-color:${player.color}">
      <div class="scorecard-head">
        <div class="player-name">
          ${renderAvatar(player, "small", active ? "active" : reaction)}
          <strong>${escapeHtml(player.name)}</strong>
        </div>
        ${active ? `<span class="turn-badge">DRAN</span>` : ""}
      </div>
      <div class="remaining">${player.remaining}</div>
      <div class="metric-line">Runden: ${player.rounds} · Bestwurf: ${player.highestThrow} · <span title="Punkte pro drei Darts">AVG: ${average}</span></div>
    </article>
  `;
}

function renderWinner(game) {
  const winner = game.players.find((player) => player.id === game.winnerId);
  const soloClassic = !isRestjagd(game) && game.players.length === 1;
  return `
    <div class="winner">
      <div class="winner-line">
        ${winner ? renderAvatar(winner, "small", "winner") : ""}
        <h2>${soloClassic ? `${game.startScore} geschafft, ${escapeHtml(winner ? winner.name : "Spieler")}!` : `${escapeHtml(winner ? winner.name : "Gewinner")} gewinnt!`}</h2>
      </div>
      <p>${isRestjagd(game) ? (game.players.length === 1 ? `Geschafft mit ${game.dartsThrown} Darts. ` : "") + "DartMix wird ohne Statistik und Spielhistorie gespielt." : soloClassic ? "Die Solo-Runde und deine Wurfwerte wurden gespeichert. Dafuer gibt es keine Siege oder Ranglistenpunkte." : "Das Spiel wurde gespeichert und ist jetzt in der Statistik."}</p>
      <div class="actions">
        ${isRestjagd(game) ? '<button class="primary" data-action="restjagd-rematch">Noch eine Runde</button>' : ""}
        <button class="${isRestjagd(game) ? "secondary" : "primary"}" data-action="new-game">Neues Spiel</button>
      </div>
    </div>
  `;
}

function renderStatsView() {
  const stats = getStats();
  const ranked = [...stats.values()].sort((a, b) => b.points - a.points || b.wins - a.wins
    || b.competitiveAverage - a.competitiveAverage || a.name.localeCompare(b.name, "de-DE"));
  const recent = [...getClassicMatches()].slice(-6).reverse();

  if (activeStatsPlayerId) {
    const detail = stats.get(activeStatsPlayerId);
    if (detail) return renderPlayerStatsView(detail, recent);
    activeStatsPlayerId = null;
  }

  return `
    <section class="grid two-col">
      <div class="panel panel-pad">
        <div class="section-title">
          <h2>Globale Statistik</h2>
          <span class="small-pill">${getClassicMatches().length} Spiele</span>
        </div>
        <div class="table">
          ${ranked.length ? ranked.map((row, index) => renderRankRow(row, index)).join("") : `<div class="empty">Noch keine gespeicherten Spiele.</div>`}
        </div>
      </div>

      <div class="grid">
        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Bestwerte</h2>
          </div>
          ${renderBestStats(ranked)}
        </div>

        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Treffer-Details</h2>
            <span class="hint">Antippen</span>
          </div>
          ${renderGlobalHitCategories()}
        </div>

        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Letzte Spiele</h2>
          </div>
          <div class="table">
            ${recent.length ? recent.map(renderHistoryRow).join("") : `<div class="empty">Hier erscheinen spaeter die letzten Partien.</div>`}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderRankRow(row, index) {
  return `
    <button class="rank-row rank-button" data-action="show-player-stats" data-player-id="${row.id}">
      <div class="rank-number">${index + 1}</div>
      <div>
        <div class="player-name">
          ${renderAvatar(row, "tiny")}
          <strong>${escapeHtml(row.name)}</strong>
        </div>
        <div class="metric-line">${row.wins} Siege - ${row.games} Spiele${row.soloGames ? ` (${row.soloGames} Solo)` : ""} - Schnitt ${row.average}</div>
      </div>
      <span class="small-pill">${row.points} Pkt</span>
    </button>
  `;
}

function renderPlayerStatsView(row) {
  const playerMatches = [...getClassicMatches()]
    .filter((match) => match.players.some((player) => player.id === row.id))
    .slice(-6)
    .reverse();
  const topDarts = getTopDarts(row.dartCounts, 8);

  return `
    <section class="grid two-col">
      <div class="panel panel-pad">
        <div class="section-title">
          <button class="secondary compact-button" data-action="back-to-global">Zurueck</button>
          <span class="small-pill">${row.points} Punkte</span>
        </div>
        <div class="player-detail-head">
          ${renderAvatar(row, "large", "active")}
          <div>
            <h2>${escapeHtml(row.name)}</h2>
            <p class="hint">${row.games} Spiele${row.soloGames ? ` (${row.soloGames} Solo)` : ""} - ${row.wins} Siege - ${row.losses} Niederlagen</p>
          </div>
        </div>

        <div class="stats-grid personal-grid">
          <div class="stat-box"><span class="stat-value">${row.average}</span><span class="stat-label">Schnitt pro Runde</span></div>
          <div class="stat-box"><span class="stat-value">${row.highestThrow}</span><span class="stat-label">Bester Wurf</span></div>
          <div class="stat-box"><span class="stat-value">${row.bestRound}</span><span class="stat-label">Beste Runde</span></div>
          <div class="stat-box"><span class="stat-value">${row.totalDarts}</span><span class="stat-label">Darts erfasst</span></div>
          <div class="stat-box"><span class="stat-value">${row.typeCounts.triple}</span><span class="stat-label">Triple getroffen</span></div>
          <div class="stat-box"><span class="stat-value">${row.typeCounts.double}</span><span class="stat-label">Double getroffen</span></div>
        </div>

        <div class="player-hit-breakdown">
          <div class="section-title">
            <h2>Eigene Treffer</h2>
            <span class="hint">Feld und Anzahl</span>
          </div>
          ${renderPlayerHitGroups(row.dartCounts)}
        </div>
      </div>

      <div class="grid">
        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Haeufige Felder</h2>
          </div>
          <div class="dart-frequency">
            ${topDarts.length ? topDarts.map((item) => renderDartFrequency(item, row.totalDarts)).join("") : `<div class="empty">Noch keine einzelnen Dartfelder gespeichert.</div>`}
          </div>
        </div>

        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Wurfarten</h2>
          </div>
          <div class="stats-grid">
            <div class="stat-box"><span class="stat-value">${row.typeCounts.single}</span><span class="stat-label">Single</span></div>
            <div class="stat-box"><span class="stat-value">${row.typeCounts.double}</span><span class="stat-label">Double</span></div>
            <div class="stat-box"><span class="stat-value">${row.typeCounts.triple}</span><span class="stat-label">Triple</span></div>
            <div class="stat-box"><span class="stat-value">${row.typeCounts.bull + row.typeCounts.bullseye}</span><span class="stat-label">Bull</span></div>
            <div class="stat-box"><span class="stat-value">${row.typeCounts.miss}</span><span class="stat-label">Vorbei</span></div>
            <div class="stat-box"><span class="stat-value">${row.winRate}%</span><span class="stat-label">Siegquote</span></div>
          </div>
        </div>

        <div class="panel panel-pad">
          <div class="section-title">
            <h2>Letzte Spiele</h2>
          </div>
          <div class="table">
            ${playerMatches.length ? playerMatches.map(renderHistoryRow).join("") : `<div class="empty">Noch keine Spiele fuer diesen Spieler.</div>`}
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderDartFrequency(item, totalDarts) {
  const percent = totalDarts ? Math.round((item.count / totalDarts) * 100) : 0;
  return `
    <div class="frequency-row">
      <strong>${escapeHtml(item.label)}</strong>
      <div class="frequency-track"><span style="width:${percent}%"></span></div>
      <span class="small-pill">${item.count}x</span>
    </div>
  `;
}

function renderPlayerHitGroups(counts) {
  const groups = [
    { label: "Triple", type: "triple", entries: getPlayerHitEntries(counts, /^T\d+$/) },
    { label: "Double", type: "double", entries: getPlayerHitEntries(counts, /^D\d+$/) },
    { label: "Bull", type: "bull", entries: getPlayerHitEntries(counts, /^(Bull|Bullseye)$/) }
  ];

  return `
    <div class="player-hit-groups">
      ${groups.map((group) => `
        <div class="player-hit-group">
          <strong>${group.label}</strong>
          <div class="player-hit-chips">
            ${group.entries.length
              ? group.entries.map((entry) => `<span class="player-hit-chip ${group.type}"><span>${escapeHtml(entry.label)}</span><b>${entry.count}x</b></span>`).join("")
              : `<span class="hint">Noch keine Treffer</span>`}
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function getPlayerHitEntries(counts, pattern) {
  return Object.entries(counts || {})
    .filter(([label, count]) => pattern.test(label) && Number(count) > 0)
    .map(([label, count]) => ({ label, count: Number(count) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "de-DE", { numeric: true }));
}

function getTopDarts(counts, limit) {
  return Object.entries(counts || {})
    .map(([label, count]) => ({ label, count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function renderBestStats(ranked) {
  const mostWins = [...ranked].sort((a, b) => b.wins - a.wins)[0];
  const highest = [...ranked].filter((row) => row.rounds > 0).sort((a, b) => b.highestThrow - a.highestThrow)[0];
  const bestAverage = [...ranked].filter((row) => row.rounds > 0).sort((a, b) => b.average - a.average)[0];
  const highestNames = highest ? ranked.filter((row) => row.rounds > 0 && row.highestThrow === highest.highestThrow).map((row) => row.name).join(", ") : "-";
  const highestRoutes = highest ? getHighestThrowRoutes(highest.highestThrow, ranked) : [];
  const bestAverageNames = bestAverage ? ranked.filter((row) => row.rounds > 0 && row.average === bestAverage.average).map((row) => row.name).join(", ") : "-";
  const t20Hunter = [...ranked]
    .map((row) => ({ name: row.name, count: Number((row.dartCounts || {})["T20"] || 0) }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  const played = getClassicMatches().length;

  return `
    <div class="stats-grid">
      <div class="stat-box"><span class="stat-value">${played}</span><span class="stat-label">Spiele</span></div>
      <div class="stat-box"><span class="stat-value">${mostWins ? escapeHtml(mostWins.name) : "-"}</span><span class="stat-label">Meiste Siege</span></div>
      <div class="stat-box"><span class="stat-value">${highest ? highest.highestThrow : 0}</span><span class="stat-label">Hoechster Wurf</span><span class="stat-owner">${escapeHtml(highestNames)}</span>${highestRoutes.map((route) => `<span class="stat-route">${highestRoutes.length > 1 ? `${escapeHtml(route.name)}: ` : ""}${route.darts.map((dart) => escapeHtml(dart.label)).join(" · ")}</span>`).join("")}</div>
      <div class="stat-box"><span class="stat-value">${bestAverage ? bestAverage.average : 0}</span><span class="stat-label">Bester Schnitt</span><span class="stat-owner">${escapeHtml(bestAverageNames)}</span></div>
      <div class="stat-box">
        <span class="stat-value stat-inline">
          <span>${t20Hunter ? escapeHtml(t20Hunter.name) : "-"}</span>
          <small>${t20Hunter ? `${t20Hunter.count}x` : "0x"}</small>
        </span>
        <span class="stat-label">T20 Jaeger</span>
      </div>
    </div>
  `;
}

function getRecordedRoundDarts(round, score) {
  if (!round || round.bust || !Array.isArray(round.darts) || !round.darts.length) return null;
  if (score !== undefined && Number(round.score) !== score) return null;
  const darts = round.darts.filter((dart) => dart && dart.label && Number.isFinite(Number(dart.value)));
  if (darts.length !== round.darts.length) return null;
  if (score !== undefined && darts.reduce((total, dart) => total + Number(dart.value), 0) !== score) return null;
  return darts;
}

function getHighestThrowRoutes(score, ranked) {
  const leaders = new Map(ranked.filter((row) => row.rounds > 0 && row.highestThrow === score).map((row) => [row.id, row.name]));
  const routes = new Map();
  getClassicMatches().forEach((match) => (match.players || []).forEach((player) => {
    if (!leaders.has(player.id)) return;
    (player.roundDetails || []).forEach((round) => {
      const darts = getRecordedRoundDarts(round, score);
      if (!darts) return;
      const key = `${player.id}:${darts.map((dart) => dart.label).join(",")}`;
      if (!routes.has(key)) routes.set(key, { name: leaders.get(player.id), darts });
    });
  }));
  return [...routes.values()];
}

function getGlobalFeaturedCounts() {
  const counts = Object.fromEntries(globalTrackedDarts.map((dart) => [dart.label, 0]));
  getClassicMatches().forEach((match) => {
    (match.players || []).forEach((player) => {
      if (player.aiLevel) return;
      globalTrackedDarts.forEach((dart) => {
        counts[dart.label] += Number((player.dartCounts || {})[dart.label] || 0);
      });
    });
  });
  return counts;
}

function renderGlobalHitCategories() {
  const counts = getGlobalFeaturedCounts();
  const tripleTotal = ["T18", "T17", "T20"].reduce((total, label) => total + counts[label], 0);
  const bullTotal = counts.Bull + counts.Bullseye;
  return `
    <div class="stats-grid">
      <button class="stat-box stat-action" data-action="show-global-hit-details" data-category="triple">
        <span class="stat-value">${tripleTotal}</span>
        <span class="stat-label">Triple</span>
      </button>
      <button class="stat-box stat-action" data-action="show-global-hit-details" data-category="bull">
        <span class="stat-value">${bullTotal}</span>
        <span class="stat-label">Bull</span>
      </button>
    </div>
  `;
}

function renderGlobalHitDetails() {
  const counts = getGlobalFeaturedCounts();
  const isTriple = activeGlobalHitCategory === "triple";
  const details = (isTriple ? ["T18", "T17", "T20"] : ["Bull", "Bullseye"])
    .map((label) => ({ label, count: counts[label], type: globalTrackedDarts.find((dart) => dart.label === label).type }));
  return `
    <div class="modal-backdrop">
      <section class="hit-details-card" role="dialog" aria-modal="true" aria-label="Treffer-Details">
        <div class="editor-head">
          <div>
            <h2>${isTriple ? "Triple-Treffer" : "Bull-Treffer"}</h2>
            <p class="hint">Gesamt aus allen gespeicherten Spielen</p>
          </div>
          <button class="icon-button" data-action="close-global-hit-details" aria-label="Schliessen">X</button>
        </div>
        <div class="hit-detail-list">
          ${details.map((detail) => `
            <div class="hit-detail-row">
              <span class="detail-dart-chip ${detail.type}">${detail.label}</span>
              <strong>${detail.count}x getroffen</strong>
            </div>
          `).join("")}
        </div>
        <button class="secondary" data-action="close-global-hit-details">Schliessen</button>
      </section>
    </div>
  `;
}

function renderHistoryRow(match) {
  const solo = match.players.length === 1;
  const winner = state.players.find((player) => player.id === match.winnerId) || match.players.find((player) => player.id === match.winnerId);
  const date = new Date(match.finishedAt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  return `
    <button class="history-row history-button" data-action="show-match-details" data-match-id="${escapeHtml(match.id)}">
      <div>
        <strong>${solo ? `${escapeHtml(winner ? winner.name : "Unbekannt")}: ${match.startScore} solo geschafft` : `${escapeHtml(winner ? winner.name : "Unbekannt")} gewonnen`}</strong>
        <div class="metric-line">${date} - ${match.startScore} - ${match.checkout === "double" ? "Double Out" : "Einfach"} - ${solo ? "Solo" : match.players.map((player) => escapeHtml(player.name) + (player.aiLevel ? ` · KI Stufe ${player.aiLevel}` : "")).join(" gegen ")}</div>
        ${renderMatchHighlights(match)}
      </div>
      <span class="small-pill">${solo ? "Solo" : "+3"}</span>
    </button>
  `;
}

function renderMatchDetails() {
  const match = getClassicMatches().find((item) => item.id === activeMatchId);
  if (!match) return "";
  const hasDetails = match.players.some((player) => Array.isArray(player.roundDetails) && player.roundDetails.length);
  const date = new Date(match.finishedAt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

  return `
    <div class="modal-backdrop">
      <section class="match-details-card" role="dialog" aria-modal="true" aria-label="Spieldetails">
        <div class="editor-head">
          <div>
            <h2>Spieldetails</h2>
            <p class="hint">${date} - ${match.startScore} - ${match.checkout === "double" ? "Double Out" : "Einfach"}</p>
          </div>
          <button class="icon-button" data-action="close-match-details" aria-label="Schliessen">X</button>
        </div>
        <div class="match-detail-players">
          ${match.players.map(renderMatchPlayerDetails).join("")}
        </div>
        ${hasDetails ? "" : `<p class="empty">Für dieses alte Spiel wurden noch keine einzelnen Würfe gespeichert. Neue Spiele werden hier vollständig angezeigt.</p>`}
        <button class="secondary" data-action="close-match-details">Schliessen</button>
      </section>
    </div>
  `;
}

function renderMatchPlayerDetails(player) {
  const rounds = Array.isArray(player.roundDetails) ? player.roundDetails : [];
  return `
    <section class="match-player-details">
      <div class="section-title">
        <div class="player-name"><span class="dot" style="background:${player.color}"></span><h3>${escapeHtml(player.name)}</h3></div>
        <span class="small-pill">${player.rounds} Runden</span>
      </div>
      ${rounds.length ? rounds.map((roundDetail, index) => `
        <div class="round-detail-row">
          <span class="round-number">Runde ${index + 1}</span>
          <div class="round-darts">${(roundDetail.darts || []).map(renderDetailDart).join("")}</div>
          <span class="small-pill">${roundDetail.bust ? "Bust" : `${Number(roundDetail.score || 0)} Pkt`}</span>
        </div>
      `).join("") : `<p class="empty">Keine Wurfdetails vorhanden.</p>`}
    </section>
  `;
}

function renderDetailDart(dart) {
  const label = String(dart.label || dart.value || "0");
  const featured = featuredHistoryDarts.find((item) => item.label === label);
  if (!featured) return `<span class="detail-number">${escapeHtml(label)}</span>`;
  return `<span class="detail-dart-chip ${featured.type}">${escapeHtml(label)}</span>`;
}

function renderMatchHighlights(match) {
  const counts = {};
  (match.players || []).forEach((player) => mergeCounts(counts, player.dartCounts));
  const highlights = featuredHistoryDarts
    .map((dart) => ({ ...dart, count: Number(counts[dart.label] || 0) }))
    .filter((dart) => dart.count > 0);
  const winner = (match.players || []).find((player) => player.id === match.winnerId);
  const finalRound = winner && Array.isArray(winner.roundDetails) ? winner.roundDetails[winner.roundDetails.length - 1] : null;
  const finishDarts = getRecordedRoundDarts(finalRound);
  if (!highlights.length && !finishDarts) return "";

  return `
    <div class="history-highlights" aria-label="Besondere Würfe und Finish in diesem Spiel">
      ${highlights.map((dart) => `<span class="history-dart-chip ${dart.type}"><span>${dart.label}</span><strong>${dart.count}x</strong></span>`).join("")}
      ${finishDarts ? `<span class="history-dart-chip finish"><span>Finish</span><strong>${finishDarts.map((dart) => escapeHtml(dart.label)).join(" · ")}</strong></span>` : ""}
    </div>
  `;
}

function renderPlayersView() {
  return `
    <section class="grid two-col">
      <div class="panel panel-pad">
        <div class="section-title">
          <h2>Spieler</h2>
          <span class="small-pill">${state.players.length}</span>
        </div>
        <div class="table">
          ${state.players.map(renderPlayerRow).join("")}
        </div>
      </div>

      <div class="panel panel-pad">
        <div class="section-title">
          <h2>Neu anlegen</h2>
        </div>
        <form class="form-row" data-action="add-player-form">
          <input class="text-input" name="playerName" maxlength="18" autocomplete="off" placeholder="Name, z. B. Opa" aria-label="Neuer Spielername">
          <button class="primary" type="submit">Hinzufuegen</button>
        </form>
        <p class="footer-note">Tipp: Kurze Namen sind im Spiel am besten lesbar.</p>
      </div>
    </section>
  `;
}

function renderPlayerRow(player) {
  const stat = getStats().get(player.id);
  return `
    <article class="player-row">
      <div>
        <div class="player-name">
          ${renderAvatar(player, "tiny")}
          <strong>${escapeHtml(player.name)}</strong>
        </div>
        <div class="metric-line">${stat ? stat.games : 0} Spiele - ${stat ? stat.wins : 0} Siege - ${stat ? stat.points : 0} Punkte</div>
      </div>
      <div class="row-actions">
        <button class="avatar-open-button" title="Avatar erstellen" aria-label="${escapeHtml(player.name)} Avatar erstellen" data-action="open-avatar" data-player-id="${player.id}">Avatar</button>
        <button class="icon-button" title="Umbenennen" aria-label="${escapeHtml(player.name)} umbenennen" data-action="rename-player" data-player-id="${player.id}">A</button>
        <button class="icon-button" title="Loeschen" aria-label="${escapeHtml(player.name)} loeschen" data-action="delete-player" data-player-id="${player.id}">X</button>
      </div>
    </article>
  `;
}

function renderAvatar(player, size = "tiny", reaction = "") {
  const avatar = normalizeAvatar(player.avatar, player.color);
  const classes = [
    "mi-avatar",
    `mi-${size}`,
    `hair-${avatar.hair}`,
    `eyes-${avatar.eyes}`,
    `mouth-${avatar.mouth}`,
    `facial-${avatar.facialHair}`,
    `hairtex-${avatar.hairTexture}`,
    `beardtex-${avatar.beardTexture}`,
    `brows-${avatar.brows}`,
    `shirt-${avatar.shirtPattern}`,
    `accessory-${avatar.accessory}`,
    avatar.glasses !== "no" ? "has-glasses" : "",
    `glasses-${avatar.glasses}`,
    reaction ? `react-${reaction}` : ""
  ].filter(Boolean).join(" ");
  const style = `--skin:${avatar.skin};--hair:${avatar.hairColor};--shirt:${avatar.shirt}`;

  return `
    <span class="${classes}" style="${style}" aria-hidden="true">
      <span class="mi-body"></span>
      <span class="mi-neck"></span>
      <span class="mi-head">
        <span class="mi-ear left"></span>
        <span class="mi-ear right"></span>
        <span class="mi-hair"></span>
        <span class="mi-eye left"></span>
        <span class="mi-eye right"></span>
        <span class="mi-brow left"></span>
        <span class="mi-brow right"></span>
        <span class="mi-glasses"></span>
        <span class="mi-nose"></span>
        <span class="mi-mouth"></span>
        <span class="mi-stache"></span>
        <span class="mi-beard"></span>
      </span>
      <span class="mi-accessory"></span>
    </span>
  `;
}

function renderAvatarEditor() {
  const player = state.players.find((item) => item.id === avatarEditorPlayerId);
  if (!player) return "";
  const avatar = normalizeAvatar(player.avatar, player.color);
  return `
    <div class="modal-backdrop avatar-backdrop">
      <section class="avatar-editor" role="dialog" aria-modal="true" aria-label="Figur erstellen">
        <div class="editor-head">
          <div>
            <h2>${escapeHtml(player.name)}s Mi</h2>
            <p class="hint">Kleine Figur fuer Spiel und Spielerkarte.</p>
          </div>
          <button class="icon-button" data-action="close-avatar" aria-label="Schliessen">X</button>
        </div>

        <div class="editor-preview">
          ${renderAvatar({ ...player, avatar }, "large", "active")}
        </div>

        <div class="avatar-fields" aria-label="Avatar anpassen">
        ${renderAvatarField("Haut", "skin", avatarOptions.skin, avatar.skin, "color")}
        ${renderAvatarField("Haare", "hair", avatarOptions.hair, avatar.hair, "label")}
        ${renderAvatarField("Haarfarbe", "hairColor", avatarOptions.hairColor, avatar.hairColor, "color")}
        ${renderAvatarField("Haarstruktur", "hairTexture", avatarOptions.hairTexture, avatar.hairTexture, "label")}
        ${renderAvatarField("Augenbrauen", "brows", avatarOptions.brows, avatar.brows, "label")}
        ${renderAvatarField("Augen", "eyes", avatarOptions.eyes, avatar.eyes, "label")}
        ${renderAvatarField("Mund", "mouth", avatarOptions.mouth, avatar.mouth, "label")}
        ${renderAvatarField("Bart", "facialHair", avatarOptions.facialHair, avatar.facialHair, "label")}
        ${renderAvatarField("Bartstruktur", "beardTexture", avatarOptions.beardTexture, avatar.beardTexture, "label")}
        ${renderAvatarField("Brille", "glasses", avatarOptions.glasses, avatar.glasses, "label")}
        ${renderAvatarField("Trikot", "shirt", avatarOptions.shirt, avatar.shirt, "color")}
        ${renderAvatarField("Trikotmuster", "shirtPattern", avatarOptions.shirtPattern, avatar.shirtPattern, "label")}
        ${renderAvatarField("Extra", "accessory", avatarOptions.accessory, avatar.accessory, "label")}
        </div>
      </section>
    </div>
  `;
}

function renderAvatarField(title, field, values, current, type) {
  return `
    <div class="avatar-field">
      <div class="pad-title">${title}</div>
      <div class="avatar-options">
        ${values.map((value) => {
          const active = value === current;
          const content = type === "color"
            ? `<span class="swatch" style="background:${value}"></span>`
            : escapeHtml(getAvatarLabel(field, value));
          return `<button class="avatar-choice ${active ? "active" : ""}" data-action="set-avatar" data-field="${field}" data-value="${value}" aria-label="${escapeHtml(title)} ${escapeHtml(getAvatarLabel(field, value))}" aria-pressed="${active}">${content}</button>`;
        }).join("")}
      </div>
    </div>
  `;
}

function getAvatarLabel(field, value) {
  const labels = {
    hair: { short: "Kurz", spike: "Wild", side: "Seitlich", cap: "Cap", bald: "Glatze" },
    hairTexture: { plain: "Glatt", shine: "Glanz", streaks: "Straehnen", salt: "Grau" },
    brows: { soft: "Normal", thick: "Dick", focus: "Fokus", wild: "Wild" },
    eyes: { normal: "Normal", happy: "Froh", focus: "Fokus", sleepy: "Muede", wide: "Gross" },
    mouth: { smile: "Lachen", grin: "Grinsen", focus: "Ernst", open: "Oh!", smirk: "Schief" },
    facialHair: { none: "Ohne", stache: "Schnauzer", goatee: "Kinnbart", beard: "Bart", full: "Vollbart", chops: "Koteletten" },
    beardTexture: { plain: "Glatt", shine: "Glanz", streaks: "Straehnen", salt: "Grau" },
    glasses: { no: "Nein", round: "Rund", square: "Eckig", sun: "Sonne" },
    shirtPattern: { plain: "Glatt", stripe: "Streifen", sash: "Schraeg", dots: "Punkte" },
    accessory: { none: "Ohne", dart: "Dart", medal: "Medaille", star: "Stern" }
  };
  return labels[field] && labels[field][value] ? labels[field][value] : value;
}

function getStats() {
  const stats = new Map();
  state.players.forEach((player) => {
    stats.set(player.id, {
      id: player.id,
      name: player.name,
      color: player.color,
      avatar: normalizeAvatar(player.avatar, player.color),
      games: 0,
      competitiveGames: 0,
      soloGames: 0,
      competitiveThrowsTotal: 0,
      competitiveRounds: 0,
      competitiveAverage: 0,
      wins: 0,
      losses: 0,
      points: 0,
      throwsTotal: 0,
      rounds: 0,
      highestThrow: 0,
      average: 0,
      bestRound: 0,
      winRate: 0,
      totalDarts: 0,
      dartCounts: {},
      typeCounts: createTypeCounts(),
      roundScores: []
    });
  });

  getClassicMatches().forEach((match) => {
    const solo = match.players.length === 1;
    match.players.forEach((snapshot) => {
      const row = stats.get(snapshot.id);
      if (!row) return;
      row.games += 1;
      if (solo) row.soloGames += 1;
      else row.competitiveGames += 1;
      row.rounds += snapshot.rounds;
      row.throwsTotal += snapshot.throwsTotal;
      if (!solo) {
        row.competitiveRounds += snapshot.rounds;
        row.competitiveThrowsTotal += snapshot.throwsTotal;
      }
      row.highestThrow = Math.max(row.highestThrow, snapshot.highestThrow);
      row.totalDarts += snapshot.totalDarts || 0;
      mergeCounts(row.dartCounts, snapshot.dartCounts);
      mergeCounts(row.typeCounts, snapshot.typeCounts);
      if (Array.isArray(snapshot.roundScores)) {
        row.roundScores.push(...snapshot.roundScores);
      }
      // Solo rounds count towards throwing records, never towards the head-to-head ranking.
      if (!solo && snapshot.id === match.winnerId) {
        row.wins += 1;
        row.points += 3;
      } else if (!solo) {
        row.losses += 1;
      }
    });
  });

  stats.forEach((row) => {
    row.average = row.rounds ? round(row.throwsTotal / row.rounds) : 0;
    row.competitiveAverage = row.competitiveRounds ? round(row.competitiveThrowsTotal / row.competitiveRounds) : 0;
    row.bestRound = row.roundScores.length ? Math.max(...row.roundScores) : row.highestThrow;
    row.winRate = row.competitiveGames ? Math.round((row.wins / row.competitiveGames) * 100) : 0;
  });

  return stats;
}

function mergeCounts(target, source) {
  Object.entries(source || {}).forEach(([key, value]) => {
    target[key] = (target[key] || 0) + Number(value || 0);
  });
}

function openFamilyCodeEditor() {
  familyCodeEditorOpen = true;
  render();
}

function closeFamilyCodeEditor() {
  familyCodeEditorOpen = false;
  render();
}

function changeFamilyCode(code) {
  const familyCode = normalizeFamilyCode(code);
  if (!familyCode || familyCode.length < 4) {
    state.message = "Bitte einen Familien-Code mit mindestens 4 Zeichen eingeben.";
    familyCodeEditorOpen = false;
    saveAndRender();
    return;
  }

  if (familyCode === state.sync.familyCode) {
    familyCodeEditorOpen = false;
    render();
    return;
  }

  state.sync.enabled = true;
  state.sync.familyCode = familyCode;
  state.sync.lastSyncedAt = "";
  state.sync.lastResetAt = "";
  state.sync.deletedPlayerIds = [];
  state.sync.matchTombstones = {};
  state.sync.retiredGameIds = [];
  knownRemoteMatchIds = new Set();
  state.sync.pending = { players: true, matches: [], activeGame: null, activeClear: null };
  stopFamilyResetWatcher();
  stopFamilyDataWatchers();
  stopActiveGameWatcher();
  state.message = "Familien-Code geaendert.";
  familyCodeEditorOpen = false;
  setSyncRuntime(navigator.onLine ? "syncing" : "offline", navigator.onLine ? "Neue Familie wird abgeglichen." : "Offline. Der neue Code wird spaeter abgeglichen.", "", false);
  saveAndRender();
  queueSync();
  if (state.activeGame) queueActiveGameSync(-1);
}

async function resetFamilyTree() {
  const familyCode = state.sync.familyCode;
  const firstOk = confirm(`Familie ${familyCode} wirklich komplett zuruecksetzen? Spieler, Spiele und Statistiken werden geloescht.`);
  if (!firstOk) return;

  if (!navigator.onLine) {
    state.message = "Reset braucht Internet, damit Firebase wirklich geleert wird.";
    familyCodeEditorOpen = false;
    setSyncRuntime("offline", "Offline. Reset wurde nicht ausgefuehrt.", "", false);
    saveAndRender();
    return;
  }

  syncRunning = true;
  familyCodeEditorOpen = false;
  setSyncRuntime("syncing", "Familie wird geleert.");
  render();

  try {
    const db = await ensureFirebaseSession();
    const familyRef = db.collection("families").doc(familyCode);
    const resetAt = new Date().toISOString();
    await clearFamilyCollection(familyRef, "players");
    await clearFamilyCollection(familyRef, "matches");
    await clearFamilyCollection(familyRef, "activeGames");
    await familyRef.set({
      code: familyCode,
      app: "NobsiBoard",
      resetAt,
      updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    resetLocalFamilyState(familyCode, resetAt);
    setSyncRuntime("synced", "Familie ist frisch und leer.", "", false);
    saveState();
  } catch (error) {
    state.message = "Reset konnte Firebase nicht leeren. Bitte Internet und Regeln pruefen.";
    setSyncRuntime("error", "Reset nicht abgeschlossen.", error && error.message ? error.message : "", false);
    saveState();
  } finally {
    syncRunning = false;
    render();
  }
}

async function clearFamilyCollection(familyRef, collectionName) {
  const snapshot = await familyRef.collection(collectionName).get();
  const docs = snapshot.docs;
  for (let index = 0; index < docs.length; index += 400) {
    const batch = firebaseDb.batch();
    docs.slice(index, index + 400).forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

function resetLocalFamilyState(familyCode, resetAt = new Date().toISOString(), message = "Familie wurde komplett zurueckgesetzt.") {
  state = {
    ...clone(defaultState),
    players: [],
    matches: [],
    setup: {
      ...clone(defaultState.setup),
      mode: "classic",
      startScore: 501,
      checkout: "straight",
      checkoutHelp: true,
      selectedPlayerIds: []
    },
    sync: {
      enabled: true,
      familyCode,
      lastSyncedAt: new Date().toISOString(),
      lastResetAt: resetAt,
      deletedPlayerIds: [],
      matchTombstones: {},
      retiredGameIds: [],
      pending: { players: false, matches: [], activeGame: null, activeClear: null }
    },
    activeGame: null,
    welcomeSeen: true,
    message
  };
  guestPlayers = [];
  avatarEditorPlayerId = null;
  activeStatsPlayerId = null;
  knownRemoteMatchIds = new Set();
  modePickerOpen = false;
}

function queueSync({ matchId = "" } = {}) {
  if (!isSyncEnabled()) return;
  familySyncRevision += 1;
  if (matchId) {
    state.sync.pending.matches = [...new Set([...state.sync.pending.matches, matchId])];
  } else {
    state.sync.pending.players = true;
  }
  saveState();
  if (!navigator.onLine) {
    setSyncRuntime("offline", "Offline. Neue Ergebnisse bleiben gespeichert und werden automatisch gesendet.");
    return;
  }
  setSyncRuntime("syncing", "Lokale Änderungen werden übertragen.");
  window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => {
    syncWithFirebase({ manual: false });
  }, 700);
}

async function syncWithFirebase({ manual = false } = {}) {
  if (!isSyncEnabled() || syncRunning) return;
  if (!navigator.onLine) {
    const detail = "Offline. Neue Ergebnisse bleiben gespeichert und werden automatisch gesendet.";
    setSyncRuntime("offline", detail, "", false);
    if (manual) state.message = detail;
    saveState();
    renderMainOnly();
    return;
  }
  const runRevision = familySyncRevision;
  syncRunning = true;
  setSyncRuntime("syncing", "Spieler und fertige Spiele werden abgeglichen.");

  try {
    const db = await ensureFirebaseSession();
    const familyRef = db.collection("families").doc(state.sync.familyCode);
    watchFamilyReset(familyRef);
    watchFamilyData(familyRef);
    watchActiveGame(familyRef);
    await familyRef.set({
      code: state.sync.familyCode,
      app: "NobsiBoard",
      updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    const remoteResetApplied = await applyRemoteFamilyReset(familyRef);
    await deleteQueuedRemotePlayers(familyRef);
    await pullRemoteData(familyRef);
    await pushLocalData(familyRef, db);
    if (state.sync.pending.activeClear) {
      const pendingClear = state.sync.pending.activeClear;
      if (!await clearRemoteActiveGame(pendingClear.revision, pendingClear.id)
        && state.sync.pending.activeClear) {
        throw new Error("Partieabschluss konnte nicht online bestätigt werden.");
      }
    }

    state.sync.lastSyncedAt = new Date().toISOString();
    if (familySyncRevision === runRevision) {
      state.sync.pending.players = false;
      state.sync.pending.matches = [];
    }
    state.message = manual && !remoteResetApplied ? "Familien-Daten wurden abgeglichen." : state.message;
    setSyncRuntime("synced", getLastSyncText(), "", false);
    saveState();
  } catch (error) {
    const offline = !navigator.onLine || /network|offline|unavailable/i.test(String(error && error.message));
    const detail = offline
      ? "Offline. Neue Ergebnisse bleiben gespeichert und werden automatisch gesendet."
      : "Firebase ist noch nicht erreichbar. Pruefe Regeln und Internet.";
    setSyncRuntime(offline ? "offline" : "error", detail, error && error.message ? error.message : "", false);
    if (manual) state.message = detail;
    saveState();
  } finally {
    syncRunning = false;
    renderMainOnly();
    if (familySyncRevision !== runRevision && navigator.onLine) {
      window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => syncWithFirebase({ manual: false }), 700);
    }
  }
}

async function ensureFirebaseSession() {
  if (!window.firebase || !window.firebase.initializeApp || !window.firebase.firestore || !window.firebase.auth) {
    throw new Error("Firebase SDK wurde nicht geladen.");
  }

  if (!firebaseApp) {
    firebaseApp = window.firebase.apps && window.firebase.apps.length
      ? window.firebase.app()
      : window.firebase.initializeApp(firebaseConfig);
    firebaseDb = window.firebase.firestore();
    if (!firebasePersistenceTried) {
      firebasePersistenceTried = true;
      await firebaseDb.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    }
    firebaseAuth = window.firebase.auth();
  }

  if (!firebaseAuth.currentUser) {
    await firebaseAuth.signInAnonymously();
  }

  return firebaseDb;
}

function stopFamilyResetWatcher() {
  if (typeof familyResetUnsubscribe === "function") {
    familyResetUnsubscribe();
  }
  familyResetUnsubscribe = null;
  familyResetListenCode = "";
}

function stopFamilyDataWatchers() {
  familyDataUnsubscribes.forEach((unsubscribe) => {
    if (typeof unsubscribe === "function") unsubscribe();
  });
  familyDataUnsubscribes = [];
  familyDataListenCode = "";
}

function stopActiveGameWatcher() {
  if (typeof activeGameUnsubscribe === "function") activeGameUnsubscribe();
  activeGameUnsubscribe = null;
  activeGameListenCode = "";
}

function watchActiveGame(familyRef) {
  if (!familyRef || typeof familyRef.collection !== "function" || activeGameListenCode === state.sync.familyCode) return;

  stopActiveGameWatcher();
  activeGameListenCode = state.sync.familyCode;
  const activeGameRef = familyRef.collection("activeGames").doc("current");
  activeGameUnsubscribe = activeGameRef.onSnapshot((snapshot) => {
    if (activeGameListenCode !== state.sync.familyCode) return;
    activeGameListenerFailure = "";
    if (!snapshot.exists) return;
    const remoteGame = normalizeRemoteActiveGame(snapshot.data());
    if (!remoteGame) return;
    if ((state.sync.retiredGameIds || []).includes(remoteGame.id)) return;
    if (state.sync.pending.activeClear && state.sync.pending.activeClear.id === remoteGame.id) return;
    const localGame = state.activeGame;
    if (localGame && (localGame.supersededGameIds || []).includes(remoteGame.id)) return;
    const replacesLocal = localGame && (remoteGame.supersededGameIds || []).includes(localGame.id);
    const remoteRevision = Number(remoteGame.revision || 0);
    const localRevision = Number(localGame && localGame.revision || 0);
    const remoteIsNewer = !localGame
      || remoteGame.id !== localGame.id
      || remoteRevision > localRevision
      || (remoteRevision === localRevision && getTime(remoteGame.updatedAt) > getTime(localGame.updatedAt));
    if (!remoteIsNewer || (remoteGame.deviceId === DEVICE_ID && remoteGame.id === localGame?.id)) return;
    const hasLocalDarts = (localGame?.currentThrows || []).length
      && (!localGame.startSelection || localGame.deviceId === DEVICE_ID);
    if (localGame && !replacesLocal && (state.sync.pending.activeGame || hasLocalDarts)) {
      keepLocalActiveGame(remoteGame);
      return;
    }

    if (localGame && state.sync.pending.activeGame?.id === localGame.id) {
      state.sync.pending.activeGame = null;
      activeGameSyncPendingRevision = null;
    }
    state.activeGame = remoteGame;
    state.sync.retiredGameIds = [...new Set([...(state.sync.retiredGameIds || []), ...(remoteGame.supersededGameIds || [])])].slice(-64);
    state.message = "Die laufende Partie wurde von einem anderen Geraet aktualisiert.";
    saveAndRenderMain();
  }, (error) => {
    activeGameUnsubscribe = null;
    activeGameListenCode = "";
    activeGameListenerFailure = "Laufende Partie konnte nicht live geladen werden.";
    setSyncRuntime("error", activeGameListenerFailure, error && error.message ? error.message : "");
  });
}

function keepLocalActiveGame(remoteGame) {
  const game = state.activeGame;
  if (!game) return;
  if (remoteGame.id !== game.id) {
    game.supersededGameIds = [...new Set([...(game.supersededGameIds || []), remoteGame.id])].slice(-64);
  }
  game.revision = Math.max(Number(game.revision || 0), Number(remoteGame.revision || 0)) + 1;
  game.updatedAt = new Date().toISOString();
  game.deviceId = DEVICE_ID;
  state.sync.pending.activeGame = null;
  state.message = "";
  queueActiveGameSync(Number(remoteGame.revision || 0));
  saveAndRenderMain();
}

function watchFamilyData(familyRef) {
  if (!familyRef || typeof familyRef.collection !== "function" || familyDataListenCode === state.sync.familyCode) return;

  stopFamilyDataWatchers();
  familyDataListenCode = state.sync.familyCode;
  let playersReceived = false;
  let matchesReceived = false;
  const acknowledgeLiveData = () => {
    if (playersReceived && matchesReceived) familyListenerFailure = "";
  };

  const handleListenerError = (error) => {
    familyDataUnsubscribes = [];
    familyDataListenCode = "";
    familyListenerFailure = "Live-Synchronisierung nicht verfuegbar. Manuell pruefen bleibt moeglich.";
    setSyncRuntime("error", familyListenerFailure, error && error.message ? error.message : "");
  };

  const playerUnsubscribe = familyRef.collection("players").onSnapshot((snapshot) => {
    if (familyDataListenCode !== state.sync.familyCode) return;
    playersReceived = true;
    acknowledgeLiveData();
    const deletedPlayerIds = snapshot.docs
      .filter((doc) => doc.data() && doc.data().deleted === true)
      .map((doc) => doc.id);
    removeDeletedPlayers(deletedPlayerIds);

    const pendingDeletes = new Set(state.sync.deletedPlayerIds || []);
    const remotePlayers = snapshot.docs
      .filter((doc) => !(doc.data() && doc.data().deleted === true) && !pendingDeletes.has(doc.id))
      .map((doc) => normalizeRemotePlayer(doc.id, doc.data()))
      .filter(Boolean);
    mergeRemotePlayers(remotePlayers);
    ensureSelectedPlayers();
    saveState();
    renderMainOnly();
  }, handleListenerError);

  const matchUnsubscribe = familyRef.collection("matches").onSnapshot((snapshot) => {
    if (familyDataListenCode !== state.sync.familyCode) return;
    matchesReceived = true;
    acknowledgeLiveData();
    knownRemoteMatchIds = new Set(snapshot.docs.map((doc) => doc.id));
    const remoteMatches = snapshot.docs
      .map((doc) => normalizeRemoteMatch(doc.id, doc.data()))
      .filter(Boolean);
    mergeRemoteMatches(remoteMatches);
    saveState();
    renderMainOnly();
  }, handleListenerError);

  familyDataUnsubscribes = [playerUnsubscribe, matchUnsubscribe];
}

function watchFamilyReset(familyRef) {
  if (!familyRef || typeof familyRef.onSnapshot !== "function" || familyResetListenCode === state.sync.familyCode) return;
  stopFamilyResetWatcher();
  familyResetListenCode = state.sync.familyCode;
  familyResetUnsubscribe = familyRef.onSnapshot((snapshot) => {
    if (!snapshot.exists) return;
    const remoteResetAt = normalizeDateValue((snapshot.data() || {}).resetAt);
    if (!remoteResetAt || getTime(remoteResetAt) <= getTime(state.sync.lastResetAt)) return;

    resetLocalFamilyState(
      state.sync.familyCode,
      remoteResetAt,
      "Familie wurde auf einem anderen Geraet zurueckgesetzt."
    );
    setSyncRuntime("synced", "Familie wurde frisch geladen.", "", false);
    saveState();
    render();
  }, () => {
    familyResetUnsubscribe = null;
    familyResetListenCode = "";
  });
}

async function applyRemoteFamilyReset(familyRef) {
  const snapshot = await familyRef.get();
  if (!snapshot.exists) return false;
  const remoteResetAt = normalizeDateValue((snapshot.data() || {}).resetAt);
  if (!remoteResetAt) return false;
  if (getTime(remoteResetAt) <= getTime(state.sync.lastResetAt)) return false;

  resetLocalFamilyState(
    state.sync.familyCode,
    remoteResetAt,
    "Familie wurde auf einem anderen Geraet zurueckgesetzt."
  );
  saveState();
  return true;
}

async function pullRemoteData(familyRef) {
  const [playerSnapshot, matchSnapshot] = await Promise.all([
    familyRef.collection("players").get(),
    familyRef.collection("matches").get()
  ]);

  const deletedPlayerIds = playerSnapshot.docs
    .filter((doc) => doc.data() && doc.data().deleted === true)
    .map((doc) => doc.id);
  removeDeletedPlayers(deletedPlayerIds);

  const pendingDeletes = new Set(state.sync.deletedPlayerIds || []);
  const remotePlayers = playerSnapshot.docs
    .filter((doc) => !(doc.data() && doc.data().deleted === true) && !pendingDeletes.has(doc.id))
    .map((doc) => normalizeRemotePlayer(doc.id, doc.data()))
    .filter(Boolean);
  const remoteMatches = matchSnapshot.docs
    .map((doc) => normalizeRemoteMatch(doc.id, doc.data()))
    .filter(Boolean);
  knownRemoteMatchIds = new Set(matchSnapshot.docs.map((doc) => doc.id));

  mergeRemotePlayers(remotePlayers);
  mergeRemoteMatches(remoteMatches);
  ensureSelectedPlayers();
  saveState();
}

function removeDeletedPlayers(ids) {
  const deletedIds = new Set(ids || []);
  if (!deletedIds.size) return;
  state.players = state.players.filter((player) => !deletedIds.has(player.id));
  state.setup.selectedPlayerIds = state.setup.selectedPlayerIds.filter((id) => !deletedIds.has(id));
  if (state.activeGame) {
    state.activeGame.players = state.activeGame.players.filter((player) => !deletedIds.has(player.id));
  }
}

function mergeRemotePlayers(remotePlayers) {
  if (!remotePlayers.length) return;

  if (isFreshDefaultLocalState()) {
    state.players = normalizePlayers(remotePlayers);
    return;
  }

  const byId = new Map(normalizePlayers(state.players).map((player) => [player.id, player]));

  remotePlayers.forEach((remotePlayer) => {
    const matchingLocal = byId.get(remotePlayer.id) || findPlayerByName([...byId.values()], remotePlayer.name, remotePlayer.id);
    if (!matchingLocal) {
      byId.set(remotePlayer.id, remotePlayer);
      return;
    }

    if (matchingLocal.id !== remotePlayer.id) {
      migratePlayerId(matchingLocal.id, remotePlayer.id);
      byId.delete(matchingLocal.id);
    }

    byId.set(remotePlayer.id, chooseLatestPlayer({ ...matchingLocal, id: remotePlayer.id }, remotePlayer));
  });

  state.players = [...byId.values()].sort(compareCreatedAt);
}

function mergeRemoteMatches(remoteMatches) {
  const byId = new Map(getClassicMatches().map((match) => [match.id, normalizeLocalMatch(match)]));
  remoteMatches.filter(isClassicMatch).forEach((remoteMatch) => {
    const localMatch = byId.get(remoteMatch.id);
    const tombstone = state.sync.matchTombstones[remoteMatch.id];
    const remoteRevision = Number(remoteMatch.revision || 0);
    const localRevision = Number(localMatch?.revision || 0);
    if (remoteMatch.deleted) {
      if (remoteRevision >= localRevision && (!tombstone || remoteRevision >= tombstone.revision)) {
        byId.delete(remoteMatch.id);
        state.sync.matchTombstones[remoteMatch.id] = { revision: remoteRevision, updatedAt: remoteMatch.updatedAt };
      }
      return;
    }
    if (tombstone && remoteRevision <= tombstone.revision) return;
    if (!localMatch || remoteRevision > localRevision
      || (remoteRevision === localRevision && getTime(remoteMatch.updatedAt || remoteMatch.finishedAt) > getTime(localMatch.updatedAt || localMatch.finishedAt))) {
      byId.set(remoteMatch.id, remoteMatch);
      delete state.sync.matchTombstones[remoteMatch.id];
    }
  });
  state.matches = [...byId.values()].sort((a, b) => getTime(a.finishedAt || a.createdAt) - getTime(b.finishedAt || b.createdAt));
}

function findPlayerByName(players, name, excludeId) {
  const key = playerNameKey(name);
  return players.find((player) => player.id !== excludeId && playerNameKey(player.name) === key);
}

function playerNameKey(name) {
  return String(name || "").trim().toLowerCase();
}

function chooseLatestPlayer(localPlayer, remotePlayer) {
  const localTime = getTime(localPlayer.updatedAt || localPlayer.createdAt);
  const remoteTime = getTime(remotePlayer.updatedAt || remotePlayer.createdAt);
  return remoteTime > localTime ? remotePlayer : localPlayer;
}

function migratePlayerId(fromId, toId) {
  state.setup.selectedPlayerIds = state.setup.selectedPlayerIds.map((id) => id === fromId ? toId : id);
  if (state.activeGame) {
    state.activeGame.players.forEach((player) => {
      if (player.id === fromId) player.id = toId;
    });
    if (state.activeGame.winnerId === fromId) state.activeGame.winnerId = toId;
  }
  (state.matches || []).forEach((match) => {
    if (match.winnerId === fromId) match.winnerId = toId;
    (match.players || []).forEach((player) => {
      if (player.id === fromId) player.id = toId;
    });
  });
}

function isFreshDefaultLocalState() {
  if (state.sync.lastSyncedAt || (state.matches && state.matches.length) || state.activeGame) return false;
  if (!state.players || state.players.length !== 2) return false;
  return state.players.some((player) => playerNameKey(player.name) === "papa")
    && state.players.some((player) => playerNameKey(player.name) === "piet");
}

function ensureSelectedPlayers() {
  const existingIds = new Set(state.players.map((player) => player.id));
  state.setup.selectedPlayerIds = state.setup.selectedPlayerIds.filter((id) => existingIds.has(id));
  state.players.forEach((player) => {
    if (state.setup.selectedPlayerIds.length < 2 && !state.setup.selectedPlayerIds.includes(player.id)) {
      state.setup.selectedPlayerIds.push(player.id);
    }
  });
}

async function deleteQueuedRemotePlayers(familyRef) {
  const deletedIds = [...new Set(state.sync.deletedPlayerIds || [])];
  if (!deletedIds.length) return;
  await Promise.all(deletedIds.map((id) => familyRef.collection("players").doc(id).set({
    deleted: true,
    deletedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
    updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
    updatedBy: DEVICE_ID
  }, { merge: true })));
  state.sync.deletedPlayerIds = [];
}

async function pushLocalData(familyRef, db = firebaseDb) {
  const playerWrites = normalizePlayers(state.players).map((player) => (
    familyRef.collection("players").doc(player.id).set(preparePlayerForRemote(player), { merge: true })
  ));
  const matchWrites = getClassicMatches().filter((match) => state.sync.pending.matches.includes(match.id) || !knownRemoteMatchIds.has(match.id)).map((match) => {
    const normalized = normalizeLocalMatch(match);
    const ref = familyRef.collection("matches").doc(normalized.id);
    const payload = prepareMatchForRemote(normalized);
    return writeVersionedMatch(db, ref, payload).then(() => knownRemoteMatchIds.add(normalized.id));
  });
  const deletions = state.sync.pending.matches.filter((id) => state.sync.matchTombstones[id]).map((id) => {
    const tombstone = state.sync.matchTombstones[id];
    return writeVersionedMatch(db, familyRef.collection("matches").doc(id), { id, mode: "classic", deleted: true, ...tombstone });
  });
  await Promise.all([...playerWrites, ...matchWrites, ...deletions]);
}

function writeVersionedMatch(db, ref, payload) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const remote = snapshot.exists ? snapshot.data() : {};
    if (Number(remote.revision || 0) > Number(payload.revision || 0)) return;
    if (remote.deleted && Number(remote.revision || 0) === Number(payload.revision || 0) && !payload.deleted) return;
    transaction.set(ref, payload, { merge: true });
  });
}

function queueActiveGameSync(expectedRevision) {
  if (!isSyncEnabled() || !state.activeGame) return;
  const previous = state.sync.pending.activeGame;
  state.sync.pending.activeGame = {
    id: state.activeGame.id,
    revision: Number(state.activeGame.revision || 0),
    baseRevision: previous && previous.id === state.activeGame.id ? previous.baseRevision : expectedRevision
  };
  activeGameSyncPendingRevision = state.sync.pending.activeGame.baseRevision;
  saveState();
  if (!navigator.onLine) {
    setSyncRuntime("offline", "Laufende Partie ist lokal gespeichert.");
    return;
  }
  setSyncRuntime("syncing", "Laufende Partie wird übertragen.");
  window.clearTimeout(activeGameSyncTimer);
  activeGameSyncTimer = window.setTimeout(() => syncActiveGame(), 250);
}

async function syncActiveGame() {
  if (activeGameSyncRunning || activeGameSyncPendingRevision === null || !state.activeGame || !navigator.onLine) return;
  if (state.sync.pending.activeClear && state.sync.pending.activeClear.id === state.activeGame.id) {
    activeGameSyncPendingRevision = null;
    return;
  }
  activeGameSyncRunning = true;
  const expectedRevision = activeGameSyncPendingRevision;
  activeGameSyncPendingRevision = null;
  const game = clone(state.activeGame);
  const familyCode = state.sync.familyCode;
  const superseded = () => state.activeGame?.id !== game.id
    || Number(state.activeGame?.revision || 0) !== Number(game.revision || 0)
    || state.sync.familyCode !== familyCode;
  activeGameSyncGameId = game.id;

  try {
    const db = await ensureFirebaseSession();
    const activeGameRef = db.collection("families").doc(familyCode).collection("activeGames").doc("current");
    await db.runTransaction(async (transaction) => {
      if (superseded()) throw new Error("ACTIVE_GAME_SUPERSEDED");
      const snapshot = await transaction.get(activeGameRef);
      if (superseded()) throw new Error("ACTIVE_GAME_SUPERSEDED");
      const remoteRevision = snapshot.exists ? Number(snapshot.data().revision || 0) : -1;
      const replacesRemote = snapshot.exists && (game.supersededGameIds || []).includes(snapshot.data().id);
      if (snapshot.exists && !replacesRemote && (snapshot.data().id !== game.id || remoteRevision > expectedRevision)) {
        throw new Error("ACTIVE_GAME_CONFLICT");
      }
      transaction.set(activeGameRef, {
        ...prepareActiveGameForRemote(game),
        updatedAt: window.firebase.firestore.FieldValue.serverTimestamp()
      });
    });
    if (state.sync.pending.activeGame && state.sync.pending.activeGame.id === game.id) {
      if (state.sync.pending.activeGame.revision <= Number(game.revision || 0)) {
        state.sync.pending.activeGame = null;
      } else {
        state.sync.pending.activeGame.baseRevision = Number(game.revision || 0);
        activeGameSyncPendingRevision = Number(game.revision || 0);
      }
    }
    setSyncRuntime("synced", "Laufende Partie synchron.", "", false);
  } catch (error) {
    if (error?.message === "ACTIVE_GAME_SUPERSEDED" || superseded()) return;
    if (error && error.message === "ACTIVE_GAME_CONFLICT") {
      try {
        const db = await ensureFirebaseSession();
        const snapshot = await db.collection("families").doc(state.sync.familyCode).collection("activeGames").doc("current").get();
        if (superseded()) return;
        const remoteGame = snapshot.exists ? normalizeRemoteActiveGame(snapshot.data()) : null;
        if (remoteGame) keepLocalActiveGame(remoteGame);
        else setSyncRuntime("error", "Konflikt bei der laufenden Partie.", "", false);
      } catch {
        setSyncRuntime("error", "Konflikt bei der laufenden Partie.", "", false);
      }
    } else {
      setSyncRuntime("error", "Laufende Partie konnte nicht synchronisiert werden.", error && error.message ? error.message : "", false);
    }
  } finally {
    activeGameSyncRunning = false;
    activeGameSyncGameId = "";
    saveState();
    renderMainOnly();
    if (state.sync.pending.activeClear && state.sync.pending.activeClear.id === game.id && navigator.onLine) {
      clearRemoteActiveGame(state.sync.pending.activeClear.revision, game.id);
    }
    if (activeGameSyncPendingRevision !== null) syncActiveGame();
  }
}

function resumePendingActiveGameSync() {
  const pending = state.sync.pending.activeGame;
  if (!navigator.onLine || !pending || !state.activeGame
    || state.activeGame.id !== pending.id || state.sync.pending.activeClear) return;
  activeGameSyncPendingRevision = pending.baseRevision;
  syncActiveGame();
}

async function clearRemoteActiveGame(expectedRevision, gameId) {
  if (!isSyncEnabled() || !gameId) return false;
  state.sync.pending.activeGame = state.sync.pending.activeGame && state.sync.pending.activeGame.id === gameId
    ? null : state.sync.pending.activeGame;
  state.sync.pending.activeClear = { id: gameId, revision: expectedRevision };
  saveState();
  if (!navigator.onLine) {
    setSyncRuntime("offline", "Partieabschluss ist lokal gespeichert.");
    return false;
  }
  try {
    const db = await ensureFirebaseSession();
    const activeGameRef = db.collection("families").doc(state.sync.familyCode).collection("activeGames").doc("current");
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(activeGameRef);
      if (!snapshot.exists || snapshot.data().id !== gameId
        || Number(snapshot.data().revision || 0) > expectedRevision) return;
      transaction.delete(activeGameRef);
    });
    if (state.sync.pending.activeClear && state.sync.pending.activeClear.id === gameId
      && state.sync.pending.activeClear.revision === expectedRevision
      && !(activeGameSyncRunning && activeGameSyncGameId === gameId)) state.sync.pending.activeClear = null;
    saveState();
    renderMainOnly();
    return true;
  } catch {
    if (state.sync.pending.activeClear && state.sync.pending.activeClear.id === gameId
      && state.sync.pending.activeClear.revision === expectedRevision) {
      state.message = "Die laufende Partie konnte noch nicht aus der Familie entfernt werden.";
      setSyncRuntime("error", "Partieabschluss konnte nicht online bestätigt werden.", "", false);
      saveState();
      renderMainOnly();
    }
    return false;
  }
}

function normalizeRemotePlayer(id, data) {
  if (!data) return null;
  return normalizePlayers([{
    id,
    name: data.name,
    color: data.color,
    avatar: data.avatar,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt
  }])[0];
}

function normalizeLocalMatch(match) {
  return normalizeRemoteMatch(match.id, match);
}

function normalizeRemoteActiveGame(data) {
  const base = normalizeRemoteMatch(data && data.id ? data.id : "active", data);
  if (!base || !base.players.length) return null;
  return {
    ...base,
    finishedAt: normalizeDateValue(data.finishedAt) || null,
    aiOwnerId: String(data.aiOwnerId || ""),
    startSelection: normalizeStartSelection(data.startSelection, base.players),
    startingIndex: Math.max(0, Math.min(Number(data.startingIndex || 0), base.players.length - 1)),
    sharedRemaining: Number(data.sharedRemaining ?? base.startScore),
    rouletteScope: data.rouletteScope === "all" ? "all" : "single",
    rouletteRound: Math.max(1, Number(data.rouletteRound || 1)),
    rouletteRoundPlayers: Array.isArray(data.rouletteRoundPlayers) ? data.rouletteRoundPlayers : base.players.map((player) => player.id),
    roulettePending: Array.isArray(data.roulettePending) ? data.roulettePending : base.players.map((player) => player.id),
    rouletteTarget: data.rouletteTarget || null,
    dartsThrown: Number(data.dartsThrown || 0),
    lastSavedRound: Array.isArray(data.lastSavedRound) ? data.lastSavedRound : [],
    supersededGameIds: Array.isArray(data.supersededGameIds) ? data.supersededGameIds.map(String).slice(-64) : [],
    currentIndex: Math.max(0, Math.min(Number(data.currentIndex || 0), base.players.length - 1)),
    currentThrows: Array.isArray(data.currentThrows)
      ? data.currentThrows.map((dart) => ({
        value: Number(dart.value || 0),
        label: String(dart.label || dart.value || 0),
        type: String(dart.type || "single")
      }))
      : [],
    history: Array.isArray(data.history) ? data.history : [],
    checkoutEdit: data.checkoutEdit?.before ? { before: { ...data.checkoutEdit.before, history: [] } } : null,
    lastReaction: data.lastReaction || null,
    revision: Number(data.revision || 0),
    updatedAt: normalizeDateValue(data.updatedAt),
    deviceId: String(data.deviceId || "")
  };
}

function normalizeRemoteMatch(id, data) {
  if (data && id && data.deleted) return { id, mode: String(data.mode || "classic"), deleted: true, revision: Number(data.revision || 0), updatedAt: normalizeDateValue(data.updatedAt) };
  if (!data || !id || !Array.isArray(data.players)) return null;
  return {
    id,
    revision: Number(data.revision || 0),
    updatedAt: normalizeDateValue(data.updatedAt) || data.finishedAt || "",
    mode: String(data.mode || "classic"),
    startScore: Number(data.startScore || 501),
    createdAt: data.createdAt || data.finishedAt || new Date().toISOString(),
    finishedAt: data.finishedAt || data.createdAt || new Date().toISOString(),
    checkout: data.checkout === "double" ? "double" : "straight",
    winnerId: data.winnerId || "",
    players: data.players.map((player, index) => ({
      id: player.id || `unknown-${index}`,
      name: String(player.name || "Spieler").slice(0, player.aiLevel ? 64 : 24),
      color: player.color || colors[index % colors.length],
      avatar: normalizeAvatar(player.avatar, player.color || colors[index % colors.length]),
      guest: Boolean(player.guest),
      aiLevel: Math.max(0, Math.min(7, Math.round(Number(player.aiLevel) || 0))),
      rouletteEliminated: Boolean(player.rouletteEliminated),
      rouletteSurvived: Number(player.rouletteSurvived || 0),
      remaining: Number(player.remaining || 0),
      rounds: Number(player.rounds || 0),
      throwsTotal: Number(player.throwsTotal || 0),
      highestThrow: Number(player.highestThrow || 0),
      totalDarts: Number(player.totalDarts || 0),
      dartCounts: player.dartCounts || {},
      typeCounts: { ...createTypeCounts(), ...(player.typeCounts || {}) },
      roundScores: Array.isArray(player.roundScores) ? player.roundScores.map(Number) : [],
      roundDetails: Array.isArray(player.roundDetails) ? player.roundDetails.map(normalizeRoundDetail) : []
    }))
  };
}

function normalizeRoundDetail(roundDetail) {
  return {
    darts: Array.isArray(roundDetail && roundDetail.darts) ? roundDetail.darts.map((dart) => ({
      value: Number(dart.value || 0),
      label: String(dart.label || dart.value || 0),
      type: String(dart.type || "single")
    })) : [],
    score: Number(roundDetail && roundDetail.score || 0),
    bust: Boolean(roundDetail && roundDetail.bust)
  };
}

function preparePlayerForRemote(player) {
  return {
    name: String(player.name || "Spieler").slice(0, 18),
    color: player.color || colors[0],
    avatar: normalizeAvatar(player.avatar, player.color || colors[0]),
    deleted: false,
    createdAt: player.createdAt || new Date().toISOString(),
    updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
    updatedBy: DEVICE_ID
  };
}

function prepareMatchForRemote(match) {
  if (!isClassicMatch(match)) throw new Error("DartMix darf nicht als Statistik gespeichert werden.");
  return {
    id: match.id,
    deleted: false,
    revision: Number(match.revision || 0),
    updatedAt: match.updatedAt || match.finishedAt,
    mode: "classic",
    startScore: match.startScore,
    createdAt: match.createdAt,
    finishedAt: match.finishedAt,
    checkout: match.checkout,
    winnerId: match.winnerId,
    players: match.players
  };
}

function prepareActiveGameForRemote(game) {
  return {
    id: game.id,
    mode: game.mode || "classic",
    sharedRemaining: isRestjagd(game) ? game.sharedRemaining : null,
    rouletteScope: isDartRoulette(game) ? game.rouletteScope : null,
    rouletteRound: isDartRoulette(game) ? game.rouletteRound : null,
    rouletteRoundPlayers: isDartRoulette(game) ? game.rouletteRoundPlayers : null,
    roulettePending: isDartRoulette(game) ? game.roulettePending : null,
    rouletteTarget: isDartRoulette(game) ? game.rouletteTarget : null,
    aiOwnerId: game.aiOwnerId || null,
    startSelection: game.startSelection || null,
    startingIndex: game.startingIndex || 0,
    dartsThrown: game.dartsThrown || 0,
    lastSavedRound: game.lastSavedRound || [],
    supersededGameIds: game.supersededGameIds || [],
    startScore: game.startScore,
    createdAt: game.createdAt,
    finishedAt: game.finishedAt || null,
    checkout: game.checkout,
    winnerId: game.winnerId || null,
    currentIndex: game.currentIndex,
    currentThrows: game.currentThrows || [],
    history: [],
    checkoutEdit: game.checkoutEdit || null,
    lastReaction: game.lastReaction || null,
    revision: Number(game.revision || 0),
    deviceId: DEVICE_ID,
    players: game.players
  };
}

function compareCreatedAt(a, b) {
  return getTime(a.createdAt) - getTime(b.createdAt);
}

function getTime(value) {
  const time = new Date(value || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function createGame(players, setup, startingIndex = 0, revision = 0) {
  const restjagd = setup.mode === "restjagd";
  const roulette = setup.mode === "dartroulette";
  const startScore = restjagd ? drawRestjagdNumber() : roulette ? 0 : setup.startScore;
  const rouletteScope = setup.rouletteScope === "all" ? "all" : "single";
  return {
    id: createId(),
    mode: restjagd ? "restjagd" : roulette ? "dartroulette" : "classic",
    aiOwnerId: !restjagd && !roulette && players.some((player) => player.aiLevel) ? DEVICE_ID : null,
    supersededGameIds: [...new Set([...(state.sync.retiredGameIds || []), ...(setup.supersededGameIds || []), ...(setup.id ? [setup.id] : [])])].slice(-64),
    startScore,
    rouletteScope: roulette ? rouletteScope : null,
    rouletteRound: roulette ? 1 : null,
    rouletteRoundPlayers: roulette ? players.map((player) => player.id) : null,
    roulettePending: roulette ? players.map((player) => player.id) : null,
    rouletteTarget: roulette ? drawRouletteTarget(rouletteScope) : null,
    sharedRemaining: restjagd ? startScore : null,
    dartsThrown: 0,
    checkout: setup.checkout === "double" ? "double" : "straight",
    startingIndex,
    currentIndex: players.length > 1 ? 0 : startingIndex,
    startSelection: players.length > 1 ? { round: 1, candidates: players.map((player) => player.id), results: [], previousResults: [], winnerId: null } : null,
    currentThrows: [],
    history: [],
    revision,
    updatedAt: new Date().toISOString(),
    deviceId: DEVICE_ID,
    lastReaction: null,
    createdAt: new Date().toISOString(),
    finishedAt: null,
    winnerId: null,
    players: players.map((player) => ({
      id: player.id,
      name: player.name,
      color: player.color,
      avatar: normalizeAvatar(player.avatar, player.color),
      guest: Boolean(player.guest),
      aiLevel: Math.max(0, Math.min(7, Math.round(Number(player.aiLevel) || 0))),
      rouletteEliminated: false,
      rouletteSurvived: 0,
      remaining: restjagd ? 0 : startScore,
      rounds: 0,
      throwsTotal: 0,
      highestThrow: 0,
      totalDarts: 0,
      dartCounts: {},
      typeCounts: createTypeCounts(),
      roundScores: [],
      roundDetails: []
    }))
  };
}

function startGame() {
  if (state.activeGame) return;
  const mode = getSetupMode();
  const selected = state.setup.selectedPlayerIds.map((id) => state.players.find((player) => player.id === id)).filter(Boolean);
  const allPlayers = [...selected, ...guestPlayers];
  if (allPlayers.length < mode.minPlayers) return;
  if (mode.kind === "classic" && state.setup.aiEnabled) allPlayers.push(createAiPlayer(state.setup.aiLevel));
  state.activeGame = createGame(allPlayers, { ...state.setup, checkout: mode.fixedCheckout || state.setup.checkout });
  checkoutHelpOpen = false;
  guestPlayers = [];
  state.message = "";
  saveAndRender();
  if (isRestjagd(state.activeGame)) openRestjagdIntro(state.activeGame);
  if (isDartRoulette(state.activeGame)) openRouletteIntro(state.activeGame);
  queueActiveGameSync(-1);
}

function startRestjagdRematch() {
  const game = state.activeGame;
  if (!isRestjagd(game) || !game.finishedAt || !game.players.length) return;
  const expectedRevision = Number(game.revision || 0);
  const startingIndex = ((game.startingIndex || 0) + 1) % game.players.length;
  retireGame(game);
  state.activeGame = createGame(game.players, game, startingIndex, expectedRevision + 1);
  state.message = "";
  saveAndRenderMain();
  openRestjagdIntro(state.activeGame);
  queueActiveGameSync(expectedRevision);
}

function startRouletteRematch() {
  const game = state.activeGame;
  if (!isDartRoulette(game) || !game.finishedAt) return;
  const expectedRevision = Number(game.revision || 0);
  const startingIndex = (game.startingIndex + 1) % game.players.length;
  retireGame(game);
  state.activeGame = createGame(game.players, game, startingIndex, expectedRevision + 1);
  state.message = "";
  saveAndRenderMain();
  openRouletteIntro(state.activeGame);
  queueActiveGameSync(expectedRevision);
}

function submitRouletteTurn() {
  const game = state.activeGame;
  if (!isDartRoulette(game) || game.finishedAt || game.startSelection || !game.currentThrows.length || isRouletteIntroVisible()) return;
  const expectedRevision = Number(game.revision || 0);
  window.clearTimeout(rouletteHitTimer);
  selectedDartIndex = -1;
  replaceSelectedDart = false;
  const player = game.players[game.currentIndex];
  const hit = game.currentThrows.some((dart) => isRouletteHit(dart, game.rouletteTarget));
  if (!hit && game.currentThrows.length < 3) {
    state.message = "Drei Darts werfen oder den Treffer eingeben.";
    renderMainOnly();
    return;
  }
  const before = createUndoSnapshot(game);
  game.history.push(before);
  game.lastSavedRound = clone(game.currentThrows);
  game.currentThrows = [];
  game.roulettePending = game.roulettePending.filter((id) => id !== player.id);
  if (hit) player.rouletteSurvived += 1;
  else player.rouletteEliminated = true;
  game.lastReaction = { playerId: player.id, type: hit ? "big" : "bust" };
  state.message = hit ? `${player.name} trifft ${rouletteTargetName(game.rouletteTarget)}!` : `${player.name} scheidet aus.`;

  if (game.roulettePending.length) {
    const count = game.players.length;
    for (let offset = 1; offset <= count; offset += 1) {
      const index = (game.currentIndex + offset) % count;
      if (game.roulettePending.includes(game.players[index].id)) {
        game.currentIndex = index;
        break;
      }
    }
  } else {
    const survivors = game.players.filter((entry) => !entry.rouletteEliminated);
    if (game.players.length === 1) {
      if (!survivors.length) {
        game.finishedAt = new Date().toISOString();
        game.winnerId = null;
      }
    } else if (survivors.length === 1) {
      game.finishedAt = new Date().toISOString();
      game.winnerId = survivors[0].id;
    } else if (survivors.length === 0) {
      // Everyone still in at the start of this round failed: those players get a fresh tie-break round.
      game.players.forEach((entry) => {
        if (game.rouletteRoundPlayers.includes(entry.id)) entry.rouletteEliminated = false;
      });
      state.message = "Gleichstand! Alle dieser Runde bekommen ein neues Zielfeld.";
    }
    if (!game.finishedAt) {
      game.rouletteRound += 1;
      game.rouletteRoundPlayers = game.players.filter((entry) => !entry.rouletteEliminated).map((entry) => entry.id);
      game.roulettePending = [...game.rouletteRoundPlayers];
      const nextIndex = game.players.findIndex((entry) => game.roulettePending.includes(entry.id));
      game.currentIndex = nextIndex < 0 ? 0 : nextIndex;
    }
  }
  if (!game.finishedAt) game.rouletteTarget = drawRouletteTarget(game.rouletteScope);
  game.revision = expectedRevision + 1;
  game.updatedAt = new Date().toISOString();
  game.deviceId = DEVICE_ID;
  saveAndRenderMain();
  if (!game.finishedAt) openRouletteIntro(game);
  queueActiveGameSync(expectedRevision);
}

function submitRound(fromAi = false) {
  const game = state.activeGame;
  if (game?.startSelection) {
    submitStartingDart(fromAi);
    return;
  }
  if (isAiTurn(game) && (!fromAi || game.aiOwnerId !== DEVICE_ID)) return;
  if (!game || game.finishedAt) return;
  checkoutHelpOpen = false;
  if (isDartRoulette(game)) {
    submitRouletteTurn();
    return;
  }
  const expectedRevision = Number(game.revision || 0);
  const turn = evaluateTurn(game);
  const throws = turn.usedDarts;
  if (!throws.length) {
    state.message = "Bitte erst mindestens einen Dart auswaehlen.";
    renderMainOnly();
    return;
  }
  const player = game.players[game.currentIndex];
  const before = createUndoSnapshot(game);
  game.history.push(before);
  if (isRestjagd(game)) game.dartsThrown += throws.length;
  else {
    const scored = turn.bust ? 0 : turn.score;
    player.rounds += 1;
    recordDartDetails(player, throws);
    player.throwsTotal += scored;
    player.highestThrow = Math.max(player.highestThrow, scored);
    player.roundScores.push(scored);
    player.roundDetails.push({ darts: clone(throws), score: scored, bust: turn.bust });
  }
  if (turn.bust) {
    game.lastReaction = { playerId: player.id, type: "bust" };
    state.message = `${player.name}: Bust! Der Rest bleibt bei ${getGameRemaining(game)}.`;
  } else {
    if (isRestjagd(game)) {
      game.sharedRemaining = turn.remaining;
    } else {
      player.remaining = turn.remaining;
    }
    game.lastReaction = turn.score >= 100 ? { playerId: player.id, type: "big" } : null;
    state.message = turn.score === 180 ? "180! Sehr stark." : "";
  }
  game.currentThrows = [];
  game.lastSavedRound = clone(throws);
  if (turn.finished) {
    game.finishedAt = new Date().toISOString();
    game.winnerId = player.id;
    game.lastReaction = { playerId: player.id, type: "winner" };
    game.checkoutEdit = player.aiLevel ? null : { before };
    if (!isRestjagd(game)) {
      state.matches = state.matches.filter((match) => match.id !== game.id);
      delete state.sync.matchTombstones[game.id];
      state.matches.push({
        id: game.id, mode: "classic", startScore: game.startScore,
        createdAt: game.createdAt, finishedAt: game.finishedAt,
        checkout: game.checkout, winnerId: game.winnerId,
        revision: expectedRevision + 1, updatedAt: game.finishedAt,
        players: game.players.map((snapshot) => ({ ...snapshot }))
      });
    }
    state.message = "";
  } else {
    game.currentIndex = (game.currentIndex + 1) % game.players.length;
  }
  game.revision = expectedRevision + 1;
  game.updatedAt = new Date().toISOString();
  game.deviceId = DEVICE_ID;
  selectedDartIndex = turn.finished
    ? (selectedDartIndex >= 0 && selectedDartIndex < before.currentThrows.length ? selectedDartIndex : before.currentThrows.length - 1)
    : -1;
  replaceSelectedDart = turn.finished;
  saveAndRenderMain();
  scrollToActiveScore();
  if (turn.finished && !isRestjagd(game)) {
    clearRemoteActiveGame(game.revision, game.id);
    queueSync({ matchId: game.id });
  } else {
    // DartMix keeps only the current game, so other devices can show its winner too.
    queueActiveGameSync(expectedRevision);
  }
}

function scrollToActiveScore() {
  window.requestAnimationFrame(() => {
    const remaining = document.querySelector(".shared-score .remaining, .scorecard.active .remaining");
    if (!remaining) return;
    remaining.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  });
}

function undo() {
  if (state.activeGame?.startSelection || isAiTurn(state.activeGame)) return;
  const game = state.activeGame;
  if (!game || game.finishedAt || !game.history.length) return;
  const expectedRevision = Number(game.revision || 0);
  const previous = game.history.pop();
  state.activeGame = {
    ...previous,
    history: game.history,
    revision: expectedRevision + 1,
    updatedAt: new Date().toISOString(),
    deviceId: DEVICE_ID
  };
  state.message = "Letzte Eingabe wurde zurueckgenommen.";
  saveAndRenderMain();
  if (isDartRoulette(state.activeGame)) openRouletteIntro(state.activeGame);
  queueActiveGameSync(expectedRevision);
}

function createUndoSnapshot(game) {
  const { checkoutEdit, ...withoutCheckoutEdit } = game;
  const snapshot = clone(withoutCheckoutEdit);
  snapshot.history = [];
  return snapshot;
}

function addDart(value, label, type) {
  if (isAiTurn(state.activeGame)) return;
  const original = state.activeGame;
  if (!original || (original.finishedAt && !original.checkoutEdit) || isRouletteIntroVisible()) return;
  const entry = getDartEntryGame(original);
  const index = getSelectedDartIndex(original);
  const replacing = index >= 0 && (Boolean(original.startSelection) || replaceSelectedDart || Boolean(original.checkoutEdit));
  if (original.startSelection?.winnerId) return;
  if (!original.startSelection && !replacing && (isDartRoulette(original)
    ? entry.currentThrows.length >= 3 || entry.currentThrows.some((dart) => isRouletteHit(dart, original.rouletteTarget))
    : evaluateTurn(entry).terminal)) return;
  const game = reopenCheckoutForEdit();
  if (!game.currentThrows) game.currentThrows = [];
  const dart = { value: Number(value), label, type };
  if (replacing) game.currentThrows[index] = dart;
  else game.currentThrows.push(dart);
  selectedDartIndex = replacing ? index : game.currentThrows.length - 1;
  replaceSelectedDart = false;
  afterDartInput(dart, label);
}

function selectDart(index) {
  if (isAiTurn(state.activeGame)) return;
  const game = state.activeGame;
  if (!game || !getDartEntryGame(game).currentThrows[index]) return;
  inputGameId = game.id;
  selectedDartIndex = index;
  replaceSelectedDart = true;
  renderMainOnly();
}

function setDartType(type) {
  if (isAiTurn(state.activeGame)) return;
  const original = state.activeGame;
  if (!original || !["single", "double", "triple"].includes(type) || isRouletteIntroVisible()) return;
  const index = getSelectedDartIndex(original);
  const previous = getDartEntryGame(original).currentThrows[index];
  if (!previous || !["single", "double", "triple"].includes(previous.type)) return;
  const number = Number(previous.value) / ({ single: 1, double: 2, triple: 3 }[previous.type]);
  if (!Number.isInteger(number) || number < 1 || number > 20) return;
  const game = reopenCheckoutForEdit();
  const dart = { value: number * ({ single: 1, double: 2, triple: 3 }[type]), label: `${type === "double" ? "D" : type === "triple" ? "T" : ""}${number}`, type };
  game.currentThrows[index] = dart;
  selectedDartIndex = index;
  replaceSelectedDart = false;
  afterDartInput(dart, "", type);
}

function reopenCheckoutForEdit() {
  const finished = state.activeGame;
  if (!finished.finishedAt || !finished.checkoutEdit) return finished;
  const before = clone(finished.checkoutEdit.before);
  const latestRevision = Math.max(Number(finished.revision || 0), Number(state.sync.matchTombstones[finished.id]?.revision || 0), Number(state.matches.find((match) => match.id === finished.id)?.revision || 0));
  state.activeGame = {
    ...before,
    history: finished.history.slice(0, -1),
    revision: latestRevision + 1,
    updatedAt: new Date().toISOString(), deviceId: DEVICE_ID
  };
  checkoutWasReopened = true;
  if (state.sync.pending.activeClear?.id === finished.id) state.sync.pending.activeClear = null;
  if (!isRestjagd(finished)) {
    state.matches = state.matches.filter((match) => match.id !== finished.id);
    state.sync.matchTombstones[finished.id] = {
      revision: state.activeGame.revision, updatedAt: state.activeGame.updatedAt
    };
    queueSync({ matchId: finished.id });
  }
  return state.activeGame;
}

function afterDartInput(dart, inputLabel = "", modifier = "") {
  const game = state.activeGame;
  const correctingCheckout = checkoutWasReopened;
  checkoutWasReopened = false;
  window.clearTimeout(rouletteHitTimer);
  window.clearTimeout(dartFeedbackTimer);
  dartFeedback = dart ? { gameId: game.id, label: dart.label, inputLabel, modifier } : null;
  state.message = "";
  if (game.startSelection) {
    const expectedRevision = Number(game.revision || 0);
    game.revision = expectedRevision + 1;
    game.updatedAt = new Date().toISOString();
    game.deviceId = DEVICE_ID;
    saveAndRenderMain();
    queueActiveGameSync(expectedRevision);
  } else if (!isDartRoulette(game) && evaluateTurn(game).finished) {
    submitRound();
    window.requestAnimationFrame(() => document.querySelector(".winner")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  } else {
    saveAndRenderMain();
    if (isDartRoulette(game) && game.currentThrows.some((item) => isRouletteHit(item, game.rouletteTarget))) {
      const expectedDarts = JSON.stringify(game.currentThrows);
      rouletteHitTimer = window.setTimeout(() => {
        if (state.activeGame === game && JSON.stringify(game.currentThrows) === expectedDarts) submitRouletteTurn();
      }, 350);
    } else if (!isDartRoulette(game) && (correctingCheckout || state.sync.matchTombstones[game.id])) {
      queueActiveGameSync(Number(game.revision || 0) - 1);
    }
  }
  dartFeedbackTimer = window.setTimeout(() => {
    dartFeedback = null;
    app.querySelector(".input-announcement")?.remove();
    app.querySelectorAll(".dart-feedback").forEach((button) => button.classList.remove("dart-feedback"));
    app.querySelectorAll(".dart-change-pop").forEach((button) => button.classList.remove("dart-change-pop"));
  }, 450);
}

function scrollToSubmitRound(game, confirmedDart) {
  window.requestAnimationFrame(() => {
    if (state.activeView !== "game" || state.activeGame !== game
      || !evaluateTurn(game).terminal || game.currentThrows[game.currentThrows.length - 1] !== confirmedDart) return;
    const submitButton = document.querySelector('[data-action="submit-round"]');
    if (!submitButton) return;
    submitButton.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  });
}

function createTypeCounts() {
  return { single: 0, double: 0, triple: 0, bull: 0, bullseye: 0, miss: 0 };
}

function recordDartDetails(player, throws) {
  if (!player.dartCounts) player.dartCounts = {};
  if (!player.typeCounts) player.typeCounts = createTypeCounts();
  if (!player.roundScores) player.roundScores = [];
  if (!player.totalDarts) player.totalDarts = 0;

  throws.forEach((dart) => {
    const label = dart.label || String(dart.value);
    const type = dart.type || "single";
    player.dartCounts[label] = (player.dartCounts[label] || 0) + 1;
    player.typeCounts[type] = (player.typeCounts[type] || 0) + 1;
    player.totalDarts += 1;
  });
}

function removeLastDart() {
  if (isAiTurn(state.activeGame)) return;
  const original = state.activeGame;
  if (!original || (original.finishedAt && !original.checkoutEdit) || !getDartEntryGame(original).currentThrows.length) return;
  const game = reopenCheckoutForEdit();
  game.currentThrows.pop();
  selectedDartIndex = game.currentThrows.length - 1;
  replaceSelectedDart = false;
  afterDartInput(null);
}

function clearThrows() {
  if (isAiTurn(state.activeGame)) return;
  if (!state.activeGame || (state.activeGame.finishedAt && !state.activeGame.checkoutEdit)) return;
  const game = reopenCheckoutForEdit();
  game.currentThrows = [];
  selectedDartIndex = -1;
  replaceSelectedDart = false;
  afterDartInput(null);
}

function togglePlayer(id) {
  const selected = state.setup.selectedPlayerIds;
  if (selected.includes(id)) {
    state.setup.selectedPlayerIds = selected.filter((playerId) => playerId !== id);
  } else {
    state.setup.selectedPlayerIds = [...selected, id];
  }
  saveAndRender();
}

function addGuest(name) {
  const clean = name.trim();
  if (!clean) return;
  const color = colors[(state.players.length + guestPlayers.length) % colors.length];
  guestPlayers.push({
    id: `guest-${createId()}`,
    name: `${clean} (Gast)`,
    color,
    avatar: createDefaultAvatar(color),
    guest: true
  });
  render();
}

function removeGuest(id) {
  guestPlayers = guestPlayers.filter((player) => player.id !== id);
  render();
}

function openAvatarEditor(id) {
  avatarEditorPlayerId = id;
  render();
}

function closeAvatarEditor() {
  avatarEditorPlayerId = null;
  render();
}

function setAvatarPart(field, value) {
  const player = state.players.find((item) => item.id === avatarEditorPlayerId);
  if (!player || !avatarOptions[field] || !avatarOptions[field].includes(value)) return;
  player.avatar = normalizeAvatar(player.avatar, player.color);
  player.avatar[field] = value;
  if (field === "shirt") player.color = value;
  player.updatedAt = new Date().toISOString();
  const editor = app.querySelector(".avatar-editor");
  if (editor) {
    const preview = editor.querySelector(".editor-preview");
    if (preview) preview.innerHTML = renderAvatar(player, "large", "active");
    editor.querySelectorAll(".avatar-choice").forEach((choice) => {
      if (choice.dataset.field !== field) return;
      const active = choice.dataset.value === value;
      choice.classList.toggle("active", active);
      choice.setAttribute("aria-pressed", String(active));
    });
  }
  saveAndRenderMain();
  queueSync();
}

async function installApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice.catch(() => null);
    deferredInstallPrompt = null;
    render();
    return;
  }
  installHelpOpen = true;
  render();
}

function closeInstallHelp() {
  installHelpOpen = false;
  render();
}

function closeWelcome() {
  welcomeOpen = false;
  state.welcomeSeen = true;
  saveAndRender();
}

async function showUpdateReady(worker) {
  if (!worker) return;
  const appScript = document.querySelector('script[src*="app.js"]');
  const currentVersion = appScript ? new URL(appScript.src, window.location.href).searchParams.get("v") : "";
  if (currentVersion && typeof caches !== "undefined") {
    try {
      const versions = (await caches.keys())
        .map((name) => /^nobsiboard-v(\d+)$/.exec(name))
        .filter(Boolean)
        .map((match) => Number(match[1]));
      if (versions.length && Math.max(...versions) === Number(currentVersion)) return;
    } catch {
      // A failed cache inspection must not hide a genuine update.
    }
  }
  updateWorker = worker;
  updateReady = true;
  updateApplying = false;
  updateError = "";
  render();
}

async function checkForAppUpdate() {
  if (!serviceWorkerRegistration || updateCheckRunning) {
    updateCheckQueued = Boolean(serviceWorkerRegistration);
    return;
  }
  updateCheckRunning = true;
  updateCheckQueued = false;
  try {
    await serviceWorkerRegistration.update();
    watchServiceWorker(serviceWorkerRegistration);
  } catch {
    // Offline or an unavailable update server must not interrupt the app.
  } finally {
    updateCheckRunning = false;
    if (updateCheckQueued) {
      updateCheckQueued = false;
      window.setTimeout(() => checkForAppUpdate(), 1000);
    }
  }
}

async function applyUpdate() {
  if (updateApplying) return;
  try {
    const registration = serviceWorkerRegistration || await navigator.serviceWorker.getRegistration();
    const worker = (registration && registration.waiting) || updateWorker;
    if (!worker || (worker.state !== "installed" && worker.state !== "activated")) {
      updateError = "Update wird noch vorbereitet. Bitte erneut versuchen.";
      render();
      checkForAppUpdate();
      return;
    }

    updateApplying = true;
    updateError = "";
    render();
    if (worker.state === "installed") worker.postMessage({ type: "SKIP_WAITING" });

    // controllerchange reloads after the new worker has activated and claimed this page.
    window.setTimeout(() => {
      if (updateReloading) return;
      if (worker.state === "activated") {
        updateReloading = true;
        window.location.reload();
        return;
      }
      if (navigator.onLine) {
        // A fresh navigation URL bypasses the old worker's cached index.html.
        // The new index.html references versioned assets, so they bypass its old cache too.
        updateReloading = true;
        const url = new URL(window.location.href);
        url.searchParams.set("_nbupdate", String(Date.now()));
        window.location.replace(url.href);
        return;
      }
      updateApplying = false;
      updateError = "Bitte zum Aktualisieren mit dem Internet verbinden.";
      render();
    }, 5000);
  } catch {
    updateApplying = false;
    updateError = "Das Update konnte nicht geladen werden. Bitte erneut versuchen.";
    render();
  }
}

function addPlayer(name) {
  const clean = name.trim();
  if (!clean) return;
  const color = colors[state.players.length % colors.length];
  const player = createPlayer(clean, color);
  state.players.push(player);
  if (state.setup.selectedPlayerIds.length < 2) state.setup.selectedPlayerIds.push(player.id);
  saveAndRender();
  queueSync();
}

function renamePlayer(id) {
  const player = state.players.find((item) => item.id === id);
  if (!player) return;
  const next = prompt("Neuer Name:", player.name);
  if (!next || !next.trim()) return;
  player.name = next.trim().slice(0, 18);
  player.updatedAt = new Date().toISOString();
  if (state.activeGame) {
    state.activeGame.players.forEach((snapshot) => {
      if (snapshot.id === id) snapshot.name = player.name;
    });
  }
  saveAndRender();
  queueSync();
}

function deletePlayer(id) {
  if (state.players.length <= 2) {
    state.message = "Mindestens zwei Spieler bleiben erhalten.";
    state.activeView = "game";
    saveAndRender();
    return;
  }
  const player = state.players.find((item) => item.id === id);
  if (!player) return;
  if (!confirm(`${player.name} wirklich loeschen? Alte Spiele bleiben in der Historie.`)) return;
  state.players = state.players.filter((item) => item.id !== id);
  state.setup.selectedPlayerIds = state.setup.selectedPlayerIds.filter((playerId) => playerId !== id);
  if (isSyncEnabled()) state.sync.deletedPlayerIds = [...new Set([...(state.sync.deletedPlayerIds || []), id])];
  saveAndRender();
  queueSync();
}

function cancelGame() {
  if (!state.activeGame) return;
  if (!confirm("Aktuelles Spiel abbrechen?")) return;
  leaveGame();
}

function retireGame(game) {
  state.sync.retiredGameIds = [...new Set([...(state.sync.retiredGameIds || []), ...(game.supersededGameIds || []), game.id])].slice(-64);
}

function leaveGame() {
  if (!state.activeGame) return;
  const expectedRevision = Number(state.activeGame.revision || 0);
  const gameId = state.activeGame.id;
  retireGame(state.activeGame);
  checkoutHelpOpen = false;
  window.clearTimeout(rouletteHitTimer);
  window.clearTimeout(activeGameSyncTimer);
  activeGameSyncPendingRevision = null;
  clearRouletteIntro();
  clearRestjagdIntroTimers();
  restjagdIntro = null;
  state.activeGame = null;
  state.message = "";
  saveAndRender();
  clearRemoteActiveGame(expectedRevision, gameId);
}

function saveAndRender() {
  saveState();
  render();
}

function saveAndRenderMain() {
  saveState();
  renderMainOnly();
}

function round(number) {
  return Math.round(number * 10) / 10;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === "open-help") openHelp(Number(button.dataset.step || 0));
  if (action === "help-step") updateHelpStep(Number(button.dataset.step));
  if (action === "help-demo") {
    helpDemoType = button.dataset.type;
    refreshHelp('[data-action="help-demo"][data-type="' + helpDemoType + '"]');
  }
  if (action === "close-help") closeHelp(false);
  if (action === "finish-help") closeHelp(true);
  if (action === "dismiss-help-notice") { state.helpSeenVersion = 1; saveAndRenderMain(); }
  if (action === "set-ai-enabled" && !state.activeGame) {
    state.setup.aiEnabled = button.dataset.enabled === "true";
    saveAndRenderMain();
  }
  if (action === "set-ai-level" && !state.activeGame) {
    state.setup.aiLevel = Number(button.dataset.level);
    saveAndRenderMain();
  }
  if (action === "skip-ai") finishAiTurn();
  if (action === "finish-start-selection") finishStartSelection();

  if (action === "skip-restjagd-intro") skipRestjagdIntro();
  if (action === "skip-roulette-intro") skipRouletteIntro();
  if (action === "set-view") {
    state.activeView = button.dataset.view;
    if (state.activeView !== "stats") activeStatsPlayerId = null;
    state.message = "";
    saveAndRender();
  }
  if (action === "open-mode-picker") openModePicker();
  if (action === "close-mode-picker") closeModePicker();
  if (action === "apply-mode") closeModePicker(true);
  if (action === "mode-category") {
    modePickerCategory = button.dataset.category;
    refreshModePicker(`#mode-tab-${modePickerCategory}`);
  }
  if (action === "pick-mode") {
    pendingModeId = button.dataset.modeId;
    refreshModePicker(`[data-mode-id="${pendingModeId}"]`);
  }
  if (action === "set-checkout" && !state.activeGame && !getSetupMode().fixedCheckout && getSetupMode().kind !== "dartroulette") {
    state.setup.checkout = button.dataset.checkout === "double" ? "double" : "straight";
    saveAndRender();
  }
  if (action === "toggle-checkout-help" && state.activeGame && isClassicMatch(state.activeGame)) {
    state.setup.checkoutHelp = !state.setup.checkoutHelp;
    checkoutHelpOpen = false;
    saveAndRenderMain();
  }
  if (action === "open-checkout-help") {
    checkoutHelpOpen = true;
    render();
  }
  if (action === "close-checkout-help") {
    checkoutHelpOpen = false;
    render();
  }
  if (action === "set-roulette-scope" && !state.activeGame && getSetupMode().kind === "dartroulette") {
    state.setup.rouletteScope = button.dataset.scope === "all" ? "all" : "single";
    saveAndRender();
  }
  if (action === "restjagd-rematch") startRestjagdRematch();
  if (action === "roulette-rematch") startRouletteRematch();
  if (action === "toggle-player") togglePlayer(button.dataset.playerId);
  if (action === "remove-guest") removeGuest(button.dataset.playerId);
  if (action === "start-game") startGame();
  if (action === "add-dart") addDart(button.dataset.value, button.dataset.label, button.dataset.type);
  if (action === "select-dart") selectDart(Number(button.dataset.index));
  if (action === "set-dart-type") setDartType(button.dataset.type);
  if (action === "remove-last-dart") removeLastDart();
  if (action === "clear-throws") clearThrows();
  if (action === "submit-round") submitRound();
  if (action === "undo") undo();
  if (action === "cancel-game") cancelGame();
  if (action === "new-game") leaveGame();
  if (action === "open-avatar") openAvatarEditor(button.dataset.playerId);
  if (action === "close-avatar") closeAvatarEditor();
  if (action === "set-avatar") setAvatarPart(button.dataset.field, button.dataset.value);
  if (action === "show-player-stats") {
    activeStatsPlayerId = button.dataset.playerId;
    saveAndRender();
  }
  if (action === "back-to-global") {
    activeStatsPlayerId = null;
    saveAndRender();
  }
  if (action === "show-match-details") {
    activeMatchId = button.dataset.matchId;
    render();
  }
  if (action === "close-match-details") {
    activeMatchId = null;
    render();
  }
  if (action === "show-global-hit-details") {
    activeGlobalHitCategory = button.dataset.category;
    render();
  }
  if (action === "close-global-hit-details") {
    activeGlobalHitCategory = "";
    render();
  }
  if (action === "install-app") installApp();
  if (action === "close-install-help") closeInstallHelp();
  if (action === "close-welcome") closeWelcome();
  if (action === "rename-player") renamePlayer(button.dataset.playerId);
  if (action === "delete-player") deletePlayer(button.dataset.playerId);
  if (action === "sync-now") syncWithFirebase({ manual: true }).then(resumePendingActiveGameSync);
  if (action === "open-family-code") openFamilyCodeEditor();
  if (action === "close-family-code") closeFamilyCodeEditor();
  if (action === "apply-update") applyUpdate();
  if (action === "reset-family-tree") resetFamilyTree();
});

document.addEventListener("submit", (event) => {
  const familyCodeForm = event.target.closest("[data-action='family-code-form']");
  if (familyCodeForm) {
    event.preventDefault();
    changeFamilyCode(new FormData(familyCodeForm).get("familyCode"));
    return;
  }

  const playerForm = event.target.closest("[data-action='add-player-form']");
  if (playerForm) {
    event.preventDefault();
    addPlayer(new FormData(playerForm).get("playerName"));
    return;
  }

  const guestForm = event.target.closest("[data-action='add-guest-form']");
  if (guestForm) {
    event.preventDefault();
    addGuest(new FormData(guestForm).get("guestName"));
  }
});

document.addEventListener("keydown", (event) => {
  if (helpOpen) {
    if (event.key === "Escape") { event.preventDefault(); closeHelp(false); }
    if (event.key === "Tab") {
      const controls = [...app.querySelectorAll('.help-dialog button:not([disabled])')];
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    return;
  }
  if (checkoutHelpOpen && event.key === "Escape") {
    checkoutHelpOpen = false;
    render();
    return;
  }
  if (isRestjagdIntroVisible()) {
    if (event.key === "Escape") {
      event.preventDefault();
      skipRestjagdIntro();
    }
    return;
  }
  if (modePickerOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeModePicker();
    } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && event.target.matches('[role="tab"]')) {
      event.preventDefault();
      modePickerCategory = modePickerCategory === "classic" ? "dartmix" : "classic";
      refreshModePicker(`#mode-tab-${modePickerCategory}`);
    } else if (event.key === "Tab") {
      const controls = [...app.querySelectorAll('.mode-picker button:not([disabled]):not([tabindex="-1"])')];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    return;
  }
  if (event.key === "Enter" && state.activeGame && state.activeView === "game"
    && !event.target.closest("button, input, textarea, select") && !app.querySelector('[role="dialog"]')) {
    event.preventDefault();
    submitRound();
  }
});

if ("serviceWorker" in navigator && navigator.serviceWorker) {
  let hadServiceWorkerController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadServiceWorkerController && !updateApplying) {
      hadServiceWorkerController = true;
      return;
    }
    hadServiceWorkerController = true;
    if (updateReloading) return;
    updateReloading = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((registration) => {
      serviceWorkerRegistration = registration;
      watchServiceWorker(registration);
      checkForAppUpdate();
    }).catch(() => {});
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForAppUpdate();
  });

  window.setInterval(() => {
    checkForAppUpdate();
  }, 30 * 60 * 1000);
}

function watchServiceWorker(registration) {
  serviceWorkerRegistration = registration;
  if (registration.waiting && navigator.serviceWorker.controller) showUpdateReady(registration.waiting);
  if (serviceWorkerWatchAttached) return;
  serviceWorkerWatchAttached = true;

  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) showUpdateReady(worker);
    });
  });
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  render();
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  installHelpOpen = false;
  render();
});

window.addEventListener("online", () => {
  setSyncRuntime("syncing", "Internet ist wieder da. Daten werden abgeglichen.");
  syncWithFirebase({ manual: false }).then(resumePendingActiveGameSync);
});

window.addEventListener("offline", () => {
  setSyncRuntime("offline", "Offline. Neue Ergebnisse bleiben gespeichert und werden automatisch gesendet.");
});

render();
if (isSyncEnabled()) {
  setSyncRuntime(navigator.onLine ? "syncing" : "offline", navigator.onLine ? "Familien-Daten werden geladen." : "Offline. Ergebnisse werden spaeter automatisch gesendet.", "", false);
  syncWithFirebase({ manual: false }).then(resumePendingActiveGameSync);
}


function normalizeStartSelection(selection, players) {
  if (!selection || players.length < 2) return null;
  const ids = new Set(players.map((player) => player.id));
  const candidates = [...new Set((selection.candidates || []).filter((id) => ids.has(id)))];
  if (!candidates.length) return null;
  const results = (entries) => Array.isArray(entries) ? entries.filter((entry) => ids.has(entry.playerId) && entry.dart).map((entry) => ({ playerId: entry.playerId, dart: { value: Number(entry.dart.value), label: String(entry.dart.label), type: String(entry.dart.type) } })) : [];
  return {
    round: Math.max(1, Number(selection.round) || 1),
    candidates,
    results: results(selection.results),
    previousResults: results(selection.previousResults),
    winnerId: ids.has(selection.winnerId) ? selection.winnerId : null
  };
}

function startingDartRank(dart) {
  return dart.type === "bullseye" ? 100 : dart.value;
}

function renderStartSelection(game) {
  const selection = game.startSelection;
  const current = game.players[game.currentIndex];
  const winner = game.players.find((player) => player.id === selection.winnerId);
  const dart = game.currentThrows[0];
  const results = selection.results.length ? selection.results : selection.previousResults;
  return `<section class="game-board start-selection">
    <div class="panel panel-pad"><div class="section-title"><h2>Wer fängt an?</h2><span class="small-pill">${selection.round > 1 ? `Stechen ${selection.round - 1}` : "Ein Dart"}</span></div>
      <p class="hint">Ein Dart pro Spieler · Bullseye ist der höchste Treffer.</p>
      ${selection.round > 1 && !winner ? '<p class="hint">Gleichstand! Nur die besten Spieler werfen erneut.</p>' : ""}
      <div class="starting-results">${game.players.map((player) => {
        const result = results.find((entry) => entry.playerId === player.id);
        return `<div class="starting-result ${player.id === current.id && !winner ? "active" : ""}">${renderAvatar(player, "tiny")}<strong>${escapeHtml(player.name)}</strong><span>${result ? escapeHtml(result.dart.label) : selection.candidates.includes(player.id) ? "–" : "Ausgeschieden"}</span></div>`;
      }).join("")}</div>
    </div>
    ${winner ? `<div class="panel panel-pad starting-winner" role="status"><h2>${escapeHtml(winner.name)} beginnt!</h2><button class="primary" data-action="finish-start-selection">Los geht’s</button></div>` : current.aiLevel ? renderAiTurn(game) : `<div class="turn-panel">
      <div class="turn-head"><div><p class="hint">Ein Entscheidungswurf</p><div class="turn-player">${escapeHtml(current.name)}</div></div></div>
      <div class="throw-summary"><div class="throw-entry"><span class="throw-label">Dein Treffer</span><div class="throw-list"><button class="dart-slot selected ${dartFeedback?.gameId === game.id ? "dart-change-pop" : ""}" data-action="select-dart" data-index="0" ${dart ? "" : "disabled"}>${dart ? escapeHtml(dart.label) : "1. Dart"}</button></div></div>
        ${renderDartModifiers(game)}
        <button class="primary" data-action="submit-round" ${dart ? "" : "disabled"}>Treffer bestätigen</button>
      </div>
      ${renderDartPad(game)}
      <div class="actions"><button class="secondary" data-action="clear-throws" ${dart ? "" : "disabled"}>Eingabe leeren</button><button class="danger" data-action="cancel-game">Spiel abbrechen</button></div>
    </div>`}
  </section>`;
}

function submitStartingDart(fromAi = false) {
  const game = state.activeGame;
  const selection = game?.startSelection;
  if (!selection || selection.winnerId || game.currentThrows.length !== 1) return;
  if (isAiTurn(game) && (!fromAi || game.aiOwnerId !== DEVICE_ID)) return;
  const player = game.players[game.currentIndex];
  if (!selection.candidates.includes(player.id) || selection.results.some((entry) => entry.playerId === player.id)) return;
  const expectedRevision = Number(game.revision || 0);
  selection.results.push({ playerId: player.id, dart: clone(game.currentThrows[0]) });
  game.currentThrows = [];
  selectedDartIndex = -1;
  replaceSelectedDart = false;
  dartFeedback = null;
  let nextId = selection.candidates.find((id) => !selection.results.some((entry) => entry.playerId === id));
  if (!nextId) {
    const highest = Math.max(...selection.results.map((entry) => startingDartRank(entry.dart)));
    const leaders = selection.results.filter((entry) => startingDartRank(entry.dart) === highest).map((entry) => entry.playerId);
    if (leaders.length === 1) {
      selection.winnerId = leaders[0];
    } else {
      selection.round++;
      selection.candidates = leaders;
      selection.previousResults = selection.results;
      selection.results = [];
      nextId = leaders[0];
    }
  }
  if (nextId) game.currentIndex = game.players.findIndex((entry) => entry.id === nextId);
  game.revision = expectedRevision + 1;
  game.updatedAt = new Date().toISOString();
  game.deviceId = DEVICE_ID;
  state.message = "";
  saveAndRenderMain();
  queueActiveGameSync(expectedRevision);
}

function scheduleStartingPlayer() {
  const game = state.activeGame;
  const key = game?.startSelection?.winnerId && game.deviceId === DEVICE_ID ? `${game.id}:${game.revision}` : "";
  if (key === startingPlayerTimerKey) return;
  window.clearTimeout(startingPlayerTimer);
  startingPlayerTimerKey = key;
  if (key) startingPlayerTimer = window.setTimeout(() => {
    if (state.activeGame?.startSelection?.winnerId && `${state.activeGame.id}:${state.activeGame.revision}` === key) finishStartSelection();
  }, 1400);
}

function finishStartSelection() {
  const game = state.activeGame;
  const winnerId = game?.startSelection?.winnerId;
  if (!winnerId) return;
  const expectedRevision = Number(game.revision || 0);
  game.startingIndex = game.players.findIndex((player) => player.id === winnerId);
  game.currentIndex = game.startingIndex;
  game.startSelection = null;
  game.currentThrows = [];
  game.revision = expectedRevision + 1;
  game.updatedAt = new Date().toISOString();
  game.deviceId = DEVICE_ID;
  selectedDartIndex = -1;
  replaceSelectedDart = false;
  state.message = "";
  saveAndRenderMain();
  if (isRestjagd(game)) openRestjagdIntro(game);
  if (isDartRoulette(game)) openRouletteIntro(game);
  queueActiveGameSync(expectedRevision);
}

function renderHelpNotice() {
  if (state.helpSeenVersion === 1 || welcomeOpen || state.activeGame) return "";
  return `<section class="panel panel-pad help-notice" aria-labelledby="help-news-title">
    <span class="small-pill">Neu erklärt</span><h2 id="help-news-title">So geht’s mit NobsiBoard</h2>
    <p>Zahlen eingeben und den Startspieler ausspielen. Schau dir beides in Ruhe an.</p>
    <div class="actions"><button class="primary" data-action="open-help">Kurz ansehen</button><button class="secondary" data-action="dismiss-help-notice">Verstanden</button></div>
  </section>`;
}

function renderHelpGuide() {
  const titles = ["So trägst du deine Darts ein", "Eingaben ändern und abschließen", "Wer fängt an?"];
  const demo = helpDemoType === "double" ? "D20" : helpDemoType === "triple" ? "T20" : "20";
  const points = helpDemoType === "double" ? 40 : helpDemoType === "triple" ? 60 : 20;
  const pages = [
    `<p>Wirf deine Darts. Trage danach jeden Treffer einzeln ein.</p>
      <ol class="help-steps"><li><strong>Tippe auf die getroffene Zahl.</strong> Für eine einfache 20 reicht ein Tipp auf 20.</li>
      <li><strong>Doppel oder Dreifach getroffen?</strong> Tippe direkt danach auf „Double“ oder „Triple“.</li><li><strong>Dann folgt die nächste Zahl.</strong> Sie zählt zunächst wieder einfach.</li></ol>
      <div class="help-example"><span>Hier ausprobieren · Beispiel mit der 20</span>
        <div class="help-number">20</div><span class="help-arrow" aria-hidden="true">↓</span>
        <div class="help-demo-result" role="status"><strong>${demo}</strong><span>${points} Punkte</span></div>
        <div class="help-demo-buttons">${[["single","Einfach"],["double","Double"],["triple","Triple"]].map(([type,label])=>`<button class="secondary ${helpDemoType === type ? "selected" : ""}" data-action="help-demo" data-type="${type}" aria-pressed="${helpDemoType === type}">${label}</button>`).join("")}</div>
        <small>Eine Übung. Deine Spielstände bleiben dabei erhalten.</small></div>`,
    `<div class="help-example"><div class="help-sample-darts"><span>20</span><span class="help-highlight">T19</span><span>5</span></div><p><strong>Falschen Treffer eingegeben?</strong><br>Tippe oben auf den betreffenden Dart. Wähle dann die richtige Zahl oder ändere Einfach, Double oder Triple.</p></div>
      <ul class="help-steps"><li><strong>Vorbei</strong> zählt 0 Punkte. <strong>Bull</strong> zählt 25. <strong>Bullseye</strong> zählt 50.</li>
      <li>Nach deiner Aufnahme tippe auf <strong>„Runde speichern“</strong>. Bei DartRoulette geht es nach einem richtigen Treffer automatisch weiter.</li>
      <li>Ein gültiger Gewinnwurf beendet die Runde automatisch. In 301, 501 und Restjagd kannst du den Gewinnwurf anschließend noch bearbeiten.</li></ul>
      <p class="hint">Double Out bedeutet: Der letzte Dart muss ein Doppel oder Bullseye sein.</p>`,
    `<p>Vor einem Spiel mit mehreren Spielern wirft jeder <strong>einen Dart</strong>. So entscheidet ihr, wer beginnt. Auch die KI macht mit.</p>
      <div class="help-example"><div class="help-start-example"><span>Spieler 1 <strong>T20 · 60</strong></span><span class="help-highlight">Spieler 2 <strong>Bullseye ★</strong></span></div><p><strong>Spieler 2 beginnt!</strong></p></div>
      <ol class="help-steps"><li>Jeder trägt seinen Treffer ein und tippt auf <strong>„Treffer bestätigen“</strong>.</li>
      <li>Der höchste Wert gewinnt. <strong>Bullseye schlägt hier sogar T20.</strong> Sonst zählen die normalen Punkte, zum Beispiel Double 20 = 40.</li>
      <li>Bei Gleichstand werfen nur die Spieler mit dem höchsten Wert erneut.</li></ol>
      <p class="hint">Diese Würfe zählen nur für die Startreihenfolge. Solo beginnt dein Spiel sofort. Bei „Noch eine Runde“ spielt ihr den Startspieler neu aus.</p>`
  ];
  return `<div class="modal-backdrop help-backdrop"><section class="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title" tabindex="-1">
    <header class="help-head"><div><span class="hint">Neuigkeiten &amp; Hilfe · Einführung</span><h2 id="help-title">${titles[helpStep]}</h2></div><button class="icon-button" data-action="close-help" aria-label="Hilfe schließen">✕</button></header>
    <nav class="help-topics" aria-label="Hilfethemen"><button class="secondary" data-action="help-step" data-step="0" aria-pressed="${helpStep < 2}">Darts eingeben</button><button class="secondary" data-action="help-step" data-step="2" aria-pressed="${helpStep === 2}">Wer beginnt?</button></nav>
    <div class="help-page" key="${helpStep}">${pages[helpStep]}</div>
    <footer class="help-footer"><span>Schritt ${helpStep + 1} von 3</span><div class="actions">${helpStep > 0 ? `<button class="secondary" data-action="help-step" data-step="${helpStep - 1}">Zurück</button>` : ""}${helpStep < 2 ? `<button class="primary" data-action="help-step" data-step="${helpStep + 1}">Weiter</button>` : '<button class="primary" data-action="finish-help">Verstanden</button>'}</div></footer>
  </section></div>`;
}

function openHelp(step = 0) {
  helpReturnFocus = document.activeElement;
  helpOpen = true;
  helpStep = Math.max(0, Math.min(2, step));
  helpDemoType = "single";
  refreshHelp();
}

function updateHelpStep(step) {
  helpStep = Math.max(0, Math.min(2, step));
  refreshHelp();
}

function refreshHelp(selector = ".help-dialog") {
  app.querySelector(".help-backdrop")?.remove();
  render();
  app.querySelector(selector)?.focus({ preventScroll: true });
}

function closeHelp(understood) {
  helpOpen = false;
  if (understood) state.helpSeenVersion = 1;
  saveAndRender();
  if (helpReturnFocus?.isConnected) helpReturnFocus.focus({ preventScroll: true });
  else app.querySelector('[data-action="open-help"]')?.focus({ preventScroll: true });
}
