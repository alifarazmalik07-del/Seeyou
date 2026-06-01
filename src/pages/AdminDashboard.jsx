import { useState, useEffect, useRef } from "react";
import { auth, db } from "../firebase/config";
import { signOut } from "firebase/auth";
import { ref, onValue, off } from "firebase/database";

export default function AdminDashboard({ user }) {
  const [students, setStudents] = useState({});
  const [selected, setSelected] = useState(null);
  const [page, setPage] = useState("live"); // live | history | reports

  useEffect(() => {
    const r = ref(db, "students");
    onValue(r, snap => setStudents(snap.val() || {}));
    return () => off(r);
  }, []);

  const list = Object.entries(students).map(([id, d]) => ({ id, ...d }));
  const sel = selected ? students[selected] : null;

  function isOnline(s) { return s?.live?.lastSeen && Date.now() - s.live.lastSeen < 15000; }

  function visitCounts(visits) {
    if (!visits) return { today:0, week:0, month:0 };
    const now = Date.now();
    const arr = Object.values(visits);
    return {
      today: arr.filter(v => v.time > now - 86400000).length,
      week: arr.filter(v => v.time > now - 604800000).length,
      month: arr.filter(v => v.time > now - 2592000000).length,
    };
  }

  function fmt(ts) {
    if (!ts) return "-";
    return new Date(ts).toLocaleString("en-PK", { dateStyle:"short", timeStyle:"short" });
  }

  return (
    <div style={{ display:"flex", minHeight:"100vh", background:"#0a0f1e", color:"#f1f5f9" }}>
      {/* Sidebar */}
      <div style={{ width:260, background:"#111827", borderRight:"1px solid #1e293b", display:"flex", flexDirection:"column", flexShrink:0 }}>
        <div style={{ padding:"1.25rem", borderBottom:"1px solid #1e293b" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <div style={{ width:38, height:38, borderRadius:10, background:"linear-gradient(135deg,#6366f1,#8b5cf6)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>👁</div>
            <div>
              <div style={{ fontWeight:800, fontSize:15 }}>TeachEye</div>
              <div style={{ fontSize:11, color:"#64748b" }}>Admin Panel</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <div style={{ padding:"0.75rem", borderBottom:"1px solid #1e293b" }}>
          {[["live","📊 Dashboard"],["reports","📈 Reports"]].map(([p,l]) => (
            <button key={p} onClick={() => { setPage(p); setSelected(null); }}
              style={{ width:"100%", padding:"9px 12px", borderRadius:8, border:"none", cursor:"pointer", background:page===p&&!selected?"#1e1b4b":"transparent", color:page===p&&!selected?"#818cf8":"#64748b", fontSize:13, fontWeight:600, textAlign:"left", marginBottom:2 }}>
              {l}
            </button>
          ))}
        </div>

        {/* Students */}
        <div style={{ padding:"0.75rem", flex:1, overflowY:"auto" }}>
          <div style={{ fontSize:11, color:"#475569", fontWeight:600, marginBottom:8, textTransform:"uppercase", letterSpacing:"0.05em" }}>
            Students ({list.length})
          </div>
          {list.length === 0 && <div style={{ color:"#475569", fontSize:13, textAlign:"center", marginTop:30 }}>Koi student nahi</div>}
          {list.map(s => (
            <div key={s.id} onClick={() => { setSelected(s.id); setPage("live"); }}
              style={{ padding:"10px 12px", borderRadius:10, marginBottom:4, cursor:"pointer", background:selected===s.id?"#1e1b4b":"transparent", border:selected===s.id?"1px solid #4338ca":"1px solid transparent" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <div style={{ width:8, height:8, borderRadius:"50%", background:isOnline(s)?"#22c55e":"#475569", flexShrink:0 }}></div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontWeight:600, fontSize:13, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{s.name||"Unknown"}</div>
                  <div style={{ fontSize:11, color:"#64748b" }}>{s.whatsapp ? `+${s.whatsapp}` : s.deviceName||"Web"}</div>
                </div>
                {isOnline(s) && <span style={{ fontSize:9, background:"#052e16", color:"#4ade80", padding:"2px 6px", borderRadius:4, fontWeight:600 }}>LIVE</span>}
              </div>
            </div>
          ))}
        </div>

        <div style={{ padding:"0.75rem", borderTop:"1px solid #1e293b" }}>
          <div style={{ fontSize:11, color:"#475569", marginBottom:6 }}>{user?.email}</div>
          <button onClick={() => signOut(auth)} style={{ width:"100%", padding:8, borderRadius:8, background:"#450a0a", border:"1px solid #991b1b", color:"#fca5a5", fontSize:12, cursor:"pointer", fontWeight:600 }}>
            Logout
          </button>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex:1, overflow:"auto" }}>
        {!selected && page === "live" && <WelcomeScreen />}
        {!selected && page === "reports" && <ReportsPage students={students} fmt={fmt} visitCounts={visitCounts} isOnline={isOnline} />}
        {selected && sel && (
          <StudentDetail student={sel} studentId={selected} isOnline={isOnline} visitCounts={visitCounts} fmt={fmt} />
        )}
      </div>
    </div>
  );
}

function WelcomeScreen() {
  return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:"100vh", flexDirection:"column", gap:12 }}>
      <div style={{ fontSize:48 }}>👈</div>
      <div style={{ color:"#94a3b8", fontSize:16 }}>Left se student select karo</div>
      <div style={{ color:"#475569", fontSize:13 }}>Ya Reports section dekho</div>
    </div>
  );
}

function ReportsPage({ students, fmt, visitCounts, isOnline }) {
  const list = Object.entries(students).map(([id, d]) => ({ id, ...d }));
  const totalVisits = list.reduce((acc, s) => acc + Object.keys(s.visits || {}).length, 0);
  const onlineCount = list.filter(s => isOnline(s)).length;

  return (
    <div style={{ padding:24 }}>
      <h2 style={{ fontSize:22, fontWeight:800, marginBottom:20 }}>📈 Reports</h2>

      {/* Summary Cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))", gap:12, marginBottom:24 }}>
        <SCard icon="👥" label="Total Students" value={list.length} color="#6366f1" />
        <SCard icon="🟢" label="Online" value={onlineCount} color="#22c55e" />
        <SCard icon="📋" label="Total Visits" value={totalVisits} color="#f59e0b" />
        <SCard icon="📴" label="Offline" value={list.length - onlineCount} color="#64748b" />
      </div>

      {/* Student Table */}
      <div style={{ background:"#111827", borderRadius:16, border:"1px solid #1e293b", overflow:"hidden" }}>
        <div style={{ padding:"14px 20px", borderBottom:"1px solid #1e293b", fontWeight:700, fontSize:14 }}>Student Activity</div>
        <table style={{ width:"100%", borderCollapse:"collapse" }}>
          <thead>
            <tr style={{ background:"#0f172a" }}>
              {["Student","Device","Status","Today","Week","Month","Last Seen"].map(h => (
                <th key={h} style={{ padding:"10px 16px", textAlign:"left", fontSize:12, color:"#64748b", fontWeight:600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map(s => {
              const c = visitCounts(s.visits);
              const online = isOnline(s);
              return (
                <tr key={s.id} style={{ borderTop:"1px solid #1e293b" }}>
                  <td style={{ padding:"12px 16px", fontSize:13, fontWeight:600 }}>{s.name||"Unknown"}</td>
                  <td style={{ padding:"12px 16px", fontSize:12, color:"#94a3b8" }}>{s.deviceName||"Web"}</td>
                  <td style={{ padding:"12px 16px" }}>
                    <span style={{ background:online?"#052e16":"#1e293b", color:online?"#4ade80":"#64748b", padding:"3px 8px", borderRadius:6, fontSize:11, fontWeight:600 }}>
                      {online?"● Online":"○ Offline"}
                    </span>
                  </td>
                  <td style={{ padding:"12px 16px", fontSize:13, color:"#6366f1", fontWeight:700 }}>{c.today}</td>
                  <td style={{ padding:"12px 16px", fontSize:13, color:"#f59e0b", fontWeight:700 }}>{c.week}</td>
                  <td style={{ padding:"12px 16px", fontSize:13, color:"#22c55e", fontWeight:700 }}>{c.month}</td>
                  <td style={{ padding:"12px 16px", fontSize:12, color:"#64748b" }}>{fmt(s.live?.lastSeen)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <div style={{ padding:40, textAlign:"center", color:"#475569" }}>Koi data nahi</div>}
      </div>
    </div>
  );
}

function SCard({ icon, label, value, color }) {
  return (
    <div style={{ background:"#111827", borderRadius:14, padding:16, border:"1px solid #1e293b" }}>
      <div style={{ fontSize:24, marginBottom:8 }}>{icon}</div>
      <div style={{ fontSize:11, color:"#64748b" }}>{label}</div>
      <div style={{ fontSize:28, fontWeight:800, color }}>{value}</div>
    </div>
  );
}

function StudentDetail({ student, studentId, isOnline, visitCounts, fmt }) {
  const [tab, setTab] = useState("live");
  const live = student.live || {};
  const visits = student.visits || {};
  const counts = visitCounts(visits);
  const online = isOnline(student);
  const visitArr = Object.entries(visits).sort((a,b) => b[1].time - a[1].time);
  const [locationLoading, setLocationLoading] = useState(false);

  return (
    <div style={{ display:"flex", flexDirection:"column", minHeight:"100vh" }}>
      {/* Header */}
      <div style={{ padding:"1rem 1.5rem", borderBottom:"1px solid #1e293b", background:"#111827", display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        <div style={{ width:42, height:42, borderRadius:12, background:"#1e1b4b", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>🎓</div>
        <div style={{ flex:1 }}>
          <div style={{ fontWeight:700, fontSize:16 }}>{student.name||"Unknown"}</div>
          <div style={{ fontSize:12, color:"#64748b" }}>{student.deviceName||"Web Browser"}</div>
        </div>
        <div style={{ display:"flex", gap:16, textAlign:"center" }}>
          {[["Today",counts.today,"#6366f1"],["Week",counts.week,"#f59e0b"],["Month",counts.month,"#22c55e"]].map(([l,v,c])=>(
            <div key={l}><div style={{ fontSize:22, fontWeight:800, color:c }}>{v}</div><div style={{ fontSize:11, color:"#64748b" }}>{l}</div></div>
          ))}
        </div>
        <div style={{ padding:"5px 14px", borderRadius:20, background:online?"#052e16":"transparent", border:`1px solid ${online?"#166534":"#334155"}`, color:online?"#4ade80":"#64748b", fontSize:12, fontWeight:600 }}>
          {online?"● Online":"○ Offline"}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display:"flex", gap:4, padding:"0.75rem 1.5rem", borderBottom:"1px solid #1e293b", background:"#111827" }}>
        {[["live","🔴 Live"],["history","📋 History"]].map(([t,l])=>(
          <button key={t} onClick={()=>setTab(t)} style={{ padding:"7px 18px", borderRadius:8, border:"none", cursor:"pointer", background:tab===t?"linear-gradient(135deg,#6366f1,#8b5cf6)":"#0f172a", color:tab===t?"#fff":"#64748b", fontSize:13, fontWeight:600 }}>{l}</button>
        ))}
      </div>

      <div style={{ flex:1, padding:"1.5rem", overflowY:"auto" }}>
        {tab==="live" && <LiveTab live={live} online={online} studentId={studentId} fmt={fmt} />}
        {tab==="history" && <HistoryTab visitArr={visitArr} fmt={fmt} />}
      </div>
    </div>
  );
}

function LiveTab({ live, online, fmt }) {
  const [showLocation, setShowLocation] = useState(false);

  return (
    <div>
      {/* Stats */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(170px,1fr))", gap:12, marginBottom:20 }}>
        <LiveCard icon="🔋" label="Battery" value={live.battery!=null?`${live.battery}%`:"-"} sub={live.charging?"⚡ Charging":"Not charging"} color={live.battery>20?"#22c55e":"#ef4444"} />
        <LiveCard icon="💾" label="RAM" value={live.ram||"-"} sub="Total Memory" color="#f59e0b" />
        <LiveCard icon="📱" label="Storage" value={live.storageUsed||"-"} sub={live.storageTotal||""} color="#8b5cf6" />
        <LiveCard icon="🌐" label="Connection" value={live.wifi||"-"} sub="Network" color="#6366f1" />
        <LiveCard icon="📱" label="Platform" value={live.platform||"web"} sub="" color="#06b6d4" />
        <LiveCard icon="🕐" label="Last Seen" value={fmt(live.lastSeen)} sub="" color="#64748b" />
      </div>

      {/* Location */}
      <div style={{ background:"#111827", borderRadius:14, border:"1px solid #1e293b", padding:16, marginBottom:16 }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
          <span style={{ fontWeight:700, fontSize:14 }}>📍 Location</span>
          <button onClick={() => setShowLocation(!showLocation)}
            style={{ padding:"7px 14px", borderRadius:8, border:"none", cursor:"pointer", background:"#1e1b4b", color:"#818cf8", fontSize:13, fontWeight:600 }}>
            {showLocation ? "Hide" : "Show Location"}
          </button>
        </div>
        {showLocation && live.lat && live.lng ? (
          <div>
            <p style={{ fontSize:13, color:"#94a3b8", marginBottom:8 }}>{live.lat.toFixed(6)}, {live.lng.toFixed(6)}</p>
            <a href={`https://maps.google.com/?q=${live.lat},${live.lng}`} target="_blank" rel="noreferrer"
              style={{ display:"inline-block", padding:"8px 16px", borderRadius:8, background:"#1e1b4b", color:"#818cf8", fontSize:13, textDecoration:"none", fontWeight:600 }}>
              🗺️ Google Maps mein dekho
            </a>
          </div>
        ) : showLocation ? (
          <p style={{ fontSize:13, color:"#64748b" }}>Location available nahi — student ne allow nahi kiya</p>
        ) : null}
      </div>

      {/* Camera */}
      <div style={{ background:"#111827", borderRadius:14, border:"1px solid #1e293b", overflow:"hidden", marginBottom:16 }}>
        <div style={{ padding:"12px 16px", borderBottom:"1px solid #1e293b", display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background: online&&live.cameraFrame?"#ef4444":"#475569" }}></div>
          <span style={{ fontWeight:700, fontSize:14 }}>📷 Live Camera</span>
          <span style={{ fontSize:11, color:"#64748b", marginLeft:"auto" }}>Har 4 sec update</span>
        </div>
        <div style={{ padding:16 }}>
          {live.cameraFrame ? (
            <img src={live.cameraFrame} alt="Camera" style={{ width:"100%", borderRadius:8, maxHeight:360, objectFit:"contain", background:"#0f172a" }} />
          ) : (
            <div style={{ height:180, display:"flex", alignItems:"center", justifyContent:"center", color:"#475569", flexDirection:"column", gap:8, background:"#0f172a", borderRadius:8 }}>
              <div style={{ fontSize:32 }}>📷</div>
              <div style={{ fontSize:13 }}>{online ? "Student ne camera on nahi kiya" : "Student offline hai"}</div>
            </div>
          )}
        </div>
      </div>

      {/* Screen Share */}
      <div style={{ background:"#111827", borderRadius:14, border:"1px solid #1e293b", overflow:"hidden" }}>
        <div style={{ padding:"12px 16px", borderBottom:"1px solid #1e293b", display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background: online&&live.screenFrame?"#ef4444":"#475569" }}></div>
          <span style={{ fontWeight:700, fontSize:14 }}>🖥️ Screen Share</span>
          <span style={{ fontSize:11, color:"#64748b", marginLeft:"auto" }}>Har 3 sec update</span>
        </div>
        <div style={{ padding:16 }}>
          {live.screenFrame ? (
            <img src={live.screenFrame} alt="Screen" style={{ width:"100%", borderRadius:8, maxHeight:400, objectFit:"contain", background:"#0f172a" }} />
          ) : (
            <div style={{ height:180, display:"flex", alignItems:"center", justifyContent:"center", color:"#475569", flexDirection:"column", gap:8, background:"#0f172a", borderRadius:8 }}>
              <div style={{ fontSize:32 }}>🖥️</div>
              <div style={{ fontSize:13 }}>{online ? "Student ne screen share nahi ki" : "Student offline hai"}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LiveCard({ icon, label, value, sub, color }) {
  return (
    <div style={{ background:"#0f172a", borderRadius:12, border:"1px solid #1e293b", padding:14 }}>
      <div style={{ fontSize:20, marginBottom:8 }}>{icon}</div>
      <div style={{ fontSize:11, color:"#64748b", marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:16, fontWeight:700, color:color||"#f1f5f9" }}>{value}</div>
      {sub && <div style={{ fontSize:11, color:"#64748b", marginTop:4 }}>{sub}</div>}
    </div>
  );
}

function HistoryTab({ visitArr, fmt }) {
  if (!visitArr.length) return (
    <div style={{ textAlign:"center", padding:"3rem", color:"#64748b" }}>
      <div style={{ fontSize:48, marginBottom:12 }}>📋</div>
      <div>Koi visit history nahi</div>
    </div>
  );
  return (
    <div>
      <div style={{ marginBottom:16, fontSize:14, color:"#94a3b8" }}>Total {visitArr.length} visits</div>
      {visitArr.map(([id,v]) => (
        <div key={id} style={{ background:"#111827", borderRadius:12, border:"1px solid #1e293b", padding:"1rem 1.25rem", marginBottom:10 }}>
          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:10 }}>
            <div style={{ fontWeight:600, fontSize:14 }}>{fmt(v.time)}</div>
            <div style={{ fontSize:11, color:"#64748b" }}>IP: {v.ip||"-"}</div>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(120px,1fr))", gap:8 }}>
            <Chip icon="🔋" label="Battery" value={v.battery!=null?`${v.battery}%${v.charging?" ⚡":""}`:"-"} />
            <Chip icon="🌐" label="Network" value={v.wifi||"-"} />
            <Chip icon="💾" label="RAM" value={v.ram||"-"} />
            <Chip icon="📱" label="Storage" value={v.storageUsed||"-"} />
            <Chip icon="📍" label="Location" value={v.lat?`${parseFloat(v.lat).toFixed(3)},${parseFloat(v.lng).toFixed(3)}`:"-"} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Chip({ icon, label, value }) {
  return (
    <div style={{ background:"#0f172a", borderRadius:8, padding:"8px 10px" }}>
      <div style={{ fontSize:10, color:"#64748b", marginBottom:2 }}>{icon} {label}</div>
      <div style={{ fontSize:13, fontWeight:600, color:"#e2e8f0" }}>{value}</div>
    </div>
  );
}
