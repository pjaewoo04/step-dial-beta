// 지정 착지 횟수 변경 시 이전 기록 초기화
el("total").addEventListener("input", function() {
  resetMeasurement();
  clearAssessmentInputs();
});

// Layout changes invalidate old in-progress inputs, not stored records.
let previousLayout=el("assessmentLayout").value;
el("assessmentLayout").addEventListener("change",()=>{
  const field=el("assessmentLayout");
  if(running||databaseBusy){field.value=previousLayout;return;}
  const hasInput=["leftTime","leftError","rightTime","rightError"].some(id=>el(id).value!=="");
  if(hasInput&&!confirm("배치 변경 시 입력한 미저장 측정값을 초기화합니다. 계속할까요?")){field.value=previousLayout;return;}
  previousLayout=field.value;resetMeasurement();clearAssessmentInputs();
});
el("scoreTimeTarget").addEventListener("input",()=>renderSciencePanel(getAnalyticsRecords()));
// 수동 측정값 수정 시 기존 결과 초기화
[
  "leftTime",
  "leftError",
  "rightTime",
  "rightError"
].forEach(id => {
  el(id).addEventListener("input", function() {
    if (finished && id.startsWith(measuredTarget)) {
      resetMeasurement();
      el("measureMessage").innerText = "수동 입력으로 전환했습니다. 입력값을 확인하세요.";
    }
    el("result").innerText =
      "변경된 기록으로 결과를 다시 산출하세요.";
  });
});

// 앱 초기 실행
selectStage(0);


// 회원 데이터 초기 불러오기
loadDatabase();
renderMembers();

  
// 기존 회원 관리 시스템과 연결
// =================================

const originalRenderHistory = renderHistory;

renderHistory = function() {

  originalRenderHistory();

  updateAnalyticsFilter();
};

// 최초 대시보드 실행
updateAnalyticsFilter();



