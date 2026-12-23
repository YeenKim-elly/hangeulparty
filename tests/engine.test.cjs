const test=require('node:test'),assert=require('node:assert/strict');
require('../questions.js');require('../engine.js');
const C=globalThis.HangeulContent,E=globalThis.HangeulEngine;
const rng=()=>.1;
const newGame=(settings={})=>E.session(E.createGame({level:1,rows:3,categoryIds:['vocab','culture','writing'],...settings},['청룡팀','주작팀','백호팀','현무팀'],rng));
function go(ss,...actions){for(const a of actions)ss=E.execute(ss,a,rng);return ss;}
test('all 300 questions have unique IDs and 2 alternatives for each level/category/point tier',()=>{
 assert.equal(C.questions.length,300);assert.equal(new Set(C.questions.map(q=>q.id)).size,300);
 for(let level=0;level<=4;level++)for(const cat of C.categories)for(let points=100;points<=500;points+=100){
  const qs=C.questions.filter(q=>q.level===level&&q.category===cat.id&&q.points===points);assert.equal(qs.length,2);assert.notEqual(qs[0].q,qs[1].q);
  for(const q of qs)assert.ok(q.q&&q.answer&&q.explanation&&q.hint);
 }
 for(let level=0;level<=4;level++)for(let adjust=-2;adjust<=2;adjust++)for(let rows=2;rows<=5;rows++){
  const board=E.createGame({level,adjust,rows},['청룡','주작'],rng).board;
  assert.equal(board.length,rows*6);assert.equal(new Set(board.map(q=>q.id)).size,board.length);assert.ok(board.every(q=>q.level===C.levelFor(level,adjust)));
 }
});
test('opening/cancelling does not consume; reveal ends stealing',()=>{
 let s=newGame();s=go(s,{type:'open',index:0});assert.equal(s.state.board[0].used,false);s=go(s,{type:'cancel'});assert.equal(s.state.board[0].used,false);
 s=go(s,{type:'open',index:0},{type:'reveal'});assert.deepEqual(E.eligible(s.state),[]);assert.throws(()=>go(s,{type:'steal',team:1}));assert.throws(()=>go(s,{type:'cancel'}));
});
test('wrong team point correction, atomic transfer, ledger and undo',()=>{
 let s=go(newGame(),{type:'open',index:0},{type:'correct'},{type:'bank'},{type:'continue'});
 assert.equal(s.state.teams[0].score,100);assert.equal(s.state.currentTeam,1);
 s=go(s,{type:'transfer',from:0,to:1,amount:100});
 assert.deepEqual(s.state.teams.map(t=>t.score),[0,100,0,0]);assert.equal(s.state.log.at(-1).changes.length,2);
 assert.throws(()=>go(s,{type:'transfer',from:0,to:1,amount:100}));assert.throws(()=>go(s,{type:'adjustScore',team:0,delta:-1}));
 s=go(s,{type:'adjustScore',team:1,delta:-100},{type:'adjustScore',team:2,delta:100});assert.deepEqual(s.state.teams.map(t=>t.score),[0,0,100,0]);
 s=E.undo(s);assert.deepEqual(s.state.teams.map(t=>t.score),[0,0,0,0]);assert.equal(s.state.log.at(-1).changes[0].delta,-100);
 assert.equal(s.state.board.filter(q=>q.used).length,1);
});
test('alternate question, hint/retry, steal and partial credit',()=>{
 let s=go(newGame(),{type:'open',index:0});const original=s.state.pending.q.id;
 s=go(s,{type:'replace'});assert.notEqual(s.state.pending.q.id,original);assert.throws(()=>go(s,{type:'replace'}));
 s=go(s,{type:'hint'},{type:'retry'},{type:'steal',team:1});assert.equal(s.state.teams[0].hints,0);assert.equal(s.state.teams[0].retries,0);
 assert.ok(!E.eligible(s.state).includes(0));s=go(s,{type:'partial'});assert.equal(s.state.teams[1].score,50);assert.equal(s.state.review.at(-1).attempts.length,2);
});
test('wheel has equal segments and no accumulated score swap, shield protects a reduced award',()=>{
 let s=go(newGame(),{type:'adjustScore',team:0,delta:400},{type:'open',index:0},{type:'correct'});
 s=E.execute(s,{type:'spin'},()=>.4);assert.equal(E.wheelFor(s.state)[s.state.pending.wheel].kind,'shield');
 s=go(s,{type:'applyWheel'},{type:'continue'},{type:'turn',team:0},{type:'open',index:1},{type:'correct'});
 s=E.execute(s,{type:'spin'},()=>.99);s=go(s,{type:'applyWheel'});
 assert.equal(s.state.teams[0].score,600);assert.equal(s.state.teams[0].shield,0);assert.equal(s.state.teams[0].spins,0);
 assert.equal(s.state.teams[1].score,0);
 const noPowers=newGame({powers:false});assert.ok(E.wheelFor(noPowers.state).every(x=>!['shield','extra'].includes(x.kind)));
});
test('extra challenge is independent from board and preserves turn',()=>{
 let s=go(newGame(),{type:'open',index:0},{type:'correct'});s=E.execute(s,{type:'spin'},()=>.8);
 s=go(s,{type:'applyWheel'},{type:'continue'},{type:'extra',team:0});
 assert.equal(s.state.pending.index,-1);assert.equal(s.state.pending.q.points,100);assert.equal(s.state.currentTeam,1);
 s=go(s,{type:'correct'},{type:'bank'},{type:'continue'});assert.equal(s.state.teams[0].score,200);assert.equal(s.state.currentTeam,1);assert.equal(s.state.board.filter(q=>q.used).length,1);
});
test('change remaining levels without losing scores and used tiles',()=>{
 let s=go(newGame(),{type:'open',index:0},{type:'correct'},{type:'bank'},{type:'continue'});
 const used=s.state.board[0].id;s=go(s,{type:'adjustLevel',level:4,adjust:0});
 assert.equal(s.state.board[0].id,used);assert.equal(s.state.teams[0].score,100);assert.ok(s.state.board.filter(q=>!q.used).every(q=>q.level===4));
});
test('final challenge applies all team scores exactly once and supports ties',()=>{
 let s=go(newGame(),{type:'startFinal'},{type:'commitFinal',awards:[200,200,100,0]});assert.equal(s.state.phase,'results');
 assert.deepEqual(E.ranking(s.state).map(t=>t.rank),[1,1,3,4]);assert.throws(()=>go(s,{type:'commitFinal',awards:[200,200,100,0]}));
 s=go(s,{type:'transfer',from:0,to:3,amount:100});assert.equal(E.ranking(s.state)[0].id,'red');
});
