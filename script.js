const STORAGE_KEYS = {
  notes: "summerStudyNotes",
  codes: "summerCodeSnippets",
  images: "summerImageGallery",
  stats: "summerTimerStats"
};

const MODE_CONFIG = {
  focus: { label: "집중 시간", seconds: 25 * 60 },
  shortBreak: { label: "짧은 휴식", seconds: 5 * 60 },
  longBreak: { label: "긴 휴식", seconds: 15 * 60 }
};

let timerMode = "focus";
let remainingTime = MODE_CONFIG.focus.seconds;
let timerInterval = null;
let isRunning = false;
let lastFocusDuration = MODE_CONFIG.focus.seconds;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const timerText = $("#timerText");
const timerModeLabel = $("#timerModeLabel");
const pomodoroGuide = $("#pomodoroGuide");

function loadData(key, fallback) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch (error) {
    console.error("localStorage load error:", error);
    return fallback;
  }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    showToast("저장 공간이 부족하거나 저장에 실패했습니다.");
    console.error("localStorage save error:", error);
  }
}

function getTodayString() {
  return new Date().toISOString().slice(0, 10);
}

function getStats() {
  return loadData(STORAGE_KEYS.stats, {
    date: getTodayString(),
    pomodoros: 0,
    focusSeconds: 0
  });
}

function saveStats(stats) {
  saveData(STORAGE_KEYS.stats, stats);
}

function ensureTodayStats() {
  const stats = getStats();
  const today = getTodayString();
  if (stats.date !== today) {
    const freshStats = { date: today, pomodoros: 0, focusSeconds: 0 };
    saveStats(freshStats);
    return freshStats;
  }
  return stats;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function updateTimerDisplay() {
  timerText.textContent = formatTime(remainingTime);
  timerModeLabel.textContent = MODE_CONFIG[timerMode]?.label || "사용자 지정";
  document.title = `${formatTime(remainingTime)} | Summer Study Planner`;
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  isRunning = false;
}

function completeTimer() {
  stopTimer();

  if (timerMode === "focus") {
    const stats = ensureTodayStats();
    stats.pomodoros += 1;
    stats.focusSeconds += lastFocusDuration;
    saveStats(stats);
    updateSummary();

    if (stats.pomodoros % 4 === 0) {
      showToast("집중 4회를 완료했어요! 긴 휴식을 추천합니다. 🌊");
      switchMode("longBreak");
    } else {
      showToast("집중 완료! 짧은 휴식을 가져보세요. 🍉");
      switchMode("shortBreak");
    }
  } else {
    showToast("휴식이 끝났어요. 다시 집중해볼까요? ☀️");
    switchMode("focus");
  }
}

function startTimer() {
  if (isRunning) return;
  isRunning = true;
  timerInterval = setInterval(() => {
    if (remainingTime <= 0) {
      completeTimer();
      return;
    }
    remainingTime -= 1;
    updateTimerDisplay();
  }, 1000);
}

function pauseTimer() {
  stopTimer();
  showToast("타이머가 일시정지되었습니다.");
}

function resetTimer() {
  stopTimer();
  remainingTime = MODE_CONFIG[timerMode].seconds;
  if (timerMode === "focus") lastFocusDuration = remainingTime;
  updateTimerDisplay();
}

function switchMode(mode) {
  timerMode = mode;
  stopTimer();
  remainingTime = MODE_CONFIG[mode].seconds;
  if (mode === "focus") lastFocusDuration = remainingTime;

  $$(".chip").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  updateTimerDisplay();
}

function applyCustomTime() {
  const minutes = Number($("#customMinutes").value);
  if (!minutes || minutes < 1) {
    showToast("1분 이상의 시간을 입력해주세요.");
    return;
  }

  stopTimer();
  timerMode = "focus";
  MODE_CONFIG.focus.seconds = minutes * 60;
  remainingTime = MODE_CONFIG.focus.seconds;
  lastFocusDuration = remainingTime;

  $$(".chip").forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === "focus");
  });

  updateTimerDisplay();
  showToast(`${minutes}분 집중 타이머가 적용되었습니다.`);
}