(() => {
  const RELEASE = "15-field-storage-1";
  const status = document.getElementById("pwaStatus");
  const button = document.getElementById("pwaCheck");
  const apply = document.getElementById("pwaApply");
  let registration;
  let applying = false;
  let locked = [];
  function busy() { return running || databaseBusy || privacyBusy || !!el("backupFile").files?.length; }
  function lockUI() {
    locked = [...document.body.children].filter(n => n !== status.parentElement && !n.inert);
    locked.forEach(n => n.inert = true);
    button.disabled = apply.disabled = true;
  }
  function unlockUI() {
    locked.forEach(n => n.inert = false); locked = [];
    applying = false; button.disabled = false; apply.disabled = false;
  }
  let generation = 0;
  function show(text) { status.textContent = "PWA " + RELEASE + " · " + text; }
  function askController(worker, message = {type: "STEP_DIAL_STATUS"}, timeout = 5000) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => { channel.port1.close(); reject(Object.assign(new Error("응답 없음"), {timeout:true})); }, timeout);
      channel.port1.onmessage = e => { clearTimeout(timer); channel.port1.close(); resolve(e.data); };
      try { worker.postMessage(message, [channel.port2]); }
      catch(e) { clearTimeout(timer); channel.port1.close(); reject(e); }
    });
  }
  // Retry only read-only status queries; never replay activation.
  async function readStatus(worker) {
    try { return await askController(worker); }
    catch(e) { if (!e.timeout || worker.state === "redundant") throw e; return askController(worker); }
  }
  async function refreshStatus() {
    const id = ++generation;
    if (!registration || applying) return;
    apply.hidden = !registration.waiting;
    apply.disabled = !registration.waiting;
    if (registration.waiting) { show("새 버전 준비 완료. 평가를 저장하고 다른 앱 창을 닫은 뒤 업데이트 적용을 누르세요."); return; }
    if (registration.installing) { show("새 파일 검증 및 저장 중…"); return; }
    const controller = navigator.serviceWorker.controller;
    if (!controller) { show(registration.active ? "설치 완료. 창을 닫고 다시 열어 오프라인 준비 상태를 확인하세요." : "설치 대기 중"); return; }
    try {
      const info = await readStatus(controller);
      if (id !== generation) return;
      if (info.release !== RELEASE) show("다른 버전이 실행 중입니다. 기록을 저장하고 모든 앱 창을 닫은 뒤 다시 실행하세요.");
      else show(info.ready ? "오프라인 실행 준비 완료" : "일부 캐시 파일 없음. 인터넷 연결 후 다시 열거나 업데이트를 확인하세요.");
    } catch(e) { if (id === generation) show("캐시 상태 확인 불가. 기존 버전에서 전환 중일 수 있습니다."); }
  }
  function watch(worker) {
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (applying) return;
      if (worker.state === "redundant") { ++generation; show("설치 실패 또는 취소. 기존 버전은 유지됩니다. 인터넷과 배포 파일을 확인하세요."); }
      else refreshStatus();
    });
  }
  if (location.protocol === "file:" || !window.isSecureContext || !("serviceWorker" in navigator)) {
    show("로컬 파일 모드 또는 미지원 환경 · localhost/HTTPS에서 테스트하세요.");
    button.disabled = true;
    return;
  }
  button.addEventListener("click", async () => {
    if (!registration || applying) return;
    if ((typeof running !== "undefined" && running) || (typeof databaseBusy !== "undefined" && databaseBusy)) {
      show("측정 또는 저장 작업을 먼저 종료하세요."); return;
    }
    button.disabled = true;
    try { await registration.update(); await refreshStatus(); }
    catch(e) { ++generation; show("업데이트 확인 실패. 서버 또는 인터넷 연결을 확인하세요. 로컬 테스트는 Python 서버가 실행 중이어야 합니다. 기존 파일은 지우지 않았습니다."); }
    finally { if (!applying) button.disabled = false; }
  });
  apply.addEventListener("click", async () => {
    if (applying || !registration?.waiting) return;
    if (busy()) { show("측정, 저장 또는 백업 복원을 먼저 종료하세요."); return; }
    if (!confirm("업데이트 후 화면이 다시 열립니다. 저장하지 않은 평가 입력은 사라집니다. 기록을 저장했고 다른 STEP-DIAL 창을 모두 닫았나요?")) return;
    if (busy()) return;
    const target = registration.waiting;
    if (!target) { refreshStatus(); return; }
    applying = true; ++generation; lockUI();
    show("업데이트 안전 확인 중…");
    let requested = false;
    try {
      const info = await readStatus(target);
      if (!info.ready || !info.release || info.release === RELEASE) throw new Error("새 버전의 캐시 상태를 확인할 수 없습니다.");
      if (registration.waiting !== target) throw new Error("대기 버전이 변경되었습니다. 다시 확인하세요.");
      requested = true;
      try {
        const answer = await askController(target, {type:"STEP_DIAL_ACTIVATE", release:info.release}, 15000);
        if (!answer.ok) { requested = false; throw new Error(answer.reason || "업데이트 적용을 보류했습니다."); }
      } catch(e) {
        if (!requested) throw e;
        // Lost reply does not prove activation failed. Check actual state.
      }
      show("신규 버전 활성화 확인 중…");
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        if (registration.active?.state === "activated") {
          try {
            const current = await askController(registration.active, {type:"STEP_DIAL_STATUS"}, 2500);
            if (current.release === info.release && current.ready) { location.reload(); return; }
          } catch(e) { /* activation may still be progressing */ }
        }
        await new Promise(resolve => setTimeout(resolve, 350));
      }
      throw new Error("활성화 결과 확인 시간 초과");
    } catch(e) {
      if (requested) {
        // Activation might complete after a lost reply. Do not resume editing.
        show("업데이트 결과 미확인: 모든 STEP-DIAL 창을 닫고 다시 접속하세요. 기록은 삭제하지 않았습니다.");
        return;
      }
      unlockUI();
      apply.hidden = !registration.waiting;
      apply.disabled = !registration.waiting;
      show("업데이트 적용 보류: " + e.message + " · 서버 및 다른 앱 창을 확인 후 다시 시도하세요.");
    }
  });
  window.addEventListener("load", async () => {
    try {
      try {
        registration = await navigator.serviceWorker.register("./sw.js", {updateViaCache: "none"});
      } catch (error) {
        // 오프라인에서는 이미 설치된 등록을 다시 사용한다.
        registration = await navigator.serviceWorker.getRegistration();
        if (!registration) throw error;
      }
      registration.addEventListener("updatefound", () => { watch(registration.installing); refreshStatus(); });
      navigator.serviceWorker.addEventListener("controllerchange", refreshStatus);
      watch(registration.installing);
      button.disabled = false;
      refreshStatus();
    } catch(e) { show("PWA 등록 실패. 기존 평가 기능은 사용할 수 있으나 오프라인 실행은 확인되지 않았습니다."); }
  });
})();

