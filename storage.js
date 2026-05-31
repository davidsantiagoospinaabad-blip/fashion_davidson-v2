/* ============================================================
   FASHION DAVISON — storage.js
   Sistema completo de localStorage:
     · Usuarios (registro, login, sesión)
     · Carrito de compras
     · Historial de órdenes
   ============================================================ */

// ─── CLAVES EN localStorage ───────────────────────────────────
const KEYS = {
  USUARIOS: 'fd_usuarios',
  SESION: 'fd_sesion',
  CARRITO: 'fd_carrito',
  HISTORIAL: 'fd_historial',
};

// ─────────────────────────────────────────────────────────────
//  UTILIDADES GENERALES
// ─────────────────────────────────────────────────────────────
function _get(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; }
  catch { return null; }
}
function _set(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ─────────────────────────────────────────────────────────────
//  MÓDULO: USUARIOS
// ─────────────────────────────────────────────────────────────
const Usuarios = {

  /** Devuelve la lista completa de usuarios registrados */
  listar() {
    return _get(KEYS.USUARIOS) || [];
  },

  /** Registra un usuario nuevo. Devuelve {ok, mensaje} */
  registrar({ nombre, email, password }) {
    const lista = this.listar();

    if (!nombre || !email || !password)
      return { ok: false, mensaje: 'Todos los campos son obligatorios.' };

    if (password.length < 6)
      return { ok: false, mensaje: 'La contraseña debe tener al menos 6 caracteres.' };

    if (lista.find(u => u.email.toLowerCase() === email.toLowerCase()))
      return { ok: false, mensaje: 'Ya existe una cuenta con ese correo.' };

    const nuevoUsuario = {
      id: Date.now(),
      nombre: nombre.trim(),
      email: email.toLowerCase().trim(),
      password,                          // En producción usaría hash
      creadoEn: new Date().toISOString(),
    };

    lista.push(nuevoUsuario);
    _set(KEYS.USUARIOS, lista);
    return { ok: true, mensaje: '¡Cuenta creada correctamente!', usuario: nuevoUsuario };
  },

  /** Valida credenciales. Devuelve {ok, usuario} */
  login({ email, password }) {
    if (!email || !password)
      return { ok: false, mensaje: 'Ingresa tu correo y contraseña.' };

    const usuario = this.listar().find(
      u => u.email === email.toLowerCase().trim() && u.password === password
    );

    if (!usuario)
      return { ok: false, mensaje: 'Correo o contraseña incorrectos.' };

    return { ok: true, usuario };
  },
};

// ─────────────────────────────────────────────────────────────
//  MÓDULO: SESIÓN
// ─────────────────────────────────────────────────────────────
const Sesion = {

  /** Inicia sesión guardando el usuario activo */
  iniciar(usuario) {
    _set(KEYS.SESION, { ...usuario, loginEn: new Date().toISOString() });
    Sesion.actualizarNavbar();
  },

  /** Cierra la sesión activa */
  cerrar() {
    localStorage.removeItem(KEYS.SESION);
    Sesion.actualizarNavbar();
    window.location.href = _resolverRuta('index.html');
  },

  /** Devuelve el usuario activo o null */
  actual() {
    return _get(KEYS.SESION);
  },

  /** Devuelve true si hay alguien logueado */
  activa() {
    return !!this.actual();
  },

  /**
   * Actualiza los elementos del navbar según el estado de la sesión.
   * Funciona en cualquier página porque resuelve las rutas relativas.
   */
  actualizarNavbar() {
    const usuario = this.actual();

    // ── Texto del dropdown principal ──────────────────────────
    const toggle = document.querySelector('.nav-item.dropdown .nav-link.dropdown-toggle');
    if (toggle) {
      toggle.textContent = usuario ? `Hola, ${usuario.nombre.split(' ')[0]}` : 'INICIA SESION';
    }

    // ── Ítem "Cerrar Sesión" ──────────────────────────────────
    const cerrarBtn = document.getElementById('btn-cerrar-sesion');
    if (cerrarBtn) {
      cerrarBtn.style.display = usuario ? 'block' : 'none';
      cerrarBtn.onclick = (e) => { e.preventDefault(); Sesion.cerrar(); };
    }

    // ── Ítems de registro / ingreso (ocultar si ya está logueado)
    const itemRegistro = document.getElementById('item-registro');
    const itemIngreso = document.getElementById('item-ingreso');
    if (itemRegistro) itemRegistro.style.display = usuario ? 'none' : 'block';
    if (itemIngreso) itemIngreso.style.display = usuario ? 'none' : 'block';

    // ── Badge del carrito ─────────────────────────────────────
    Carrito.actualizarBadge();
  },
};

// ─────────────────────────────────────────────────────────────
//  MÓDULO: CARRITO
// ─────────────────────────────────────────────────────────────
const Carrito = {

  /** Devuelve los ítems del carrito */
  obtener() {
    return _get(KEYS.CARRITO) || [];
  },

  /** Agrega o incrementa un producto en el carrito */
  agregar(producto) {
    // producto: { id, nombre, precio, imagen, marca }
    const items = this.obtener();
    const existe = items.find(i => i.id === producto.id);

    if (existe) {
      existe.cantidad++;
    } else {
      items.push({ ...producto, cantidad: 1 });
    }

    _set(KEYS.CARRITO, items);
    this.actualizarBadge();

    // Feedback visual
    _mostrarToast(`✅ ${producto.nombre} agregado al carrito`);
    return items;
  },

  /** Cambia la cantidad de un ítem (0 = eliminar) */
  actualizarCantidad(id, cantidad) {
    let items = this.obtener();
    if (cantidad <= 0) {
      items = items.filter(i => i.id !== id);
    } else {
      const item = items.find(i => i.id === id);
      if (item) item.cantidad = cantidad;
    }
    _set(KEYS.CARRITO, items);
    this.actualizarBadge();
    return items;
  },

  /** Elimina un ítem del carrito */
  eliminar(id) {
    return this.actualizarCantidad(id, 0);
  },

  /** Vacía el carrito completo */
  vaciar() {
    _set(KEYS.CARRITO, []);
    this.actualizarBadge();
  },

  /** Total de unidades en el carrito */
  totalUnidades() {
    return this.obtener().reduce((sum, i) => sum + i.cantidad, 0);
  },

  /** Total en pesos (sin IVA) */
  subtotal() {
    return this.obtener().reduce((sum, i) => {
      const precio = parseInt(i.precio.replace(/\D/g, ''), 10) || 0;
      return sum + precio * i.cantidad;
    }, 0);
  },

  /** Actualiza el badge numérico del carrito en el navbar */
  actualizarBadge() {
    const badge = document.getElementById('carrito-badge');
    if (!badge) return;
    const total = this.totalUnidades();
    badge.textContent = total;
    badge.style.display = total > 0 ? 'inline-block' : 'none';
  },

  /** Renderiza el carrito en el panel lateral */
  renderizarPanel() {
    const lista = document.getElementById('carrito-lista');
    const totalEl = document.getElementById('carrito-total');
    if (!lista) return;

    const items = this.obtener();
    if (items.length === 0) {
      lista.innerHTML = '<p style="color:var(--texto-secundario);text-align:center;padding:20px">Tu carrito está vacío 🛒</p>';
      if (totalEl) totalEl.textContent = '$0';
      return;
    }

    lista.innerHTML = items.map(item => {
      const precioNum = parseInt(item.precio.replace(/\D/g, ''), 10) || 0;
      return `
        <div class="carrito-item" style="display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--borde-sutil);">
          <img src="${item.imagen}" alt="${item.nombre}"
               onerror="this.src='https://via.placeholder.com/60x60/1c1f2b/7B61FF?text=IMG'"
               style="width:60px;height:60px;object-fit:cover;border-radius:8px;flex-shrink:0;">
          <div style="flex:1;min-width:0;">
<p style="margin:0;font-size:.8rem;font-weight:600;color:var(--morado-neon);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${decodeURIComponent(item.marca)}</p>
<p style="margin:0;font-size:.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${decodeURIComponent(item.nombre)}</p>
            <p style="margin:4px 0 0;color:var(--azul-cyan);font-weight:700;">${item.precio}</p>
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:6px;flex-shrink:0">
            <div style="display:flex;align-items:center;gap:6px;">
              <button onclick="Carrito.actualizarCantidad('${item.id}', ${item.cantidad - 1}); Carrito.renderizarPanel();"
                      style="width:24px;height:24px;border:1px solid var(--borde-sutil);background:transparent;color:white;border-radius:4px;cursor:pointer;line-height:1;">−</button>
              <span style="min-width:20px;text-align:center;">${item.cantidad}</span>
              <button onclick="Carrito.actualizarCantidad('${item.id}', ${item.cantidad + 1}); Carrito.renderizarPanel();"
                      style="width:24px;height:24px;border:1px solid var(--borde-sutil);background:transparent;color:white;border-radius:4px;cursor:pointer;line-height:1;">+</button>
            </div>
            <button onclick="Carrito.eliminar('${item.id}'); Carrito.renderizarPanel();"
                    style="font-size:.7rem;background:transparent;border:none;color:#ff4d4d;cursor:pointer;">🗑 Quitar</button>
          </div>
        </div>`;
    }).join('');

    if (totalEl) {
      totalEl.textContent = `$${this.subtotal().toLocaleString('es-CO')}`;
    }
  },
};

// ─────────────────────────────────────────────────────────────
//  MÓDULO: HISTORIAL DE ÓRDENES
// ─────────────────────────────────────────────────────────────
const Historial = {

  /** Guarda una orden confirmada */
  guardar(orden) {
    const historial = _get(KEYS.HISTORIAL) || [];
    historial.unshift({
      ...orden,
      id: `ORD-${Date.now()}`,
      fecha: new Date().toLocaleString('es-CO'),
    });
    _set(KEYS.HISTORIAL, historial);
  },

  /** Devuelve todas las órdenes guardadas */
  obtener() {
    return _get(KEYS.HISTORIAL) || [];
  },
};

// ─────────────────────────────────────────────────────────────
//  HELPERS PRIVADOS
// ─────────────────────────────────────────────────────────────

/** Resuelve la ruta hacia index.html desde cualquier subdirectorio */
function _resolverRuta(archivo) {
  const enTemplates = window.location.pathname.includes('/templates/');
  return enTemplates ? `../${archivo}` : archivo;
}

/** Muestra un toast flotante temporal */
function _mostrarToast(mensaje) {
  let toast = document.getElementById('fd-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'fd-toast';
    toast.style.cssText = `
      position:fixed; bottom:24px; right:24px; z-index:9999;
      background:linear-gradient(135deg,var(--morado-neon,#7B61FF),var(--azul-cyan,#00d4ff));
      color:#fff; padding:12px 20px; border-radius:12px;
      font-family:'Poppins',sans-serif; font-size:.85rem; font-weight:600;
      box-shadow:0 8px 32px rgba(0,0,0,.5);
      transform:translateY(80px); opacity:0;
      transition:transform .3s ease, opacity .3s ease;
      max-width:300px; pointer-events:none;
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = mensaje;
  requestAnimationFrame(() => {
    toast.style.transform = 'translateY(0)';
    toast.style.opacity = '1';
  });
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.style.transform = 'translateY(80px)';
    toast.style.opacity = '0';
  }, 3000);
}

// ─────────────────────────────────────────────────────────────
//  PANEL LATERAL DEL CARRITO (inyectado automáticamente)
// ─────────────────────────────────────────────────────────────
function _inyectarPanelCarrito() {
  if (document.getElementById('carrito-panel')) return;

  const html = `
    <!-- Overlay -->
    <div id="carrito-overlay"
         onclick="cerrarCarrito()"
         style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:1040;"></div>

    <!-- Panel lateral -->
    <div id="carrito-panel" style="
      position:fixed; top:0; right:-420px; width:min(420px,100vw);
      height:100vh; background:var(--fondo-oscuro,#0d0f1a);
      border-left:1px solid var(--borde-sutil,rgba(255,255,255,.1));
      z-index:1050; display:flex; flex-direction:column;
      transition:right .35s cubic-bezier(.4,0,.2,1);
      padding:0; box-shadow:-10px 0 40px rgba(0,0,0,.6);">

      <!-- Cabecera -->
      <div style="display:flex;justify-content:space-between;align-items:center;
                  padding:20px 24px;border-bottom:1px solid var(--borde-sutil,rgba(255,255,255,.1));">
        <h3 style="margin:0;font-size:1rem;letter-spacing:2px;text-transform:uppercase;
                   background:linear-gradient(90deg,var(--morado-neon,#7B61FF),var(--azul-cyan,#00d4ff));
                   -webkit-background-clip:text;-webkit-text-fill-color:transparent;">
          🛒 Mi Carrito
        </h3>
        <button onclick="cerrarCarrito()"
                style="background:transparent;border:none;color:white;font-size:1.4rem;cursor:pointer;line-height:1;">✕</button>
      </div>

      <!-- Lista de productos -->
      <div id="carrito-lista" style="flex:1;overflow-y:auto;padding:16px 24px;"></div>

      <!-- Pie del panel -->
      <div style="padding:20px 24px;border-top:1px solid var(--borde-sutil,rgba(255,255,255,.1));">
        <div style="display:flex;justify-content:space-between;margin-bottom:16px;">
          <span style="color:var(--texto-secundario,#888);font-size:.9rem;">Subtotal (sin IVA)</span>
          <span id="carrito-total" style="font-weight:700;color:var(--azul-cyan,#00d4ff);font-size:1.1rem;">$0</span>
        </div>
        <button onclick="irAFactura()"
                style="width:100%;padding:14px;background:linear-gradient(135deg,var(--morado-neon,#7B61FF),var(--azul-cyan,#00d4ff));
                       border:none;border-radius:12px;color:#fff;font-weight:700;font-size:.9rem;
                       letter-spacing:2px;cursor:pointer;text-transform:uppercase;">
          ✦ PROCEDER A PAGAR ✦
        </button>
        <button onclick="Carrito.vaciar(); Carrito.renderizarPanel();"
                style="width:100%;margin-top:10px;padding:10px;background:transparent;
                       border:1px solid rgba(255,77,77,.4);border-radius:12px;
                       color:#ff4d4d;font-size:.85rem;cursor:pointer;">
          🗑 Vaciar carrito
        </button>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('beforeend', html);
}

/** Abre el panel lateral del carrito */
function abrirCarrito() {
  Carrito.renderizarPanel();
  const panel = document.getElementById('carrito-panel');
  const overlay = document.getElementById('carrito-overlay');
  if (panel) panel.style.right = '0';
  if (overlay) overlay.style.display = 'block';
}

/** Cierra el panel lateral del carrito */
function cerrarCarrito() {
  const panel = document.getElementById('carrito-panel');
  const overlay = document.getElementById('carrito-overlay');
  if (panel) panel.style.right = '-420px';
  if (overlay) overlay.style.display = 'none';
}

/** Va a la página de factura */
function irAFactura() {
  const enTemplates = window.location.pathname.includes('/templates/');
  window.location.href = enTemplates ? './factura.html' : './templates/factura.html';
}

// ─────────────────────────────────────────────────────────────
//  INICIALIZACIÓN AUTOMÁTICA al cargar cualquier página
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  _inyectarPanelCarrito();
  Sesion.actualizarNavbar();
});
