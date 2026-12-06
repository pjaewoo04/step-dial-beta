// =================================
// STEP-DIAL SVG 그래프 엔진
// =================================

function svgElement(tag, attributes, text) {

  const node = document.createElementNS(
    "http://www.w3.org/2000/svg",
    tag
  );

  Object.entries(attributes).forEach(
    ([key, value]) => {
      node.setAttribute(key, value);
    }
  );

  if (text !== undefined) {
    node.textContent = text;
  }

  return node;
}

// 그래프 생성 함수
function drawAnalyticsChart(
  parent,
  title,
  records,
  series,
  unit,
  maximum,
  target = null,
  kind = ""
) {

  const card = document.createElement("div");
  card.className = "analytics-chart";
  card.dataset.chartKind = kind;

  addText(card, "h3", title);

  const width = 360;
  const height = 230;

  const left = 45;
  const right = 340;
  const top = 25;
  const bottom = 190;

  const svg = svgElement("svg", {
    viewBox: "0 0 360 230",
    role: "img",
    "aria-label": title
  });

  function x(index) {

    if (records.length === 1) {
      return (left + right) / 2;
    }

    return left +
      index / (records.length - 1) *
      (right - left);
  }

  function y(value) {

    return bottom -
      value / maximum * (bottom - top);
  }

  // 가로 눈금 및 Y축 숫자
  for (let i = 0; i <= 4; i++) {

    const value = maximum * (i / 4);

    svg.appendChild(svgElement("line", {
      x1: left,
      x2: right,
      y1: y(value),
      y2: y(value),
      stroke: "#405660",
      "stroke-width": 1
    }));

    svg.appendChild(svgElement("text", {
      x: left - 7,
      y: y(value) + 4,
      fill: "#b0c2cb",
      "font-size": 10,
      "text-anchor": "end"
    }, Number(value.toFixed(1)) + unit));
  }

  // 잠정 목표 점선
  if (target !== null) {

    svg.appendChild(svgElement("line", {
      x1: left,
      x2: right,
      y1: y(target),
      y2: y(target),
      stroke: "#e9b85d",
      "stroke-dasharray": "5 4",
      "stroke-width": 1.5
    }));

    svg.appendChild(svgElement("text", {
      x: right,
      y: y(target) - 6,
      fill: "#e9b85d",
      "font-size": 10,
      "text-anchor": "end"
    }, "목표 " + target + "%"));
  }

  // 데이터 선 및 점
  series.forEach(item => {

    let path = "";
    let connected = false;

    records.forEach((record, index) => {

      const value = item.get(record);

      // 산출 불가인 기록은 선을 연결하지 않음
      if (!Number.isFinite(value)) {
        connected = false;
        return;
      }

      path +=
        (connected ? " L " : " M ") +
        x(index) + " " + y(value);

      connected = true;
    });

    svg.appendChild(svgElement("path", {
      d: path,
      fill: "none",
      stroke: item.color,
      "stroke-width": 2.5,
      "stroke-linejoin": "round",
      "stroke-dasharray": item.dash || "none"
    }));

    // 각 기록의 데이터 점
    records.forEach((record, index) => {

      const value = item.get(record);

      if (!Number.isFinite(value)) return;

      const point = svgElement("circle", {
        cx: x(index),
        cy: y(value),
        r: 3.5,
        fill: item.color
      });

      point.appendChild(svgElement(
        "title",
        {},
        (index + 1) + "차 / " +
        new Date(record.date)
          .toLocaleString("ko-KR") +
        " / " + item.name + ": " +
        value.toFixed(2) + unit
      ));

      svg.appendChild(point);
    });
  });

  // X축 회차 표시
  const step = Math.max(
    1,
    Math.ceil((records.length - 1) / 5)
  );

  records.forEach((record, index) => {

    if (
      index !== 0 &&
      index !== records.length - 1 &&
      (
        index % step !== 0 ||
        records.length - 1 - index < step
      )
    ) return;

    svg.appendChild(svgElement("text", {
      x: x(index),
      y: 210,
      fill: "#b0c2cb",
      "font-size": 11,
      "text-anchor": "middle"
    }, (index + 1) + "차"));
  });

  card.appendChild(svg);

  // 그래프 범례
  series.forEach(item => {

    const legend = addText(
      card,
      "div",
      "● " + item.name,
      "chart-legend"
    );

    legend.style.color = item.color;
    if (item.dash) legend.textContent = "┄ " + item.name;
  });

  const details = document.createElement("details");
  details.className = "chart-data";
  addText(details, "summary", "회차별 정확한 수치 보기 ("+records.length+"건)");
  records.forEach((record,index)=>{
    const row=addText(details,"div","","chart-data-row");
    addText(row,"strong",(index+1)+"차 · "+new Date(record.date).toLocaleString("ko-KR"));
    series.forEach(item=>{
      const v=item.get(record);
      addText(row,"span",item.name+": "+(Number.isFinite(v)?v.toFixed(2)+unit:"산출 불가"));
    });
  });
  card.appendChild(details);
  parent.appendChild(card);
}




