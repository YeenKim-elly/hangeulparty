/* Pure teacher-led quiz game state machine. */
(function(root){
root.HangeulEngine=(function makeEngine(C){
 "use strict";
 const fail=(message)=>{throw Error(message)};
 const check=(ok,message)=>{if(!ok)fail(message)};
 const copy=x=>JSON.parse(JSON.stringify(x));
 const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
 const int=(value,min,max,label)=>{const n=Number(value);check(Number.isInteger(n)&&n>=min&&n<=max,label+" 범위를 확인해 주세요.");return n;};
 const TEAM_DEFS=[
  {id:"blue",name:"청룡",hanja:"靑龍",color:"#50bdf1",dark:"#183e65",element:"푸른 물결",asset:"assets/blue-dragon.svg"},
  {id:"red",name:"주작",hanja:"朱雀",color:"#ff886c",dark:"#672b36",element:"붉은 불꽃",asset:"assets/red-phoenix.svg"},
  {id:"white",name:"백호",hanja:"白虎",color:"#eedab0",dark:"#5a4b3d",element:"황금빛 번개",asset:"assets/white-tiger.svg"},
  {id:"black",name:"현무",hanja:"玄武",color:"#68d5b7",dark:"#194b4c",element:"비취빛 수호",asset:"assets/black-tortoise.svg"}
 ];
 const WHEEL=[
  {id:"double",label:"2배",color:"#207ba5",kind:"mult",value:2},
  {id:"bonus",label:"+100점",color:"#ba8740",kind:"add",value:100},
  {id:"half",label:"0.5배",color:"#a44850",kind:"mult",value:.5},
  {id:"shield",label:"방패 획득",color:"#347b69",kind:"shield"},
  {id:"onehalf",label:"1.5배",color:"#7055aa",kind:"mult",value:1.5},
  {id:"normal",label:"그대로",color:"#5375a3",kind:"mult",value:1},
  {id:"extra",label:"추가 도전",color:"#9b7545",kind:"extra"},
  {id:"zero",label:"0점",color:"#495267",kind:"mult",value:0}
 ];
 const DEFAULTS={level:1,adjust:0,categoryIds:C.categories.map(c=>c.id),rows:4,seconds:30,autoTurn:true,steal:true,powers:true,roulette:true,final:true};
 function settings(input={}){
  const a={...DEFAULTS,...input};
  const level=int(a.level,0,4,"학급"),adjust=int(a.adjust,-2,2,"난이도 보정"),rows=int(a.rows,2,5,"문제 단계");
  const ids=C.categories.filter(c=>Array.isArray(a.categoryIds)&&a.categoryIds.includes(c.id)).map(c=>c.id);
  check(ids.length>=2,"영역을 두 개 이상 선택해 주세요.");
  return {level,adjust,categoryIds:ids,rows,seconds:int(a.seconds,0,180,"제한 시간"),autoTurn:!!a.autoTurn,steal:!!a.steal,powers:!!a.powers,roulette:!!a.roulette,final:!!a.final};
 }
 function createGame(input,names,rng=Math.random){
  const cfg=settings(input);check(Array.isArray(names)&&names.length>=2&&names.length<=4,"팀은 2~4개로 설정해 주세요.");
  const teams=names.map((name,i)=>({id:TEAM_DEFS[i].id,name:String(name||"").trim().slice(0,24)||TEAM_DEFS[i].name+"팀",score:0,hints:cfg.powers?1:0,retries:cfg.powers?1:0,spins:cfg.roulette?2:0,shield:0,extra:0}));
  return {version:2,settings:cfg,teams,board:C.buildBoard(cfg,rng),currentTeam:0,phase:"board",pending:null,lastResult:null,seen:[],review:[],log:[],final:null};
 }
 function effective(s){return C.levelFor(s.settings.level,s.settings.adjust)}
 function team(s,i){check(Number.isInteger(i)&&i>=0&&i<s.teams.length,"팀을 확인해 주세요.");return s.teams[i]}
 function record(s,reason,changes=[],extra={}){s.log.push({seq:(s.log.at(-1)?.seq??0)+1,reason,changes,...extra});}
 function change(s,i,delta){const t=team(s,i);check(Number.isInteger(delta)&&t.score+delta>=0&&t.score+delta<=9999999,"조정 후 점수가 0~9,999,999점이어야 합니다.");t.score+=delta;return {team:t.id,delta,total:t.score};}
 function seen(s,id){if(!s.seen.includes(id))s.seen.push(id);}
 function requirePhase(s,...phases){check(phases.includes(s.phase),"현재 단계에서는 실행할 수 없습니다.");}
 function pending(s){check(!!s.pending,"선택된 문제가 없습니다.");return s.pending}
 function open(s,index,q,answerTeam,extra=false){
  seen(s,q.id);
  s.pending={index,q:copy(q),originTeam:s.currentTeam,team:answerTeam,extra,attempted:[],attempts:[],hintVisible:false,revealed:false,attemptVersion:1,kind:null,base:0,wheel:null};
  s.phase="question";
 }
 function finish(s,kind,amount,reason){
  const p=pending(s);const q=p.q,answerTeam=p.team;
  let changes=[];if(amount!==0)changes=[change(s,answerTeam,amount)];
  if(p.index>=0){check(!s.board[p.index].used,"이미 채점된 문제입니다.");s.board[p.index].used=true;}
  const result={q:copy(q),kind,teamId:s.teams[answerTeam].id,amount,attempts:copy(p.attempts),hintUsed:p.hintVisible,extra:p.extra,reason};
  s.review.push(result);s.lastResult=result;
  record(s,reason,changes,{question:q.id,kind});
  s.currentTeam=p.extra?p.originTeam:(s.settings.autoTurn?(p.originTeam+1)%s.teams.length:p.originTeam);
  s.pending=null;s.phase="feedback";
 }
 function eligible(s){if(!s.pending||s.pending.revealed||s.pending.extra||!s.settings.steal)return [];return s.teams.map((_,i)=>i).filter(i=>i!==s.pending.team&&!s.pending.attempted.includes(i));}
 function wheelFor(s){return s.settings.powers?WHEEL:WHEEL.map(w=>w.kind==='shield'?{...w,id:'safe',label:'그대로',kind:'mult',value:1}:w.kind==='extra'?{...w,id:'smallbonus',label:'+50점',kind:'add',value:50}:w);}
 function wheelGain(base,w){return w.kind==="mult"?Math.round(base*w.value):w.kind==="add"?base+w.value:base;}
 function reduce(state,action,rng=Math.random){
  const s=copy(state),a=action||{};
  switch(a.type){
   case "turn":requirePhase(s,"board");team(s,a.team);s.currentTeam=a.team;return s;
   case "open":{
    requirePhase(s,"board");const idx=int(a.index,0,s.board.length-1,"문제");const q=s.board[idx];check(!q.used,"이미 채점된 문제입니다.");open(s,idx,q,s.currentTeam);return s;
   }
   case "assign":{
    requirePhase(s,"question");const p=pending(s);team(s,a.team);check(!p.extra||p.team===a.team,"추가 도전권은 해당 팀만 사용할 수 있습니다.");check(!p.attempted.includes(a.team),"이미 오답 기회를 사용한 팀입니다.");if(p.team!==a.team){p.team=a.team;p.attemptVersion++;}return s;
   }
   case "hint":{
    requirePhase(s,"question");const p=pending(s),t=team(s,p.team);check(!p.revealed&&!p.hintVisible&&t.hints>0,"사용할 수 있는 힌트권이 없습니다.");t.hints--;p.hintVisible=true;record(s,t.name+" · 힌트권 사용",[],{question:p.q.id});return s;
   }
   case "replace":{
    requirePhase(s,"question");const p=pending(s);check(!p.revealed&&!p.extra&&p.attempts.length===0&&!p.hintVisible,"이미 공개되거나 시도한 문제는 교체할 수 없습니다.");
    const excluded=[...s.seen,...s.board.map(q=>q.id)];const q=C.replacement(p.q,excluded,rng);check(q,"이 점수의 다른 문제가 남아 있지 않습니다.");
    s.board[p.index]=q;seen(s,q.id);p.q=copy(q);p.attemptVersion++;record(s,"같은 난이도의 문제로 교체",[],{question:q.id});return s;
   }
   case "cancel":{
    requirePhase(s,"question");const p=pending(s);check(!p.revealed&&!p.extra&&!p.hintVisible&&p.attempts.length===0,"이미 진행한 문제는 채점하거나 종료해 주세요.");s.pending=null;s.phase="board";return s;
   }
   case "reveal":requirePhase(s,"question");pending(s).revealed=true;return s;
   case "retry":{
    requirePhase(s,"question");const p=pending(s),t=team(s,p.team);check(!p.revealed&&t.retries>0,"사용할 수 있는 재도전권이 없습니다.");t.retries--;p.attempts.push({team:t.id,kind:"retry"});p.attemptVersion++;record(s,t.name+" · 재도전권 사용",[],{question:p.q.id});return s;
   }
   case "steal":{
    requirePhase(s,"question");const p=pending(s);check(eligible(s).includes(a.team),"다른 팀이 도전할 수 없습니다.");p.attempted.push(p.team);p.attempts.push({team:s.teams[p.team].id,kind:"wrong"});p.team=a.team;p.attemptVersion++;record(s,"오답 · "+s.teams[a.team].name+"에게 도전 기회",[],{question:p.q.id});return s;
   }
   case "correct":{
    requirePhase(s,"question");const p=pending(s);p.revealed=true;p.kind="correct";p.base=p.q.points;s.phase="reward";return s;
   }
   case "partial":{
    requirePhase(s,"question");const p=pending(s);const amount=int(a.amount??Math.floor(p.q.points/2),1,p.q.points-1,"부분 점수");finish(s,"partial",amount,"부분 정답");return s;
   }
   case "wrong":requirePhase(s,"question");finish(s,"wrong",0,"오답 · 정답 공개");return s;
   case "skip":requirePhase(s,"question");finish(s,"skipped",0,"미채점 종료");return s;
   case "bank":requirePhase(s,"reward");finish(s,"correct",pending(s).base,"정답");return s;
   case "spin":{
    requirePhase(s,"reward");const p=pending(s),t=team(s,p.team);check(s.settings.roulette&&!p.extra&&t.spins>0,"룰렛 사용권이 없습니다.");t.spins--;p.wheel=clamp(Math.floor(rng()*WHEEL.length),0,WHEEL.length-1);s.phase="wheel";return s;
   }
   case "applyWheel":{
    requirePhase(s,"wheel");const p=pending(s),t=team(s,p.team),w=wheelFor(s)[p.wheel];check(!!w,"룰렛 결과가 없습니다.");let amount=wheelGain(p.base,w),reason="정답 · 룰렛 "+w.label;
    if(amount<p.base&&t.shield>0){t.shield--;amount=p.base;reason+=" · 방패 사용";}
    if(w.kind==="shield"){if(s.settings.powers){t.shield=1;}else reason+=" · 전략권 꺼짐";}
    if(w.kind==="extra"){if(s.settings.powers){t.extra=1;}else reason+=" · 전략권 꺼짐";}
    finish(s,"correct",amount,reason);return s;
   }
   case "continue":requirePhase(s,"feedback");s.phase="board";return s;
   case "extra":{
    requirePhase(s,"board");const t=team(s,a.team);check(t.extra>0,"추가 도전권이 없습니다.");const excluded=new Set([...s.seen,...s.board.map(q=>q.id)]);const pool=C.questions.filter(q=>q.level===effective(s)&&q.points===100&&s.settings.categoryIds.includes(q.category)&&!excluded.has(q.id));check(pool.length,"아직 보지 않은 추가 문제가 없습니다.");const q=C.shuffle(pool,rng)[0];t.extra--;open(s,-1,q,a.team,true);return s;
   }
   case "adjustLevel":{
    requirePhase(s,"board");const next=int(a.level,0,4,"학급"),adjust=int(a.adjust,-2,2,"난이도 보정"),actual=C.levelFor(next,adjust);
    if(actual!==effective(s)){
     const excluded=new Set([...s.seen,...s.board.filter(q=>q.used).map(q=>q.id)]);
     s.board=s.board.map(q=>{if(q.used)return q;const pool=C.questions.filter(c=>c.level===actual&&c.category===q.category&&c.points===q.points&&!excluded.has(c.id));check(pool.length,"일부 점수 칸에 새 문제가 부족합니다. 다른 난이도를 선택해 주세요.");const x={...C.shuffle(pool,rng)[0],used:false};excluded.add(x.id);return x;});
     record(s,"남은 문제 난이도 변경 · "+actual+"반 수준");
    }
    s.settings.level=next;s.settings.adjust=adjust;return s;
   }
   case "adjustScore":{
    requirePhase(s,"board","results","feedback");const t=team(s,a.team);const delta=int(a.delta,-999999,999999,"수정 점수");check(delta!==0,"0점이 아닌 값을 입력해 주세요.");const reason=String(a.reason||"수동 점수 조정").trim().slice(0,100)||"수동 점수 조정";
    const c=change(s,a.team,delta);record(s,reason,[c]);return s;
   }
   case "transfer":{
    requirePhase(s,"board","results","feedback");const from=team(s,a.from),to=team(s,a.to);check(a.from!==a.to,"서로 다른 두 팀을 선택해 주세요.");const amount=int(a.amount,1,999999,"이동 점수");check(from.score>=amount,"빼는 팀의 점수가 부족합니다.");check(to.score+amount<=9999999,"받는 팀의 점수 한도를 초과합니다.");const reason=String(a.reason||"잘못 부여한 점수 정정").trim().slice(0,100)||"잘못 부여한 점수 정정";
    const changes=[change(s,a.from,-amount),change(s,a.to,amount)];record(s,reason,changes,{transfer:true});return s;
   }
   case "startFinal":{
    requirePhase(s,"board");if(!s.settings.final){s.phase="results";return s;}const list=C.finals[effective(s)];s.final={...copy(C.shuffle(list,rng)[0]),max:500,awards:null};s.phase="final";return s;
   }
   case "finalQuestion":{
    requirePhase(s,"final");const q=String(a.q||"").trim(),rubric=String(a.rubric||"").trim();check(q&&rubric,"최종 문제와 평가 기준을 입력해 주세요.");s.final={q:q.slice(0,1000),rubric:rubric.slice(0,1000),max:int(a.max??500,100,500,"최종 점수"),awards:null};return s;
   }
   case "commitFinal":{
    requirePhase(s,"final");check(Array.isArray(a.awards)&&a.awards.length===s.teams.length,"모든 팀의 최종 점수를 확인해 주세요.");const awards=a.awards.map(n=>int(n,0,s.final.max,"최종 점수"));s.final.awards=awards;const changes=awards.map((n,i)=>n?change(s,i,n):null).filter(Boolean);record(s,"최종 도전",changes);s.phase="results";return s;
   }
   case "skipFinal":requirePhase(s,"final");record(s,"최종 도전 건너뛰기");s.phase="results";return s;
   default:fail("알 수 없는 동작입니다.");
  }
 }
 function session(game){return {state:game,history:[]}}
 function execute(ss,action,rng=Math.random){
  const next=reduce(ss.state,action,rng);
  if(action.type==="continue")return {state:next,history:ss.history};
  const history=[...ss.history,{state:copy(ss.state),type:action.type}].slice(-40);
  return {state:next,history};
 }
 function undo(ss){
  check(ss.history.length>0,"취소할 작업이 없습니다.");
  const last=ss.history.at(-1),state=copy(last.state);
  const changes=state.teams.map((t,i)=>({team:t.id,delta:t.score-ss.state.teams[i].score,total:t.score})).filter(c=>c.delta!==0);
  state.log=copy(ss.state.log);record(state,"직전 작업 실행 취소",changes,{undone:last.type});
  return {state,history:ss.history.slice(0,-1)};
 }
 function ranking(s){const sorted=[...s.teams].sort((a,b)=>b.score-a.score);return sorted.map((t,i)=>({...t,rank:i===0?1:t.score===sorted[i-1].score?sorted.findIndex(x=>x.score===t.score)+1:i+1}));}
 return Object.freeze({TEAM_DEFS,WHEEL,DEFAULTS,settings,createGame,effective,reduce,eligible,wheelFor,wheelGain,session,execute,undo,ranking});
})(root.HangeulContent);
})(globalThis);
