
// =================================
// STEP-DIAL v0.8 분석 엔진
// =================================

function aiCard(parent, title, items) {

  const card = document.createElement("div");

  card.className = "ai-card";

  addText(card, "h3", title);

  items.forEach(item => {
    addText(card, "p", item);
  });

  parent.appendChild(card);
}

// 자동 분석 실행
function runAIAnalysis() {
  el("externalReview").checked=false;

  const result = el("aiResult");
  const program = el("aiProgram");

  result.replaceChildren();
  el("aiEvidence").replaceChildren();
  syncAIContext();
  program.replaceChildren();

  el("aiPrompt").value = "";
  el("aiMessage").textContent = "";

  if (!storageReady || !databaseIsCurrent()) { result.textContent = "저장소 상태를 확인하고 새로고침하세요."; return; }
  if (running) {
    result.textContent = "측정을 먼저 종료하세요.";
    return;
  }

  const records = getAnalyticsRecords();

  if (!records.length) {

    result.textContent =
      "분석할 평가 기록이 없습니다.";

    return;
  }

  if (legacyRecordCount(records)) { result.textContent = SD_LEGACY_WARNING + " 해당 평가 조건의 AI 분석 및 외부 요청문 생성을 보류합니다."; return; }

  const accTarget =
    getNumber("accuracyTarget");

  const asymTarget =
    Number(el("asymmetryTarget").value);

  if (
    !Number.isFinite(accTarget) ||
    accTarget <= 0 ||
    accTarget > 100 || !Number.isFinite(asymTarget) || asymTarget < 0 || asymTarget > 100
  ) {

    result.textContent =
      "정확도 및 비대칭률 목표를 확인하세요.";

    return;
  }

  const latest = records[records.length - 1];

  const previous = records.length > 1
    ? records[records.length - 2]
    : null;

  const single = latest.mode === "single";

  const findings = [];
  const priorities = [];

  // 1. 기본 정확도 분석

  const leftAcc = latest.left.accuracy;

  const rightAcc = single
    ? latest.right.accuracy
    : null;

  const minimumAccuracy = single
    ? Math.min(leftAcc, rightAcc)
    : leftAcc;

  findings.push(
    (single ? "왼발" : "양발") +
    " 정확도: " + percent(leftAcc)
  );

  if (single) {

    findings.push(
      "오른발 정확도: " + percent(rightAcc)
    );
  }

  if (minimumAccuracy < accTarget) {

    priorities.push(
      "착지 정확도 개선을 우선합니다."
    );

  }

  // 2. 좌우 수행능력 분석

  let asymExceeded = false;
  let asymUnavailable = false;

  if (single) {

    if (leftAcc < rightAcc) {

      findings.push(
        "왼발의 착지 정확도가 상대적으로 낮습니다."
      );

    } else if (rightAcc < leftAcc) {

      findings.push(
        "오른발의 착지 정확도가 상대적으로 낮습니다."
      );

    } else {

      findings.push(
        "좌우 착지 정확도가 동일합니다."
      );
    }

    if (latest.left.time !== latest.right.time) {

      const slower =
        latest.left.time > latest.right.time
          ? "왼발"
          : "오른발";

      findings.push(
        slower +
        "의 수행시간이 상대적으로 길게 측정되었습니다."
      );
    }

    const asymmetries = [
      ["시간", latest.timeAsymmetry],
      ["정확도", latest.accuracyAsymmetry]
    ];

    asymmetries.forEach(([label, value]) => {

      if (!Number.isFinite(value)) {

        asymUnavailable = true;

        findings.push(
          label + " 비대칭률: 산출 불가"
        );

        return;
      }

      findings.push(
        label + " 비대칭률: " +
        percent(value) +
        " / 잠정 목표 " + asymTarget + "%"
      );

      if (value > asymTarget) {

        asymExceeded = true;

        priorities.push(
          label +
          " 비대칭률의 변화 및 수행 전략을 관찰합니다."
        );
      }
    });

  }

  // 3. 이전 평가 대비 변화

  if (previous) {

    const sides = single
      ? ["left", "right"]
      : ["left"];

    sides.forEach(side => {

      const old = previous[side];
      const current = latest[side];

      const label = single
        ? side === "left" ? "왼발" : "오른발"
        : "양발";

      const accDiff =
        current.accuracy - old.accuracy;

      const timeDiff =
        current.time - old.time;

      findings.push(
        label + " 이전 평가 대비: " +
        "정확도 " + accDiff.toFixed(2) +
        "%p / 시간 " +
        timeDiff.toFixed(2) + "초"
      );

      if (timeDiff < 0 && accDiff < 0) {

        priorities.push(
          label +
          ": 속도는 향상되었지만 정확도가 " +
          "감소했습니다. 속도와 정확도를 " +
          "함께 확인하세요."
        );
      }

      if (timeDiff < 0 && accDiff > 0) {

        findings.push(
          label +
          ": 정확도와 수행 속도가 함께 개선되었습니다."
        );
      }
    });

  } else {

    findings.push(
      "이전 동일 조건의 평가 기록이 없습니다."
    );
  }

  const observations=performanceObservations(latest,previous);
  findings.push(...observations.findings);
  priorities.push(...observations.alerts);
  const reassess=reassessmentCompare(previous,latest);
  findings.push("재평가 관찰 (직전 기준): "+reassess.label);
  priorities.push(...reassess.notes);
  priorities.push(REASSESS_LIMIT);

  // 4. 잠정 목표 확인

  if (
    minimumAccuracy >= accTarget &&
    !asymExceeded &&
    !asymUnavailable
  ) {

    priorities.push(
      "측정 가능한 지표가 잠정 목표 이내입니다."
    );

  }

  if (asymUnavailable) {

    priorities.push(
      "산출 불가 지표가 있어 목표 달성 여부를 " +
      "확정할 수 없습니다."
    );
  }

  priorities.push(
    "난이도 증가는 지도자가 수행 자세와 " +
    "운동 준비 상태를 확인한 후 결정하세요."
  );

  // 5. 분석 결과 화면 표시 (수치 근거 카드; 규칙 자체는 유지)
  const evidence=el("aiEvidence");
  const card=addText(evidence,"div","","ai-evidence");
  addText(card,"h3","최신 평가 근거");
  addText(card,"p","동일 조건 "+records.length+"건 · "+(previous?"직전 평가와 비교":"비교 기록 부족"),"small-text");
  const grid=addText(card,"div","","analytics-metrics");
  createMetric(grid,single?"평균 정확도":"정확도",percent(meanAccuracy(latest)));
  createMetric(grid,single?"평균 수행시간":"수행시간",meanTime(latest).toFixed(2)+"초");
  if(single){createMetric(grid,"시간 비대칭률",percent(latest.timeAsymmetry));createMetric(grid,"정확도 비대칭률",percent(latest.accuracyAsymmetry));}
  addText(card,"p","정확도 목표는 "+(single?"좌우 각각":"양발")+" "+accTarget+"% 이상 · "+(minimumAccuracy>=accTarget?"충족":"미충족"),"small-text");
  if(single) addText(card,"p","비대칭률 잠정 목표: "+(asymUnavailable?"산출 불가 지표 있음":asymExceeded?"미충족":"충족"),"small-text");


  aiCard(
    result,
    "Level " + latest.level +
    ". " + latest.exercise,
    findings
  );

  aiCard(
    result,
    "우선 개선 방향",
    priorities
  );

  // 6. 안전 확인 후 훈련 예시 표시

  const settings = readTrainingSettings();
  const recommendation = makeTrainingPlan(latest, previous, accTarget, asymTarget, settings);
  renderTrainingPlan(program, recommendation);
  const ready = recommendation.allowed;

  // 7. 생성형 AI 전달용 요청문 생성

  buildAIPrompt(
    records,
    accTarget,
    asymTarget,
    findings,
    priorities,
    ready,
    recommendation
  );
}

