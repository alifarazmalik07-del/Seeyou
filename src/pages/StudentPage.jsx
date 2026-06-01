import { useState, useEffect, useRef } from "react";
import { db } from "../firebase/config";
import { ref, set } from "firebase/database";

const HEARTBEAT = 8000;

function makeDeviceId() {
  let id = localStorage.getItem("te_device_id");
  if (!id) {
    id = "web_" + Date.now() + "_" + Math.random().toString(36).substr(2, 9);
    localStorage.setItem("te_device_id", id);
  }
  return id;
}

async function getIP() {
  try { return (await (await fetch("https://api.ipify.org?format=json")).json()).ip; }
  catch { return "unknown"; }
}

async function getBatteryInfo() {
  try {
    const b = await navigator.getBattery();
    return { battery: Math.round(b.level * 100), charging: b.charging };
  } catch { return { battery: null, charging: null }; }
}

async function getStorageInfo() {
  try {
    const est = await navigator.storage.estimate();
    const fmt = b => b > 1073741824 ? `${(b/1073741824).toFixed(1)}GB` : `${(b/1048576).toFixed(0)}MB`;
    return { storageUsed: fmt(est.usage||0), storageTotal: fmt(est.quota||0) };
  } catch { return { storageUsed:"-", storageTotal:"-" }; }
}

function getRam() {
  const r = navigator.deviceMemory;
  return r ? `${r}GB` : "-";
}

