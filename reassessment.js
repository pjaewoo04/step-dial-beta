// STEP-DIAL pilot reassessment: descriptive change only, no validated effect/advancement decision.
const REASSESS_LIMIT='측정오차·최소검출변화량(MDC) 미확립. 관찰된 수치 변화이며 훈련 효과·통계적 유의성·진급 판정이 아닙니다.';
const REASSESS_SOURCES=Object.freeze([
 ['Hopkins (2000) · 스포츠과학 측정 신뢰도','https://pubmed.ncbi.nlm.nih.gov/10907753/','반복 측정의 무작위 오차 및 체계적 변화 고려. STEP-DIAL 자체의 오차는 별도 연구 필요.'],
 ['Wellsandt 등 (2017) · 대칭 지표의 한계','https://pubmed.ncbi.nlm.nih.gov/28355978/','ACL 재건 대상 연구. 양측 절대 수행값 확인의 근거이며 일반인 기준값으로 전용하지 않음.'],
 ['Parkinson 등 (2021) · 비대칭 계산 및 기준','https://pmc.ncbi.nlm.nih.gov/articles/PMC8488821/','근력 비대칭 문헌고찰. STEP-DIAL 과제의 임상 임계값을 제공하지 않음.'],
 ['Statistical Primer (2018) · 신뢰도와 최소검출변화량','https://pmc.ncbi.nlm.nih.gov/articles/PMC5800735/','SEM/MDC 이해를 위한 방법론. 자체 신뢰도 자료 없이 값을 임의 적용하지 않음.']
]);
function reassessmentDirection(v){return Math.abs(v)<=1e-9?0:Math.sign(v);}
function reassessmentDelta(a,b){return Number.isFinite(a)&&Number.isFinite(b)?(reassessmentDirection(b-a)===0?0:b-a):null;}
function reassessmentFormat(v,unit,delta=false){return !Number.isFinite(v)?'산출 불가':(delta&&v>0?'+':'')+v.toFixed(2)+unit;}
function reassessmentCompare(base,latest){
 const no=(status,label)=>({status,label,rows:[],notes:[],single:!!latest?.right});
 if(!base||!latest||base.id===latest.id)return no('insufficient','동일 조건 평가 2건 이상 필요');
 if(base.memberId!==latest.memberId||!sameRecordedCondition(base,latest))return no('mismatch','서로 다른 평가 조건: 비교 보류');
 if(!Object.prototype.hasOwnProperty.call(SD_LAYOUTS,layoutId(latest)))return no('unknown','배치 미기록: 재평가 분류 보류');
 const start=Date.parse(base.date),end=Date.parse(latest.date);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return no('order','평가 시점 확인 필요');
 if(!recordWithinInputBounds(base)||!recordWithinInputBounds(latest))return no('invalid',SD_LEGACY_WARNING);
 const single=latest.mode==='single';
 const sides=single?['left','right']:['left'];
 const valid=s=>s&&Number.isFinite(s.accuracy)&&s.accuracy>=0&&s.accuracy<=100&&Number.isFinite(s.time)&&s.time>0;
 if(!sides.every(k=>valid(base[k])&&valid(latest[k])))return no('invalid','유효한 측정값 필요');
 const rows=[]; const notes=[];
 const row=(label,a,b,unit,better)=>{const delta=reassessmentDelta(a,b);const direction=delta===null?null:reassessmentDirection(delta)*better;const r={label,base:a,latest:b,delta,unit,direction};rows.push(r);return r;};
 const primary=[];
 for(const k of sides){const label=single?(k==='left'?'왼발':'오른발'):'양발';primary.push(row(label+' 정확도',base[k].accuracy,latest[k].accuracy,'%p',1));primary.push(row(label+' 수행시간',base[k].time,latest[k].time,'초',-1));}
 const improves=primary.some(x=>x.direction===1),declines=primary.some(x=>x.direction===-1);
 const status=improves?(declines?'mixed':'improved'):(declines?'declined':'unchanged');
 const label={mixed:'개선과 저하가 함께 관찰됨',improved:'일부 수행지표 개선 · 저하 관찰 없음',declined:'일부 수행지표 저하 · 개선 관찰 없음',unchanged:'수치 변화 없음'}[status];
 if(single){
  row('평균 정확도',meanAccuracy(base),meanAccuracy(latest),'%p',1);row('평균 수행시간',meanTime(base),meanTime(latest),'초',-1);
  row('최저 정확도',Math.min(base.left.accuracy,base.right.accuracy),Math.min(latest.left.accuracy,latest.right.accuracy),'%p',1);row('최장 수행시간',Math.max(base.left.time,base.right.time),Math.max(latest.left.time,latest.right.time),'초',-1);
  const aa=row('정확도 비대칭률',base.accuracyAsymmetry,latest.accuracyAsymmetry,'%p',-1),ta=row('시간 비대칭률',base.timeAsymmetry,latest.timeAsymmetry,'%p',-1);
  if(aa.direction===1&&primary.some((x,i)=>i%2===0&&x.direction===-1))notes.push('정확도 비대칭 감소와 측별 정확도 저하 동반. 대칭 개선만으로 성공 판단 금지.');
  if(ta.direction===1&&primary.some((x,i)=>i%2===1&&x.direction===-1))notes.push('시간 비대칭 감소와 측별 수행시간 증가 동반. 대칭 개선만으로 성공 판단 금지.');
  if(aa.direction===null||ta.direction===null)notes.push('비대칭률 산출 불가 지표가 있어 대칭성 변화 판정 보류.');
  if(aa.direction===-1||ta.direction===-1)notes.push('비대칭률 증가 지표 있음. 측별 절대 수행 변화와 함께 확인.');
  for(const [metric,title] of [['accuracy','정확도 낮은 측'],['time','수행시간 긴 측']]){
   const sign=(r)=>reassessmentDirection(r.left[metric]-r.right[metric]);
   const side=x=>x===0?'동일':(metric==='accuracy'?(x<0?'왼발':'오른발'):(x>0?'왼발':'오른발'));
   const a=sign(base),b=sign(latest);notes.push(title+': '+side(a)+' → '+side(b)+(a*b===-1?' (상대적 낮은 측 전환; 측정오차 가능)':''));
  }
 }
 for(let i=0;i<primary.length;i+=2){if(primary[i].direction*primary[i+1].direction===-1)notes.push(primary[i].label.replace(' 정확도','')+' 속도-정확도 상충 관찰.');}
 if(sides.some(k=>latest[k].accuracy===0))notes.push('정확도 0% 지표 있음. 속도·종합 점수 우선 금지.');
 if(end===start)notes.push('동일 평가 일시: 장기 훈련 전후 변화로 해석하지 마세요.');
 return {status,label,rows,notes,single,elapsedHours:(end-start)/3600000};
}
function reassessmentText(result){return ['재평가 관찰: '+result.label,...result.notes,REASSESS_LIMIT].join(' / ');}
let reassessmentContext='';
function renderReassessment(records){
 const root=el('reassessmentPanel'),out=el('reassessmentResults'),confirm=el('reassessmentConfirm');
 const latest=records.at(-1),base=records.length>1?(el('comparisonBaseline').value==='previous'?records.at(-2):records[0]):null;
 const key=JSON.stringify([activeMemberId,el('analyticsFilter').value,el('comparisonBaseline').value,base,latest]);
 if(key!==reassessmentContext){confirm.checked=false;reassessmentContext=key;}
 root.hidden=!records.length;out.replaceChildren();if(!records.length){confirm.disabled=true;return;}
 const result=reassessmentCompare(base,latest);confirm.disabled=!result.rows.length;if(confirm.disabled)confirm.checked=false;
 addText(out,'p',result.label,'reassessment-status');
 if(result.rows.length){
  const period=result.elapsedHours<24?result.elapsedHours.toFixed(1)+'시간':(result.elapsedHours/24).toFixed(1)+'일';
  addText(out,'p',(records.indexOf(base)+1)+'차 → '+records.length+'차 · 평가 간격 약 '+period+' (훈련 수행기간 아님)','small-text');
  const grid=addText(out,'div','','reassessment-grid');
  for(const r of result.rows){const box=addText(grid,'div','','analytics-change');addText(box,'strong',r.label);const unit=r.unit==='%p'?'%':r.unit;addText(box,'span',reassessmentFormat(r.base,unit)+' → '+reassessmentFormat(r.latest,unit),'change-values');addText(box,'span',reassessmentFormat(r.delta,r.unit,true)+' · '+(r.direction===null?'비교 불가':r.direction===0?'동일':r.direction===1?'개선 방향':'저하 방향'),'small-text');}
  result.notes.forEach(t=>addText(out,'p',t,'small-text'));
 }
 addText(out,'p',confirm.checked?'지도자가 동일 측정 조건을 확인함 (화면 세션용, 미저장).':'동일 측정 조건 미확인: 수치 해석 참고용.','small-text');
 addText(out,'p',REASSESS_LIMIT,'small-text');
}
