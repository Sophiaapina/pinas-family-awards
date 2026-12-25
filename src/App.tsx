import { useEffect, useMemo, useRef, useState } from 'react'
import { LockKeyhole, LogOut, PartyPopper, ShieldCheck, Trophy, RefreshCw, AlertCircle, Copy, ClipboardList, ChartNoAxesCombined, Link2, Film, Play, Save, Trash2, Printer, Award, Download } from 'lucide-react'
import { isConfigured, supabase } from './supabase'

type Participant = { id: string; name: string; family: string; age_group: 'adult' | 'child'; has_voted: boolean; can_vote?: boolean; photo_url?: string | null; selfie_photo_url?: string | null; favorite_family_photo_url?: string | null }
type Category = { id: string; name: string; description: string; group_type: 'adult' | 'child' | 'mixed'; sort_order: number; is_manual?: boolean; manual_winner_id?: string | null; manual_photo_url?: string | null }
type FamilyMemoryPhoto = { id: string; participant_id: string; storage_path: string; name: string; url: string; mediaType: 'image' | 'video' }
type Selection = Record<string, string>
type AdminVote = { category_id: string; candidate_id: string; total: number }
type AdminTab = 'resumen' | 'resultados' | 'distinciones' | 'participantes' | 'premios' | 'compartir' | 'ceremonia'
type Distinction = { id: string; title: string; description: string; metricLabel: string; winnerIds: string[]; score: number }
type CertificateRecord = { id: string; kind: 'Premio principal' | 'Mención honorífica' | 'Mención extraordinaria'; title: string; description: string; person: Participant }

const familyOrder = ['Vega', 'Frías', 'Hach', 'Piña 1', 'Ibarra', 'Piña 2', 'Piña 3', 'Extras']
const familyNames: Record<string,string> = {
  'Vega':'Familia Vega','Frías':'Familia Frías','Hach':'Familia Hach',
  'Piña 1':'Familia Piña · Grupo 1','Ibarra':'Familia Ibarra','Piña 2':'Familia Piña · Grupo 2',
  'Piña 3':'Familia Piña · Grupo 3','Extras':'Familia Extras'
}

function shuffleFamilyPhotos(photos: FamilyMemoryPhoto[]) {
  const byParticipant = new Map<string, FamilyMemoryPhoto[]>()
  photos.forEach(photo => {
    const group = byParticipant.get(photo.participant_id) || []
    group.push(photo)
    byParticipant.set(photo.participant_id, group)
  })
  const shuffle = <T,>(items: T[]) => {
    const result = [...items]
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[result[i], result[j]] = [result[j], result[i]]
    }
    return result
  }
  const groups = shuffle([...byParticipant.values()].map(shuffle))
  const mixed: FamilyMemoryPhoto[] = []
  const maxPhotos = Math.max(0, ...groups.map(group => group.length))
  for (let round = 0; round < maxPhotos; round++) {
    shuffle(groups).forEach(group => { if (group[round]) mixed.push(group[round]) })
  }
  return mixed
}

