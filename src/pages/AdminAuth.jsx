import { useState } from "react";
import { auth, db } from "../firebase/config";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { ref, get, set } from "firebase/database";

const SIGNUP_SECRET = "TEACHEYE@2025";
const RESET_SECRET = "TEACH#RESET99";

async function getIP() {
  try { return (await (await fetch("https://api.ipify.org?format=json")).json()).ip; }
  catch { return "unknown"; }
}
const ipKey = ip => ip.replace(/\./g, "_");

export default function AdminAuth() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [secret, setSecret] = useState("");
  const [rEmail, setREmail] = useState("");
  const [rSecret, setRSecret] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(false);

  function sw(m) { setMode(m); setErr(""); setOk(""); }

  async function checkBan(ip) {
    const s = await get(ref(db, `banned_ips/${ipKey(ip)}`));
    if (s.exists()) {
      const { until } = s.val();
      if (Date.now() < until) throw new Error(`IP ${Math.ceil((until - Date.now()) / 60000)} minute ke liye banned hai.`);
      await set(ref(db, `banned_ips/${ipKey(ip)}`), null);
    }
  }
  async function banIP(ip) { await set(ref(db, `banned_ips/${ipKey(ip)}`), { until: Date.now() + 3600000 }); }

  async function doLogin(e) {
    e.preventDefault(); setErr(""); setLoading(true);
    try {
      const ip = await getIP(); await checkBan(ip);
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (er) { setErr(er.message.includes("banned") ? er.message : "Email ya password galat hai."); }
    setLoading(false);
  }

  async function doSignup(e) {
    e.preventDefault(); setErr(""); setLoading(true);
    try {
      const ip = await getIP(); await checkBan(ip);
      if (secret !== SIGNUP_SECRET) { await banIP(ip); setErr("Galat secret code! IP 1 ghante ke liye banned."); setLoading(false); return; }
      const snap = await get(ref(db, `admin_signups/${ipKey(ip)}`));
      if (snap.exists()) { setErr("Is IP se pehle se admin registered hai."); setLoading(false); return; }
      await createUserWithEmailAndPassword(auth, email, pass);
      await set(ref(db, `admin_signups/${ipKey(ip)}`), { email, at: Date.now() });
      setOk("Account ban gaya! Login karo."); sw("login");
    } catch (er) {
      if (er.code === "auth/email-already-in-use") setErr("Email pehle se registered hai.");
      else if (er.code === "auth/weak-password") setErr("Password kam se kam 6 characters ka hona chahiye.");
      else if (!er.message.includes("banned")) setErr("Kuch error hua, dobara try karo.");
      else setErr(er.message);
    }
    setLoading(false);
  }

  async function doForgot(e) {
    e.preventDefault(); setErr(""); setLoading(true);
    try {
      const ip = await getIP(); await checkBan(ip);
      if (rSecret !== RESET_SECRET) { await banIP(ip); setErr("Galat reset code! IP banned."); setLoading(false); return; }
      await sendPasswordResetEmail(auth, rEmail);
      setOk("Reset email bhej di! Inbox check karo.");
    } catch { setErr("Email galat ya registered nahi."); }
    setLoading(false);
  }

  return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#0a0f1e", padding:20 }}>
      <div style={{ background:"#111827", borderRadius:20, padding:"2rem", width:"100%", maxWidth:420, border:"1px solid #1e293b", boxShadow:"0 25px 60px rgba(0,0,0,0.6)" }}>
        <div style={{ textAlign:"center", marginBottom:"2rem" }}>
          <div style={{ width:68, height:68, borderRadius:18, background:"linear-gradient(135deg,#6366f1,#8b5cf6)", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 16px", fontSize:32, boxShadow:"0 0 30px rgba(99,102,241,0.4)" }}>👁</div>
          <h1 style={{ color:"#f1f5f9", fontSize:26, fontWeight:800 }}>TeachEye</h1>
          <p style={{ color:"#64748b", fontSize:13, marginTop:4 }}>Admin Panel</p>
        </div>

        <div style={{ display:"flex", gap:4, marginBottom:"1.5rem", background:"#0f172a", borderRadius:12, padding:4 }}>
          {["login","signup","forgot"].map(m => (
            <button key={m} onClick={() => sw(m)} style={{ flex:1, padding:"9px 0", borderRadius:9, border:"none", cursor:"pointer", background:mode===m?"linear-gradient(135deg,#6366f1,#8b5cf6)":"transparent", color:mode===m?"#fff":"#64748b", fontSize:13, fontWeight:600 }}>
              {m==="login"?"Login":m==="signup"?"Signup":"Forgot"}
            </button>
          ))}
        </div>

        {err && <div style={{ background:"#450a0a", border:"1px solid #991b1b", borderRadius:10, padding:"10px 14px", marginBottom:16, color:"#fca5a5", fontSize:13 }}>{err}</div>}
        {ok && <div style={{ background:"#052e16", border:"1px solid #166534", borderRadius:10, padding:"10px 14px", marginBottom:16, color:"#86efac", fontSize:13 }}>{ok}</div>}

        {mode==="login" && <form onSubmit={doLogin}>
          <Inp value={email} onChange={e=>setEmail(e.target.value)} type="email" ph="Email"/>
          <Inp value={pass} onChange={e=>setPass(e.target.value)} type="password" ph="Password"/>
          <Btn loading={loading}>Login</Btn>
        </form>}

        {mode==="signup" && <form onSubmit={doSignup}>
          <Inp value={email} onChange={e=>setEmail(e.target.value)} type="email" ph="Email"/>
          <Inp value={pass} onChange={e=>setPass(e.target.value)} type="password" ph="Password (min 6)"/>
          <Inp value={secret} onChange={e=>setSecret(e.target.value)} type="password" ph="Signup secret code"/>
          <Btn loading={loading}>Account Banao</Btn>
        </form>}

        {mode==="forgot" && <form onSubmit={doForgot}>
          <Inp value={rEmail} onChange={e=>setREmail(e.target.value)} type="email" ph="Registered email"/>
          <Inp value={rSecret} onChange={e=>setRSecret(e.target.value)} type="password" ph="Reset secret code"/>
          <Btn loading={loading}>Reset Email Bhejo</Btn>
        </form>}
      </div>
    </div>
  );
}

function Inp({ value, onChange, type, ph }) {
  return <input value={value} onChange={onChange} type={type} placeholder={ph} required
    style={{ width:"100%", padding:"12px 14px", borderRadius:10, border:"1px solid #1e293b", background:"#0f172a", color:"#f1f5f9", fontSize:14, marginBottom:12, outline:"none", boxSizing:"border-box" }}/>;
}
function Btn({ children, loading }) {
  return <button type="submit" disabled={loading}
    style={{ width:"100%", padding:13, borderRadius:10, border:"none", background:"linear-gradient(135deg,#6366f1,#8b5cf6)", color:"#fff", fontSize:15, fontWeight:700, cursor:"pointer", boxShadow:"0 4px 15px rgba(99,102,241,0.3)" }}>
    {loading ? "Please wait..." : children}
  </button>;
}
