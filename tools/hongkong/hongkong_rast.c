// gcc -O2 -shared -fPIC. Triangles seen from above: highest and lowest point in each cell
#include <math.h>
void rast(const float *p, int n, float x0, float z0, float c, int w, int h, float *top, float *bot) {   // p: n triangles, 9 floats each (x y z)
  for (int t = 0; t < n; t++, p += 9) {
    float ax=(p[0]-x0)/c, az=(p[2]-z0)/c, bx=(p[3]-x0)/c, bz=(p[5]-z0)/c, dx=(p[6]-x0)/c, dz=(p[8]-z0)/c;
    float mnx=fminf(ax,fminf(bx,dx)), mxx=fmaxf(ax,fmaxf(bx,dx)), mnz=fminf(az,fminf(bz,dz)), mxz=fmaxf(az,fmaxf(bz,dz));
    int i0=(int)floorf(mnx), i1=(int)floorf(mxx), j0=(int)floorf(mnz), j1=(int)floorf(mxz);
    if (i0<0) i0=0; if (j0<0) j0=0; if (i1>=w) i1=w-1; if (j1>=h) j1=h-1;
    float D=(bz-dz)*(ax-dx)+(dx-bx)*(az-dz), lo=fminf(p[1],fminf(p[4],p[7])), hi=fmaxf(p[1],fmaxf(p[4],p[7]));
    for (int j=j0;j<=j1;j++) for (int i=i0;i<=i1;i++) {
      float y0, y1; int k=j*w+i;
      if (fabsf(D) < 1e-4f || (i1-i0<2 && j1-j0<2)) { y0=lo; y1=hi; }       // a wall, or smaller than a cell
      else { float x=i+0.5f, z=j+0.5f, a=((bz-dz)*(x-dx)+(dx-bx)*(z-dz))/D, b=((dz-az)*(x-dx)+(ax-dx)*(z-dz))/D, g=1-a-b, e=-0.02f; if (a<e||b<e||g<e) continue; y0=y1=a*p[1]+b*p[4]+g*p[7]; }
      if (y1>top[k]) top[k]=y1; if (y0<bot[k]) bot[k]=y0;
    }
  }
}
