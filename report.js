// STEP-DIAL 15-storage-1 | Read-only report and CSV exports, no network dependency.
(() => {
  const preview=el('reportPreview'), printRoot=el('reportPrint'), status=el('exportStatus');
  const include=el('exportIdentity'), scope=el('csvScope');
  const reportScope=el('reportScope'),from=el('reportFrom'),to=el('reportTo'),rangeStatus=el('reportRangeStatus');
  const MAX_FILE_ROWS=500;
  let preparedPDF=null;
  const scopeNames={latest:'최신 평가 요약',recent10:'최근 10회',recent30:'최근 30회',period:'기간별 평가',all:'동일 조건 전체 기록'};
  function localDate(value){const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
  function selection(){const all=getAnalyticsRecords(),kind=reportScope.value;let rows=all,error='';
    if(kind==='latest')rows=all.slice(-1);else if(kind==='recent10')rows=all.slice(-10);else if(kind==='recent30')rows=all.slice(-30);else if(kind==='period'){
      if(!from.value||!to.value||from.value>to.value){rows=[];error='유효한 시작일과 종료일을 선택하세요.';}else rows=all.filter(r=>{const day=localDate(r.date);return day>=from.value&&day<=to.value;});}
    return {all,rows,error,label:scopeNames[kind]||scopeNames.recent30};}
  function fileLimit(sel){return sel.rows.length>MAX_FILE_ROWS?'PDF 직접 생성 제한: '+sel.rows.length+'건 (최대 '+MAX_FILE_ROWS+'건 및 60페이지). 출력 범위를 줄이거나 기존 브라우저 인쇄 / 전체 CSV를 이용하세요.':'';}
  function updateRange(sel=selection()){el('reportPeriod').hidden=reportScope.value!=='period';rangeStatus.textContent=sel.error||('출력 '+sel.rows.length.toLocaleString('ko-KR')+'건 / 동일 조건 '+sel.all.length.toLocaleString('ko-KR')+'건'+(fileLimit(sel)?' · '+fileLimit(sel):''));rangeStatus.classList.toggle('report-warning',!!(sel.error||fileLimit(sel)));return sel;}
  let lastStorageRaw, lastStorageReady;
  function updateStorageEstimate(){if(lastStorageRaw===storageSnapshot&&lastStorageReady===storageReady)return;lastStorageRaw=storageSnapshot;lastStorageReady=storageReady;const target=el('storageEstimate');if(!storageReady){target.textContent='저장소 상태를 먼저 확인하세요.';return;}const bytes=new TextEncoder().encode(storageSnapshot||'').length;target.textContent='회원 '+database.members.length.toLocaleString('ko-KR')+'명 · 평가 '+database.records.length.toLocaleString('ko-KR')+'건 · UTF-8 환산 '+(bytes/1048576).toFixed(2)+' MiB ('+bytes.toLocaleString('ko-KR')+' B)'+(bytes>=3*1048576?' · 데이터가 커지고 있습니다. 암호화 백업을 권장합니다.':'');target.classList.toggle('report-warning',bytes>=3*1048576);}

  function clearPrepared(){preparedPDF=null;el('saveReportPDF').disabled=true;el('downloadReportPDF').disabled=true;el('prepareReportPDF').disabled=true;}
  function preparePDF(){if(!current()||preview.hidden)return;clearPrepared();el('prepareReportPDF').disabled=false;try{const sel=selection(),m=member();if(!m||!sel.rows.length){notify(sel.error||'출력할 기록이 없습니다.');return;}const limit=fileLimit(sel);if(limit){notify(limit);return;}if(include.checked&&!confirm('이름 및 평가 일시가 포함된 PDF를 준비할까요?'))return;const blob=SDPdf.report(buildReport(sel,m));preparedPDF=new File([blob],'STEP-DIAL_report.pdf',{type:'application/pdf'});el('saveReportPDF').disabled=false;el('downloadReportPDF').disabled=false;notify('PDF 파일 준비 완료 · '+sel.rows.length+'건 · '+(include.checked?'이름·평가 일시 포함 · ':'이름·평가 일시 제외 · ')+'공유 / 파일에 저장 버튼을 누르세요.');}catch(e){notify('PDF 준비 실패: '+e.message+' · 출력 범위를 줄이거나 기존 브라우저 인쇄를 이용하세요.');}}
  function exportPrepared(download=false){if(!current()||!preparedPDF||preview.hidden)return;if(download){SDPdf.download(preparedPDF);notify('다운로드 요청 완료. 파일 앱에서 확인하세요.');}else SDPdf.save(preparedPDF,notify);}
  el('prepareReportPDF').addEventListener('click',preparePDF);el('saveReportPDF').addEventListener('click',()=>exportPrepared());el('downloadReportPDF').addEventListener('click',()=>exportPrepared(true));
  const make=(parent,tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;parent.appendChild(n);return n;};
  const format=(v,unit='')=>Number.isFinite(v)?v.toFixed(2)+unit:'산출 불가';
  const avgTime=meanTime;
  const dateLabel=r=>new Date(r.date).toLocaleString('ko-KR');
  const member=()=>database.members.find(m=>m.id===activeMemberId);
  const alias=m=>'회원 '+String(database.members.indexOf(m)+1).padStart(3,'0');
  const identity=m=>include.checked?m.name:alias(m);
  const modeLabel=r=>r.mode==='single'?'한 발':'양발';
  const notify=t=>{status.textContent=t;};
  function current(){
    if(running||databaseBusy||privacyBusy){notify('측정 및 저장을 먼저 종료하세요.');return false;}
    if(!storageReady){notify('저장소 상태를 먼저 확인하세요.');return false;}
    if(!databaseIsCurrent()){notify('다른 창에서 변경된 데이터가 있습니다. 새로고침 후 시도하세요.');return false;}
    return true;
  }
  function clear(){clearPrepared();preview.replaceChildren();preview.hidden=true;el('printReport').disabled=true;printRoot.replaceChildren();document.body.classList.remove('report-print-ready');}
  function table(parent,headers,rows){const wrap=make(parent,'div',undefined,'report-table-wrap'),t=make(wrap,'table');const th=make(make(t,'thead'),'tr');headers.forEach(h=>{const x=make(th,'th',h);x.scope='col';});const body=make(t,'tbody');rows.forEach(row=>{const tr=make(body,'tr');row.forEach(v=>make(tr,'td',String(v)));});return t;}
  function metric(parent,label,value){const cell=make(parent,'div',undefined,'report-metric');make(cell,'span',label);make(cell,'strong',value);}
  function accuracyChart(parent,records){
    const chartRecords=records.slice(-10),single=!!records[0].right,wrap=make(parent,'div',undefined,'report-chart');
    make(wrap,'h3','착지 정확도 추세');
    make(wrap,'p','최근 '+chartRecords.length+'건 / 출력 범위 '+records.length+'건 · '+(single?'왼발 실선 / 오른발 점선':'양발 실선'),'report-note');
    const svg=svgElement('svg',{viewBox:'0 0 620 180',role:'img','aria-label':'최근 착지 정확도 추세 그래프'});wrap.appendChild(svg);
    const x=i=>chartRecords.length===1?330:55+i*545/(chartRecords.length-1),y=v=>145-v*1.22;
    [0,25,50,75,100].forEach(v=>{svg.appendChild(svgElement('line',{x1:55,y1:y(v),x2:600,y2:y(v),stroke:'#d4dee8'}));svg.appendChild(svgElement('text',{x:46,y:y(v)+4,'text-anchor':'end','font-size':12,fill:'#455b71'},v+'%'));});
    const lines=[{side:'left',color:'#235d9b',dash:''}];if(single)lines.push({side:'right',color:'#17766e',dash:'7 5'});
    lines.forEach(s=>{const pts=chartRecords.map((r,i)=>[x(i),y(r[s.side].accuracy)]);svg.appendChild(svgElement('polyline',{points:pts.map(p=>p.join(',')).join(' '),fill:'none',stroke:s.color,'stroke-width':3,'stroke-dasharray':s.dash}));pts.forEach(p=>svg.appendChild(svgElement('circle',{cx:p[0],cy:p[1],r:3.5,fill:s.color})));});
    chartRecords.forEach((r,i)=>svg.appendChild(svgElement('text',{x:x(i),y:166,'text-anchor':'middle','font-size':12,fill:'#455b71'},(records.length-chartRecords.length+i+1)+'차')));
  }
  function buildReport(sel,m){
    const records=sel.rows;
    const latest=records.at(-1),single=!!latest.right,prev=el('comparisonBaseline').value==='previous',base=prev&&records.length>1?records.at(-2):records[0];
    const paper=document.createElement('article');paper.className='report-paper';
    const head=make(paper,'header',undefined,'report-head');make(head,'div','STEP-DIAL','report-brand');make(head,'div','HUMAN PERFORMANCE SYSTEM','report-kicker');
    make(paper,'h2','운동 수행능력 평가 보고서');
    const meta=make(paper,'div',undefined,'report-meta');make(meta,'p','평가 대상: '+identity(m));make(meta,'p','Level '+latest.level+' · '+latest.exercise+' · '+modeLabel(latest)+' · '+latest.total+'회'+(single?'/측':''));
    make(meta,'p','배치: '+layoutLabel(latest)+(layoutId(latest)?' · 경로 등 기타 조건 확인':' · 실제 배치 일치 미확인'));make(meta,'p','출력 범위: '+sel.label+' · '+records.length+'건 / 동일 조건 전체 '+sel.all.length+'건'+(include.checked?' · '+dateLabel(records[0])+' ~ '+dateLabel(latest):''));
    if(legacyRecordCount(records)) make(paper,'p',SD_LEGACY_WARNING+' 원본 측정값은 JSON 및 CSV로 확인하세요.','report-note');
    make(paper,'h3','최신 평가 요약');const metrics=make(paper,'div',undefined,'report-metrics');
    metric(metrics,single?'평균 정확도':'정확도',format(meanAccuracy(latest),'%'));metric(metrics,single?'평균 수행시간':'수행시간',format(avgTime(latest),'초'));
    if(single){metric(metrics,'시간 비대칭률',format(latest.timeAsymmetry,'%'));metric(metrics,'정확도 비대칭률',format(latest.accuracyAsymmetry,'%'));}else metric(metrics,'착지 실패',latest.left.error+'회');
    make(paper,'h3','최신 측정 상세');const sideRow=(s,label)=>[label,format(s.time,'초'),s.error+'회',format(s.accuracy,'%')];
    table(paper,['구분','시간','실패','정확도'],[sideRow(latest.left,single?'왼발':'양발'),...(single?[sideRow(latest.right,'오른발')]:[])]);
    make(paper,'h3',prev?'출력 범위 내 직전 평가 대비 변화':'출력 범위 내 최초 평가 대비 변화');
    if(records.length<2)make(paper,'p','출력 범위 내 평가 2건 이상부터 비교할 수 있습니다.','report-note');
    else {const delta=(v,b,unit)=>Number.isFinite(v)&&Number.isFinite(b)?((v-b)>0?'+':'')+(v-b).toFixed(2)+unit:'산출 불가';const rows=[['정확도',format(meanAccuracy(base),'%'),format(meanAccuracy(latest),'%'),delta(meanAccuracy(latest),meanAccuracy(base),'%p')],['수행시간',format(avgTime(base),'초'),format(avgTime(latest),'초'),delta(avgTime(latest),avgTime(base),'초')]];if(single){rows.push(['시간 비대칭률',format(base.timeAsymmetry,'%'),format(latest.timeAsymmetry,'%'),delta(latest.timeAsymmetry,base.timeAsymmetry,'%p')],['정확도 비대칭률',format(base.accuracyAsymmetry,'%'),format(latest.accuracyAsymmetry,'%'),delta(latest.accuracyAsymmetry,base.accuracyAsymmetry,'%p')]);}table(paper,['지표','기준','최신','변화'],rows);}
    const reassess=reassessmentCompare(records.length>1?base:null,latest);
    make(paper,"p",reassessmentText(reassess),"report-note");
    accuracyChart(paper,records);
    make(paper,'h3','출력 범위 내 평가 기록');
    const headers=['회차',...(include.checked?['평가 일시']:[]),...(single?['좌 시간(초)','우 시간(초)','좌 실패','우 실패','좌 정확도(%)','우 정확도(%)','시간 비대칭(%)','정확도 비대칭(%)']:['시간(초)','실패','정확도(%)'])];
    const rows=records.map((r,i)=>[i+1,...(include.checked?[dateLabel(r)]:[]),...(single?[format(r.left.time),format(r.right.time),r.left.error,r.right.error,format(r.left.accuracy),format(r.right.accuracy),format(r.timeAsymmetry),format(r.accuracyAsymmetry)]:[format(r.left.time),r.left.error,format(r.left.accuracy)])]);table(paper,headers,rows);
    make(paper,'p','해석 안내: 같은 단계·평가 유형·지정 착지 횟수·기록된 배치에서 선택한 출력 범위 내 기록만 비교했습니다. 회차는 출력 범위 내 순서입니다. 시간과 정확도는 함께 해석하며, 비대칭률은 |좌−우|/max(좌,우)×100으로 계산합니다. 양측 정확도가 0이면 정확도 비대칭률은 산출 불가입니다.','report-note');
    make(paper,'p','운동 지도 참고용 · 임상 진단 및 자동 운동 단계 상승 판정에 사용하지 않습니다. 변화량은 측정오차나 통계적 유의성을 반영하지 않습니다.','report-footer');return paper;
  }
  function refresh(){clear();updateStorageEstimate();const sel=updateRange();const hasRecords=!!(storageReady&&member()&&sel.rows.length);el('previewReport').disabled=!hasRecords;el('downloadCSV').disabled=!storageReady||!database.records.length;notify(sel.error||(hasRecords?'선택한 출력 범위 '+sel.rows.length+'건 · 보고서를 미리보세요.':'보고서: 회원 및 선택 범위의 저장 평가가 필요합니다.'));}
  function previewReport(){if(!current())return;const sel=updateRange(),m=member();if(!m||!sel.rows.length){notify(sel.error||'보고서에 포함할 저장 기록이 없습니다.');return;}clear();preview.appendChild(buildReport(sel,m));preview.hidden=false;el('printReport').disabled=false;el('prepareReportPDF').disabled=false;notify(fileLimit(sel)||'미리보기 확인 후 PDF 파일 준비 → 공유 / 파일에 저장을 누르세요.');}
  function printReport(){if(!current())return;const sel=selection(),m=member();if(!m||!sel.rows.length||preview.hidden)return;if(fileLimit(sel)&&!confirm('대량 보고서는 브라우저 인쇄 시간이 길어질 수 있습니다. '+sel.rows.length+'건을 인쇄할까요?'))return;if(include.checked&&!confirm('이름 및 평가 일시가 포함된 PDF를 저장/인쇄할까요?'))return;printRoot.replaceChildren(buildReport(sel,m));document.body.classList.add('report-print-ready');try{window.print();}catch(e){document.body.classList.remove('report-print-ready');printRoot.replaceChildren();notify('인쇄 창을 열지 못했습니다. 브라우저의 인쇄 기능을 확인하세요.');}}
  // Quote every text field, neutralize spreadsheet formula prefixes, preserve numeric cells.
  function csvCell(v){if(v===null||v===undefined)return '';if(typeof v==='number')return Number.isFinite(v)?String(v):'';let s=String(v);if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
  function csvRows(){const s=scope.value;let list=s==='all'?[...database.records]:s==='member'?getMemberRecords():getAnalyticsRecords();list.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));const ids=new Map(database.members.map((m,i)=>[m.id,{m,alias:'회원 '+String(i+1).padStart(3,'0')} ]));const headers=['member_alias',...(include.checked?['member_name','assessment_datetime_iso']:[]),'level','exercise','mode','landings_per_side_or_bilateral','bilateral_or_left_time_s','bilateral_or_left_failures','bilateral_or_left_accuracy_pct','right_time_s','right_failures','right_accuracy_pct','mean_accuracy_pct','mean_time_s','time_asymmetry_pct','accuracy_asymmetry_pct','layout_id'];const rounded=v=>Number.isFinite(v)?Number(v.toFixed(2)):null;
    const rows=list.map(r=>{const a=ids.get(r.memberId);return [a.alias,...(include.checked?[a.m.name,r.date]:[]),r.level,r.exercise,r.mode,r.total,r.left.time,r.left.error,rounded(r.left.accuracy),r.right?.time??null,r.right?.error??null,rounded(r.right?.accuracy),rounded(meanAccuracy(r)),rounded(avgTime(r)),rounded(r.timeAsymmetry),rounded(r.accuracyAsymmetry),layoutId(r)];});return {headers,rows};}
  function exportCSV(){if(!current()){el('csvStatus').textContent=status.textContent;return;}const {headers,rows}=csvRows();if(!rows.length){el('csvStatus').textContent='선택한 범위에 내보낼 기록이 없습니다.';return;}if((include.checked||scope.value==='all')&&!confirm("선택 범위 CSV에는 개인을 식별할 수 있는 평가 데이터가 포함될 수 있습니다. 다운로드할까요?"))return;const csv='\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='STEP-DIAL_'+scope.value+'_'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);el('csvStatus').textContent='CSV '+rows.length+'건 다운로드 요청 완료. 저장된 파일을 확인하세요.';}
  el('previewReport').addEventListener('click',previewReport);el('printReport').addEventListener('click',printReport);el('downloadCSV').addEventListener('click',exportCSV);include.addEventListener('change',()=>{clear();notify('개인정보 포함 설정이 변경되었습니다. 보고서를 다시 미리보세요.');});
  window.addEventListener('afterprint',()=>{document.body.classList.remove('report-print-ready');printRoot.replaceChildren();});
  window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY||e.key===null){clear();el('storageEstimate').textContent='저장소 변경 감지 · 새로고침 후 확인하세요.';notify('저장소 변경 감지 · 새로고침 후 내보내세요.');}});
  const original=renderAnalytics;renderAnalytics=function(){original();refresh();};
  const oldHistory=renderHistory;renderHistory=function(){include.checked=false;scope.value="condition";el("csvStatus").textContent="";reportScope.value="recent30";from.value="";to.value="";oldHistory();};
  scope.addEventListener("change",()=>{include.checked=false;clear();notify("CSV 범위 변경 · 개인정보 포함 설정을 다시 확인하세요.");el('csvStatus').textContent='CSV 범위 변경 · 개인정보 포함 설정을 다시 확인하세요.';});
  [reportScope,from,to].forEach(node=>node.addEventListener('change',()=>{include.checked=false;refresh();}));
  ['analyticsFilter','comparisonBaseline'].forEach(id=>el(id).addEventListener('change',refresh));refresh();
})();
