import { parseOpen, trialSetup } from '../src/race/openTrial.ts';
import { startOpenRace } from '../src/race/open.ts';
const [track,laps,weather,seed='27']=process.argv.slice(2);
const s=trialSetup(parseOpen(new URLSearchParams(`open=race&format=open&class=gt3&track=${track}&laps=${laps}&seed=${seed}&weather=${weather}`)) as any);
const r=await startOpenRace(s);while(!r.race.finished)r.advance();
const x=r.result(),n:any={},c=(k:string)=>n[k]=(n[k]??0)+1;
for(const e of r.events){if(e.type==='hip-check')c('hip-'+e.note);else if(e.type==='failure')c('fail-'+e.note);else if(['lean','spin','contact','overtake','barrier','mistake','slide','offtrack'].includes(e.type))c(e.type)}
const t=(r.race as any).cars.map((q:any)=>q.ext.tyre?.compound);
console.log(track,laps,weather,x.checksum,'best',Math.min(...x.rows.map(q=>q.bestLapMs??1e9)),'fin',x.rows.filter(q=>q.status==='finished').length+'/'+x.rows.length,'stops',x.rows.map(q=>q.stops).join(''),'end tyres',[...new Set(t)].map(k=>k+':'+t.filter((z:any)=>z===k).length).join(),JSON.stringify(n));
