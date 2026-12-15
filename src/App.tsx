import { useEffect, useMemo, useState } from 'react'
import { LockKeyhole, LogOut, PartyPopper, ShieldCheck, Trophy, RefreshCw, AlertCircle, Copy, ClipboardList, ChartNoAxesCombined, Link2, Film, Play, Save } from 'lucide-react'
import { isConfigured, supabase } from './supabase'

type Participant = { id: string; name: string; family: string; age_group: 'adult' | 'child'; has_voted: boolean; photo_url?: string | null }
type Category = { id: string; name: string; description: string; group_type: 'adult' | 'child' | 'mixed'; sort_order: number }
type Selection = Record<string, string>
type AdminVote = { category_id: string; candidate_id: string; total: number }
type AdminTab = 'resumen' | 'resultados' | 'participantes' | 'compartir' | 'ceremonia'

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
  const [page, setPage] = useState<'home'|'vote'|'done'|'admin'>(() => new URLSearchParams(window.location.search).get('admin') === '1' ? 'admin' : 'home')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [adminSession, setAdminSession] = useState(() => new URLSearchParams(window.location.search).get('admin') === '1')
  const [ceremonyUrl, setCeremonyUrl] = useState('')
  const [ceremonyPublished, setCeremonyPublished] = useState(false)
  const [ceremonyMessage, setCeremonyMessage] = useState('')
  const [adminError, setAdminError] = useState('')
  const [adminVotes, setAdminVotes] = useState<AdminVote[]>([])
  const [adminTab, setAdminTab] = useState<AdminTab>('resumen')
  const [copied, setCopied] = useState(false)
  const [adminLoading, setAdminLoading] = useState(false)
  const [photoBusy, setPhotoBusy] = useState<string | null>(null)
  const [photoMessage, setPhotoMessage] = useState('')
  const [presentationIndex, setPresentationIndex] = useState(-1)
  const [presentationIndex, setPresentationIndex] = useState(-1)

  async function loadData() {
    setLoading(true)
    const [p,c] = await Promise.all([
      supabase.from('participants').select('id,name,family,age_group,has_voted,photo_url').order('family').order('name'),
      supabase.from('categories').select('id,name,description,group_type,sort_order').eq('active',true).order('sort_order')
    ])
    if (p.error || c.error) setMessage(p.error?.message || c.error?.message || 'No se pudieron cargar los datos.')
    else { setParticipants((p.data || []) as Participant[]); setCategories((c.data || []) as Category[]) }
    setLoading(false)
  }

  useEffect(() => { if (isConfigured) loadData(); else setLoading(false) }, [])
  useEffect(() => { if (adminSession) { loadAdminVotes(); loadCeremonySettings() } }, [adminSession])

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

  async function uploadParticipantPhoto(person: Participant, file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) { setPhotoMessage('El archivo debe ser una imagen.'); return }
    if (file.size > 8 * 1024 * 1024) { setPhotoMessage('La foto debe pesar menos de 8 MB.'); return }
    setPhotoBusy(person.id); setPhotoMessage('')
    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = person.id + '.' + extension
    const { error: uploadError } = await supabase.storage.from('participant-photos').upload(path, file, { upsert: true, cacheControl: '3600', contentType: file.type })
    if (uploadError) { setPhotoMessage('No se pudo subir la foto: ' + uploadError.message); setPhotoBusy(null); return }
    const { data } = supabase.storage.from('participant-photos').getPublicUrl(path)
    const { error: updateError } = await supabase.from('participants').update({ photo_url: data.publicUrl }).eq('id', person.id)
    if (updateError) setPhotoMessage('La foto se subió, pero no se pudo asociar al participante: ' + updateError.message)
    else { setParticipants(current => current.map(p => p.id === person.id ? { ...p, photo_url: data.publicUrl } : p)); setPhotoMessage('Foto actualizada para ' + person.name + '.') }
    setPhotoBusy(null)
  }
  async function loadAdminVotes() {
    setAdminLoading(true)
    const { data, error } = await supabase.rpc('get_family_award_results')
    if (error) setAdminError('No se pudieron cargar los resultados. Ejecuta la actualización SQL de ceremonia en Supabase. ' + error.message)
    else setAdminVotes((data || []) as AdminVote[])
    setAdminLoading(false)
  }

  async function loadCeremonySettings() {
    const { data, error } = await supabase.from('family_awards_ceremony').select('video_url,published').eq('id',1).maybeSingle()
    if (!error && data) { setCeremonyUrl(data.video_url || ''); setCeremonyPublished(!!data.published) }
  }

  async function saveCeremonySettings(published = ceremonyPublished) {
    setBusy(true); setCeremonyMessage('')
    const { error } = await supabase.from('family_awards_ceremony').upsert({id:1,video_url:ceremonyUrl.trim(),published,updated_at:new Date().toISOString()})
    setBusy(false)
    if (error) setCeremonyMessage('No se pudo guardar. Ejecuta la actualización SQL en Supabase. ' + error.message)
    else { setCeremonyPublished(published); setCeremonyMessage(published ? '¡El video está listo para presentarse en la ceremonia!' : 'Enlace guardado. El video sigue oculto.') }
  }

  function videoEmbedUrl(url: string) {
    try {
      const parsed = new URL(url)
      if (parsed.hostname.includes('youtu.be')) return 'https://www.youtube.com/embed/' + parsed.pathname.slice(1)
      if (parsed.hostname.includes('youtube.com')) { const id = parsed.searchParams.get('v') || parsed.pathname.split('/').filter(Boolean).pop(); return id ? 'https://www.youtube.com/embed/' + id : url }
      if (parsed.hostname.includes('vimeo.com')) return 'https://player.vimeo.com/video/' + parsed.pathname.split('/').filter(Boolean).pop()
      return url
    } catch { return '' }
  }

  async function copyVotingLink() {
    const link = window.location.origin + window.location.pathname
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2500) }
    catch { setAdminError('No se pudo copiar automáticamente. Copia el enlace de la barra del navegador.') }
  }

  function adminLogout() {
    setAdminSession(false); setAdminVotes([]); setPage('home')
    window.history.replaceState({}, '', window.location.pathname)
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
            {person.photo_url ? <img className="avatar person-photo" src={person.photo_url} alt={person.name}/> : <span className="avatar">{person.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>}
            <span className="person-name">{person.name}</span>
            <span className="person-status">{person.has_voted?'✓ YA VOTÓ':'SELECCIONAR'}</span>
          </button>)}</div>
        </div>)}
      </div>}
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
          {selections[cat.id] && (()=>{const nominee=participants.find(p=>p.id===selections[cat.id]); return nominee ? <div className="selected-nominee">{nominee.photo_url ? <img src={nominee.photo_url} alt={nominee.name}/> : <span className="avatar">{nominee.name.slice(0,1)}</span>}<span><small>NOMINADO/A</small><b>{nominee.name}</b></span></div> : null})()}
        </div>
      })}
      {message && <div className="notice error"><AlertCircle size={16}/>{message}</div>}
      <button className="primary-button" disabled={busy||categories.length===0} onClick={submitVote}>{busy?'Enviando voto…':'Enviar mi votación'} <span>→</span></button>
      <p className="privacy-note">Una vez enviado, tu nombre quedará bloqueado y no podrás volver a votar.</p>
    </section>}

    {page==='done' && <section className="done-screen"><div className="done-icon"><PartyPopper size={36}/></div><p className="eyebrow">VOTO REGISTRADO</p><h1>¡Gracias,<br/><em>{selected?.name}!</em></h1><p>Tu participación quedó registrada. Los resultados permanecerán en secreto hasta la ceremonia.</p><div className="gold-line"/><button className="primary-button" onClick={()=>{setSelected(null);setPage('home')}}>Volver al inicio <span>→</span></button></section>}

    {page==='admin' && <section className="admin-section">
      <button className="back-link" onClick={()=>setPage('home')}>← Volver al inicio</button>
      {!adminSession ? <div className="admin-login"><div className="lock-icon"><LockKeyhole/></div><p className="eyebrow">PANEL PRIVADO</p><h1>Enlace de administración no válido</h1><p>Abre tu enlace privado para entrar al panel.</p></div> : <div className="dashboard">
        <div className="dashboard-head"><div><p className="eyebrow">PANEL PRIVADO</p><h1>Centro de administración</h1></div><button className="logout" onClick={adminLogout}><LogOut size={15}/> Salir</button></div>
        <nav className="admin-menu">
          <button className={adminTab==='resumen'?'active':''} onClick={()=>setAdminTab('resumen')}><ClipboardList size={16}/> Resumen</button>
          <button className={adminTab==='resultados'?'active':''} onClick={()=>setAdminTab('resultados')}><ChartNoAxesCombined size={16}/> Resultados</button>
          <button className={adminTab==='participantes'?'active':''} onClick={()=>setAdminTab('participantes')}><PartyPopper size={16}/> Fotos</button>
          <button className={adminTab==='compartir'?'active':''} onClick={()=>setAdminTab('compartir')}><Link2 size={16}/> Compartir</button>
          <button className={adminTab==='ceremonia'?'active':''} onClick={()=>setAdminTab('ceremonia')}><Film size={16}/> Ceremonia</button>
        </nav>
        {adminTab==='resumen' && <>
          <div className="stats"><div><strong>{counts.voted}</strong><span>Ya votaron</span></div><div><strong>{counts.pending}</strong><span>Pendientes</span></div><div><strong>{participants.length}</strong><span>Participantes</span></div></div>
          <div className="progress-track"><div style={{width:`${participants.length?counts.voted/participants.length*100:0}%`}}/></div>
          <div className="dashboard-actions"><h2>Participación por familia</h2><button onClick={async()=>{await loadData();await loadAdminVotes()}}><RefreshCw size={14}/> Actualizar</button></div>
          {grouped.map(g=><div className="admin-family" key={g.key}><h3>{g.title} <small>{g.people.filter(p=>p.has_voted).length}/{g.people.length}</small></h3>{g.people.map(p=><div className="admin-person" key={p.id}><span>{p.name}</span><span className={p.has_voted?'status-done':'status-pending'}>{p.has_voted?'✓ Voto recibido':'Pendiente'}</span></div>)}</div>)}
        </>}
        {adminTab==='resultados' && <div className="admin-results">
          <div className="dashboard-actions"><h2>Resultados en tiempo real</h2><button onClick={loadAdminVotes}><RefreshCw size={14}/> Actualizar</button></div>
          <p className="privacy-note">Solo visibles desde esta cuenta administradora. Los votos individuales permanecen anónimos en este resumen.</p>
          {adminLoading ? <div className="loading">Cargando resultados…</div> : categories.map(cat=>{
            const tally=participants.map(person=>({person,total:adminVotes.find(v=>v.category_id===cat.id&&v.candidate_id===person.id)?.total||0})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total)
            const max=tally[0]?.total||0
            return <div className="admin-result-card" key={cat.id}>
              <span className="result-type">{cat.group_type==='adult'?'ADULTOS':cat.group_type==='child'?'NIÑOS':'TODOS'}</span><h3>{cat.name}</h3>
              {tally.length===0 ? <p>Aún no hay votos.</p> : tally.map((item,index)=><div className="result-row" key={item.person.id}><div className="result-label">{item.person.photo_url ? <img className="result-avatar" src={item.person.photo_url} alt={item.person.name}/> : <span className="result-avatar initials">{item.person.name.slice(0,1)}</span>}<span>{index+1}. {item.person.name}</span><b>{item.total}</b></div><div className="result-track"><span style={{width:`${max?item.total/max*100:0}%`}}/></div></div>)}
            </div>
          })}
        </div>}
        {adminTab==='participantes' && <div className="admin-results photo-manager">
          <div className="dashboard-actions"><h2>Retratos de la familia</h2><button onClick={loadData}><RefreshCw size={14}/> Actualizar</button></div>
          <p className="privacy-note">Sube una foto por persona. Se verá junto a su nombre durante la votación y en la presentación de ganadores.</p>
          {photoMessage && <div className="notice">{photoMessage}</div>}
          {grouped.map(g=><div className="admin-family" key={g.key}><h3>{g.title}</h3><div className="photo-grid">{g.people.map(person=><div className="photo-person" key={person.id}>
            {person.photo_url ? <img src={person.photo_url} alt={person.name}/> : <span className="photo-placeholder">{person.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>}
            <b>{person.name}</b>
            <label className="photo-upload">{photoBusy===person.id?'Subiendo…':person.photo_url?'Cambiar foto':'Subir foto'}<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" disabled={!!photoBusy} onChange={e=>uploadParticipantPhoto(person,e.target.files?.[0])}/></label>
          </div>)}</div></div>)}
        </div>}
        {adminTab==='compartir' && <div className="share-panel">
          <div className="lock-icon"><Link2/></div><p className="eyebrow">INVITACIÓN A VOTAR</p><h2>Comparte la boleta familiar</h2>
          <p>Envía este enlace al grupo familiar. Cada persona entra, elige su nombre y registra su voto. No necesitan cuenta de administrador.</p>
          <div className="share-url">{window.location.origin}{window.location.pathname}</div>
          <button className="primary-button" onClick={copyVotingLink}><Copy size={16}/> {copied?'¡Enlace copiado!':'Copiar enlace para compartir'}</button>
          <p className="privacy-note">Este enlace abre únicamente la votación. Tu panel se abre desde tu enlace privado de administración.</p>
        </div>}
        {adminTab==='ceremonia' && <div className="share-panel ceremony-panel">
          <div className="lock-icon"><Film/></div><p className="eyebrow">NOCHE DE NAVIDAD · 25 DIC 2026</p><h2>La presentación de los ganadores</h2>
          <p>Pega aquí el enlace del video que quieres presentar cuando terminen las votaciones. Puedes guardarlo desde ahora y revelarlo el día de Navidad.</p>
          <label className="video-url-label">ENLACE DEL VIDEO<input type="url" value={ceremonyUrl} onChange={e=>setCeremonyUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…"/></label>
          <button className="primary-button" disabled={busy||!ceremonyUrl.trim()} onClick={()=>saveCeremonySettings(false)}><Save size={16}/> Guardar video sin revelar</button>
          <div className="ceremony-status"><span>{ceremonyPublished?'VIDEO LISTO PARA PRESENTAR':'VIDEO GUARDADO EN PRIVADO'}</span><p>{ceremonyPublished?'El video está habilitado en el panel para la ceremonia.':'La familia no verá el video desde el enlace de votación.'}</p></div>
          <button className="primary-button" disabled={busy||!ceremonyUrl.trim()} onClick={()=>saveCeremonySettings(true)}><Play size={16}/> {ceremonyPublished?'Actualizar presentación':'Presentar video'}</button>
          {ceremonyPublished && videoEmbedUrl(ceremonyUrl) && <div className="ceremony-video"><iframe src={videoEmbedUrl(ceremonyUrl)} title="Video de la ceremonia" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/></div>}
          {ceremonyMessage&&<div className="notice">{ceremonyMessage}</div>}
          <div className="winner-presentation">
            <p className="eyebrow">REVELACIÓN DE GANADORES</p><h3>Y los premios son para…</h3>
            {presentationIndex < 0 ? <p>Inicia la animación para revelar una categoría a la vez, con el retrato de cada ganador.</p> : (()=>{
              const cat = categories[presentationIndex]
              const winner = cat ? participants.map(person=>({person,total:adminVotes.find(v=>v.category_id===cat.id&&v.candidate_id===person.id)?.total||0})).sort((x,y)=>y.total-x.total)[0] : null
              return cat && winner && winner.total > 0 ? <div className="winner-reveal" key={cat.id}>
                <span className="winner-category">{cat.name}</span>
                {winner.person.photo_url ? <img src={winner.person.photo_url} alt={winner.person.name}/> : <span className="winner-placeholder">{winner.person.name.slice(0,1)}</span>}
                <h2>{winner.person.name}</h2><p>{winner.total} {winner.total===1?'voto':'votos'}</p>
              </div> : <div className="winner-reveal"><span className="winner-category">{cat?.name || 'Fin de la gala'}</span><h2>{cat?'Sin votos todavía':'¡Gracias por celebrar!'}</h2></div>
            })()}
            <div className="winner-controls"><button className="primary-button" onClick={()=>setPresentationIndex(presentationIndex<0?0:presentationIndex>=categories.length-1?-1:presentationIndex+1)}>{presentationIndex<0?'Iniciar animación':presentationIndex>=categories.length-1?'Reiniciar presentación':'Siguiente premio'} <span>→</span></button></div>
          </div>
        </div>}
        {adminError&&<div className="notice error"><AlertCircle size={16}/>{adminError}</div>}
      </div>}
    </section>}

    <footer><span>✦</span> THE PIÑAS FAMILY AWARDS 2026 <span>✦</span></footer>
  </main>
}

function Pineapple(){return <span className="pineapple" aria-hidden="true">🍍</span>}
