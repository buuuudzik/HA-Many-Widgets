/*! Body adapted from Tesla Model Y 2021 by 763468712, CC BY 4.0
 * https://sketchfab.com/3d-models/tesla-model-y-2021-c0a86cac582d4b33aba0fb1b1912d970
 * https://creativecommons.org/licenses/by/4.0/ · simplified, articulated, recolored and fitted with custom wheels. */
import body from './model-y.bin'
import * as T from 'three'

// Metres. Nose points along -X, driver's side along +Z.
export function modelY(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-3,3,2,-2,.1,40)
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group()
    parent.add(g); g.position.set(x,y,z)
    return g
  }
  const car=group(scene), joints=[], wheels=[]
  const material=(color,shine=45)=>new T.MeshPhongMaterial({color,shininess:shine,side:T.DoubleSide})
  const white=material(0xe0e5ed), black=material(0x12161d), rubber=material(0x191c23,4),
    rim=material(0x292d34,75), glass=material(0x203348,100), red=material(0xe31527),
    light=material(0xe8faff), green=material(0x18ffae), silver=material(0xa6afbb)
  light.emissive.setHex(0x97dfff)
  green.emissive.setHex(0x00ba78)
  function mesh(parent,geo,mat,x=0,y=0,z=0){
    const m=new T.Mesh(geo,mat)
    parent.add(m); m.position.set(x,y,z)
    return m
  }
  function oval(parent,mat,x,y,z,a,b,c){
    const m=mesh(parent,new T.SphereGeometry(1,28,16),mat,x,y,z)
    m.scale.set(a,b,c)
    return m
  }
  function line(parent,mat,r,...points){
    const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
    return mesh(parent,new T.TubeGeometry(curve,24,r,8),mat)
  }
  // Loft a grid between cross sections, retaining shared normals.
  function skin(parent,mat,fn,n=28,m=10){
    const points=[],indices=[]
    for(let i=0;i<=n;i++) for(let j=0;j<=m;j++){
      points.push(...fn(i/n,j/m))
      const a=i*(m+1)+j,b=a+m+1
      if(i<n && j<m) indices.push(a,b,a+1,b,b+1,a+1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    return mesh(parent,geo,mat)
  }
  function hinge(key,x,y,z,axis,angle){
    const pivot=group(car,x,y,z)
    joints.push({key,pivot,axis,angle})
    return group(pivot,-x,-y,-z)
  }
  const parents=[car]
  for(const [door,x,z] of [['front',-.92,.865],['rear',.26,.891]]){
    for(const s of [1,-1]){
      const key=door+(s===1?'_driver_door':'_passenger_door')
      parents.push(hinge(key,x,.78,s*z,'y',-s*1.04))
    }
  }
  parents.push(hinge('frunk',-1.17,1,0,'z',-1.01),
    hinge('trunk',1.375,1.42,0,'z',1.14),
    hinge('charge_port_door',1.99,1.05,.74,'x',-2.52))
  const lens=material(0x6485a5,120)
  lens.transparent=true; lens.opacity=.29; lens.depthWrite=false
  const materials=[white,black,glass,silver,light,red,lens]
  // Each record contains part, material, vertex and triangle counts,
  // followed by signed tenths of a millimetre and unsigned local indices.
  const data=new Uint16Array(body.buffer,body.byteOffset,body.byteLength/2)
  for(let i=0;i<data.length;){
    const parent=parents[data[i++]],mat=materials[data[i++]]
    const vertices=data[i++]*3,indices=data[i++]*3
    const xyz=new Int16Array(data.buffer,data.byteOffset+i*2,vertices)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(xyz,v=>v/10000),3))
    i+=vertices
    geo.setIndex(new T.BufferAttribute(data.subarray(i,i+indices),1))
    i+=indices
    geo.computeVertexNormals()
    mesh(parent,geo,mat)
  }
  oval(car,black,-1.79,.641,0,.472,.093,.526)
  oval(car,black,1.76,.7,0,.51,.17,.57)
  oval(car,black,0,.357,0,1.21,.154,.798)
  line(parents[6],black,.018,[2.17,1.122,-.53],[2.302,1.154,-.4],[2.395,1.17,0],[2.302,1.154,.4],[2.17,1.122,.53])
  for(const s of [-1,1]){
    for(const x of [-1.445,1.445]){
      const wheel=group(car,x,.357,s*.764)
      wheels.push(wheel)
      function disk(mat,r,h,z){
        mesh(wheel,new T.CylinderGeometry(r,r,h,56),mat,0,0,s*z).rotation.x=Math.PI/2
      }
      disk(rubber,.349,.221,0)
      mesh(wheel,new T.TorusGeometry(.309,.048,12,56),rubber,0,0,s*.081)
      disk(black,.274,.021,.12);disk(rim,.217,.01,.133)
      oval(car,red,x+.145,.368,s*.906,.043,.095,.013)
      mesh(wheel,new T.TorusGeometry(.259,.013,8,56),rim,0,0,s*.148)
      for(let i=0;i<20;i++){
        const blade=group(wheel)
        blade.rotation.z=i*Math.PI/10
        skin(blade,rim,(u,v)=>{
          const r=.045+.215*u,t=s*(.38*u*u+v*(.23-.08*u))
          return [r*Math.cos(t),r*Math.sin(t),s*(.164-.014*u+.006*Math.sin(v*Math.PI))]
        },6,3)
      }
      disk(rim,.061,.019,.16);disk(black,.033,.01,.172)
    }
  }
  oval(car,black,1.997,.989,.728,.091,.052,.025)
  oval(parents[7],red,1.998,.989,.747,.098,.053,.019)
  const cable=group(car)
  line(cable,black,.028,[1.99,1.003,.723],[2.16,.94,1.151],[2.235,.093,1.28],[2.52,.025,1],[2.63,.025,.59])
  line(cable,rim,.062,[1.99,1.003,.723],[2.15,1,1.08],[2.165,.9,1.164])
  const led=oval(car,green,2.073,1.018,.94,.074,.073,.024)
  const person=group(car)
  oval(person,green,-.26,1.238,.44,.114,.133,.112)
  oval(person,green,-.26,.981,.44,.14,.123,.19)
  // Project the occupant symbol above the tinted panoramic roof.
  person.position.set(.13,.62,-.44)
  const shadow=oval(scene,black,0,-.02,0,2.535,.02,1.14)
  shadow.material=new T.MeshBasicMaterial({color:0x101827,transparent:true,opacity:.22})
  scene.add(new T.HemisphereLight(0xf4faff,0x909db4,1.66))
  for(const [x,y,z,p] of [[-3,6,3,1.65],[3,3,-4,2.1]]){
    const sun=new T.DirectionalLight(0xffffff,p)
    sun.position.set(x,y,z);scene.add(sun)
  }
  let angle=-.67,frame,last=0,model={},visible=true
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function draw(time){
    frame=0
    if(!visible || !canvas.clientWidth)return
    const dt=Math.min(.05,(time-last)/1000)
    last=time
    let moving=model.speed>0 && !reduced.matches
    if(moving)for(const wheel of wheels)wheel.rotation.z+=dt*(model.shift_state==='R'?-4:4)
    for(const {key,pivot,axis,angle} of joints){
      const target=model[key]?angle:0,diff=target-pivot.rotation[axis]
      if(Math.abs(diff)>.002 && !reduced.matches){
        pivot.rotation[axis]+=diff*Math.min(1,dt*10);moving=true
      }else pivot.rotation[axis]=target
    }
    led.visible=model.charging===true
    cable.visible=model.charge_cable===true
    person.visible=model.user_present===true
    const aspect=canvas.clientWidth/canvas.clientHeight
    const span=Math.max(model.trunk?4.8:3.58,5.96/aspect)
    camera.left=-span*aspect/2;camera.right=-camera.left
    camera.top=span/2;camera.bottom=-camera.top
    const y=model.trunk?1.24:.8
    camera.position.set(9*Math.sin(angle),y+3.65,9*Math.cos(angle))
    camera.lookAt(0,y,0);camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    if(moving)request()
  }
  function request(){if(!frame && visible)frame=requestAnimationFrame(draw)}
  const size=new ResizeObserver(()=>{
    renderer.setPixelRatio(Math.min(2,devicePixelRatio))
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    request()
  })
  size.observe(canvas)
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;request()})
  view.observe(canvas)
  return {
    update(data){model=data;request()},
    rotate(delta){angle+=delta;request()},
    dispose(){
      size.disconnect();view.disconnect();cancelAnimationFrame(frame)
      scene.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
      renderer.dispose()
    }
  }
}
