/* Hangeul Party 2.0 browser controller. Dynamic text is inserted via textContent, never HTML. */
(function app(C,E){
 "use strict";
 const $=id=>document.getElementById(id);
 const storageKey="sarang-hangeul-party-v2";
 const defs=E.TEAM_DEFS;
 const stages=["0반 · 듣기와 글자 인식","1반 · 한글 첫걸음","2반 · 읽기와 문장","3반 · 심화 독해","4반 · 논술과 사고력"];
 const categories=Object.fromEntries(C.categories.map(c=>[c.id,c]));
 const labelKind={correct:"정답",partial:"부분 정답",wrong:"오답",skipped:"미채점"};
 let ss=null,saved=null,teamCount=2,nameDraft=defs.map(t=>t.name+"팀"),teacher=null;
 let toastTimer=0,gameTimer={key:"",duration:0,left:0,deadline:0,running:false},wheelGeneration=0;
 const state=()=>ss?.state;
 const format=n=>Number(n).toLocaleString("ko-KR");
 const signed=n=>(n>0?"+":"")+format(n);
 const def=id=>defs.find(x=>x.id===id)||defs[0];
 const teamName=id=>state()?.teams.find(t=>t.id===id)?.name||def(id).name+"팀";
 const names=()=>state().teams.map(t=>t.name);
 const node=(tag,cls="",text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=String(text);return e;};
 const add=(parent,...children)=>{for(const c of children.flat(Infinity)){if(c===null||c===undefined||c===false)continue;parent.append(c instanceof Node?c:document.createTextNode(String(c)));}return parent;};
 const button=(text,fn,cls="btn",disabled=false,id)=>{const b=node("button",cls,text);b.type="button";b.disabled=!!disabled;if(id)b.id=id;b.addEventListener("click",fn);return b;};
 function image(id,cls="",alt=""){const e=node("img",cls);e.src=def(id).asset;e.alt=alt;e.draggable=false;return e;}
 function theme(el,id){const t=def(id);el.style.setProperty("--team-color",t.color);el.style.setProperty("--team-dark",t.dark);el.dataset.guardian=t.id;return el;}
 function select(options,value,id){const e=node("select");if(id)e.id=id;for(const [v,t] of options){const o=node("option","",t);o.value=String(v);e.append(o);}e.value=String(value);return e;}
 function field(label,el){return add(node("label"),node("span","",label),el);}
 function number(value,min,max,step=1,id){const e=node("input");e.type="number";e.min=String(min);e.max=String(max);e.step=String(step);e.value=String(value);if(id)e.id=id;return e;}
 function input(value="",id){const e=node("input");e.type="text";e.value=value;e.maxLength=100;if(id)e.id=id;return e;}
 function textArea(value,id){const e=node("textarea");e.value=value;e.rows=3;e.maxLength=1000;if(id)e.id=id;return e;}
 function row(...children){return add(node("div","btn-row"),children);}
 function errBox(id){const e=node("p","error");e.id=id;e.setAttribute("role","alert");return e;}
 function dialogTitle(text,id="questionTitle"){const e=node("h2","dialog-title",text);e.id=id;e.tabIndex=-1;return e;}
 function flash(message){
  const active=$("teacherDialog").open?$("teacherError"):$("questionDialog").open?$("questionError"):null;
  if(active){active.textContent=message;active.scrollIntoView({block:"nearest"});return;}
  const t=$("toast");t.textContent=message;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true;},3800);
 }
 function showDialog(d){if(!d.open){if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}}
 function closeDialog(d){if(d.open){if(typeof d.close==="function")d.close();else d.removeAttribute("open");}}
 function getSaved(){
  try{const x=JSON.parse(localStorage.getItem(storageKey)||"null");
   if(x?.state?.version===2&&Array.isArray(x.state.board)&&x.state.board.length&&Array.isArray(x.state.teams)&&x.state.teams.length>=2&&Array.isArray(x.state.review)&&Array.isArray(x.state.log)&&["board","question","reward","wheel","feedback","final","results"].includes(x.state.phase))return {state:x.state,history:Array.isArray(x.history)?x.history:[]};
  }catch{}return null;
 }
 function persist(){
  if(!ss)return;
  try{localStorage.setItem(storageKey,JSON.stringify(ss));}
  catch{try{localStorage.setItem(storageKey,JSON.stringify({state:ss.state,history:[]}));}catch{/* Storage may be disabled in an embedded browser. */}}
 }
 function dispatch(action,{closePanel=false}={}){
  try{ss=E.execute(ss,action);persist();if(closePanel)closeTeacher();render();return true;}
  catch(e){flash(e.message||"작업을 완료하지 못했습니다.");return false;}
 }
 function undo(){
  try{ss=E.undo(ss);persist();closeTeacher();gameTimer.key="";render();flash("직전 작업을 되돌렸습니다.");}
  catch(e){flash(e.message);}
 }
 function setCount(n){
  document.querySelectorAll("#teamInputs input").forEach((e,i)=>{nameDraft[i]=e.value;});teamCount=n;
  document.querySelectorAll("#teamCountButtons button").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.count===n)));
  $("teamInputs").replaceChildren();
  for(let i=0;i<n;i++){const t=defs[i],e=input(nameDraft[i],`teamName${i}`);e.maxLength=24;e.addEventListener("input",()=>{nameDraft[i]=e.value;});const r=theme(node("div","team-input-row"),t.id);add(r,image(t.id,"",t.name+" 캐릭터"),field(t.name+" · "+t.hanja,e));$("teamInputs").append(r);}
 }
 function selectedIds(){return [...$("categoryList").querySelectorAll("input:checked")].map(x=>x.value);}
 function summary(){
  const level=+$( "level").value,adjust=+$("adjust").value,actual=C.levelFor(level,adjust);
  $("effectiveLevel").textContent="실제 출제 수준: "+stages[actual]+(level+adjust!==actual?" (0~4반 범위 내 조정)":"");
  $("setupSummary").textContent=selectedIds().length+"개 영역 × "+$("rows").value+"단계 = "+(selectedIds().length*+$("rows").value)+"문제";
 }
 function applyPreset(name){
  const preset={quick:{rows:3,ids:["vocab","writing","culture"],seconds:45},standard:{rows:4,ids:["vocab","writing","reading","culture"],seconds:30},full:{rows:5,ids:C.categories.map(x=>x.id),seconds:30}}[name];
  if(!preset)return;
  $("rows").value=String(preset.rows);$("seconds").value=String(preset.seconds);
  $("categoryList").querySelectorAll("input").forEach(x=>x.checked=preset.ids.includes(x.value));
  $("presetButtons").querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.preset===name)));summary();
 }
 function setupConfig(){return {level:+$("level").value,adjust:+$("adjust").value,categoryIds:selectedIds(),rows:+$("rows").value,seconds:+$("seconds").value,autoTurn:$("autoTurn").checked,steal:$("steal").checked,powers:$("powers").checked,roulette:$("roulette").checked,final:$("finalEnabled").checked};}
 function fillSetup(s){
  const a=s.settings;for(const k of ["level","adjust","rows","seconds"])$(k).value=String(a[k]);
  for(const k of ["autoTurn","steal","powers","roulette"])$(k).checked=a[k];$("finalEnabled").checked=a.final;
  $("categoryList").querySelectorAll("input").forEach(x=>x.checked=a.categoryIds.includes(x.value));
  nameDraft=defs.map((t,i)=>s.teams[i]?.name||t.name+"팀");$("teamInputs").replaceChildren();setCount(s.teams.length);summary();
 }
 function reset(){
  if(!confirm("현재 게임을 종료하고 새 게임을 설정할까요? 현재 진행 기록은 복습 메뉴에서 저장할 수 있습니다."))return;
  const old=state();closeTeacher();closeDialog($("questionDialog"));if(old)fillSetup(old);
  ss=null;saved=null;gameTimer.key="";gameTimer.running=false;wheelGeneration++;try{localStorage.removeItem(storageKey);}catch{}
  $("game").hidden=true;$("setup").hidden=false;$("resumeButton").hidden=true;window.scrollTo(0,0);
 }
 function initSetup(){
  const l=$("categoryList");
  for(const c of C.categories){const chk=node("input");chk.type="checkbox";chk.value=c.id;chk.checked=true;chk.addEventListener("change",()=>{$("presetButtons").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed","false"));summary();});add(l,add(node("label","category-option"),node("span","category-symbol",c.icon),node("span","",c.name),chk));}
  $("teamCountButtons").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>setCount(+b.dataset.count)));
  $("presetButtons").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>applyPreset(b.dataset.preset)));
  for(const id of ["level","adjust","rows"])$(id).addEventListener("change",summary);
  setCount(2);applyPreset("standard");saved=getSaved();$("resumeButton").hidden=!saved;
  if(saved){fillSetup(saved.state);}
  $("resumeButton").addEventListener("click",()=>{if(saved){ss=saved;gameTimer.key="";render();}});
  $("setupForm").addEventListener("submit",e=>{e.preventDefault();$("setupError").textContent="";try{
   if(saved&&!confirm("저장된 게임을 지우고 새로 시작할까요?"))return;
   ss=E.session(E.createGame(setupConfig(),nameDraft.slice(0,teamCount)));saved=null;gameTimer.key="";persist();render();window.scrollTo(0,0);
  }catch(err){$("setupError").textContent=err.message;}});
  $("fullscreenBtn").addEventListener("click",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else flash("이 브라우저에서는 전체화면을 지원하지 않습니다.");}catch{flash("전체화면 권한이 없습니다. 새 탭에서 실행해 주세요.");}});
  document.addEventListener("fullscreenchange",()=>{$("fullscreenBtn").textContent=document.fullscreenElement?"전체화면 종료":"전체화면";});
  $("resetBtn").addEventListener("click",reset);$("undoBtn").addEventListener("click",undo);
  $("scoreAdjustBtn").addEventListener("click",()=>openTeacher("score",state().currentTeam));
  $("difficultyBtn").addEventListener("click",()=>openTeacher("difficulty"));
  $("reviewBtn").addEventListener("click",()=>openTeacher("review"));
  $("finishBtn").addEventListener("click",()=>{const s=state();if(s.board.some(q=>!q.used)&&!confirm("남은 문제가 있습니다. 현재 게임을 마무리할까요?"))return;dispatch({type:"startFinal"});});
  $("teacherDialog").addEventListener("cancel",e=>{e.preventDefault();closeTeacher();});
  $("questionDialog").addEventListener("cancel",e=>{e.preventDefault();const s=state();if(s?.phase==="feedback")dispatch({type:"continue"});else if(s?.phase==="question")dispatch({type:"cancel"});});
  setInterval(updateTimer,100);
 }
 function token(text,power=false){return node("span","team-token"+(power?" power":""),text);}
 function renderScoreboard(){
  const s=state(),root=$("scoreboard");root.style.setProperty("--teams",String(s.teams.length));root.replaceChildren();
  for(let i=0;i<s.teams.length;i++){
   const t=s.teams[i],active=(s.pending?.team??s.currentTeam)===i&&s.phase!=="results",card=theme(node("article","team-card"+(active?" active":"")),t.id);
   card.dataset.team=t.id;
   const info=node("div","team-info"),b=button(t.name,()=>dispatch({type:"turn",team:i}),"team-select",s.phase!=="board");
   b.setAttribute("aria-label",t.name+" 차례 지정");b.setAttribute("aria-pressed",String(active));
   const score=node("div","team-score",format(t.score));score.id="score-"+t.id;
   const tokens=node("div","team-meta");
   if(s.settings.roulette)tokens.append(token("룰렛 "+t.spins));
   if(s.settings.powers)add(tokens,token("힌트 "+t.hints),token("재도전 "+t.retries),t.shield>0?token("방패",true):null,t.extra>0?token("추가 도전",true):null);
   const controls=add(node("div","team-controls"),button("± 점수",()=>openTeacher("score",i),"",!["board","results","feedback"].includes(s.phase)));
   if(t.extra>0)controls.append(button("추가 문제",()=>dispatch({type:"extra",team:i}),"",s.phase!=="board"));
   add(info,b,score,tokens,controls);add(card,image(t.id,"team-creature",def(t.id).name),info,active?node("span","turn-badge","차례"):null);root.append(card);
  }
 }
 function renderBoard(){
  const s=state(),root=$("board"),ids=s.settings.categoryIds;root.style.setProperty("--columns",String(ids.length));root.style.setProperty("--rows",String(s.settings.rows));root.replaceChildren();
  for(const id of ids){const c=categories[id],h=add(node("div","cat-header"),node("span","cat-symbol",c.icon),node("span","cat-full",c.name),node("span","cat-short",c.short));h.title=c.name;root.append(h);}
  s.board.forEach((q,i)=>{const b=button(q.used?"완료":String(q.points),()=>dispatch({type:"open",index:i}),"tile"+(q.used?" used":""),q.used||s.phase!=="board");b.dataset.index=String(i);b.dataset.questionLevel=String(q.level);b.setAttribute("aria-label",categories[q.category].name+" "+q.points+"점 · "+q.level+"반 수준"+(q.used?" · 완료":""));root.append(b);});
  const used=s.board.filter(q=>q.used).length;
  $("progressLabel").textContent="진행 "+used+" / "+s.board.length+" · 남은 문제 "+(s.board.length-used);
  $("stageInfo").textContent=E.effective(s)+"반 수준 · "+ids.length+"개 영역";
  $("turnStatus").textContent=s.phase==="results"?"게임 종료":(s.pending?names()[s.pending.team]:names()[s.currentTeam])+" 차례";
  $("finishBtn").textContent=used===s.board.length?(s.settings.final?"최종 도전 시작":"결과 보기"):"게임 마무리";
  $("finishBtn").disabled=s.phase!=="board";$("difficultyBtn").disabled=s.phase!=="board";
  $("scoreAdjustBtn").disabled=!["board","feedback","results"].includes(s.phase);$("reviewBtn").disabled=!["board","feedback","results"].includes(s.phase);
  $("undoBtn").disabled=!ss.history.length;
  $("boardHelp").textContent=used===s.board.length?"모든 문제가 끝났습니다. 남은 추가 도전권을 쓰거나 결과를 확인하세요.":"교사: 팀 이름을 눌러 차례를 바꾸거나 점수 칸을 선택하세요.";
 }
 function timerRemaining(){return Math.max(0,gameTimer.running?gameTimer.deadline-performance.now():gameTimer.left);}
 function pauseTimer(){if(gameTimer.running){gameTimer.left=timerRemaining();gameTimer.running=false;}}
 function syncTimer(){
  const s=state();if(s?.phase!=="question"){pauseTimer();gameTimer.key="";return;}
  const p=s.pending,key=p.q.id+":"+p.attemptVersion+":"+p.team;
  if(gameTimer.key!==key){const duration=s.settings.seconds*1000;gameTimer={key,duration,left:duration,deadline:performance.now()+duration,running:duration>0&&!p.revealed};}
  if(p.revealed)pauseTimer();
 }
 function updateTimer(){
  if(!state()||state().phase!=="question"||!gameTimer.duration)return;
  const left=timerRemaining();if(gameTimer.running&&left<=0){gameTimer.left=0;gameTimer.running=false;}
  const n=$("timerNumber"),fill=$("timerFill"),box=$("timerBox"),toggle=$("timerToggle");
  if(n)n.textContent=left<=0?"시간 종료":String(Math.ceil(left/1000))+"초";
  if(fill)fill.style.width=(left/gameTimer.duration*100)+"%";
  if(box)box.classList.toggle("expired",left<=0);if(toggle)toggle.textContent=gameTimer.running?"일시정지":left<=0?"다시 시작":"계속";
 }
 function timerUI(revealed){
  if(!gameTimer.duration)return node("p","question-note","시간 제한 없음");
  const box=node("div","timer-box");box.id="timerBox";
  const num=node("span","timer-number");num.id="timerNumber";num.setAttribute("aria-label","남은 시간");
  const fill=node("div","timer-fill");fill.id="timerFill";
  const b=button("일시정지",()=>{if(gameTimer.running)pauseTimer();else{if(gameTimer.left<=0)gameTimer.left=gameTimer.duration;gameTimer.deadline=performance.now()+gameTimer.left;gameTimer.running=true;}updateTimer();},"btn small subtle",revealed,"timerToggle");
  add(box,num,add(node("div","timer-track"),fill),b,button("초기화",()=>{gameTimer.left=gameTimer.duration;gameTimer.deadline=performance.now()+gameTimer.left;gameTimer.running=true;updateTimer();},"btn small subtle",revealed));return box;
 }
 function teamBadge(index){
  const t=state().teams[index],b=theme(node("div","answer-team"),t.id);return add(b,image(t.id,"",def(t.id).name),node("span","",t.name));
 }
 function qhead(p){
  return add(node("div","dialog-head"),node("span","pill",(p.extra?"추가 도전 · ":"")+categories[p.q.category].name+" · "+p.q.points+"점"),teamBadge(p.team));
 }
 function questionText(q){return node("div","question-body"+(q.q.length>48?" long":""),q.q);}
 function answerBox(q){
  return add(node("div","answer-box"),node("div","answer-label",q.open?"예시 답안 · 교사 채점":"정답"),node("div","answer-main",q.answer),node("p","answer-explanation",q.explanation),q.open?node("p","question-note","의미와 근거가 타당한 다른 답변도 인정할 수 있습니다."):null);
 }
 function renderQuestion(root){
  const s=state(),p=s.pending,q=p.q,t=s.teams[p.team];
  const assign=select(s.teams.map((t,i)=>[i,t.name]).filter(([i])=>!p.attempted.includes(i)&&(!p.extra||i===p.team)),p.team,"answerTeam");
  assign.addEventListener("change",()=>dispatch({type:"assign",team:+assign.value}));
  const options=add(node("div","question-options"),field("답변 팀",assign));
  if(!p.revealed){
   if(t.hints>0&&!p.hintVisible)options.append(button("힌트권 "+t.hints,()=>dispatch({type:"hint"}),"btn small subtle"));
   if(!p.extra&&!p.attempts.length&&!p.hintVisible)options.append(button("문제 교체",()=>dispatch({type:"replace"}),"btn small subtle"));
  }
  const canCancel=!p.revealed&&!p.extra&&!p.hintVisible&&!p.attempts.length;
  if(canCancel)options.append(button("문제 선택 취소",()=>dispatch({type:"cancel"}),"btn small subtle",false,"cancelQuestion"));
  const grading=add(node("div","grading"),
   button("정답 인정",()=>dispatch({type:"correct"}),"btn success",false,"correctBtn"),
   button("부분 정답 "+Math.floor(q.points/2)+"점",()=>dispatch({type:"partial"}),"btn secondary",false,"partialBtn"),
   button("오답 · 종료",()=>dispatch({type:"wrong"}),"btn danger",false,"wrongBtn"));
  const other=E.eligible(s);const steal=node("div","steal-panel");
  if(other.length){add(steal,node("p","","오답이면 정답 공개 전 다른 팀에게 도전 기회를 줄 수 있습니다."),row(other.map(i=>button(s.teams[i].name+"에게 도전",()=>dispatch({type:"steal",team:i}),"btn small subtle"))));}
  if(!p.revealed&&t.retries>0){if(!other.length)steal.append(node("p","","같은 팀이 한 번 더 도전할 수 있습니다."));steal.append(button("재도전권 사용 · "+t.retries+"회",()=>dispatch({type:"retry"}),"btn small secondary"));}
  add(root,qhead(p),dialogTitle("문제 도전"),q.level===0?node("p","question-note","교사가 읽어 주고 말 또는 몸짓으로 답해도 됩니다."):node("p","question-note",q.level+"반 수준"+(q.open?" · 열린 질문 (의미와 근거를 기준으로 채점)":"")),
   timerUI(p.revealed),questionText(q),p.hintVisible?node("div","hint-box","힌트 · "+q.hint):null,options,p.revealed?answerBox(q):button("정답 및 해설 공개",()=>dispatch({type:"reveal"}),"btn secondary",false,"revealBtn"),
   !p.revealed?node("p","question-note","정답을 먼저 공개하면 다른 팀 도전은 종료됩니다. 교사가 정답과 부분 점수를 직접 판정합니다."):null,grading,steal.childNodes.length?steal:null,
   row(button("미채점으로 종료",()=>{if(confirm("이 문제를 점수 없이 완료 처리할까요?"))dispatch({type:"skip"});},"btn small subtle")),errBox("questionError"));
  updateTimer();
 }
 function celebrate(id,title,sub,points){
  const b=theme(node("div","success-stage"),id);
  for(let i=0;i<22;i++){const p=node("i","particle");p.style.setProperty("--angle",(i*360/22)+"deg");p.style.setProperty("--delay",(i%4*35)+"ms");p.style.setProperty("--distance",(80+(i%5)*19)+"px");p.setAttribute("aria-hidden","true");b.append(p);}
  const text=add(node("div","success-copy"),node("strong","",title),node("p","",sub),points!==undefined?node("div","result-amount",points):null);
  return add(b,image(id,"",def(id).name),text);
 }
 function renderReward(root){
  const s=state(),p=s.pending,t=s.teams[p.team],canSpin=s.settings.roulette&&!p.extra&&t.spins>0;
  add(root,dialogTitle("정답 인정"),celebrate(t.id,"정답!",t.name+" · "+def(t.id).element,"+"+format(p.base)+"점"),
   answerBox(p.q),node("p","question-note","점수를 확정하거나, 현재 문제의 점수에만 적용되는 보너스 룰렛을 선택하세요."),
   row(button("안전하게 "+format(p.base)+"점 받기",()=>dispatch({type:"bank"}),"btn success",false,"bankBtn"),
       canSpin?button("보너스 룰렛 · "+t.spins+"회 남음",()=>dispatch({type:"spin"}),"btn primary",false,"spinBtn"):null),
   row(button("판정 되돌리기",undo,"btn small subtle",!ss.history.length)),errBox("questionError"));
 }
 function svgEl(tag,attrs={},text){const el=document.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(text!==undefined)el.textContent=text;return el;}
 function buildWheel(items){
  const w=svgEl("svg",{viewBox:"0 0 360 360",class:"wheel-svg",role:"img","aria-label":"보너스 룰렛"});
  const R=169,c=180,n=items.length;
  const xy=(r,deg)=>[c+r*Math.cos(deg*Math.PI/180),c+r*Math.sin(deg*Math.PI/180)];
  items.forEach((item,i)=>{
   const a=-90+i*360/n,b=a+360/n,m=(a+b)/2,[x1,y1]=xy(R,a),[x2,y2]=xy(R,b),[tx,ty]=xy(110,m);
   w.append(svgEl("path",{d:`M${c},${c} L${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2} Z`,fill:item.color,stroke:"#152339","stroke-width":"3"}));
   const label=svgEl("text",{x:tx,y:ty+5,fill:"#fff","font-size":"16","font-weight":"750","text-anchor":"middle"},item.label);w.append(label);
  });
  w.append(svgEl("circle",{cx:c,cy:c,r:R+3,fill:"none",stroke:"#e4ce95","stroke-width":"3"}),svgEl("circle",{cx:c,cy:c,r:23,fill:"#f5dfaa",stroke:"#d2a950","stroke-width":"4"}),svgEl("circle",{cx:c,cy:c,r:8,fill:"#344967"}));
  return w;
 }
 function renderWheel(root){
  const s=state(),p=s.pending,t=s.teams[p.team],out=E.wheelFor(s)[p.wheel],w=buildWheel(E.wheelFor(s));
  const result=node("div","wheel-outcome","돌아가는 중…"),info=node("p","wheel-desc","누적 점수에는 영향을 주지 않습니다. 이번 문제 점수만 변경됩니다.");
  const apply=button("결과 적용",()=>dispatch({type:"applyWheel"}),"btn success",true,"applyWheelBtn");
  const gen=++wheelGeneration;let finished=false;
  const rotation=360*5-(p.wheel+.5)*360/E.WHEEL.length;
  function showOutcome(){
   if(finished||gen!==wheelGeneration||state()?.phase!=="wheel")return;finished=true;w.style.transition="none";w.style.transform=`rotate(${rotation}deg)`;
   let gain=E.wheelGain(p.base,out),note="획득 점수: "+format(gain)+"점";
   if(gain<p.base&&t.shield>0)note="방패가 적용되어 원래 점수 "+format(p.base)+"점을 받습니다.";
   if(out.kind==="shield"&&s.settings.powers)note+=" · 다음 점수 감소 1회 방어";
   if(out.kind==="extra"&&s.settings.powers)note+=" · 100점 추가 문제 도전권";
   result.textContent=out.label;info.textContent=note;apply.disabled=false;skip.disabled=true;
  }
  const skip=button("애니메이션 건너뛰기",showOutcome,"btn small subtle");
  const wrap=add(node("div","wheel-wrap"),node("span","wheel-pointer"),w);
  add(root,dialogTitle("사신의 보너스 룰렛"),teamBadge(p.team),add(node("div","wheel-zone"),wrap,add(node("div"),node("p","question-note",format(p.base)+"점에서 도전"),result,info)),row(skip,apply),errBox("questionError"));
  const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(reduceMotion)showOutcome();
  else{w.style.transition="transform 2.65s cubic-bezier(.13,.68,.12,1)";requestAnimationFrame(()=>requestAnimationFrame(()=>{if(gen===wheelGeneration)w.style.transform=`rotate(${rotation}deg)`;}));setTimeout(showOutcome,2800);}
 }
 function renderFeedback(root){
  const s=state(),r=s.lastResult,positive=r.kind==="correct"||r.kind==="partial";
  add(root,dialogTitle("문제 결과"),positive?celebrate(r.teamId,r.kind==="correct"?"정답!":"부분 정답",teamName(r.teamId)+" · "+r.reason,signed(r.amount)+"점"):add(node("div","hint-box"),node("strong","",labelKind[r.kind]),node("p","",r.q.q)),
   answerBox(r.q),node("p","question-note","다음 차례: "+s.teams[s.currentTeam].name),
   row(button("게임판으로 돌아가기",()=>dispatch({type:"continue"}),"btn primary",false,"continueBtn"),button("점수 조정",()=>openTeacher("score",s.teams.findIndex(t=>t.id===r.teamId)),"btn subtle"),button("기록·복습",()=>openTeacher("review"),"btn subtle")),
   errBox("questionError"));
 }
 function renderFinal(root){
  const s=state(),f=s.final,actual=E.effective(s);
  const config=node("details","final-card");add(config,node("summary","","최종 문제 또는 평가 기준 수정"));
  const prompt=textArea(f.q,"finalPrompt"),rubric=textArea(f.rubric,"finalRubric"),max=number(f.max,100,500,50,"finalMax");
  add(config,field("문제",prompt),field("평가 기준",rubric),field("팀당 최대 점수",max),
   row(button("문제 설정 적용",()=>dispatch({type:"finalQuestion",q:prompt.value,rubric:rubric.value,max:+max.value}),"btn secondary"),
   button("다른 기본 문제",()=>{const list=C.finals[actual].filter(x=>x.q!==f.q);if(list.length)dispatch({type:"finalQuestion",...C.shuffle(list)[0],max:f.max});},"btn subtle")));
  const scores=node("div","final-team-grid"),awardInputs=[];
  s.teams.forEach((t,i)=>{const v=number(0,0,f.max,1,"finalAward"+i);awardInputs.push(v);add(scores,theme(add(node("div","final-team-score"),image(t.id,"",def(t.id).name),field(t.name,v)),t.id));});
  add(root,dialogTitle("최종 도전"),node("p","question-note","모든 팀이 같은 문제에 참여합니다. 교사가 아래의 공통 평가 기준을 적용해 각 팀의 점수를 정합니다."),
   questionText({q:f.q}),add(node("div","answer-box"),node("div","answer-label","평가 기준"),node("p","answer-explanation",f.rubric),node("p","question-note","팀당 0~"+format(f.max)+"점")),config,scores,
   row(button("점수 적용 및 최종 결과",()=>dispatch({type:"commitFinal",awards:awardInputs.map(x=>+x.value)}),"btn primary",false,"finalCommitBtn"),
       button("건너뛰기",()=>{if(confirm("최종 도전 점수 없이 종료할까요?"))dispatch({type:"skipFinal"});},"btn subtle")),errBox("questionError"));
 }
 function renderResults(root){
  const s=state(),ranks=E.ranking(s),winners=ranks.filter(t=>t.rank===1),list=node("div","ranking");
  for(const t of ranks){const el=theme(node("div","rank-row"+(t.rank===1?" top":"")),t.id);add(el,node("span","rank-number",t.rank+"위"),image(t.id,"",def(t.id).name),node("strong","",t.name),node("span","rank-score",format(t.score)+"점"));list.append(el);}
  add(root,dialogTitle(winners.length>1?"공동 우승!":"한글파티 우승!"),celebrate(winners[0].id,winners.length>1?"공동 우승":"축하합니다!",winners.map(t=>t.name).join(" · ")),list,node("p","question-note","점수를 수정하면 순위와 우승 팀이 다시 계산됩니다."),
   row(button("기록·오답 복습",()=>openTeacher("review"),"btn primary"),button("점수 조정",()=>openTeacher("score",s.currentTeam),"btn subtle"),button("새 게임",reset,"btn subtle")),errBox("questionError"));
 }
 function renderDialog(){
  const s=state(),d=$("questionDialog"),root=$("dialogContent");if(s.phase==="board"){closeDialog(d);wheelGeneration++;return;}
  root.replaceChildren();const phases={question:renderQuestion,reward:renderReward,wheel:renderWheel,feedback:renderFeedback,final:renderFinal,results:renderResults};phases[s.phase](root);showDialog(d);d.scrollTop=0;if(!$("teacherDialog").open)$("questionTitle")?.focus({preventScroll:true});
 }
 function openTeacher(mode,i=0){
  const s=state();if(!s)return;if(mode==="difficulty"&&s.phase!=="board")return;
  if(mode!=="difficulty"&&!["board","feedback","results"].includes(s.phase))return;
  teacher={mode,team:i<0?0:i,amount:100,reason:"",from:i<0?0:i,to:((i<0?0:i)+1)%s.teams.length,transferAmount:100,transferReason:"",filter:"all"};
  renderTeacher();showDialog($("teacherDialog"));$("teacherTitle")?.focus({preventScroll:true});
 }
 function closeTeacher(){teacher=null;closeDialog($("teacherDialog"));}
 function teamOptions(){return state().teams.map((t,i)=>[i,t.name+" · "+format(t.score)+"점"]);}
 function ledger(){
  const s=state(),list=node("div","score-ledger");
  if(!s.log.length)list.append(node("p","muted small","아직 점수 변경 기록이 없습니다."));
  for(const entry of [...s.log].reverse()){
   const left=add(node("div"),node("strong","",entry.reason),node("small","","#"+entry.seq+(entry.question?" · "+entry.question:"")));
   const right=node("div");
   for(const c of entry.changes||[])right.append(node("div","delta"+(c.delta<0?" negative":""),teamName(c.team)+" "+signed(c.delta)+" → "+format(c.total)));
   add(list,add(node("div","log-row"),left,right));
  }return list;
 }
 function renderScorePanel(root){
  const s=state(),t=teacher;
  const team=select(teamOptions(),t.team,"manualTeam"),amount=number(t.amount,1,999999,1,"manualAmount"),reason=input(t.reason,"manualReason");
  const preview=node("p","score-preview",s.teams[t.team].name+" 현재 점수 "+format(s.teams[t.team].score)+"점");
  team.addEventListener("change",()=>{t.team=+team.value;preview.textContent=s.teams[t.team].name+" 현재 점수 "+format(s.teams[t.team].score)+"점";});
  function manual(sign,quick){t.team=+team.value;t.amount=quick??+amount.value;t.reason=reason.value;dispatch({type:"adjustScore",team:t.team,delta:sign*t.amount,reason:t.reason||"교사 수동 점수 조정"});}
  const card=add(node("section","teacher-card"),node("h3","","수동 점수 추가·차감"),node("p","","이미 채점된 문제나 차례는 바뀌지 않습니다. 점수만 직접 수정합니다."),
   add(node("div","form-grid"),field("조정할 팀",team),field("조정 점수",amount)),preview,field("변경 사유 (선택)",reason),
   row(button("− 입력 점수",()=>manual(-1),"btn danger",false,"manualSubtract"),button("+ 입력 점수",()=>manual(1),"btn success",false,"manualAdd")),
   row(button("−100점",()=>manual(-1,100),"btn small subtle"),button("−50점",()=>manual(-1,50),"btn small subtle"),button("+50점",()=>manual(1,50),"btn small subtle"),button("+100점",()=>manual(1,100),"btn small subtle")));
  const from=select(teamOptions(),t.from,"transferFrom"),to=select(teamOptions(),t.to,"transferTo"),a=number(t.transferAmount,1,999999,1,"transferAmount"),why=input(t.transferReason,"transferReason");
  const transfer=add(node("section","teacher-card"),node("h3","","잘못 부여한 점수 옮기기"),node("p","","한 팀에서 점수를 빼고 올바른 팀에 같은 점수를 추가합니다. 두 변경은 함께 적용됩니다."),
   add(node("div","form-grid"),field("점수를 뺄 팀",from),field("점수를 받을 팀",to)),add(node("div","form-grid"),field("옮길 점수",a),field("변경 사유 (선택)",why)),
   row(button("두 팀 점수 동시에 정정",()=>{Object.assign(t,{from:+from.value,to:+to.value,transferAmount:+a.value,transferReason:why.value});dispatch({type:"transfer",from:t.from,to:t.to,amount:t.transferAmount,reason:t.transferReason||"잘못 부여한 점수 정정"});},"btn primary",false,"transferBtn")));
  add(root,card,transfer,row(button("직전 작업 실행 취소",undo,"btn subtle",!ss.history.length)),node("h3","","점수 변경 기록"),ledger());
 }
 function renderDifficulty(root){
  const s=state(),level=select(stages.map((x,i)=>[i,x]),s.settings.level,"liveLevel"),adjust=select([[-2,"두 단계 쉽게"],[-1,"한 단계 쉽게"],[0,"학급 기본"],[1,"한 단계 어렵게"],[2,"두 단계 어렵게"]],s.settings.adjust,"liveAdjust"),effective=node("p","score-preview");
  function upd(){effective.textContent="적용할 출제 수준: "+stages[C.levelFor(+level.value,+adjust.value)];}level.addEventListener("change",upd);adjust.addEventListener("change",upd);upd();
  add(root,add(node("section","teacher-card"),node("h3","","남은 문제 난이도"),node("p","","이미 채점한 문제와 점수는 유지합니다. 남은 점수 칸에는 선택한 수준의 새 문제를 배치합니다."),add(node("div","form-grid"),field("기준 학급",level),field("난이도 보정",adjust)),effective,row(button("남은 문제에 적용",()=>dispatch({type:"adjustLevel",level:+level.value,adjust:+adjust.value},{closePanel:true}),"btn primary",false,"applyDifficulty"))));
 }
 function exportReport(){
  const s=state(),lines=["사랑한글학교 한글파티 · 학습 기록","출제 수준: "+E.effective(s)+"반","진행 "+s.board.filter(q=>q.used).length+"/"+s.board.length,"","[최종 점수]",...E.ranking(s).map(t=>t.rank+"위 "+t.name+" · "+format(t.score)+"점"),"","[복습]"];
  s.review.forEach((r,i)=>lines.push((i+1)+". "+categories[r.q.category].name+" · "+r.q.level+"반 · "+labelKind[r.kind]+" · "+teamName(r.teamId)+" "+signed(r.amount)+"점",r.q.q,"정답/예시: "+r.q.answer,"해설: "+r.q.explanation,r.attempts.length?"시도: "+r.attempts.map(a=>teamName(a.team)+" "+(a.kind==="retry"?"재도전":"오답")).join(", "):"",""));
  lines.push("[점수 변경 기록]");s.log.forEach(l=>lines.push("#"+l.seq+" "+l.reason+" "+l.changes.map(c=>teamName(c.team)+" "+signed(c.delta)+" → "+format(c.total)).join(" / ")));
  const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download="hangeulparty-learning-review.txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function renderReview(root){
  const s=state(),f=select([["all","전체 문제"],["missed","오답·부분 정답·다른 팀 오답"],["correct","정답"]],teacher.filter,"reviewFilter");
  f.addEventListener("change",()=>{teacher.filter=f.value;renderTeacher();});
  const list=node("div","review-list"),items=s.review.filter(r=>teacher.filter==="all"||(teacher.filter==="correct"?r.kind==="correct":r.kind!=="correct"||r.attempts.some(a=>a.kind==="wrong")));
  if(!items.length)list.append(node("p","muted","아직 해당하는 복습 기록이 없습니다."));
  for(const r of items){const d=node("details","review-item"),summary=node("summary","","");add(summary,node("span","review-label",labelKind[r.kind]),r.q.level+"반 · "+categories[r.q.category].short+" · "+r.q.q);add(d,summary,node("p","","답변 팀: "+teamName(r.teamId)+" · "+signed(r.amount)+"점"),r.attempts.length?node("p","","이전 시도: "+r.attempts.map(a=>teamName(a.team)+(a.kind==="retry"?" 재도전":" 오답")).join(" · ")):null,node("p","","정답 / 예시: "+r.q.answer),node("p","","해설: "+r.q.explanation));list.append(d);}
  add(root,node("p","question-note","게임이 끝나기 전에도 복습할 수 있습니다. 기록은 현재 기기에만 저장됩니다."),add(node("div","review-filter"),f,button("복습 기록 저장",exportReport,"btn small primary")),list,add(node("section","teacher-card"),node("h3","","점수 변경 기록"),ledger()));
 }
 function renderTeacher(){
  if(!teacher)return;
  const root=$("teacherContent"),d=$("teacherDialog");root.replaceChildren();
  const h=node("h2","",({score:"교사용 점수 조정",difficulty:"난이도 조정",review:"학습 기록과 복습"})[teacher.mode]);h.id="teacherTitle";h.tabIndex=-1;
  add(root,add(node("div","teacher-heading"),h,button("닫기",closeTeacher,"btn small subtle",false,"closeTeacherBtn")));
  if(teacher.mode==="score")renderScorePanel(root);else if(teacher.mode==="difficulty")renderDifficulty(root);else renderReview(root);
  root.append(errBox("teacherError"));
 }
 function render(){
  if(!ss)return;$("setup").hidden=true;$("game").hidden=false;syncTimer();renderScoreboard();renderBoard();renderDialog();
  if(teacher){if(teacher.mode==="difficulty"&&state().phase!=="board"||teacher.mode!=="difficulty"&&!["board","feedback","results"].includes(state().phase))closeTeacher();else renderTeacher();}
 }
 initSetup();
})(globalThis.HangeulContent,globalThis.HangeulEngine);