export default function StudentPage() {
  const [step, setStep] = useState("loading");
  const [form, setForm] = useState({ name:"", whatsapp:"" });
  const [studentData, setStudentData] = useState(null);
  const [status, setStatus] = useState("Starting...");
  const [liveData, setLiveData] = useState({});
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const deviceId = useRef(makeDeviceId()).current;
  const heartbeatRef = useRef(null);
  const cameraRef = useRef(null);
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem("te_student");
    if (saved) {
      setStudentData(JSON.parse(saved));
      setStep("monitoring");
    } else {
      setStep("register");
    }
  }, []);

  function validateWhatsApp(num) {
    return /^[0-9]{10,13}$/.test(num.replace(/[\s\-\+]/g, ""));
  }

  async function submitRegister() {
    const name = form.name.trim();
    const wa = form.whatsapp.trim().replace(/[\s\-\+]/g, "");
    if (name.length < 2) { alert("Apna poora naam enter karein."); return; }
    if (!validateWhatsApp(form.whatsapp)) { alert("Sahi WhatsApp number enter karein (10-13 digits)."); return; }
    const data = { name, whatsapp: wa };
    localStorage.setItem("te_student", JSON.stringify(data));
    setStudentData(data);
    setStep("monitoring");
  }

  useEffect(() => {
    if (step !== "monitoring" || !studentData) return;
    register();
    heartbeatRef.current = setInterval(pushLive, HEARTBEAT);
    return () => clearInterval(heartbeatRef.current);
  }, [step, studentData]);

  async function register() {
    await set(ref(db, `students/${deviceId}/name`), studentData.name);
    await set(ref(db, `students/${deviceId}/whatsapp`), studentData.whatsapp);
    await set(ref(db, `students/${deviceId}/platform`), "web");
    await set(ref(db, `students/${deviceId}/deviceName`), getBrowserName());
    await logVisit();
    await pushLive();
    setStatus("Monitoring Active ✅");
  }

  function getBrowserName() {
    const ua = navigator.userAgent;
    if (ua.includes("Android")) return "Android Browser";
    if (ua.includes("iPhone")) return "iPhone Browser";
    if (ua.includes("Chrome")) return "Chrome Desktop";
    if (ua.includes("Firefox")) return "Firefox";
    return "Web Browser";
  }

  async function logVisit() {
    const ip = await getIP();
    const { battery, charging } = await getBatteryInfo();
    const { storageUsed, storageTotal } = await getStorageInfo();
    const ram = getRam();
    const net = navigator.connection;
    let lat=null, lng=null;
    try {
      await new Promise(resolve => {
        navigator.geolocation.getCurrentPosition(
          pos => { lat=pos.coords.latitude; lng=pos.coords.longitude; resolve(); },
          () => resolve(), { timeout:4000 }
        );
      });
    } catch {}

    await set(ref(db, `students/${deviceId}/visits/visit_${Date.now()}`), {
      time: Date.now(), ip, battery, charging,
      wifi: net?.effectiveType || "unknown",
      storageUsed, storageTotal, ram, lat, lng
    });
  }

  async function pushLive() {
    const { battery, charging } = await getBatteryInfo();
    const { storageUsed, storageTotal } = await getStorageInfo();
    const ram = getRam();
    const net = navigator.connection;
    const data = {
      lastSeen: Date.now(), battery, charging,
      wifi: net?.effectiveType || "unknown",
      storageUsed, storageTotal, ram, platform:"web"
    };
    setLiveData(data);
    await set(ref(db, `students/${deviceId}/live`), data);
  }

  async function toggleCamera() {
    if (cameraOn) {
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (cameraRef.current) cameraRef.current.srcObject = null;
      streamRef.current = null;
      setCameraOn(false);
      await set(ref(db, `students/${deviceId}/live/cameraFrame`), null);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video:{ width:320, height:240, facingMode:"user" }, audio:false });
        streamRef.current = stream;
        if (cameraRef.current) cameraRef.current.srcObject = stream;
        setCameraOn(true);
        captureFrames(stream);
      } catch { alert("Camera permission deny ho gayi."); }
    }
  }

  function captureFrames(stream) {
    const canvas = document.createElement("canvas");
    canvas.width=320; canvas.height=240;
    const ctx = canvas.getContext("2d");
    const video = document.createElement("video");
    video.srcObject = stream; video.play();
    const iv = setInterval(async () => {
      if (!streamRef.current) { clearInterval(iv); return; }
      try {
        ctx.drawImage(video, 0, 0, 320, 240);
        await set(ref(db, `students/${deviceId}/live/cameraFrame`), canvas.toDataURL("image/jpeg", 0.4));
      } catch {}
    }, 4000);
  }

  async function toggleScreen() {
    if (screenOn) {
      screenStreamRef.current?.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
      setScreenOn(false);
      await set(ref(db, `students/${deviceId}/live/screenFrame`), null);
    } else {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video:{ width:1280, height:720 }, audio:false });
        screenStreamRef.current = stream;
        setScreenOn(true);
        captureScreenFrames(stream);
        stream.getTracks()[0].onended = () => setScreenOn(false);
      } catch { alert("Screen share allow nahi hua."); }
    }
  }

  function captureScreenFrames(stream) {
    const canvas = document.createElement("canvas");
    const video = document.createElement("video");
    video.srcObject = stream; video.play();
    video.onloadedmetadata = () => { canvas.width=video.videoWidth; canvas.height=video.videoHeight; };
    const iv = setInterval(async () => {
      if (!screenStreamRef.current) { clearInterval(iv); return; }
      try {
        canvas.getContext("2d").drawImage(video, 0, 0);
        await set(ref(db, `students/${deviceId}/live/screenFrame`), canvas.toDataURL("image/jpeg", 0.5));
      } catch {}
    }, 3000);
  }

  if (step === "loading") return (
    <div style={s.root}>
      <div style={s.center}>
        <div style={s.logo}>👁</div>
        <h1 style={s.brand}>TeachEye</h1>
      </div>
    </div>
  );

  if (step === "register") return (
    <div style={s.root}>
      <div style={s.center}>
        <div style={s.logo}>👁</div>
        <h1 style={s.brand}>TeachEye</h1>
        <p style={s.sub}>Class monitoring system — register karein</p>
        <div style={s.card}>
          <p style={s.cardTitle}>📝 Registration</p>
          <label style={s.label}>Poora Naam *</label>
          <input style={s.input} placeholder="Apna poora naam likhein..."
            value={form.name} onChange={e => setForm({...form, name:e.target.value})} />
          <label style={s.label}>WhatsApp Number *</label>
          <div style={{ position:"relative" }}>
            <span style={{ position:"absolute", left:14, top:"50%", transform:"translateY(-50%)", color:"#64748b", fontSize:14 }}>+</span>
            <input style={{...s.input, paddingLeft:28}} placeholder="923001234567"
              value={form.whatsapp} onChange={e => setForm({...form, whatsapp:e.target.value})}
              onKeyDown={e => e.key==="Enter" && submitRegister()} />
          </div>
          <p style={{ fontSize:12, color:"#64748b", marginBottom:16 }}>
            Country code ke saath likhein — e.g. 923001234567
          </p>
          <button style={s.btnPrimary} onClick={submitRegister}>
            Register & Start →
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={s.root}>
      <div style={{ maxWidth:500, margin:"0 auto", padding:20 }}>
        <div style={{ textAlign:"center", paddingTop:32, marginBottom:20 }}>
          <div style={s.logo}>👁</div>
          <h1 style={s.brand}>TeachEye</h1>
          <div style={{ display:"inline-flex", alignItems:"center", gap:8, background:"#052e16", border:"1px solid #166534", borderRadius:20, padding:"6px 16px", marginTop:8 }}>
            <div style={{ width:8, height:8, borderRadius:"50%", background:"#22c55e" }}></div>
            <span style={{ color:"#4ade80", fontSize:13, fontWeight:600 }}>{status}</span>
          </div>
        </div>

        {/* Info */}
        <div style={s.card}>
          <p style={s.cardTitle}>👤 Student Info</p>
          <Row label="Naam" value={studentData?.name} />
          <Row label="WhatsApp" value={`+${studentData?.whatsapp}`} />
          <Row label="Device" value={getBrowserName()} />
        </div>

        {/* Live Stats */}
        <div style={s.card}>
          <p style={s.cardTitle}>📊 Live Stats</p>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
            <StatBox icon="🔋" label="Battery" value={liveData.battery!=null?`${liveData.battery}%`:"..."} sub={liveData.charging?"⚡ Charging":"Not charging"} />
            <StatBox icon="💾" label="RAM" value={liveData.ram||"..."} sub="Total Memory" />
            <StatBox icon="📱" label="Storage" value={liveData.storageUsed||"..."} sub={liveData.storageTotal||""} />
            <StatBox icon="🌐" label="Network" value={liveData.wifi||"..."} sub="Connection" />
          </div>
        </div>

        {/* Camera */}
        <div style={s.card}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
            <p style={s.cardTitle}>📷 Camera</p>
            <button onClick={toggleCamera} style={{ ...s.toggleBtn, background:cameraOn?"#450a0a":"#1e1b4b", color:cameraOn?"#fca5a5":"#818cf8", border:`1px solid ${cameraOn?"#991b1b":"#4338ca"}` }}>
              {cameraOn?"Stop":"Start"}
            </button>
          </div>
          {cameraOn
            ? <video ref={cameraRef} autoPlay muted playsInline style={{ width:"100%", borderRadius:10 }} />
            : <div style={s.emptyBox}>Camera off — Start dabao</div>}
        </div>

        {/* Screen */}
        <div style={s.card}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
            <p style={s.cardTitle}>🖥️ Screen Share</p>
            <button onClick={toggleScreen} style={{ ...s.toggleBtn, background:screenOn?"#450a0a":"#1e1b4b", color:screenOn?"#fca5a5":"#818cf8", border:`1px solid ${screenOn?"#991b1b":"#4338ca"}` }}>
              {screenOn?"Stop":"Share"}
            </button>
          </div>
          <p style={{ fontSize:12, color:"#64748b" }}>
            {screenOn?"✅ Screen share active":"Sirf current browser tab share hogi"}
          </p>
        </div>

        <div style={{ background:"#1c1007", border:"1px solid #854d0e", borderRadius:12, padding:14, marginBottom:30 }}>
          <p style={{ fontSize:13, color:"#fbbf24", textAlign:"center" }}>
            ⚠️ Tab band mat karein — jab tak yeh page khula hai monitoring active hai
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderBottom:"0.5px solid #1e293b" }}>
      <span style={{ color:"#64748b", fontSize:13 }}>{label}</span>
      <span style={{ color:"#f1f5f9", fontSize:13, fontWeight:600 }}>{value||"-"}</span>
    </div>
  );
}

