import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { CLUBS, CATEGORIES } from '../src/data/clubs.js';
import { POSITIONS } from '../src/data/positions.js';
import { createLife, advanceYear, finishTournament, chooseOffer, beginPro, advanceProYear, resultOf, scoutRating } from '../src/core/engine.js';
import { grow } from '../src/core/growth.js';
import { generateOffers } from '../src/core/pathways.js';
import { careerScore, careerRank, careerScoreAt, currentRank } from '../src/core/ranking.js';

function atDecision(age=18, seed=3, config=CONFIG) {
  let s=createLife({seed},config);
  while(s.age<age){
    if(s.phase==='playing')s=advanceYear(s,config).state;
    else if(s.phase==='tournament')s=finishTournament(s,config);
    else if(s.phase==='decision')s=chooseOffer(s,s.age===15?'local':'university',config);
  }
  if(s.phase==='tournament')s=finishTournament(s,config);
  return s;
}
test('2025 domestic data has 76 unique clubs and valid position profiles',()=>{
  assert.equal(CLUBS.length,76);assert.equal(new Set(CLUBS.map(c=>c.id)).size,76);
  for(const [category,n] of [['J1',20],['J2',20],['J3',20],['JFL',16]])assert.equal(CLUBS.filter(c=>c.category===category).length,n);
  for(const profile of Object.values(POSITIONS)){assert.equal(profile.abilities.length,8);assert.ok(Math.abs(Object.values(profile.weights).reduce((a,b)=>a+b)-1)<1e-9);}
});
test('seeded annual advance is deterministic and leaves its input unchanged',()=>{
  const a=createLife({seed:42}),copy=structuredClone(a);
  assert.deepEqual(advanceYear(a),advanceYear(createLife({seed:42})));
  assert.deepEqual(a,copy);assert.equal(advanceYear(a).state.age,7);
});
test('sixth grade tournament advances to the middle-school team without a choice',()=>{
  let s=createLife({seed:1});for(let i=0;i<6;i++)s=advanceYear(s).state;
  assert.equal(s.age,12);assert.equal(s.phase,'tournament');
  assert.ok(s.tournaments[0].teamResult);assert.equal(typeof s.tournaments[0].personalImpact,'number');
  s=finishTournament(s);assert.equal(s.route,'middle');assert.equal(s.phase,'playing');
});
test('local school always exists at 15 with an individual playing outlook',()=>{
  for(let seed=1;seed<=50;seed++){
    const s=atDecision(15,seed);assert.ok(s.offers.some(o=>o.id==='local'));
    assert.ok(s.offers.every(o=>o.outlook));assert.throws(()=>chooseOffer(s,'university'));
  }
});
test('ordinary retirement ends a complete twelve-season youth career',()=>{
  const s=chooseOffer(atDecision(),'retire'),r=resultOf(s);
  assert.equal(s.phase,'done');assert.equal(s.age,18);assert.equal(s.seasons.length,12);
  assert.equal(s.tournaments.length,3);assert.equal(s.firstPro,null);assert.ok(r.title);
  assert.throws(()=>advanceYear(s));assert.throws(()=>chooseOffer(s,'university'));
});
test('university permits four annual spins then a second career decision',()=>{
  let s=chooseOffer(atDecision(),'university');
  for(let i=0;i<4;i++){assert.equal(s.phase,'playing');s=advanceYear(s).state;}
  assert.equal(s.age,22);assert.equal(s.phase,'decision');assert.equal(s.seasons.at(-1).category,'大学');
  assert.ok(s.offers.some(o=>o.id==='corporate'));assert.ok(s.offers.some(o=>o.id==='retire'));
});
test('JFL amateur continues spinning and receives a review without a pro jackpot',()=>{
  const config=structuredClone(CONFIG);config.pathways.jflThreshold=0;config.pathways.jflChance=1;
  let s=atDecision(18,2,config);assert.ok(s.offers.some(o=>o.id==='jfl'));
  s=chooseOffer(s,'jfl',config);assert.equal(s.phase,'playing');assert.equal(s.contract,'amateur');assert.equal(s.firstPro,null);
  s=advanceYear(s,config).state;s=advanceYear(s,config).state;
  assert.equal(s.age,20);assert.equal(s.phase,'decision');assert.equal(s.seasons.at(-1).category,'JFL');assert.equal(s.seasons.at(-1).contract,'amateur');
  assert.ok(s.offers.some(o=>o.id==='jfl'));
});
test('JFL first professional contract triggers the jackpot then finishes automatically',()=>{
  const config=structuredClone(CONFIG);config.contracts.threshold=-1000;
  for(const route of Object.keys(config.contracts.routeBase))config.contracts.routeBase[route]=1;
  config.contracts.categoryWeights={JFL:1};
  let s=atDecision(18,4,config);assert.equal(s.offers.find(o=>o.id==='pro').category,'JFL');
  s=chooseOffer(s,'pro',config);assert.equal(s.phase,'contract');assert.equal(s.firstPro.category,'JFL');assert.equal(s.contract,'pro');
  s=beginPro(s);let n=0;
  while(s.phase==='pro'){s=advanceProYear(s,config).state;assert.ok(++n<=21);}
  const r=resultOf(s);assert.equal(s.phase,'done');assert.equal(r.proYears,n);assert.ok(r.proTotals.appearances>0);
  assert.equal(r.proTotals.appearances,s.seasons.filter(y=>y.contract==='pro').reduce((a,y)=>a+y.appearances,0));
});
test('club promotion and player transfer are independent state transitions',()=>{
  const config=structuredClone(CONFIG);config.contracts.threshold=-1000;config.contracts.routeBase.local=1;config.contracts.categoryWeights={J3:1};
  let s=beginPro(chooseOffer(atDecision(18,8,config),'pro',config));
  s=advanceProYear(s,config).state;
  const oldId=s.clubId;config.pro.promotionChance=1;config.pro.relegationChance=0;config.pro.transferChance=0;
  let next=advanceProYear(s,config);
  assert.equal(next.state.clubId,oldId);assert.ok(next.event.events.some(e=>e.kind==='promotion'));assert.equal(next.state.world[oldId],'J2');
  for(const category of CATEGORIES.slice(0,4))assert.equal(Object.values(next.state.world).filter(c=>c===category).length,category==='JFL'?16:20);
  config.pro.promotionChance=0;config.pro.transferChance=1;
  next=advanceProYear(s,config);assert.notEqual(next.state.clubId,oldId);assert.ok(next.event.events.some(e=>e.kind==='transfer'));assert.deepEqual(next.state.world,s.world);
});
test('age changes physical ability while intelligence and mentality keep growing',()=>{
  const s=createLife({seed:24});s.age=38;s.curve='early';s.route='corporate';
  for(const id of Object.keys(s.abilities))s.abilities[id]=90;
  s.abilities.intelligence=101;s.abilities.mentality=101;
  for(let i=0;i<40;i++){
    const before={...s.abilities};grow(s,CONFIG,true);
    assert.ok(s.abilities.speed<before.speed||before.speed===1);
    assert.ok(s.abilities.intelligence>before.intelligence);assert.ok(s.abilities.mentality>before.mentality);
    assert.ok(Object.values(s.aptitudes).every(a=>Number.isInteger(a)&&a>=1&&a<=5));
  }
});
test('configurable ability age bands apply independently in youth, young, and adult years',()=>{
  const baselineConfig=structuredClone(CONFIG);
  baselineConfig.growth.rushChance=0;baselineConfig.growth.spikeChance=0;baselineConfig.growth.aptitudeDrift=0;
  baselineConfig.growth.ageBands=Object.fromEntries(Object.keys(CONFIG.growth.abilities).map(id=>[id,{youth:1,young:1,adult:1}]));
  for(const [age,band] of [[15,'youth'],[16,'young'],[23,'adult']]){
    const original=createLife({seed:2718});original.age=age;original.curve='standard';original.rush=0;
    for(const id of Object.keys(original.aptitudes))original.aptitudes[id]=3;
    const tunedConfig=structuredClone(baselineConfig);
    tunedConfig.growth.ageBands.speed[band]=1.5;tunedConfig.growth.ageBands.pass[band]=.5;
    const base=structuredClone(original),tuned=structuredClone(original);
    const baseGains=grow(base,baselineConfig).gains,tunedGains=grow(tuned,tunedConfig).gains;
    assert.ok(tunedGains.speed>baseGains.speed,`speed should grow faster at age ${age}`);
    assert.ok(tunedGains.pass<baseGains.pass,`pass should grow slower at age ${age}`);
  }
});
test('a position-defined ability without a specific tuning row uses default growth rules',()=>{
  const original=POSITIONS.GK;
  POSITIONS.GK={abilities:[...POSITIONS.MF.abilities,{id:'keeping',label:'セービング'}],bias:[]};
  try{
    const s=createLife({position:'GK',seed:12});s.age=16;
    const {gains}=grow(s,CONFIG);
    assert.ok(Number.isFinite(gains.keeping));assert.ok(gains.keeping>0);
  }finally{
    if(original)POSITIONS.GK=original;else delete POSITIONS.GK;
  }
});
test('a position match model records custom season stats in yearly and career totals',()=>{
  const original=POSITIONS.TEST_GK;
  POSITIONS.TEST_GK={
    name:'テストGK',abilities:[{id:'keeping',label:'セービング'}],weights:{keeping:1},bias:[],
    stats:[['saves','セーブ']],amateurTitle:'テストGK',
    matchModel:{seasonStats:(_s,{appearances,form})=>({saves:Math.round(appearances*(1+form))})},
  };
  try{
    const amateur=advanceYear(createLife({position:'TEST_GK',seed:72})).state;
    const season=amateur.seasons[0],report=resultOf(amateur);
    assert.ok(Number.isFinite(season.saves));assert.ok(season.saves>=0);
    assert.equal(report.totals.saves,season.saves);
    assert.ok(Object.values(report.totals).every(Number.isFinite));

    const pro=createLife({position:'TEST_GK',seed:73});
    pro.age=18;pro.phase='pro';pro.route='pro';pro.contract='pro';pro.clubId='j3-1';pro.team='テストクラブ';
    pro.firstPro={age:18,clubId:'j3-1',name:'テストクラブ',category:'J3',from:'local'};
    const played=advanceProYear(pro),proReport=resultOf(played.state);
    assert.ok(Number.isFinite(played.event.saves));
    assert.equal(proReport.proTotals.saves,played.event.saves);
    assert.ok(Object.values(proReport.proTotals).every(Number.isFinite));
  }finally{
    if(original)POSITIONS.TEST_GK=original;else delete POSITIONS.TEST_GK;
  }
});
test('setting the event gates to guaranteed values reaches international and overseas branches',()=>{
  const config=structuredClone(CONFIG);
  config.contracts.threshold=-1000;config.contracts.routeBase.local=1;config.contracts.categoryWeights={J1:1};
  config.pro.overseasThreshold=0;config.pro.overseasChance=1;
  config.pro.nationalThreshold=0;config.pro.nationalChance=1;
  config.pro.promotionChance=0;config.pro.relegationChance=0;config.pro.transferChance=0;
  let s=beginPro(chooseOffer(atDecision(18,44,config),'pro',config));
  let next=advanceProYear(s,config);s=next.state;
  assert.equal(next.event.category,'J1');assert.ok(next.event.caps>0);
  assert.ok(next.event.events.some(event=>event.kind==='national'));
  next=advanceProYear(s,config);
  assert.equal(next.event.category,'海外');assert.ok(next.event.events.some(event=>event.kind==='overseas'));
});
test('match performance can reverse a close ability-based scout evaluation',()=>{
  const a=atDecision(),b=structuredClone(a);
  for(const id of Object.keys(a.abilities)){a.abilities[id]=60;b.abilities[id]=61;}
  a.tournaments=[];b.tournaments=[];
  a.seasons.slice(-3).forEach(s=>{s.opportunity=.9;s.performance=.9;});
  b.seasons.slice(-3).forEach(s=>{s.opportunity=.3;s.performance=.3;});
  assert.ok(scoutRating(a)>scoutRating(b));
});
test('tournament heroics help near-pro candidates, never team wins alone',()=>{
  const s=atDecision();s.tournaments=[{age:18,personalImpact:1,wins:8}];
  for(const id of Object.keys(s.abilities))s.abilities[id]=58;
  const boosted=scoutRating(s);s.tournaments[0].personalImpact=0;
  assert.ok(boosted>scoutRating(s));
  for(const id of Object.keys(s.abilities))s.abilities[id]=25;
  const low=scoutRating(s);s.tournaments[0].personalImpact=1;assert.equal(scoutRating(s),low);
});
test('long J2 career can outrank minimal J1 appearances',()=>{
  const make=(category,n,apps)=>({firstPro:{},caps:0,seasons:Array.from({length:n},()=>({category,appearances:apps,starts:apps*.8,performance:.7}))});
  const long=careerScore(make('J2',10,30)),short=careerScore(make('J1',1,2));
  assert.ok(long>short);assert.ok(careerRank(long)<careerRank(short));
  for(let score=0;score<=25000;score+=100)assert.ok(careerRank(score)>=1&&careerRank(score)<=CONFIG.ranking.cohort);
});
test('in-play rank compares against the same-age cohort, not finished careers',()=>{
  let s=createLife({seed:11});
  assert.equal(currentRank(s),null);
  const ranks=[];
  while(s.phase==='playing'&&s.age<12){s=advanceYear(s).state;ranks.push(currentRank(s));}
  for(const r of ranks)assert.ok(r>=1&&r<=CONFIG.ranking.cohort);
  // A typical child sits mid-pack rather than near last place on the lifetime scale.
  assert.ok(ranks.at(-1)<CONFIG.ranking.cohort*.95,`rank ${ranks.at(-1)}`);
  assert.ok(ranks.at(-1)<resultOf(s).rank);
  assert.equal(careerScoreAt(s,s.age),careerScore(s));
  assert.equal(careerScoreAt(s,6),0);
});
test('results expose neither latent talent nor ability aptitude values',()=>{
  const s=chooseOffer(atDecision(),'retire'),r=resultOf(s),serialized=JSON.stringify(r);
  for(const key of ['aptitudes','talent','ceiling','rng'])assert.ok(!serialized.includes(`"${key}"`));
  assert.equal(Object.keys(r.abilities).length,8);
});
test('maximum amateur age has a terminal decision rather than an endless route',()=>{
  const s=atDecision();s.age=CONFIG.pathways.amateurMaxAge;s.offers=generateOffers(s);
  assert.deepEqual(s.offers.map(o=>o.id),['retire']);assert.equal(chooseOffer(s,'retire').phase,'done');
});
