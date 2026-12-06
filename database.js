// =================================
// STEP-DIAL 회원 및 데이터 관리
// =================================

const STORAGE_KEY = "STEP_DIAL_FIELD_BETA_DATA_V1";

let database = {
  members: [],
  records: []
};

let activeMemberId = "";
let storageReady = true;
let storageSnapshot = null;
let storageSnapshotKnown = false;
let databaseBusy = false;
let privacyBusy = false;
const RECOVERY_KEY = STORAGE_KEY + "_RECOVERY";

// 고유 식별번호 생성
function createId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now() + "-" + Math.random();
}

// v0.9: 저장 데이터와 백업에 공통으로 사용하는 검증기
function validateDatabase(data) {
  if (!data || !Array.isArray(data.members) || !Array.isArray(data.records)) {
    throw new Error("데이터 형식 오류");
  }
  const ids = new Set();
  const names = new Set();
  const recordIds = new Set();
  const members = data.members.map(m => {
    if (!m || typeof m.id !== "string" || !m.id.trim() || ids.has(m.id) ||
        typeof m.name !== "string" || !m.name.trim() || m.name.length > 40 ||
        names.has(m.name.trim())) {
      throw new Error("회원 정보 오류 또는 중복 회원명");
    }
    ids.add(m.id);
    names.add(m.name.trim());
    return {id: m.id, name: m.name, createdAt: typeof m.createdAt === "string" ? m.createdAt : ""};
  });
  const records = data.records.map(r => {
    if (!r || typeof r.id !== "string" || !r.id.trim() || recordIds.has(r.id) ||
        !ids.has(r.memberId) || typeof r.date !== "string" || !Number.isFinite(Date.parse(r.date))) {
      throw new Error("평가 기록 오류");
    }
    recordIds.add(r.id);
    const stage = stages.find(s => s.level === r.level);
    if (!stage || !["single", "double"].includes(r.mode) ||
        (stage.mode !== "manual" && stage.mode !== r.mode)) {
      throw new Error("운동 단계 또는 평가 유형 오류");
    }
    function side(s) {
      if (!s || !legacyValidInput(r.total, s.time, s.error)) throw new Error("측정값 오류");
      return {time: s.time, error: s.error, accuracy: accuracy(r.total, s.error)};
    }
    if (r.layout != null && (typeof r.layout !== "string" || !Object.prototype.hasOwnProperty.call(SD_LAYOUTS,r.layout))) throw new Error("숫자판 배치 규격 오류");
    const left = side(r.left);
    if (r.mode === "double" && r.right != null) throw new Error("양발 평가 형식 오류");
    const right = r.mode === "single" ? side(r.right) : null;
    return {id: r.id, memberId: r.memberId, date: new Date(r.date).toISOString(),
      level: stage.level, exercise: stage.name, mode: r.mode, total: r.total, layout: layoutId(r), left, right,
      timeAsymmetry: right ? asymmetry(left.time, right.time) : null,
      accuracyAsymmetry: right ? asymmetry(left.accuracy, right.accuracy) : null};
  });
  return {members, records};
}

function setDatabaseStatus(message) {
  const legacy = storageReady ? legacyRecordCount(database.records) : 0;
  el("dbStatus").textContent = message + (legacy ? " · 범위 밖 과거 기록 " + legacy + "건. " + SD_LEGACY_WARNING : "");
  const rawButton = el("rawRecoveryBtn");
  const showRaw = !storageReady && storageSnapshotKnown && storageSnapshot !== null;
  rawButton.hidden = !showRaw;
  rawButton.style.display = showRaw ? "" : "none";
}

// 저장된 데이터 불러오기: 원본은 검증 실패 시에도 수정하지 않음
function loadDatabase() {
  try {
    storageSnapshot = localStorage.getItem(STORAGE_KEY);
    storageSnapshotKnown = true;
    database = storageSnapshot === null
      ? {members: [], records: []}
      : validateDatabase(JSON.parse(storageSnapshot));
    storageReady = true;
    setDatabaseStatus("저장소 정상 · 데이터는 이 기기에 저장됩니다.");
  } catch (error) {
    storageReady = false;
    setDatabaseStatus("저장소 오류: 표시된 목록은 실제 저장 기록이 아닐 수 있습니다. 정상 백업으로 복원하세요.");
    alert("저장소 오류: " + error.message + "\n기존 데이터 보호를 위해 일반 저장을 중단합니다.");
  }
}