// =================================
// STEP-DIAL 분석 데이터 관리
// =================================

let analyticsMemberId = "";

// 동일한 평가 조건 식별
function analyticsKey(record) {

  return JSON.stringify([
    record.level,
    record.mode,
    record.total,
    ...(layoutId(record)?[layoutId(record)]:[])
  ]);
}

// 평가 조건 선택 목록 생성
function updateAnalyticsFilter() {

  const filter = el("analyticsFilter");

  const previous =
    analyticsMemberId === activeMemberId
      ? filter.value
      : "";

  analyticsMemberId = activeMemberId;

  const records = getMemberRecords();

  const groups = new Map();

  records.forEach(record => {

    const key = analyticsKey(record);

    if (!groups.has(key)) {
      groups.set(key, record);
    }
  });

  filter.replaceChildren();

  groups.forEach((record, key) => {

    const option =
      document.createElement("option");

    option.value = key;

    const mode =
      record.mode === "single"
        ? "한 발"
        : "양발";

    option.textContent = "Lv." + record.level + " · " + mode + " · " + record.total + "회" + (record.mode === "single" ? "/측" : "") + " · " + (layoutId(record)==="s42_v1"?"S42":layoutId(record)==="a4_v1"?"A4":"배치 미기록");

    filter.appendChild(option);
  });

  if (groups.size === 0) {

    const option =
      document.createElement("option");

    option.textContent =
      "저장된 평가 기록 없음";

    option.value = "";

    filter.appendChild(option);
  }

  filter.disabled = groups.size === 0;

  if (groups.has(previous)) {
    filter.value = previous;
  }

  renderAnalytics();
}

// 분석할 기록을 시간순으로 정렬
function getAnalyticsRecords() {

  const key = el("analyticsFilter").value;

  return getMemberRecords()
    .filter(record =>
      analyticsKey(record) === key
    )
    .sort((a, b) =>
      new Date(a.date) - new Date(b.date)
    );
}

// 양발 또는 좌우 평균 정확도
function meanAccuracy(record) {

  if (record.right) {

    return (
      record.left.accuracy +
      record.right.accuracy
    ) / 2;
  }

  return record.left.accuracy;
}

// 대시보드 수치 카드 생성
function createMetric(parent, label, value) {

  const box = document.createElement("div");

  box.className = "analytics-metric";

  addText(box, "span", label);
  addText(box, "strong", value);

  parent.appendChild(box);
}

// 변화량 표시
function addAnalyticsChange(
  parent,
  label,
  first,
  latest,
  unit
) {

  const row = addText(parent,"div","","analytics-change change-card");
  addText(row,"strong",label);
  if (!Number.isFinite(first) || !Number.isFinite(latest)) {
    addText(row,"span","비교 불가","small-text");
    return;
  }
  const diff = latest - first;
  const diffUnit = unit === "%" ? "%p" : unit;
  addText(row,"span",first.toFixed(2)+unit+" → "+latest.toFixed(2)+unit,"change-values");
  const d=addText(row,"span",(diff>0?"↑ +":diff<0?"↓ ":"— ")+diff.toFixed(2)+diffUnit,"change-delta");
  // 수치의 방향만 표시하며 임상적 판단은 하지 않는다.
  d.dataset.direction=diff>0?"up":diff<0?"down":"flat";
}




// =================================
// STEP-DIAL 분석 대시보드 실행
// =================================