// UI navigation: keep all original controls mounted; never interrupt an active timer.
(() => {
  const views = [...document.querySelectorAll('[data-view]')];
  const nav = [...document.querySelectorAll('.app-nav [data-go]')];
  let current = 'home';
  function openView(next) {
    if (!views.some(v => v.dataset.view === next) || next === current) return;
    if (running) { alert('운동 측정을 먼저 종료하세요.'); return; }
    if (databaseBusy) { alert('저장 작업을 먼저 종료하세요.'); return; }
    current = next;
    views.forEach(v => { v.hidden = v.dataset.view !== current; });
    nav.forEach(b => { if (b.dataset.go === current) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
    document.getElementById('title-' + current).focus({preventScroll:true});
    if (current === "assessment") document.querySelector(".measurement-panel").scrollIntoView({block:"start",behavior:"instant"});
    else window.scrollTo(0, 0);
  }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => openView(b.dataset.go)));
})();

// 10-2: presentation-only measurement workflow, using the existing calculator.
(() => {
  const panel = document.querySelector('.measurement-panel');
  const focus = el('focusMeasure');
  const next = el('nextSide');
  const resultButton = el('quickResult');
  function setFocus(on, scroll = true) {
    document.body.classList.toggle('measure-focus', on);
    focus.setAttribute('aria-pressed', String(on));
    focus.textContent = on ? '집중 측정 종료' : '집중 측정';
    if (scroll) panel.scrollIntoView({block:'start'});
  }
  function sideValid(side) {
    return validInput(getNumber('total'), getNumber(side+'Time'), getNumber(side+'Error'));
  }
  function syncMeasureUI() {
    const single = el('mode').value === 'single';
    const side = el('measureTarget').value;
    const total = getNumber('total');
    const member = el('memberSelect');
    el('measureMember').textContent = member.value ? member.selectedOptions[0]?.textContent || '회원 미선택' : '회원 미선택';
    el('measureStage').textContent = 'Level '+stages[selectedStage].level+' · '+stages[selectedStage].name;
    el('measureQuota').textContent = Number.isInteger(total) && total > 0 ? '지정 '+total+'회'+(single?' / 측':'') : '착지 횟수 확인';
    el('measureLayout').textContent = ({s42_v1:'S42 · 42×42cm',a4_v1:'A4 · 29.7×21cm'})[el('assessmentLayout').value] || '배치 미기록 / 기타';
    el('measureSettings').disabled = running || databaseBusy;
    el('measureChangeMember').disabled = running || databaseBusy;
    el('failureLimit').textContent = (running || finished) ? '/ 최대 '+measuredTotal+'회' : '';
    el('leftProgressLabel').textContent = single?'왼발 (L)':'양발';
    el('rightProgress').hidden = !single;
    for (const k of ['left','right']) {
      const item = el(k+'Progress');
      const active = side === k;
      const ready = sideValid(k);
      item.classList.toggle('current-side',active);
      item.classList.toggle('side-ready',ready && !(running && active));
      el(k+'ProgressState').textContent = running && active ? '측정 중' : ready ? '입력 완료' : '입력 대기';
    }
    panel.classList.toggle('is-measuring',running);
    const other = side === 'left'?'right':'left';
    next.hidden = !single || running || !sideValid(side) || sideValid(other);
    next.textContent = (other==='left'?'왼발':'오른발')+' 측정 준비 →';
    resultButton.disabled = running || !sideValid('left') || (single && !sideValid('right'));
  }
  el('assessmentLayout').addEventListener('change',syncMeasureUI);
  el('measureSettings').addEventListener('click',()=>{if(running||databaseBusy)return;setFocus(false,false);const d=el('assessmentSettings');d.open=true;d.scrollIntoView({block:'start'});d.querySelector('summary').focus({preventScroll:true});});
  el('returnMeasure').addEventListener('click',()=>{if(running||databaseBusy)return;el('assessmentSettings').open=false;panel.scrollIntoView({block:'start'});el('startBtn').focus({preventScroll:true});});
  el('measureChangeMember').addEventListener('click',()=>{if(running||databaseBusy)return;setFocus(false,false);document.querySelector('.app-nav [data-go=members]').click();el('memberSearch').focus();});
  focus.addEventListener('click',()=>setFocus(!document.body.classList.contains('measure-focus')));
  next.addEventListener('click',()=>{
    if (running || databaseBusy || next.hidden) return;
    el('measureTarget').value = el('measureTarget').value === 'left'?'right':'left';
    resetMeasurement();
    el('measureMessage').textContent = '반대쪽 발 측정 준비 완료. 시작 버튼을 눌러 주세요.';
    el('startBtn').focus({preventScroll:true});
  });
  resultButton.addEventListener('click',()=>{
    if (running || databaseBusy || resultButton.disabled) return;
    setFocus(false,false);
    calculate();
    const heading = el('assessmentResultHeading');
    heading.focus({preventScroll:true}); heading.scrollIntoView({block:'start'});
  });
  // Original functions are still responsible for measurements and database changes.
  const oldControls = updateControls;
  updateControls = function(){ oldControls(); syncMeasureUI(); };
  const oldClear = clearAssessmentInputs;
  clearAssessmentInputs = function(){ oldClear(); syncMeasureUI(); };
  const oldApply = applyMeasurement;
  applyMeasurement = function(){ oldApply(); syncMeasureUI(); };
  const oldRender = renderMembers;
  renderMembers = function(){ oldRender(); syncMeasureUI(); };
  const oldStage = selectStage;
  selectStage = function(index){ if (running) return; oldStage(index); syncMeasureUI(); };
  ['leftTime','leftError','rightTime','rightError','total'].forEach(id=>el(id).addEventListener('input',syncMeasureUI));
  el('measureTarget').addEventListener('change',syncMeasureUI);
  el('memberSelect').addEventListener('change',syncMeasureUI);
  syncMeasureUI();
})();

