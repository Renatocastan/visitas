// Helpers puros usados para a orientação imediata na interface.
// O banco de dados valida novamente em transação.
export function minutoHora(value){
  const m=String(value??"").match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
  if(!m)return null;
  const h=Number(m[1]),min=Number(m[2]);
  if(h>23||min>59)return null;
  return h*60+min;
}
export function reservaEmConflito(registro,visitas){
  if(!registro||registro.ativo===false)return null;
  const inicio=minutoHora(registro.horario_inicio),fim=minutoHora(registro.horario_fim);
  if(inicio===null||fim===null||fim<=inicio)return null;
  return (visitas||[]).find(v=>{
    if(v.status!=="reserva"||String(v.data_visita)!==String(registro.data_bloqueio))return false;
    if(registro.usuario_id!=null&&registro.usuario_id!==""&&String(v.mostrador_id??"")!==String(registro.usuario_id))return false;
    const ri=minutoHora(v.horario_visita);
    if(ri===null)return false;
    const rf=minutoHora(v.horario_fim_visita);
    const rfEfetivo=rf!==null&&rf>ri?rf:ri+1;
    return inicio<rfEfetivo&&fim>ri;
  })||null;
}
export function ordenarBloqueiosRecentes(a,b){
  // Criação mais recente primeiro. Registros históricos sem created_at usam data/hora do bloqueio.
  const epoch=x=>x?.created_at?Date.parse(x.created_at):NaN;
  const ca=epoch(a),cb=epoch(b);
  if(Number.isFinite(ca)&&Number.isFinite(cb)&&ca!==cb)return cb-ca;
  if(Number.isFinite(ca)!==Number.isFinite(cb))return Number.isFinite(ca)?-1:1;
  const slot=x=>String(x?.data_bloqueio||"")+String(x?.horario_inicio||"");
  return slot(b).localeCompare(slot(a))||String(b?.id??"").localeCompare(String(a?.id??""));
}
