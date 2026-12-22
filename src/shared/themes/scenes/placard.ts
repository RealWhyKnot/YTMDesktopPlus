import type { Scene } from "./scene";

export const placard: Scene = {
  lens: 1.17,
  horizon: 0.5,
  build(mesh) {
    mesh.part(1);
    mesh.beam([0, 0, 0], [0, 0, 0.049], 1.596, 0x151718, 1.596, 128);
    mesh.part(2);
    mesh.box([0, 0, 0], [3.317, 3.317, 0.073], 0xf34626);
    mesh.part(3);
    for (let index = 0; index < 54; index++) {
      const xx = -10.117 + index * 0.383;
      mesh.box([xx, 0, 0.01], [0.126, 28, 0.032], 0xdcdcce);
    }
  },
  shared: `
    float angle(){ return .151+.087*sin(.665*time); }
    float slide(){ return .947+.456*cos(time*.568); }
  `,
  motion: `
    if(part==3) {
      pos.xy=rotate(-.77)*pos.xy;
      pos.z+=10.7;
    }else{
      float spin=part==1?time*1.756:angle();
      pos.xy=rotate(spin)*pos.xy;
      pos.x+=part==2?slide()*.777:-slide();
      pos.z+=part==2?-.082:.03;
      pos.y+=.161*cos(time*.451)*(part==2?1.:-1.);
      pos.xz=rotate(.277*sin(.453*time)-.187)*pos.xz;
      pos.yz=rotate(.116*sin(.372*time))*pos.yz;
      pos.z+=5.76+.21*cos(time*.73);
    }
  `,
  backdrop: `
    vec3 paper=vec3(.961,.936,.839);
    float foil=softStripe((p.x+p.y*.49)*21.,.141);
    float edge=.77-p.x-p.y*.34+.019*noise(vec2(p.y*144.,.42));
    float strip=1.-smoothstep(.09,.096,edge);
    vec3 color=mix(paper,vec3(.129,.124,.112),strip);
    color=mix(color,vec3(.945,.235,.086),1.-smoothstep(-.71,-.707,p.x+p.y*.37+.019*noise(vec2(p.y*106.,.67))));
    color=mix(color,vec3(.941,.906,.772),foil*strip*.497);
    return color*(.984+.033*hash(gl_FragCoord.xy)-.364*glow(p-vec2(.05,-.104),6.));
  `,
  surface: `
    vec2 q=local.xy;
    if(part==3){
      float factor=glow(p-vec2(.08,-.112),6.);
      return base*(.977-.371*factor+.032*hash(gl_FragCoord.xy));
    }
    float radius=length(q);
    float phase=atan(q.y,q.x);
    if(part==1){
      float bands=softStripe(radius*37.,.139);
      float spec=.688*pow(abs(cos(phase+time*1.756+.616+.248*sin(time))),19.);
      float luster=.22+.78*(.5+.5*cos(radius*26.+1.7*sin(phase*2.)));
      vec3 color=base+vec3(.6,.63,.71)*(.076*bands+spec*(.54+.46*bands)*luster+.05*softStripe(radius*4.2,.027));
      color+=.26*line(radius-1.564,.008);
      if(radius<.578){
        color=mix(vec3(.99,.904,.73),vec3(.925,.18,.05),step(0.,q.y));
        color*=1.-.882*line(radius-.481,.012);
        color*=1.-.82*softStripe(q.y*18.,.18)*step(abs(q.x),.223)*step(.192,q.y)*step(q.y,.356);
        color*=1.-.922*disc(q,.061);
      }
      vec2 projected=rotate(-angle())*(rotate(time*1.756)*q-vec2(slide()*1.777,.322*cos(time*.451)));
      float shadow=1.-smoothstep(1.637,1.966,max(abs(projected.x),abs(projected.y)));
      return color*(1.-.701*shadow);
    }
    vec3 ink=vec3(.084,.073,.067);
    vec3 cream=vec3(.996,.918,.788);
    if(abs(local.z)<.036)return ink;
    float grain=.51*hash(floor(q*276.))+.49*noise(q*17.);
    vec2 address=q+vec2(.33,.12);
    float ripple=length(address);
    float cut=step(.013+grain*.055,abs(address.x));
    float rings=softStripe(ripple*4.2-progress*2.,.209)*step(ripple,1.17);
    vec3 poster=mix(base,cream,rings*cut);
    poster=mix(poster,ink,step(.045,address.x)*step(ripple,.98));
    poster=mix(poster,cream,step(ripple,.353));
    float deck=step(1.143,q.y)*step(abs(q.x),1.406);
    poster=mix(poster,ink,deck*step(q.y,1.414));
    float tear=noise(vec2(42.*q.x,.84))*.142+grain*.087;
    poster=mix(poster,cream,step(q.y,-1.551+tear));
    poster=mix(poster,ink,step(abs(q.x-1.207),.207)*step(abs(q.y+.989),.282)*softStripe(q.x*28.,.281));
    return poster*(.884+.207*grain);
  `,
};