function downloadRecoveryRaw() {
  if (storageReady || !storageSnapshotKnown || storageSnapshot === null) return;
  if (!confirm("손상 원본에는 개인정보가 포함될 수 있습니다. 평문으로 다운로드할까요?")) return;
  const blob = new Blob([storageSnapshot], {type: "text/plain"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "STEP-DIAL_damaged_original.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function reportStorageConflict() {
  setDatabaseStatus("다른 실행 창에서 데이터가 변경되었습니다. 입력값을 메모한 후 새로고침하세요.");
  alert("다른 창에서 데이터가 변경되었습니다. 덮어쓰지 않았습니다. 입력값을 메모하고 새로고침한 후 다시 시도하세요.");
}

function databaseIsCurrent() {
  try {
    if (!storageSnapshotKnown || localStorage.getItem(STORAGE_KEY) !== storageSnapshot) {
      reportStorageConflict();
      return false;
    }
    return true;
  } catch (error) {
    alert("저장소를 읽을 수 없습니다. 기존 데이터를 변경하지 않았습니다.");
    return false;
  }
}

// 모든 쓰기는 최신 원본과 비교. Web Locks 지원 환경에서는 같은 앱의 쓰기를 직렬화.
async function commitDatabase(nextDatabase, options = {}) {
  const restoring = options.restore === true;
  const expected = Object.prototype.hasOwnProperty.call(options, "expectedRaw")
    ? options.expectedRaw : storageSnapshot;
  if (databaseBusy || running || privacyBusy) {
    alert("진행 중인 측정 또는 저장 작업을 먼저 종료하세요.");
    return false;
  }
  if (!storageSnapshotKnown || (!storageReady && !restoring)) {
    alert("저장소를 사용할 수 없습니다. 정상 백업 복원 또는 새로고침을 먼저 시도하세요.");
    return false;
  }
  databaseBusy = true;
  try {
    const checked = validateDatabase(nextDatabase);
    // 복원은 과거 형식을 허용하되 신규/수정된 범위 밖 평가 기록은 일반 쓰기로 추가할 수 없음.
    if (!restoring && checked.records.some(r => !recordWithinInputBounds(r))) {
      const prior = new Map(database.records.map(r => [r.id, r]));
      if (checked.records.some(r => !recordWithinInputBounds(r) && JSON.stringify(prior.get(r.id)) !== JSON.stringify(r))) {
        throw new Error("신규 또는 변경된 측정값이 허용 범위를 벗어났습니다. " + SD_INPUT_HINT);
      }
    }
    const write = () => {
      if (running || expected !== storageSnapshot || !databaseIsCurrent()) return false;
      // 손상된 원본은 별도 키에 보관한 뒤에만 복원. 공간 부족 시 원본을 덮어쓰지 않음.
      if (restoring && !storageReady && storageSnapshot !== null) {
        localStorage.setItem(RECOVERY_KEY, storageSnapshot);
      }
      const raw = JSON.stringify(checked);
      localStorage.setItem(STORAGE_KEY, raw);
      storageSnapshot = raw;
      database = checked;
      storageReady = true;
      setDatabaseStatus("저장소 정상 · 데이터 저장 완료");
      return true;
    };
    if (navigator.locks && typeof navigator.locks.request === "function") {
      return await navigator.locks.request(STORAGE_KEY + "_WRITE", {ifAvailable: true}, lock => {
        if (!lock) {
          alert("다른 창이 저장 중입니다. 잠시 후 다시 시도하세요.");
          return false;
        }
        return write();
      });
    }
    // Web Locks 미지원 환경: 비교 후 쓰기 사이의 극히 짧은 동시 실행 경쟁은 남음.
    return write();
  } catch (error) {
    alert("데이터 저장 실패: " + error.message + "\n기존 기록을 확인하세요.");
    return false;
  } finally {
    databaseBusy = false;
  }
}

// 다른 탭에서 변경되면 자동으로 측정값을 지우지 않고 새로고침을 안내
window.addEventListener("storage", event => {
  if (event.key === STORAGE_KEY || event.key === null) {
    if (!storageSnapshotKnown || event.key === null || event.newValue !== storageSnapshot) {
      setDatabaseStatus("다른 실행 창에서 데이터가 변경되었습니다. 입력값을 메모한 후 새로고침하세요.");
    }
  }
});

// 회원 등록
async function addMember() {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    return;
  }

  if (running) {
    alert("측정을 먼저 종료하세요.");
    return;
  }

  const name =
    el("memberName").value.trim();

  if (!name || name.length > 40) {
    alert("회원 이름 또는 번호를 확인하세요.");
    return;
  }

  const duplicate =
    database.members.some(
      member => member.name.trim() === name
    );

  if (duplicate) {
    alert("동일한 이름 또는 번호가 있습니다.");
    return;
  }

  const member = {
    id: createId(),
    name: name,
    createdAt: new Date().toISOString()
  };

  const next = {
    ...database,
    members: [...database.members, member]
  };

  if (!(await commitDatabase(next))) return;

  activeMemberId = member.id;

  el("memberName").value = "";

  resetMeasurement();
  clearAssessmentInputs();
  renderMembers();

  el("memberMessage").innerText =
    name + " 회원 등록 완료";
}

// 회원 목록 표시
function renderMembers() {

  const select = el("memberSelect");

  select.replaceChildren();

  const placeholder =
    document.createElement("option");

  placeholder.value = "";
  placeholder.textContent =
    "회원을 선택하세요.";

  select.appendChild(placeholder);

  database.members.forEach(member => {

    const option =
      document.createElement("option");

    option.value = member.id;
    option.textContent = member.name;

    select.appendChild(option);
  });

  select.value = activeMemberId;

  el("memberCount").innerText =
    database.members.length;

  el("recordCount").innerText =
    database.records.length;

  renderHistory();
}

// 평가 대상 회원 변경
function selectMember() {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    el("memberSelect").value = activeMemberId;
    return;
  }

  if (running) {

    el("memberSelect").value =
      activeMemberId;

    alert("측정을 먼저 종료하세요.");
    return;
  }

  activeMemberId =
    el("memberSelect").value;

  resetMeasurement();
  clearAssessmentInputs();

  el("memberMessage").innerText =
    activeMemberId
      ? "평가 대상 회원이 변경되었습니다."
      : "회원을 선택하세요.";

  el("saveMessage").innerText = "";

  renderHistory();
}

