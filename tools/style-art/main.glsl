float dist(vec3 p){ return map(p).x; }
vec3 nrm(vec3 p,float e){ vec2 k=vec2(1,-1)*e; return normalize(k.xyy*dist(p+k.xyy)+k.yyx*dist(p+k.yyx)+k.yxy*dist(p+k.yxy)+k.xxx*dist(p+k.xxx)); }
void main(){
  vec2 u=(gl_FragCoord.xy*2.-R)/R.y;
  vec3 f=normalize(TA-RO), r=normalize(cross(f,vec3(sin(ROLL),cos(ROLL),0))), v=cross(r,f), d=normalize(f*FOV+r*u.x+v*u.y);
  float t=.05; vec2 h=vec2(0); bool hit=false;
  for(int i=0;i<150;i++){ h=map(RO+d*t); if(h.x<.0006*t){hit=true;break;} t+=h.x*STEP; if(t>FAR)break; }
  if(!hit&&!(t<FAR&&h.x<.006*t)){ o0=vec4(0,0,1,1e3); o1=vec4(0,1,1,0); o2=vec4(d,0); return; }
  vec3 p=RO+d*t, n=nrm(p,.0012*t), L=normalize(SUN);
  float s=1., q=.03; for(int i=0;i<34;i++){ float e=dist(p+n*.012+L*q); s=min(s,9.*e/q); q+=clamp(e,.015,.35); if(s<.01||q>7.)break; }
  float a=0.; for(int i=1;i<=5;i++){ float e=AO*float(i); a+=(e-dist(p+n*e))/pow(1.7,float(i)); }
  o0=vec4(dot(n,r),dot(n,v),-dot(n,f),t);
  o1=vec4(h.y,max(dot(n,L),0.)*clamp(s,0.,1.),clamp(1.-a*(.32/AO),0.,1.),dot(n,L));
  o2=vec4(p,1);
}
