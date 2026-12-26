const SUPABASE_URL = "https://ovlhjxlqpbnsvytbfpem.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92bGhqeGxxcGJuc3Z5dGJmcGVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzMDE5NjAsImV4cCI6MjExMzg3Nzk2MH0.UlQ1kJmsrmWulWEiygVdstqLbdcviGmAJGojITKkxfg";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let usuarioActual = null;
let rolActual = "usuario";
let matriculasCache = [];
let modoRegistro = false;

const $ = (id) => document.getElementById(id);

async function obtenerPerfil(userId) {
  const { data, error } = await sb.from("perfiles").select("rol, correo").eq("id", userId).single();
  if (error) return { rol: "usuario" };
  return data;
}

async function obtenerMatriculas() {
  const { data, error } = await sb.from("matriculas").select("*").order("creado_en", { ascending: false });
  if (error) throw error;
  return data || [];
}

async function existeDNI(dni) {
  const { data, error } = await sb.from("matriculas").select("id").eq("dni", dni).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

async function guardarMatricula(payload) {
  const { data, error } = await sb.from("matriculas").insert(payload).select().single();
  if (error) throw error;
  return data;
}

async function actualizarCarreraMatricula(id, carrera) {
  const { error } = await sb.from("matriculas").update({ carrera }).eq("id", id);
  if (error) throw error;
}

async function eliminarMatricula(id) {
  const { error } = await sb.from("matriculas").delete().eq("id", id);
  if (error) throw error;
}

const letrasRegex = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]+$/;

function setError(campo, texto) {
  const el = document.querySelector(`[data-err="${campo}"]`);
  if (el) el.textContent = texto || "";
}

function validarFormulario() {
  const dni = $("dni").value.trim();
  const nombres = $("nombres").value.trim();
  const apellidos = $("apellidos").value.trim();
  const sexo = $("sexo").value;
  const edad = Number($("edad").value);
  const carrera = $("carrera").value;
  const horario = document.querySelector('input[name="horario"]:checked')?.value || "";

  let ok = true;
  setError("dni", /^\d{8}$/.test(dni) ? "" : "El DNI debe tener 8 dígitos.");
  if (!/^\d{8}$/.test(dni)) ok = false;

  setError("nombres", letrasRegex.test(nombres) && nombres.length >= 2 ? "" : "Solo letras, tildes y ñ.");
  if (!letrasRegex.test(nombres) || nombres.length < 2) ok = false;

  setError("apellidos", letrasRegex.test(apellidos) && apellidos.length >= 2 ? "" : "Solo letras, tildes y ñ.");
  if (!letrasRegex.test(apellidos) || nombres.length < 2) ok = false;

  setError("sexo", sexo ? "" : "Seleccione el sexo.");
  if (!sexo) ok = false;

  setError("edad", edad >= 20 && edad <= 60 ? "" : "La edad debe estar entre 20 y 60.");
  if (!(edad >= 20 && edad <= 60)) ok = false;

  setError("carrera", carrera ? "" : "Seleccione una carrera.");
  if (!carrera) ok = false;

  setError("horario", horario ? "" : "Seleccione un horario.");
  if (!horario) ok = false;

  return ok ? { dni, nombres, apellidos, sexo, edad, carrera, horario } : null;
}
function generarCodigo(carrera, dni) {
  const letra = carrera.trim().charAt(0).toUpperCase();
  const ultimos3 = dni.slice(-3);
  const correlativo = String(matriculasCache.length + 1).padStart(4, "0");
  return `${letra}${ultimos3}${correlativo}`;
}

function renderTabla() {
  const q = $("buscar").value.trim().toLowerCase();
  const carreraFiltro = $("filtro-carrera").value;
  const filtradas = matriculasCache.filter((m) => {
    const matchTexto = !q || m.dni.includes(q) || m.apellidos.toLowerCase().includes(q);
    const matchCarrera = !carreraFiltro || m.carrera === carreraFiltro;
    return matchTexto && matchCarrera;
  });
  $("tabla-body").innerHTML = filtradas.map((m) => `
    <tr>
      <td><strong>${m.codigo}</strong></td><td>${m.dni}</td><td>${m.apellidos}, ${m.nombres}</td>
      <td>${m.sexo}</td><td>${m.edad}</td><td>${m.carrera}</td><td>${m.horario}</td>
      <td>
        <button class="btn btn-outline btn-sm" onclick="verConstancia(${m.id})">Constancia</button>
        ${rolActual === "admin" ? `<button class="btn btn-outline btn-sm" onclick="editarCarrera(${m.id})">Editar</button><button class="btn btn-primary btn-sm" onclick="borrar(${m.id})">Eliminar</button>` : ""}
      </td>
    </tr>
  `).join("") || `<tr><td colspan="8">Sin registros.</td></tr>`;
}

