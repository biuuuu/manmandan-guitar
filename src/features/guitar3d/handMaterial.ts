import * as T from 'three'

// 手势像一层磨砂玻璃。让正面透出琴弦、轮廓保留反光，亮度跟观察方向走。
// profile 分别记录沿指节的位置、朝向指甲的一侧、从腕到指尖的可见度。
export function handMaterial() {
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { density: { value: 0.7 } },
    vertexShader: `
      attribute vec3 profile;
      varying vec3 detail, n, eye;
      varying float screenY;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal;
        eye=-view.xyz;
        detail=profile;
        gl_Position=projectionMatrix*view;
        screenY=gl_Position.y/gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec3 detail, n, eye;
      varying float screenY;
      uniform float density;

      float band(float x,float center,float width){
        float r=(x-center)/width;
        return exp(-r*r);
      }
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 V=normalize(eye);
        float edge=pow(clamp(1.-abs(dot(N,V)),0.,1.),1.55);
        float key=dot(N,normalize(vec3(-.46,.71,.58)))*.5+.5;
        float gloss=pow(max(dot(N,normalize(V+vec3(-.57,.65,.26))),0.),36.);
        float reflected=pow(max(dot(N,normalize(V+vec3(.98,.28,-.36))),0.),46.);
        float joint=detail.x;
        float tip=smoothstep(14.,23.,joint);
        float folds=band(joint,8.,.26)+.55*band(joint,8.65,.2)+band(joint,16.,.28)+.5*band(joint,16.6,.19);
        // 指甲贴合末端的曲面，避免换弦时独立的甲片从指腹穿出。
        float across=sqrt(max(0.,1.-detail.y*detail.y));
        vec2 nail=vec2(across/.705,(joint-22.45)/3.24);
        float d=pow(nail.x,2.65)+pow(abs(nail.y),3.12);
        float aa=clamp(fwidth(d),.01,.45);
        float plate=step(.3,detail.y)*(1.-smoothstep(1.-aa,1.+aa,d));
        float border=step(.3,detail.y)*band(d,1.,.11+aa)*tip;
        float whiteTip=smoothstep(24.12,24.55,joint+across*1.85);
        vec3 shade=mix(vec3(.24,.26,.42),vec3(.70,.57,.57),key);
        shade=mix(shade,vec3(.94,.70,.56),tip*.26);
        shade*=.64+.31*key-.29*folds;
        // 长条形柔光在关节处折返，窄高光与旁边的暗带共同交代手指的体积。
        vec3 R=reflect(-V,N);
        float fingers=smoothstep(0.,9.,joint);
        float strip=(band(R.x,-.92,.055)+.64*band(R.x,.96,.052))*(1.-abs(R.y)) *fingers;
        float bone=(band(joint,7.55,.38)+.43*band(joint,9.,.33)+band(joint,15.25,.42)+.62*band(joint,16.9,.28));
        shade+=vec3(.8,.86,1.)*(strip*.62+bone*.2);
        shade=mix(shade,mix(vec3(.70,.57,.59),vec3(.98,.89,.74),whiteTip),plate*.6);
        shade+=edge*vec3(.42,.53,.69)+vec3(.87,.83,.74)*gloss*.38+vec3(.58,.72,1.)*reflected*.32+border*.15;
        float alpha=.20+.13*key+.12*tip+.61*edge+.18*gloss+.12*reflected+.15*plate+.23*border+.05*folds+.35*strip+.14*bone;
        // 指根与掌背共用轻柔的底色，削弱两片曲面相交处的亮边。
        float join=1.-smoothstep(-.5,6.,joint);
        // -8 以下是掌面，保留掌骨高光。
        if(joint < -8.5) join=.3;
        alpha=mix(alpha,.30+.07*key,join*.83);
        shade=mix(shade,vec3(.51,.48,.56),join*.7);
        float opacity=mix(clamp(alpha,0.,1.)*min(1.,density/.65),1.,smoothstep(.65,1.,density));
        // 近景里掌根靠画面边缘时逐渐淡出，指尖与落点始终保持原来的清晰度。
        float fade=mix(.20,1.,smoothstep(0.,.46,1.-abs(screenY)));
        float focus=mix(fade,1.,smoothstep(5.,16.,joint));
        gl_FragColor=vec4(shade,opacity*detail.z*focus);
        #include <colorspace_fragment>
      }
    `,
  })
  glass.forceSinglePass = true
  return glass
}
