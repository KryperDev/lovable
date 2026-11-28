import {useEffect,useRef,useState} from "react";
import {ArrowLeft,Activity,Radio,ShieldCheck,Wifi,WifiOff,RefreshCw} from "lucide-react";

type TickMessage={msg_type?:string;tick?:{symbol:string;quote:number;epoch:number};error?:{message?:string;code?:string}};
type Quote={symbol:string;name:string;price:number;time:number};
const markets=[
  ["Volatility 10","R_10"],["Volatility 25","R_25"],["Volatility 50","R_50"],["Volatility 75","R_75"],["Volatility 100","R_100"],
  ["Volatility 10 (1s)","1HZ10V"],["Volatility 25 (1s)","1HZ25V"],["Volatility 50 (1s)","1HZ50V"],["Volatility 75 (1s)","1HZ75V"],["Volatility 100 (1s)","1HZ100V"],
  ["Jump 10","JD10"],["Jump 25","JD25"],["Jump 50","JD50"],["Jump 75","JD75"],["Jump 100","JD100"]
] as const;

export default function DerivConnection({onBack}:{onBack:()=>void}){
  const socket=useRef<WebSocket|null>(null);
  const [status,setStatus]=useState<"disconnected"|"connecting"|"connected"|"error">("disconnected");
  const [quotes,setQuotes]=useState<Record<string,Quote>>({});
  const [message,setMessage]=useState("Conecte-se para receber cotações públicas em tempo real.");
  const [updatedAt,setUpdatedAt]=useState<number|null>(null);
  const [filter,setFilter]=useState("");
  const close=()=>{socket.current?.close();socket.current=null;setStatus("disconnected");};
  const connect=()=>{
    if(socket.current&&socket.current.readyState===WebSocket.OPEN)return;
    setStatus("connecting");setMessage("Estabelecendo conexão segura com a Deriv…");
    const ws=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
    socket.current=ws;
    ws.onopen=()=>{
      setStatus("connected");setMessage("Conectado ao ambiente público da Deriv. Nenhuma conta foi autenticada.");
      markets.forEach(([,symbol])=>ws.send(JSON.stringify({ticks:symbol,subscribe:1})));
    };
    ws.onmessage=(event)=>{
      let data:TickMessage;
      try{data=JSON.parse(event.data) as TickMessage;}catch{return;}
      if(data.error){setMessage(data.error.message||"A Deriv retornou um erro.");return;}
      if(data.msg_type==="tick"&&data.tick){
        const tick=data.tick;const name=markets.find(([,symbol])=>symbol===tick.symbol)?.[0]||tick.symbol;
        setQuotes(previous=>({...previous,[tick.symbol]:{symbol:tick.symbol,name,price:tick.quote,time:tick.epoch}}));
        setUpdatedAt(Date.now());
      }
    };
    ws.onerror=()=>{setStatus("error");setMessage("Não foi possível estabelecer conexão. Verifique sua internet e tente novamente.");};
    ws.onclose=()=>{socket.current=null;setStatus(current=>current==="error"?"error":"disconnected");};
  };
  useEffect(()=>()=>{socket.current?.close();},[]);
  const visible=markets.filter(([name,symbol])=>(name+" "+symbol).toLowerCase().includes(filter.toLowerCase()));
  const statusLabel=status==="connected"?"Conectado":status==="connecting"?"Conectando…":status==="error"?"Falha na conexão":"Desconectado";
  return <main className="connection-page">
    <button className="back-button" onClick={onBack}><ArrowLeft size={16}/> Voltar ao dashboard</button>
    <div className="connection-title"><div><small><Radio size={13}/> INTEGRAÇÃO OFICIAL · DERIV API</small><h1>Conexão Deriv</h1><p>Primeiro, valide o fluxo de dados públicos e a estabilidade do WebSocket.</p></div><span className={"connection-pill "+status}><i/> {statusLabel}</span></div>
    <section className="connection-panel">
      <div className="connection-panel-head"><div><h2>Feed de mercado</h2><p>WebSocket oficial público · sem autenticação e sem operações financeiras</p></div><div className="connection-actions">{status==="connected"?<button className="disconnect-button" onClick={close}><WifiOff size={15}/> Desconectar</button>:<button className="connect-button" onClick={connect} disabled={status==="connecting"}><Wifi size={15}/> {status==="connecting"?"Conectando…":"Conectar à Deriv"}</button>}</div></div>
      <div className="connection-message"><Activity size={16}/><span>{message}</span></div>
      <div className="quote-toolbar"><b>Mercados acompanhados <small>{Object.keys(quotes).length} / {markets.length} com cotação recebida</small></b><input aria-label="Buscar mercado" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Buscar mercado…"/></div>
      <div className="quote-grid">{visible.map(([name,symbol])=>{const quote=quotes[symbol];return <article className="quote-item" key={symbol}><div><b>{name}</b><code>{symbol}</code></div><strong>{quote?quote.price.toLocaleString("en-US",{maximumFractionDigits:8}):"—"}</strong><small>{quote?new Date(quote.time*1000).toLocaleTimeString("pt-BR"):"Aguardando cotação"}</small></article>;})}</div>
      <p className="connection-footnote">Última atualização: {updatedAt?new Date(updatedAt).toLocaleTimeString("pt-BR"):"—"} · Os preços são recebidos diretamente da Deriv.</p>
    </section>
    <section className="demo-security">
      <div className="demo-security-icon"><ShieldCheck size={20}/></div><div><h2>Próximo: autenticação da conta Demo</h2><p>A API atual da Deriv exige autenticação segura via token e geração de OTP no servidor. O token não será solicitado nem armazenado neste navegador. A conexão autenticada ficará pendente até configurarmos a função segura no Supabase.</p><small>Conta Real e envio de ordens permanecem bloqueados.</small></div>
    </section>
    <div className="connection-note"><RefreshCw size={14}/> Esta etapa apenas recebe cotações. Não há bot, compra, venda ou execução automática.</div>
  </main>;
}
