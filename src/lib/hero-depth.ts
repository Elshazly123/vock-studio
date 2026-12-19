// Projective mapping: vertical card edges lie on a continuous depth curve.
// Transform a 240 x 280 image plane to its exact four screen-space corners.
const CW=240,CH=280;
export function depthPanelCount(n:number){return n>0?n*Math.ceil(18/n):0}
export function depthEdge(p:number,w:number,h:number,depth=1){
 const q=2*p-1;
 const x=w*(.5+.57*Math.sinh(1.9*q)/Math.sinh(1.9));
 const center=.17/depth;
 const height=h*(center+(.93-center)*Math.pow(Math.abs(q),2.15));
 return {x,top:h*.48-height*.5,height};
}
export function depthPanel(index:number,phase:number,count:number,w:number,h:number,depth=1){
 if(count<1)return {visible:false,matrix:"",corners:[]};
 const wrapped=((index-phase)%count+count)%count;
 const slots=w<600?8:12;
 const p=(wrapped-1)/slots;
 if(p<-.2||p>1.14)return {visible:false,matrix:"",corners:[]};
 const l=depthEdge(p+.018/slots,w,h,depth),r=depthEdge(p+.982/slots,w,h,depth);
 const g=l.height/r.height-1;
 const a=r.x*(1+g)-l.x,c=r.top*(1+g)-l.top;
 const matrix=[a/CW,c/CW,0,g/CW,0,l.height/CH,0,0,0,0,1,0,l.x,l.top,0,1];
 return {visible:true,matrix:"matrix3d("+matrix.map(v=>v.toFixed(9)).join(",")+")",corners:[l.x,l.top,r.x,r.top,r.x,r.top+r.height,l.x,l.top+l.height]};
}
