import { useEffect, useMemo, useState } from 'react'
import { LockKeyhole, LogOut, PartyPopper, ShieldCheck, Trophy, Users, Vote, RefreshCw, AlertCircle } from 'lucide-react'
import { isConfigured, supabase } from './supabase'

type Participant = { id: string; name: string; family: string; age_group: 'adult' | 'child'; has_voted: boolean }
type Category = { id: string; name: string; description: string; group_type: 'adult' | 'child' | 'mixed'; sort_order: number }
type Selection = Record<string, string>

const familyOrder = ['Vega', 'Frías', 'Hach', 'Piña 1', 'Ibarra', 'Piña 2']
const familyNames: Record<string,string> = {
  'Vega':'Familia Vega','Frías':'Familia Frías','Hach':'Familia Hach',
  'Piña 1':'Familia Piña · Grupo 1','Ibarra':'Familia Ibarra','Piña 2':'Familia Piña · Grupo 2'
}

export default function App() {
  const [participants, setParticipants] = useState<Participant[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selected, setSelected] = useState<Participant | null>(null)
  const [selections, setSelections] = useState<Selection>({})
  const [page, setPage] = useState<'home'|'vote'|'done'|'admin'>('home')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminSession, setAdminSession] = useState(false)
  const [adminError, setAdminError] = useState('')

  async function loadData() {
    setLoading(true)
    const [p,c] = await Promise.all([
      supabase.from('participants').select('id,name,family,age_group,has_voted').order('family').order('name'),
      supabase.from('categories').select('id,name,description,group_type,sort_order').eq('active',true).order('sort_order')
    ])
    if (p.error || c.error) setMessage(p.error?.message || c.error?.message || 'No se pudieron cargar los datos.')
    else { setParticipants((p.data || []) as Participant[]); setCategories((c.data || []) as Category[]) }
    setLoading(false)
  }

  useEffect(() => { if (isConfigured) loadData(); else setLoading(false) }, [])

  const counts = useMemo(() => ({
    voted: participants.filter(p=>p.has_voted).length,
    pending: participants.filter(p=>!p.has_voted).length
  }), [participants])

  const grouped = useMemo(() => familyOrder.map(f=>({
    key:f, title:familyNames[f], people:participants.filter(p=>p.family===f)
  })).filter(g=>g.people.length), [participants])

  function startVoting(person: Participant) {
    if (person.has_voted) return
    setSelected(person); setSelections({}); setMessage(''); setPage('vote')
  }

  async function submitVote() {
    if (!selected) return
    if (Object.keys(selections).length !== categories.length) {
      setMessage('Responde todas las categorías antes de enviar tu votación.')
      return
    }
    if (Object.values(selections).includes(selected.id)) {
      setMessage('No puedes votar por ti. Elige a otra persona.')
      return
    }
    setBusy(true); setMessage('')
    const ballot = categories.map(c=>({category_id:c.id,candidate_id:selections[c.id]}))
    const { error } = await supabase.rpc('submit_family_ballot', {
      p_participant_id:selected.id,
      p_selections:ballot
    })
    setBusy(false)
    if (error) { setMessage(error.message.includes('already') ? 'Este nombre ya registró su voto.' : error.message); await loadData(); return }
    await loadData()
    setPage('done')
  }

  async function adminLogin(e: React.FormEvent) {
    e.preventDefault(); setAdminError(''); setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({email:adminEmail,password:adminPassword})
    if (error) { setAdminError(error.message); setBusy(false); return }
    const { data, error:checkError } = await supabase.rpc('is_family_admin')
    setBusy(false)
    if (checkError || !data) { await supabase.auth.signOut(); setAdminError('Esta cuenta no está autorizada como administradora.'); return }
    setAdminSession(true); setPage('admin')
  }

  async function adminLogout() {
    await supabase.auth.signOut(); setAdminSession(false); setPage('home')
  }

  if (!isConfigured) return <main className="setup-screen"><div className="setup-card"><Pineapple/><p className="eyebrow">THE PIÑAS FAMILY AWARDS · 2026</p><h1>Falta conectar<br/>la base de datos</h1><p>Configura Supabase siguiendo el archivo <code>README.md</code> incluido en este proyecto. Después crea tu archivo <code>.env</code> con la URL y la clave pública de tu proyecto.</p></div></main>

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><Pineapple/><span>THE PIÑAS<br/><b>FAMILY AWARDS</b></span></div>
      <div className="edition">2026 <span>✦</span></div>
    </header>

    {page==='home' && <section className="hero">
      <div className="hero-glow"/>
      <p className="eyebrow">UNA FAMILIA · MUCHAS PERSONALIDADES · CERO HUMILDAD</p>
      <h1>La noche de<br/><em>las estrellas</em></h1>
      <p className="intro">Elige tu nombre, vota por tus favoritos y sé parte de una noche inolvidable.</p>
      <div className="rule-chips"><span>✦ Adultos con adultos</span><span>✦ Niños con niños</span><span>✦ Sin autovoto</span></div>
      <div className="section-heading"><div><small>PRIMER PASO</small><h2>¿Quién eres?</h2></div><span className="tiny-count">{counts.voted}/30 han votado</span></div>
      {loading ? <div className="loading">Preparando la gala…</div> : <div className="families">
        {grouped.map(group=><div className="family-card" key={group.key}>
          <div className="family-title"><h3>{group.title}</h3><span>{group.people.filter(p=>p.has_voted).length}/{group.people.length}</span></div>
          <div className="people-grid">{group.people.map(person=><button key={person.id} className={`person ${person.has_voted?'voted':''}`} disabled={person.has_voted} onClick={()=>startVoting(person)}>
            <span className="avatar">{person.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>
            <span className="person-name">{person.name}</span>
            <span className="person-status">{person.has_voted?'✓ YA VOTÓ':'SELECCIONAR'}</span>
          </button>)}</div>
        </div>)}
      </div>}
      <div className="admin-link"><button onClick={()=>{setPage('admin');setAdminError('')}}><LockKeyhole size={14}/> Acceso de administración</button></div>
    </section>}

    {page==='vote' && selected && <section className="voting-section">
      <button className="back-link" onClick={()=>setPage('home')}>← Volver a participantes</button>
      <p className="eyebrow">BOLETA OFICIAL · VOTO SECRETO</p><h1>Hola, <em>{selected.name}</em></h1>
      <p className="intro">Tu voto cuenta. Elige una persona por categoría. No puedes elegirte a ti.</p>
      <div className="voter-pill"><ShieldCheck size={16}/> Votando como {selected.name}</div>
      {categories.map((cat,i)=>{
        const candidates=participants.filter(p=>cat.group_type==='mixed'||p.age_group===cat.group_type)
        return <div className="category-card" key={cat.id}>
          <div className="category-number">{String(i+1).padStart(2,'0')}</div>
          <div className="category-info"><span>{cat.group_type==='adult'?'CATEGORÍA ADULTOS':cat.group_type==='child'?'CATEGORÍA NIÑOS':'PREMIO ESPECIAL'}</span><h3>{cat.name}</h3><p>{cat.description}</p></div>
          <select value={selections[cat.id]||''} onChange={e=>setSelections(s=>({...s,[cat.id]:e.target.value}))}>
            <option value="">Selecciona a alguien…</option>
            {candidates.filter(p=>p.id!==selected.id).map(p=><option key={p.id} value={p.id}>{p.name} · {familyNames[p.family]||p.family}</option>)}
          </select>
        </div>
      })}
      {message && <div className="notice error"><AlertCircle size={16}/>{message}</div>}
      <button className="primary-button" disabled={busy||categories.length===0} onClick={submitVote}>{busy?'Enviando voto…':'Enviar mi votación'} <span>→</span></button>
      <p className="privacy-note">Una vez enviado, tu nombre quedará bloqueado y no podrás volver a votar.</p>
    </section>}

    {page==='done' && <section className="done-screen"><div className="done-icon"><PartyPopper size={36}/></div><p className="eyebrow">VOTO REGISTRADO</p><h1>¡Gracias,<br/><em>{selected?.name}!</em></h1><p>Tu participación quedó registrada. Los resultados permanecerán en secreto hasta la ceremonia.</p><div className="gold-line"/><button className="primary-button" onClick={()=>{setSelected(null);setPage('home')}}>Volver al inicio <span>→</span></button></section>}

    {page==='admin' && <section className="admin-section">
      <button className="back-link" onClick={()=>setPage('home')}>← Volver al inicio</button>
      {!adminSession ? <form className="admin-login" onSubmit={adminLogin}>
        <div className="lock-icon"><LockKeyhole/></div><p className="eyebrow">ÁREA RESTRINGIDA</p><h1>Administración</h1>
        <label>Correo administrador<input type="email" value={adminEmail} onChange={e=>setAdminEmail(e.target.value)} required placeholder="admin@correo.com"/></label>
        <label>Contraseña<input type="password" value={adminPassword} onChange={e=>setAdminPassword(e.target.value)} required placeholder="Tu contraseña"/></label>
        {adminError&&<div className="notice error">{adminError}</div>}
        <button className="primary-button" disabled={busy}>{busy?'Ingresando…':'Entrar al panel'} <span>→</span></button>
      </form> : <div className="dashboard">
        <div className="dashboard-head"><div><p className="eyebrow">PANEL PRIVADO</p><h1>Control de votos</h1></div><button className="logout" onClick={adminLogout}><LogOut size={15}/> Salir</button></div>
        <div className="stats"><div><strong>{counts.voted}</strong><span>Ya votaron</span></div><div><strong>{counts.pending}</strong><span>Pendientes</span></div><div><strong>30</strong><span>Participantes</span></div></div>
        <div className="progress-track"><div style={{width:`${participants.length?counts.voted/participants.length*100:0}%`}}/></div>
        <div className="dashboard-actions"><h2>Participación por familia</h2><button onClick={loadData}><RefreshCw size={14}/> Actualizar</button></div>
        {grouped.map(g=><div className="admin-family" key={g.key}><h3>{g.title} <small>{g.people.filter(p=>p.has_voted).length}/{g.people.length}</small></h3>{g.people.map(p=><div className="admin-person" key={p.id}><span>{p.name}</span><span className={p.has_voted?'status-done':'status-pending'}>{p.has_voted?'✓ Voto recibido':'Pendiente'}</span></div>)}</div>)}
        <div className="secret-box"><Trophy size={18}/><span>Los resultados de las categorías siguen ocultos durante la votación.</span></div>
      </div>}
    </section>}

    <footer><span>✦</span> THE PIÑAS FAMILY AWARDS 2026 <span>✦</span><button onClick={()=>setPage('admin')}>Admin</button></footer>
  </main>
}

function Pineapple(){return <span className="pineapple" aria-hidden="true">🍍</span>}
