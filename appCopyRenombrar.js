import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-auth.js";
import { getDatabase, ref, update, get, onValue, remove, push } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-database.js";

const firebaseConfig = {
    apiKey: "rellenar_aqui_con_tu_apikey",
    authDomain: "rellenar_aqui_con_tu_authdomain",
    databaseURL: "rellenar_aqui_con_tu_databaseurl",
    projectId: "rellena",
    storageBucket: "rellena",
    messagingSenderId: "rellena",
    appId: "rellena",
    measurementId: "rellena"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

/* DOM refs */
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const loginCard = document.getElementById("loginCard");
const mainApp = document.getElementById("mainApp");
const adminPanel = document.getElementById("adminPanel");
const userInfo = document.getElementById("userInfo");
const searchInput = document.getElementById("searchInput");
const fileInput = document.getElementById("fileInput");
const clearBtn = document.getElementById("clearBtn");
const exportBtn = document.getElementById("exportBtn");
const roleLabel = document.getElementById("roleLabel");
const thead = document.getElementById("thead");
const tbody = document.getElementById("tbody");
const countTotal = document.getElementById("countTotal");
const countFiltered = document.getElementById("countFiltered");
const lastUpdateEl = document.getElementById("lastUpdate");
const filterSelect = document.getElementById("filterSelect");
const filterColumn = document.getElementById("filterColumn");
const pageInfo = document.getElementById("pageInfo");
const prevPage = document.getElementById("prevPage");
const nextPage = document.getElementById("nextPage");
const rowsPerPageSel = document.getElementById("rowsPerPage");
const excelStatus = document.getElementById("excelStatus");
const responsablesLista = document.getElementById("responsablesLista");

let currentUser = null;
let currentUserRole = "usuario";
let allData = [];
let displayedData = [];
let listaResponsables = [];

let currentPage = 1;
let rowsPerPage = parseInt(rowsPerPageSel.value || 10);


function show(el) {
    if (!el) return;
    el.classList.remove("hidden");
    el.style.display = "";
}

function hide(el) {
    if (!el) return;
    el.classList.add("hidden");
    el.style.display = "none";
}
function sanitizeKey(str){ return String(str).trim().replace(/[.#$/\[\]]/g,'').replace(/\//g,'-').replace(/\s+/g,'_'); }

function makeUniqueId(){ if(typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID(); return Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9); }

/* LOGIN */
loginBtn.addEventListener('click', async ()=>{ const email = document.getElementById('email').value.trim(); const pass = document.getElementById('password').value.trim(); if(!email||!pass) return alert('Completá email y contraseña'); try{ await signInWithEmailAndPassword(auth, email, pass);}catch(e){ document.getElementById('loginError').textContent = 'Error de login: '+e.message; }});
logoutBtn.addEventListener('click', ()=>signOut(auth));

onAuthStateChanged(auth, async (user)=>{ currentUser = user; if(!user){ show(loginCard); hide(mainApp); hide(logoutBtn); currentUserRole='usuario'; userInfo.textContent='No has iniciado sesión.'; roleLabel.textContent=''; return; } hide(loginCard); show(mainApp); show(logoutBtn); userInfo.textContent = user.email; await detectRole(); startRealtime(); iniciarResponsables(); });

async function detectRole(){ try{ const r = ref(db, 'roles/'+currentUser.uid); const snap = await get(r); if(snap && snap.exists()) currentUserRole = snap.val().rol || 'usuario'; else currentUserRole='usuario'; }catch(e){ currentUserRole='usuario'; } roleLabel.textContent = 'Rol: '+currentUserRole; if(currentUserRole==='admin') show(adminPanel); else hide(adminPanel); }

/* RESPONSABLES DINAMICOS */
function iniciarResponsables(){ const r = ref(db,'config/responsables'); onValue(r, snap=>{ const val = snap.val() || {}; listaResponsables = Object.values(val); renderListaResponsables(val); renderTable(); }); }
function renderListaResponsables(obj){ responsablesLista.innerHTML=''; Object.entries(obj).forEach(([key, nombre])=>{ const div = document.createElement('div'); const span = document.createElement('span'); span.textContent = nombre; const btnDel = document.createElement('button'); btnDel.className='btn small'; btnDel.textContent='Eliminar'; btnDel.style.background='#d9534f'; btnDel.style.marginLeft='8px'; btnDel.onclick = async ()=>{ if(!confirm('Eliminar '+nombre+' ?')) return; await remove(ref(db,'config/responsables/'+key)); }; div.appendChild(span); div.appendChild(btnDel); responsablesLista.appendChild(div); }); }
document.getElementById('addRespBtn').addEventListener('click', async ()=>{ if(currentUserRole!=='admin') return alert('Solo admin'); const nuevo = document.getElementById('newResponsable').value.trim(); if(!nuevo) return; await push(ref(db,'config/responsables'), nuevo); document.getElementById('newResponsable').value=''; });

/* REALTIME */
function startRealtime(){ const expRef = ref(db,'expedientes'); onValue(expRef, snap=>{ const val = snap.val() || {}; allData = Object.entries(val).map(([id,obj])=>({ id, ...obj })); allData.sort((a,b)=> String(a.numero||'').localeCompare(String(b.numero||'')) || String(a.id).localeCompare(String(b.id)) ); updateCounts(); applySearch(); }, err=>{ console.error('Realtime error:', err); alert('No se pudo conectar a la base en tiempo real: '+(err&&err.message)); }); const metaRef = ref(db,'metadata/lastUpdate'); onValue(metaRef, snap=>{ lastUpdateEl.textContent = 'Última actualización: '+(snap.val()||'-'); }); }

/* SEARCH/FILTER/PAGINATION */
searchInput.addEventListener('input', ()=>{ currentPage=1; applySearch(); }); filterSelect.addEventListener('change', ()=>{ currentPage=1; applySearch(); }); filterColumn.addEventListener('change', ()=>{ currentPage=1; applySearch(); }); rowsPerPageSel.addEventListener('change', ()=>{ rowsPerPage = parseInt(rowsPerPageSel.value); currentPage=1; renderTable(); });
function updateCounts(){ countTotal.textContent = `Total: ${allData.length}`; }
function applySearch(){ const q = (searchInput.value||'').toLowerCase().trim(); const filter = filterSelect.value; const col = filterColumn.value; displayedData = allData.filter(item=>{ if(filter==='tildados' && !item.marcado) return false; if(filter==='no_tildados' && item.marcado) return false; if(!q) return true; if(col==='todos'){ return Object.values(item).some(v=> String(v).toLowerCase().includes(q)); } else { const v = item[col] ?? item[sanitizeKey(col)] ?? ''; return String(v).toLowerCase().includes(q); } }); countFiltered.textContent = `Filtrados: ${displayedData.length}`; renderTable(); }

/* RENDER TABLE */
function renderTable(){ thead.innerHTML=''; tbody.innerHTML=''; if(displayedData.length===0){ pageInfo.textContent = `Página 0 de 0`; return; } const totalPages = Math.max(1, Math.ceil(displayedData.length/rowsPerPage)); if(currentPage>totalPages) currentPage = totalPages; const start = (currentPage-1)*rowsPerPage; const pageRows = displayedData.slice(start, start+rowsPerPage); let th = '<tr><th>✓</th><th>Año</th><th>Número</th><th>Carátula</th><th>Juzgado</th><th>Última actualización</th><th>Responsable</th><th>Comentario</th><th>Acciones</th></tr>'; thead.innerHTML = th; const dupMap = {}; allData.forEach(r=>{ const key = String(r.numero ?? '').trim(); if(!key) return; dupMap[key] = (dupMap[key]||0)+1; }); pageRows.forEach(row=>{ const tr = document.createElement('tr'); if(row.marcado) tr.classList.add('highlight'); const safeResp = (row.responsable || '').replace(/\s+/g,'_'); if(safeResp) tr.classList.add('resp-'+safeResp); const numeroVal = String(row.numero ?? '').trim(); const isDup = numeroVal && (dupMap[numeroVal] > 1); if(isDup) tr.classList.add('duplicate'); const tdChk = document.createElement('td'); const cb = document.createElement('input'); cb.type='checkbox'; cb.checked = !!row.marcado; cb.addEventListener('change', async ()=>{ if(!currentUser){ alert('Iniciá sesión'); cb.checked = !cb.checked; return;} await marcar(row.id, cb.checked, row.responsable || '', row.otro || ''); }); tdChk.appendChild(cb); tr.appendChild(tdChk); tr.appendChild(tdCell(row['Año'] || row['año'] || '')); tr.appendChild(tdCell(row['numero'] || row['Numero'] || '')); tr.appendChild(tdCell(row['Caratula'] || row['Carátula'] || '')); tr.appendChild(tdCell(row['Juzgado'] || row['juzgado'] || '')); tr.appendChild(tdCell(row.actualizado ? new Date(row.actualizado).toLocaleString() : '')); const tdResp = document.createElement('td'); const sel = document.createElement('select'); const optEmpty = document.createElement('option'); optEmpty.value=''; optEmpty.textContent='—'; sel.appendChild(optEmpty); listaResponsables.forEach(r=>{ const opt = document.createElement('option'); opt.value = r; opt.textContent = r; if(r === row.responsable) opt.selected = true; sel.appendChild(opt); }); if(!listaResponsables.includes('Otro')){ const o = document.createElement('option'); o.value='Otro'; o.textContent='Otro'; if(row.responsable==='Otro') o.selected=true; sel.appendChild(o); } const inputOtro = document.createElement('input'); inputOtro.placeholder='Otro...'; inputOtro.className='inline-input'; inputOtro.style.display = row.responsable === 'Otro' ? '' : 'none'; inputOtro.value = row.otro || ''; sel.addEventListener('change', async ()=>{ if(!currentUser){ alert('Iniciá sesión'); sel.value = row.responsable || ''; return; } inputOtro.style.display = sel.value === 'Otro' ? '' : 'none'; const otro = sel.value === 'Otro' ? inputOtro.value : ''; await marcar(row.id, !!row.marcado, sel.value, otro); }); inputOtro.addEventListener('blur', async ()=>{ if(sel.value === 'Otro'){ await marcar(row.id, !!row.marcado, 'Otro', inputOtro.value); } }); tdResp.appendChild(sel); tdResp.appendChild(inputOtro); tr.appendChild(tdResp); const tdCom = document.createElement('td'); const inp = document.createElement('input'); inp.className='inline-input'; inp.value = row.comentario || ''; inp.addEventListener('blur', async ()=>{ if(!currentUser){ alert('Iniciá sesión'); return; } await updateComentario(row.id, inp.value); }); tdCom.appendChild(inp); tr.appendChild(tdCom); const tdAcc = document.createElement('td');
tdAcc.classList.add("actions");
 const btnVer = document.createElement('button'); btnVer.className='btn small'; btnVer.textContent='Ver'; btnVer.onclick = ()=>{ alert('ID: '+row.id+'\nNumero: '+(row.numero||'-')+'\nResponsable: '+(row.responsable||'')+'\nComentario: '+(row.comentario||'')); }; tdAcc.appendChild(btnVer); const btnDel = document.createElement('button'); btnDel.className='btn danger small'; btnDel.style.marginLeft='0px'; btnDel.textContent='Borrar'; btnDel.onclick = async ()=>{ if(currentUserRole !== 'admin'){ return alert('Sólo admin puede borrar registros'); } if(!confirm('¿Borrar registro con ID: '+row.id+' ?')) return; try{ await remove(ref(db, 'expedientes/'+row.id)); await update(ref(db, 'metadata'), { lastUpdate: new Date().toLocaleString() }); }catch(err){ console.error('Error borrando:', err); alert('Error borrando: '+err.message); } }; tdAcc.appendChild(btnDel); tr.appendChild(tdAcc); tbody.appendChild(tr); }); pageInfo.textContent = `Página ${currentPage} de ${totalPages}`; }
function tdCell(v){ const td = document.createElement('td'); td.textContent = v || ''; return td; }
prevPage.addEventListener('click', ()=>{ if(currentPage>1){ currentPage--; renderTable(); } }); nextPage.addEventListener('click', ()=>{ const totalPages = Math.max(1, Math.ceil(displayedData.length/rowsPerPage)); if(currentPage<totalPages){ currentPage++; renderTable(); } });
async function marcar(id, marcado, responsable='', otro=''){ if(!id) return; const r = ref(db, 'expedientes/'+id); try{ await update(r, { marcado: !!marcado, responsable: responsable||'', otro: otro||'', actualizado: Date.now() }); } catch(e){ console.error('Error marcar:', e); alert('Error guardando: '+e.message); } }
async function updateComentario(id, comentario){ if(!id) return; try{ await update(ref(db, 'expedientes/'+id), { comentario: comentario || '' }); await update(ref(db,'metadata'), { lastUpdate: new Date().toLocaleString() }); }catch(e){ console.error('Error comentario:', e); alert('Error guardando comentario: '+e.message); } }
fileInput.addEventListener('change', async (ev) => { if(currentUserRole !== 'admin') { alert('Solo admin puede importar'); fileInput.value = ''; return; } const file = ev.target.files[0]; if(!file) return; const fr = new FileReader(); fr.onload = async (e)=>{ try{ const data = new Uint8Array(e.target.result); const wb = XLSX.read(data, { type:'array' }); const sheet = wb.Sheets[wb.SheetNames[0]]; const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' }); await importRowsAddAll(rows); excelStatus.textContent = 'Importado OK (se agregaron filas sin borrar existentes)'; await update(ref(db,'metadata'), { lastUpdate: new Date().toLocaleString() }); }catch(err){ console.error('Import error:', err); excelStatus.textContent = 'Error: '+err.message; } finally{ fileInput.value=''; setTimeout(()=> excelStatus.textContent='', 3500); } }; fr.readAsArrayBuffer(file); });
async function importRowsAddAll(rows){ for(const row of rows){ const keys = Object.keys(row); if(keys.length===0) continue; const rawSecond = keys.length >=2 ? row[keys[1]] : ''; const norm = {}; for(const k of Object.keys(row)){ const nk = sanitizeKey(k); if(!nk) continue; norm[nk] = row[k]; } norm.numero = rawSecond !== undefined && rawSecond !== null ? String(rawSecond) : ''; const uid = makeUniqueId(); const r = ref(db, 'expedientes/' + uid); if(typeof norm.marcado === 'undefined') norm.marcado = false; if(typeof norm.responsable === 'undefined') norm.responsable = ''; try{ await update(r, { ...norm, actualizado: Date.now() }); }catch(err){ console.error('Error escribiendo fila:', err); } } }
clearBtn.addEventListener('click', async ()=>{ if(currentUserRole !== 'admin') return alert('Solo admin'); if(!confirm('¿Borrar TODO?')) return; try{ await remove(ref(db, 'expedientes')); await update(ref(db,'metadata'), { lastUpdate: new Date().toLocaleString() }); alert('Base borrada'); }catch(e){ console.error(e); alert('Error borrando: '+e.message); } });
exportBtn.addEventListener('click', ()=>{ if(!displayedData || displayedData.length===0) return alert('No hay datos a exportar'); const rows = displayedData.map(r => { const out = {}; Object.keys(r).forEach(k=>{ if(['id','marcado','actualizado','otro'].includes(k)) return; out[k]=r[k]; }); out.marcado = !!r.marcado; out.responsable = r.responsable || ''; out.otro = r.otro || ''; out.comentario = r.comentario || ''; return out; }); const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Expedientes'); XLSX.writeFile(wb, `expedientes_${(new Date()).toISOString().slice(0,10)}.xlsx`); });
