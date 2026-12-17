import React,{useEffect,useRef,useState} from "react";
import {Mic,Square} from "lucide-react";
import {juntarFeedback} from "./feedbackVoz.mjs";

const erros={
  "not-allowed":"Permita o uso do microfone nas configurações do navegador e tente novamente.",
  "service-not-allowed":"O navegador não permitiu o reconhecimento de voz. Use o teclado ou o ditado do aparelho.",
  "audio-capture":"Não foi possível acessar o microfone. Verifique se ele está disponível.",
  "no-speech":"Não identifiquei fala. Toque em Ditar feedback e tente novamente.",
  network:"O reconhecimento de voz não está disponível no momento. Confira a conexão ou use o teclado.",
  "language-not-supported":"Português não está disponível neste navegador. Use o ditado do teclado."
};

export default function FeedbackVoz({value,onChange,readOnly,enabled,onActiveChange}){
  const [phase,setPhase]=useState("idle");
  const [partial,setPartial]=useState("");
  const [notice,setNotice]=useState("");
  const rec=useRef(null);
  const textRef=useRef(value||"");
  const changeRef=useRef(onChange);
  textRef.current=value||"";
  changeRef.current=onChange;
  const active=phase!=="idle";
  const Recognition=typeof window!=="undefined"&&(window.SpeechRecognition||window.webkitSpeechRecognition);

  function setActive(next){
    setPhase(next);
    onActiveChange?.(next!=="idle");
  }
  function dispose(r){
    if(rec.current!==r)return;
    rec.current=null;
    r.onstart=null;r.onresult=null;r.onerror=null;r.onend=null;
    try{r.abort();}catch{}
    setPartial("");
    setActive("idle");
  }
  // Não mantém microfone aberto após fechar o modal ou mudar de visita.
  useEffect(()=>()=>{
    const r=rec.current;
    rec.current=null;
    if(r){
      r.onstart=null;r.onresult=null;r.onerror=null;r.onend=null;
      try{r.abort();}catch{}
    }
    onActiveChange?.(false);
  },[onActiveChange]);
  useEffect(()=>{
    const r=rec.current;
    if((!enabled||readOnly)&&r)dispose(r);
  },[enabled,readOnly]);

  function start(){
    if(!Recognition||!enabled||readOnly||rec.current)return;
    setNotice("");setPartial("");
    let r;
    try{
      r=new Recognition();
      r.lang="pt-BR";
      r.continuous=true;
      r.interimResults=true;
      r.maxAlternatives=1;
      const finalized=new Set();
      rec.current=r;
      r.onstart=()=>{if(rec.current===r)setActive("listening");};
      r.onresult=e=>{
        if(rec.current!==r)return;
        const finals=[],interims=[];
        for(let i=0;i<e.results.length;i++){
          const result=e.results[i];
          const phrase=String(result[0]?.transcript||"").trim();
          if(!phrase)continue;
          if(result.isFinal){
            if(!finalized.has(i)){
              finalized.add(i);
              finals.push(phrase);
            }
          }else interims.push(phrase);
        }
        if(finals.length){
          const next=juntarFeedback(textRef.current,finals.join(" "));
          textRef.current=next;changeRef.current(next);
        }
        setPartial(interims.join(" "));
      };
      r.onerror=e=>{
        if(rec.current!==r)return;
        if(e.error!=="aborted")setNotice(erros[e.error]||"Não foi possível reconhecer a fala. Tente novamente ou digite.");
        dispose(r);
      };
      r.onend=()=>{
        if(rec.current!==r)return;
        rec.current=null;
        r.onstart=null;r.onresult=null;r.onerror=null;r.onend=null;
        setPartial("");setActive("idle");
      };
      setActive("starting");r.start();
    }catch{
      if(r&&rec.current===r)dispose(r);
      else setActive("idle");
      setNotice("Não foi possível iniciar o ditado. Verifique o microfone ou utilize o teclado.");
    }
  }
  function stop(){
    const r=rec.current;
    if(!r)return;
    if(phase==="starting"){dispose(r);return;}
    setActive("stopping");
    try{r.stop();}catch{dispose(r);}
  }
  return <>
    <textarea id="feedback-observacao" value={value||""} disabled={readOnly} onChange={e=>{textRef.current=e.target.value;onChange(e.target.value);}} placeholder={enabled?"Digite ou dite o feedback da visita...":""}/>
    {enabled&&!readOnly&&<div className="feedback-voz">
      {Recognition?
        <button type="button" className={active?"btn danger":"btn ghost"} disabled={phase==="stopping"} onClick={active?stop:start}>
          {active?<Square size={16}/>:<Mic size={17}/>}
          {phase==="stopping"?"Finalizando...":active?"Parar ditado":"Ditar feedback"}
        </button>
        :<p className="feedback-voz-ajuda">Neste navegador, utilize o microfone do teclado do celular para ditar no campo acima.</p>}
      {active&&<p className="feedback-voz-status" role="status">{phase==="starting"?"Abrindo microfone…":phase==="stopping"?"Finalizando a transcrição…":"Ouvindo… Fale normalmente e toque em Parar ditado quando terminar."}</p>}
      {!!partial&&<p className="feedback-voz-parcial" aria-live="polite">{partial}</p>}
      {!!notice&&<p className="feedback-voz-erro" role="alert">{notice}</p>}
      {Recognition&&<p className="feedback-voz-ajuda">Revise o texto antes de salvar. O reconhecimento é feito pelo navegador, que pode processar o áudio online; o VisitasPro salva somente o texto.</p>}
    </div>}
  </>;
}
