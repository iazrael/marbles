// A read-only replay of a real launch. No changes to the physics inputs.
const STRIDE=4, LIMIT=960, LEAD=18, WINDOW=330;
export function createShotEcho(){
  let current=null, prior=null, replay=null, age=0, count=0, burst=null;
  const claimed=new Set();
  function launch(){
    if(current?.hits.length)prior=current;
    replay=prior;
    current={path:[],hits:[]};age=0;claimed.clear();
  }
  function sample(ball){
    if(!current)return;
    if(age<=LIMIT&&age%STRIDE===0)current.path.push({x:ball.x,y:ball.y,mode:ball.mode});
    age++;
  }
  function hit(e,points){
    if(!current||e.type!=='bumper'||!Number.isInteger(e.i))return 0;
    if(age<=LIMIT&&!current.hits.some(h=>h.i===e.i))current.hits.push({i:e.i,x:e.x,y:e.y,at:age});
    const mark=primed().find(h=>h.i===e.i&&Math.hypot(h.x-e.x,h.y-e.y)<150);
    if(!mark||points<=0||claimed.has(e.i))return 0;
    claimed.add(e.i);count++;burst={x:e.x,y:e.y,at:age};return 1200;
  }
  function primed(){return (replay?.hits??[]).filter(h=>age+LEAD>=h.at&&age+LEAD<h.at+WINDOW&&!claimed.has(h.i));}
  function view(){
    const paint=Math.max(0,age+LEAD-1)/STRIDE,i=Math.floor(paint),a=replay?.path[i],b=replay?.path[i+1]??a,u=paint-i;
    const ghost=a&&a.mode!=='drained'?{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u}:null;
    return {ghost,marks:primed(),burst:burst&&age-burst.at<64?{...burst,progress:(age-burst.at)/64}:null,replay:!!replay,count};
  }
  return {launch,sample,hit,view};
}
