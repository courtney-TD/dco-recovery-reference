function coreResupply(s,at,ctx) {
  const round=s.resupply;
  for(const type of round.supplement)s.pool[type]++;
  const candidates=s.order.toReversed().filter(id=>coreMember(s,id)?.resupply && coreHoldings(s,id).length<3);
  candidates.sort((a,b)=>Number(Boolean(s.members[b].qualified))-Number(Boolean(s.members[a].qualified)));
  const choices={};
  function select(index) {
    if(index===candidates.length)return true;
    const id=candidates[index];
    const member=s.members[id];
    const ranking=[...new Set([...(member.resupplyRank??[]),...CORE_ASSETS])];
    for(const type of ranking) {
      if(!coreStockTypes(s,id).includes(type))continue;
      s.pool[type]--;choices[id]=type;
      if(select(index+1))return true;
      delete choices[id];s.pool[type]++;
    }
    return false;
  }
  if(!select(0)){
    round.shortfall=true;
    for(const id of candidates)coreNotice(s,id,'outcome','Resupply','Resupply could not allocate a compatible asset to every participant.',at);
  }
  for(const [id,type] of Object.entries(choices)){
    s.inventory[id][type]='held';
    s.members[id].resupplied=type;
    coreNotice(s,id,'outcome','Resupply complete','You received '+type+'.',at);
  }
  round.closed=true;
  coreEmit(ctx,'resupply.closed',{shortfall:Boolean(round.shortfall),allocated:Object.keys(choices).length});
}
function coreExchange(s,actor,input,at,ctx){
  coreCheckActive(s,at);
  const a=s.members[actor];
  const type=choose(input.type,CORE_ASSETS,'asset');
  requireValue(s.resupply.closed&&at<s.resupply.exchangeUntil&&a.resupplied&&!a.exchanged&&coreHeld(s,actor,type),
    'Exchange is available once after resupply with an unused asset.',409);
  const replacement=coreOrder(coreStockTypes(s,actor),s.seed+':exchange:'+actor)[0];
  requireValue(replacement,'The reserve has no different compatible asset.',409);
  s.pool[type]++;s.pool[replacement]--;
  s.inventory[actor][type]='returned';s.inventory[actor][replacement]='held';
  a.exchanged=true;
  coreEmit(ctx,'resupply.exchanged');
  return 'You exchanged '+type+' for '+replacement+'.';
}
