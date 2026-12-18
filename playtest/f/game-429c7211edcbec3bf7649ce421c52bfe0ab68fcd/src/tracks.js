import { HEART, STEP } from './contract.js';

// Sample a smooth centerline once, then travel by *distance* rather than
// control point index. Even a short plunger tap fully clears the one-way gate.
export function track(points) {
  let length = 0;
  const nodes = [];
  for (let i=0; i<points.length-1; i++) {
    const p0=points[Math.max(i-1,0)], p1=points[i], p2=points[i+1],
      p3=points[Math.min(i+2,points.length-1)];
    for (let n=i?1:0; n<=12; n++) {
      const t=n/12, u=t*t, w=u*t;
      const at=j => 0.5*((-t+2*u-w)*p0[j]+(2-5*u+3*w)*p1[j]+
        (t+4*u-3*w)*p2[j]+(w-u)*p3[j]);
      const x=at(0), y=at(1), prev=nodes[nodes.length-1];
      if (prev) length+=Math.hypot(x-prev.x,y-prev.y);
      nodes.push({x,y,s:length});
    }
  }
  return {nodes,length};
}

// A covered raceway from the iris to the left cradle. The brass channel
// and the ball use the same nodes, including in elongated portrait layouts.
export const returnPath=track([
  [HEART.x,HEART.y],[466,754],[350,810],[245,826],[225,850],[230,880],
]);
export const gatherTime=17*STEP, returnTime=91*STEP;