function escapeHTML(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function parseMarkdown(markdown) {
  let html = escapeHTML(markdown.trim());

  html = html
    .replace(/^### (.*$)/gim, "<h3>$1</h3>")
    .replace(/^## (.*$)/gim, "<h2>$1</h2>")
    .replace(/^# (.*$)/gim, "<h1>$1</h1>")
    .replace(/^> (.*$)/gim, "<blockquote>$1</blockquote>")
    .replace(/\*\*(.*?)\*\*/gim, "<strong>$1</strong>")
    .replace(/`([^`]+)`/gim, "<code>$1</code>");

  const lines = html.split("\n");
  let inList = false;
  const convertedLines = lines.map((line) => {
    if (line.startsWith("- ")) {
      const item = `<li>${line.slice(2)}</li>`;
      if (!inList) {
        inList = true;
        return `<ul>${item}`;
      }
      return item;
    }

    if (inList) {
      inList = false;
      return `</ul>${line}`;
    }

    return line;
  });

  if (inList) convertedLines.push("</ul>");

  return convertedLines
    .join("\n")
    .replace(/\n{2,}/g, "<br><br>")
    .replace(/\n/g, "<br>");
}

function previewMarkdown() {
  const input = $("#markdownInput").value;
  const preview = $("#markdownPreview");

  if (!input.trim()) {
    preview.classList.add("empty");
    preview.textContent = "마크다운 미리보기가 여기에 표시됩니다.";
    return;
  }

  preview.classList.remove("empty");
  preview.innerHTML = parseMarkdown(input);
}

function saveNote() {
  const title = $("#noteTitle").value.trim();
  const content = $("#markdownInput").value.trim();

  if (!title || !content) {
    showToast("메모 제목과 내용을 모두 입력해주세요.");
    return;
  }

  const notes = loadData(STORAGE_KEYS.notes, []);
  notes.unshift({
    id: Date.now(),
    title,
    content,
    createdAt: new Date().toLocaleString("ko-KR")
  });

  saveData(STORAGE_KEYS.notes, notes);
  $("#noteTitle").value = "";
  $("#markdownInput").value = "";
  previewMarkdown();
  renderNotes();
  updateSummary();
  showToast("메모가 저장되었습니다. 🏖️");
}

function renderNotes() {
  const notes = loadData(STORAGE_KEYS.notes, []);
  const noteList = $("#noteList");

  if (!notes.length) {
    noteList.innerHTML = `<p class="empty-state">아직 저장된 메모가 없습니다.</p>`;
    return;
  }

  noteList.innerHTML = notes.map((note) => `
    <article class="note-item">
      <div class="item-top">
        <div>
          <h4>${escapeHTML(note.title)}</h4>
          <p class="meta">${escapeHTML(note.createdAt)}</p>
        </div>
        <button class="ghost-btn small" onclick="deleteNote(${note.id})">삭제</button>
      </div>
      <div class="note-body markdown-preview">${parseMarkdown(note.content)}</div>
    </article>
  `).join("");
}

function deleteNote(id) {
  const notes = loadData(STORAGE_KEYS.notes, []).filter((note) => note.id !== id);
  saveData(STORAGE_KEYS.notes, notes);
  renderNotes();
  updateSummary();
  showToast("메모가 삭제되었습니다.");
}

function clearNotes() {
  if (!confirm("저장된 메모를 모두 삭제할까요?")) return;
  saveData(STORAGE_KEYS.notes, []);
  renderNotes();
  updateSummary();
}

function saveCode() {
  const title = $("#codeTitle").value.trim();
  const language = $("#codeLanguage").value;
  const code = $("#codeInput").value.trim();

  if (!title || !code) {
    showToast("코드 제목과 내용을 모두 입력해주세요.");
    return;
  }

  const codes = loadData(STORAGE_KEYS.codes, []);
  codes.unshift({
    id: Date.now(),
    title,
    language,
    code,
    createdAt: new Date().toLocaleString("ko-KR")
  });

  saveData(STORAGE_KEYS.codes, codes);
  $("#codeTitle").value = "";
  $("#codeInput").value = "";
  renderCodes();
  updateSummary();
  showToast("코드가 저장되었습니다. 💻");
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("코드가 클립보드에 복사되었습니다.");
  } catch (error) {
    showToast("복사에 실패했습니다. 브라우저 권한을 확인해주세요.");
  }
}

function copyCurrentCode() {
  const code = $("#codeInput").value;
  if (!code.trim()) {
    showToast("복사할 코드가 없습니다.");
    return;
  }
  copyText(code);
}

function renderCodes() {
  const codes = loadData(STORAGE_KEYS.codes, []);
  const codeList = $("#codeList");

  if (!codes.length) {
    codeList.innerHTML = `<p class="empty-state">아직 저장된 코드가 없습니다.</p>`;
    return;
  }

  codeList.innerHTML = codes.map((item) => `
    <article class="code-item">
      <div class="item-top">
        <div>
          <h4>${escapeHTML(item.title)}</h4>
          <p class="meta">${escapeHTML(item.createdAt)}</p>
          <span class="code-language">${escapeHTML(item.language)}</span>
        </div>
        <div class="button-row">
          <button class="secondary-btn small" onclick="copyText(\`${escapeBacktick(item.code)}\`)">복사</button>
          <button class="ghost-btn small" onclick="deleteCode(${item.id})">삭제</button>
        </div>
      </div>
      <pre><code>${escapeHTML(item.code)}</code></pre>
    </article>
  `).join("");
}

function escapeBacktick(text) {
  return text.replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("$", "\\$");
}

function deleteCode(id) {
  const codes = loadData(STORAGE_KEYS.codes, []).filter((code) => code.id !== id);
  saveData(STORAGE_KEYS.codes, codes);
  renderCodes();
  updateSummary();
  showToast("코드가 삭제되었습니다.");
}

function clearCodes() {
  if (!confirm("저장된 코드를 모두 삭제할까요?")) return;
  saveData(STORAGE_KEYS.codes, []);
  renderCodes();
  updateSummary();
}

function addImage() {
  const title = $("#imageTitle").value.trim();
  const file = $("#imageInput").files[0];

  if (!title || !file) {
    showToast("이미지 제목과 파일을 모두 선택해주세요.");
    return;
  }

  if (!file.type.startsWith("image/")) {
    showToast("이미지 파일만 업로드할 수 있습니다.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const images = loadData(STORAGE_KEYS.images, []);
    images.unshift({
      id: Date.now(),
      title,
      src: reader.result,
      createdAt: new Date().toLocaleString("ko-KR")
    });

    saveData(STORAGE_KEYS.images, images);
    $("#imageTitle").value = "";
    $("#imageInput").value = "";
    renderImages();
    showToast("이미지가 갤러리에 추가되었습니다. 🐚");
  };

  reader.onerror = () => showToast("이미지를 읽는 중 오류가 발생했습니다.");
  reader.readAsDataURL(file);
}

function renderImages() {
  const images = loadData(STORAGE_KEYS.images, []);
  const galleryList = $("#galleryList");

  if (!images.length) {
    galleryList.innerHTML = `<p class="empty-state">아직 등록된 이미지가 없습니다.</p>`;
    return;
  }

  galleryList.innerHTML = images.map((image) => `
    <article class="gallery-item">
      <img src="${image.src}" alt="${escapeHTML(image.title)}" />
      <div class="item-top">
        <div>
          <h4>${escapeHTML(image.title)}</h4>
          <p class="meta">${escapeHTML(image.createdAt)}</p>
        </div>
        <button class="ghost-btn small" onclick="deleteImage(${image.id})">삭제</button>
      </div>
    </article>
  `).join("");
}

function deleteImage(id) {
  const images = loadData(STORAGE_KEYS.images, []).filter((image) => image.id !== id);
  saveData(STORAGE_KEYS.images, images);
  renderImages();
  showToast("이미지가 삭제되었습니다.");
}

function clearImages() {
  if (!confirm("갤러리 이미지를 모두 삭제할까요?")) return;
  saveData(STORAGE_KEYS.images, []);
  renderImages();
}

function updateSummary() {
  const stats = ensureTodayStats();
  const notes = loadData(STORAGE_KEYS.notes, []);
  const codes = loadData(STORAGE_KEYS.codes, []);

  $("#todayPomodoroCount").textContent = `${stats.pomodoros}회`;
  $("#todayFocusMinutes").textContent = `${Math.round(stats.focusSeconds / 60)}분`;
  $("#noteCount").textContent = `${notes.length}개`;
  $("#codeCount").textContent = `${codes.length}개`;
  pomodoroGuide.textContent = `오늘 ${stats.pomodoros}회 집중했습니다. ${4 - (stats.pomodoros % 4 || 4)}회 더 집중하면 긴 휴식이 추천됩니다.`;
}

function switchTab(tabId) {
  $$(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === tabId));
  $$(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === tabId));
}

let toastTimeout = null;
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 2200);
}

function bindEvents() {
  $$(".chip").forEach((button) => {
    button.addEventListener("click", () => switchMode(button.dataset.mode));
  });

  $$(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  $("#applyCustomTime").addEventListener("click", applyCustomTime);
  $("#startTimer").addEventListener("click", startTimer);
  $("#pauseTimer").addEventListener("click", pauseTimer);
  $("#resetTimer").addEventListener("click", resetTimer);

  $("#previewMarkdown").addEventListener("click", previewMarkdown);
  $("#markdownInput").addEventListener("input", previewMarkdown);
  $("#saveNote").addEventListener("click", saveNote);
  $("#clearNotes").addEventListener("click", clearNotes);

  $("#saveCode").addEventListener("click", saveCode);
  $("#copyCurrentCode").addEventListener("click", copyCurrentCode);
  $("#clearCodes").addEventListener("click", clearCodes);

  $("#addImage").addEventListener("click", addImage);
  $("#clearImages").addEventListener("click", clearImages);
}

function init() {
  bindEvents();
  updateTimerDisplay();
  updateSummary();
  renderNotes();
  renderCodes();
  renderImages();
}

init();