// 회원 삭제
async function deleteMember() {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    return;
  }

  if (running) {
    alert("측정을 먼저 종료하세요.");
    return;
  }

  if (!activeMemberId) {
    alert("삭제할 회원을 선택하세요.");
    return;
  }

  const member =
    database.members.find(
      m => m.id === activeMemberId
    );

  if (!member) return;

  const approved = confirm(
    member.name +
    " 회원과 모든 평가 기록을 삭제할까요?"
  );

  if (!approved) return;

  const next = {
    members: database.members.filter(
      m => m.id !== activeMemberId
    ),
    records: database.records.filter(
      r => r.memberId !== activeMemberId
    )
  };

  if (!(await commitDatabase(next))) return;

  activeMemberId = "";

  resetMeasurement();
  clearAssessmentInputs();
  renderMembers();

  el("memberMessage").innerText =
    "회원 삭제 완료";
}

// 현재 평가 결과 저장
async function saveAssessment() {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    return;
  }

  if (running) {
    alert("측정을 먼저 종료하세요.");
    return;
  }

  if (!database.members.some(
    m => m.id === activeMemberId
  )) {
    alert("평가 대상 회원을 선택하세요.");
    return;
  }

  const total = getNumber("total");
  const lt = getNumber("leftTime");
  const le = getNumber("leftError");

  const mode = el("mode").value;
  const stage = stages[selectedStage];

  if (!validInput(total, lt, le)) {
    alert("측정값을 확인하세요. " + SD_INPUT_HINT);
    return;
  }

  const la = accuracy(total, le);

  const record = {

    id: createId(),

    memberId: activeMemberId,

    date: new Date().toISOString(),

    level: stage.level,
    exercise: stage.name,

    mode: mode,
    total: total,
    layout: el("assessmentLayout").value || null,

    left: {
      time: lt,
      error: le,
      accuracy: la
    },

    right: null,

    timeAsymmetry: null,
    accuracyAsymmetry: null

  };

  if (mode === "single") {

    const rt = getNumber("rightTime");
    const re = getNumber("rightError");

    if (!validInput(total, rt, re)) {
      alert("오른발 측정값을 확인하세요. " + SD_INPUT_HINT);
      return;
    }

    const ra = accuracy(total, re);

    record.right = {
      time: rt,
      error: re,
      accuracy: ra
    };

    record.timeAsymmetry =
      asymmetry(lt, rt);

    record.accuracyAsymmetry =
      asymmetry(la, ra);
  }

  // 동일한 기록 중복 저장 방지
  const duplicate = database.records.some(r =>
    r.memberId === record.memberId &&
    r.level === record.level &&
    r.mode === record.mode &&
    r.total === record.total &&
    layoutId(r) === layoutId(record) &&
    JSON.stringify(r.left) ===
      JSON.stringify(record.left) &&
    JSON.stringify(r.right) ===
      JSON.stringify(record.right) &&
    Date.now() - Date.parse(r.date) < 10000
  );

  if (duplicate) {
    alert("동일한 기록이 방금 저장되었습니다.");
    return;
  }

  const next = {
    ...database,
    records: [...database.records, record]
  };

  if (!(await commitDatabase(next))) return;

  calculate();
  renderMembers();

  el("saveMessage").innerText =
    "평가 기록 저장 완료!";
}

