export function createUvttImport({
  $, toast, addSceneFile, saveSceneMeta, syncSceneInputs, renderLibrary,
  recalculateVision, draw
}) {
  const EXT_UVTT=/\.(uvtt|dd2vtt|df2vtt)$/i;
  async function importUVTT(file){
    let d;
    try{d=JSON.parse(await file.text());}
    catch(err){toast('"'+file.name+'" is not a valid UVTT file.');return null;}
    const res=d.resolution||{},ppg=res.pixels_per_grid||100;
    const b64=(d.image||'').split(',').pop();
    if(!b64){toast('The file has no embedded image.');return null;}
    const bin=atob(b64),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    const type=bytes[0]===0x89?'image/png':'image/webp';
    const img=new File([bytes.buffer],file.name.replace(EXT_UVTT,'.png'),{type});
    const scene=await addSceneFile(img,'map');if(!scene)return null;
    scene.cal.gridPx=ppg;scene.cal.calibrated=true;
    const aPx=p=>({x:p.x*ppg,y:p.y*ppg});
    const walls=[];
    for(const group of(d.line_of_sight||[]))if(group&&group.length>1)walls.push({pts:group.map(aPx),closed:false});
    for(const group of(d.objects_line_of_sight||[]))if(group&&group.length>1)walls.push({pts:group.map(aPx),closed:true});
    let doors=0;
    for(const portal of(d.portals||[])){
      const bounds=portal.bounds||[];if(bounds.length<2)continue;
      const pts=bounds.map(aPx);
      walls.push({pts,closed:false,door:true,open:portal.closed===false?pts.map((_,i)=>i).slice(0,pts.length-1):[]});
      doors++;
    }
    scene.walls=walls;
    scene.lights=(d.lights||[]).map(l=>({
      x:l.position.x*ppg,y:l.position.y*ppg,range:(l.range||0)*ppg,
      intensity:l.intensity||1,color:l.color||'ffffff',shadows:!!l.shadows
    }));
    scene.environment=(d.environment||{}).ambient_light||null;
    if((d.environment||{}).baked_lighting!==undefined)scene.bakedLighting=!!d.environment.baked_lighting;
    scene.fogMode=walls.length?'exploration':'manual';
    await saveSceneMeta(scene);
    syncSceneInputs();renderLibrary();recalculateVision();draw();
    toast('"'+scene.name.replace(/\.[^.]+$/,'')+'": '+walls.length+' walls, '+doors+' doors and '+scene.lights.length+' lights. Square of '+ppg+' px.');
    return scene;
  }
  return {importUVTT};
}