window.verConstancia = (id) => {
  const m = matriculasCache.find((x) => x.id === id);
  if (!m) return;
  $("constancia-detalle").innerHTML = `<p><strong>Código:</strong> ${m.codigo}</p><p><strong>Alumno:</strong> ${m.nombres} ${m.apellidos}</p><p><strong>DNI:</strong> ${m.dni} | <strong>Edad:</strong> ${m.edad} | <strong>Sexo:</strong> ${m.sexo}</p><p><strong>Carrera:</strong> ${m.carrera} | <strong>Horario:</strong> ${m.horario}</p><p><strong>Fecha de registro:</strong> ${new Date(m.creado_en).toLocaleDateString("es-PE")}</p>`;
  $("constancia").classList.remove("hidden");
};

window.editarCarrera = async (id) => {
  const m = matriculasCache.find((x) => x.id === id);
  if (!m) return;
  const nueva = prompt("Nueva carrera:", m.carrera);
  if (!nueva || nueva === m.carrera) return;
  try { await actualizarCarreraMatricula(id, nueva); await refrescar(); } catch (e) { alert("Error: " + e.message); }
};

window.borrar = async (id) => {
  if (!confirm("¿Eliminar esta matrícula?")) return;
  try { await eliminarMatricula(id); await refrescar(); } catch (e) { alert("Error: " + e.message); }
};

async function refrescar() { matriculasCache = await obtenerMatriculas(); renderTabla(); }

async function aplicarSesion(session) {
  if (!session?.user) {
    usuarioActual = null;
    $("auth-section").classList.remove("hidden");
    $("app-section").classList.add("hidden");
    $("sesion-bar").classList.add("hidden");
    return;
  }
  usuarioActual = session.user;
  const perfil = await obtenerPerfil(usuarioActual.id);
  rolActual = perfil.rol || "usuario";
  $("auth-section").classList.add("hidden");
  $("app-section").classList.remove("hidden");
  $("sesion-bar").classList.remove("hidden");
  $("info-usuario").innerHTML = `${usuarioActual.email} <span class="badge">${rolActual.toUpperCase()}</span>`;
  await refrescar();
}

$("tab-login").onclick = () => { modoRegistro = false; $("tab-login").classList.add("active"); $("tab-registro").classList.remove("active"); $("btn-auth").textContent = "Entrar"; };
$("tab-registro").onclick = () => { modoRegistro = true; $("tab-registro").classList.add("active"); $("tab-login").classList.remove("active"); $("btn-auth").textContent = "Crear cuenta"; };

$("form-auth").onsubmit = async (e) => {
  e.preventDefault();
  $("auth-msg").textContent = "";
  const email = $("auth-email").value.trim();
  const password = $("auth-password").value;
  const res = modoRegistro ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  if (res.error) $("auth-msg").textContent = res.error.message;
  else if (modoRegistro) $("auth-msg").textContent = "Cuenta creada. Revisa tu correo o inicia sesión.";
};

$("btn-logout").onclick = () => sb.auth.signOut();
["dni", "nombres", "apellidos", "sexo", "edad", "carrera"].forEach((id) => { $(id).addEventListener("input", validarFormulario); $(id).addEventListener("change", validarFormulario); });
$("btn-limpiar").onclick = () => { $("form-matricula").reset(); ["dni", "nombres", "apellidos", "sexo", "edad", "carrera", "horario"].forEach((c) => setError(c, "")); $("form-msg").textContent = ""; };

$("form-matricula").onsubmit = async (e) => {
  e.preventDefault();
  $("form-msg").textContent = "";
  const datos = validarFormulario();
  if (!datos) return;
  try {
    if (await existeDNI(datos.dni)) { setError("dni", "Este DNI ya se encuentra matriculado."); return; }
    const codigo = generarCodigo(datos.carrera, datos.dni);
    const creada = await guardarMatricula({ ...datos, codigo, creado_por: usuarioActual.id });
    matriculasCache.unshift(creada);
    renderTabla();
    $("form-msg").textContent = `Matrícula registrada con código ${codigo}.`;
    $("form-matricula").reset();
    window.verConstancia(creada.id);
  } catch (err) { $("form-msg").textContent = "Error: " + err.message; }
};

$("buscar").oninput = renderTabla;
$("filtro-carrera").onchange = renderTabla;
$("btn-imprimir").onclick = () => window.print();
$("btn-cerrar-constancia").onclick = () => $("constancia").classList.add("hidden");

sb.auth.onAuthStateChange((_ev, session) => aplicarSesion(session));
sb.auth.getSession().then(({ data }) => aplicarSesion(data.session));