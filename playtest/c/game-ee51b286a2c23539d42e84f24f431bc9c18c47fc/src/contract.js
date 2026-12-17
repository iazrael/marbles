// 《野生球台 · 雨后温室》 v1 · 共享契约。舞台坐标按已核准原画像素，y 向下。
// 不含任何游戏实现。三路开发必须以此为唯一真源；可增内部字段，不得自改外部接口。
export const W = 1086, H = 1448, STEP = 1 / 120, R = 24;
export const BUMPERS = [
  {x:451, y:335, r:53}, {x:547, y:264, r:52}, {x:641, y:335, r:53}
]; // i=0 左、1 中、2 右；圆心为碰撞平面底盘，不是透视图的帽盖顶点
export const FLIPPERS = [
  {x:211, y:1069, len:222, rest:0.364, up:-0.52, base:32, tip:19},
  {x:834, y:1069, len:222, rest:Math.PI-0.364, up:Math.PI+0.52, base:32, tip:19}
]; // 两个角都是从 +x 轴顺时针的绝对弧度，永不取模
export const SOCKETS = {
  coil:{x:799, y:578, r:83}, magnet:{x:841, y:831, r:52},
  vine:{x:524, y:1198, r:0}
}; // 未装配时底座是可穿越的平面纹理；仅激活后产生物理效果
export const RAMP = {x:251, y:704, r:55}; // 左坡道下口；允许物理层围绕它设置有方向的捕获扇区
export const LAUNCH = {x:1029, y:851}; // 静止银球中心。向下蓄力最多约 48 逻辑单位，切勿移出轨道
// The bright inner bevel and the swept ball-centre sensor share one radius.
export const HEART = {x:520, y:680, r:68, opening:.32};
export const DRAIN = {x:524, y:1290}; // 完成漏球判断；藤蔓触发线在其上方

/*
A: src/physics.js -> export function createPhysics()
 const p = createPhysics(); // 已上膛
 p.park()  -> void          // 新球就位、清动量、挡板回落；不能重置计分/机关
 p.cancelHold() -> void    // 松开左板 / 暂停 / 失焦时重置磁花分流预备，不改变球路
 p.launch(power) -> void    // power 归一化 0..1，仅 ready 有效，轻点也能出轨；不发事件（C 发 launch）
 p.step(STEP, input) -> Event[] // 每步按先后发一次，空为 []；未发射时也可 step，drained 不重发
 p.flips -> {type:'active_flip',slot,i,position,x,y}[] // 真上挥接触；slot 为它之前的同一步事件数
 p.state -> {ball:{x,y,vx,vy,mode,progress}, angles:[left,right],magnetReady:boolean}
   mode: 'ready'|'launch'|'free'|'ramp'|'return'|'drained'，progress 轨道进度 0..1，坐标实时有效
   input: {left:boolean,right:boolean,power:number,modules:string[],shield:boolean,heart?:boolean,returnRail?:boolean}
   modules: 'coil' | 'magnet' | 'vine' 的已装配列表，可共存；shield 仅指本球藤蔓救球尚可用
   Event: {type:string,x:number,y:number,i?:number,strength?:number,cradle?:boolean} // cradle 仅标记磁花低抛
   type = 'bumper'(i 从 0 到当前灯数减一)|'wall'|'flipper'(i=0/1)|'ramp'(刚入口即且只发一次)
        |'coil'|'magnet'|'vine'(救球成功)|'drain'(过截止线一次)|'rescue'(卡球低频自救)|'heart'(开芯后的有效挡板击球从任意方向入圈)|'pull'(磁花补救，无分)
        |'rail_exit'(首次盛放的回流轨出口，无分；仅正赛与回放显式允许 returnRail)
   strength: 可选 0..1；不重复上报持续接触。world px/s。无 DOM、无计时器、无声音、无计分。

B: src/render.js -> export async function createRenderer(canvas)
 const renderer = await createRenderer(canvas); // 完成位图预载/解码后 resolve
 renderer.resize(cssWidth,cssHeight,dpr) // C 设 canvas CSS 布局、传真实尺寸；B 设 backing buffer、处理映射
 renderer.render(frame, events) // 每次 rAF 一次，events 为该帧累计事件，传完清空；无事件 []
 frame: {
   time:number, dt:number, // 秒，暂停冻结，dt 可为 0
   phase:'ready'|'playing'|'choice'|'over'|'paused',
   ball:{x,y,vx,vy,mode,progress}, angles:[left,right], // p.state 中同名字段
   left:boolean,right:boolean,power:number,modules:string[],shield:boolean, // input 同名字段
   seed:'coil'|'vine'|null, receiving:'magnet'|'vine'|'rail'|null, magnetReady:boolean, // 正赛
   charged:boolean, lit:number, blooms:number, reducedMotion:boolean // lit=3~5 位 bitmask 第 i 位对应花钮 i
 }
 B 还收到 C 产生的事件（同 Event 并可附 module/points）：
 'launch' | 'seed' (source:'coil'|'vine') | 'grow' (module:'coil'|'magnet'|'vine',x,y) | 'discharge' (lamps: 本次新点亮的花灯 bitmask, source: 命中的机关) | 'bloom'
 | 'open' (铜瓣展开) | 'save' (开球保护) | 'reset' (整局重置时清粒子)。所有事件均有 x,y。
 B 只画球台/机关/球/挡板/发射器/场景光影/局内特效。HUD、控件、提示、数字计分、声音全归 C。
C: index.html / style.css / src/main.js / src/rules.js / src/audio.js。唯一持有循环与局状态。
 输入与渲染如上。C 不直接写 p.state，p.step 逐步消费事件；推进后再画当前状态。
 C 对尚未消耗的藤蔓传 shield=true，收到 vine 事件的那一步立即改 false。
*/
