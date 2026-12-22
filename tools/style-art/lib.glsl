#version 300 es
precision highp float; precision highp int;
uniform vec2 R;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z)*2.-1.; }
float fbm(vec3 p){ return noise(p)*.55+noise(p*2.1+7.)*.28+noise(p*4.3+3.)*.14; }
// distance to the nearest cell wall: chipped, faceted stone
float facet(vec3 p){ vec3 i=floor(p), f=fract(p); float a=9., b=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z);
    vec3 r=g+.5+.45*vec3(noise(i+g+.5),noise(i+g+31.5),noise(i+g+67.5))-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; }
  return sqrt(b)-sqrt(a); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float ell(vec3 p,vec3 r){ float k0=length(p/r), k1=length(p/(r*r)); return k0*(k0-1.)/max(k1,1e-4); }
float cone(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 e=b-a; float t=clamp(dot(p-a,e)/dot(e,e),0.,1.); return length(p-a-e*t)-mix(ra,rb,t); }
// one finger bone in its own frame: x across, y along, z the back of the hand.
// The section is squarish and the joints are wider than the shaft.
float bone(vec3 p,mat3 m,vec3 o,float L,float ra,float rb){ vec3 q=(p-o)*m; float t=clamp(q.y/L,0.,1.);
  float r=mix(ra,rb,t)*(1.-.11*sin(3.1416*t)); vec2 s=abs(q.xz)*vec2(1.,1.06); float c=pow(pow(s.x,2.7)+pow(s.y,2.7),1./2.7);
  float e=max(-q.y,q.y-L); return e<0.? c-r : length(vec2(c,e))-r; }
void put(inout vec2 h,float d,float id){ if(d<h.x) h=vec2(d,id); }
vec2 map(vec3 p);
