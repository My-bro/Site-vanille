/* Impact d'une goutte dans un bain du même liquide : Navier-Stokes à surface libre, symétrie de révolution.
   Grille décalée, interface par fonction de distance (WENO5), tension de surface par pression imposée à l'interface.
   Unités capillaires, comme goutte.py.   gcc -O3 -march=native -ffast-math -fopenmp impact.c -lm
   impact <départ.bin> <sortie.bin> <h> <nr> <nz> <zbas> <durée> <images par unité> <viscosité> */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define F(i,j) ((i)+3+(NI)*((j)+3))
#define BAND 8
#define max(a,b) ((a)>(b)?(a):(b))
#define min(a,b) ((a)<(b)?(a):(b))
static int nr,nz,NI,NJ; static double h,z0,nu; static size_t N;
static double *A(void){return calloc(N,sizeof(double));}
/* phi en (i+.5, j+.5) ; u en (i, j+.5) ; w en (i+.5, j) */
static void bc(double*a,int kind){ /* 0 : symétrique, 1 : u, 2 : w */
  #pragma omp parallel for
  for(int j=-3;j<nz+3;j++) for(int g=1;g<=3;g++){
    if(kind==1){a[F(0,j)]=0;a[F(-g,j)]=-a[F(g,j)];a[F(nr,j)]=0;if(g<3)a[F(nr+g,j)]=-a[F(nr-g,j)];}
    else {a[F(-g,j)]=a[F(g-1,j)];a[F(nr+g-1,j)]=a[F(nr-g,j)];}}
  for(int g=1;g<=3;g++) for(int i=-3;i<nr+3;i++){
    if(kind==2){a[F(i,0)]=0;a[F(i,-g)]=-a[F(i,g)];a[F(i,nz+g-1)]=a[F(i,nz-1)];}
    else {a[F(i,-g)]=a[F(i,g-1)];a[F(i,nz+g-1)]=a[F(i,nz-1)];}}
}
static inline double w5(double a,double b,double c,double d,double e){
  double s0=13./12*(a-2*b+c)*(a-2*b+c)+.25*(a-4*b+3*c)*(a-4*b+3*c),s1=13./12*(b-2*c+d)*(b-2*c+d)+.25*(b-d)*(b-d),s2=13./12*(c-2*d+e)*(c-2*d+e)+.25*(3*c-4*d+e)*(3*c-4*d+e),ep=1e-6;
  double a0=.1/((s0+ep)*(s0+ep)),a1=.6/((s1+ep)*(s1+ep)),a2=.3/((s2+ep)*(s2+ep));
  return (a0*(2*a-7*b+11*c)+a1*(-b+5*c+2*d)+a2*(2*c+5*d-e))/(6*(a0+a1+a2));}
static inline double dm(const double*a,size_t k,int s){return w5(a[k-2*s]-a[k-3*s],a[k-s]-a[k-2*s],a[k]-a[k-s],a[k+s]-a[k],a[k+2*s]-a[k+s])/h;}
static inline double dp(const double*a,size_t k,int s){return w5(a[k+3*s]-a[k+2*s],a[k+2*s]-a[k+s],a[k+s]-a[k],a[k]-a[k-s],a[k-s]-a[k-2*s])/h;}
static inline double up(const double*a,size_t k,int s,double v){return v>0?v*dm(a,k,s):v*dp(a,k,s);}
static double*phi,*u,*w,*p,*t1,*t2,*t3,*t4,*K;
static unsigned char*ku,*kw;
static void extend(double*a,unsigned char*k,int ni,int nj,int kind,double*b){
  static unsigned char*n;if(!n)n=malloc(N);
  for(int it=0;it<9;it++){bc(a,kind);memcpy(n,k,N);memcpy(b,a,N*sizeof(double));
    #pragma omp parallel for
    for(int j=0;j<nj;j++)for(int i=0;i<ni;i++){size_t q=F(i,j);if(k[q])continue;double s=0;int c=0;
      if(i>0&&k[q-1]){s+=a[q-1];c++;}if(i<ni-1&&k[q+1]){s+=a[q+1];c++;}if(j>0&&k[q-NI]){s+=a[q-NI];c++;}if(j<nj-1&&k[q+NI]){s+=a[q+NI];c++;}
      if(c){b[q]=s/c;n[q]=1;}}
    memcpy(a,b,N*sizeof(double));memcpy(k,n,N);}
  for(size_t q=0;q<N;q++)if(!k[q])a[q]=0;
  bc(a,kind);}
