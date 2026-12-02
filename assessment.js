// STEP-DIAL 운동 데이터
const stages = [
  {
    level: 1,
    name: "양발 점프",
    mode: "double"
  },
  {
    level: 2,
    name: "양발 즉시 재도약",
    mode: "double"
  },
  {
    level: 3,
    name: "스킵·스플릿",
    mode: "manual"
  },
  {
    level: 4,
    name: "연속 재도약",
    mode: "manual"
  },
  {
    level: 5,
    name: "한 발 점프",
    mode: "single"
  },
  {
    level: 6,
    name: "한 발 즉시 재도약",
    mode: "single"
  }
];

let selectedStage = 0;

    // 입력값 가져오기
    function getNumber(id) {
      const value = document.getElementById(id).value;
      return value === "" ? NaN : Number(value);
    }

    // 평가 유형 변경
   
function changeMode() {

  const single =
    document.getElementById("mode").value === "single";

  document.getElementById("rightPanel").hidden =
    !single;

  document.getElementById("leftTitle").innerText =
    single ? "왼발 (L)" : "양발";

  document.getElementById("result").innerText =
    "측정값을 입력하세요.";

  // 실시간 측정 도구와 연결
  configureMeasurement();
}

    // 착지 정확도 계산
    function accuracy(total, error) {
      return ((total - error) / total) * 100;
    }

    // 좌우 비대칭률 계산
    function asymmetry(left, right) {
      const max = Math.max(left, right);

      if (max === 0) {
        return null;
      }

      return Math.abs(right - left) / max * 100;
    }

    // 백분율 표시
    function percent(value) {
      return value === null
        ? "산출 불가"
        : value.toFixed(2) + "%";
    }

    // 대칭률 계산
    function symmetry(value) {
      return value === null ? null : 100 - value;
    }

    // 입력값 검증
    function validInput(total, time, error) {
      return Number.isInteger(total) &&
        total > 0 &&
        Number.isFinite(time) &&
        time > 0 &&
        Number.isInteger(error) &&
        error >= 0 &&
        error <= total;
    }

    // 평가 결과 산출
    function calculate() {

      const mode = document.getElementById("mode").value;
      const total = getNumber("total");

      const lt = getNumber("leftTime");
      const le = getNumber("leftError");

      const result = document.getElementById("result");

      if (!validInput(total, lt, le)) {
        result.innerText = "입력값을 확인하세요.";
        return;
      }

      const la = accuracy(total, le);
const stage = stages[selectedStage];

const stageLabel =
  "Level " + stage.level + ". " + stage.name;
      // 양발 평가
      if (mode === "double") {

        result.innerHTML = `
  <h3>${stageLabel}</h3>
  수행시간: ${lt.toFixed(2)}초<br>
          성공 횟수: ${total - le}회<br>
          실패 횟수: ${le}회<br>
          착지 정확도: <strong>${percent(la)}</strong>
        `;

        return;
      }

      // 한 발 평가
      const rt = getNumber("rightTime");
      const re = getNumber("rightError");

      if (!validInput(total, rt, re)) {
        result.innerText = "오른발 입력값을 확인하세요.";
        return;
      }

      const ra = accuracy(total, re);

      const timeAsym = asymmetry(lt, rt);
      const accAsym = asymmetry(la, ra);

      result.innerHTML = `
  <h3>${stageLabel}</h3>
  <strong>왼발 평가</strong><br>
        수행시간: ${lt.toFixed(2)}초<br>
        성공 횟수: ${total - le}회<br>
        정확도: ${percent(la)}<br>

        <hr>

        <strong>오른발 평가</strong><br>
        수행시간: ${rt.toFixed(2)}초<br>
        성공 횟수: ${total - re}회<br>
        정확도: ${percent(ra)}<br>

        <hr>

        <strong>좌우 비대칭 분석</strong><br>
        시간 비대칭률: ${percent(timeAsym)}<br>
        시간 대칭률: ${percent(symmetry(timeAsym))}<br>
        정확도 비대칭률: ${percent(accAsym)}<br>
        정확도 대칭률: ${percent(symmetry(accAsym))}
      `;
    }

// 운동 선택 버튼 생성
function renderStages() {

  const grid = document.getElementById("stageGrid");

  grid.innerHTML = "";

  stages.forEach((stage, index) => {

    const button = document.createElement("button");

    button.className = "stage-card";

    if (index === selectedStage) {
      button.classList.add("active");
    }

    button.innerHTML = `
      <span class="stage-level">
        LEVEL ${stage.level}
      </span>
      ${stage.name}
    `;

    button.onclick = function() {
      selectStage(index);
    };

    grid.appendChild(button);

  });
}

// 운동 선택 및 평가 유형 변경
function selectStage(index) {

  selectedStage = index;

  const stage = stages[index];

  document.getElementById("stageName").innerText =
    "Level " + stage.level + ". " + stage.name;

  const mode = document.getElementById("mode");

  if (stage.mode === "manual") {

    mode.disabled = false;
    mode.value = "double";

  } else {

    mode.value = stage.mode;
    mode.disabled = true;

  }

  changeMode();
  renderStages();
}
