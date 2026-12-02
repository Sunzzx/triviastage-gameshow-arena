const ROUND_SECONDS = 20;
const FREE_DAILY_LIMIT = 3;

const state = {
  topic: "",
  questions: [],
  idx: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  correctCount: 0,
  answered: false,
  soundOn: true,
  timerId: null,
  secondsLeft: ROUND_SECONDS,
  lifelines: { fifty: 2, hint: 2, skip: 1 },
  history: [],
};

const els = {
  setupScreen: document.getElementById("setup-screen"),
  gameScreen: document.getElementById("game-screen"),
  resultScreen: document.getElementById("result-screen"),
  topicForm: document.getElementById("topic-form"),
  topicInput: document.getElementById("topic-input"),
  countSelect: document.getElementById("count-select"),
  startBtn: document.getElementById("start-btn"),
  setupError: document.getElementById("setup-error"),
  quotaPill: document.getElementById("quota-pill"),
  soundToggle: document.getElementById("sound-toggle"),
  hudTopic: document.getElementById("hud-topic"),
  hudRound: document.getElementById("hud-round"),
  hudTier: document.getElementById("hud-tier"),
  hudStreak: document.getElementById("hud-streak"),
  hudScore: document.getElementById("hud-score"),
  timerBar: document.getElementById("timer-bar"),
  timerText: document.getElementById("timer-text"),
  questionText: document.getElementById("question-text"),
  hintBanner: document.getElementById("hint-banner"),
  optionsGrid: document.getElementById("options-grid"),
  feedbackBox: document.getElementById("feedback-box"),
  feedbackTitle: document.getElementById("feedback-title"),
  feedbackExpl: document.getElementById("feedback-expl"),
  feedbackSource: document.getElementById("feedback-source"),
  nextBtn: document.getElementById("next-btn"),
  ll5050: document.getElementById("ll-5050"),
  llHint: document.getElementById("ll-hint"),
  llSkip: document.getElementById("ll-skip"),
  finalScore: document.getElementById("final-score"),
  finalAccuracy: document.getElementById("final-accuracy"),
  finalStreak: document.getElementById("final-streak"),
  reviewList: document.getElementById("review-list"),
  playAgainBtn: document.getElementById("play-again-btn"),
  shareBtn: document.getElementById("share-btn"),
  exportBtn: document.getElementById("export-btn"),
  shareStatus: document.getElementById("share-status"),
  proModal: document.getElementById("pro-modal"),
  openProBtn: document.getElementById("open-pro-btn"),
  closeModalBtn: document.getElementById("close-modal-btn"),
  waitlistForm: document.getElementById("waitlist-form"),
  waitlistEmail: document.getElementById("waitlist-email"),
  waitlistMsg: document.getElementById("waitlist-msg"),
};

function playTone(freq, duration = 0.14, type = "sine") {
  if (!state.soundOn) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Ignore audio context autoplay blocks
  }
}

function getTodayKey() {
  return `triviastage_shows_${new Date().toISOString().slice(0, 10)}`;
}

function getShowsUsedToday() {
  return Number(localStorage.getItem(getTodayKey()) || 0);
}

function incrementShowsUsedToday() {
  const next = getShowsUsedToday() + 1;
  localStorage.setItem(getTodayKey(), String(next));
  renderQuotaPill();
}

function renderQuotaPill() {
  const remaining = Math.max(0, FREE_DAILY_LIMIT - getShowsUsedToday());
  els.quotaPill.textContent = `${remaining} / ${FREE_DAILY_LIMIT} Free Shows Today`;
}

function showScreen(target) {
  els.setupScreen.classList.toggle("hidden", target !== "setup");
  els.gameScreen.classList.toggle("hidden", target !== "game");
  els.resultScreen.classList.toggle("hidden", target !== "result");
}

function multiplierForStreak(streak) {
  if (streak >= 4) return 3;
  if (streak >= 2) return 2;
  return 1;
}

function stopTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function renderLifelines() {
  els.ll5050.textContent = `50:50 (${state.lifelines.fifty})`;
  els.ll5050.disabled = state.answered || state.lifelines.fifty <= 0;
  els.llHint.textContent = `Host Hint (${state.lifelines.hint})`;
  els.llHint.disabled = state.answered || state.lifelines.hint <= 0;
  els.llSkip.textContent = `Skip (${state.lifelines.skip})`;
  els.llSkip.disabled = state.answered || state.lifelines.skip <= 0;
}

