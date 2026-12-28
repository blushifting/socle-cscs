/* Visionneuse 3D : tourner (un doigt), zoomer (deux doigts ou molette), déplacer (deux doigts), toucher une pièce.
   vue3d(canvas, {pieces:{nom:{c:couleur|null, o:opacité}}, cote:'d'|'2', vue:[lacet,site], cadre:[noms], toucher:fn}) */
window.vue3d = function(cv, opts){
  const A = window.ANAT3D, D = Math.PI/180;
  const gl = cv.getContext('webgl', {antialias:true, alpha:true, premultipliedAlpha:true, preserveDrawingBuffer:!!opts.garde});
  if(!gl || !A) return null;
  if(!A.V){
    const oct = (s,T)=>{ const b=atob(s), u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return new T(u.buffer); };
    A.V = oct(A.v,Int16Array); A.F = oct(A.f,Uint16Array); A.v = A.f = null;
    /* normales lissées, en octets */
    A.N = new Int8Array(A.V.length/3*4);
    A.parts.forEach(p=>{
      const o=p.v[0]*3, V=A.V, n=new Float32Array(p.v[1]*3);
      for(let i=p.f[0]*3;i<(p.f[0]+p.f[1])*3;i+=3){
        const a=A.F[i]*3,b=A.F[i+1]*3,c=A.F[i+2]*3, x1=V[o+b]-V[o+a],y1=V[o+b+1]-V[o+a+1],z1=V[o+b+2]-V[o+a+2],x2=V[o+c]-V[o+a],y2=V[o+c+1]-V[o+a+1],z2=V[o+c+2]-V[o+a+2];
        let x=y1*z2-z1*y2,y=z1*x2-x1*z2,z=x1*y2-y1*x2; const l=Math.sqrt(Math.hypot(x,y,z))||1; x/=l;y/=l;z/=l;
        for(const k of [a,b,c]){ n[k]+=x; n[k+1]+=y; n[k+2]+=z; }
      }
      for(let i=0;i<p.v[1];i++){ const l=Math.hypot(n[i*3],n[i*3+1],n[i*3+2])||1; for(let k=0;k<3;k++) A.N[(p.v[0]+i)*4+k]=Math.round(n[i*3+k]/l*127); }
    });
  }
  const sh=(t,s)=>{ const o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); return o; };
  const pr=gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, `attribute vec3 p; attribute vec3 n; uniform mat4 VP,TF; uniform mat3 R; uniform float mi; varying vec3 N,L,W;
    void main(){ vec3 q=p*.01; L=q; q.x*=mi; vec3 m=n; m.x*=mi; m=mat3(TF)*m; q=(TF*vec4(q,1.)).xyz; W=q; N=R*m; gl_Position=VP*vec4(q,1.); }`));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec3 N,L,W; uniform vec4 c,cl; uniform vec3 s,t,cc,ca,cw; uniform float mode,hl,plat,fib;
    float h(float x){ return fract(sin(x*91.7)*4375.5); }
    float bruit(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
    void main(){
      if(dot(W,cl.xyz)>cl.w) discard;
      if(!gl_FrontFacing && mode<1.5 && cl.w<900.){ vec2 g=W.xy*5.5, gi=floor(g), gf=fract(g); gf=gf*gf*(3.-2.*gf); vec4 gh=fract(sin(vec4(dot(gi,vec2(12.9,78.2)),dot(gi+vec2(1.,0.),vec2(12.9,78.2)),dot(gi+vec2(0.,1.),vec2(12.9,78.2)),dot(gi+1.,vec2(12.9,78.2))))*437.5); float q=mix(mix(gh.x,gh.y,gf.x),mix(gh.z,gh.w,gf.x),gf.y); gl_FragColor=vec4(mix(c.rgb*1.04,s*2.0,.10+.34*q)*c.a,c.a); return; }
      if(mode>1.5){ gl_FragColor=c; return; }
      vec3 n=normalize(N), k=c.rgb; vec3 LL=normalize(vec3(-.4,.62,.68));
      float d=max(dot(n,LL),0.), am=n.y*.5+.5, f=pow(1.-abs(n.z),2.6);
      if(fib>.5){ vec3 q=L-cc; float u=dot(q,ca); vec3 r=q-u*ca; float x=plat>.5? dot(r,cw)*3.4 : atan(dot(r,cross(ca,cw)),dot(r,cw))*7.;
        float b=bruit(x+u*.05)*.6+bruit(x*2.7-u*.08)*.4; k*=.80+.34*b; if(plat<.5) k=mix(k,t,smoothstep(.86,.99,abs(u)/hl)*.75); }
      else k*=.94+.10*bruit(L.y*.8+L.x*.5);
      vec3 z=mix(s*k*1.6, k, .30+.52*d+.24*am); z=mix(z,s,f*.62);
      z+=pow(max(dot(reflect(-LL,n),vec3(0.,0.,1.)),0.),18.)*(fib>.5?.16:.10);
      gl_FragColor=vec4(z*c.a,c.a); }`));
  gl.linkProgram(pr); gl.useProgram(pr);
  const U={}; ['VP','TF','cl','R','mi','c','s','t','cc','ca','cw','mode','hl','plat','fib'].forEach(k=>U[k]=gl.getUniformLocation(pr,k));
  const ap=gl.getAttribLocation(pr,'p'), an=gl.getAttribLocation(pr,'n');
  const buf=(t,d)=>{ const b=gl.createBuffer(); gl.bindBuffer(t,b); gl.bufferData(t,d,gl.STATIC_DRAW); return b; };
  const bV=buf(gl.ARRAY_BUFFER,A.V), bN=buf(gl.ARRAY_BUFFER,A.N), bF=buf(gl.ELEMENT_ARRAY_BUFFER,A.F);
  gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(an);
  const par={}; A.parts.forEach((p,i)=>{ par[p.n]=p; p.i=i+1; });
  const mul=(a,b)=>{ const o=new Float32Array(16); for(let c=0;c<4;c++)for(let r=0;r<4;r++){ let s=0; for(let k=0;k<4;k++) s+=a[k*4+r]*b[c*4+k]; o[c*4+r]=s; } return o; };
  const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255);
  const BASE={os:'#e9dcc0',ca:'#c6d2d2',mu:'#cf6f62',mp:'#bd6156',te:'#ece4d2'}, OMBRE={os:'#6d5a40',ca:'#5b6f73',mu:'#5e211c',mp:'#521b17',te:'#7a6d52'};
  const st={yaw:0,pit:0,dist:100,c:[0,90,0],pieces:{},cote:'2',sel:null};
  const FOV=22*D; let but=null, raf=0;
  function cadre(noms){
    /* muscle présent des deux côtés et trop écarté (bras, mollets) : cadrer un seul côté */
    const large = noms.length<8 && noms.every(n=>par[n]&&par[n].m) && Math.min(...noms.map(n=>par[n].b[0]))<-13 && Math.max(...noms.map(n=>par[n].b[4]-par[n].b[1]))<45;
    let b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
    noms.forEach(n=>{ const p=par[n]; if(!p) return; const q=p.b; const cotes = p.m && st.cote==='2' && !large ? [1,-1] : [1];
      cotes.forEach(m=>{ const x0=m>0?q[0]:-q[3], x1=m>0?q[3]:-q[0]; b=[Math.min(b[0],x0),Math.min(b[1],q[1]),Math.min(b[2],q[2]),Math.max(b[3],x1),Math.max(b[4],q[4]),Math.max(b[5],q[5])]; }); });
    const r=Math.hypot(b[3]-b[0],b[4]-b[1],b[5]-b[2])/2, as=cv.clientWidth/Math.max(1,cv.clientHeight);
    const hx=Math.max(b[3]-b[0],(b[5]-b[2]))/2, hy=(b[4]-b[1])/2, t=Math.tan(FOV/2);
    return {c:[(b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2], d:Math.max(hy/t, hx/t/as, r*.62/t/Math.max(1,as))*1.05+r*.45};
  }
  function matrices(){
    const w=cv.width,h=cv.height, f=1/Math.tan(FOV/2), zn=Math.max(2,st.dist-130), zf=st.dist+140;
    const P=new Float32Array([f*h/w,0,0,0, 0,f,0,0, 0,0,(zf+zn)/(zn-zf),-1, 0,0,2*zf*zn/(zn-zf),0]);
    const cy=Math.cos(st.yaw*D),sy=Math.sin(st.yaw*D),cp=Math.cos(st.pit*D),sp=Math.sin(st.pit*D);
    const R=[cy,sy*sp,-sy*cp, 0,cp,sp, sy,-cy*sp,cy*cp], c=st.c;
    const V=new Float32Array([R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,0,0,0,1]);
    for(let r=0;r<3;r++) V[12+r]=-(R[r]*c[0]+R[3+r]*c[1]+R[6+r]*c[2]); V[14]-=st.dist;
    return {VP:mul(P,V),R:new Float32Array(R)};
  }
  function lots(){
    const L=[]; Object.keys(st.pieces).forEach(n=>{ const p=par[n], s=st.pieces[n]; if(!p||!s||s.o===0) return;
      (p.m && st.cote==='2' ? [1,-1] : [1]).forEach(m=>L.push({p,s,m})); }); return L;
  }
  const ID=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  function tracer(l,mode,c){
    const p=l.p; gl.uniformMatrix4fv(U.TF,false,l.s.tf||ID); const k0=l.s.cl===false?null:opts.coupe; gl.uniform4fv(U.cl,k0||[0,0,0,1000]); gl.uniform1f(U.mode,mode); gl.uniform1f(U.mi,l.m); gl.uniform4f(U.c,c[0],c[1],c[2],c[3]);
    if(mode<1.5){ const k=hex(OMBRE[p.t]), s=l.s.c?hex(l.s.c).map(v=>v*.30):k; gl.uniform3f(U.s,s[0],s[1],s[2]); gl.uniform3f(U.t,.93,.88,.80);
      gl.uniform3fv(U.cc,p.c); gl.uniform3fv(U.ca,p.a); gl.uniform3fv(U.cw,p.w); gl.uniform1f(U.hl,p.h); gl.uniform1f(U.plat,p.p); gl.uniform1f(U.fib,p.t==='mu'||p.t==='mp'?1:0); }
    gl.bindBuffer(gl.ARRAY_BUFFER,bV); gl.vertexAttribPointer(ap,3,gl.SHORT,false,0,p.v[0]*6);
    gl.bindBuffer(gl.ARRAY_BUFFER,bN); gl.vertexAttribPointer(an,3,gl.BYTE,true,4,p.v[0]*4);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,bF); gl.drawElements(gl.TRIANGLES,p.f[1]*3,gl.UNSIGNED_SHORT,p.f[0]*6);
  }
  function taille(){ const r=opts.ratio||Math.min(window.devicePixelRatio||1,2), w=Math.round(cv.clientWidth*r), h=Math.round(cv.clientHeight*r); if(w&&(cv.width!==w||cv.height!==h)){ cv.width=w; cv.height=h; } return r; }
  function rendu(){
    if(!cv.clientWidth) return; taille(); const m=matrices(); st.m=m;
    gl.viewport(0,0,cv.width,cv.height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(U.VP,false,m.VP); gl.uniformMatrix3fv(U.R,false,m.R);
    const L=lots(), coul=l=>{ let c=hex(l.s.c||BASE[l.p.t]); if(!l.s.c && (l.p.t==='mu')){ const v=((l.p.i*37)%11-5)/5; c=[c[0]+v*.045,c[1]+v*.075,c[2]+v*.06]; } if(l.s.g){ const g=(c[0]+c[1]+c[2])/3; c=c.map(q=>q*.22+(.50+g*.52)*.78); } return [...c,l.s.o===undefined?1:l.s.o]; };
    L.filter(l=>!(l.s.o<1)).forEach(l=>tracer(l,0,coul(l)));
    const T=L.filter(l=>l.s.o<1); if(T.length){
      gl.colorMask(false,false,false,false); T.forEach(l=>tracer(l,0,coul(l))); gl.colorMask(true,true,true,true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); T.forEach(l=>tracer(l,0,coul(l))); gl.depthFunc(gl.LESS); }
    if(opts.apres) opts.apres(projeter);
  }
  function projeter(q){ const m=st.m.VP, w=m[3]*q[0]+m[7]*q[1]+m[11]*q[2]+m[15]; return [((m[0]*q[0]+m[4]*q[1]+m[8]*q[2]+m[12])/w*.5+.5)*cv.clientWidth, (.5-(m[1]*q[0]+m[5]*q[1]+m[9]*q[2]+m[13])/w*.5)*cv.clientHeight]; }
  function piece(x,y){ /* passe d'identifiants, lue sous le doigt */
    const r=taille(), m=matrices(); gl.viewport(0,0,cv.width,cv.height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.uniformMatrix4fv(U.VP,false,m.VP); gl.uniformMatrix3fv(U.R,false,m.R);
    lots().forEach(l=>{ if(!(l.s.o<.5)) tracer(l,2,[l.p.i/255,l.m<0?1:0,0,1]); });
    const px=new Uint8Array(4); gl.readPixels(Math.round(x*r),cv.height-Math.round(y*r),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px); rendu();
    const p=A.parts[px[0]-1]; return p?p.n:null;
  }
  function boucle(){ raf=0; if(but){ let e=0; ['yaw','pit','dist'].forEach(k=>{ const d=but[k]-st[k]; st[k]+=d*.2; e+=Math.abs(d); }); for(let i=0;i<3;i++){ const d=but.c[i]-st.c[i]; st.c[i]+=d*.2; e+=Math.abs(d); } if(e<.15) but=null; else dem(); } rendu(); }
  function dem(){ if(!raf) raf=requestAnimationFrame(boucle); }
  function aller(v,noms,sec,recul){
    const f=noms?(noms.d?{c:noms.c.slice(),d:noms.d}:cadre(noms)):{c:st.c.slice(),d:st.dist}; if(noms&&!noms.d) f.d*=recul||opts.recul||1; st.yaw=((st.yaw+180)%360+360)%360-180; let y=v?v[0]:st.yaw; while(y-st.yaw>180) y-=360; while(y-st.yaw<-180) y+=360;
    but={yaw:y,pit:v?v[1]:st.pit,dist:f.d,c:f.c}; if(noms) st.ref=f.d;
    if(sec || matchMedia('(prefers-reduced-motion:reduce)').matches){ st.yaw=but.yaw; st.pit=but.pit; st.dist=but.dist; st.c=but.c; but=null; } dem();
  }
  /* gestes */
  const pt=new Map(); let depl=0, t0=0, ecart=0, mil=null;
  const pan=(dx,dy)=>{ const k=2*st.dist*Math.tan(FOV/2)/cv.clientHeight, R=st.m.R; for(let i=0;i<3;i++) st.c[i]+=-dx*k*R[i*3]+dy*k*R[i*3+1]; };
  const zoom=f=>{ st.dist=Math.max((st.ref||150)*.16,Math.min((st.ref||150)*1.8,st.dist*f)); };
  cv.addEventListener('pointerdown',e=>{ if(opts.molette==='clic') cv.focus({preventScroll:true}); cv.setPointerCapture(e.pointerId); pt.set(e.pointerId,[e.clientX,e.clientY]); but=null; if(pt.size===1){ depl=0; t0=e.timeStamp; } ecart=0; mil=null; });
  cv.addEventListener('pointermove',e=>{ if(!pt.has(e.pointerId)) return; const a=pt.get(e.pointerId), dx=e.clientX-a[0], dy=e.clientY-a[1]; pt.set(e.pointerId,[e.clientX,e.clientY]); depl+=Math.abs(dx)+Math.abs(dy);
    if(pt.size===1){ if(e.shiftKey||e.buttons===2) pan(dx,dy); else { st.yaw+=dx*.45; st.pit=Math.max(-85,Math.min(85,st.pit+dy*.35)); } }
    else { const q=[...pt.values()], d=Math.hypot(q[0][0]-q[1][0],q[0][1]-q[1][1]), m=[(q[0][0]+q[1][0])/2,(q[0][1]+q[1][1])/2]; if(ecart) zoom(ecart/d); if(mil) pan(m[0]-mil[0],m[1]-mil[1]); ecart=d; mil=m; depl+=9; }
    dem(); });
  const fin=e=>{ const un=pt.size===1; pt.delete(e.pointerId); ecart=0; mil=null; if(un && depl<9 && e.type==='pointerup' && e.timeStamp-t0<600 && opts.toucher){ const r=cv.getBoundingClientRect(); opts.toucher(piece(e.clientX-r.left,e.clientY-r.top)); } };
  cv.addEventListener('pointerup',fin); cv.addEventListener('pointercancel',fin); cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{ if(opts.molette==='clic' && document.activeElement!==cv) return; e.preventDefault(); but=null; zoom(Math.exp(e.deltaY*.0012)); dem(); },{passive:false});
  const ro=new ResizeObserver(()=>dem()); ro.observe(cv);
  st.pieces=opts.pieces||{}; st.cote=opts.cote||'2'; aller(opts.vue||[0,4],opts.cadre||Object.keys(st.pieces),true);
  if(opts.recul){ st.dist*=opts.recul; }
  return {etat:st, par, rendu, dem, aller, piece, projeter, zoom:f=>{ but=null; zoom(f); dem(); }, pieces(p){ st.pieces=p; dem(); },
    fin(){ ro.disconnect(); cancelAnimationFrame(raf); const x=gl.getExtension('WEBGL_lose_context'); if(x) x.loseContext(); }};
};

/* ---- corps coupé par les plans anatomiques (BIO-001) ---- */
(function(){
function dec(s,T){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new T(u.buffer)}
function mesh(o){var q=dec(o.v,Int16Array),f=dec(o.f,Uint16Array),v=new Float32Array(q.length),n=new Float32Array(q.length),i;for(i=0;i<q.length;i++)v[i]=q[i]/100;
 for(i=0;i<f.length;i+=3){var a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3,x1=v[b]-v[a],y1=v[b+1]-v[a+1],z1=v[b+2]-v[a+2],x2=v[c]-v[a],y2=v[c+1]-v[a+1],z2=v[c+2]-v[a+2],nx=y1*z2-z1*y2,ny=z1*x2-x1*z2,nz=x1*y2-y1*x2;[a,b,c].forEach(function(k){n[k]+=nx;n[k+1]+=ny;n[k+2]+=nz})}
 for(i=0;i<n.length;i+=3){var l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}return{v:v,n:n,f:f}}
function mul(a,b){var o=new Float32Array(16);for(var c=0;c<4;c++)for(var r=0;r<4;r++){var s=0;for(var k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o}
var I=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function tr(x,y,z){var m=I.slice();m[12]=x;m[13]=y;m[14]=z;return m}
function rx(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])}
function ry(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])}
function rz(a){var c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])}
function mir(){var m=I.slice();m[0]=-1;return m}
function ap(m,p){return[0,1,2].map(function(r){return m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]})}
function tube(pts,r,cone){var v=[],n=[],f=[],k=10;for(var i=0;i<pts.length;i++){var a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(d[0],d[1],d[2])||1;d=d.map(function(q){return q/l});var h=Math.abs(d[1])>.9?[1,0,0]:[0,1,0],u=[d[1]*h[2]-d[2]*h[1],d[2]*h[0]-d[0]*h[2],d[0]*h[1]-d[1]*h[0]];l=Math.hypot(u[0],u[1],u[2]);u=u.map(function(q){return q/l});var w=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],R=cone?cone[i]:r;for(var j=0;j<k;j++){var t=j/k*6.2832,c=Math.cos(t),s=Math.sin(t),N=[u[0]*c+w[0]*s,u[1]*c+w[1]*s,u[2]*c+w[2]*s];v.push(pts[i][0]+N[0]*R,pts[i][1]+N[1]*R,pts[i][2]+N[2]*R);n.push(N[0],N[1],N[2]);if(i){var p=(i-1)*k+j,q=(i-1)*k+(j+1)%k;f.push(p,q,p+k,q,q+k,p+k)}}}return{v:new Float32Array(v),n:new Float32Array(n),f:new Uint16Array(f)}}
window.plans3D=function(root,data,opts){opts=opts||{};
 var cv=root.querySelector('canvas'),gl=cv.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true,preserveDrawingBuffer:!!opts.garde});if(!gl)return null;
 var vs='attribute vec3 p,n;uniform mat4 M,V,P;varying vec3 N,W;void main(){vec4 w=V*M*vec4(p,1.);N=mat3(V)*mat3(M)*n;W=w.xyz;gl_Position=P*w;}';
 var fsr='precision mediump float;varying vec3 N,W;uniform vec4 c;uniform vec3 s;uniform float lit;void main(){if(lit<.5){gl_FragColor=vec4(c.rgb*c.a,c.a);return;}vec3 n=normalize(N);if(!gl_FrontFacing&&lit<1.5)n=-n;vec3 L=normalize(vec3(-.45,.7,.75));float d=max(dot(n,L),0.),h=n.y*.5+.5,r=pow(1.-max(n.z,0.),3.);vec3 k=mix(s,c.rgb,.18+.55*d+.27*h);k=mix(k,s*.72,r*.7);float sp=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),22.)*.10;gl_FragColor=vec4(k+sp,1.);}';
 function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o}
 var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fsr));gl.linkProgram(pr);gl.useProgram(pr);
 var U={};['M','V','P','c','s','lit'].forEach(function(k){U[k]=gl.getUniformLocation(pr,k)});var ap0=gl.getAttribLocation(pr,'p'),an=gl.getAttribLocation(pr,'n');gl.enableVertexAttribArray(ap0);gl.enableVertexAttribArray(an);
 function up(m){var o={k:m.f.length};o.a=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,o.a);gl.bufferData(gl.ARRAY_BUFFER,m.v,gl.STATIC_DRAW);o.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.bufferData(gl.ARRAY_BUFFER,m.n,gl.STATIC_DRAW);o.i=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.i);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.f,gl.STATIC_DRAW);return o}
 function quad(a,b,c,d){var q=[].concat(a,b,c,d);return{v:new Float32Array(q),n:new Float32Array(12),f:new Uint16Array([0,1,2,0,2,3])}}
 function cadre(a,b,c,d){function s(p,q){var r=[];for(var i=0;i<2;i++)r.push(p.map(function(v,k){return v+(q[k]-v)*i}));return tube(r,.55)}return[s(a,b),s(b,c),s(c,d),s(d,a)]}
 var corps=up(mesh(data.corps)),bras=up(mesh(data.bras)),E=[18.4,140,-.4],main=[26,78,2.8],D=Math.PI/180;
 var PL={sagittal:{q:[[0,-2,-42],[0,-2,42],[0,186,42],[0,186,-42]],axe:[[-52,140,-.4],[52,140,-.4]],yaw:-38,pitch:10,rot:function(t){return rx(-t*110*D)},rep:0},
  frontal:{q:[[-50,-2,0],[50,-2,0],[50,186,0],[-50,186,0]],axe:[[18.4,140,-46],[18.4,140,46]],yaw:28,pitch:8,rot:function(t){return rz(t*105*D)},rep:0},
  transversal:{q:[[-50,140,-46],[50,140,-46],[50,140,46],[-50,140,46]],axe:[[18.4,92,-.4],[18.4,190,-.4]],yaw:-24,pitch:24,rot:function(t){return mul(ry(-(1-t)*92*D+ -8*D),rz(83*D))},rep:0}};
 Object.keys(PL).forEach(function(k){var p=PL[k];p.quad=up(quad.apply(null,p.q));p.cad=cadre.apply(null,p.q).map(up);p.ax=up(tube(p.axe,1.05));
  var arc=[],i,B=[main[0]-E[0],main[1]-E[1],main[2]-E[2]];for(i=0;i<=30;i++){var w=ap(p.rot(.04+i/30*.9),B);arc.push([w[0]*1.13+E[0],w[1]*1.13+E[1],w[2]*1.13+E[2]])}
  p.arc=up(tube(arc,1.15));var e=arc[30],g=arc[28],d=[e[0]-g[0],e[1]-g[1],e[2]-g[2]],l=Math.hypot(d[0],d[1],d[2]);d=d.map(function(v){return v/l});p.fl=up(tube([0,.01,9].map(function(s){return[e[0]+d[0]*s,e[1]+d[1]*s,e[2]+d[2]*s]}),0,[.01,3.8,.05]))});
 var st={plan:opts.plan||'sagittal',yaw:0,pitch:0,t:.55,auto:!matchMedia('(prefers-reduced-motion:reduce)').matches&&!opts.fige};
 function col(n){var x=document.createElement('canvas').getContext('2d');x.fillStyle=getComputedStyle(root).getPropertyValue(n).trim()||'#888';var h=x.fillStyle;return[1,3,5].map(function(i){return parseInt(h.substr(i,2),16)/255})}
 function trace(o,M,c,a,s,lit){gl.uniformMatrix4fv(U.M,false,M);gl.uniform4f(U.c,c[0],c[1],c[2],a);var z=s||c.map(function(v){return v*.55});gl.uniform3f(U.s,z[0],z[1],z[2]);gl.uniform1f(U.lit,lit===undefined?1:lit);gl.bindBuffer(gl.ARRAY_BUFFER,o.a);gl.vertexAttribPointer(ap0,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.vertexAttribPointer(an,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.i);gl.drawElements(gl.TRIANGLES,o.k,gl.UNSIGNED_SHORT,0)}
 function rendu(){var w=cv.clientWidth,h=cv.clientHeight,r=Math.min(devicePixelRatio||1,2);if(!w)return;if(cv.width!==Math.round(w*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  var as=w/h,fv=1/Math.tan(13*D),zn=100,zf=1100,P=new Float32Array([fv/as,0,0,0,0,fv,0,0,0,0,(zf+zn)/(zn-zf),-1,0,0,2*zf*zn/(zn-zf),0]),dist=Math.max(462,462*.86/as);
  var V=mul(tr(0,0,-dist),mul(rx(st.pitch*D),mul(ry(st.yaw*D),tr(0,-92,0))));gl.uniformMatrix4fv(U.P,false,P);gl.uniformMatrix4fv(U.V,false,V);
  var pk=col('--pk3'),ps=col('--pk3s'),ac=col('--accent'),mu=col('--mu'),p=PL[st.plan];
  trace(corps,I,pk,1,ps,2);trace(bras,mir(),pk,1,ps,2);var A=mul(tr(E[0],E[1],E[2]),mul(p.rot(st.t),tr(-E[0],-E[1],-E[2])));trace(bras,A,mu,1,mu.map(function(v){return v*.45}),2);
  trace(p.ax,I,col('--text'),1,col('--muted'));trace(p.arc,I,mu,1);trace(p.fl,I,mu,1);p.cad.forEach(function(c){trace(c,I,ac,1)});
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);trace(p.quad,I,ac,.30,null,0);gl.depthMask(true)}
 var but=null,t0=0,vis=true,raf=0;
 function boucle(now){raf=0;var on=false;if(st.auto&&vis&&!drag){var ph=((now-t0)/3600)%1;st.t=.5-.5*Math.cos(ph*2*Math.PI);on=true}if(but){st.yaw+=(but[0]-st.yaw)*.14;st.pitch+=(but[1]-st.pitch)*.14;if(Math.abs(but[0]-st.yaw)+Math.abs(but[1]-st.pitch)<.2)but=null;on=true}rendu();if(on)dem()}
 function dem(){if(!raf)raf=requestAnimationFrame(boucle)}
 var drag=null;cv.addEventListener('pointerdown',function(e){drag=[e.clientX,e.clientY];but=null;cv.setPointerCapture(e.pointerId)});
 cv.addEventListener('pointermove',function(e){if(!drag)return;st.yaw+=(e.clientX-drag[0])*.5;st.pitch=Math.max(-12,Math.min(70,st.pitch+(e.clientY-drag[1])*.35));drag=[e.clientX,e.clientY];dem()});
 ['pointerup','pointercancel'].forEach(function(k){cv.addEventListener(k,function(){drag=null;dem()})});
 function plan(k,sec){st.plan=k;st.yaw=((st.yaw+180)%360+360)%360-180;but=[PL[k].yaw,PL[k].pitch];if(sec){st.yaw=but[0];st.pitch=but[1];but=null}t0=performance.now()-(st.auto?0:0);dem()}
 if(window.IntersectionObserver)new IntersectionObserver(function(e){vis=e[0].isIntersecting;if(vis)dem()}).observe(cv);
 new ResizeObserver(dem).observe(cv);plan(st.plan,true);
 return{plan:plan,rendu:rendu,etat:st,dem:dem,lecture:function(b){st.auto=b;dem()}}}
})();

/* ---------------------------------------------------------------- scènes 3D des fiches et fenêtre plein écran
   Une figure porte data-3d="id" ; l'application lui ajoute le bouton « Voir en 3D ». */
(function(){
  const C={or:'#e0963a', vert:'#4f9f78', violet:'#8d78c4', rouge:'#cf5f57', bleu:'#5b8fc0', ocre:'#b98a55'};
  const o=l=>Object.fromEntries(l.map(n=>[n,{}])), D=Math.PI/180;
  const THORAX=['cotes','cartilages','sternum','thoraciques','cervicales'];
  const S={
    coiffe:{titre:'La coiffe des rotateurs', cote:'d', base:o(['omoplate','clavicule','humerus']), cadre:['omoplate','clavicule','sus-epineux','sous-epineux'], recul:1.04, vue:[205,14],
      vues:[['De face',[-20,8]],['De dos',[205,14]],['De côté',[95,10]]],
      groupes:[['Sus-épineux',['sus-epineux'],C.or,1],['Sous-épineux',['sous-epineux'],C.vert,1],['Petit rond',['petit-rond'],C.violet,1],['Sous-scapulaire',['sous-scapulaire'],C.rouge,1],['Deltoïde',['deltoide-ant','deltoide-moy','deltoide-post'],null,0,.42],['Cage thoracique',THORAX,null,0]]},
    epaule:{titre:"Les quatre articulations de l'épaule", cote:'d', base:o(['omoplate','clavicule','humerus',...THORAX]), cadre:['omoplate','clavicule','sternum'], vue:[-14,8],
      vues:[['De face',[-14,8]],['De dos',[200,10]],['Du dessus',[-10,62]]],
      points:[[[-1.6,133.9,5.2],'1','sterno-claviculaire'],[[-15,136.4,-1.4],'2','acromio-claviculaire'],[[-14.4,132.4,-1],'3','gléno-humérale'],[[-9,128,-6.6],'4','scapulo-thoracique']], groupes:[]},
    rythme:{titre:"L'omoplate suit le bras", cote:'d', base:o(['omoplate','clavicule','humerus','radius','ulna','main',...THORAX]), cadre:{c:[-21,132,-2],d:300}, vue:[186,6],
      vues:[['De dos',[190,6]],['De face',[-8,6]],['De côté',[95,6]]], groupes:[], curseur:1},
    hanche:{titre:'La hanche', cote:'2', base:o(['bassin','sacrum','femur','lombaires']), cadre:['bassin','sacrum'], recul:1.15, vue:[-24,6],
      vues:[['De face',[-24,6]],['De dos',[160,6]],['Du dessus',[-20,70]]],
      groupes:[['Grand fessier',['grand-fessier'],null,0],['Moyen fessier',['moyen-fessier'],C.or,0],['Petit fessier',['petit-fessier'],C.vert,0],['Ilio-psoas',['ilio-psoas'],C.violet,0],['Adducteurs',['adducteurs'],C.ocre,0]]},
    mollet:{titre:"Le mollet et le tendon d'Achille", cote:'d', base:o(['tibia','fibula','pied','femur','rotule']), cadre:['tibia','pied'], vue:[140,6],
      vues:[['De dos',[165,6]],['De côté',[95,4]],['De face',[-10,4]]], groupes:[['Gastrocnémien',['gastrocnemien'],null,1],['Soléaire',['soleaire'],C.or,1],["Tendon d'Achille",['achille'],'#e9e2cf',1]]},
    ischios:{titre:'Les ischio-jambiers', cote:'d', base:o(['bassin','sacrum','femur','rotule','tibia','fibula']), cadre:['bassin','femur','tibia'], vue:[150,4],
      vues:[['De dos',[160,4]],['De côté',[95,4]]], groupes:[['Biceps fémoral',['biceps-femoral'],C.or,1],['Semi-tendineux',['semi-tendineux'],C.rouge,1],['Semi-membraneux',['semi-membraneux'],C.violet,1],['Grand fessier',['grand-fessier'],null,0,.45]]},
    squat:{titre:'Les muscles du squat', cote:'2', base:o(['bassin','sacrum','lombaires','femur','rotule','tibia','fibula']), cadre:['bassin','femur'], vue:[60,4], recul:1.1,
      vues:[['De face',[0,4]],['De côté',[80,4]],['De dos',[180,4]]], groupes:[['Quadriceps',['droit-femoral','vaste-lat','vaste-med','vaste-int'],C.rouge,1],['Grand fessier',['grand-fessier'],C.or,1],['Adducteurs',['adducteurs'],C.violet,1],['Ischio-jambiers',['biceps-femoral','semi-tendineux','semi-membraneux'],C.vert,0],['Érecteurs du rachis',['erecteurs'],C.bleu,0]]},
    dos:{titre:'Les muscles qui tiennent le dos', cote:'2', base:o(['bassin','sacrum','lombaires','disques',...THORAX,'crane']), cadre:['cotes','bassin'], vue:[200,6],
      vues:[['De dos',[180,4]],['De côté',[100,4]]], groupes:[['Érecteurs du rachis',['erecteurs'],C.rouge,1],['Carré des lombes',['carre-lombes'],C.or,1],['Grand dorsal',['grand-dorsal'],C.vert,0,.55],['Trapèze',['trapeze-sup','trapeze-moy','trapeze-inf'],C.violet,0,.55]]},
    pectoral:{titre:'Le grand pectoral et ses voisins', cote:'2', base:o(['omoplate','clavicule','humerus',...THORAX]), cadre:['pectoral-stern','deltoide-moy'], vue:[-22,6], recul:1.1,
      vues:[['De face',[0,6]],['De trois quarts',[-40,10]]], groupes:[['Chef claviculaire',['pectoral-clav'],C.or,1],['Chef sternocostal',['pectoral-stern'],C.rouge,1],['Deltoïde antérieur',['deltoide-ant'],C.vert,1],['Triceps',['triceps-long','triceps-lat','triceps-med'],C.violet,0]]},
    dorsal:{titre:'Le grand dorsal et ses voisins', cote:'2', base:o(['omoplate','clavicule','humerus','bassin','sacrum','lombaires',...THORAX]), cadre:['grand-dorsal','trapeze-moy'], vue:[165,6],
      vues:[['De dos',[180,4]],['De côté',[110,6]],['De face',[0,4]]], groupes:[['Grand dorsal',['grand-dorsal'],C.rouge,1],['Trapèze inférieur',['trapeze-inf'],C.or,1],['Biceps',['biceps'],C.vert,1],['Grand pectoral',['pectoral-clav','pectoral-stern'],C.violet,0]]},
    plans:{titre:'Les trois plans', plans:1}
  };
  window.SCENES3D=S;
  /* transformations rigides (matrices 4x4 en colonnes) */
  const rotZ=(c,a)=>{ const k=Math.cos(a*D), s=Math.sin(a*D); return new Float32Array([k,s,0,0,-s,k,0,0,0,0,1,0,c[0]-k*c[0]+s*c[1],c[1]-s*c[0]-k*c[1],0,1]); };
  const ap=(m,p)=>[0,1,2].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r]);
  const mul=(a,b)=>{ const o=new Float32Array(16); for(let c=0;c<4;c++)for(let r=0;r<4;r++){ let s=0; for(let k=0;k<4;k++) s+=a[k*4+r]*b[c*4+k]; o[c*4+r]=s; } return o; };
  /* élévation du bras (degrés) : 1,7° gléno-huméral pour 1° d'omoplate ; la clavicule suit un peu */
  window.poseEpaule=function(P,el){
    const om=el/2.7, cl=Math.min(16,om*.34), SC=[-1.1,133.9,4.9], AC=[-14.6,136,-1.4], GH=[-16.29,132.61,-.8];
    const mC=rotZ(SC,-cl), aC=ap(mC,AC), dep=[1,0,0,0,0,1,0,0,0,0,1,0,aC[0]-AC[0],aC[1]-AC[1],aC[2]-AC[2],1];
    const mO=mul(rotZ(aC,-om),new Float32Array(dep)), g=ap(mO,GH), mH=mul(rotZ(g,-el),new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,g[0]-GH[0],g[1]-GH[1],g[2]-GH[2],1]));
    const met=(n,m)=>{ if(P[n]) P[n]={...P[n],tf:m}; }; met('clavicule',mC); met('omoplate',mO); ['humerus','radius','ulna','main'].forEach(n=>met(n,mH)); return om;
  };
  let v=null, el=null;
  window.ouvrir3D=function(id){
    const s=S[id]; if(!s) return;
    fermer3D(true); el=document.createElement('div'); el.id='v3'; el.setAttribute('role','dialog'); el.setAttribute('aria-label',s.titre);
    el.innerHTML='<header><b>'+s.titre+'</b><button class="btn" data-x>Fermer</button></header><div class="v3-c"><canvas></canvas><p class="v3-a">un doigt : tourner · deux doigts : zoomer et déplacer</p></div><footer></footer>';
    document.body.appendChild(el); document.body.style.overflow='hidden'; el.querySelector('[data-x]').onclick=()=>fermer3D();
    try{ history.pushState({ov:1},''); }catch(e){}
    const cv=el.querySelector('canvas'), ft=el.querySelector('footer');
    if(s.plans){ plansScene(cv,ft,el); return; }
    const on={}; s.groupes.forEach((g,i)=>on[i]=!!g[3]);
    const pieces=()=>{ const P={...s.base}; s.groupes.forEach((g,i)=>{ if(on[i]) g[1].forEach(n=>P[n]={...(g[2]?{c:g[2]}:{}),...(g[4]?{o:g[4]}:{})}); }); if(s.curseur) poseEpaule(P,+(ft.querySelector('input')||{value:0}).value); return P; };
    let pins=[]; if(s.points) pins=s.points.map(p=>{ const e=document.createElement('span'); e.className='v3-p'; e.textContent=p[1]; el.querySelector('.v3-c').appendChild(e); return [p[0],e]; });
    v=vue3d(cv,{pieces:pieces(),cote:s.cote,cadre:s.cadre,vue:s.vue,recul:s.recul,apres:pj=>pins.forEach(([q,e])=>{ const a=pj(q); e.style.transform='translate('+(a[0]-13)+'px,'+(a[1]-13)+'px)'; })});
    if(!v){ el.querySelector('.v3-c').innerHTML='<p class="empty">La 3D n\'est pas disponible sur cet appareil.</p>'; return; }
    let h='<div class="v3-v">'+s.vues.map((q,i)=>'<button class="btn" data-v="'+i+'">'+q[0]+'</button>').join('')+'</div>';
    if(s.groupes.length) h+='<div class="v3-g">'+s.groupes.map((g,i)=>'<button data-g="'+i+'" aria-pressed="'+on[i]+'"><i style="background:'+(g[2]||'#cf6f62')+'"></i>'+g[0]+'</button>').join('')+'</div>';
    if(s.points) h+='<ol class="v3-l">'+s.points.map(p=>'<li>'+p[2]+'</li>').join('')+'</ol>';
    if(s.curseur) h+='<label class="v3-r"><span>Lever le bras</span><input type="range" min="0" max="135" value="0" step="1"><output></output></label>';
    ft.innerHTML=h;
    ft.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{ v.aller(s.vues[b.dataset.v][1],s.cadre); });
    ft.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{ const i=b.dataset.g; on[i]=!on[i]; b.setAttribute('aria-pressed',on[i]); v.pieces(pieces()); });
    if(s.curseur){ const r=ft.querySelector('input'), out=ft.querySelector('output'), m=()=>{ const P=pieces(), om=poseEpaule(P,+r.value); v.pieces(P); out.textContent='bras '+r.value+'° = '+Math.round(r.value-om)+'° gléno-huméral + '+Math.round(om)+'° omoplate'; }; r.oninput=m; m(); }
  };
  window.fermer3D=function(depuisRetour){ if(v){ v.fin(); v=null; } if(!el) return false; el.remove(); el=null; document.body.style.overflow=''; if(!depuisRetour){ window.ignorePop3D&&window.ignorePop3D(); history.back(); } return true; };
  window.ouverte3D=()=>!!el;
  function plansScene(cv,ft,root){
    const T={sagittal:['sépare la gauche de la droite','médio-latéral','flexion, extension'],frontal:["sépare l'avant de l'arrière",'antéro-postérieur','abduction, adduction'],transversal:['sépare le haut du bas','longitudinal','rotations']};
    ft.innerHTML='<div class="v3-v">'+Object.keys(T).map((k,i)=>'<button class="btn" data-p="'+k+'" aria-pressed="'+!i+'">'+k+'</button>').join('')+'</div><p class="v3-t"></p>';
    const a=plans3D(root,window.PLANS3D), t=ft.querySelector('.v3-t'), m=k=>{ t.innerHTML='Le plan '+T[k][0]+'. Axe <b>'+T[k][1]+'</b> : '+T[k][2]+'.'; }; m('sagittal'); if(!a) return;
    v={fin(){ a.lecture(false); }};
    ft.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{ ft.querySelectorAll('[data-p]').forEach(c=>c.setAttribute('aria-pressed',c===b)); m(b.dataset.p); a.plan(b.dataset.p); });
  }
})();