export default function App() {
  const [participants, setParticipants] = useState<Participant[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [selected, setSelected] = useState<Participant | null>(null)
  const [selections, setSelections] = useState<Selection>({})
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0)
  const [votingIntroGroup, setVotingIntroGroup] = useState<'adult'|'child'|'mixed'|null>('adult')
  const [page, setPage] = useState<'invitation'|'home'|'memories'|'vote'|'done'|'admin'>(() => new URLSearchParams(window.location.search).get('admin') === '1' ? 'admin' : 'invitation')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [adminSession, setAdminSession] = useState(false)
  const [adminLoginEmail, setAdminLoginEmail] = useState('')
  const [adminLoginPassword, setAdminLoginPassword] = useState('')
  const [adminLoginBusy, setAdminLoginBusy] = useState(false)
  const [ceremonyUrl, setCeremonyUrl] = useState('')
  const [ceremonyPublished, setCeremonyPublished] = useState(false)
  const [ceremonyMessage, setCeremonyMessage] = useState('')
  const [adminError, setAdminError] = useState('')
  const [adminVotes, setAdminVotes] = useState<AdminVote[]>([])
  const [adminTab, setAdminTab] = useState<AdminTab>('resumen')
  const [nameDrafts, setNameDrafts] = useState<Record<string,string>>({})
  const [nameSaveBusy, setNameSaveBusy] = useState<string | null>(null)
  const [certificateBusy, setCertificateBusy] = useState(false)
  const [certificateMessage, setCertificateMessage] = useState('')
  const [revealedDistinctionIndex, setRevealedDistinctionIndex] = useState(-1)
  const [manualAwardName, setManualAwardName] = useState('')
  const [manualAwardDescription, setManualAwardDescription] = useState('')
  const [manualAwardWinnerId, setManualAwardWinnerId] = useState('')
  const [manualAwardPhoto, setManualAwardPhoto] = useState<File | null>(null)
  const [manualAwardBusy, setManualAwardBusy] = useState(false)
  const [manualAwardMessage, setManualAwardMessage] = useState('')
  const [copied, setCopied] = useState(false)
  const [albumCopied, setAlbumCopied] = useState(false)
  const [albumMusicOn, setAlbumMusicOn] = useState(false)
  const [albumLightbox, setAlbumLightbox] = useState<FamilyMemoryPhoto | null>(null)
  const [albumUploaderId, setAlbumUploaderId] = useState('')
  const [albumUploadBusy, setAlbumUploadBusy] = useState(false)
  const [albumUploadMessage, setAlbumUploadMessage] = useState('')
  const albumAudioRef = useRef<AudioContext | null>(null)
  const albumMusicTimerRef = useRef<number | null>(null)
  const isAlbumPage = new URLSearchParams(window.location.search).get('album') === '1'
  const [adminLoading, setAdminLoading] = useState(false)
  const [photoBusy, setPhotoBusy] = useState<string | null>(null)
  const [memoryUploadBusy, setMemoryUploadBusy] = useState<string | null>(null)
  const [memoryDeleteBusy, setMemoryDeleteBusy] = useState<string | null>(null)
  const [photoMessage, setPhotoMessage] = useState('')
  const [selfieFile, setSelfieFile] = useState<File | null>(null)
  const [familyPhotoFiles, setFamilyPhotoFiles] = useState<File[]>([])
  const [selfiePreview, setSelfiePreview] = useState('')
  const [familyPhotoPreviews, setFamilyPhotoPreviews] = useState<string[]>([])
  const [familyMemoryPhotos, setFamilyMemoryPhotos] = useState<FamilyMemoryPhoto[]>([])
  const [flippedMemoryIds, setFlippedMemoryIds] = useState<string[]>([])
  const [uploadingMemories, setUploadingMemories] = useState(false)
  const [presentationIndex, setPresentationIndex] = useState(-1)
  const [envelopeOpen, setEnvelopeOpen] = useState(false)
  const [nomineesShown, setNomineesShown] = useState(false)
  const [categoryQuestionShown, setCategoryQuestionShown] = useState(false)
  const [autoPlayCeremony, setAutoPlayCeremony] = useState(false)
  const [ceremonyFullscreen, setCeremonyFullscreen] = useState(false)
  const [winnerPhotoFlipped, setWinnerPhotoFlipped] = useState(false)
  const [countdownNow, setCountdownNow] = useState(Date.now())
  useEffect(() => { const timer = window.setInterval(() => setCountdownNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const countdownMs = Math.max(0, new Date(2026, 11, 25).getTime() - countdownNow)
  const countdownDays = Math.floor(countdownMs / 86400000)
  const countdownHours = Math.floor((countdownMs % 86400000) / 3600000)
  const countdownMinutes = Math.floor((countdownMs % 3600000) / 60000)
  const countdownSeconds = Math.floor((countdownMs % 60000) / 1000)

  async function loadData() {
    setLoading(true)
    const [p,c] = await Promise.all([
      supabase.from('participants').select('id,name,family,age_group,has_voted,can_vote,photo_url,selfie_photo_url,favorite_family_photo_url').order('family').order('name'),
      supabase.from('categories').select('id,name,description,group_type,sort_order,is_manual,manual_winner_id,manual_photo_url').eq('active',true).order('sort_order')
    ])
    if (p.error || c.error) setMessage(p.error?.message || c.error?.message || 'No se pudieron cargar los datos.')
    else {
      const people = (p.data || []) as Participant[]
      setParticipants(people); setNameDrafts(Object.fromEntries(people.map(person=>[person.id,person.name]))); setCategories((c.data || []) as Category[])
      const { data: memoryRows } = await supabase.from('family_memory_photos').select('id,participant_id,storage_path')
      const signedPhotos = await Promise.all((memoryRows || []).map(async (photo: {id:string;participant_id:string;storage_path:string}) => {
        const { data } = await supabase.storage.from('family-memories').createSignedUrl(photo.storage_path, 60 * 60 * 6)
        const owner = people.find(person => person.id === photo.participant_id)
        return data?.signedUrl ? { ...photo, name: owner?.name || 'Participante', url: data.signedUrl, mediaType: /\\.(mp4|mov|webm|m4v)$/i.test(photo.storage_path) ? 'video' as const : 'image' as const } : null
      }))
      setFamilyMemoryPhotos(shuffleFamilyPhotos(signedPhotos.filter((photo): photo is FamilyMemoryPhoto => !!photo)))
    }
    setLoading(false)
  }

  useEffect(() => { if (isConfigured) loadData(); else setLoading(false) }, [])

  async function refreshFamilyMemoryPhotos() {
    if (!participants.length) return
    const { data: rows, error } = await supabase.from('family_memory_photos').select('id,participant_id,storage_path')
    if (error || !rows) return
    const signed = await Promise.all(rows.map(async (photo: {id:string;participant_id:string;storage_path:string}) => {
      const { data } = await supabase.storage.from('family-memories').createSignedUrl(photo.storage_path, 60 * 60 * 6)
      const owner = participants.find(person => person.id === photo.participant_id)
      return data?.signedUrl ? { ...photo, name: owner?.name || 'Participante', url: data.signedUrl } : null
    }))
    const available = signed.filter((photo): photo is FamilyMemoryPhoto => !!photo)
    setFamilyMemoryPhotos(current => {
      const byId = new Map(available.map(photo => [photo.id, photo]))
      const refreshed = current.filter(photo => byId.has(photo.id)).map(photo => byId.get(photo.id)!)
      const known = new Set(refreshed.map(photo => photo.id))
      const added = shuffleFamilyPhotos(available.filter(photo => !known.has(photo.id)))
      return [...refreshed, ...added]
    })
  }

  // Mantiene sincronizados el álbum y la ceremonia si la familia agrega fotos después.
  useEffect(() => {
    if (!isConfigured || !participants.length) return
    const refresh = () => { void refreshFamilyMemoryPhotos() }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [participants])
  useEffect(() => {
    if (page !== 'admin' || new URLSearchParams(window.location.search).get('admin') !== '1') return
    let alive = true
    const verifySession = async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return
      const { data: allowed, error } = await supabase.rpc('is_family_admin')
      if (alive && !error && allowed === true) setAdminSession(true)
      else if (alive) { await supabase.auth.signOut(); setAdminError('La cuenta no tiene permisos de administración.') }
    }
    void verifySession()
    return () => { alive = false }
  }, [page])

  async function adminLogin() {
    setAdminLoginBusy(true); setAdminError('')
    const { error } = await supabase.auth.signInWithPassword({email:adminLoginEmail.trim(),password:adminLoginPassword})
    if (error) { setAdminError('No se pudo iniciar sesión: '+error.message); setAdminLoginBusy(false); return }
    const { data: allowed, error: permissionError } = await supabase.rpc('is_family_admin')
    if (permissionError || allowed !== true) {
      await supabase.auth.signOut()
      setAdminError('Esta cuenta no está autorizada. Agrega su UUID a family_award_admins en Supabase.')
      setAdminLoginBusy(false); return
    }
    setAdminSession(true); setAdminLoginPassword(''); setAdminLoginBusy(false)
  }

  useEffect(() => { if (adminSession) { loadAdminVotes(); loadCeremonySettings() } }, [adminSession])
  useEffect(() => {
    if(!adminSession)return
    const timer=window.setInterval(()=>{void loadAdminVotes()},15000)
    return ()=>window.clearInterval(timer)
  },[adminSession])
  useEffect(() => {
    if (!autoPlayCeremony) return
    const timer = window.setInterval(() => {
      setEnvelopeOpen(false)
      setPresentationIndex(current => {
        if (current > categories.length) { setAutoPlayCeremony(false); stopCeremonyMusic(); return current }
        return current + 1
      })
      window.setTimeout(() => { setEnvelopeOpen(true); playCeremonySound('reveal') }, 2100)
    }, 7600)
    return () => window.clearInterval(timer)
  }, [autoPlayCeremony, categories.length])

  const counts = useMemo(() => ({
    voted: participants.filter(p=>p.can_vote !== false && p.has_voted).length,
    pending: participants.filter(p=>p.can_vote !== false && !p.has_voted).length
  }), [participants])
  const eligibleVoters = participants.filter(p => p.can_vote !== false)
  const voterPercentage = eligibleVoters.length ? Math.round((counts.voted / eligibleVoters.length) * 100) : 0
  const votingClosed = eligibleVoters.length > 0 && counts.voted >= eligibleVoters.length

  useEffect(() => {
    if (!isConfigured) return
    const refreshVotes = async () => {
      const { data, error } = await supabase.from('participants').select('id,has_voted')
      if (error || !data) return
      const votedById = new Map(data.map(person => [person.id, person.has_voted]))
      setParticipants(current => current.map(person => votedById.has(person.id) ? { ...person, has_voted: !!votedById.get(person.id) } : person))
    }
    const timer = window.setInterval(refreshVotes, 30000)
    return () => window.clearInterval(timer)
  }, [])

  const ceremonyWinners = useMemo(() => {
    const result: Record<string, { person: Participant; total: number; coWinners?: Participant[] } | null> = {}
    const ordered = [...categories].filter(category => !category.is_manual).sort((a, b) => a.sort_order - b.sort_order)
    categories.filter(category => category.is_manual).forEach(category => {
      const person = participants.find(item => item.id === category.manual_winner_id)
      result[category.id] = person ? { person: { ...person, photo_url: category.manual_photo_url || person.photo_url }, total: 0 } : null
    })
    const voteTotal = (categoryId: string, participantId: string) =>
      adminVotes.find(vote => vote.category_id === categoryId && vote.candidate_id === participantId)?.total || 0

    // Adultos: cada categoría se entrega al primer lugar; si hay empate, ganan todos.
    ordered.filter(category => category.group_type === 'adult').forEach(category => {
      const ranked = participants.filter(person => person.age_group === 'adult').map(person => ({
        person, total: voteTotal(category.id, person.id)
      })).filter(item => item.total > 0).sort((a,b) => b.total-a.total)
      if (!ranked.length) { result[category.id] = null; return }
      const top = ranked.filter(item => item.total === ranked[0].total)
      result[category.id] = { person: top[0].person, total: top[0].total, coWinners: top.map(item=>item.person) }
    })

    // Niños: asignación global para que los cinco reciban un premio distinto.
    // Si hay menos votos en alguna categoría, se conserva la asignación para no dejar a ningún niño fuera.
    const childCategories = ordered.filter(category => category.group_type === 'child')
    const children = participants.filter(person => person.age_group === 'child')
    if (childCategories.length && children.length) {
      const rows = childCategories.length, realColumns = children.length
      const columns = Math.max(rows, realColumns)
      const weights = childCategories.map(category => Array.from({length:columns},(_,index)=>
        index < realColumns ? voteTotal(category.id, children[index].id) : 0
      ))
      const u=Array(rows+1).fill(0), v=Array(columns+1).fill(0), p=Array(columns+1).fill(0), way=Array(columns+1).fill(0)
      for(let i=1;i<=rows;i++){
        p[0]=i; let j0=0
        const minv=Array(columns+1).fill(Number.POSITIVE_INFINITY), used=Array(columns+1).fill(false)
        do{
          used[j0]=true; const i0=p[j0]; let delta=Number.POSITIVE_INFINITY, j1=0
          for(let j=1;j<=columns;j++) if(!used[j]){
            const cur=-(weights[i0-1][j-1]||0)-u[i0]-v[j]
            if(cur<minv[j]){minv[j]=cur;way[j]=j0}
            if(minv[j]<delta){delta=minv[j];j1=j}
          }
          for(let j=0;j<=columns;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta}else minv[j]-=delta}
          j0=j1
        }while(p[j0]!==0)
        do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0!==0)
      }
      const assigned=Array(rows).fill(-1)
      for(let j=1;j<=columns;j++)if(p[j]>0)assigned[p[j]-1]=j-1
      childCategories.forEach((category,index)=>{
        const personIndex=assigned[index]
        const person=personIndex>=0&&personIndex<realColumns?children[personIndex]:null
        if(!person){result[category.id]=null;return}
        const total=voteTotal(category.id,person.id)
        const tiedChildren=total>0?children.filter(candidate=>voteTotal(category.id,candidate.id)===total):[person]
        result[category.id]={person,total,coWinners:tiedChildren}
      })
    }

    // Menciones honoríficas: primer lugar por categoría; los empates son co-ganadores.
    ordered.filter(category => category.group_type === 'mixed').forEach(category => {
      const ranked = participants.map(person => ({person,total:voteTotal(category.id,person.id)}))
        .filter(item=>item.total>0).sort((a,b)=>b.total-a.total)
      if(!ranked.length){result[category.id]=null;return}
      const top=ranked.filter(item=>item.total===ranked[0].total)
      result[category.id]={person:top[0].person,total:top[0].total,coWinners:top.map(item=>item.person)}
    })
    return result
  }, [categories, participants, adminVotes])

  // Tres nominados por categoría: se conserva al ganador real y se mezcla el orden
  // para que la pantalla no revele quién obtuvo más votos.
  const ceremonyNominees = useMemo(() => {
    const result: Record<string, Participant[]> = {}
    const voteTotal = (categoryId: string, participantId: string) =>
      adminVotes.find(vote => vote.category_id === categoryId && vote.candidate_id === participantId)?.total || 0
    categories.forEach(category => {
      const winner = ceremonyWinners[category.id]
      if (category.is_manual) {
        result[category.id] = winner ? (winner.coWinners || [winner.person]) : []
        return
      }
      const eligible = category.group_type === 'adult'
        ? participants.filter(person => person.age_group === 'adult')
        : category.group_type === 'child'
          ? participants.filter(person => person.age_group === 'child')
          : participants
      const ranked = eligible.map(person => ({ person, total: voteTotal(category.id, person.id) }))
        .filter(item => item.total > 0)
        .sort((a, b) => b.total - a.total)
      const selected = [...(winner?.coWinners || (winner ? [winner.person] : []))]
      for (const item of ranked) {
        if (selected.length >= 3) break
        if (!selected.some(person => person.id === item.person.id)) selected.push(item.person)
      }
      const hash = (value: string) => {
        let h = 2166136261
        for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619)
        return h >>> 0
      }
      result[category.id] = selected.sort((a, b) => hash(category.id + b.id) - hash(category.id + a.id))
    })
    return result
  }, [categories, participants, adminVotes, ceremonyWinners])

  const extraordinaryDistinctions = useMemo<Distinction[]>(() => {
    const principal = categories.filter(category => !category.is_manual && (category.group_type === 'adult' || category.group_type === 'child'))
    const voteTotal = (categoryId: string, participantId: string) =>
      adminVotes.find(vote => vote.category_id === categoryId && vote.candidate_id === participantId)?.total || 0

    const stats = participants.map(person => {
      const sameGroup = participants.filter(candidate => candidate.age_group === person.age_group)
      const entries = principal.filter(category => category.group_type === person.age_group).map(category => ({
        categoryId: category.id,
        total: voteTotal(category.id, person.id)
      }))
      const mentioned = entries.filter(entry => entry.total > 0)
      const rankedEntries = mentioned.map(entry => {
        const values = sameGroup.map(candidate => voteTotal(entry.categoryId, candidate.id))
        const rank = 1 + values.filter(value => value > entry.total).length
        const positiveValues = values.filter(value => value > 0)
        const isLast = positiveValues.length > 0 && entry.total === Math.min(...positiveValues)
        return { ...entry, rank, isLast }
      })
      const ranks = rankedEntries.map(entry => entry.rank)
      const totalVotes = entries.reduce((sum, entry) => sum + entry.total, 0)
      const peakVotes = Math.max(0, ...entries.map(entry => entry.total))
      const otherVotes = mentioned.filter(entry => entry.total < peakVotes).map(entry => entry.total)
      const surpriseScore = mentioned.length >= 2 && otherVotes.length
        ? peakVotes - otherVotes.reduce((sum, value) => sum + value, 0) / otherVotes.length
        : 0
      return {
        person, totalVotes, categoryCount: mentioned.length,
        firstPlaces: ranks.filter(rank => rank === 1).length,
        secondPlaces: ranks.filter(rank => rank === 2).length,
        topThree: ranks.filter(rank => rank <= 3).length,
        singleVoteCategories: mentioned.filter(entry => entry.total === 1).length,
        lastPlaces: rankedEntries.filter(entry => entry.isLast).length,
        surpriseScore
      }
    })

    // Se calcula por separado para adultos y niños: tienen distinta cantidad de categorías.
    const maxWinners = (metric: (item: typeof stats[number]) => number, eligible = stats) => {
      const selected: string[] = []
      let overallScore = 0
      for (const ageGroup of ['adult', 'child'] as const) {
        const group = eligible.filter(item => item.person.age_group === ageGroup)
        if (!group.length) continue
        const score = Math.max(0, ...group.map(metric))
        if (score <= 0) continue
        overallScore = Math.max(overallScore, score)
        selected.push(...group.filter(item => metric(item) === score).map(item => item.person.id))
      }
      return { ids: selected, score: overallScore }
    }
    const minPositiveWinners = (eligible: typeof stats) => {
      const selected: string[] = []
      let overallScore = 0
      for (const ageGroup of ['adult', 'child'] as const) {
        const group = eligible.filter(item => item.person.age_group === ageGroup && item.totalVotes > 0)
        if (!group.length) continue
        const score = Math.min(...group.map(item => item.totalVotes))
        overallScore = overallScore === 0 ? score : Math.min(overallScore, score)
        selected.push(...group.filter(item => item.totalVotes === score).map(item => item.person.id))
      }
      return { ids: selected, score: overallScore }
    }
    const result = (id: string, title: string, description: string, metricLabel: string, selected: { ids: string[]; score: number }): Distinction => ({
      id, title, description, metricLabel, winnerIds: selected.ids, score: selected.score
    })

    const mentionedPeople = stats.filter(item => item.totalVotes > 0)
    const adultMentioned = mentionedPeople.filter(item => item.person.age_group === 'adult')
    const noMainWins = adultMentioned.filter(item => item.firstPlaces === 0)
    const oneCategoryOnly = adultMentioned.filter(item => item.categoryCount === 1)
    const leastCategories = adultMentioned.length
      ? adultMentioned.filter(item => item.categoryCount === Math.min(...adultMentioned.map(person => person.categoryCount)))
      : []
    const noPodium = adultMentioned.filter(item => item.firstPlaces === 0 && item.secondPlaces === 0)
    const singleMentionFallback = oneCategoryOnly.length ? oneCategoryOnly : leastCategories

    return [
      result('mas-mencionado', 'El Más Mencionado',
        'Quien acumuló más votos sumando todos los premios principales.',
        'Votos totales', maxWinners(item => item.totalVotes, mentionedPeople)),
      result('favorito', 'El Favorito de la Familia',
        'Quien obtuvo más primeros lugares en las categorías principales.',
        'Primeros lugares', maxWinners(item => item.firstPlaces, mentionedPeople)),
      result('casi-casi', 'El Casi Casi',
        'Quien acumuló más segundos lugares en las categorías principales.',
        'Segundos lugares', maxWinners(item => item.secondPlaces, mentionedPeople)),
      result('gran-sorpresa', 'La Gran Sorpresa',
        'Quien tuvo una votación especialmente alta en una categoría comparada con sus demás menciones.',
        'Diferencia entre su mejor categoría y las demás', maxWinners(item => item.surpriseScore, mentionedPeople)),
      result('todoterreno', 'El Todoterreno',
        'Quien apareció entre los tres primeros lugares en más categorías.',
        'Apariciones en top 3', maxWinners(item => item.topThree, mentionedPeople)),
      result('fantasma', 'El Fantasma de las Votaciones',
        'Quien recibió menos votos en total, contando únicamente a quienes recibieron al menos uno.',
        'Menos votos totales (solo adultos)', minPositiveWinners(adultMentioned)),
      result('cero-a-la-izquierda', 'El Cero a la Izquierda',
        'Quien recibió votos, pero no obtuvo ningún primer lugar en las categorías principales.',
        'Más votos entre adultos sin primeros lugares', maxWinners(item => item.totalVotes, noMainWins)),
      result('una-sola-mencion', 'El De Una Sola Mención',
        'Quien apareció en menos categorías; si alguien tuvo exactamente una mención, se reconoce a esa persona.',
        'Votos recibidos entre quienes tuvieron menos categorías con menciones', maxWinners(item => item.totalVotes, singleMentionFallback)),
      result('ultimo-pero-nunca-menos', 'El Último Pero Nunca Menos',
        'Quien quedó en el último lugar entre las personas que sí recibieron votos en más categorías.',
        'Últimos lugares (solo adultos)', maxWinners(item => item.lastPlaces, adultMentioned)),
      result('voto-perdido', 'El Voto Perdido',
        'Quien acumuló más menciones de exactamente un voto, sin quedar en primero o segundo lugar.',
        'Categorías con exactamente un voto y sin podios (solo adultos)', maxWinners(item => item.singleVoteCategories, noPodium))
    ]
  }, [categories, participants, adminVotes])

  const resolvedDistinctions = useMemo(() => extraordinaryDistinctions.map(item => ({
    ...item,
    winners: item.winnerIds.map(id => participants.find(person => person.id === id)).filter((person): person is Participant => !!person)
  })), [extraordinaryDistinctions, participants])

  const certificateRecords = useMemo<CertificateRecord[]>(() => {
    const records: CertificateRecord[] = []
    categories.filter(category => !category.is_manual && (category.group_type === 'adult' || category.group_type === 'child')).forEach(category => {
      const winner = ceremonyWinners[category.id]
      if (winner) (winner.coWinners || [winner.person]).forEach(person => records.push({ id:'principal-'+category.id+'-'+person.id, kind:'Premio principal', title:category.name, description:category.description, person }))
    })
    categories.filter(category => !category.is_manual && category.group_type === 'mixed').forEach(category => {
      const winner = ceremonyWinners[category.id]
      if (winner) (winner.coWinners || [winner.person]).forEach(person => records.push({ id:'honorifica-'+category.id+'-'+person.id, kind:'Mención honorífica', title:category.name, description:category.description, person }))
    })
    categories.filter(category => category.is_manual).forEach(category => {
      const winner = ceremonyWinners[category.id]
      if (winner) records.push({ id:'manual-'+category.id, kind:'Mención extraordinaria', title:category.name, description:category.description || 'Reconocimiento especial asignado por la administración.', person:winner.person })
    })
    resolvedDistinctions.forEach(item => item.winners.forEach(person => records.push({
      id:'extraordinaria-'+item.id+'-'+person.id, kind:'Mención extraordinaria', title:item.title, description:item.description, person
    })))
    return records
  }, [categories, ceremonyWinners, resolvedDistinctions])



  const ceremonyFlow = useMemo(() => {
    const ordered = [...categories].sort((a,b)=>a.sort_order-b.sort_order)
    const adults = ordered.filter(c=>c.group_type==='adult')
    const children = ordered.filter(c=>c.group_type==='child')
    const specials = ordered.filter(c=>c.group_type==='mixed')
    const midpoint = Math.ceil(adults.length/2)
    const flow: ({type:'section';title:string;subtitle:string;icon:string}|{type:'category';category:Category}|{type:'memory'}|{type:'distinctions'})[] = []
    let awardCount = 0
    const addCategory = (category:Category) => {
      flow.push({type:'category',category})
      awardCount++
      if (awardCount % 4 === 0 && familyMemoryPhotos.length) flow.push({type:'memory'})
    }
    const section=(title:string,subtitle:string,icon:string)=>flow.push({type:'section',title,subtitle,icon})
    section('Premios de adultos','Las grandes personalidades de la familia · Primera parte','🥂')
    adults.slice(0,midpoint).forEach(addCategory)
    section('¡Ahora brillan los niños!','Una pausa para celebrar a las estrellas más pequeñas','⭐')
    children.forEach(addCategory)
    section('Regresamos con los adultos','La gala continúa · Segunda parte','🏆')
    adults.slice(midpoint).forEach(addCategory)
    section('Premios especiales','Reconocimientos únicos para toda la familia','✨')
    specials.forEach(addCategory)
    flow.push({type:'distinctions'})
    return flow
  },[categories,familyMemoryPhotos.length])
  const ceremonyFinalIndex = 2 + ceremonyFlow.length

  useEffect(() => {
    if (!ceremonyFullscreen || !envelopeOpen || presentationIndex < 2) return
    const flowItem = ceremonyFlow[presentationIndex - 2]
    const category = flowItem?.type === 'category' ? flowItem.category : null
    const winner = category ? ceremonyWinners[category.id] : null
    if (!winner?.person.selfie_photo_url || !winner.person.photo_url) return
    setWinnerPhotoFlipped(false)
    const timer = window.setTimeout(() => { setWinnerPhotoFlipped(true); playCeremonySound('chime') }, 3000)
    return () => window.clearTimeout(timer)
  }, [ceremonyFullscreen, envelopeOpen, presentationIndex, ceremonyFlow, ceremonyWinners])

  const grouped = useMemo(() => familyOrder.map(f=>({
    key:f, title:familyNames[f], people:participants.filter(p=>p.family===f)
  })).filter(g=>g.people.length), [participants])

  async function createManualAward() {
    const name = manualAwardName.trim()
    if (!name || !manualAwardWinnerId || !manualAwardPhoto) { setManualAwardMessage('Escribe el premio, elige al ganador y selecciona su foto.'); return }
    if (!manualAwardPhoto.type.startsWith('image/') || manualAwardPhoto.size > 8 * 1024 * 1024) { setManualAwardMessage('La foto debe ser una imagen de máximo 8 MB.'); return }
    setManualAwardBusy(true); setManualAwardMessage('Subiendo foto y guardando premio…')
    const ext = manualAwardPhoto.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = 'manual-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext
    const { error: uploadError } = await supabase.storage.from('manual-award-photos').upload(path, manualAwardPhoto, { upsert: false, contentType: manualAwardPhoto.type, cacheControl: '3600' })
    if (uploadError) { setManualAwardMessage('No se pudo subir la foto: ' + uploadError.message); setManualAwardBusy(false); return }
    const { data: photoData } = supabase.storage.from('manual-award-photos').getPublicUrl(path)
    const sortOrder = Math.max(0, ...categories.map(category => category.sort_order)) + 1
    const { error } = await supabase.from('categories').insert({ name, description: manualAwardDescription.trim(), group_type: 'mixed', sort_order: sortOrder, active: true, is_manual: true, manual_winner_id: manualAwardWinnerId, manual_photo_url: photoData.publicUrl })
    if (error) { await supabase.storage.from('manual-award-photos').remove([path]); setManualAwardMessage('No se pudo guardar el premio: ' + error.message) }
    else { setManualAwardName(''); setManualAwardDescription(''); setManualAwardWinnerId(''); setManualAwardPhoto(null); setManualAwardMessage('Premio manual agregado. Ya aparecerá en resultados y en la ceremonia.'); await loadData() }
    setManualAwardBusy(false)
  }

  async function deleteManualAward(category: Category) {
    if (!category.is_manual || !window.confirm('¿Eliminar el premio manual "' + category.name + '"?')) return
    const { error } = await supabase.from('categories').delete().eq('id', category.id).eq('is_manual', true)
    if (error) { setManualAwardMessage('No se pudo eliminar: ' + error.message); return }
    if (category.manual_photo_url) { const marker = '/manual-award-photos/'; const at = category.manual_photo_url.indexOf(marker); if (at >= 0) await supabase.storage.from('manual-award-photos').remove([decodeURIComponent(category.manual_photo_url.slice(at + marker.length).split('?')[0])]) }
    setManualAwardMessage('Premio eliminado.'); await loadData()
  }

  function startVoting(person: Participant) {
    if (person.can_vote === false || person.has_voted) return
    let saved: Selection = {}
    try { saved = JSON.parse(localStorage.getItem('pinas-awards-draft-' + person.id) || '{}') as Selection } catch { saved = {} }
    setSelected(person); setSelections(saved); setCurrentCategoryIndex(0); setVotingIntroGroup('adult'); setMessage(''); setSelfieFile(null); setFamilyPhotoFiles([]); setSelfiePreview(person.selfie_photo_url || ''); setFamilyPhotoPreviews([]); setPage('memories')
  }

  useEffect(() => {
    if (!selected || selected.has_voted) return
    try { localStorage.setItem('pinas-awards-draft-' + selected.id, JSON.stringify(selections)) } catch { /* El navegador puede bloquear el almacenamiento local. */ }
  }, [selected, selections])

  const votingGroups = useMemo(() => ({
    adult: categories.filter(category => !category.is_manual && category.group_type === 'adult'),
    child: categories.filter(category => !category.is_manual && category.group_type === 'child'),
    mixed: categories.filter(category => !category.is_manual && category.group_type === 'mixed')
  }), [categories])

  const orderedVotingCategories = useMemo(() => [...votingGroups.adult, ...votingGroups.child, ...votingGroups.mixed], [votingGroups])
  const currentVotingGroup = orderedVotingCategories[currentCategoryIndex]?.group_type || 'adult'
  const groupTitle = currentVotingGroup === 'adult' ? 'Premios para adultos' : currentVotingGroup === 'child' ? 'Premios para niños' : 'Menciones honoríficas'
  const groupSubtitle = currentVotingGroup === 'adult' ? 'Es momento de reconocer a las grandes personalidades de la familia.' : currentVotingGroup === 'child' ? 'Ahora les toca brillar a los más pequeños de la familia.' : 'Reconocimientos especiales en los que puede participar toda la familia.'
  const groupEmoji = currentVotingGroup === 'adult' ? '🥂' : currentVotingGroup === 'child' ? '⭐' : '✨'
  const groupCategories = votingGroups[currentVotingGroup]
  const groupPosition = groupCategories.findIndex(category => category.id === orderedVotingCategories[currentCategoryIndex]?.id)
  const groupIndex = currentVotingGroup === 'adult' ? 0 : currentVotingGroup === 'child' ? 1 : 2
  const groupNames: ('adult'|'child'|'mixed')[] = ['adult','child','mixed']
  const nextGroup = groupNames[groupIndex + 1] || null



  async function deleteFamilyMemoryPhoto(photo: FamilyMemoryPhoto) {
    if (memoryDeleteBusy) return
    const confirmed = window.confirm('¿Eliminar definitivamente esta foto o video familiar? Ya no aparecerá en el álbum ni en la ceremonia.')
    if (!confirmed) return
    setMemoryDeleteBusy(photo.id); setPhotoMessage('')
    const { error: rowError } = await supabase.from('family_memory_photos').delete().eq('id', photo.id)
    if (rowError) {
      setPhotoMessage('No se pudo eliminar el recuerdo. Verifica que ejecutaste el SQL de permisos para administración. ' + rowError.message)
      setMemoryDeleteBusy(null)
      return
    }
    const { error: storageError } = await supabase.storage.from('family-memories').remove([photo.storage_path])
    setFamilyMemoryPhotos(current => current.filter(item => item.id !== photo.id))
    setMemoryDeleteBusy(null)
    setPhotoMessage(storageError ? 'El recuerdo se quitó del álbum y de la ceremonia, pero no se pudo borrar el archivo almacenado: ' + storageError.message : 'Recuerdo eliminado. Ya no aparecerá en el álbum ni en la ceremonia.')
  }

  async function uploadExtraFamilyPhotos(person: Participant, files: FileList | null) {
    const selectedFiles = Array.from(files || [])
    if (!selectedFiles.length) return
    const validFiles = selectedFiles.filter(file => file.type.startsWith('image/') && file.size <= 8 * 1024 * 1024)
    const rejectedCount = selectedFiles.length - validFiles.length
    if (!validFiles.length) {
      setPhotoMessage('No encontramos fotos válidas. Usa imágenes de máximo 8 MB cada una.')
      return
    }
    setMemoryUploadBusy(person.id); setPhotoMessage(rejectedCount ? rejectedCount + ' archivo(s) no válido(s) se omitieron automáticamente. ' : '')
    const rows: {participant_id:string;storage_path:string}[] = []
    for (const [index,file] of validFiles.entries()) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = person.id + '-family-extra-' + Date.now() + '-' + index + '.' + ext
      const { error } = await supabase.storage.from('family-memories').upload(path, file, { upsert:false, cacheControl:'3600', contentType:file.type })
      if (error) {
        setPhotoMessage('No se pudo subir ' + file.name + ': ' + error.message)
        setMemoryUploadBusy(null)
        return
      }
      rows.push({participant_id:person.id,storage_path:path})
    }
    const { error } = await supabase.from('family_memory_photos').insert(rows)
    if (error) {
      setPhotoMessage('Las imágenes se subieron, pero no se pudieron registrar: ' + error.message)
      setMemoryUploadBusy(null)
      return
    }
    setPhotoMessage((rejectedCount ? rejectedCount + ' archivo(s) no válido(s) se omitieron. ' : '') + '¡Se agregaron ' + rows.length + (rows.length === 1 ? ' foto' : ' fotos') + ' para ' + person.name + '!')
    setMemoryUploadBusy(null)
    await loadData()
  }

  async function uploadVotingPhotos(returnToHome = false) {
    if (!selected) return
    const validSelfie = selfieFile && selfieFile.type.startsWith('image/') && selfieFile.size <= 8 * 1024 * 1024 ? selfieFile : null
    const validFamilyFiles = familyPhotoFiles.filter(file => file.type.startsWith('image/') && file.size <= 8 * 1024 * 1024)
    const rejectedCount = familyPhotoFiles.length - validFamilyFiles.length + (selfieFile && !validSelfie ? 1 : 0)
    setUploadingMemories(true); setMessage(rejectedCount ? rejectedCount + ' archivo(s) no válido(s) se omitieron automáticamente; continuamos con las fotos válidas.' : '')
    let selfieUrl = selected.selfie_photo_url || null
    let familyPath = selected.favorite_family_photo_url || null
    if (validSelfie) {
      const file = validSelfie
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = selected.id + '-selfie-' + Date.now() + '.' + ext
      const { error } = await supabase.storage.from('participant-photos').upload(path, file, { upsert:false, cacheControl:'0', contentType:file.type })
      if (error) { setMessage('No se pudo subir tu foto: ' + error.message); setUploadingMemories(false); return }
      selfieUrl = supabase.storage.from('participant-photos').getPublicUrl(path).data.publicUrl
    }
    const newMemoryRows: {participant_id:string;storage_path:string}[] = []
    for (const [index,file] of validFamilyFiles.entries()) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const path = selected.id + '-family-' + Date.now() + '-' + index + '.' + ext
      const { error } = await supabase.storage.from('family-memories').upload(path, file, { upsert:false, cacheControl:'3600', contentType:file.type })
      if (error) { setMessage('No se pudo guardar una foto familiar. ' + error.message); setUploadingMemories(false); return }
      newMemoryRows.push({participant_id:selected.id,storage_path:path})
      if (!familyPath) familyPath = path
    }
    if (newMemoryRows.length) {
      const { error } = await supabase.from('family_memory_photos').insert(newMemoryRows)
      if (error) { setMessage('No se pudieron registrar las fotos. Ejecuta el SQL actualizado de recuerdos. ' + error.message); setUploadingMemories(false); return }
    }
    if (validSelfie || validFamilyFiles.length) {
      const { error } = await supabase.from('participants').update({ selfie_photo_url:selfieUrl, favorite_family_photo_url:familyPath }).eq('id',selected.id)
      if (error) { setMessage('Las fotos se subieron, pero no se pudo actualizar el participante. ' + error.message); setUploadingMemories(false); return }
    }
    setParticipants(current=>current.map(p=>p.id===selected.id?{...p,selfie_photo_url:selfieUrl,favorite_family_photo_url:familyPath}:p))
    setSelected(current=>current?{...current,selfie_photo_url:selfieUrl,favorite_family_photo_url:familyPath}:current)
    setUploadingMemories(false)
    setSelfieFile(null); setFamilyPhotoFiles([]); setFamilyPhotoPreviews([])
    if (returnToHome) { setMessage(''); setSelected(null); setPage('home') }
    else { setVotingIntroGroup('adult'); setPage('vote') }
  }

  async function submitVote() {
    if (!selected) return
    if (orderedVotingCategories.some(category => !selections[category.id])) {
      setMessage('Responde todas las categorías antes de enviar tu votación.')
      return
    }
    if (Object.values(selections).includes(selected.id)) {
      setMessage('No puedes votar por ti. Elige a otra persona.')
      return
    }
    setBusy(true); setMessage('')
    const ballot = orderedVotingCategories.map(c=>({category_id:c.id,candidate_id:selections[c.id]}))
    const { error } = await supabase.rpc('submit_family_ballot', {
      p_participant_id:selected.id,
      p_selections:ballot
    })
    setBusy(false)
    if (error) { setMessage(error.message.includes('already') ? 'Este nombre ya registró su voto.' : error.message); await loadData(); return }
    try { localStorage.removeItem('pinas-awards-draft-' + selected.id) } catch { /* No impide registrar el voto. */ }
    await loadData()
    setPage('done')
  }

  async function uploadParticipantPhoto(person: Participant, file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) { setPhotoMessage('El archivo debe ser una imagen.'); return }
    if (file.size > 8 * 1024 * 1024) { setPhotoMessage('La foto debe pesar menos de 8 MB.'); return }
    setPhotoBusy(person.id); setPhotoMessage('')
    const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = person.id + '-' + Date.now() + '.' + extension
    const { error: uploadError } = await supabase.storage.from('participant-photos').upload(path, file, { upsert: false, cacheControl: '0', contentType: file.type })
    if (uploadError) { setPhotoMessage('No se pudo subir la foto: ' + uploadError.message); setPhotoBusy(null); return }
    const { data } = supabase.storage.from('participant-photos').getPublicUrl(path)
    const { error: updateError } = await supabase.from('participants').update({ photo_url: data.publicUrl }).eq('id', person.id)
    if (updateError) setPhotoMessage('La foto se subió, pero no se pudo asociar al participante: ' + updateError.message)
    else { setParticipants(current => current.map(p => p.id === person.id ? { ...p, photo_url: data.publicUrl } : p)); await loadData(); setPhotoMessage('Foto actualizada y sincronizada para ' + person.name + '.') }
    setPhotoBusy(null)
  }
  async function saveParticipantName(person: Participant) {
    const name = (nameDrafts[person.id] ?? person.name).trim().replace(/\\s+/g,' ')
    if (!name) { setPhotoMessage('El nombre no puede quedar vacío.'); return }
    if (name === person.name) { setPhotoMessage('El nombre de '+person.name+' no tuvo cambios.'); return }
    setNameSaveBusy(person.id); setPhotoMessage('Guardando nombre…')
    const { error } = await supabase.from('participants').update({ name }).eq('id',person.id)
    if (error) setPhotoMessage('No se pudo actualizar el nombre: '+error.message)
    else {
      setParticipants(current=>current.map(item=>item.id===person.id?{...item,name}:item))
      setNameDrafts(current=>({...current,[person.id]:name}))
      setPhotoMessage('Nombre actualizado: '+name+'. Se conservaron sus votos y su identificador.')
    }
    setNameSaveBusy(null)
  }

  async function downloadCertificatePng(record: CertificateRecord) {
    const canvas=document.createElement('canvas'); canvas.width=1600; canvas.height=1131
    const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('No se pudo preparar la imagen.')
    const accent=record.kind==='Premio principal'?'#b57b17':record.kind==='Mención honorífica'?'#557b69':'#8b4b43'
    ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.strokeStyle=accent;ctx.lineWidth=9;ctx.strokeRect(28,28,1544,1075)
    ctx.strokeStyle='#d8b66a';ctx.lineWidth=2;ctx.strokeRect(48,48,1504,1035);ctx.strokeRect(62,62,1476,1007)
    ctx.textAlign='center';ctx.fillStyle=accent
    ctx.font='600 28px Georgia';ctx.fillText('🍍  THE PIÑAS FAMILY AWARDS · 2026  🍍',800,125)
    ctx.font='500 76px Georgia';ctx.fillText('CERTIFICADO',800,235)
    ctx.font='600 25px Arial';ctx.letterSpacing='7px';ctx.fillText(record.kind.toLocaleUpperCase('es-MX'),800,292);ctx.letterSpacing='0px'
    let photo:HTMLImageElement|null=null
    if(record.person.photo_url){
      try { photo=new Image();photo.crossOrigin='anonymous';photo.src=record.person.photo_url;await new Promise<void>((resolve,reject)=>{photo!.onload=()=>resolve();photo!.onerror=()=>reject(new Error('No se pudo cargar la fotografía'));});
        ctx.save();ctx.beginPath();ctx.arc(800,430,88,0,Math.PI*2);ctx.clip();ctx.drawImage(photo,712,342,176,176);ctx.restore()
      } catch { photo=null }
    }
    if(!photo){ctx.beginPath();ctx.arc(800,430,82,0,Math.PI*2);ctx.fillStyle='#f2e7cf';ctx.fill();ctx.fillStyle=accent;ctx.font='600 76px Georgia';ctx.fillText(record.person.name.split(' ').map(part=>part[0]).slice(0,2).join('').toUpperCase(),800,456)}
    ctx.fillStyle='#51452f';ctx.font='26px Arial';ctx.fillText('SE OTORGA EL PRESENTE RECONOCIMIENTO A',800,570)
    ctx.fillStyle=accent;ctx.font='italic 64px Georgia';ctx.fillText(record.person.name,800,665)
    ctx.fillStyle='#b8a98c';ctx.fillRect(340,704,920,2)
    ctx.fillStyle='#76684e';ctx.font='600 22px Arial';ctx.fillText('POR SU DISTINGUIDA PARTICIPACIÓN EN',800,760)
    ctx.fillStyle=accent;ctx.font='500 48px Georgia'
    const titleWords=record.title.split(' ');let titleLine='',titleLines:string[]=[]
    titleWords.forEach(word=>{const test=titleLine?titleLine+' '+word:word;if(ctx.measureText(test).width>1250&&titleLine){titleLines.push(titleLine);titleLine=word}else titleLine=test});if(titleLine)titleLines.push(titleLine)
    titleLines.slice(0,2).forEach((line,index)=>ctx.fillText(line,800,825+index*54))
    ctx.fillStyle='#665b48';ctx.font='italic 21px Georgia'
    const desc=record.description||'Por hacer de esta Navidad una celebración inolvidable.'
    const words=desc.split(' ');let line='',lines:string[]=[]
    words.forEach(word=>{const test=line?line+' '+word:word;if(ctx.measureText(test).width>1160&&line){lines.push(line);line=word}else line=test});if(line)lines.push(line)
    lines.slice(0,2).forEach((value,index)=>ctx.fillText(value,800,925+index*30))
    ctx.strokeStyle='#d6c9ae';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(350,1000);ctx.lineTo(1250,1000);ctx.stroke()
    ctx.fillStyle='#74664c';ctx.font='22px Georgia';ctx.fillText('Navidad Piña',560,1045);ctx.fillText('25 de diciembre de 2026',1040,1045)
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('El navegador no pudo generar el PNG.')),'image/png'))
    const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='Certificado-'+record.kind.replace(/\\s+/g,'-')+'-'+record.person.name.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9-]/gi,'-')+'.png';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),2000)
  }

  async function downloadAllCertificates() {
    if(!votingClosed){setCertificateMessage('Los certificados descargables se habilitan cuando hayan votado las '+eligibleVoters.length+' personas.');return}
    if(!certificateRecords.length){setCertificateMessage('Todavía no hay ganadores para generar certificados.');return}
    setCertificateBusy(true);setCertificateMessage('Generando '+certificateRecords.length+' certificados PNG…')
    try { for(const record of certificateRecords){await downloadCertificatePng(record);await new Promise(resolve=>window.setTimeout(resolve,350))} setCertificateMessage('Listo: se solicitaron '+certificateRecords.length+' descargas PNG.') }
    catch(error){setCertificateMessage(error instanceof Error?error.message:'No se pudieron generar todos los certificados.')}
    setCertificateBusy(false)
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

  async function copyAlbumLink() {
    const link = window.location.origin + window.location.pathname + '?album=1'
    try { await navigator.clipboard.writeText(link); setAlbumCopied(true); window.setTimeout(() => setAlbumCopied(false), 2500) }
    catch { setAdminError('No se pudo copiar automáticamente. Copia el enlace del álbum desde la barra del navegador.') }
  }

  function startAlbumMusic() {
    if (albumAudioRef.current) return
    const AudioContextClass = window.AudioContext || (window as typeof window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
    if (!AudioContextClass) return
    const context = new AudioContextClass()
    const master = context.createGain()
    master.gain.value = 0.035
    master.connect(context.destination)
    albumAudioRef.current = context
    const notes = [261.63,329.63,392,329.63,293.66,349.23,440,349.23,261.63,329.63,392,523.25]
    let step = 0
    const play = () => {
      const oscillator = context.createOscillator()
      const volume = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = notes[step % notes.length]
      volume.gain.setValueAtTime(0.0001, context.currentTime)
      volume.gain.exponentialRampToValueAtTime(0.45, context.currentTime + 0.12)
      volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1.25)
      oscillator.connect(volume); volume.connect(master)
      oscillator.start(); oscillator.stop(context.currentTime + 1.3)
      step++
    }
    play()
    albumMusicTimerRef.current = window.setInterval(play, 850)
    setAlbumMusicOn(true)
  }

  function stopAlbumMusic() {
    if (albumMusicTimerRef.current !== null) window.clearInterval(albumMusicTimerRef.current)
    albumMusicTimerRef.current = null
    if (albumAudioRef.current) void albumAudioRef.current.close()
    albumAudioRef.current = null
    setAlbumMusicOn(false)
  }

  async function uploadAlbumMedia(files: FileList | null) {
    const person = participants.find(item => item.id === albumUploaderId)
    const selectedFiles = Array.from(files || [])
    if (!selectedFiles.length) return
    if (!person) { setAlbumUploadMessage('Primero selecciona tu nombre.'); return }
    const validFiles = selectedFiles.filter(file =>
      (file.type.startsWith('image/') && file.size <= 8 * 1024 * 1024) ||
      (file.type.startsWith('video/') && file.size <= 100 * 1024 * 1024)
    )
    const rejectedCount = selectedFiles.length - validFiles.length
    if (!validFiles.length) { setAlbumUploadMessage('No encontramos archivos válidos. Fotos: máximo 8 MB; videos: máximo 100 MB.') ; return }
    setAlbumUploadBusy(true); setAlbumUploadMessage(rejectedCount ? rejectedCount + ' archivo(s) no válido(s) se omitieron. Subiendo los demás…' : 'Subiendo tus recuerdos…')
    const rows: {participant_id:string;storage_path:string}[] = []
    for (const [index,file] of validFiles.entries()) {
      const ext = file.name.split('.').pop()?.toLowerCase() || (file.type.startsWith('video/') ? 'mp4' : 'jpg')
      const path = person.id + '-album-' + Date.now() + '-' + index + '.' + ext
      const { error } = await supabase.storage.from('family-memories').upload(path, file, { upsert:false, cacheControl:'3600', contentType:file.type })
      if (error) {
        setAlbumUploadMessage('No se pudo subir ' + file.name + ': ' + error.message)
        setAlbumUploadBusy(false)
        return
      }
      rows.push({participant_id:person.id,storage_path:path})
    }
    const { error } = await supabase.from('family_memory_photos').insert(rows)
    if (error) {
      setAlbumUploadMessage('Los archivos se subieron, pero no se pudieron registrar: ' + error.message)
      setAlbumUploadBusy(false)
      return
    }
    setAlbumUploadMessage((rejectedCount ? rejectedCount + ' archivo(s) no válido(s) se omitieron automáticamente. ' : '') + '¡Listo! Se agregaron ' + rows.length + (rows.length === 1 ? ' recuerdo.' : ' recuerdos.'))
    setAlbumUploadBusy(false)
    await refreshFamilyMemoryPhotos()
  }

  async function downloadAlbumPhoto(photo: FamilyMemoryPhoto) {
    try {
      const response = await fetch(photo.url)
      if (!response.ok) throw new Error('No se pudo descargar')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = 'Navidad-Pina-2026-' + photo.name.replace(/[^a-z0-9-]/gi, '-') + '.jpg'
      document.body.appendChild(link); link.click(); link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    } catch { window.open(photo.url, '_blank', 'noopener,noreferrer') }
  }

  useEffect(() => () => {
    if (albumMusicTimerRef.current !== null) window.clearInterval(albumMusicTimerRef.current)
    if (albumAudioRef.current) void albumAudioRef.current.close()
  }, [])

  async function copyVotingLink() {
    const link = window.location.origin + window.location.pathname
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2500) }
    catch { setAdminError('No se pudo copiar automáticamente. Copia el enlace de la barra del navegador.') }
  }

  async function adminLogout() {
    await supabase.auth.signOut()
    setAdminSession(false); setAdminVotes([]); setPage('home')
    window.history.replaceState({}, '', window.location.pathname)
  }

  if (!isConfigured) return <main className="setup-screen"><div className="setup-card"><Pineapple/><p className="eyebrow">THE PIÑAS FAMILY AWARDS · 2026</p><h1>Falta conectar<br/>la base de datos</h1><p>Configura Supabase siguiendo el archivo <code>README.md</code> incluido en este proyecto. Después crea tu archivo <code>.env</code> con la URL y la clave pública de tu proyecto.</p></div></main>

  if (isAlbumPage) return <main className="family-album">
    <div className="album-glow album-glow-one"/><div className="album-glow album-glow-two"/>
    <header className="album-header"><div className="album-brand">✦ NAVIDAD PIÑA · 2026 ✦</div><p className="eyebrow">UN RECUERDO PARA SIEMPRE</p><h1>Nuestra familia,<br/><em>nuestros momentos</em></h1><p className="album-intro">Cada fotografía guarda una historia. Gracias por ser parte de la nuestra.</p>
      <div className="album-upload-panel">
        <div className="album-upload-heading"><strong>✦ Comparte más recuerdos</strong><span>Sube varias fotos y videos de la familia</span></div>
        <div className="album-upload-controls">
          <select aria-label="Quién está subiendo" value={albumUploaderId} onChange={event=>setAlbumUploaderId(event.target.value)}>
            <option value="">Selecciona tu nombre</option>
            {grouped.map(group=><optgroup key={group.key} label={group.title}>{group.people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</optgroup>)}
          </select>
          <label className={'album-upload-button'+(albumUploadBusy?' is-busy':'')}>
            {albumUploadBusy?'Subiendo…':'＋ Subir fotos y videos'}
            <input type="file" accept="image/*,video/*" multiple disabled={albumUploadBusy || !albumUploaderId} onChange={event=>{void uploadAlbumMedia(event.target.files);event.currentTarget.value=''}}/>
          </label>
        </div>
        <p className="album-upload-help">Fotos: máximo 8 MB · Videos: máximo 100 MB cada uno.</p>
        {albumUploadMessage && <p className="album-upload-message" role="status">{albumUploadMessage}</p>}
      </div>
      <div className="album-actions"><button className="album-music-button" onClick={()=>albumMusicOn?stopAlbumMusic():startAlbumMusic()}>{albumMusicOn?'♫ Silenciar música':'♫ Escuchar música'}</button><span>{familyMemoryPhotos.length} recuerdos compartidos</span></div>
    </header>
    {loading ? <div className="album-loading">Preparando nuestros recuerdos…</div> : familyMemoryPhotos.length ? <section className="album-gallery" aria-label="Fotos familiares">
      {familyMemoryPhotos.map((photo,index)=><article className="album-photo-card" key={photo.id} style={{animationDelay:(index%18)*.07+'s'}}>
        <button className="album-photo-open" onClick={()=>setAlbumLightbox(photo)} aria-label={(photo.mediaType === 'video' ? 'Ver video de ' : 'Ver foto de ')+photo.name}>{photo.mediaType === 'video' ? <video src={photo.url} muted playsInline preload="metadata"/> : <img src={photo.url} loading={index>8?'lazy':'eager'} alt={'Recuerdo familiar compartido por '+photo.name}/>}<span className="album-photo-zoom">{photo.mediaType === 'video' ? 'Ver video ▶' : 'Ver foto ↗'}</span></button>
        <div className="album-photo-caption"><span>{photo.name}</span><button onClick={()=>downloadAlbumPhoto(photo)} aria-label={'Descargar foto de '+photo.name}>↓ Descargar</button></div>
      </article>)}
    </section> : <div className="album-loading">Todavía no hay fotos familiares compartidas.</div>}
    <footer className="album-footer"><span>✦ THE PIÑAS FAMILY · NAVIDAD 2026 ✦</span><p>Una familia. Muchas personalidades. Cero humildad.</p></footer>
    {albumLightbox && <div className="album-lightbox" role="dialog" aria-modal="true" onClick={()=>setAlbumLightbox(null)}><button className="album-lightbox-close" onClick={()=>setAlbumLightbox(null)} aria-label="Cerrar">×</button>{albumLightbox.mediaType === 'video' ? <video src={albumLightbox.url} controls autoPlay playsInline onClick={event=>event.stopPropagation()}/> : <img src={albumLightbox.url} alt={'Foto de '+albumLightbox.name} onClick={event=>event.stopPropagation()}/>} <div className="album-lightbox-actions" onClick={event=>event.stopPropagation()}><span>{albumLightbox.name}</span><button onClick={()=>downloadAlbumPhoto(albumLightbox)}>↓ Descargar foto</button></div></div>}
  </main>

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><Pineapple/><span>THE PIÑAS<br/><b>FAMILY AWARDS</b></span></div>
      <div className="edition">2026 <span>✦</span></div>
    </header>

    {page==='invitation' && <section className="invitation-screen">
      <div className="invitation-glow"/>
      <p className="eyebrow">NAVIDAD PIÑA PRESENTA</p><div className="invitation-seal">✦</div>
      <p className="invitation-kicker">ESTÁS CORDIALMENTE INVITADO/A A</p>
      <h1>THE PIÑAS<br/><em>FAMILY AWARDS</em></h1><div className="invitation-rule"><span>✦</span></div>
      <p className="invitation-edition">LA GALA FAMILIAR · 2026</p>
      <div className="invitation-details"><div><small>FECHA</small><b>25 de diciembre</b></div><div><small>HORA</small><b>3:00 p. m.</b></div><div><small>LUGAR</small><b>Casa Vegas</b></div></div>
      <div className="voter-progress-card">
        <div className="voter-progress-top"><span>AVANCE DE VOTACIONES</span><b>{loading ? '—' : voterPercentage + '%'}</b></div>
        <div className="voter-progress-track"><span style={{width: voterPercentage + '%'}}/></div>
        <p>{loading ? 'Consultando votos…' : <><strong>{counts.voted} de {eligibleVoters.length}</strong> personas ya votaron · <strong>{counts.pending}</strong> pendientes</>}</p>
        <div className="voter-deadline">⏳ LAS VOTACIONES CIERRAN EL <strong>19 DE DICIEMBRE</strong></div>
      </div>
      <p className="invitation-note">Una noche para celebrar nuestras historias, nuestras ocurrencias y a las estrellas de esta familia.</p>
      <p className="invitation-dress">NAVIDAD PIÑA · EDICIÓN DE GALA</p>
      <button className="primary-button invitation-cta" onClick={()=>setPage('home')}>Entrar a votar <span>→</span></button>
      <p className="invitation-foot">UNA FAMILIA · MUCHAS PERSONALIDADES · CERO HUMILDAD</p>
    </section>}

    {page==='home' && <section className="hero">
      <div className="hero-glow"/>
      <p className="eyebrow">UNA FAMILIA · MUCHAS PERSONALIDADES · CERO HUMILDAD</p>
      <h1>La noche de<br/><em>las estrellas</em></h1>
      <p className="intro">Elige tu nombre, vota por tus favoritos y sé parte de una noche inolvidable.</p>
      <div className="voter-progress-card home-voter-progress">
        <div className="voter-progress-top"><span>AVANCE DE VOTACIONES</span><b>{loading ? '—' : voterPercentage + '%'}</b></div>
        <div className="voter-progress-track"><span style={{width: voterPercentage + '%'}}/></div>
        <p>{loading ? 'Consultando votos…' : <><strong>{counts.voted} de {eligibleVoters.length}</strong> personas ya votaron · <strong>{counts.pending}</strong> pendientes</>}</p>
        <div className="voter-deadline">⏳ LAS VOTACIONES CIERRAN EL <strong>19 DE DICIEMBRE</strong></div>
      </div>
      <div className="countdown-panel"><span className="countdown-label">LA GRAN NOCHE · 25 DICIEMBRE 2026</span><div className="countdown-grid"><div><b>{countdownDays}</b><small>DÍAS</small></div><div><b>{String(countdownHours).padStart(2,'0')}</b><small>HORAS</small></div><div><b>{String(countdownMinutes).padStart(2,'0')}</b><small>MIN</small></div><div><b>{String(countdownSeconds).padStart(2,'0')}</b><small>SEG</small></div></div><span className="countdown-foot">La alfombra roja nos espera</span></div>
      <div className="rule-chips"><span>✦ Adultos con adultos</span><span>✦ Niños con niños</span><span>✦ Sin autovoto</span></div>
      <div className="section-heading"><div><small>PRIMER PASO</small><h2>¿Quién eres?</h2></div><span className="tiny-count">{counts.voted}/{eligibleVoters.length} han votado</span></div>
      {loading ? <div className="loading">Preparando la gala…</div> : <div className="families">
        {grouped.filter(group=>group.people.some(person=>person.can_vote !== false)).map(group=><div className="family-card" key={group.key}>
          <div className="family-title"><h3>{group.title}</h3><span>{group.people.filter(p=>p.can_vote !== false && p.has_voted).length}/{group.people.filter(p=>p.can_vote !== false).length}</span></div>
          <div className="people-grid">{group.people.filter(person=>person.can_vote !== false).map(person=><div className="person-card" key={person.id}>
            <button className={`person ${person.has_voted?'voted':''}`} disabled={person.has_voted} onClick={()=>startVoting(person)}>
              <span className="avatar">{person.selfie_photo_url ? <img src={person.selfie_photo_url} alt="" onError={e=>{e.currentTarget.style.display="none"}} /> : person.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>
              <span className="person-name">{person.name}</span>
              <span className="person-status">{person.has_voted?'✓ YA VOTÓ':'SELECCIONAR'}</span>
            </button>
            {person.has_voted && <label className="public-add-memory">{memoryUploadBusy===person.id?'Subiendo…':'＋ Agregar más fotos'}<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple disabled={!!memoryUploadBusy} onChange={e=>{void uploadExtraFamilyPhotos(person,e.target.files);e.currentTarget.value=''}}/></label>}
          </div>)}</div>
        </div>)}
      </div>}
    </section>}


    {page==='memories' && selected && <section className="voting-section memory-upload-screen">
      <button className="back-link" onClick={()=>setPage('home')}>← Cambiar participante</button>
      <p className="eyebrow">ANTES DE LA BOLETA · UN RECUERDO PARA LA FAMILIA</p><h1>Hola, <em>{selected.name}</em></h1>
      <p className="intro">Comparte tu foto personal y todas las fotos familiares que quieras para hacer esta gala todavía más especial. Tu foto personal aparecerá junto a tu nombre cuando la familia elija sus nominados. Tu foto familiar se reservará para el montaje privado de recuerdos.</p>
      <div className="memory-upload-grid">
        <div className="memory-upload-card"><span className="memory-upload-icon">♡</span><h3>Tus fotos familiares favoritas</h3><p>Puedes elegir varias. Se mostrarán juntas en el montaje de recuerdos de la ceremonia.</p>
          <div className="memory-picker-actions">
            <label className="memory-file-picker">Elegir de mi galería<input type="file" accept="image/*" multiple onChange={e=>{const files=Array.from(e.target.files||[]);if(files.length){setFamilyPhotoFiles(current=>[...current,...files]);setFamilyPhotoPreviews(current=>[...current,...files.map(file=>URL.createObjectURL(file))])}e.currentTarget.value=''}}/></label>
            <label className="memory-file-picker memory-camera-picker">Tomar foto ahora<input type="file" accept="image/*" capture="environment" onChange={e=>{const file=e.target.files?.[0];if(file){setFamilyPhotoFiles(current=>[...current,file]);setFamilyPhotoPreviews(current=>[...current,URL.createObjectURL(file)])}e.currentTarget.value=''}}/></label>
          </div>
          {familyPhotoFiles.length>0 && <p className="memory-selection-count">{familyPhotoFiles.length} {familyPhotoFiles.length===1?'foto seleccionada':'fotos seleccionadas'}</p>}
          {familyPhotoPreviews.map((url,index)=><img className="memory-preview" key={url} src={url} alt={'Vista previa de foto familiar '+(index+1)}/>)}
        </div>
        <div className="memory-upload-card"><span className="memory-upload-icon">✦</span><h3>Una foto tuya</h3><p>Esta será tu foto de perfil en la boleta para que todos te identifiquen al votar.</p>
          <div className="memory-picker-actions">
            <label className="memory-file-picker">Elegir de mi galería<input type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0]||null;if(f){setSelfieFile(f);setSelfiePreview(URL.createObjectURL(f))}e.currentTarget.value=''}}/></label>
            <label className="memory-file-picker memory-camera-picker">Tomarme una foto<input type="file" accept="image/*" capture="user" onChange={e=>{const f=e.target.files?.[0]||null;if(f){setSelfieFile(f);setSelfiePreview(URL.createObjectURL(f))}e.currentTarget.value=''}}/></label>
          </div>
          {selfiePreview && <img className="memory-preview selfie-preview" src={selfiePreview} alt="Vista previa de tu foto"/>}
        </div>
      </div>
      {message && <div className="notice error"><AlertCircle size={16}/>{message}</div>}
      <button className="primary-button" disabled={uploadingMemories} onClick={()=>uploadVotingPhotos(false)}>{uploadingMemories?'Guardando tus fotos…':'Guardar fotos y continuar a votar'} <span>→</span></button>
      <button className="save-later-button" disabled={uploadingMemories} onClick={()=>uploadVotingPhotos(true)}>Guardar lo que llevo y continuar después</button>
      <p className="privacy-note">Puedes guardar solo una parte de tus fotos y completar las demás después. Las fotos familiares no se muestran en la boleta.</p>
    </section>}

    {page==='vote' && selected && <section className="voting-section">
      <button className="back-link" onClick={()=>setPage('home')}>← Volver a participantes</button>
      <p className="eyebrow">BOLETA OFICIAL · VOTO SECRETO</p><h1>Hola, <em>{selected.name}</em></h1>
      <p className="intro">Tu votación está dividida en tres etapas. Tus respuestas se guardan automáticamente en este dispositivo.</p>
      <div className="voter-pill"><ShieldCheck size={16}/> Votando como {selected.name}</div>
      {categories.length===0 ? <div className="notice error">No hay categorías activas. El administrador debe configurar la boleta.</div> : (() => {
        const cat = orderedVotingCategories[currentCategoryIndex]
        if (!cat) return null
        const candidates = participants.filter(person => person.can_vote !== false && (cat.group_type==='mixed' || person.age_group===cat.group_type) && person.id!==selected.id)
        const answered = orderedVotingCategories.filter(category => !!selections[category.id]).length
        const sectionLabel = cat.group_type==='adult' ? 'PREMIOS PARA ADULTOS' : cat.group_type==='child' ? 'PREMIOS PARA NIÑOS' : 'MENCIONES HONORÍFICAS'
        const isGroupStart = groupPosition === 0
        const isGroupEnd = groupPosition === groupCategories.length - 1
        const nextIndex = currentCategoryIndex + 1
        const nextCategory = orderedVotingCategories[nextIndex]
        const goNext = () => {
          setCurrentCategoryIndex(nextIndex)
          if (nextCategory && nextCategory.group_type !== cat.group_type) setVotingIntroGroup(nextCategory.group_type)
          else setVotingIntroGroup(null)
          setMessage('')
        }
        return <>
          <div className="voting-stage-tabs">
            {(['adult','child','mixed'] as const).map((group,index)=><div key={group} className={`voting-stage-tab ${groupIndex===index?'active':groupIndex>index?'complete':''}`}>
              <span>{groupIndex>index?'✓':index+1}</span><small>{group==='adult'?'Adultos':group==='child'?'Niños':'Menciones'}</small>
            </div>)}
          </div>
          {votingIntroGroup && <div className="voting-section-intro" key={votingIntroGroup}>
            <span className="voting-section-symbol">{votingIntroGroup==='adult'?'🥂':votingIntroGroup==='child'?'⭐':'✨'}</span>
            <p className="eyebrow">ETAPA {groupIndex+1} DE 3</p>
            <h2>{votingIntroGroup==='adult'?'Premios para adultos':votingIntroGroup==='child'?'Premios para niños':'Menciones honoríficas'}</h2>
            <p>{votingIntroGroup==='adult'?'Es momento de reconocer a las grandes personalidades de la familia.':votingIntroGroup==='child'?'Ahora les toca brillar a los más pequeños de la familia.':'Reconocimientos especiales en los que puede participar toda la familia.'}</p>
            <div className="voting-section-count">{votingGroups[votingIntroGroup].length} categorías · {votingGroups[votingIntroGroup].filter(category=>selections[category.id]).length} respondidas</div>
            <button className="primary-button" onClick={()=>setVotingIntroGroup(null)}>Comenzar esta etapa <span>→</span></button>
            {groupIndex>0 && <button className="ballot-secondary-button" onClick={()=>{setCurrentCategoryIndex(Math.max(0,currentCategoryIndex-1));setVotingIntroGroup(null)}}>← Regresar a la etapa anterior</button>}
          </div>}
          {!votingIntroGroup && <>
            <div className="ballot-progress">
              <div className="ballot-progress-head"><span>{sectionLabel}</span><b>{groupPosition+1} de {groupCategories.length}</b></div>
              <div className="ballot-progress-track"><span style={{width:`${(groupPosition+1)/Math.max(1,groupCategories.length)*100}%`}}/></div>
              <small>{answered} de {orderedVotingCategories.length} respuestas guardadas en total</small>
            </div>
            <div className="category-card ballot-step-card" key={cat.id}>
              <div className="category-number">{String(groupPosition+1).padStart(2,'0')}</div>
              <div className="category-info"><span>{sectionLabel}</span><h3>{cat.name}</h3><p>{cat.description}</p></div>
              <select className="nominee-select" value={selections[cat.id]||''} onChange={event=>setSelections(current=>({...current,[cat.id]:event.target.value}))}>
                <option value="">Toca para elegir a alguien…</option>
                {candidates.map(person=><option key={person.id} value={person.id}>{person.name} · {familyNames[person.family]||person.family}</option>)}
              </select>
              {selections[cat.id] && (()=>{const nominee=participants.find(person=>person.id===selections[cat.id]);return nominee?<div className="selected-nominee">
                {nominee.selfie_photo_url?<img src={nominee.selfie_photo_url} alt=""/>:<span className="avatar">{nominee.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>}
                <span><small>TU NOMINADO/A</small><b>{nominee.name}</b></span>
              </div>:null})()}
            </div>
            {message && <div className="notice error"><AlertCircle size={16}/>{message}</div>}
            <div className="ballot-navigation">
              <button className="ballot-secondary-button" disabled={currentCategoryIndex===0} onClick={()=>{setCurrentCategoryIndex(index=>Math.max(0,index-1));setVotingIntroGroup(null);setMessage('')}}>← Anterior</button>
              {!isGroupEnd
                ? <button className="primary-button ballot-next-button" disabled={!selections[cat.id]} onClick={goNext}>Siguiente categoría <span>→</span></button>
                : nextGroup
                  ? <button className="primary-button ballot-next-button" disabled={!selections[cat.id]} onClick={goNext}>Terminar {cat.group_type==='adult'?'premios de adultos':'premios para niños'} <span>→</span></button>
                  : <button className="primary-button ballot-next-button" disabled={busy||!selections[cat.id]||answered!==orderedVotingCategories.length} onClick={submitVote}>{busy?'Enviando voto…':'Enviar mi votación'} <span>✦</span></button>}
            </div>
            <div className="ballot-save-note"><ShieldCheck size={14}/> Respuesta guardada automáticamente en este dispositivo.</div>
            <button className="save-later-button" onClick={()=>{setPage('home');setMessage('')}}>Guardar y continuar después</button>
            <p className="privacy-note">Puedes regresar para cambiar tus respuestas. Tu voto solo se registra cuando termines las tres etapas y presiones “Enviar mi votación”.</p>
          </>}
        </>
      })()}
    </section>}
    {page==='done' && <section className="done-screen"><div className="done-icon"><PartyPopper size={36}/></div><p className="eyebrow">BOLETA OFICIAL · CONFIRMACIÓN</p><h1>¡Voto<br/><em>registrado!</em></h1><p>Gracias, {selected?.name}. Tus nominaciones quedaron guardadas correctamente.</p><div className="confirmation-ticket"><span>✦ THE PIÑAS FAMILY AWARDS 2026 ✦</span><b>ACCESO A LA GALA</b><small>Tu voto es secreto. Los resultados se revelarán el 25 de diciembre.</small><strong>¡Nos vemos en la alfombra roja!</strong></div><div className="gold-line"/><button className="primary-button" onClick={()=>{setSelected(null);setPage('invitation')}}>Volver a la invitación <span>→</span></button></section>}

    {page==='admin' && <section className="admin-section">
      <button className="back-link" onClick={()=>setPage('invitation')}>← Volver a la invitación</button>
      {!adminSession ? <form className="admin-login" onSubmit={event=>{event.preventDefault();void adminLogin()}}><div className="lock-icon"><LockKeyhole/></div><p className="eyebrow">PANEL PRIVADO</p><h1>Administración</h1><p>Inicia sesión con la cuenta autorizada de Supabase para administrar participantes, nombres y resultados.</p><label>Correo electrónico<input className="admin-input" type="email" autoComplete="username" required value={adminLoginEmail} onChange={event=>setAdminLoginEmail(event.target.value)}/></label><label>Contraseña<input className="admin-input" type="password" autoComplete="current-password" required value={adminLoginPassword} onChange={event=>setAdminLoginPassword(event.target.value)}/></label>{adminError&&<p className="admin-login-error">{adminError}</p>}<button className="primary-button" type="submit" disabled={adminLoginBusy}>{adminLoginBusy?'Verificando…':'Iniciar sesión'}</button></form> : <div className="dashboard">
        <div className="dashboard-head"><div><p className="eyebrow">PANEL PRIVADO</p><h1>Centro de administración</h1></div><button className="logout" onClick={adminLogout}><LogOut size={15}/> Salir</button></div>
        <nav className="admin-menu">
          <button className={adminTab==='resumen'?'active':''} onClick={()=>setAdminTab('resumen')}><ClipboardList size={16}/> Resumen</button>
          <button className={adminTab==='resultados'?'active':''} onClick={()=>setAdminTab('resultados')}><ChartNoAxesCombined size={16}/> Resultados</button>
          <button className={adminTab==='distinciones'?'active':''} onClick={()=>setAdminTab('distinciones')}><Award size={16}/> Distinciones</button>
          <button className={adminTab==='participantes'?'active':''} onClick={()=>setAdminTab('participantes')}><PartyPopper size={16}/> Participantes y fotos</button>
          <button className={adminTab==='premios'?'active':''} onClick={()=>setAdminTab('premios')}><Trophy size={16}/> Premios manuales</button>
          <button className={adminTab==='compartir'?'active':''} onClick={()=>setAdminTab('compartir')}><Link2 size={16}/> Compartir</button>
          <button className={adminTab==='ceremonia'?'active':''} onClick={()=>setAdminTab('ceremonia')}><Film size={16}/> Ceremonia</button>
        </nav>
        {adminTab==='resumen' && <>
          <div className="stats"><div><strong>{counts.voted}</strong><span>Ya votaron</span></div><div><strong>{counts.pending}</strong><span>Pendientes</span></div><div><strong>{eligibleVoters.length}</strong><span>Personas que pueden votar</span></div></div>
          <div className="progress-track"><div style={{width:`${eligibleVoters.length?counts.voted/eligibleVoters.length*100:0}%`}}/></div>
          <div className="dashboard-actions"><h2>Participación por familia</h2><button onClick={async()=>{await loadData();await loadAdminVotes()}}><RefreshCw size={14}/> Actualizar</button></div>
          {grouped.filter(g=>g.people.some(p=>p.can_vote !== false)).map(g=>{const voters=g.people.filter(p=>p.can_vote !== false);return <div className="admin-family" key={g.key}><h3>{g.title} <small>{voters.filter(p=>p.has_voted).length}/{voters.length}</small></h3>{voters.map(p=><div className="admin-person" key={p.id}><span>{p.name}</span><span className={p.has_voted?'status-done':'status-pending'}>{p.has_voted?'✓ Voto recibido':'Pendiente'}</span></div>)}</div>})}
        </>}
        {adminTab==='resultados' && <div className="admin-results">
          <div className="dashboard-actions"><h2>Resultados en tiempo real</h2><button onClick={loadAdminVotes}><RefreshCw size={14}/> Actualizar</button></div>
          <p className="privacy-note">Solo visibles desde esta cuenta administradora. Los votos individuales permanecen anónimos en este resumen.</p>
          <div className="global-winner-note"><b>Asignación global de premios</b><span>Se comparan todas las categorías de adultos y niños juntas para maximizar los votos totales sin repetir ganadores. Las menciones honoríficas se calculan aparte y sí permiten repetir.</span></div>
          {adminLoading ? <div className="loading">Cargando resultados…</div> : categories.map(cat=>{
            const eligible=participants.filter(person=>cat.group_type==='mixed'||person.age_group===cat.group_type)
            const tally=cat.is_manual?[]:eligible.map(person=>({person,total:adminVotes.find(v=>v.category_id===cat.id&&v.candidate_id===person.id)?.total||0})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total||a.person.name.localeCompare(b.person.name,'es'))
            const max=tally[0]?.total||0
            const winner=ceremonyWinners[cat.id]
            return <div className="admin-result-card" key={cat.id}>
              <span className="result-type">{cat.is_manual?'PREMIO MANUAL · SIN VOTACIÓN':cat.group_type==='adult'?'ADULTOS':cat.group_type==='child'?'NIÑOS':'MENCIONES HONORÍFICAS'}</span><h3>{cat.name}</h3>
              {winner ? <div className="admin-assigned-winner"><Trophy size={17}/><span><small>{cat.is_manual?'GANADOR/A ELEGIDO/A POR ADMINISTRACIÓN':'GANADOR/A ASIGNADO/A'}</small><b>{(winner.coWinners || [winner.person]).map(person=>person.name).join(' · ')}</b></span><strong>{cat.is_manual?'Premio manual':winner.total+' votos'+((winner.coWinners?.length||1)>1?' · EMPATE':'')}</strong></div> : <p className="admin-no-winner">Aún no hay ganador asignado con votos.</p>}
              {tally.length===0 ? <p>Aún no hay votos.</p> : tally.map((item,index)=><div className={(winner?.coWinners || (winner ? [winner.person] : [])).some(person=>person.id===item.person.id)?'result-row result-row-winner':'result-row'} key={item.person.id}><div className="result-label">{item.person.photo_url ? <img className="result-avatar" src={item.person.photo_url} alt={item.person.name}/> : <span className="result-avatar initials">{item.person.name.slice(0,1)}</span>}<span>{index+1}. {item.person.name}</span><b>{item.total}</b></div><div className="result-track"><span style={{width:`${max?item.total/max*100:0}%`}}/></div></div>)}
            </div>
          })}
        </div>}
        {adminTab==='distinciones' && <div className="admin-results">
          <div className="dashboard-actions"><h2>Certificados de la familia</h2><button onClick={async()=>{await loadData();await loadAdminVotes()}}><RefreshCw size={15}/> Actualizar resultados</button></div>
          <p className="privacy-note">Los certificados se recalculan con los votos actuales. Puedes revisar las vistas previas durante la votación; las descargas definitivas se habilitan al completar todos los votos.</p>
          <div className="certificate-status-panel">
            <strong>{votingClosed?'✓ VOTACIÓN COMPLETA':'VOTACIÓN EN CURSO'}</strong>
            <span>{counts.voted} de {eligibleVoters.length} votos recibidos · {counts.pending} pendientes</span>
            <div className="progress-track"><div style={{width:voterPercentage+'%'}}/></div>
            {votingClosed?<p>Ya puedes descargar los certificados en PNG o imprimirlos. Si cambia algún resultado, actualiza para generar las versiones nuevas.</p>:<p>Las descargas se activarán automáticamente cuando se reciban los {eligibleVoters.length} votos.</p>}
          </div>
          <div className="certificate-toolbar">
            <button className="primary-button" disabled={!votingClosed||certificateBusy||!certificateRecords.length} onClick={()=>void downloadAllCertificates()}><Download size={17}/>{certificateBusy?'Generando imágenes…':'Descargar todos los certificados (PNG)'}</button>
            <button className="certificate-secondary-button" disabled={!votingClosed||!certificateRecords.length} onClick={()=>window.print()}><Printer size={16}/> Imprimir todos / Guardar PDF</button>
          </div>
          {certificateMessage&&<div className="notice">{certificateMessage}</div>}
          <div className="distinction-override-list">
            <h3>Cómo se calculan las distinciones</h3>
            <p className="privacy-note">Las diez distinciones se calculan automáticamente con los votos actuales. No se asignan ganadores manualmente; los empates se conservan y todas las personas empatadas aparecen en la ceremonia y reciben certificado.</p>
          </div>
          <div className="distinctions-print-area">
            <div className="distinctions-print-heading"><p>THE PIÑAS FAMILY AWARDS · 2026</p><h2>Certificados oficiales</h2><span>Un certificado individual por cada ganador.</span></div>
            {(['Premio principal','Mención honorífica','Mención extraordinaria'] as const).map((kind,kindIndex)=>{
              const records=certificateRecords.filter(record=>record.kind===kind)
              return <section className="certificate-kind-section" key={kind}>
                <div className="certificate-kind-heading"><small>SECCIÓN {kindIndex+1}</small><h2>{kind==='Premio principal'?'Premios principales':kind==='Mención honorífica'?'Menciones honoríficas':'Menciones extraordinarias'}</h2><span>{records.length} certificados</span></div>
                {records.map(record=><article className="certificate-record" key={record.id}>
                  <div className="certificate-download-actions"><span>{record.kind.toLocaleUpperCase('es-MX')}</span><button type="button" disabled={!votingClosed||certificateBusy} onClick={()=>{setCertificateBusy(true);void downloadCertificatePng(record).then(()=>setCertificateMessage('Certificado descargado: '+record.person.name+'.')).catch(error=>setCertificateMessage(error instanceof Error?error.message:'Error al generar el certificado.')).finally(()=>setCertificateBusy(false))}}><Download size={14}/> Descargar PNG</button></div>
                  <div className={'piña-certificate certificate-'+(kindIndex===0?'principal':kindIndex===1?'honorifica':'extraordinaria')}>
                    <span className="certificate-pineapple certificate-pineapple-tl">🍍</span><span className="certificate-pineapple certificate-pineapple-tr">🍍</span>
                    <span className="certificate-pineapple certificate-pineapple-bl">🍍</span><span className="certificate-pineapple certificate-pineapple-br">🍍</span>
                    <div className="certificate-inner-frame">
                      <div className="certificate-kicker">THE PIÑAS FAMILY AWARDS · 2026</div>
                      <div className="certificate-title">CERTIFICATE</div>
                      <div className="certificate-recognition">{record.kind==='Premio principal'?'PREMIO PRINCIPAL':record.kind==='Mención honorífica'?'MENCIÓN HONORÍFICA':'MENCIÓN EXTRAORDINARIA'}</div>
                      {record.person.photo_url?<img className="certificate-person-photo" src={record.person.photo_url} alt={record.person.name}/>:<span className="certificate-person-initial">{record.person.name.split(' ').map(part=>part[0]).slice(0,2).join('').toUpperCase()}</span>}
                      <div className="certificate-recipient">{record.person.name}</div>
                      <div className="certificate-rule"></div>
                      <div className="certificate-award-label">POR RECIBIR EL RECONOCIMIENTO</div>
                      <div className="certificate-award-name">{record.title}</div>
                      <p className="certificate-description">{record.description}</p>
                      <div className="certificate-medal">{kindIndex===0?'🏆':kindIndex===1?'🌟':'🏅'}</div>
                      <div className="certificate-footer"><span>Navidad Piña</span><span>25 de diciembre de 2026</span></div>
                    </div>
                  </div>
                </article>)}
                {!records.length&&<p className="admin-no-winner">Todavía no hay ganadores en esta sección. Los certificados aparecerán conforme se calculen los resultados.</p>}
              </section>
            })}
          </div>
        </div>}
         {adminTab==='premios' && <div className="admin-results">
          <div className="dashboard-actions"><h2>Crear un premio especial</h2><span className="result-type">SIN VOTACIÓN</span></div>
          <p className="privacy-note">Agrega categorías extraordinarias, asigna directamente a la persona ganadora y sube la foto que quieres mostrar al abrir el sobre. Estos premios no aparecen en la boleta.</p>
          <div className="admin-result-card" style={{display:'grid',gap:12}}>
            <label>Nombre del premio<input className="admin-input" value={manualAwardName} onChange={event=>setManualAwardName(event.target.value)} placeholder="Ej. El alma de la Navidad"/></label>
            <label>Descripción (opcional)<textarea className="admin-input" value={manualAwardDescription} onChange={event=>setManualAwardDescription(event.target.value)} placeholder="Una breve descripción del reconocimiento." rows={3}/></label>
            <label>Persona ganadora<select className="admin-input" value={manualAwardWinnerId} onChange={event=>setManualAwardWinnerId(event.target.value)}><option value="">Selecciona a quien gana…</option>{participants.map(person=><option key={person.id} value={person.id}>{person.name} · {familyNames[person.family]||person.family}</option>)}</select></label>
            <label>Foto que aparecerá en la ceremonia<input className="admin-input" type="file" accept="image/*" onChange={event=>setManualAwardPhoto(event.target.files?.[0]||null)}/></label>
            {manualAwardPhoto && <small>{manualAwardPhoto.name}</small>}
            {manualAwardMessage && <div className="notice">{manualAwardMessage}</div>}
            <button className="primary-button" disabled={manualAwardBusy} onClick={createManualAward}>{manualAwardBusy?'Guardando…':'＋ Agregar premio manual'}</button>
          </div>
          <h2>Premios manuales agregados</h2>
          {categories.filter(category=>category.is_manual).length ? categories.filter(category=>category.is_manual).map(category=>{const winner=ceremonyWinners[category.id];return <div className="admin-result-card" key={category.id} style={{display:'flex',alignItems:'center',gap:14}}>{winner?.person.photo_url&&<img src={winner.person.photo_url} alt="" style={{width:72,height:72,objectFit:'cover',borderRadius:12}}/>}<div style={{flex:1}}><h3>{category.name}</h3><p>{category.description}</p><b>{winner?.person.name||'Sin ganador'}</b></div><button onClick={()=>deleteManualAward(category)}><Trash2 size={15}/> Eliminar</button></div>}) : <p className="privacy-note">Todavía no agregas premios manuales.</p>}
        </div>}
        {adminTab==='participantes' && <div className="admin-results photo-manager">
          <div className="dashboard-actions"><h2>Participantes y fotos</h2><button onClick={loadData}><RefreshCw size={14}/> Actualizar</button></div>
          <p className="privacy-note">Aquí puedes editar el nombre completo de cada participante sin cambiar su identificador ni perder sus votos. También administras las fotos oficiales, selfies y recuerdos familiares.</p>
          {photoMessage && <div className="notice">{photoMessage}</div>}
          {grouped.map(g=><div className="admin-family" key={g.key}><h3>{g.title}</h3><div className="photo-grid">{g.people.map(person=><div className="photo-person" key={person.id}>
            {person.photo_url ? <img src={person.photo_url} alt={person.name}/> : <span className="photo-placeholder">{person.name.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span>}
            <b>{person.name}</b>
            <label className="participant-name-editor">Nombre y apellidos<input className="admin-input" value={nameDrafts[person.id]??person.name} onChange={event=>setNameDrafts(current=>({...current,[person.id]:event.target.value}))} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();void saveParticipantName(person)}}}/></label>
            <button type="button" className="save-participant-name" disabled={nameSaveBusy===person.id} onClick={()=>void saveParticipantName(person)}>{nameSaveBusy===person.id?'Guardando…':'Guardar nombre'}</button>
            <label className="photo-upload">{photoBusy===person.id?'Subiendo…':person.photo_url?'Cambiar foto':'Subir foto'}<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" disabled={!!photoBusy} onChange={e=>uploadParticipantPhoto(person,e.target.files?.[0])}/></label>
          </div>)}</div></div>)}
          <div className="submitted-photo-gallery"><h3>Fotos que ha compartido la familia</h3><p className="privacy-note">Desde aquí puedes eliminar fotos o videos que no quieras incluir en el álbum ni en la ceremonia.</p>{photoMessage&&<p className="photo-message" role="status">{photoMessage}</p>}
            {participants.map(person=>{const photos=familyMemoryPhotos.filter(photo=>photo.participant_id===person.id);return <div className="submitted-person" key={person.id}>
              <div className="submitted-person-head">{person.selfie_photo_url?<img src={person.selfie_photo_url} alt=""/>:<span className="photo-placeholder">{person.name.slice(0,1)}</span>}<div><b>{person.name}</b><small>{photos.length} {photos.length===1?'foto familiar':'fotos familiares'} · {person.has_voted?'Ya votó':'Pendiente de votar'}</small></div></div>
              <label className="photo-upload extra-memory-upload">{memoryUploadBusy===person.id?'Subiendo fotos…':'＋ Agregar más fotos'}<input type="file" accept="image/png,image/jpeg,image/webp,image/heic" multiple disabled={!!memoryUploadBusy} onChange={e=>{void uploadExtraFamilyPhotos(person,e.target.files);e.currentTarget.value=''}}/></label>
              <div className="submitted-photos">{person.selfie_photo_url&&<figure><img src={person.selfie_photo_url} alt={'Selfie de '+person.name}/><figcaption>Su foto para la boleta</figcaption></figure>}
                {photos.map(photo=><figure key={photo.id}><div className="submitted-memory-preview">{photo.mediaType==='video'?<video src={photo.url} controls preload="metadata"/>:<img src={photo.url} alt={'Recuerdo familiar de '+person.name}/>}</div><figcaption>Foto familiar · {person.name}</figcaption><button type="button" className="memory-delete-button" disabled={!!memoryDeleteBusy} onClick={()=>void deleteFamilyMemoryPhoto(photo)}><Trash2 size={13}/>{memoryDeleteBusy===photo.id?'Eliminando…':'Eliminar recuerdo'}</button></figure>)}
                {!person.selfie_photo_url&&!photos.length&&<p className="privacy-note">Aún no ha compartido fotos.</p>}
              </div>
            </div>})}
          </div>
        </div>}
        {adminTab==='compartir' && <div className="share-panel">
          <div className="lock-icon"><Link2/></div><p className="eyebrow">INVITACIÓN A VOTAR</p><h2>Comparte la boleta familiar</h2>
          <p>Envía este enlace al grupo familiar. Cada persona entra, elige su nombre y registra su voto. No necesitan cuenta de administrador.</p>
          <div className="share-url">{window.location.origin}{window.location.pathname}</div><p className="privacy-note">El enlace abre primero la invitación de Navidad Piña y después permite entrar a la boleta.</p>
          <button className="primary-button" onClick={copyVotingLink}><Copy size={16}/> {copied?'¡Enlace copiado!':'Copiar enlace para compartir'}</button>
          <div className="album-share-divider"><span>✦</span></div>
          <p className="eyebrow">ÁLBUM DE RECUERDOS</p><h3>Comparte todas las fotografías</h3>
          <p>Cualquier persona que tenga este segundo enlace podrá ver y descargar las fotos familiares, sin iniciar sesión.</p>
          <div className="share-url">{window.location.origin}{window.location.pathname}?album=1</div>
          <button className="primary-button album-share-button" onClick={copyAlbumLink}><Copy size={16}/> {albumCopied?'¡Enlace del álbum copiado!':'Copiar enlace del álbum'}</button>
          <p className="privacy-note">Este enlace abre únicamente la votación. Tu panel se abre desde tu enlace privado de administración.</p>
        </div>}
        {adminTab==='ceremonia' && <div className="share-panel ceremony-panel">
          <div className="lock-icon"><Film/></div><p className="eyebrow">NOCHE DE NAVIDAD · 25 DIC 2026</p><h2>La presentación de los ganadores</h2>
          <p>La ceremonia puede generarse automáticamente con los resultados: cada categoría se revela con animación, retrato del ganador, confeti y un cierre con todos los premios. No necesitas editar ni subir un video.</p>
          <div className="ceremony-preflight">
            <div className="ceremony-orb">✦</div>
            <p className="eyebrow">UNA NOCHE · TREINTA ESTRELLAS · MUCHOS RECUERDOS</p>
            <h3>Que comience <em>la gala</em></h3>
            <p>Una presentación en vivo a pantalla completa: apertura, recuerdos familiares, sobres dorados, revelaciones con sonido y un gran final. No necesitas subir ningún video.</p>
            <div className="ceremony-facts"><span>✦ {categories.length} categorías</span><span>✦ {familyMemoryPhotos.length} recuerdos</span><span>✦ Resultados en vivo</span></div>
          </div>
          <div className="ceremony-memory-wrap ceremony-montage">
            <h3 className="montage-title">Nuestra familia, nuestros momentos</h3>
            <p className="privacy-note">Un recorrido visual con las fotografías que compartieron. Estas imágenes no aparecen en la boleta pública.</p>
            {familyMemoryPhotos.length ? <div className="memory-cinema-grid">{familyMemoryPhotos.map((photo,i)=><figure key={photo.id} style={{animationDelay:(i%12)*.12+"s"}}><img src={photo.url} alt={"Recuerdo familiar de "+photo.name}/><figcaption>{photo.name}</figcaption></figure>)}</div> : <p className="memory-empty">Cuando la familia comparta fotos, aparecerán aquí para el montaje.</p>}
            <div className="official-portraits">{participants.filter(person=>person.photo_url).map(person=><div key={person.id}><img src={person.photo_url||""} alt={person.name}/><span>{person.name}</span></div>)}</div>
          </div>
          {ceremonyMessage&&<div className="notice">{ceremonyMessage}</div>}
          <div className="winner-presentation cinematic-presentation">
            <p className="eyebrow">REVELACIÓN DE GANADORES</p><h3>Y los premios son para…</h3>
            {presentationIndex < 0 ? <p>Inicia la gala. Primero veremos los recuerdos de la familia; después, cada premio aparecerá dentro de un sobre dorado.</p> : presentationIndex === 0 ? <div className="memory-montage-playback"><p className="eyebrow">ANTES DE LOS PREMIOS…</p><h2>Esto es lo que nos une</h2><p className="montage-subtitle">Nuestra familia · Navidad Piña 2026</p>{familyMemoryPhotos.length ? <div className="memory-cinema-grid">{familyMemoryPhotos.map((photo,i)=><figure key={photo.id} style={{animationDelay:(i%15)*.16+"s"}}><img src={photo.url} alt={"Recuerdo familiar de "+photo.name}/><figcaption>{photo.name}</figcaption></figure>)}</div> : <p className="memory-empty">Los mejores recuerdos todavía están por compartirse.</p>}<p className="final-thanks">Una familia. Muchas personalidades. Cero humildad.</p></div> : presentationIndex <= categories.length ? (()=>{
              const cat = categories[presentationIndex-1]
              const winner = cat ? ceremonyWinners[cat.id] : null
              return <div className="envelope-stage" key={cat?.id || presentationIndex}>
                <span className="winner-category">{cat?.name || 'Premio especial'}</span>
                {!envelopeOpen ? <button className="gold-envelope" onClick={()=>{playCeremonySound('open');setEnvelopeOpen(true)}} aria-label="Abrir sobre del premio"><span className="envelope-seal">✦</span><b>ABRIR SOBRE</b><small>THE PIÑAS ACADEMY</small></button> : winner ? <div className="winner-reveal"><span className="winner-category">Y EL PREMIO ES PARA…</span><div className="co-winner-reveal">{(winner.coWinners||[winner.person]).map(person=><div key={person.id}>{person.photo_url?<img src={person.photo_url} alt={person.name}/>:<span className="winner-placeholder">{person.name.slice(0,1)}</span>}<h2>{person.name}</h2></div>)}</div></div> : <div className="winner-reveal"><h2>Sin votos todavía</h2><p>Esta categoría no recibió nominaciones.</p></div>}
              </div>
            })() : <div className="grand-finale"><div className="confetti-burst">{Array.from({length:42},(_,i)=><i key={i} style={{left:`${(i*37)%100}%`,animationDelay:`${(i%10)*.12}s`}}/>)}</div><p className="eyebrow">THE PIÑAS FAMILY AWARDS · 2026</p><h2>¡Y estos son<br/><em>nuestros ganadores!</em></h2><div className="final-winners">{categories.map(cat=>{const winner=ceremonyWinners[cat.id];return winner?<div className="final-winner" key={cat.id}><div className="final-winner-people">{(winner.coWinners||[winner.person]).map(person=><span key={person.id}>{person.photo_url?<img src={person.photo_url} alt=""/>:<i className="final-initial">{person.name.slice(0,1)}</i>}<b>{person.name}</b></span>)}</div><div><small>{cat.name}</small></div></div>:null})}</div><p className="final-thanks">Una familia. Muchas personalidades. Cero humildad.</p></div>}
            <div className="winner-controls">
              <p className="privacy-note">La gala ahora se controla manualmente: tú decides cuándo revelar cada premio.</p>
              <button className="primary-button" onClick={()=>{setAutoPlayCeremony(false);setPresentationIndex(0);setNomineesShown(false);setCategoryQuestionShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false);setCeremonyFullscreen(true);startCeremonyMusic();playCeremonySound('start');if(document.documentElement.requestFullscreen){void document.documentElement.requestFullscreen().catch(()=>{})}}}>
                <Play size={17}/> Iniciar gala a pantalla completa <span>→</span>
              </button>
              <button className="save-later-button" onClick={()=>{setPresentationIndex(-1);setNomineesShown(false);setCategoryQuestionShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false);setCeremonyFullscreen(false);setAutoPlayCeremony(false);stopCeremonyMusic()}}>Reiniciar presentación</button>
            </div>
          </div>
        </div>}
        {adminError&&<div className="notice error"><AlertCircle size={16}/>{adminError}</div>}
      </div>}
    </section>}

    {adminSession && ceremonyFullscreen && <section className={`award-cinema ${envelopeOpen ? "award-envelope-is-open" : ""}`} role="dialog" aria-modal="true" aria-label="Presentación de premios">
      <div className="award-cinema-stars" aria-hidden="true"/>
      <header className="award-cinema-top"><span>🍍 THE PIÑAS FAMILY AWARDS</span><span>2026 · NAVIDAD PIÑA</span></header>
      {presentationIndex === 0 ? <div className="award-welcome-opening">
        <div className="welcome-light welcome-light-one"/><div className="welcome-light welcome-light-two"/>
        <p className="award-cinema-kicker">NAVIDAD PIÑA PRESENTA</p><div className="welcome-trophy">🏆</div>
        <p className="welcome-overline">BIENVENIDOS A LA GRAN NOCHE</p>
        <h1>THE PIÑAS<br/><em>FAMILY AWARDS</em></h1><div className="welcome-divider"><span>✦</span></div>
        <p className="welcome-year">DOS MIL VEINTISÉIS · EDICIÓN DE NAVIDAD</p>
        <p className="welcome-copy">Esta noche celebramos las ocurrencias, las historias y a las grandes estrellas que hacen única a esta familia.</p>
        <p className="welcome-motto">UNA FAMILIA · MUCHAS PERSONALIDADES · CERO HUMILDAD</p>
      </div> : presentationIndex === 1 ? <div className="award-memory-opening">
        <p className="award-cinema-kicker">ANTES DE LOS PREMIOS…</p><h1>Una familia, mil recuerdos</h1><p className="award-memory-subtitle">Navidad Piña · 2026</p>
        {familyMemoryPhotos.length ? <div className="award-memory-grid">{familyMemoryPhotos.slice(0,4).map((photo,index)=><figure key={photo.id} style={{animationDelay:String(index*.35)+'s'}}><img src={photo.url} alt={"Recuerdo familiar de "+photo.name}/><figcaption>{photo.name}</figcaption></figure>)}</div> : <p className="award-memory-empty">Los recuerdos de nuestra familia aparecerán aquí cuando todos compartan sus fotos.</p>}
        <p className="award-memory-closing">Una familia. Muchas personalidades. Cero humildad.</p>
      </div> : presentationIndex < ceremonyFinalIndex ? (() => {
        const item = ceremonyFlow[presentationIndex-2]
        if (item.type === 'section') return <div className="award-section-opening" key={presentationIndex}>
          <p className="award-cinema-kicker">THE PIÑAS FAMILY AWARDS · 2026</p><div className="section-opening-icon">{item.icon}</div>
          <p className="section-opening-label">LA GALA CONTINÚA</p><h1>{item.title}</h1><div className="welcome-divider"><span>✦</span></div>
          <p className="section-opening-subtitle">{item.subtitle}</p>
          <p className="section-opening-count">{ceremonyFlow.slice(0,presentationIndex-2).filter(step=>step.type==='category').length} premios presentados · {ceremonyFlow.filter(step=>step.type==='category').length} en total</p>
        </div>
        if (item.type === 'memory') {
          const memoryPage = ceremonyFlow.slice(0,presentationIndex-2).filter(step=>step.type==='memory').length + 1
          const photos = familyMemoryPhotos.slice(memoryPage*4,(memoryPage+1)*4)
          return <div className="award-memory-opening" key={presentationIndex}>
            <p className="award-cinema-kicker">UN RECUERDO ENTRE PREMIOS</p><h1>Y seguimos creando historias</h1><p className="award-memory-subtitle">Nuestra familia · Navidad Piña 2026</p>
            <div className="award-memory-grid">{photos.map((photo,index)=><figure key={photo.id} style={{animationDelay:String(index*.35)+'s'}}><img src={photo.url} alt={"Recuerdo familiar de "+photo.name}/><figcaption>{photo.name}</figcaption></figure>)}</div>
            <p className="award-memory-closing">Lo mejor de esta familia es todo lo que vivimos juntos.</p>
          </div>
        }
        if (item.type === 'distinctions') return <div className="award-extraordinary-screen" key="extraordinary-distinctions">
          <p className="award-cinema-kicker">THE PIÑAS FAMILY AWARDS · 2026</p><h1>Distinciones extraordinarias</h1>
          <p className="award-extraordinary-subtitle">Diez reconocimientos especiales · Una sola pantalla · Revelados uno por uno</p>
          <div className="award-extraordinary-grid">{resolvedDistinctions.map((distinction,index)=>{
            const isRevealed=index<=revealedDistinctionIndex, isCurrent=index===revealedDistinctionIndex
            return <div className={'award-extraordinary-card'+(isRevealed?' is-revealed':'')+(isCurrent?' is-current':'')} key={distinction.id}>
              <small>DISTINCIÓN {index+1}</small><h2>{distinction.title}</h2>
              {isRevealed ? <div className="award-extraordinary-winner">{distinction.winners.map(person=><span className={distinction.winners.length>1?'award-extraordinary-co-winner':''} key={person.id}>{(person.photo_url||person.selfie_photo_url)?<img src={person.photo_url||person.selfie_photo_url||undefined} alt={person.name}/>:<i>{person.name.slice(0,1)}</i>}<b>{person.name}</b></span>)}</div> : <div className="award-extraordinary-hidden">✦ <span>POR REVELAR</span></div>}
            </div>
          })}</div>
          <p className="award-extraordinary-progress">{Math.max(0,revealedDistinctionIndex+1)} de {resolvedDistinctions.length} distinciones reveladas</p>
          {revealedDistinctionIndex<resolvedDistinctions.length-1 ? <button className="award-extraordinary-next" onClick={()=>{setRevealedDistinctionIndex(index=>index+1);playCeremonySound('reveal')}}>{revealedDistinctionIndex<0?'Revelar primera distinción':'Revelar siguiente distinción'} →</button> : <p className="award-extraordinary-complete">¡Todas las distinciones han sido reveladas!</p>}
        </div>
        const cat = item.category
        const winner = ceremonyWinners[cat.id]
        const person = winner?.person
        const coWinners = winner?.coWinners || (person ? [person] : [])
        const categoryNumber = ceremonyFlow.slice(0,presentationIndex-2).filter(step=>step.type==='category').length+1
        const categoryTotal = ceremonyFlow.filter(step=>step.type==='category').length
        return <div className="award-cinema-content award-category-with-memories" key={cat.id}>
          {familyMemoryPhotos.length > 0 && <div className="award-floating-memories" aria-hidden="true">{Array.from({length:Math.min(8,familyMemoryPhotos.length)},(_,index)=>familyMemoryPhotos[(Math.max(0,presentationIndex)*8+index)%familyMemoryPhotos.length]).map((photo,index)=><figure key={photo.id} className={`floating-memory floating-memory-${index+1}`}><img src={photo.url} alt=""/></figure>)}</div>}
          <p className="award-cinema-kicker">CATEGORÍA {categoryNumber} DE {categoryTotal}</p><div className="award-cinema-rule"><span>✦</span></div>
          <h1 className="award-cinema-category">{cat.name}</h1>
          {cat.description && <p className="award-category-description">{cat.description}</p>}
          {!categoryQuestionShown ? <div className="award-nominees-stage award-question-stage">
            <p className="award-nominees-kicker">CATEGORÍA {categoryNumber} · LA PREGUNTA</p>
            <h2>{cat.name}</h2>
            {cat.description && <p className="award-category-description">{cat.description}</p>}
            <p className="award-question-prompt">¿Quién se llevará este premio?</p>
            <button className="award-nominees-next" onClick={()=>{setCategoryQuestionShown(true);playCeremonySound('open')}}>Siguiente →</button>
          </div> : !nomineesShown ? <div className="award-nominees-stage">
            <p className="award-nominees-kicker">LOS NOMINADOS</p>
            <h2>Y los nominados son…</h2>
            <div className="award-nominees-grid">
              {(ceremonyNominees[cat.id] || []).map(nominee => {
                const photo = nominee.photo_url || nominee.selfie_photo_url
                return <div className="award-nominee-card" key={nominee.id}>
                  <div className="award-nominee-photo">{photo ? <img src={photo} alt={nominee.name}/> : <span>{nominee.name.slice(0,1)}</span>}</div>
                  <h3>{nominee.name}</h3>
                </div>
              })}
            </div>
            {(ceremonyNominees[cat.id] || []).length === 0 && <p className="award-nominees-empty">Todavía no hay nominaciones para esta categoría.</p>}
            <button className="award-nominees-next" onClick={()=>{setNomineesShown(true);playCeremonySound('open')}}>Ver el sobre número 1 →</button>
          </div> : !envelopeOpen ? <div className="award-suspense">
            <p>Y EL PREMIO ES PARA…</p><h2>¿Quién será la estrella?</h2>
            <button type="button" className="award-envelope" onClick={()=>{setEnvelopeOpen(true);setWinnerPhotoFlipped(false);playCeremonySound('reveal')}} aria-label="Abrir sobre número 1"><span className="award-envelope-seal">✦</span><b>SOBRE NÚMERO 1</b><small>THE PIÑAS AWARDS</small><strong>1</strong></button>
            <button type="button" className="award-open-envelope-action" onClick={()=>{setEnvelopeOpen(true);setWinnerPhotoFlipped(false);playCeremonySound('reveal')}}>ABRIR EL SOBRE Y REVELAR GANADOR →</button>
          </div> : winner ? <div className="award-winner-stage">
            <div className="award-confetti-burst" aria-hidden="true">{Array.from({length:72},(_,i)=><i key={i} style={{left:String((i*37)%100)+'%',top:String((i*17)%28)+'%',animationDelay:String((i%14)*.035)+'s'}}/>)}</div>
            <p className="award-winner-intro">EL PREMIO ES PARA</p>
            <div className={"award-winner-photos "+(coWinners.length>1?'award-winner-photos-tied':'')}>
              {coWinners.map((coWinner,index)=>{
                const photo=coWinner.photo_url || coWinner.selfie_photo_url
                return <div className="award-winner-person" key={coWinner.id || coWinner.name}>
                  <div className="award-winner-photo">
                    {photo ? <img src={photo} alt={coWinner.name}/> : <span className="award-winner-initial">{coWinner.name.slice(0,1)}</span>}
                  </div>
                  <h2>{coWinner.name}</h2>
                </div>
              })}
            </div>
          </div> : <div className="award-winner-stage"><div className="award-confetti-burst" aria-hidden="true">{Array.from({length:72},(_,i)=><i key={i} style={{left:String((i*37)%100)+'%',top:String((i*17)%28)+'%',animationDelay:String((i%14)*.035)+'s'}}/>)}</div><p>ESTA CATEGORÍA</p><h2>No recibió votos</h2></div>}
        </div>
      })() : <div className="award-grand-finale">
        <p className="award-cinema-kicker">THE PIÑAS FAMILY AWARDS · 2026</p><h1>¡Una familia de estrellas!</h1>
        <div className="award-finale-grid">{ceremonyFlow.filter((step):step is {type:'category';category:Category}=>step.type==='category').map(({category})=>{const w=ceremonyWinners[category.id];return w?<div key={category.id}><small>{category.name}</small><b>{(w.coWinners||[w.person]).map(person=>person.name).join(' · ')}</b></div>:null})}</div>
        <p>Una familia. Muchas personalidades. Cero humildad.</p>
      </div>}
      <footer className="award-cinema-controls">
        <button disabled={presentationIndex<=0} onClick={()=>{setPresentationIndex(i=>i-1);setNomineesShown(false);setCategoryQuestionShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false)}}>← Anterior</button>
        {presentationIndex===0 ? <button className="award-control-main" onClick={()=>{setPresentationIndex(1);setEnvelopeOpen(false);playCeremonySound('open')}}>Ver nuestros recuerdos →</button> : presentationIndex===1 ? <button className="award-control-main" onClick={()=>{setPresentationIndex(2);setNomineesShown(false);setCategoryQuestionShown(false);setEnvelopeOpen(false);playCeremonySound('open')}}>Comenzar la gala →</button> : presentationIndex<ceremonyFinalIndex && (ceremonyFlow[presentationIndex-2]?.type==='section' || ceremonyFlow[presentationIndex-2]?.type==='memory') ? <button className="award-control-main" onClick={()=>{if(ceremonyFlow[presentationIndex-1]?.type==='distinctions')setRevealedDistinctionIndex(-1);setPresentationIndex(i=>i+1);setNomineesShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false);playCeremonySound('open')}}>Continuar →</button> : presentationIndex<ceremonyFinalIndex && ceremonyFlow[presentationIndex-2]?.type==='distinctions' ? revealedDistinctionIndex>=resolvedDistinctions.length-1 ? <button className="award-control-main" onClick={()=>{setPresentationIndex(i=>i+1);playCeremonySound('open')}}>Ver gran final →</button> : null : presentationIndex<ceremonyFinalIndex && envelopeOpen ? <button className="award-control-main" onClick={()=>{setPresentationIndex(i=>i+1);setNomineesShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false);playCeremonySound('open')}}>Siguiente →</button> : null}
        <button className="award-exit" onClick={()=>{setCeremonyFullscreen(false);setPresentationIndex(-1);setNomineesShown(false);setEnvelopeOpen(false);setWinnerPhotoFlipped(false);stopCeremonyMusic();if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{})}}>Salir de pantalla completa ✕</button>
      </footer>
    </section>}
    <footer><span>✦</span> THE PIÑAS FAMILY AWARDS 2026 <span>✦</span></footer>
  </main>
}