function renderRound() {
  stopTimer();
  const q = state.questions[state.idx];
  state.answered = false;
  state.secondsLeft = ROUND_SECONDS;

  els.hudTopic.textContent = state.topic;
  els.hudRound.textContent = `${state.idx + 1} / ${state.questions.length}`;
  els.hudTier.textContent = q.tier;
  const mult = multiplierForStreak(state.streak);
  els.hudStreak.textContent = `${state.streak} (${mult}x)`;
  els.hudScore.textContent = String(state.score);

  els.questionText.textContent = q.prompt;
  els.hintBanner.classList.add("hidden");
  els.hintBanner.textContent = "";
  els.feedbackBox.classList.add("hidden");

  els.optionsGrid.innerHTML = "";
  q.options.forEach((opt, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-btn";
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="option-key">${i + 1}.</span><span></span>`;
    btn.querySelector("span:last-child").textContent = opt;
    btn.addEventListener("click", () => submitAnswer(i));
    els.optionsGrid.appendChild(btn);
  });

  renderLifelines();
  els.timerBar.style.width = "100%";
  els.timerText.textContent = `${ROUND_SECONDS}s remaining`;

  state.timerId = setInterval(() => {
    state.secondsLeft -= 1;
    const pct = Math.max(0, (state.secondsLeft / ROUND_SECONDS) * 100);
    els.timerBar.style.width = `${pct}%`;
    els.timerText.textContent = `${Math.max(0, state.secondsLeft)}s remaining`;
    if (state.secondsLeft <= 5 && state.secondsLeft > 0) playTone(620, 0.06, "triangle");
    if (state.secondsLeft <= 0) {
      stopTimer();
      submitAnswer(-1);
    }
  }, 1000);
}

function submitAnswer(selectedIndex) {
  if (state.answered) return;
  state.answered = true;
  stopTimer();

  const q = state.questions[state.idx];
  const isCorrect = selectedIndex === q.correctIndex;
  const buttons = [...els.optionsGrid.querySelectorAll(".option-btn")];

  buttons.forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.correctIndex) btn.classList.add("correct");
    else if (i === selectedIndex) btn.classList.add("wrong");
  });

  let earned = 0;
  if (isCorrect) {
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.correctCount += 1;
    const mult = multiplierForStreak(state.streak);
    const speedBonus = state.secondsLeft * 5;
    earned = (q.points + speedBonus) * mult;
    state.score += earned;
    playTone(880, 0.16, "triangle");
    els.feedbackTitle.textContent = `Correct! +${earned} pts (${mult}x streak)`;
  } else {
    state.streak = 0;
    playTone(190, 0.25, "sawtooth");
    els.feedbackTitle.textContent =
      selectedIndex === -1
        ? `Time's up! Correct answer: ${q.options[q.correctIndex]}`
        : `Not quite. Correct answer: ${q.options[q.correctIndex]}`;
  }

  state.history.push({
    prompt: q.prompt,
    selected: selectedIndex >= 0 ? q.options[selectedIndex] : "Timed Out",
    correct: q.options[q.correctIndex],
    isCorrect,
    earned,
  });

  els.hudScore.textContent = String(state.score);
  els.hudStreak.textContent = `${state.streak} (${multiplierForStreak(state.streak)}x)`;
  els.feedbackExpl.textContent = q.explanation;
  if (q.sourceUrl) {
    els.feedbackSource.href = q.sourceUrl;
    els.feedbackSource.classList.remove("hidden");
  } else {
    els.feedbackSource.classList.add("hidden");
  }
  els.feedbackBox.classList.remove("hidden");
  els.nextBtn.textContent =
    state.idx + 1 >= state.questions.length ? "Finish Show →" : "Next Round →";
  renderLifelines();
}

function finishShow() {
  stopTimer();
  showScreen("result");
  const total = state.questions.length || 1;
  const accuracy = Math.round((state.correctCount / total) * 100);
  els.finalScore.textContent = String(state.score);
  els.finalAccuracy.textContent = `${accuracy}%`;
  els.finalStreak.textContent = String(state.bestStreak);

  els.reviewList.innerHTML = "";
  state.history.forEach((h, idx) => {
    const div = document.createElement("div");
    div.className = "review-item";
    div.textContent = `Q${idx + 1}: ${h.isCorrect ? "✓" : "✗"} ${h.correct} (+${h.earned} pts)`;
    els.reviewList.appendChild(div);
  });
}

async function startShow(topic, count) {
  if (getShowsUsedToday() >= FREE_DAILY_LIMIT) {
    els.proModal.classList.remove("hidden");
    return;
  }

  els.setupError.classList.add("hidden");
  els.startBtn.disabled = true;
  els.startBtn.textContent = "Building Stage...";

  try {
    const res = await fetch(`/api/quiz?topic=${encodeURIComponent(topic)}&count=${count}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not build show for that topic.");

    incrementShowsUsedToday();
    state.topic = data.topic;
    state.questions = data.questions;
    state.idx = 0;
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.correctCount = 0;
    state.history = [];
    state.lifelines = { fifty: 2, hint: 2, skip: 1 };

    showScreen("game");
    renderRound();
  } catch (err) {
    els.setupError.textContent = err.message || "Failed to start show.";
    els.setupError.classList.remove("hidden");
  } finally {
    els.startBtn.disabled = false;
    els.startBtn.textContent = "Start Show";
  }
}

els.topicForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const topic = els.topicInput.value.trim();
  if (topic) startShow(topic, Number(els.countSelect.value || 8));
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    els.topicInput.value = chip.dataset.topic;
    startShow(chip.dataset.topic, Number(els.countSelect.value || 8));
  });
});

els.nextBtn.addEventListener("click", () => {
  if (state.idx + 1 >= state.questions.length) finishShow();
  else {
    state.idx += 1;
    renderRound();
  }
});

els.ll5050.addEventListener("click", () => {
  if (state.answered || state.lifelines.fifty <= 0) return;
  state.lifelines.fifty -= 1;
  const q = state.questions[state.idx];
  const wrongBtns = [...els.optionsGrid.querySelectorAll(".option-btn")].filter(
    (b) => Number(b.dataset.index) !== q.correctIndex && !b.classList.contains("eliminated")
  );
  wrongBtns.slice(0, 2).forEach((b) => {
    b.classList.add("eliminated");
    b.disabled = true;
  });
  renderLifelines();
});

els.llHint.addEventListener("click", () => {
  if (state.answered || state.lifelines.hint <= 0) return;
  state.lifelines.hint -= 1;
  els.hintBanner.textContent = state.questions[state.idx].hint;
  els.hintBanner.classList.remove("hidden");
  renderLifelines();
});

els.llSkip.addEventListener("click", () => {
  if (state.answered || state.lifelines.skip <= 0) return;
  state.lifelines.skip -= 1;
  stopTimer();
  if (state.idx + 1 >= state.questions.length) finishShow();
  else {
    state.idx += 1;
    renderRound();
  }
});

els.soundToggle.addEventListener("click", () => {
  state.soundOn = !state.soundOn;
  els.soundToggle.textContent = `Sound: ${state.soundOn ? "ON" : "OFF"}`;
});

els.playAgainBtn.addEventListener("click", () => showScreen("setup"));

els.shareBtn.addEventListener("click", async () => {
  const shareUrl = `${window.location.origin}/?topic=${encodeURIComponent(state.topic)}`;
  try {
    await navigator.clipboard.writeText(shareUrl);
    els.shareStatus.textContent = `Copied challenge link: ${shareUrl}`;
  } catch {
    els.shareStatus.textContent = shareUrl;
  }
});

els.exportBtn.addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify({ topic: state.topic, score: state.score, bestStreak: state.bestStreak, history: state.history }, null, 2)],
    { type: "application/json" }
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `triviastage-${state.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
  a.click();
});

els.openProBtn.addEventListener("click", () => els.proModal.classList.remove("hidden"));
els.closeModalBtn.addEventListener("click", () => els.proModal.classList.add("hidden"));
els.waitlistForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = els.waitlistEmail.value.trim();
  if (!email) return;
  localStorage.setItem("triviastage_waitlist_email", email);
  els.waitlistMsg.textContent = `Saved ${email} for TriviaStage Pro & Multiplayer Beta.`;
  els.waitlistEmail.value = "";
});

window.addEventListener("keydown", (e) => {
  if (els.gameScreen.classList.contains("hidden")) return;
  if (["1", "2", "3", "4"].includes(e.key) && !state.answered) {
    const idx = Number(e.key) - 1;
    const btn = els.optionsGrid.querySelector(`[data-index="${idx}"]`);
    if (btn && !btn.disabled) submitAnswer(idx);
  } else if (e.key.toLowerCase() === "h") {
    els.llHint.click();
  } else if (e.key.toLowerCase() === "s") {
    els.llSkip.click();
  } else if (e.key === "Enter" && state.answered) {
    els.nextBtn.click();
  }
});

renderQuotaPill();
const initialTopic = new URLSearchParams(window.location.search).get("topic");
if (initialTopic) {
  els.topicInput.value = initialTopic;
}
