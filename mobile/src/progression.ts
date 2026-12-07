export function progressRank(xp:number){
 const level=Math.floor(Math.max(0,xp)/100)+1;
 const ranks=[{min:1,name:'Гражданин вселенной'},{min:5,name:'Странник'},{min:10,name:'Хранитель'},{min:20,name:'Воин Черного Пламени'},{min:50,name:'Легенда вселенной'},{min:100,name:'Бессмертный'}];
 const rank=[...ranks].reverse().find(r=>level>=r.min)??ranks[0];
 return {level,rank:rank.name,progress:Math.max(0,xp)%100,next:ranks.find(r=>r.min>level)?.name??null};
}