function renderAnalytics() {

  const summary = el("analyticsSummary");
  const charts = el("analyticsCharts");
  const changes = el("analyticsChanges");

  summary.replaceChildren();
  charts.replaceChildren();
  changes.replaceChildren();

  const records = getAnalyticsRecords();
  renderSciencePanel(records);
  renderReassessment(records);
  const context = el("analysisContext");
  const chartFilter = el("chartFilter");
  const baseline = el("comparisonBaseline");
  const hasSingle = records.length && records[0].mode === "single";
  chartFilter.querySelector('[value="asymmetry"]').disabled = !hasSingle;
  if (!hasSingle && chartFilter.value === "asymmetry") chartFilter.value = "all";
  chartFilter.disabled = !records.length;
  baseline.disabled = records.length < 2;
  const detailWasOpen = !!context.querySelector('details[open]');
  const oldCondition = context.dataset.condition;
  const condition = activeMemberId + "|" + el("analyticsFilter").value;
  context.dataset.condition = condition;
  context.replaceChildren();
  if(records.length){
    const r=records.at(-1);
    addText(context,"strong",el("memberSelect").selectedOptions[0]?.textContent || "회원","analysis-member-name");
    addText(context,"p","Level "+r.level+" · "+r.exercise,"analysis-stage-name");
    addText(context,"p",(r.mode==="single"?r.total+"회/측":r.total+"회")+" · "+(layoutId(r)==="s42_v1"?"S42":layoutId(r)==="a4_v1"?"A4":"배치 미기록")+" · 기록 "+records.length+"건","analysis-brief");
    const details=addText(context,"details", "", "analysis-details");details.open=detailWasOpen&&oldCondition===condition;
    addText(details,"summary","평가 조건 상세 보기");
    if (legacyRecordCount(records)) addText(context,"p",SD_LEGACY_WARNING,"small-text");
    addText(details,"p","평가 유형: "+(r.mode==="single"?"한 발":"양발"));
    addText(details,"p","배치: "+layoutLabel(r));
    addText(details,"p","평가 기간: "+new Date(records[0].date).toLocaleDateString("ko-KR")+" ~ "+new Date(r.date).toLocaleDateString("ko-KR"));
  }else context.textContent="비교할 동일 조건 기록이 없습니다.";
  if (!records.length) {

    addText(
      summary,
      "div",
      "회원 및 평가 기록을 먼저 등록하세요.",
      "analytics-empty"
    );

    return;
  }

  const first = baseline.value === "previous" && records.length > 1 ? records[records.length-2] : records[0];

  const latest =
    records[records.length - 1];

  const single = latest.mode === "single";

  const target =
    Number(el("asymmetryTarget").value);

  const leftColor = "#65d6ae";
  const rightColor = "#75adff";

  // 1. 요약 대시보드
  const metrics =
    document.createElement("div");

  metrics.className = "analytics-metrics";

  createMetric(
    metrics,
    "평가 횟수",
    records.length + "회"
  );

  createMetric(
    metrics,
    single ? "최근 평균 정확도" : "최근 정확도",
    percent(meanAccuracy(latest))
  );

  if (single) {

    createMetric(
      metrics,
      "시간 비대칭률",
      percent(latest.timeAsymmetry)
    );

    createMetric(
      metrics,
      "정확도 비대칭률",
      percent(latest.accuracyAsymmetry)
    );

  } else {

    createMetric(
      metrics,
      "최근 수행시간",
      latest.left.time.toFixed(2) + "초"
    );

    createMetric(
      metrics,
      "최근 실패 횟수",
      latest.left.error + "회"
    );
  }

  if(single) createMetric(metrics,"최근 평균 수행시간",meanTime(latest).toFixed(2)+"초");
  summary.appendChild(metrics);

  // 2. 착지 정확도 그래프
  const accuracySeries = [{
    name: single ? "왼발" : "양발",
    color: leftColor,
    get: r => r.left.accuracy
  }];

  if (single) {

    accuracySeries.push({
      name: "오른발",
      color: rightColor,
      dash: "6 4",
      get: r => r.right.accuracy
    });
  }

  drawAnalyticsChart(
    charts,
    "착지 정확도 변화",
    records,
    accuracySeries,
    "%",
    100,
    null,
    "accuracy"
  );

  // 3. 수행시간 그래프
  const timeSeries = [{
    name: single ? "왼발" : "양발",
    color: leftColor,
    get: r => r.left.time
  }];

  if (single) {

    timeSeries.push({
      name: "오른발",
      color: rightColor,
      dash: "6 4",
      get: r => r.right.time
    });
  }

  const timeValues = records.flatMap(r =>
    r.right
      ? [r.left.time, r.right.time]
      : [r.left.time]
  );

  const timeMax = Math.max(
    1,
    Math.ceil(timeValues.reduce((max, value) => Math.max(max, value), 1))
  );

  drawAnalyticsChart(
    charts,
    "수행시간 변화",
    records,
    timeSeries,
    "s",
    timeMax,
    null,
    "time"
  );

  // 4. 좌우 비대칭률 분석
  if (single) {

    const asymValues = records
      .flatMap(r => [
        r.timeAsymmetry,
        r.accuracyAsymmetry
      ])
      .filter(Number.isFinite);

    const asymMax = Math.min(
      100,
      Math.max(
        10,
        Math.ceil(
          asymValues.reduce((max,value)=>Math.max(max,value),target) / 10
        ) * 10
      )
    );

    drawAnalyticsChart(
      charts,
      "좌우 비대칭률 변화",
      records,
      [
        {
          name: "시간 비대칭률",
          color: leftColor,
          get: r => r.timeAsymmetry
        },
        {
          name: "정확도 비대칭률",
          color: rightColor,
          dash: "6 4",
          get: r => r.accuracyAsymmetry
        }
      ],
      "%",
      asymMax,
      target,
      "asymmetry"
    );

    // 잠정 목표 달성 여부
    const goal =
      document.createElement("div");

    goal.className = "analytics-goal";
    goal.dataset.chartKind = "asymmetry";

    addText(
      goal,
      "h3",
      "잠정 목표: " + target + "% 이내"
    );

    [
      ["시간", latest.timeAsymmetry],
      ["정확도", latest.accuracyAsymmetry]
    ].forEach(([label, value]) => {

      const status =
        !Number.isFinite(value)
          ? "산출 불가"
          : value <= target
            ? "목표 달성"
            : "목표 미달성";

      addText(
        goal,
        "div",
        label + " 비대칭률: " +
        percent(value) +
        " / " + status
      );
    });

    charts.appendChild(goal);
  }

  [...charts.children].forEach(card=>{card.hidden=chartFilter.value!=="all"&&card.dataset.chartKind!==chartFilter.value;});
  // 5. 선택한 기준 대비 최신 평가 변화
  addText(
    changes,
    "h3",
    baseline.value === "previous" ? "직전 평가 대비 변화" : "최초 평가 대비 변화"
  );

  if (records.length < 2) {

    addText(
      changes,
      "p",
      "동일 조건의 평가 기록이 2건 이상 필요합니다.",
      "small-text"
    );

    return;
  }

  addText(changes,"p",new Date(first.date).toLocaleString("ko-KR")+" → "+new Date(latest.date).toLocaleString("ko-KR"),"small-text");
  const label = single ? "왼발" : "양발";

  addAnalyticsChange(
    changes,
    label + " 정확도",
    first.left.accuracy,
    latest.left.accuracy,
    "%"
  );

  addAnalyticsChange(
    changes,
    label + " 수행시간",
    first.left.time,
    latest.left.time,
    "초"
  );

  if (single) {

    addAnalyticsChange(
      changes,
      "오른발 정확도",
      first.right.accuracy,
      latest.right.accuracy,
      "%"
    );

    addAnalyticsChange(
      changes,
      "오른발 수행시간",
      first.right.time,
      latest.right.time,
      "초"
    );

    addAnalyticsChange(changes,"평균 수행시간",meanTime(first),meanTime(latest),"초");
    addAnalyticsChange(
      changes,
      "평균 정확도",
      meanAccuracy(first),
      meanAccuracy(latest),
      "%"
    );

    addAnalyticsChange(
      changes,
      "시간 비대칭률",
      first.timeAsymmetry,
      latest.timeAsymmetry,
      "%"
    );

    addAnalyticsChange(
      changes,
      "정확도 비대칭률",
      first.accuracyAsymmetry,
      latest.accuracyAsymmetry,
      "%"
    );
  }

  addText(
    changes,
    "p",
    "속도와 정확도의 변화를 함께 해석하세요.",
    "small-text"
  );
}

// 10-ui-4: presentation-only comparison controls.
el("comparisonBaseline").addEventListener("change",renderAnalytics);
el("chartFilter").addEventListener("change",renderAnalytics);

// Current-screen confirmation only; do not change records.
el('reassessmentConfirm').addEventListener('change',()=>renderReassessment(getAnalyticsRecords()));
for(const [title,url,limit] of REASSESS_SOURCES){const li=addText(el('reassessmentSources'),'li','');const link=addText(li,'a',title);link.href=url;link.target='_blank';link.rel='noopener noreferrer';addText(li,'p',limit,'small-text');}