// 10-3: read-only dashboard and member directory; existing DB owns all writes.
(() => {
  const byId = id => database.members.find(m => m.id === id);
  const dateLabel = value => new Date(value).toLocaleString('ko-KR');
  const latestFirst = (a,b) => Date.parse(b.date)-Date.parse(a.date);
  const localDay = value => new Date(value).toDateString();
  const avg = r => r.right ? (r.left.accuracy+r.right.accuracy)/2 : r.left.accuracy;
  const node = (parent,tag,text,cls) => addText(parent,tag,text,cls);
  function action(parent,label,fn,cls='secondary') {
    const b = node(parent,'button',label,cls); b.type='button'; b.addEventListener('click',fn); return b;
  }
  function idle() {
    if (running || databaseBusy) { alert('운동 측정 또는 저장 작업을 먼저 종료하세요.'); return false; }
    return true;
  }
  function go(view) { document.querySelector('.app-nav [data-go="'+view+'"]').click(); }
  function choose(id) {
    if (!idle() || !byId(id)) return false;
    if (id === activeMemberId) return true;
    if (['leftTime','leftError','rightTime','rightError'].some(k=>el(k).value!=='')) {
      if (!confirm('회원 변경 시 현재 평가 입력값이 초기화됩니다. 필요한 기록을 저장했나요?')) return false;
    }
    el('memberSelect').value=id;
    el('memberSelect').dispatchEvent(new Event('change',{bubbles:true}));
    return activeMemberId===id;
  }
  function openHistory(id, reset=false) {
    if (!choose(id)) return;
    if (reset) { el('historyStageFilter').value='all'; el('historyModeFilter').value='all'; filterHistory(); }
    go('members'); el('memberHistoryHeading').focus({preventScroll:true}); el('memberHistoryHeading').scrollIntoView({block:'start'});
  }
  function summarize(parent,r) {
    node(parent,'strong','Level '+r.level+' · '+r.exercise,'record-title');
    node(parent,'p',dateLabel(r.date)+' · '+(r.mode==='single'?'한 발':'양발')+' · '+r.total+'회'+(r.mode==='single'?'/측':''),'small-text');
    node(parent,'p',(r.right?'평균 정확도 ':'정확도 ')+percent(avg(r))+(r.right?' · 시간 비대칭률 '+percent(r.timeAsymmetry):' · '+r.left.time.toFixed(2)+'초'),'record-metric');
  }
  function renderHome() {
    const member=byId(activeMemberId), records=getMemberRecords(), summary=el('homeMemberSummary'), recent=el('recentRecords');
    el('todayCount').textContent=storageReady?database.records.filter(r=>localDay(r.date)===localDay(Date.now())).length:'—';
    el('selectedCount').textContent=storageReady&&member?records.length:'—';
    el('homeMemberHistory').disabled=!member||!storageReady;
    el('homeMemberAnalysis').disabled=!member||!records.length||!storageReady;
    el('homeStart').textContent=member?'평가 시작 →':'회원 선택하고 평가 시작 →';
    summary.replaceChildren(); recent.replaceChildren();
    if (!storageReady) { node(summary,'p','저장소 상태를 먼저 확인하세요.'); node(recent,'p','기록 조회 불가'); return; }
    if (!member) node(summary,'p','회원을 선택하면 최근 평가가 표시됩니다.','small-text');
    else { node(summary,'h4',member.name,'selected-name'); if(records.length) summarize(summary,records[0]); else node(summary,'p','아직 저장된 평가가 없습니다.','small-text'); }
    const list=[...database.records].sort(latestFirst).slice(0,5);
    if(!list.length) node(recent,'p','아직 저장된 평가가 없습니다.','small-text');
    list.forEach(r=>{
      const card=node(recent,'article','','directory-card');
      node(card,'h4',byId(r.memberId)?.name||'회원','selected-name'); summarize(card,r);
      action(card,'회원 기록 보기 →',()=>openHistory(r.memberId,true));
    });
  }
  let showDirectoryAll=false;
  function renderDirectory() {
    const parent=el('memberDirectory'), query=el('memberSearch').value.trim().normalize('NFC').toLocaleLowerCase('ko-KR');
    parent.replaceChildren();
    const toggle=el('toggleMemberDirectory');
    toggle.textContent=(showDirectoryAll?'전체 회원 접기':'전체 회원 보기')+' ('+database.members.length+'명)';
    toggle.setAttribute('aria-expanded',String(showDirectoryAll||!!query));
    toggle.hidden=!!query;
    el('memberSort').disabled=!query&&!showDirectoryAll;
    if(!storageReady) { el('memberSearchStatus').textContent='저장소 상태를 먼저 확인하세요.'; return; }
    if(!query&&!showDirectoryAll){el('memberSearchStatus').textContent=database.members.length?'이름 또는 번호로 검색하세요.':'등록된 회원이 없습니다. 아래에서 등록하세요.';return;}
    const stats=new Map(database.members.map(m=>[m.id,{count:0,last:null}]));
    database.records.forEach(r=>{ const s=stats.get(r.memberId); if(s){s.count++; if(!s.last||Date.parse(r.date)>Date.parse(s.last))s.last=r.date;} });
    const nameOrder=(a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true})||a.id.localeCompare(b.id);
    const last=m=>stats.get(m.id).last?Date.parse(stats.get(m.id).last):-Infinity;
    const sort=el('memberSort').value;
    const members=database.members.filter(m=>m.name.normalize('NFC').toLocaleLowerCase('ko-KR').includes(query)).sort((a,b)=>{
      if(sort==='recent'&&last(a)!==last(b))return last(b)-last(a);
      if(sort==='count'&&stats.get(a.id).count!==stats.get(b.id).count)return stats.get(b.id).count-stats.get(a.id).count;
      return nameOrder(a,b);
    });
    el('memberSearchStatus').textContent=members.length+' / '+database.members.length+'명';
    if(!members.length) node(parent,'p',query?'검색 결과가 없습니다.':'신규 회원을 등록해 주세요.','small-text');
    members.forEach(m=>{
      const selected=m.id===activeMemberId, s=stats.get(m.id), card=node(parent,'article','','directory-card'+(selected?' member-selected':''));
      node(card,'h4',m.name,'selected-name'); if(selected)node(card,'p','현재 평가 대상','selected-label');
      node(card,'p','평가 '+s.count+'건 · '+(s.last?'최근 '+dateLabel(s.last):'평가 기록 없음'),'small-text');
      const row=node(card,'div','','quick-actions');
      action(row,selected?'선택됨':'회원 선택',()=>choose(m.id)).disabled=selected;
      action(row,'평가 시작',()=>{if(choose(m.id))go('assessment');},'');
      action(row,'기록 보기',()=>openHistory(m.id,true));
    });
  }
  let filterMember=null;
  function filterHistory() {
    if(filterMember!==activeMemberId) { filterMember=activeMemberId; el('historyStageFilter').value='all';el('historyModeFilter').value='all'; }
    const stage=el('historyStageFilter').value,mode=el('historyModeFilter').value,records=getMemberRecords();
    const cards=[...el('historyList').querySelectorAll('.history-card')]; let shown=0;
    cards.forEach((card,i)=>{const r=records[i];const visible=!!r&&(stage==='all'||String(r.level)===stage)&&(mode==='all'||r.mode===mode);card.hidden=!visible;if(visible)shown++;});
    el('historyFilterStatus').textContent=shown+' / '+records.length+'건 · 기록 목록만 필터링';
    el('historyEmpty').hidden=!records.length||shown>0;
    const member=byId(activeMemberId);
    el('historyMemberName').textContent=member?member.name+' · 전체 '+records.length+'건':'회원을 선택하세요.';
    el('deleteMemberHint').textContent=member?'삭제 대상: '+member.name+' · 전체 평가 '+records.length+'건':'삭제할 회원을 먼저 선택하세요.';
    el('deleteSelectedMember').disabled=!member||!storageReady;
  }
  function refresh(){renderHome();renderDirectory();filterHistory();}
  const previous=renderHistory;
  renderHistory=function(){previous();refresh();};
  el('toggleMemberDirectory').addEventListener('click',()=>{showDirectoryAll=!showDirectoryAll;renderDirectory();});
  el('memberSearch').addEventListener('input',()=>{showDirectoryAll=false;renderDirectory();});el('memberSort').addEventListener('change',renderDirectory);
  ['historyStageFilter','historyModeFilter'].forEach(id=>el(id).addEventListener('change',filterHistory));
  el('homeStart').addEventListener('click',()=>{if(!idle())return;go(activeMemberId?'assessment':'members');if(!activeMemberId)el('memberSearch').focus();});
  el('homeMemberHistory').addEventListener('click',()=>openHistory(activeMemberId,true));
  el('homeMemberAnalysis').addEventListener('click',()=>{if(idle()&&activeMemberId)go('analysis');});
  refresh();
})();


