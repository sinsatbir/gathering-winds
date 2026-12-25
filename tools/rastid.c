#include <stdio.h>
#include <stdlib.h>
#include <math.h>
// id raster (4 m) of triangles: tris file + int32 id per triangle -> int32 map, -1 empty
int main(int c,char**v){FILE*f=fopen(v[1],"rb");fseek(f,0,SEEK_END);long n=ftell(f)/36;fseek(f,0,SEEK_SET);float*t=malloc(n*36);if(fread(t,36,n,f)!=n)return 1;fclose(f);
 f=fopen(v[2],"rb");int*id=malloc(n*4);if(fread(id,4,n,f)!=n)return 1;fclose(f);
 const float X0=-6000,Z0=-5000,CS=4;const int W=3000,H=3000;int*d=malloc(4L*W*H);for(long i=0;i<(long)W*H;i++)d[i]=-1;
 for(long k=0;k<n;k++){float*p=t+k*9;float ax=(p[0]-X0)/CS,az=(p[2]-Z0)/CS,bx=(p[3]-X0)/CS,bz=(p[5]-Z0)/CS,cx=(p[6]-X0)/CS,cz=(p[8]-Z0)/CS;
  int x0=floorf(fminf(ax,fminf(bx,cx))),x1=ceilf(fmaxf(ax,fmaxf(bx,cx))),z0=floorf(fminf(az,fminf(bz,cz))),z1=ceilf(fmaxf(az,fmaxf(bz,cz)));
  if(x0<0)x0=0;if(z0<0)z0=0;if(x1>W-1)x1=W-1;if(z1>H-1)z1=H-1;float den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(fabsf(den)<1e-9f)continue;
  for(int z=z0;z<=z1;z++)for(int x=x0;x<=x1;x++){float px=x+0.5f,pz=z+0.5f;float w0=((bz-cz)*(px-cx)+(cx-bx)*(pz-cz))/den,w1=((cz-az)*(px-cx)+(ax-cx)*(pz-cz))/den,w2=1-w0-w1;
   if(w0<-0.01f||w1<-0.01f||w2<-0.01f)continue;d[(long)z*W+x]=id[k];}}
 f=fopen(v[3],"wb");fwrite(d,4,(long)W*H,f);fclose(f);return 0;}
