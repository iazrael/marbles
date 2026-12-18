import { RAMP } from './contract.js';
import { track } from './tracks.js';

export const CREEK_MOUTH=Object.freeze({x:716,y:858,r:46});
export const ROOT_RETURN=track([
  [RAMP.x,RAMP.y],[197,676],[151,692],[145,743],[158,796],[194,840],[230,880],
]);
export const CREEK_TO_LOTUS=track([
  [CREEK_MOUTH.x,CREEK_MOUTH.y],[704,820],[679,785],[650,748],[613,713],
]);

// Posts can move or be added. The leftmost/rightmost visible bud owns the
// branch, irrespective of its index. Middle buds still score as normal.
export function flowerSide(posts,id){
  if(!posts||posts.length<2)return null;
  const post=posts.find(p=>p.i===id);
  if(!post)return null;
  if(posts.every(p=>p.i===id||p.x>post.x))return 'left';
  if(posts.every(p=>p.i===id||p.x<post.x))return 'right';
  return null;
}

// The short chute only accepts an advancing ball at its open lower lip.
// Test the actual distance travelled this microstep, including fast shots.
export function entersCreek(x,y,ball){
  const {x:cx,y:cy,r}=CREEK_MOUTH;
  if (ball.vy> -390 || ball.vx>450 || ball.vx< -1600 || y<cy-10) return false;
  const dx=ball.x-x,dy=ball.y-y, rx=x-cx,ry=y-cy;
  const den=dx*dx+dy*dy;
  if(!den || rx*rx+ry*ry<=r*r)return false;
  const u=Math.max(0,Math.min(1,-(rx*dx+ry*dy)/den));
  const ex=rx+u*dx,ey=ry+u*dy;
  return ex*ex+ey*ey<=r*r && Math.abs(ex)<r*.79;
}
