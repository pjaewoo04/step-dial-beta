// =================================
// STEP-DIAL 실시간 측정 시스템
// =================================

let running = false;
let finished = false;

let startTime = 0;
let elapsedTime = 0;
let timerId = null;

let failureCount = 0;
let measuredTotal = 0;
let measuredTarget = "left";

// 화면 요소 가져오기
function el(id) {
  return document.getElementById(id);
}

// 스톱워치 화면 갱신
function updateStopwatch() {

  const time = running
    ? performance.now() - startTime
    : elapsedTime;

  el("stopwatch").innerText =
    (time / 1000).toFixed(2);

  el("failureCount").innerText =
    failureCount;
}

// 버튼 활성화 및 비활성화
function updateControls() {

  el("startBtn").disabled = running;
  el("stopBtn").disabled = !running;

  el("measureTarget").disabled = running;
  el("total").disabled = running;
  el("assessmentLayout").disabled = running;
  // 측정 도중 다른 입력값으로 결과가 바뀌지 않도록 보호.
  ["memberSelect", "leftTime", "leftError", "rightTime", "rightError", "calculateBtn", "saveAssessmentBtn"].forEach(id => el(id).disabled = running);

  el("mode").disabled =
    running ||
    stages[selectedStage].mode !== "manual";

  document.querySelectorAll(".stage-card")
    .forEach(button => {
      button.disabled = running;
    });

  el("plusBtn").disabled =
    !(running || finished) ||
    failureCount >= measuredTotal;

  el("minusBtn").disabled =
    !(running || finished) ||
    failureCount === 0;
}

// 측정 시작
function startMeasurement() {

  if (databaseBusy) {
    alert("저장 작업이 진행 중입니다.");
    return;
  }

  if (running) return;

  const total = getNumber("total");

  if (!validLandingCount(total)) {
    alert("지정 착지 횟수는 1 이상의 안전 정수여야 합니다.");
    return;
  }

  const target = el("measureTarget").value;
  if ((el(target + "Time").value !== "" || el(target + "Error").value !== "") &&
      !confirm("선택한 측정 대상의 기존 입력값을 새 측정으로 교체할까요?")) return;

  resetMeasurement();

  measuredTotal = total;

  measuredTarget =
    el("measureTarget").value;

  // 측정 대상의 이전 기록 지우기
  el(measuredTarget + "Time").value = "";
  el(measuredTarget + "Error").value = "";

  el("result").innerText =
    "운동 측정 중입니다.";

  running = true;
  finished = false;

  startTime = performance.now();

  el("measureStatus").innerText =
    "● 측정 중";

  el("measureMessage").innerText =
    "착지 실패 시 +1 버튼을 누르세요.";

  timerId = setInterval(updateStopwatch, 20);

  updateStopwatch();
  updateControls();
}

// 측정 종료
function stopMeasurement() {

  if (!running) return;

  elapsedTime =
    performance.now() - startTime;

  running = false;

  clearInterval(timerId);
  timerId = null;

  if (!validAssessmentTime(elapsedTime / 1000)) {
    const tooShort = elapsedTime / 1000 < SD_MIN_TIME;
    resetMeasurement();

    el("measureMessage").innerText =
      tooShort ? "측정시간이 너무 짧습니다(최소 0.01초). 다시 측정하세요." : "측정시간이 허용 범위를 벗어났습니다(최대 86,400초). 다시 측정하세요.";

    return;
  }

  finished = true;

  el("measureStatus").innerText =
    "측정 완료";

  updateStopwatch();
  updateControls();

  applyMeasurement();
}

// 실패 횟수 변경
function changeFailure(amount) {

  if ((!running && !finished) || (amount !== 1 && amount !== -1)) return;

  failureCount = Math.max(
    0,
    Math.min(
      measuredTotal,
      failureCount + amount
    )
  );

  updateStopwatch();
  updateControls();

  // 종료 후 실패 횟수 수정도 자동 반영
  if (finished) {
    applyMeasurement();
  }
}

// 측정 결과 자동 입력
function applyMeasurement() {

  if (!finished) return;

  if (getNumber("total") !== measuredTotal) {
    el("measureMessage").innerText =
      "착지 횟수가 변경되었습니다. 다시 측정하세요.";
    return;
  }

  const seconds =
    (elapsedTime / 1000).toFixed(2);

  el(measuredTarget + "Time").value =
    seconds;

  el(measuredTarget + "Error").value =
    failureCount;

  const mode = el("mode").value;

  let targetName = "양발";

  if (mode === "single") {
    targetName =
      measuredTarget === "left"
      ? "왼발"
      : "오른발";
  }

  el("measureMessage").innerText =
    targetName + " 기록 반영 완료: " +
    seconds + "초 / 실패 " +
    failureCount + "회";

  el("result").innerText =
    "기록이 갱신되었습니다. 평가 결과를 산출하세요.";
}

// 측정 도구 초기화
function userResetMeasurement() {
  if (running && !confirm("현재 진행 중인 측정을 취소할까요? 이미 입력된 다른 기록은 유지됩니다.")) return;
  const wasRunning = running;
  resetMeasurement();
  if (wasRunning) el("result").innerText = "측정을 취소했습니다. 입력값을 확인하세요.";
  el("measureMessage").innerText = "측정 도구를 초기화했습니다. 이미 반영된 평가 입력값은 유지됩니다.";
}

function resetMeasurement() {

  clearInterval(timerId);
  timerId = null;

  running = false;
  finished = false;

  elapsedTime = 0;
  startTime = 0;

  failureCount = 0;
  measuredTotal = 0;

  el("measureStatus").innerText =
    "측정 대기";

  el("measureMessage").innerText =
    "시작 버튼을 눌러 측정하세요.";

  updateStopwatch();
  updateControls();
}

// 기존 평가 입력창 초기화
function clearAssessmentInputs() {

  [
    "leftTime",
    "leftError",
    "rightTime",
    "rightError"
  ].forEach(id => {
    el(id).value = "";
  });

  el("result").innerText =
    "측정값을 입력하세요.";
}

// 운동 유형별 측정 대상 설정
function configureMeasurement() {

  resetMeasurement();

  const single =
    el("mode").value === "single";

  const target = el("measureTarget");

  if (single) {

    target.innerHTML = `
      <option value="left">왼발 (L)</option>
      <option value="right">오른발 (R)</option>
    `;

  } else {

    target.innerHTML = `
      <option value="left">양발</option>
    `;

  }

  clearAssessmentInputs();
}