let ceremonyMusicContext: AudioContext | null = null
let ceremonyMusicMaster: GainNode | null = null
let ceremonyMusicTimer: number | null = null
function startCeremonyMusic() {
  try {
    if (ceremonyMusicContext) { if (ceremonyMusicContext.state === 'suspended') void ceremonyMusicContext.resume(); return }
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    const master = ctx.createGain()
    master.gain.setValueAtTime(.0001,ctx.currentTime); master.gain.exponentialRampToValueAtTime(.12,ctx.currentTime+2.8); master.connect(ctx.destination)
    ceremonyMusicContext=ctx; ceremonyMusicMaster=master
    const progression=[
      {pad:[130.81,164.81,196,246.94],melody:[392,493.88,587.33,493.88]},
      {pad:[110,130.81,164.81,196],melody:[329.63,392,493.88,392]},
      {pad:[87.31,110,130.81,164.81],melody:[261.63,329.63,392,329.63]},
      {pad:[98,123.47,146.83,196],melody:[293.66,369.99,440,369.99]}
    ]
    let bar=0
    const playBar=()=>{
      if(!ceremonyMusicContext || !ceremonyMusicMaster)return
      const now=ctx.currentTime,chord=progression[bar%progression.length]
      chord.pad.forEach((frequency,index)=>{
        const osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter()
        osc.type=index===0?'sine':'triangle';osc.frequency.value=frequency;filter.type='lowpass';filter.frequency.value=850
        gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(index===0?.035:.014,now+.9);gain.gain.setValueAtTime(index===0?.035:.014,now+3.1);gain.gain.exponentialRampToValueAtTime(.0001,now+3.9)
        osc.connect(filter);filter.connect(gain);gain.connect(master);osc.start(now);osc.stop(now+4)
      })
      chord.melody.forEach((frequency,index)=>{
        const at=now+index*.78+.25,osc=ctx.createOscillator(),gain=ctx.createGain()
        osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.022,at+.045);gain.gain.exponentialRampToValueAtTime(.0001,at+.72)
        osc.connect(gain);gain.connect(master);osc.start(at);osc.stop(at+.75)
      })
      bar++
    }
    playBar();ceremonyMusicTimer=window.setInterval(playBar,4000)
  } catch { /* El navegador puede limitar la reproducción automática. */ }
}
function stopCeremonyMusic() {
  if(ceremonyMusicTimer!==null){window.clearInterval(ceremonyMusicTimer);ceremonyMusicTimer=null}
  if(!ceremonyMusicContext || !ceremonyMusicMaster)return
  const ctx=ceremonyMusicContext;ceremonyMusicMaster.gain.cancelScheduledValues(ctx.currentTime);ceremonyMusicMaster.gain.setTargetAtTime(.0001,ctx.currentTime,.35)
  window.setTimeout(()=>{void ctx.close();ceremonyMusicContext=null;ceremonyMusicMaster=null},1600)
}

function playCeremonySound(kind: 'start'|'open'|'reveal'|'chime') {
  try {
    const AudioCtor = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtor) return
    const ctx = new AudioCtor()
    const now = ctx.currentTime
    const notes = kind === 'start' ? [392,523,659,784] : kind === 'reveal' ? [523,659,784,1046] : kind === 'open' ? [330,440,554] : [659,784]
    notes.forEach((frequency,index) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain()
      osc.type = 'sine'; osc.frequency.value = frequency
      const at = now + index * ((kind === 'start' || kind === 'reveal') ? .16 : .09)
      gain.gain.setValueAtTime(.0001,at); gain.gain.exponentialRampToValueAtTime(kind === 'reveal' ? .11 : .065,at+.035); gain.gain.exponentialRampToValueAtTime(.0001,at+.62)
      osc.connect(gain); gain.connect(ctx.destination); osc.start(at); osc.stop(at+.65)
    })
    window.setTimeout(()=>{void ctx.close()},1800)
  } catch { /* Audio sujeto a permisos del navegador. */ }
}
function Pineapple(){return <span className="pineapple" aria-hidden="true">🍍</span>}