// 개인별 기록 가져오기
function getMemberRecords() {

  return database.records
    .filter(
      record =>
        record.memberId === activeMemberId
    )
    .sort(
      (a, b) =>
        new Date(b.date) - new Date(a.date)
    );
}

// 안전한 텍스트 요소 생성
function addText(parent, tag, content, css) {

  const element =
    document.createElement(tag);

  element.textContent = content;

  if (css) element.className = css;

  parent.appendChild(element);

  return element;
}

// 개인별 평가 기록 표시
function renderHistory() {

  const history = el("historyList");

  history.replaceChildren();

  const records = getMemberRecords();

  if (!records.length) {

    history.innerText =
      "저장된 평가 기록이 없습니다.";

    renderComparison(records);
    return;
  }

  records.forEach(record => {

    const card =
      document.createElement("div");

    card.className = "history-card";

    const date = new Date(record.date)
      .toLocaleString("ko-KR");

    addText(card, "p", date, "record-date");

    addText(
      card,
      "h3",
      "Level " + record.level +
      ". " + record.exercise
    );

    addText(
      card,
      "p",
      "지정 착지: " + record.total + "회 · " + layoutLabel(record)
    );

    const label =
      record.mode === "single"
        ? "왼발"
        : "양발";

    addText(
      card,
      "p",
      label + ": " +
      record.left.time.toFixed(2) + "초 / " +
      percent(record.left.accuracy)
    );

    addText(
      card,
      "p",
      "실패: " + record.left.error + "회"
    );

    if (record.right) {

      addText(
        card,
        "p",
        "오른발: " +
        record.right.time.toFixed(2) +
        "초 / " +
        percent(record.right.accuracy)
      );

      addText(
        card,
        "p",
        "실패: " + record.right.error + "회"
      );

      addText(
        card,
        "p",
        "시간 비대칭률: " +
        percent(record.timeAsymmetry)
      );

      addText(
        card,
        "p",
        "정확도 비대칭률: " +
        percent(record.accuracyAsymmetry)
      );
    }

    const button =
      document.createElement("button");

    button.className = "delete-record";
    button.textContent = "기록 삭제";

    button.onclick = function() {
      deleteRecord(record.id);
    };

    card.appendChild(button);
    history.appendChild(card);
  });

  renderComparison(records);
}

