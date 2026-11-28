import {useEffect,useRef,useState} from "react";
import {ArrowLeft,Activity,Radio,ShieldCheck,Wifi,WifiOff,RefreshCw,LockKeyhole,Wallet} from "lucide-react";

type TickMessage={msg_type?:string;tick?:{symbol:string;quote:number;epoch:number};error?:{message?:string;code?:string}};
type Quote={symbol:string;name:string;price:number;time:number};
type OAuthMessage={type?:string;code?:string;state?:string;error?:string;error_description?:string};
type DemoConnection={ws_url:string;account_id:string;currency?:string};
type BalanceMessage={msg_type?:string;balance?:{balance:number;currency:string;loginid?:string};error?:{message?:string}};

const DERIV_CLIENT_ID="3558E1HyvplSVbGF7R8l5";
const CALLBACK_URL="https://tryssvrwzffaqfrcbaux.supabase.co/functions/v1/deriv-oauth-callback";
const CALLBACK_ORIGIN="https://tryssvrwzffaqfrcbaux.supabase.co";
const CALLBACK_FUNCTION=CALLBACK_URL;
const markets=[
  ["Volatility 10","R_10"],["Volatility 25","R_25"],["Volatility 50","R_50"],["Volatility 75","R_75"],["Volatility 100","R_100"],
  ["Volatility 10 (1s)","1HZ10V"],["Volatility 25 (1s)","1HZ25V"],["Volatility 50 (1s)","1HZ50V"],["Volatility 75 (1s)","1HZ75V"],["Volatility 100 (1s)","1HZ100V"],
  ["Jump 10","JD10"],["Jump 25","JD25"],["Jump 50","JD50"],["Jump 75","JD75"],["Jump 100","JD100"]
] as const;

function base64Url(bytes:Uint8Array){
  let binary="";
  bytes.forEach(byte=>{binary+=String.fromCharCode(byte);});
  return btoa(binary).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");
}
function randomValue(length=32){
  const bytes=new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}
async function createPkce(){
  const verifier=randomValue(48);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
  return {verifier,challenge:base64Url(new Uint8Array(digest))};
}