function StatBox({ icon, label, value, sub }) {
  return (
    <div style={{ background:"#0f172a", borderRadius:10, padding:12, border:"1px solid #1e293b" }}>
      <div style={{ fontSize:20, marginBottom:6 }}>{icon}</div>
      <div style={{ fontSize:11, color:"#64748b" }}>{label}</div>
      <div style={{ fontSize:16, fontWeight:700, color:"#f1f5f9", margin:"4px 0" }}>{value}</div>
      <div style={{ fontSize:11, color:"#64748b" }}>{sub}</div>
    </div>
  );
}

const s = {
  root:{ minHeight:"100vh", background:"#0a0f1e", color:"#f1f5f9" },
  center:{ minHeight:"100vh", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:20 },
  logo:{ width:72, height:72, borderRadius:20, background:"linear-gradient(135deg,#6366f1,#8b5cf6)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:34, margin:"0 auto 16px", boxShadow:"0 0 30px rgba(99,102,241,0.4)" },
  brand:{ fontSize:30, fontWeight:800, textAlign:"center", marginBottom:6 },
  sub:{ fontSize:14, color:"#64748b", textAlign:"center", marginBottom:24 },
  card:{ background:"#111827", borderRadius:16, padding:16, marginBottom:16, border:"1px solid #1e293b", width:"100%" },
  cardTitle:{ fontSize:14, fontWeight:700, color:"#f1f5f9", marginBottom:12 },
  label:{ fontSize:13, color:"#94a3b8", marginBottom:6, display:"block" },
  input:{ width:"100%", padding:"12px 14px", borderRadius:10, border:"1px solid #334155", background:"#0f172a", color:"#f1f5f9", fontSize:15, marginBottom:14, outline:"none", boxSizing:"border-box" },
  btnPrimary:{ width:"100%", padding:14, borderRadius:10, border:"none", background:"linear-gradient(135deg,#6366f1,#8b5cf6)", color:"#fff", fontSize:15, fontWeight:700, cursor:"pointer" },
  toggleBtn:{ padding:"7px 14px", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600 },
  emptyBox:{ height:100, display:"flex", alignItems:"center", justifyContent:"center", background:"#0f172a", borderRadius:10, color:"#475569", fontSize:13 },
};