// 10-5: optional Screen Wake Lock; only while measuring.
(() => {
  const toggle=el('keepAwake'), status=el('wakeStatus'), notice=el('measurementInterruption');
  const supported=window.isSecureContext && typeof navigator.wakeLock?.request==='function';
  let sentinel=null, pending=false, generation=0, wasRunning=false;
  const wanted=()=>supported && toggle.checked && running && document.visibilityState==='visible';
  const report=text=>{status.textContent=text;};
  function release(){generation++;const old=sentinel;sentinel=null;if(old&&!old.released)Promise.resolve(old.release()).catch(()=>{});}
  async function sync(){
    if(!supported){report('화면 유지 미지원 · 스톱워치는 사용 가능');return;}
    if(!wanted()){release();report(!toggle.checked?'화면 유지 꺼짐':running?'화면 유지 일시 해제':'측정 시작 시 화면 유지 요청');return;}
    if(sentinel&&!sentinel.released){report('화면 유지 중');return;}
    if(pending)return;
    pending=true;const id=++generation;report('화면 유지 요청 중…');
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(id!==generation||!wanted()){if(!lock.released)await lock.release();return;}
      sentinel=lock;lock.addEventListener('release',()=>{if(sentinel!==lock)return;sentinel=null;report('화면 유지 해제됨 · 기기 상태 확인');});
      report(lock.released?'화면 유지 해제됨 · 기기 상태 확인':'화면 유지 중');
    }catch(e){if(id===generation&&wanted())report('화면 유지 요청 실패 · 스톱워치는 계속 사용 가능');}
    finally{pending=false;if(id!==generation&&wanted())sync();}
  }
  const previous=updateControls;
  updateControls=function(){previous();if(wasRunning!==running){wasRunning=running;if(running){notice.hidden=true;if(typeof clearAIAnalysis==="function")clearAIAnalysis();}sync();}};
  toggle.disabled=!supported;toggle.addEventListener('change',sync);
  document.addEventListener('visibilitychange',()=>{if(running&&document.visibilityState!=='visible')notice.hidden=false;sync();});
  window.addEventListener('pagehide',()=>{if(running)notice.hidden=false;release();});
  window.addEventListener('pageshow',sync);sync();
})();