// =================================
// ChatGPT 분석 요청문 생성
// =================================

function buildAIPrompt(
  records,
  accTarget,
  asymTarget,
  findings,
  priorities,
  ready,
  recommendation
) {

  // 개인정보를 제외한 최근 10회 평가

  const anonymousRecords = records
    .slice(-10)
    .map((r, i) => ({

      session: i + 1,

      level: r.level,

      mode: r.mode,

      total: r.total,
      layout: layoutLabel(r),

      left: {
        time: r.left.time,
        error: r.left.error,
        accuracy: r.left.accuracy
      },

      right: r.right
        ? {
            time: r.right.time,
            error: r.right.error,
            accuracy: r.right.accuracy
          }
        : null,

      timeAsymmetry: r.timeAsymmetry,

      accuracyAsymmetry: r.accuracyAsymmetry

    }));

  const prompt = [
    "너는 운동과학 기반 운동 수행능력 분석을 지원하는 전문가야.",

    "아래 STEP-DIAL 평가 데이터를 분석해 줘.",

    "정확도 = (지정 착지 횟수 - 실패 횟수) / 지정 착지 횟수 × 100",

    "비대칭률 = |R-L| / max(R,L) × 100",

    "정확도 잠정 목표: " + accTarget + "%",

    "비대칭률 잠정 목표: " + asymTarget + "%",

    "운동 준비 상태 확인: " +
    (ready ? "지도자 확인" : "미확인"),

    "위 목표는 검증된 임상 기준이 아니야. 배치 미기록은 동일 규격이 확인되지 않았고, 경로 등 나머지 조건도 지도자가 확인해야 해. 측정오차가 확립되지 않았으므로 변화는 관찰값으로만 해석해.",

    "평가 데이터:",

    JSON.stringify(anonymousRecords, null, 2),

    "규칙 기반 분석 결과:",

    findings.join("\n"),

    "우선 개선 방향:",

    priorities.join("\n"),

    "기기 내 보완 운동 검토:",
    trainingPromptSummary(recommendation),
    "다음 항목으로 답변해 줘.",

    "1. 측정 결과 요약",

    "2. 좌우 수행 차이",

    "3. 속도와 정확도의 변화",

    "4. 추가로 확인해야 할 정보",

    "5. 안전을 고려한 운동 프로그램 예시",

    "6. 재평가 방법",

    "7. 분석의 한계",

    "측정하지 않은 근력, 관절 기능, 질환, " +
    "부상 위험을 단정하지 마.",

    "운동 준비 상태가 미확인이면 " +
    "구체적인 운동 처방보다 추가 확인을 우선해.",

    "운동 추천은 지도자 검토용으로 작성해."

  ].join("\n\n");

  el("aiPrompt").value = prompt;
}