static void known(void){
  #pragma omp parallel for
  for(int j=0;j<=nz;j++)for(int i=0;i<=nr;i++){size_t q=F(i,j);
    ku[q]=(j<nz)&&(i==0||i==nr||phi[q]<0||phi[q-1]<0);kw[q]=(i<nr)&&(j==0||phi[q]<0||phi[q-NI]<0);}}
static void reinit(int n){
  double*s=t1,*o=t2,*d=t3;bc(phi,0);memcpy(s,phi,N*sizeof(double));double dt=.4*h;
  for(int it=0;it<n;it++){bc(phi,0);memcpy(o,phi,N*sizeof(double));
    #pragma omp parallel for
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);double c=s[q];
      int near=c*s[q-1]<0||c*s[q+1]<0||c*s[q-NI]<0||c*s[q+NI]<0;
      if(near){double gx=max(max(fabs(s[q+1]-s[q-1])/2,fabs(s[q+1]-c)),max(fabs(c-s[q-1]),1e-9)),gy=max(max(fabs(s[q+NI]-s[q-NI])/2,fabs(s[q+NI]-c)),max(fabs(c-s[q-NI]),1e-9));
        double D=h*c/sqrt(gx*gx+gy*gy);phi[q]=o[q]-dt/h*((c>0?1:-1)*fabs(o[q])-D);}
      else{double a=dm(o,q,1),b=dp(o,q,1),e=dm(o,q,NI),f=dp(o,q,NI),sg=c>0?1:-1;
        double g=sg>0?sqrt(max(max(a,0)*max(a,0),min(b,0)*min(b,0))+max(max(e,0)*max(e,0),min(f,0)*min(f,0))):sqrt(max(min(a,0)*min(a,0),max(b,0)*max(b,0))+max(min(e,0)*min(e,0),max(f,0)*max(f,0)));
        phi[q]=max(-BAND*h,min(BAND*h,o[q]-dt*sg*(g-1)));}}}
  bc(phi,0);(void)d;}
static void curv(void){bc(phi,0);
  #pragma omp parallel for
  for(int j=-1;j<=nz;j++)for(int i=-1;i<=nr;i++){size_t q=F(i,j);double x=(phi[q+1]-phi[q-1])/(2*h),y=(phi[q+NI]-phi[q-NI])/(2*h),xx=(phi[q+1]-2*phi[q]+phi[q-1])/(h*h),yy=(phi[q+NI]-2*phi[q]+phi[q-NI])/(h*h),xy=(phi[q+1+NI]-phi[q-1+NI]-phi[q+1-NI]+phi[q-1-NI])/(4*h*h);
    double g=sqrt(x*x+y*y)+1e-9,k=(xx*y*y-2*x*y*xy+yy*x*x)/(g*g*g)+x/(g*fabs((i+.5)*h));K[q]=max(-1/h,min(1/h,k));}}
static double vol(void){double v=0;
  #pragma omp parallel for reduction(+:v)
  for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){double f=.5-phi[F(i,j)]/h;v+=max(0,min(1,f))*(i+.5);}return v*h*h*h*2*M_PI;}
