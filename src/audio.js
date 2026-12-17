// 雨后温室 · 物理事件驱动的声音。用户第一次按下后才创建 AudioContext。
// 每个击打由瞬态和不同的余音构成；连续滚动用同一条滤波噪声，不按帧造节点。
export function createSound(startMuted = false, shifting = false) {
  let ctx, master, limiter, bed, roll, lowPass, stream, noise, drag, muted = startMuted, quiet = false;
  let lastRoll = 0, busy = 0, faults = 0;
  const limits = Object.create(null);
  const owned = new Set();
  function abortAudio() {
    faults++;
    try { ctx?.close()?.catch(()=>{}); } catch {}
    ctx=master=bed=roll=lowPass=stream=noise=drag=null;
    owned.clear();busy=0;lastRoll=0;
    for(const key of Object.keys(limits))delete limits[key];
  }
  function setup() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -15;
    limiter.knee.value = 10;
    limiter.ratio.value = 5;
    limiter.attack.value = .003;
    limiter.release.value = .14;
    master.connect(limiter).connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2.13), ctx.sampleRate);
    const a = noise.getChannelData(0);
    for (let i=0; i<a.length; i++) a[i]=Math.random()*2-1;
    const loop = (type, freq, gain, q) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
      s.buffer = noise; s.loop = true;
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      v.gain.value = gain;
      s.connect(f).connect(v).connect(master);
      s.start(0,Math.random());
      return { v, f, s };
    };
    // Rain through glass, rolling against brass, and a softly tensioning spring.
    bed = loop('bandpass',2200,.018,.63);
    ({v:roll,f:lowPass,s:stream} = loop('lowpass',500,0,1.9));
    drag = loop('bandpass',250,0,2.7);
    return true;
  }
  function updateMix() {
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(muted || quiet ? 0 : .72,t,.012);
    if (muted || quiet) {
      for (const s of owned) { try { s.stop(t+.055); } catch {} }
      roll.gain.setTargetAtTime(0,t,.008);
      drag.v.gain.setTargetAtTime(0,t,.008);
    }
  }
  function unlock() {
    if (muted || quiet || faults > 2) return;
    try {
      if (!ctx && !setup()) return;
      if (ctx.state !== 'running') ctx.resume().catch(()=>{});
      updateMix();
    } catch { abortAudio(); }
  }
  function impulse(x, notes, hit, delay=0) {
    if (!ctx || !master || muted || quiet || busy>46) return;
    const t=ctx.currentTime+delay;
    let out=master;
    if (ctx.createStereoPanner) {
      const p=ctx.createStereoPanner();
      p.pan.value=Math.min(.7, Math.max(-.7,(x/1086-.5)*1.35));
      p.connect(master); out=p;
    }
    function envelope(s, source, at, peak, duration, attack=.004) {
      const v=ctx.createGain();
      v.gain.setValueAtTime(.00001, at);
      v.gain.exponentialRampToValueAtTime(peak,at+attack);
      v.gain.exponentialRampToValueAtTime(.00001,at+duration);
      source.connect(v).connect(out);
      owned.add(s); busy++;
      s.onended=()=>{ if(owned.delete(s))busy--; source.disconnect(); v.disconnect(); };
      s.start(at); s.stop(at+duration+.016);
    }
    if (hit) {
      const [freq,gain,dur,q=1]=hit;
      const f=ctx.createBiquadFilter(), s=ctx.createBufferSource();
      s.buffer=noise;
      f.type='bandpass'; f.Q.value=q; f.frequency.value=freq;
      s.connect(f);
      envelope(s,f,t,gain,dur,.001);
    }
    for (const [freq,gain,dur,target=freq,type='sine',offset=0] of notes) {
      const s=ctx.createOscillator(), at=t+offset;
      s.type=type; s.frequency.setValueAtTime(freq,at);
      if (target!==freq) s.frequency.exponentialRampToValueAtTime(target,at+dur*.75);
      envelope(s,s,at,gain,dur);
    }
  }
  function bell(x, f, amp, decay, delay=0) {
    impulse(x,[[f,amp,decay],[f*2.018,amp*.34,decay*.63],[f*3.91,amp*.16,decay*.33]],null,delay);
  }
  function play(e) {
    if (!ctx || muted || quiet) return;
    const {type,x=543,strength=.8}=e, t=ctx.currentTime;
    const k=type+(e.i??'');
    if (limits[k]>t) return;
    limits[k]=t+({wall:.065,flipper:.045,flip:.035,bumper:.088}[type]??.04);
    const s=.35+.65*strength;
    switch(type) {
      case 'flip':
        impulse(x,[[165,.17,.086,78],[1640,.029,.054,1380]],[1800,.14,.042]); break;
      case 'release':
        impulse(x,[[116,.078,.064,82]],[1350,.08,.032]); break;
      case 'wall':
        impulse(x,[[500+x*.2,.045*s,.094,440+x*.2],[1140+x*.7,.021*s,.105]],[2700,.14*s,.046]); break;
      case 'flipper':
        impulse(x,[[320,.18*s,.096,112],[890,.044*s,.062]],[1930,.16*s,.045]); break;
      case 'launch':
        impulse(x,[[110,.2,.27,55],[236,.1,.26,702,'triangle'],[1380,.042,.15,500]],[1100,.25,.18]); break;
      case 'bumper':
        if(e.spent){impulse(x,[[225,.09*s,.067,120]],[1320,.06*s,.028]);break;}
        impulse(x,[[164,.13,.11,80]],[3500,.12,.06]);
        bell(x,[587.33,739.99,880,987.77,1174.66][e.i],.185,.76); break;
      case 'rail_exit':
        impulse(x,[[315,.094,.14,140],[1318.5,.047,.22]],[1830,.095,.062]);break;
      case 'ramp':
        if(shifting){
          [440,587.33,740,880].forEach((f,i)=>bell(x+i*96,f,.103,.52,i*.082));
          break;
        }
        impulse(x,[[220,.087,.64,1760]],[1100,.09,.56]);
        [440,587.33,740,880].forEach((f,i)=>bell(x+i*96,f,.095,.52,i*.082)); break;
      case 'coil': case 'discharge':
        if(shifting){
          // A wooden pop, then pollen falling in a soft ascending cascade.
          if(type==='coil')impulse(x,[[325,.145,.112,150]],[1610,.11,.063]);
          else [880,1108.73,1318.51].forEach((f,i)=>bell(x,f,.087,.51,i*.045));
          break;
        }
        impulse(x,[[850,.086,.24,114,'triangle'],[2120,.043,.23,310]],[3370,.18,.18,.6]);
        if (type==='discharge') bell(x,1174.66,.13,.8,.05);
        break;
      case 'seed':
        if(e.source==='vine')bell(x,739.99,.10,.43);
        else if(shifting)bell(x,880,.09,.34,.028);
        else impulse(x,[[490,.1,.22,1750,'triangle']],[2600,.073,.14]);
        break;
      case 'magnet':
        if(shifting){
          // A soft thump, then either the high spring or a quiet leftward catch.
          impulse(x,[[210,.132,.096,96]],[1240,.095,.046]);
          if(e.cradle){
            impulse(x,[[330,.10,.24,251]],null,.048);
            bell(217,369.99,.078,.42,.155);
          }else{
            impulse(x,[[290,.136,.23,820],[582,.048,.18,1470]],null,.062);
            bell(x,880,.061,.38,.096);
          }
          break;
        }
        if(e.cradle){bell(x,554.36,.10,.45);bell(217,369.99,.09,.52,.13);break;}
        impulse(x,[[247,.108,.48,990],[332,.09,.29,498]]); break;
      case 'launch_feed':
        bell(x,392,.09,.42);bell(x,523.25,.1,.38,.07);break;
      case 'tide':
        impulse(x,[[214,.095,.35,410]],[1180,.15,.13]);
        bell(x,392,.07,.46,.04);bell(x,587.33,.06,.32,.12);break;
      case 'vine': case 'save':
        [294,440,587.33].forEach((f,i)=>bell(x,f,.126,.68,i*.06)); break;
      case 'grow':
        impulse(x,[[140,.12,.42,280]],[1680,.11,.35]);
        [369.99,554.36,740].forEach((f,i)=>bell(x,f,.123,.87,i*.085)); break;
      case 'open':
        impulse(x,[[187,.09,.26,340,'triangle']],[1850,.12,.072]);
        bell(x,440,.105,.48,.09);bell(x,659,.09,.43,.23);break;
      case 'pull':
        impulse(x,[[661,.075,.28,1320]]);break;
      case 'bloom':
        impulse(x,[[146.83,.12,1.8],[220,.1,1.65],[293.66,.066,1.09]],[1600,.1,.49]);
        [587.33,740,880,1174.66,1318.5,1760].forEach((f,i)=>bell(300+i*86,f,.108,1.6,i*.071)); break;
      case 'drain':
        impulse(x,[[196,.12,.28,82],[104,.14,.22,59]],[550,.18,.19]); break;
      case 'over':
        [440,369.99,293.66].forEach((f,i)=>bell(x,f,.099,1.08,i*.13)); break;
      case 'tap': bell(x,740,.073,.24); break;
    }
  }
  function update(ball, power, phase) {
    if (!ctx || !roll || quiet || muted || ctx.currentTime-lastRoll<.036) return;
    lastRoll=ctx.currentTime;
    const speed = phase==='playing' ? Math.min(1,Math.hypot(ball.vx,ball.vy)/1670):0;
    stream.playbackRate.setTargetAtTime(.44+speed*.84,lastRoll,.07);
    roll.gain.setTargetAtTime(speed*.089,lastRoll,.046);
    lowPass.frequency.setTargetAtTime(330+speed*1300,lastRoll,.078);
    drag.v.gain.setTargetAtTime(power*.05,lastRoll,.026);
    drag.f.frequency.setTargetAtTime(250+power*880,lastRoll,.03);
    bed.v.gain.setTargetAtTime(phase==='playing' ? .017 : .011,lastRoll,.25);
  }
  return {
    unlock,
    play(e) { try { play(e); } catch { abortAudio(); } },
    update(ball,power,phase) { try { update(ball,power,phase); } catch { abortAudio(); } },
    setMuted(flag) { muted = flag; if (!muted) unlock(); updateMix(); },
    pause(flag) { quiet = flag; if (!flag) unlock(); updateMix(); },
    get muted(){return muted;}
  };
}