// 개별 평가 기록 삭제
async function deleteRecord(id) {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    return;
  }

  if (running) {
    alert("측정을 먼저 종료하세요.");
    return;
  }

  if (!confirm("평가 기록을 삭제할까요?")) {
    return;
  }

  const next = {
    ...database,
    records: database.records.filter(
      record => record.id !== id
    )
  };

  if (!(await commitDatabase(next))) return;

  renderMembers();
}

// 비교 결과 표시
function compareValue(
  container,
  label,
  oldValue,
  newValue,
  unit
) {

  if (oldValue === null || newValue === null) {

    addText(
      container,
      "div",
      label + ": 비교 불가",
      "compare-row"
    );

    return;
  }

  const diff = newValue - oldValue;

  const sign = diff > 0 ? "+" : "";

  const diffUnit =
    unit === "%" ? "%p" : unit;

  addText(
    container,
    "div",
    label + ": " +
    oldValue.toFixed(2) + unit +
    " → " +
    newValue.toFixed(2) + unit +
    " (" + sign +
    diff.toFixed(2) + diffUnit + ")",
    "compare-row"
  );
}

// 이전 평가와 최신 평가 비교
function renderComparison(records) {

  const area = el("comparisonArea");

  area.replaceChildren();

  if (records.length < 2) {

    area.innerText =
      "비교하려면 평가 기록이 2건 이상 필요합니다.";

    return;
  }

  const latest = records[0];

  const previous = records
    .slice(1)
    .find(record =>
      sameRecordedCondition(record,latest)
    );

  if (!previous) {

    area.innerText =
      "동일한 운동 단계, 평가 유형, " +
      "착지 횟수 및 기록된 배치의 이전 기록이 없습니다.";

    return;
  }

  addText(
    area,
    "h3",
    "Level " + latest.level +
    ". " + latest.exercise
  );

  addText(
    area,
    "p",
    new Date(previous.date)
      .toLocaleString("ko-KR") +
    " → " +
    new Date(latest.date)
      .toLocaleString("ko-KR"),
    "small-text"
  );

  addText(area,"p","배치: "+layoutLabel(latest)+(layoutId(latest)?" · 기타 조건 동일 여부 확인":" · 실제 배치 일치 미확인"),"small-text");
  const label =
    latest.mode === "single"
      ? "왼발"
      : "양발";

  compareValue(
    area,
    label + " 수행시간",
    previous.left.time,
    latest.left.time,
    "초"
  );

  compareValue(
    area,
    label + " 정확도",
    previous.left.accuracy,
    latest.left.accuracy,
    "%"
  );

  if (latest.right && previous.right) {

    compareValue(
      area,
      "오른발 수행시간",
      previous.right.time,
      latest.right.time,
      "초"
    );

    compareValue(
      area,
      "오른발 정확도",
      previous.right.accuracy,
      latest.right.accuracy,
      "%"
    );

    compareValue(
      area,
      "시간 비대칭률",
      previous.timeAsymmetry,
      latest.timeAsymmetry,
      "%"
    );

    compareValue(
      area,
      "정확도 비대칭률",
      previous.accuracyAsymmetry,
      latest.accuracyAsymmetry,
      "%"
    );
  }
}

// 전체 데이터 JSON 파일로 내보내기
function exportData() {

  if (databaseBusy || running || privacyBusy || !databaseIsCurrent()) return;
  if (!confirm("평문 JSON에는 회원 이름, 내부 ID 및 평가 일시가 포함됩니다. 안전한 위치에 저장할까요?")) return;

  if (!storageReady) {
    alert("저장소 상태를 먼저 확인하세요.");
    return;
  }

  const backup = {

    version: 1,

    exportedAt: new Date().toISOString(),

    members: database.members,

    records: database.records

  };

  const json =
    JSON.stringify(backup, null, 2);

  const blob = new Blob(
    [json],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);

  const link =
    document.createElement("a");

  const date =
    new Date().toISOString().slice(0, 10);

  link.href = url;

  link.download =
    "STEP-DIAL_backup_" + date + ".json";

  document.body.appendChild(link);

  link.click();

  link.remove();

  setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );
}
