#include <stdio.h>
#include <stdlib.h>
#include <math.h>
// max-height raster of triangles: tris.bin (float32 x,y,z * 3 per tri) -> dsm.f32 (W*H), NaN where empty
int main(int c, char**v){ FILE*f=fopen(v[1],"rb"); fseek(f,0,SEEK_END); long n=ftell(f)/36; fseek(f,0,SEEK_SET);
 float*t=malloc(n*36); fread(t,36,n,f); fclose(f);
 const float X0=-6000,Z0=-5000,CS=2; const int W=6000,H=6000; float*d=malloc(4L*W*H); for(long i=0;i<(long)W*H;i++)d[i]=-1e9f;
 for(long k=0;k<n;k++){ float*p=t+k*9; float ax=(p[0]-X0)/CS,az=(p[2]-Z0)/CS,bx=(p[3]-X0)/CS,bz=(p[5]-Z0)/CS,cx=(p[6]-X0)/CS,cz=(p[8]-Z0)/CS;
  float ay=p[1],by=p[4],cy=p[7];
  int x0=(int)floorf(fminf(ax,fminf(bx,cx))),x1=(int)ceilf(fmaxf(ax,fmaxf(bx,cx))),z0=(int)floorf(fminf(az,fminf(bz,cz))),z1=(int)ceilf(fmaxf(az,fmaxf(bz,cz)));
  if(x0<0)x0=0; if(z0<0)z0=0; if(x1>W-1)x1=W-1; if(z1>H-1)z1=H-1;
  float den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
  if(fabsf(den)<1e-9f){ // degenerate (vertical wall seen from above): splat the vertices
   float*q[3]={p,p+3,p+6}; for(int j=0;j<3;j++){int X=(int)((q[j][0]-X0)/CS),Z=(int)((q[j][2]-Z0)/CS); if(X>=0&&Z>=0&&X<W&&Z<H&&d[(long)Z*W+X]<q[j][1])d[(long)Z*W+X]=q[j][1];} continue;}
  for(int z=z0;z<=z1;z++)for(int x=x0;x<=x1;x++){ float px=x+0.5f,pz=z+0.5f;
   float w0=((bz-cz)*(px-cx)+(cx-bx)*(pz-cz))/den, w1=((cz-az)*(px-cx)+(ax-cx)*(pz-cz))/den, w2=1-w0-w1;
   float e=-0.35f; // a little generous so thin walls register
   if(w0<e||w1<e||w2<e)continue; float y=w0*ay+w1*by+w2*cy; float m=fmaxf(ay,fmaxf(by,cy)); if(y>m)y=m;
   long i=(long)z*W+x; if(d[i]<y)d[i]=y; } }
 for(long i=0;i<(long)W*H;i++) if(d[i]<-1e8f) d[i]=NAN;
 f=fopen(v[2],"wb"); fwrite(d,4,(long)W*H,f); fclose(f); return 0; }
