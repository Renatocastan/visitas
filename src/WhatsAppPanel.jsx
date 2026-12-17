import React,{useState,useEffect,useCallback,useRef} from "react";
import {supabase} from "./supabaseClient";
import {MessageCircle,RefreshCw,Lock,Power} from "lucide-react";

const events={agendada:"Visita agendada → cliente",lembrete:"Lembrete no dia → cliente",confirmada:"Visita confirmada → proprietário",cancelada:"Visita cancelada → proprietário",fotos:"Agendamento de fotos → proprietário"};
const states={desconectado:"Desconectado",aguardando:"Aguardando conexão",qr:"Escaneie o QR Code",online:"Conectado",offline:"Offline",erro:"Precisa de nova conexão",numero_divergente:"Número diferente do cadastrado"};
const jobStates={pendente:"Na fila",enviando:"Em envio",enviado:"Enviado ao WhatsApp",falhou:"Falha antes do envio",ignorado:"Ignorado",incerto:"Resultado incerto — não reenviado"};
const datetime=s=>s?new Date(s).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—";

export default function WhatsAppPanel({usuarios}){
  const [code,setCode]=useState("");
  const [credential,setCredential]=useState("");
  const [snapshot,setSnapshot]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [selected,setSelected]=useState("");
  const [phone,setPhone]=useState("");
  const [testPhone,setTestPhone]=useState("");
  const [newCode,setNewCode]=useState("");
  const requestRef=useRef(0);
  const call=useCallback(async(c,action,data={})=>{
    const {data:result,error:err}=await supabase.rpc("castan_wa_panel",{p_code:c,p_action:action,p_data:data});
    if(err)throw Error(err.code==="PGRST202"?"Instale a migração do WhatsApp no Supabase antes de utilizar.":err.code==="23505"?"Já existe uma sessão piloto solicitada. Desconecte-a antes de iniciar outra.":err.message||"Não foi possível acessar o módulo.");
    return result;
  },[]);
  const refresh=useCallback(async(c)=>{
    const seq=++requestRef.current;
    try{
      const result=await call(c,"list");
      if(seq===requestRef.current){setSnapshot(result);}
      return result;
    }catch(e){
      if(seq===requestRef.current){setSnapshot(null);setError(e.message);}
      return null;
    }
  },[call]);
  useEffect(()=>{
    if(!credential)return;
    let interval=setInterval(()=>{if(!document.hidden)refresh(credential)},5000);
    return ()=>{clearInterval(interval);requestRef.current++;};
  },[credential,refresh]);
  async function unlock(e){
    e.preventDefault();
    setBusy(true);setError("");
    const c=code.trim().toLowerCase();
    const result=await refresh(c);
    if(result){setCredential(c);setCode("");}
    setBusy(false);
  }
  async function action(name,data,ask){
    if(ask&&!window.confirm(ask))return;
    setBusy(true);setError("");setNewCode("");
    try{
      const result=await call(credential,name,data);
      if(result?.code){setNewCode(result.code);setPhone("");setTestPhone("");}
      await refresh(credential);
    }catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  function lock(){
    requestRef.current++;setCredential("");setCode("");setSnapshot(null);setNewCode("");setError("");
  }
  const name=id=>usuarios.find(u=>String(u.id)===id)?.nome||"Colaborador";
  return <section className="wa-module">
    <div className="wa-heading"><div><h2><MessageCircle size={22}/> WhatsApp</h2><p>Mensagens operacionais da agenda • piloto controlado</p></div>{credential&&<button className="btn ghost" onClick={lock}><Lock size={16}/> Bloquear módulo</button>}</div>
    <div className="wa-notice"><strong>Modo piloto</strong><span>Somente uma conexão simultânea. Os envios são bloqueados até autorização do administrador e restritos ao número de teste cadastrado (até 10 tentativas em 24h). Não use um cliente real para testar.</span></div>
    {error&&<div role="alert" className="wa-error">{error}</div>}
    {!snapshot?<form className="wa-card wa-login" onSubmit={unlock}><h3>Acesso seguro</h3><p>Informe o código individual do módulo WhatsApp. Ele não é a senha do VisitasPro.</p><input aria-label="Código de acesso" type="password" value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" placeholder="Código de acesso do WhatsApp" required/><button className="btn primary" disabled={busy}>{busy?"Verificando…":"Acessar"}</button></form>:<>
      {snapshot.admin&&<div className="wa-card"><h3>Configurar colaborador</h3><p>Cadastre o número que será conectado e um número seu, autorizado para receber os testes. Alterar o cadastro desativa a sessão e gera um novo código individual.</p>
        <form className="wa-form" onSubmit={e=>{e.preventDefault();action("provision",{user_id:selected,phone,test_phone:testPhone},"Cadastrar ou redefinir a conexão deste colaborador?")}}>
          <label>Colaborador<select required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione</option>{usuarios.filter(u=>u.ativo!==false).map(u=><option value={u.id} key={u.id}>{u.nome}</option>)}</select></label>
          <label>WhatsApp do colaborador<input type="tel" required placeholder="55 + DDD + número" value={phone} onChange={e=>setPhone(e.target.value)}/></label>
          <label>Destinatário de teste<input type="tel" required placeholder="55 + DDD + número" value={testPhone} onChange={e=>setTestPhone(e.target.value)}/></label>
          <button className="btn primary" disabled={busy}>Salvar cadastro</button>
        </form>
        {newCode&&<div className="wa-code"><strong>Código individual (mostrado uma única vez)</strong><code>{newCode}</code><button className="btn ghost" onClick={()=>navigator.clipboard.writeText(newCode).catch(()=>setError("Copie o código manualmente."))}>Copiar código</button><p>Entregue apenas ao colaborador responsável. Não envie em grupos.</p></div>}
      </div>}
      <div className="wa-card"><div className="wa-heading"><h3>Conexões</h3><button className="btn ghost" disabled={busy} onClick={()=>refresh(credential)}><RefreshCw size={16}/> Atualizar</button></div>
        {snapshot.accounts.length===0&&<p>Nenhum número cadastrado ainda.</p>}
        <div className="wa-accounts">{snapshot.accounts.map(a=><article className="wa-account" key={a.user_id}>
          <div className="wa-heading"><strong>{name(a.user_id)}</strong><span className={"wa-state "+(a.state==="online"?"wa-online":"")}>{states[a.state]||a.state}</span></div>
          <p>Remetente: +{a.expected_phone}<br/>Teste: +{a.test_phone}<br/>Envio automático: {a.enabled?"habilitado para teste":"desativado"}</p>
          {a.qr&&a.state==="qr"&&<div className="wa-qr"><img alt="QR Code de vinculação individual do WhatsApp" src={a.qr}/><p>WhatsApp → Aparelhos conectados → Conectar aparelho. O QR é confidencial.</p></div>}
          <div className="wa-actions">
            {!a.requested?<button className="btn primary" disabled={busy} onClick={()=>action("pair",{user_id:a.user_id})}>Gerar QR Code</button>:<button className="btn ghost" disabled={busy} onClick={()=>action("stop",{user_id:a.user_id},"Desconectar e cancelar os envios pendentes?")}><Power size={16}/> Desconectar</button>}
            {snapshot.admin&&<button className={a.enabled?"btn danger":"btn primary"} disabled={busy||(!a.enabled&&a.state!=="online")} onClick={()=>action("enable",{user_id:a.user_id,enabled:!a.enabled},a.enabled?"Pausar os envios e cancelar a fila pendente?":"Habilitar apenas para o destinatário de teste cadastrado?")}>{a.enabled?"Pausar envios":"Habilitar teste"}</button>}
          </div>
        </article>)}</div>
      </div>
      <div className="wa-card"><h3>Automações</h3><p>Eventos novos após ativação. Lembrete de visita não confirmada: cerca de duas horas antes, no mesmo dia.</p>
        {Object.entries(events).map(([id,label])=>{
          const enabled=!!snapshot.rules?.[id];
          return <div className="wa-rule" key={id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"12px 0",borderBottom:"1px solid #e6ebee"}}>
            <span>{label} — <strong>{enabled?"Ativa":"Desativada"}</strong></span>
            {snapshot.admin&&<button type="button" className={enabled?"btn ghost":"btn primary"} disabled={busy} onClick={()=>action("rule",{event:id,enabled:!enabled})}>{enabled?"Desativar":"Ativar"}</button>}
          </div>;
        })}
      </div>
      <div className="wa-card"><h3>Histórico dos últimos 50 eventos</h3>
        {!snapshot.jobs.length?<p>Nenhum evento registrado.</p>:<div className="wa-overflow"><table className="wa-table"><thead><tr><th>Colaborador</th><th>Evento</th><th>Programado</th><th>Resultado</th></tr></thead><tbody>{snapshot.jobs.map(j=><tr key={j.id}><td>{name(j.user_id)}</td><td>{events[j.event]}</td><td>{datetime(j.due_at)}</td><td>{jobStates[j.status]||j.status}{j.finished_at&&<small>{datetime(j.finished_at)}</small>}</td></tr>)}</tbody></table></div>}
        <p className="wa-muted">“Enviado ao WhatsApp” indica retorno da biblioteca, não confirma entrega ou leitura. Resultados incertos não são reenviados automaticamente.</p>
      </div>
    </>}
  </section>;
}
