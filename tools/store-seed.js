(() => {
const iso = n => { const d=new Date(); d.setDate(d.getDate()-n); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const now=new Date().toISOString(); let i=0; const R=(category,n,payload)=>({id:'seed-'+(i++),category,day:iso(n),payload,created:now,modified:now});
const recs=[];
for(let n=0;n<14;n++){ recs.push(R('meal',n,{category:'Öğle',name:'Tavuk ve pilav',calories:820,protein:58,carbs:88,fat:20}),R('meal',n,{category:'Kahvaltı',name:'Yulaf ve yumurta',calories:560,protein:32,carbs:58,fat:20}),...(n?[R('meal',n,{category:'Akşam',name:'Köfte ve bulgur',calories:1060,protein:68,carbs:95,fat:42})]:[]),R('habit',n,{water:1800,sleep:7,steps:7200}),R('checkin',n,{sleep:7,energy:4,soreness:2,mood:4}));
 if(n%2) recs.push(R('workout',n,{name:'Üst Vücut',duration:42,sets:{'Dumbbell Floor Press':{kg:20+(14-n)/2,reps:10},'Goblet Squat':{kg:24,reps:12}}}));
 if(n%3===0) recs.push(...(n===0?[R('weight',15,{weight:77.1,waist:85,bodyFat:17})]:[]),R('weight',n,{weight:77+(n%2)*0.1,waist:84,bodyFat:17})); }
localStorage.setItem('fit-pwa-local-v1:local-primary',JSON.stringify({settings:{profile:{value:{name:'Deniz',height:180,weight:77,age:24,sex:'male',activity:'medium',training:'home',experience:'returning',goal:'cut',focus:'shoulders-abs',sleep:8,water:2500,steps:8000,onboarded:true},modified:now}},records:recs,deleted:[]}));
localStorage.setItem('fit-local-session-user',JSON.stringify({id:'local-primary',email:'yerel@fit.app',user_metadata:{name:'Deniz'},isLocal:true}));
})()