static double*Ar,*Az,*Ad,*rh,*zz,*ss,*qq;
static void project(double dt){
  double c=dt/h;curv();
  #pragma omp parallel for
  for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);Ad[q]=rh[q]=Ar[q]=Az[q]=0;}
  for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(phi[q]>=0){p[q]=0;continue;}
    double r=i+.5,d=0,b=-((i+1)*u[q+1]-i*u[q]+r*(w[q+NI]-w[q]))/c;
    for(int e=0;e<4;e++){size_t o=e==0?q+1:e==1?q-1:e==2?q+NI:q-NI;double a=e==0?i+1:e==1?i:r;
      if((e==0&&i==nr-1)||(e==1&&i==0)||(e==3&&j==0))continue;
      if(phi[o]<0&&!(e==2&&j==nz-1)){d+=a;if(e==0)Ar[q]=-a;if(e==2)Az[q]=-a;}
      else{double th=max(.05,-phi[q]/(phi[o]-phi[q])),k=(1-th)*K[q]+th*K[o];d+=a/th;b+=a/th*k;}}
    Ad[q]=d;rh[q]=b;}
  /* gradient conjugué, préconditionné par balayage symétrique (SSOR) ligne à ligne */
  double rz=0,bb=0;double*r=rh;
  #pragma omp parallel for reduction(+:bb)
  for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(Ad[q]==0)continue;bb+=r[q]*r[q];
    r[q]-=Ad[q]*p[q]+Ar[q]*p[q+1]+Az[q]*p[q+NI]+(i?Ar[q-1]*p[q-1]:0)+(j?Az[q-NI]*p[q-NI]:0);}
  for(int it=0;it<600;it++){
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(Ad[q]==0)continue;zz[q]=(r[q]-1.5*((i?Ar[q-1]*zz[q-1]:0)+(j?Az[q-NI]*zz[q-NI]:0)))/Ad[q];}
    for(int j=nz-1;j>=0;j--)for(int i=nr-1;i>=0;i--){size_t q=F(i,j);if(Ad[q]==0)continue;zz[q]-=1.5*(Ar[q]*zz[q+1]+Az[q]*zz[q+NI])/Ad[q];}
    double n=0,sq=0,e=0;
    #pragma omp parallel for reduction(+:n)
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(Ad[q]!=0)n+=r[q]*zz[q];}
    double be=it?n/rz:0;rz=n;
    #pragma omp parallel for
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);ss[q]=Ad[q]!=0?zz[q]+be*ss[q]:0;}
    #pragma omp parallel for reduction(+:sq)
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(Ad[q]==0)continue;qq[q]=Ad[q]*ss[q]+Ar[q]*ss[q+1]+Az[q]*ss[q+NI]+(i?Ar[q-1]*ss[q-1]:0)+(j?Az[q-NI]*ss[q-NI]:0);sq+=qq[q]*ss[q];}
    double al=rz/sq;
    #pragma omp parallel for reduction(+:e)
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(Ad[q]==0)continue;p[q]+=al*ss[q];r[q]-=al*qq[q];e+=r[q]*r[q];}
    if(e<1e-9*bb+1e-16)break;}
  #pragma omp parallel for
  for(int j=0;j<=nz;j++)for(int i=0;i<=nr;i++){size_t q=F(i,j);
    for(int e=0;e<2;e++){if(e?(i==nr||j==0):(j==nz||i==0||i==nr))continue;size_t o=e?q-NI:q-1;double a=phi[o],b=j==nz&&e?1:phi[q],pa=p[o],pb=j==nz?0:p[q],g;
      if(a>=0&&b>=0)continue;
      if(a<0&&b<0)g=pb-pa;else if(a<0){double th=max(.05,-a/(b-a));g=((1-th)*K[o]+th*K[q]-pa)/th;}else{double th=max(.05,-b/(a-b));g=(pb-((1-th)*K[q]+th*K[o]))/th;}
      if(e)w[q]-=c*g;else u[q]-=c*g;}}
}
int main(int c,char**v){
  h=atof(v[3]);nr=atoi(v[4]);nz=atoi(v[5]);z0=atof(v[6]);double T=atof(v[7]),rate=atof(v[8]);nu=atof(v[9]);
  NI=nr+7;NJ=nz+7;N=(size_t)NI*NJ;
  phi=A();u=A();w=A();p=A();t1=A();t2=A();t3=A();t4=A();K=A();Ar=A();Az=A();Ad=A();rh=A();zz=A();ss=A();qq=A();ku=calloc(N,1);kw=calloc(N,1);
  double*ph1=A();float*buf=malloc(sizeof(float)*nr*nz);FILE*f=fopen(v[1],"rb");
  /* départ : phi puis w au centre des cellules */
  if(fread(buf,4,(size_t)nr*nz,f)!=(size_t)nr*nz)return 1;for(int j=0;j<nz;j++)for(int i=0;i<nr;i++)phi[F(i,j)]=buf[i+nr*j];
  if(fread(buf,4,(size_t)nr*nz,f)!=(size_t)nr*nz)return 1;for(int j=1;j<nz;j++)for(int i=0;i<nr;i++)w[F(i,j)]=.5*(buf[i+nr*j]+buf[i+nr*(j-1)]);
  fclose(f);f=fopen(v[2],"wb");reinit(30);double V0=vol(),t=0;int frame=0,step=0;
  while(frame<=T*rate){
    if(t>=frame/rate-1e-9){for(int j=0;j<nz;j++)for(int i=0;i<nr;i++)buf[i+nr*j]=phi[F(i,j)];fwrite(buf,4,(size_t)nr*nz,f);if(frame%22==0){fprintf(stderr,"%d vol %.4f pas %d\n",frame,vol()/V0,step);fflush(f);}frame++;}
    double m=.5;for(size_t q=0;q<N;q++)m=max(m,fabs(phi[q])<3*h?max(fabs(u[q]),fabs(w[q])):0);
    double dt=min(min(.35*h/m,.45*sqrt(h*h*h/(2*M_PI))*1.6),.2*h*h/nu);dt=min(dt,frame/rate-t+1e-12);
    known();extend(u,ku,nr+1,nz,1,t1);extend(w,kw,nr,nz+1,2,t1);
    /* interface, Runge et Kutta d'ordre 3 */
    memcpy(ph1,phi,N*sizeof(double));
    for(int s=0;s<3;s++){bc(phi,0);
      #pragma omp parallel for
      for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);if(fabs(phi[q])>BAND*h*.999){t1[q]=phi[q];continue;}
        double L=-up(phi,q,1,.5*(u[q]+u[q+1]))-up(phi,q,NI,.5*(w[q]+w[q+NI])),e=phi[q]+dt*L;
        t1[q]=s==0?e:s==1?.75*ph1[q]+.25*e:ph1[q]/3+2./3*e;}
      for(int j=0;j<nz;j++)memcpy(phi+F(0,j),t1+F(0,j),nr*sizeof(double));}
    /* vitesses */
    #pragma omp parallel for
    for(int j=0;j<nz;j++)for(int i=1;i<nr;i++){size_t q=F(i,j);double r=i*h,b=.25*(w[q]+w[q-1]+w[q+NI]+w[q-1+NI]);
      t1[q]=u[q]+dt*(-up(u,q,1,u[q])-up(u,q,NI,b)+nu*((u[q+1]+u[q-1]+u[q+NI]+u[q-NI]-4*u[q])/(h*h)+(u[q+1]-u[q-1])/(2*h*r)-u[q]/(r*r)));}
    #pragma omp parallel for
    for(int j=1;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);double r=(i+.5)*h,a=.25*(u[q]+u[q+1]+u[q-NI]+u[q+1-NI]);
      t2[q]=w[q]+dt*(-1-up(w,q,1,a)-up(w,q,NI,w[q])+nu*((w[q+1]+w[q-1]+w[q+NI]+w[q-NI]-4*w[q])/(h*h)+(w[q+1]-w[q-1])/(2*h*r)));}
    #pragma omp parallel for
    for(int j=0;j<nz;j++)for(int i=0;i<nr;i++){size_t q=F(i,j);double x=(i+.5)/nr,sp=x>.7?1/(1+dt*3*(x-.7)/.3):1;if(i)u[q]=max(-9,min(9,t1[q]*sp));if(j)w[q]=max(-9,min(9,t2[q]*sp));}
    reinit(4);
    if(step%5==0){ /* la redistribution ne doit pas manger de liquide */
      double g=0;for(int j=0;j<nz;j++)for(int i=0;i<nr;i++)if(fabs(phi[F(i,j)])<h*.5)g+=(i+.5)*h*h*2*M_PI;
      double s=(vol()-V0)/max(g,1);s=max(-.02*h,min(.02*h,s));for(int j=0;j<nz;j++)for(int i=0;i<nr;i++)phi[F(i,j)]+=s;bc(phi,0);}
    project(dt);t+=dt;step++;}
  fclose(f);return 0;}
