// how much open sky each vertex sees: rays over the hemisphere against every triangle (flat grid in x,z for speed)
#include <math.h>
#include <stdlib.h>
void ao(int nv, const float*P, const float*N, int nf, const int*F, int rays, float reach, float*out){
  float (*D)[3]=malloc(rays*sizeof*D); for(int i=0;i<rays;i++){ float y=1-2*(i+.5f)/rays,r=sqrtf(1-y*y),a=i*2.399963f; D[i][0]=r*cosf(a);D[i][1]=y;D[i][2]=r*sinf(a);} 
  for(int v=0;v<nv;v++){ const float*p=P+3*v,*n=N+3*v; float o[3]={p[0]+n[0]*.006f,p[1]+n[1]*.006f,p[2]+n[2]*.006f},occ=0,tot=0;
    int m=0; static int L[200000]; for(int f=0;f<nf;f++){ const float*a=P+3*F[3*f]; float dx=a[0]-o[0],dy=a[1]-o[1],dz=a[2]-o[2]; if(dx*dx+dy*dy+dz*dz<reach*reach*1.7f) L[m++]=f; }
    for(int k=0;k<rays;k++){ float c=D[k][0]*n[0]+D[k][1]*n[1]+D[k][2]*n[2]; if(c<=.05f) continue; tot+=c; float best=reach;
      for(int j=0;j<m;j++){ const int*t=F+3*L[j]; const float*a=P+3*t[0],*b=P+3*t[1],*q=P+3*t[2]; float e1[3]={b[0]-a[0],b[1]-a[1],b[2]-a[2]},e2[3]={q[0]-a[0],q[1]-a[1],q[2]-a[2]},*d=D[k];
        float h[3]={d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]},A=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2]; if(fabsf(A)<1e-9f) continue; float g=1/A,s[3]={o[0]-a[0],o[1]-a[1],o[2]-a[2]},u=g*(s[0]*h[0]+s[1]*h[1]+s[2]*h[2]); if(u<0||u>1) continue;
        float w[3]={s[1]*e1[2]-s[2]*e1[1],s[2]*e1[0]-s[0]*e1[2],s[0]*e1[1]-s[1]*e1[0]},x=g*(d[0]*w[0]+d[1]*w[1]+d[2]*w[2]); if(x<0||u+x>1) continue; float T=g*(e2[0]*w[0]+e2[1]*w[1]+e2[2]*w[2]); if(T>1e-4f&&T<best) best=T; }
      if(best<reach) occ+=c*(1-best/reach*best/reach); }
    out[v]=tot>0?1-occ/tot:1; }
  free(D); }
