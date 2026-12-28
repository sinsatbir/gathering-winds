#include <math.h>
#include <string.h>
// triangles in a picture: xy per corner (pixels), depth per corner, k values per corner. out: k values per pixel, zb: depth (starts at -1e9, nearest = largest)
void raster(int n, const float*xy, const float*dep, int k, const float*at, int W, int H, float*zb, float*out, float grow){
  for(int t=0;t<n;t++){ const float*p=xy+t*6,*d=dep+t*3,*a=at+t*3*k; float den=(p[3]-p[5])*(p[0]-p[4])+(p[4]-p[2])*(p[1]-p[5]); if(fabsf(den)<1e-9f) continue;
    int x0=floorf(fminf(p[0],fminf(p[2],p[4])))-1,x1=ceilf(fmaxf(p[0],fmaxf(p[2],p[4])))+1,y0=floorf(fminf(p[1],fminf(p[3],p[5])))-1,y1=ceilf(fmaxf(p[1],fmaxf(p[3],p[5])))+1; if(x0<0)x0=0; if(y0<0)y0=0; if(x1>W-1)x1=W-1; if(y1>H-1)y1=H-1;
    float sz=sqrtf(fabsf(den)), e=-grow/(sz>1?sz:1); if(e<-0.5f)e=-0.5f;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ float px=x+0.5f,py=y+0.5f,w0=((p[3]-p[5])*(px-p[4])+(p[4]-p[2])*(py-p[5]))/den,w1=((p[5]-p[1])*(px-p[4])+(p[0]-p[4])*(py-p[5]))/den,w2=1-w0-w1; if(w0<e||w1<e||w2<e)continue;
      float z=w0*d[0]+w1*d[1]+w2*d[2]; long i=(long)y*W+x; if(z<=zb[i])continue; zb[i]=z; for(int j=0;j<k;j++)out[i*k+j]=w0*a[j]+w1*a[k+j]+w2*a[2*k+j]; } } }

// the same with a cut-out picture: values 0 and 1 are the place in it, al its alpha (w x h), what is clearer than thr is not there
void rastercut(int n, const float*xy, const float*dep, int k, const float*at, int W, int H, float*zb, float*out, const float*al, int w, int h, float thr){
  for(int t=0;t<n;t++){ const float*p=xy+t*6,*d=dep+t*3,*a=at+t*3*k; float den=(p[3]-p[5])*(p[0]-p[4])+(p[4]-p[2])*(p[1]-p[5]); if(fabsf(den)<1e-9f) continue;
    int x0=floorf(fminf(p[0],fminf(p[2],p[4]))),x1=ceilf(fmaxf(p[0],fmaxf(p[2],p[4]))),y0=floorf(fminf(p[1],fminf(p[3],p[5]))),y1=ceilf(fmaxf(p[1],fmaxf(p[3],p[5]))); if(x0<0)x0=0; if(y0<0)y0=0; if(x1>W-1)x1=W-1; if(y1>H-1)y1=H-1;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ float px=x+0.5f,py=y+0.5f,w0=((p[3]-p[5])*(px-p[4])+(p[4]-p[2])*(py-p[5]))/den,w1=((p[5]-p[1])*(px-p[4])+(p[0]-p[4])*(py-p[5]))/den,w2=1-w0-w1; if(w0<0||w1<0||w2<0)continue;
      float z=w0*d[0]+w1*d[1]+w2*d[2]; long i=(long)y*W+x; if(z<=zb[i])continue; float u=w0*a[0]+w1*a[k]+w2*a[2*k],v=w0*a[1]+w1*a[k+1]+w2*a[2*k+1]; u-=floorf(u); v-=floorf(v); int ix=u*w,iy=v*h; if(ix>w-1)ix=w-1; if(iy>h-1)iy=h-1; if(al[(long)iy*w+ix]<thr)continue;
      zb[i]=z; for(int j=0;j<k;j++)out[i*k+j]=w0*a[j]+w1*a[k+j]+w2*a[2*k+j]; } } }