// AI 요청문 복사

async function copyAIPrompt() {

  if (running || databaseBusy || privacyBusy || !el("externalReview").checked) { alert("외부 분석 전 요청문 검토 및 가상 데이터 사용 확인이 필요합니다."); return; }
  if (!storageReady || !databaseIsCurrent()) return;
  const prompt = el("aiPrompt").value;

  if (!prompt) {

    alert("평가 기록을 먼저 분석하세요.");

    return;
  }

  try {

    await navigator.clipboard.writeText(prompt);

    el("aiMessage").textContent =
      "복사 완료! ChatGPT에 붙여 넣으세요.";

  } catch (error) {

    el("aiPrompt").focus();
    el("aiPrompt").select();

    el("aiMessage").textContent =
      "자동 복사가 지원되지 않습니다. " +
      "선택된 요청문을 직접 복사하세요.";
  }
}

// 이전 분석 결과 초기화

function syncAIContext() {
  const source=el("analyticsFilter"), dest=el("aiCondition");
  dest.replaceChildren(...Array.from(source.options,o=>o.cloneNode(true)));
  dest.value=source.value;
  dest.disabled=source.disabled;
  const records=getAnalyticsRecords();
  el("aiScope").textContent=records.length?"동일 조건 "+records.length+"건 · "+(records.length>1?"직전 평가와 비교":"비교 기록 부족")+" · 요청문 최근 최대 10건":"분석할 기록 없음";
  el("aiGoalContext").textContent="비대칭률 잠정 목표 "+el("asymmetryTarget").value+"% 이내 (한 발 평가에 적용)";
}
function clearAIAnalysis() {
  el("externalReview").checked=false;
  syncAIContext();
  el("aiEvidence").replaceChildren();

  el("aiResult").textContent =
    "평가 조건을 확인한 후 자동 분석을 실행하세요.";

  el("aiProgram").replaceChildren();

  el("aiPrompt").value = "";

  el("aiMessage").textContent = "";

  resetTrainingSettings();
}

// 기존 분석 대시보드와 연결

const previousAIHistory = renderHistory;

renderHistory = function() {

  previousAIHistory();

  clearAIAnalysis();
};

el("analyticsFilter").addEventListener(
  "change",
  clearAIAnalysis
);

el("asymmetryTarget").addEventListener(
  "change",
  clearAIAnalysis
);

el("accuracyTarget").addEventListener(
  "input",
  clearAIAnalysis
);

for(const id of TRAINING_INPUTS) el(id).addEventListener("change",()=>{
  el("externalReview").checked=false;
  el("aiProgram").replaceChildren();
  el("aiPrompt").value="";
  el("aiMessage").textContent="";
  if((id==="trainingReady"&&!el(id).checked)||id==="trainingProfile"||id==="trainingFinding") el("trainingImpact").checked=false;
});

clearAIAnalysis();

el("aiCondition").addEventListener("change",function(){
  el("analyticsFilter").value=this.value;
  el("analyticsFilter").dispatchEvent(new Event("change"));
});
