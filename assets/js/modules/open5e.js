export async function getMonster(name,documentKeys=[]){
    const url = new URL('https://api.open5e.com/v2/creatures/');
    url.searchParams.append('name__icontains',name);
    if(documentKeys.length){
    url.searchParams.append('document__key__in',documentKeys.join());
    }
    const resp = await fetch(url);
    const data = await resp.json();
    return data.results.map(monster => ({
        name: monster.name,
        initiative: monster.initiative_bonus,
        hp: monster.hit_points,
        key: monster.key,
        document: monster.document
    }));
}

export async function getDocuments(){
    const url = new URL('https://api.open5e.com/v2/documents/');
    const resp = await fetch(url);
    if(!resp.ok) throw new Error(`Open5e documents request failed (${resp.status}).`);
    const data = await resp.json();
    return data.results.map(doc=> ({
        name: doc.display_name,
        key: doc.key
    }));
}