export default function DerivConnection({onBack}:{onBack:()=>void}){
  const socket=useRef<WebSocket|null>(null);
  const demoSocket=useRef<WebSocket|null>(null);
  const popup=useRef<Window|null>(null);
  const [status,setStatus]=useState<"disconnected"|"connecting"|"connected"|"error">("disconnected");
  const [quotes,setQuotes]=useState<Record<string,Quote>>({});
  const [message,setMessage]=useState("Conecte-se para receber cotações públicas em tempo real.");
  const [updatedAt,setUpdatedAt]=useState<number|null>(null);
  const [filter,setFilter]=useState("");
  const [demoStatus,setDemoStatus]=useState<"disconnected"|"authorizing"|"connecting"|"connected"|"error">("disconnected");
  const [demoMessage,setDemoMessage]=useState("Sua conta Demo ainda não está conectada.");
  const [demoAccount,setDemoAccount]=useState("");
  const [demoBalance,setDemoBalance]=useState<number|null>(null);
  const [demoCurrency,setDemoCurrency]=useState("USD");

  const closePublic=()=>{socket.current?.close();socket.current=null;setStatus("disconnected");};
  const connectPublic=()=>{
    if(socket.current&&socket.current.readyState===WebSocket.OPEN)return;
    setStatus("connecting");setMessage("Estabelecendo conexão com o feed público da Deriv…");
    const ws=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
    socket.current=ws;
    ws.onopen=()=>{
      setStatus("connected");setMessage("Feed público conectado. Nenhuma conta foi autenticada.");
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
    ws.onerror=()=>{setStatus("error");setMessage("Não foi possível conectar ao feed público. Tente novamente.");};
    ws.onclose=()=>{socket.current=null;setStatus(current=>current==="error"?"error":"disconnected");};
  };

  const disconnectDemo=()=>{
    demoSocket.current?.close();demoSocket.current=null;
    if(popup.current&&!popup.current.closed)popup.current.close();
    popup.current=null;
    sessionStorage.removeItem("kryper_deriv_pkce_verifier");
    sessionStorage.removeItem("kryper_deriv_oauth_state");
    setDemoStatus("disconnected");setDemoMessage("Conta Demo desconectada.");setDemoAccount("");setDemoBalance(null);
  };

  const connectDemo=async()=>{
    if(demoStatus==="authorizing"||demoStatus==="connecting")return;
    const authPopup=window.open("about:blank","kryper-deriv-oauth","popup=yes,width=520,height=720");
    if(!authPopup){setDemoStatus("error");setDemoMessage("O navegador bloqueou a janela. Permita pop-ups para este site e tente novamente.");return;}
    popup.current=authPopup;
    setDemoStatus("authorizing");setDemoMessage("Preparando autenticação segura (OAuth + PKCE)…");
    try{
      const {verifier,challenge}=await createPkce();
      const state=randomValue(24);
      sessionStorage.setItem("kryper_deriv_pkce_verifier",verifier);
      sessionStorage.setItem("kryper_deriv_oauth_state",state);
      const params=new URLSearchParams({
        response_type:"code",client_id:DERIV_CLIENT_ID,redirect_uri:CALLBACK_URL,
        scope:"trade",state,code_challenge:challenge,code_challenge_method:"S256"
      });
      authPopup.location.href="https://auth.deriv.com/oauth2/auth?"+params.toString();
      setDemoMessage("Faça login na Deriv e autorize o aplicativo. Não compartilhe códigos ou tokens.");
    }catch{
      authPopup.close();popup.current=null;setDemoStatus("error");setDemoMessage("Não foi possível iniciar o OAuth seguro neste navegador.");
    }
  };

  useEffect(()=>{
    const onMessage=async(event:MessageEvent<OAuthMessage>)=>{
      const authPopup=popup.current;
      if(event.origin!==CALLBACK_ORIGIN||!authPopup||event.source!==authPopup)return;
      const data=event.data;
      if(!data||data.type!=="deriv-oauth-callback")return;
      authPopup.close();popup.current=null;
      const expectedState=sessionStorage.getItem("kryper_deriv_oauth_state");
      const verifier=sessionStorage.getItem("kryper_deriv_pkce_verifier");
      sessionStorage.removeItem("kryper_deriv_oauth_state");
      sessionStorage.removeItem("kryper_deriv_pkce_verifier");
      if(data.error){setDemoStatus("error");setDemoMessage(data.error_description||data.error);return;}
      if(!data.code||!data.state||!expectedState||data.state!==expectedState||!verifier){
        setDemoStatus("error");setDemoMessage("A validação de segurança do login falhou. Inicie a conexão novamente.");return;
      }
      setDemoStatus("connecting");setDemoMessage("Autorização recebida. Solicitando conexão temporária da conta Demo…");
      try{
        const response=await fetch(CALLBACK_FUNCTION,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:data.code,code_verifier:verifier})});
        const result=await response.json() as DemoConnection & {error?:string};
        if(!response.ok)throw new Error(result.error||"O servidor não conseguiu concluir a autenticação.");
        const wsUrl=new URL(result.ws_url);
        if(wsUrl.hostname!=="api.derivws.com"||!wsUrl.pathname.endsWith("/ws/demo"))throw new Error("A Deriv retornou um endereço de conexão Demo inválido.");
        setDemoAccount(result.account_id);setDemoCurrency(result.currency||"USD");
        const ws=new WebSocket(wsUrl.toString());demoSocket.current=ws;
        ws.onopen=()=>{
          setDemoStatus("connected");setDemoMessage("Conta Demo autenticada. Apenas leitura de saldo está habilitada.");
          ws.send(JSON.stringify({balance:1,subscribe:1}));
        };
        ws.onmessage=(wsEvent)=>{
          let payload:BalanceMessage;
          try{payload=JSON.parse(wsEvent.data) as BalanceMessage;}catch{return;}
          if(payload.error){setDemoMessage(payload.error.message||"Erro recebido da Deriv.");return;}
          if(payload.msg_type==="balance"&&payload.balance){
            setDemoBalance(payload.balance.balance);setDemoCurrency(payload.balance.currency||"USD");
          }
        };
        ws.onerror=()=>{setDemoStatus("error");setDemoMessage("Falha ao abrir o WebSocket autenticado da conta Demo.");};
        ws.onclose=()=>{demoSocket.current=null;setDemoStatus(current=>current==="error"?"error":"disconnected");};
      }catch(error){
        setDemoStatus("error");setDemoMessage(error instanceof Error?error.message:"Falha ao conectar a conta Demo.");
      }
    };
    window.addEventListener("message",onMessage);
    return ()=>{
      window.removeEventListener("message",onMessage);
      socket.current?.close();demoSocket.current?.close();
      if(popup.current&&!popup.current.closed)popup.current.close();
    };
  },[]);

  const visible=markets.filter(([name,symbol])=>(name+" "+symbol).toLowerCase().includes(filter.toLowerCase()));
  const statusLabel=status==="connected"?"Conectado":status==="connecting"?"Conectando…":status==="error"?"Falha na conexão":"Desconectado";
  const demoLabel=demoStatus==="connected"?"Demo conectada":demoStatus==="authorizing"?"Aguardando autorização":demoStatus==="connecting"?"Conectando…":demoStatus==="error"?"Falha na conexão":"Desconectada";
  return <main className="connection-page">
    <button className="back-button" onClick={onBack}><ArrowLeft size={16}/> Voltar ao dashboard</button>
    <div className="connection-title"><div><small><Radio size={13}/> INTEGRAÇÃO OFICIAL · DERIV API</small><h1>Conexão Deriv</h1><p>Conecte primeiro uma conta Demo. A conta Real e as operações continuam bloqueadas.</p></div><span className={"connection-pill "+status}><i/> {statusLabel}</span></div>
    <section className="connection-panel">
      <div className="connection-panel-head"><div><h2>Conta Demo autenticada</h2><p>OAuth 2.0 + PKCE · autorização segura · saldo somente leitura</p></div><div className="connection-actions">{demoStatus==="connected"?<button className="disconnect-button" onClick={disconnectDemo}><WifiOff size={15}/> Desconectar Demo</button>:<button className="connect-button" onClick={connectDemo} disabled={demoStatus==="authorizing"||demoStatus==="connecting"}><LockKeyhole size={15}/> {demoStatus==="authorizing"?"Aguardando…":demoStatus==="connecting"?"Conectando…":"Conectar conta Demo"}</button>}</div></div>
      <div className="connection-message"><ShieldCheck size={16}/><span>{demoMessage}</span></div>
      <div className="demo-account-summary">
        <div><small>STATUS</small><b>{demoLabel}</b></div>
        <div><small>CONTA</small><b>{demoAccount||"—"}</b></div>
        <div><small>SALDO DEMO</small><b>{demoBalance===null?"—":demoBalance.toLocaleString("pt-BR",{style:"currency",currency:demoCurrency})}</b></div>
      </div>
      <p className="connection-footnote">O login acontece diretamente no domínio oficial da Deriv. O código OAuth é trocado no servidor; o token não é exibido nem salvo no navegador. Não há envio de ordens.</p>
    </section>
    <section className="connection-panel">
      <div className="connection-panel-head"><div><h2>Feed público de mercado</h2><p>WebSocket oficial público · não exige autenticação</p></div><div className="connection-actions">{status==="connected"?<button className="disconnect-button" onClick={closePublic}><WifiOff size={15}/> Desconectar</button>:<button className="connect-button" onClick={connectPublic} disabled={status==="connecting"}><Wifi size={15}/> {status==="connecting"?"Conectando…":"Conectar feed público"}</button>}</div></div>
      <div className="connection-message"><Activity size={16}/><span>{message}</span></div>
      <div className="quote-toolbar"><b>Mercados acompanhados <small>{Object.keys(quotes).length} / {markets.length} com cotação recebida</small></b><input aria-label="Buscar mercado" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Buscar mercado…"/></div>
      <div className="quote-grid">{visible.map(([name,symbol])=>{const quote=quotes[symbol];return <article className="quote-item" key={symbol}><div><b>{name}</b><code>{symbol}</code></div><strong>{quote?quote.price.toLocaleString("en-US",{maximumFractionDigits:8}):"—"}</strong><small>{quote?new Date(quote.time*1000).toLocaleTimeString("pt-BR"):"Aguardando cotação"}</small></article>;})}</div>
      <p className="connection-footnote">Última atualização: {updatedAt?new Date(updatedAt).toLocaleTimeString("pt-BR"):"—"} · Os preços são recebidos diretamente da Deriv.</p>
    </section>
    <section className="demo-security"><div className="demo-security-icon"><Wallet size={20}/></div><div><h2>Segurança nesta etapa</h2><p>Somente a conta Demo pode ser conectada. Esta tela consulta saldo e cotações; não contém comandos de compra, venda ou execução automática.</p><small>Não envie senha, Client Secret, token ou código de autorização pelo chat.</small></div></section>
    <div className="connection-note"><RefreshCw size={14}/> A conexão Demo precisa ser testada com a autorização da sua própria conta. O Client Secret não é necessário no fluxo PKCE.</div>
  </main>;
}
