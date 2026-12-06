// STEP-DIAL 12-science-b1 — offline, coach-reviewed pilot training candidates.
const TRAINING_INPUTS=['trainingReady','trainingProfile','trainingEquipment','trainingFinding','trainingImpact'];
const TRAINING_SOURCES=Object.freeze({
  rt:{name:'ACSM 2026 · 건강한 성인 저항운동 지침',url:'https://pubmed.ncbi.nlm.nih.gov/41843416/',limit:'건강한 성인 대상 운동 유형 및 처방 원칙. 개별 운동과 이 앱의 시작 용량을 직접 검증한 연구는 아님.'},
  uni:{name:'Liao 등 2022 · 단측/양측 저항운동 메타분석',url:'https://pubmed.ncbi.nlm.nih.gov/35959319/',limit:'주로 젊은 참가자. 과제 특이성의 근거이며 STEP-DIAL 점수에 대한 직접 근거는 아님.'},
  asym:{name:'2026 · 비대칭 중심 훈련 체계적 문헌고찰',url:'https://pubmed.ncbi.nlm.nih.gov/42870065/',limit:'12–30세 건강한 운동선수 연구. 약측 추가량을 자동 처방할 근거는 아님.'},
  plyo:{name:'Sun 등 2025 · 단측 플라이오메트릭 메타분석',url:'https://pubmed.ncbi.nlm.nih.gov/40271209/',limit:'운동선수 157명, 검사별 결과 차이. 일반인·고령자 또는 이 앱에 직접 일반화 불가.'},
  balance:{name:'Lesinski 등 2015 · 건강한 청년 균형 훈련',url:'https://pubmed.ncbi.nlm.nih.gov/25430598/',limit:'균형 훈련 유형 근거. 세부 운동 선택과 용량은 지도자 검토용 예시.'},
  older:{name:'Lesinski 등 2015 · 건강한 고령자 균형 훈련',url:'https://pubmed.ncbi.nlm.nih.gov/26325622/',limit:'지역사회 건강한 고령자 대상. 낙상 위험·질환 여부의 개별 확인 필요.'}
});
const TRAINING_GROUPS={bilateral:'양측 근력',unilateral:'단측 근력',balance:'동적 안정성·협응',decel:'감속·착지 제어',power:'파워·플라이오메트릭'};
// id, name, group, equipment, difficulty (1 supported / 2 experienced / 3 impact), side, type, cue, source keys.
const TRAINING_DB=Object.freeze([
 ['chair','의자 앉았다 일어나기','bilateral','basic',1,false,'strength','안정된 의자를 벽에 고정하고 필요하면 손으로 지지. 천천히 앉기.',['rt']],
 ['squat','맨몸 스쿼트','bilateral','basic',1,false,'strength','편안한 깊이, 발 전체 지지. 균형이 어렵다면 의자로 대체.',['rt']],
 ['bridge','글루트 브리지','bilateral','basic',1,false,'strength','허리를 과신전하지 않고 편안한 범위에서 엉덩이를 들기.',['rt']],
 ['calf','양발 카프 레이즈','bilateral','basic',1,false,'strength','안정된 지지물을 잡고 천천히 내리기.',['rt']],
 ['goblet','고블릿 스쿼트','bilateral','gym',2,false,'strength','덤벨을 몸 가까이 유지. 기술과 가동 범위 우선.',['rt','uni']],
 ['press','양발 레그프레스','bilateral','gym',2,false,'strength','기구 설정 및 가동 범위 확인, 무릎 잠그지 않기.',['rt','uni']],
 ['split','지지물 스플릿 스쿼트','unilateral','basic',1,true,'strength','안정된 지지물 사용, 짧은 범위부터.',['rt','uni','asym']],
 ['stepup','낮은 스텝업','unilateral','basic',1,true,'strength','흔들리지 않는 낮은 발판과 지지물 확보. 없으면 스플릿 스쿼트로 대체.',['rt','uni']],
 ['bulgarian','불가리안 스플릿 스쿼트','unilateral','gym',2,true,'strength','기초 스플릿 스쿼트 숙련 후 낮은 지지대와 가벼운 부하.',['rt','uni','asym']],
 ['rdl','싱글 레그 RDL','unilateral','gym',2,true,'strength','필요시 한 손 지지. 골반 회전보다 균형 우선.',['rt','uni']],
 ['singlepress','싱글 레그 프레스','unilateral','gym',2,true,'strength','기구가 단측 사용을 지원하는지 확인. 골반 안정 유지.',['rt','uni']],
 ['weightshift','지지물 체중 이동','balance','basic',1,false,'skill','양발 지지에서 좌우 체중 이동. 지지물 가까이.',['balance','older']],
 ['balance','지지물 한 발 균형','balance','basic',1,true,'hold','필요하면 손과 반대 발로 보조. 균형 상실 전에 멈추기.',['balance','older']],
 ['reach','지지물 세 방향 리치','balance','basic',1,true,'reach','짧은 거리부터 천천히. 지지발 균형을 유지할 수 있는 범위.',['balance','older']],
 ['tandem','탠덤 서기','balance','basic',1,true,'hold','앞뒤 발 위치를 바꿔 양쪽 실시. 지지물 가까이.',['balance','older']],
 ['eccentric','천천히 앉기 (신장성 제어)','decel','basic',1,false,'strength','의자에 2~3초에 걸쳐 내려가기. 불편하면 범위 축소.',['rt','balance']],
 ['stepdown','지지물 낮은 스텝다운','decel','basic',1,true,'skill','안정된 낮은 발판 사용, 천천히 내려가고 필요하면 양발로 복귀.',['rt','balance']],
 ['snap','점프 없는 스냅다운','decel','basic',2,false,'skill','발이 바닥을 떠나지 않게 자세를 빠르지 않게 제어하며 낮추기.',['rt','balance']],
 ['pogo','낮은 양발 포고 점프','power','basic',3,false,'jump','작은 높이, 안정된 바닥, 부드러운 접지. 피로 전에 중단.',['plyo','rt']],
 ['hop','낮은 한 발 홉 앤 스틱','power','basic',3,true,'jump','짧은 이동 후 안정된 착지와 정지. 연속 재도약 금지.',['plyo','uni','asym']]
].map(([id,name,group,equipment,difficulty,side,type,cue,sources])=>Object.freeze({id,name,group,equipment,difficulty,side,type,cue,sources})));
function readTrainingSettings(){return {ready:el('trainingReady').checked,profile:el('trainingProfile').value,equipment:el('trainingEquipment').value,finding:el('trainingFinding').value,impact:el('trainingImpact').checked};}
function resetTrainingSettings(){el('trainingReady').checked=false;el('trainingProfile').value='';el('trainingEquipment').value='basic';el('trainingFinding').value='none';el('trainingImpact').checked=false;}
function trainingDose(ex,profile){
 const exp=profile==='experienced',older=profile==='older',side=ex.side?' /측':'';
 if(ex.type==='jump')return {volume:'2세트 × 3회'+side,intensity:'낮은 높이·짧은 거리, 최대 노력 금지',rest:'세트 간 2~3분',progress:'안정된 착지와 회복 확인 후 횟수 또는 거리 중 하나만 소폭 증가'};
 if(ex.type==='hold')return {volume:'2세트 × '+(older?'10~15':'15~20')+'초'+side,intensity:'지지물 사용, 안정 유지',rest:'30~60초',progress:'지지물을 유지한 채 지속시간부터 소폭 증가'};
 if(ex.type==='reach')return {volume:'1~2세트 × 3회/방향/측',intensity:'통제 가능한 짧은 범위',rest:'30~60초',progress:'성공적 수행 후 리치 범위만 소폭 증가'};
 if(ex.type==='skill')return {volume:'1~2세트 × 5회'+side,intensity:'느린 속도, 자세·제어 우선',rest:'60~90초',progress:'안정성 확보 후 범위 또는 반복 중 하나 증가'};
 return {volume:(exp?'2~3':'1~2')+'세트 × '+(older?'6~8':exp?'8~10':'6~10')+'회'+side,intensity:exp?'RIR 3~4 (여유 반복 수), 실패까지 하지 않음':'RIR 4 이상 또는 가벼운 체감 강도, 자세 우선',rest:'90~120초 (필요시 더 길게)',progress:'두 차례 목표 반복을 안정적으로 완료하고 회복 양호 시 반복 또는 부하 중 하나만 소폭 증가'};
}
function makeTrainingPlan(latest,previous,accTarget,asymTarget,s){
 const denied=(reason)=>({allowed:false,reason,items:[],notes:[],checks:[],impactAllowed:false});
 if(!latest||!s?.ready)return denied('운동 준비 상태를 지도자가 확인하기 전에는 구체적인 운동 예시를 보류합니다.');
 if(!['beginner','experienced','older'].includes(s.profile))return denied('건강한 성인 대상 및 운동 경험을 확인하세요. 미성년·재활·건강 불확실 대상은 별도 전문가 평가를 우선합니다.');
 if(!['basic','gym'].includes(s.equipment)||!['none','bilateral','unilateral','balance','power'].includes(s.finding)||!Number.isFinite(accTarget)||accTarget<=0||accTarget>100||!Number.isFinite(asymTarget)||asymTarget<0||asymTarget>100)return denied('설정값을 확인하세요.');
 if(!recordWithinInputBounds(latest)||(previous&&!recordWithinInputBounds(previous)))return denied(SD_LEGACY_WARNING);
 const single=!!latest.right,sides=single?[latest.left,latest.right]:[latest.left];
 if(sides.some(x=>!x||!Number.isFinite(x.accuracy)||x.accuracy<0||x.accuracy>100||!Number.isFinite(x.time)||x.time<=0))return denied('유효한 평가 기록이 필요합니다.');
 const low=sides.some(x=>x.accuracy<accTarget||x.accuracy===0),unavailable=single&&(!Number.isFinite(latest.timeAsymmetry)||!Number.isFinite(latest.accuracyAsymmetry)),asym=single&&!unavailable&&(latest.timeAsymmetry>asymTarget||latest.accuracyAsymmetry>asymTarget);
 const comparable=!!(previous&&layoutId(latest)&&sameRecordedCondition(latest,previous));
 const declined=comparable&&sides.some((x,i)=>{const old=i?previous.right:previous.left;return !old||x.accuracy<old.accuracy-1e-9||x.time>old.time+1e-9;});
 const previousMeets=comparable&&[previous.left,...(single?[previous.right]:[])].every(x=>x&&x.accuracy>=accTarget&&x.accuracy>0)&&(!single||[previous.timeAsymmetry,previous.accuracyAsymmetry].every(x=>Number.isFinite(x)&&x<=asymTarget));
 const impactAllowed=!!(s.profile==='experienced'&&s.impact&&s.finding==='power'&&(!single||[5,6].includes(latest.level))&&layoutId(latest)==='s42_v1'&&previousMeets&&!low&&!unavailable&&!asym&&!declined);
 const notes=[],checks=['별도 근력·균형·착지 관찰로 원인을 확인하고, 이 결과만으로 약한 근육이나 부상 위험을 판단하지 마세요.'];
 if(low)notes.push('정확도 잠정 목표 미충족: 속도 및 충격 증가보다 저강도 정확성·제어 우선.');
 if(asym)notes.push('비대칭 잠정 목표 초과: 시간과 정확도의 상대적으로 낮은 측을 각각 검토. 좌우 동일한 시작량을 유지합니다.');
 if(unavailable)notes.push('비대칭률 산출 불가: 균형 개선 여부를 확정할 수 없습니다.');
 if(declined)notes.push('직전 기록 대비 일부 수행지표 저하 관찰: 부하 증가보다 원인·회복·측정 조건 확인.');
 if(!comparable)notes.push('동일 규격의 비교 기록 부족 또는 배치 미기록: 추세·진급 판정 보류.');
 if(s.finding==='none')checks.push('추가 평가 영역 미확인: 일반 기초 보완 운동 후보만 제공합니다.');
 else checks.push('지도자가 별도 평가에서 선택한 영역: '+TRAINING_GROUPS[s.finding]+'. STEP-DIAL 자동 진단이 아닙니다.');
 if(!impactAllowed)notes.push('충격성 운동 후보 보류: 경험, 별도 파워·착지 준비 확인, S42 동일 조건 반복 및 잠정 목표·변화 조건 필요. 이는 안전을 위한 보수적 앱 규칙이지 검증된 진급 기준이 아닙니다.');
 const advanced=s.profile==='experienced'&&!low&&!unavailable&&!declined;
 const gym=s.equipment==='gym'&&advanced;
 let ids;
 if(low||unavailable||declined){ids=['weightshift','balance','eccentric','chair'];if(single||s.finding==='unilateral')ids[3]='split';}
 else if(impactAllowed){ids=[single?'hop':'pogo',gym?'goblet':'squat',single?(gym?'rdl':'split'):'calf','balance'];}
 else if(s.finding==='balance'){ids=['balance','reach','stepdown','chair'];if(s.profile==='older')ids=['weightshift','tandem','balance','chair'];}
 else if(s.finding==='unilateral'||asym){ids=[gym?'bulgarian':'split',gym?'singlepress':'stepup','balance',gym?'press':'chair'];}
 else if(s.finding==='bilateral'){ids=[gym?'press':'chair',gym?'goblet':'squat','bridge','balance'];}
 else if(s.finding==='power'){ids=[gym?'goblet':'chair',gym?'rdl':'split',advanced?'snap':'eccentric','balance'];}
 else {ids=['chair',single?'split':'bridge','balance','weightshift'];}
 if(s.profile==='older')ids=ids.map(id=>id==='stepup'||id==='stepdown'?'weightshift':id);
 const items=[...new Set(ids)].map(id=>TRAINING_DB.find(x=>x.id===id)).filter(x=>x&& (x.equipment==='basic'||s.equipment==='gym')&&(x.difficulty===1||(x.difficulty===2&&advanced)||(x.difficulty===3&&impactAllowed))).map(ex=>({...ex,dose:trainingDose(ex,(low||unavailable||declined)&&s.profile==='experienced'?'beginner':s.profile)}));
 return {allowed:true,items,notes,checks,impactAllowed,frequency:'주 2회 시작 예시 (기존 하지 운동량과 합산, 세션 사이 약 48시간 이상 회복)',progress:'전체 후보를 모두 할 필요는 없습니다. 지도자가 2~3개를 선택하고 기존 훈련에 포함하세요. 양측 동일 시작량; 약측 추가 세트 자동 추천 없음. 통증·어지러움·불안정·회복 저하 시 중단 또는 감량. 단계 상승은 별도 판단.',review:'2~4주 후 동일 배치·경로·착지 횟수·휴식·측정 방법으로 재평가. 기간은 운영 예시이며 효과 보장 아님.'};
}
function renderTrainingPlan(root,plan){
 const card=addText(root,'div','','ai-card training-card');addText(card,'h3',plan.allowed?'보완 운동 후보 · 지도자 검토용':'맞춤형 훈련 방향 보류');
 if(!plan.allowed){addText(card,'p',plan.reason);return;}
 plan.notes.forEach(t=>addText(card,'p',t,'small-text'));plan.checks.forEach(t=>addText(card,'p',t,'small-text'));
 addText(card,'p',plan.frequency);addText(card,'p',plan.progress,'small-text');addText(card,'p',plan.review,'small-text');
 const grid=addText(root,'div','','training-plan-grid');
 for(const x of plan.items){const c=addText(grid,'div','','ai-card training-card');addText(c,'p',TRAINING_GROUPS[x.group]+' · '+(x.side?'좌우 각각':'양측/공통'),'eyebrow');addText(c,'h4',x.name);addText(c,'p',x.dose.volume);addText(c,'p','강도: '+x.dose.intensity);addText(c,'p','휴식: '+x.dose.rest);addText(c,'p','수행: '+x.cue,'small-text');addText(c,'p','진행: '+x.dose.progress,'small-text');const detail=addText(c,'details','');addText(detail,'summary','연구 근거 및 적용 한계');for(const k of x.sources){const src=TRAINING_SOURCES[k],a=addText(detail,'a',src.name);a.href=src.url;a.target='_blank';a.rel='noopener noreferrer';addText(detail,'p',src.limit,'small-text');}}
 addText(root,'p','모든 운동량은 검증된 STEP-DIAL 처방이 아닌 보수적 시작 예시입니다. 원문 링크는 온라인에서 열립니다.','small-text');
}
function trainingPromptSummary(plan){
 if(!plan?.allowed)return '구체 운동 추천 보류. 추가 평가 및 준비 확인만 제안하고 세트·강도·점프 처방을 하지 마세요.';
 return ['지도자 검토용 후보 (실제 처방 아님):',...plan.items.map(x=>x.name+' — '+x.dose.volume+' / '+x.dose.intensity+' / '+x.dose.rest),...plan.notes,...plan.checks,plan.frequency,plan.progress,plan.review,'충격성 후보 허용: '+(plan.impactAllowed?'해당 후보만 검토':'아니오. 점프 등 충격성 훈련을 제안하지 마세요.'),'약측 추가 볼륨 자동 처방 금지.'].join('\n');
}
