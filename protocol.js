// STEP-DIAL pilot protocol v1. Descriptive, not a validated clinical scale.
const SD_LAYOUTS = Object.freeze({s42_v1: "S42 · 42×42cm / 126×168cm", a4_v1: "A4 · 29.7×21cm / 89.1×84cm"});
function layoutId(record) { return record.layout ?? null; }
function layoutLabel(record) { return SD_LAYOUTS[layoutId(record)] || "미기록 / 기타 배치"; }
function sameRecordedCondition(a,b) { return a.level===b.level && a.mode===b.mode && a.total===b.total && layoutId(a)===layoutId(b); }
function protocolScore(record,target) {
  if (!recordWithinInputBounds(record) || !layoutId(record) || !Number.isFinite(target) || target<=0) return null;
  const sides=record.right?[record.left,record.right]:[record.left];
  if(sides.some(s=>!Number.isFinite(s.time)||s.time<=0||!Number.isFinite(s.accuracy)||s.accuracy<0||s.accuracy>100)) return null;
  const detail=sides.map(s=>({accuracy:s.accuracy,time:100*Math.min(1,target/s.time),score:(s.accuracy+100*Math.min(1,target/s.time))/2}));
  return {detail,accuracy:detail.reduce((a,s)=>a+s.accuracy,0)/detail.length,time:detail.reduce((a,s)=>a+s.time,0)/detail.length,score:detail.reduce((a,s)=>a+s.score,0)/detail.length};
}
// Raw numerical change only; no threshold for meaningful clinical improvement.
function performanceObservations(latest,base) {
  const findings=[], alerts=[];
  if(!recordWithinInputBounds(latest)||(base&&!recordWithinInputBounds(base))) return {findings,alerts:[SD_LEGACY_WARNING]};
  if(!layoutId(latest)) alerts.push("배치 미기록: 같은 규격인지 확인되지 않아 변화 해석은 참고용입니다.");
  else alerts.push("배치 외 경로·신호·휴식·측정 방법도 같았는지 지도자가 확인하세요.");
  if(latest.right){
    const l=latest.left,r=latest.right;
    findings.push("정확도 낮은 측: "+(l.accuracy===r.accuracy?"동일":l.accuracy<r.accuracy?"왼발":"오른발")+" / 시간 긴 측: "+(l.time===r.time?"동일":l.time>r.time?"왼발":"오른발"));
    findings.push("최저 정확도 "+Math.min(l.accuracy,r.accuracy).toFixed(2)+"% / 최장 수행시간 "+Math.max(l.time,r.time).toFixed(2)+"초");
    if(l.accuracy===0&&r.accuracy===0) alerts.push("양측 정확도 0%: 정확도 비대칭률은 산출 불가입니다.");
  }
  if(base&&sameRecordedCondition(base,latest)){
    const sides=latest.right?["left","right"]:["left"];
    const delta=sides.map(k=>({k,a:latest[k].accuracy-base[k].accuracy,t:latest[k].time-base[k].time}));
    delta.forEach(d=>findings.push((latest.right?(d.k==="left"?"왼발":"오른발"):"양발")+" 변화: 정확도 "+(d.a>0?"+":"")+d.a.toFixed(2)+"%p / 시간 "+(d.t>0?"+":"")+d.t.toFixed(2)+"초"));
    if(delta.some(d=>d.a< -1e-9&&d.t< -1e-9)) alerts.push("속도 향상과 정확도 저하가 함께 관찰됩니다.");
    if(delta.some(d=>d.a>1e-9&&d.t>1e-9)) alerts.push("정확도 향상과 수행시간 증가가 함께 관찰됩니다.");
    if(latest.right){
      if(Number.isFinite(base.accuracyAsymmetry)&&Number.isFinite(latest.accuracyAsymmetry)&&latest.accuracyAsymmetry<base.accuracyAsymmetry-1e-9&&delta.some(d=>d.a< -1e-9)) alerts.push("정확도 비대칭률 감소와 한쪽 이상 정확도 저하가 동반됩니다. 성공으로 단정하지 마세요.");
      if(Number.isFinite(base.timeAsymmetry)&&Number.isFinite(latest.timeAsymmetry)&&latest.timeAsymmetry<base.timeAsymmetry-1e-9&&delta.some(d=>d.t>1e-9)) alerts.push("시간 비대칭률 감소와 한쪽 이상 수행시간 증가가 동반됩니다. 성공으로 단정하지 마세요.");
      if(delta.every(d=>d.a>=-1e-9&&d.t<=1e-9)&&delta.some(d=>d.a>1e-9||d.t< -1e-9)) findings.push("양측 지표 중 일부 개선, 관찰된 정확도 저하·시간 증가 없음.");
    }
  }
  alerts.push("측정오차 및 최소검출변화량 미확립: 수치 변화는 실제 훈련 효과나 임상 판정이 아닙니다.");
  return {findings,alerts};
}
let sdScoreContext="";
function renderSciencePanel(records) {
  const root=el("sciencePanel"), target=el("scoreTimeTarget"), out=el("scienceResults");
  const key=activeMemberId+"|"+el("analyticsFilter").value;
  if(key!==sdScoreContext){target.value="";sdScoreContext=key;}
  root.hidden=!records.length;out.replaceChildren();if(!records.length)return;
  const latest=records.at(-1), base=records.length>1?(el("comparisonBaseline").value==="previous"?records.at(-2):records[0]):null;
  target.disabled=!layoutId(latest)||!recordWithinInputBounds(latest);
  const obs=performanceObservations(latest,base);
  addText(out,"p","배치: "+layoutLabel(latest),"small-text");
  obs.findings.forEach(v=>addText(out,"p",v));obs.alerts.forEach(v=>addText(out,"p",v,"small-text"));
  const t=Number(target.value), score=protocolScore(latest,t);
  if(!recordWithinInputBounds(latest))return;
  if(!score){addText(out,"p",layoutId(latest)?"지도자 기준시간(초)을 입력하면 50:50 탐색 점수를 계산합니다.":"배치 미기록 기록은 탐색 점수 산출 제외.","small-text");return;}
  const grid=addText(out,"div","","analytics-metrics");
  createMetric(grid,"정확도 점수",score.accuracy.toFixed(2));createMetric(grid,"시간 점수",score.time.toFixed(2));createMetric(grid,"탐색 종합 점수",score.score.toFixed(2)+" / 100");
  score.detail.forEach((d,i)=>addText(out,"p",(latest.right?(i===0?"왼발":"오른발"):"양발")+" 점수: "+d.score.toFixed(2),"small-text"));
  if(base){const b=protocolScore(base,t);if(b)addText(out,"p","동일 기준시간으로 비교: "+b.score.toFixed(2)+" → "+score.score.toFixed(2)+"점");}
  if(score.detail.some(d=>d.accuracy<Number(el("accuracyTarget").value)||d.accuracy===0)) addText(out,"p","정확도 목표 미충족 또는 0%: 종합 점수가 높더라도 속도 우선이나 진급 판단에 사용하지 마세요.","small-text");
}
