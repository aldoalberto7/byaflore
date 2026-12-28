(() => {
  'use strict';

  const STORAGE_KEY = 'byaflore_state_v1';
  const SUPABASE_URL = 'https://rpsmnrfnganyvyddaizi.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_lNfckxHTr-h6VsX8Y1NcGw_MP4BCDIi';
  const SUPABASE_TABLE = 'store_state';
  const SUPABASE_ROW_ID = 'main';

  const DEFAULT_DATA = {
    settings: {
      storeName: 'ByAFlore',
      announcement: 'Envíos gratis en pedidos mayores a $899 MXN · Hechas a mano para durar siempre',
      whatsapp: '526568504576',
      pin: '1234'
    },
    orders: [],
    products: [
      {
        id: 'p-rosa-antiguo',
        name: 'Ramo Rosa Antiguo',
        category: 'Ramos',
        price: 680,
        badge: 'Más vendido',
        image: 'assets/dusty_rose.jpg',
        description: '18 rosas eternas en tonos rosa empolvado y rubor, acompañadas de eucalipto y papel lino marfil con moño de satín.'
      },
      {
        id: 'p-caja-champan',
        name: 'Sombrerera Champán',
        category: 'Cajas',
        price: 890,
        badge: 'Edición lujo',
        image: 'assets/champagne_box.jpg',
        description: 'Arreglo de 24 rosas eternas en tonos champán, marfil y durazno suave dentro de caja cilíndrica de terciopelo crema.'
      },
      {
        id: 'p-vino-terracota',
        name: 'Ramo Vino & Terracota',
        category: 'Ramos',
        price: 750,
        badge: 'Nuevo',
        image: 'assets/burgundy_velvet.jpg',
        description: 'Combinación intensa y elegante en vino tinto, terracota y malva suave envuelta en papel kraft oscuro con listón champán.'
      },
      {
        id: 'p-girasoles',
        name: 'Ramo Girasoles de Sol',
        category: 'Girasoles',
        price: 640,
        badge: 'Favorito',
        image: 'assets/sunflower.jpg',
        description: '7 girasoles eternos hechos pétalo a pétalo con delicadas manzanillas blancas y hojas de salvia en papel kraft natural.'
      },
      {
        id: 'p-caja-rubor',
        name: 'Sombrerera Rubor & Marfil',
        category: 'Cajas',
        price: 920,
        badge: 'Más vendido',
        image: 'assets/blush_box.jpg',
        description: '25 rosas eternas en rosa pálido, malva y crema dentro de nuestra caja redonda palo de rosa con listón de seda.'
      },
      {
        id: 'p-personalizado',
        name: 'Ramo a tu Medida (24 rosas)',
        category: 'Personalizados',
        price: 790,
        badge: 'Personalizable',
        image: 'assets/hero.jpg',
        description: 'Elige la paleta de colores, el papel y el moño. Lo armamos especialmente para ese momento único.'
      }
    ]
  };

  let state = loadState();
  let cart = [];
  let activeCategory = 'Todos';
  let isAdminAuthenticated = false;
  let currentModalProductId = null;
  let toastTimer = null;

  // ---------- Utilidades ----------
  const $ = (id) => document.getElementById(id);
  const formatMXN = (value) => `$${Number(value || 0).toLocaleString('es-MX')} MXN`;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
        products: Array.isArray(parsed.products) ? parsed.products : structuredClone(DEFAULT_DATA.products)
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('El almacenamiento del navegador está lleno. Usa fotos más ligeras o un enlace.');
    }
    pushToCloud();
  }

  async function syncFromCloud() {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?id=eq.${SUPABASE_ROW_ID}&select=data`,
        {
          headers: {
            apikey: SUPABASE_KEY,
            Accept: 'application/json'
          }
        }
      );
      if (!res.ok) return;
      const rows = await res.json();
      if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
        const remote = rows[0].data;
        state = {
          settings: { ...DEFAULT_DATA.settings, ...(remote.settings || {}) },
          products: Array.isArray(remote.products) ? remote.products : state.products
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
          // ignore storage quota errors on read
        }
        applyStoreSettings();
        renderCatalog();
        updateCartUI();
      } else {
        // Seed initial data into Supabase once table exists and is empty
        pushToCloud(true);
      }
    } catch {
      // Offline or table not yet created — stay on local state silently
    }
  }

  async function pushToCloud(silent = false) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/${SUPABASE_TABLE}?on_conflict=id`,
        {
          method: 'POST',
          headers: {
            apikey: SUPABASE_KEY,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify({
            id: SUPABASE_ROW_ID,
            data: state,
            updated_at: new Date().toISOString()
          })
        }
      );
      if (res.ok && !silent) {
        showToast('Cambios guardados y publicados en línea');
      }
    } catch {
      if (!silent) {
        showToast('Guardado en este celular (sin conexión a la nube)');
      }
    }
  }

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2800);
  }

  function sanitizePhone(phone) {
    return String(phone || '').replace(/\D/g, '');
  }

  // ---------- Renderizado Tienda ----------
  function applyStoreSettings() {
    const { storeName, announcement, whatsapp } = state.settings;
    document.title = `${storeName} · Flores Eternas Hechas a Mano`;
    $('storeNameDisplay').textContent = storeName;
    $('footerStoreName').textContent = storeName;
    $('copyrightName').textContent = storeName;
    $('currentYear').textContent = new Date().getFullYear();

    const bar = $('announcementBar');
    if (announcement && announcement.trim()) {
      bar.textContent = announcement;
      bar.hidden = false;
    } else {
      bar.hidden = true;
    }

    const msg = encodeURIComponent(`¡Hola ${storeName}! Me gustaría hacer un pedido personalizado de flores eternas.`);
    $('directWhatsappBtn').href = `https://wa.me/${sanitizePhone(whatsapp)}?text=${msg}`;
  }

  function renderCatalog() {
    const grid = $('productGrid');
    const items = activeCategory === 'Todos'
      ? state.products
      : state.products.filter((p) => p.category === activeCategory);

    if (!items.length) {
      grid.innerHTML = `<p style="grid-column: 1 / -1; text-align: center; color: var(--ink-muted); padding: 2.5rem 0;">No hay productos en esta categoría todavía.</p>`;
      return;
    }

    grid.innerHTML = items.map((p) => `
      <article class="product-card" data-id="${escapeAttr(p.id)}">
        <div class="product-media" data-action="view" data-id="${escapeAttr(p.id)}">
          <img src="${escapeAttr(p.image)}" alt="${escapeAttr(p.name)}" loading="lazy" />
          ${p.badge ? `<span class="product-badge">${escapeHtml(p.badge)}</span>` : ''}
        </div>
        <div class="product-body">
          <p class="product-category">${escapeHtml(p.category)}</p>
          <h3 class="product-name" data-action="view" data-id="${escapeAttr(p.id)}">${escapeHtml(p.name)}</h3>
          <p class="product-desc-short">${escapeHtml(p.description)}</p>
          <div class="product-footer">
            <span class="product-price">${formatMXN(p.price)}</span>
            <button type="button" class="add-mini-btn" data-action="add" data-id="${escapeAttr(p.id)}">Agregar</button>
          </div>
        </div>
      </article>
    `).join('');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  // ---------- Backdrop / Modales ----------
  function closeAllOverlays() {
    $('backdrop').hidden = true;
    $('productModal').hidden = true;
    $('cartDrawer').hidden = true;
    $('adminLoginModal').hidden = true;
    $('adminDrawer').hidden = true;
    document.body.style.overflow = '';
  }

  function openOverlay(elementId) {
    closeAllOverlays();
    $('backdrop').hidden = false;
    $(elementId).hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function openProductModal(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    currentModalProductId = product.id;
    $('modalImage').src = product.image;
    $('modalImage').alt = product.name;
    $('modalCategory').textContent = product.category;
    $('modalTitle').textContent = product.name;
    $('modalPrice').textContent = formatMXN(product.price);
    $('modalDesc').textContent = product.description;
    openOverlay('productModal');
  }

  // ---------- Carrito ----------
  function addToCart(productId) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    const existing = cart.find((item) => item.id === productId);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({ id: product.id, qty: 1 });
    }
    updateCartUI();
    showToast(`"${product.name}" agregado a tu bolsa`);
  }

  function changeCartQty(productId, delta) {
    const item = cart.find((i) => i.id === productId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      cart = cart.filter((i) => i.id !== productId);
    }
    updateCartUI();
  }

  function updateCartUI() {
    const totalCount = cart.reduce((sum, i) => sum + i.qty, 0);
    $('cartCount').textContent = totalCount;

    const container = $('cartItemsContainer');
    const footer = $('cartFooter');

    if (!cart.length) {
      container.innerHTML = `<div class="cart-empty"><p>Tu bolsa está vacía.</p><p>Agrega tus flores favoritas para armar tu pedido.</p></div>`;
      footer.hidden = true;
      return;
    }

    footer.hidden = false;
    let subtotal = 0;

    container.innerHTML = cart.map((entry) => {
      const p = state.products.find((prod) => prod.id === entry.id);
      if (!p) return '';
      const lineTotal = p.price * entry.qty;
      subtotal += lineTotal;
      return `
        <div class="cart-item">
          <img src="${escapeAttr(p.image)}" alt="${escapeAttr(p.name)}" class="cart-item-img" />
          <div class="cart-item-info">
            <p class="cart-item-name">${escapeHtml(p.name)}</p>
            <p class="cart-item-price">${formatMXN(p.price)}</p>
            <div class="qty-row">
              <div class="qty-controls">
                <button type="button" data-cart-action="dec" data-id="${escapeAttr(p.id)}" aria-label="Disminuir cantidad">−</button>
                <span>${entry.qty}</span>
                <button type="button" data-cart-action="inc" data-id="${escapeAttr(p.id)}" aria-label="Aumentar cantidad">+</button>
              </div>
              <strong>${formatMXN(lineTotal)}</strong>
            </div>
          </div>
        </div>
      `;
    }).join('');

    $('cartSubtotal').textContent = formatMXN(subtotal);
  }

  function sendOrderToWhatsApp() {
    if (!cart.length) return;
    let total = 0;
    const orderItems = [];
    const folio = 'BF-' + String(Date.now()).slice(-4);
    const lines = [`¡Hola ${state.settings.storeName}! Me gustaría hacer este pedido (*Folio: ${folio}*):`];
    cart.forEach((entry) => {
      const p = state.products.find((prod) => prod.id === entry.id);
      if (!p) return;
      const lineTotal = p.price * entry.qty;
      total += lineTotal;
      orderItems.push({ name: p.name, qty: entry.qty, price: p.price });
      lines.push(`• ${entry.qty}x ${p.name} — ${formatMXN(lineTotal)}`);
    });
    lines.push(`\n*Total estimado:* ${formatMXN(total)}`);
    const note = $('giftNote').value.trim();
    if (note) {
      lines.push(`*Dedicatoria:* ${note}`);
    }

    if (!Array.isArray(state.orders)) state.orders = [];
    state.orders.unshift({
      id: 'ord-' + Date.now(),
      folio,
      createdAt: new Date().toISOString(),
      items: orderItems,
      total,
      note,
      initialPaid: false,
      status: 'Pendiente'
    });
    saveState();
    if (isAdminAuthenticated) renderAdminOrders();

    const url = `https://wa.me/${sanitizePhone(state.settings.whatsapp)}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener');
  }

  // ---------- Panel de Administradora ----------
  function openAdminEntry() {
    if (isAdminAuthenticated) {
      renderAdminProducts();
      renderAdminOrders();
      fillStoreSettingsForm();
      openOverlay('adminDrawer');
    } else {
      $('adminLoginError').hidden = true;
      $('adminPinInput').value = '';
      openOverlay('adminLoginModal');
      setTimeout(() => $('adminPinInput').focus(), 50);
    }
  }

  function renderAdminProducts() {
    $('adminProductCount').textContent = `${state.products.length} producto${state.products.length === 1 ? '' : 's'}`;
    const list = $('adminProductList');
    list.innerHTML = state.products.map((p) => `
      <div class="admin-product-row">
        <img src="${escapeAttr(p.image)}" alt="${escapeAttr(p.name)}" />
        <div class="admin-row-info">
          <h5>${escapeHtml(p.name)}</h5>
          <p>${escapeHtml(p.category)} · <strong>${formatMXN(p.price)}</strong></p>
        </div>
        <div class="admin-row-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-admin-action="edit" data-id="${escapeAttr(p.id)}">Editar</button>
          <button type="button" class="btn btn-danger btn-sm" data-admin-action="delete" data-id="${escapeAttr(p.id)}" aria-label="Eliminar ${escapeAttr(p.name)}">✕</button>
        </div>
      </div>
    `).join('');
  }

  function openProductEditor(productId = null) {
    const form = $('productEditorForm');
    form.hidden = false;
    $('editImageFile').value = '';

    if (productId) {
      const p = state.products.find((item) => item.id === productId);
      if (!p) return;
      $('editorTitle').textContent = 'Editar producto';
      $('editProductId').value = p.id;
      $('editName').value = p.name;
      $('editPrice').value = p.price;
      $('editCategory').value = p.category;
      $('editBadge').value = p.badge || '';
      $('editDesc').value = p.description;
      $('editImagePreview').src = p.image;
      $('editImageUrl').value = p.image.startsWith('data:') ? '' : p.image;
    } else {
      $('editorTitle').textContent = 'Nuevo producto';
      $('editProductId').value = '';
      $('editName').value = '';
      $('editPrice').value = '';
      $('editCategory').value = 'Ramos';
      $('editBadge').value = 'Nuevo';
      $('editDesc').value = '';
      $('editImagePreview').src = 'assets/dusty_rose.jpg';
      $('editImageUrl').value = '';
    }
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderAdminOrders() {
    if (!Array.isArray(state.orders)) state.orders = [];
    const filterEl = $('adminOrderFilter');
    const filter = filterEl ? filterEl.value : 'Todos';
    const list = $('adminOrderList');
    const countEl = $('adminOrderCount');
    if (!list || !countEl) return;

    const filtered = filter === 'Todos'
      ? state.orders
      : state.orders.filter((o) => o.status === filter);

    countEl.textContent = `${filtered.length} pedido${filtered.length === 1 ? '' : 's'}`;

    if (!filtered.length) {
      list.innerHTML = `<div class="admin-empty-orders">No hay pedidos ${filter === 'Todos' ? 'registrados aún' : `con estatus "${escapeAttr(filter)}"`}.</div>`;
      return;
    }

    const statuses = ['Pendiente', 'En preparación', 'Listo / Enviado', 'Entregado', 'Cancelado'];
    list.innerHTML = filtered.map((order) => {
      const dateStr = new Date(order.createdAt).toLocaleString('es-MX', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      const itemsText = (order.items || []).map((i) => `${i.qty}x ${escapeAttr(i.name)}`).join(', ');
      const statusClass = order.status === 'Cancelado'
        ? 'is-cancelled'
        : order.status === 'Entregado'
          ? 'is-delivered'
          : '';
      return `
        <div class="admin-order-card ${statusClass}" data-order-id="${escapeAttr(order.id)}">
          <div class="admin-order-top">
            <div>
              <strong>${escapeAttr(order.folio)}</strong>
              <span class="admin-order-date">${dateStr}</span>
            </div>
            <strong class="admin-order-total">${formatMXN(order.total)}</strong>
          </div>
          <p class="admin-order-items">${itemsText}</p>
          ${order.note ? `<p class="admin-order-note">Dedicatoria: "${escapeAttr(order.note)}"</p>` : ''}
          <div class="admin-order-controls">
            <label class="admin-order-paid">
              <input type="checkbox" data-order-paid="${escapeAttr(order.id)}" ${order.initialPaid ? 'checked' : ''} />
              <span>Pago inicial</span>
            </label>
            <select class="admin-order-status" data-order-status="${escapeAttr(order.id)}" aria-label="Estatus del pedido ${escapeAttr(order.folio)}">
              ${statuses.map((s) => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-danger btn-sm" data-order-delete="${escapeAttr(order.id)}" aria-label="Eliminar pedido ${escapeAttr(order.folio)}">✕</button>
          </div>
        </div>
      `;
    }).join('');
  }

  $('adminOrderFilter').addEventListener('change', renderAdminOrders);

  $('adminOrderList').addEventListener('change', (e) => {
    const paidId = e.target.dataset.orderPaid;
    const statusId = e.target.dataset.orderStatus;
    if (!Array.isArray(state.orders)) return;

    if (paidId) {
      const order = state.orders.find((o) => o.id === paidId);
      if (order) {
        order.initialPaid = e.target.checked;
        saveState();
        showToast(order.initialPaid ? 'Pago inicial marcado' : 'Pago inicial desmarcado');
      }
    } else if (statusId) {
      const order = state.orders.find((o) => o.id === statusId);
      if (order) {
        order.status = e.target.value;
        saveState();
        renderAdminOrders();
        showToast(`Estatus actualizado a "${order.status}"`);
      }
    }
  });

  $('adminOrderList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-order-delete]');
    if (!btn) return;
    const id = btn.dataset.orderDelete;
    const order = (state.orders || []).find((o) => o.id === id);
    if (!order) return;
    if (confirm(`¿Eliminar el pedido ${order.folio} del seguimiento?`)) {
      state.orders = state.orders.filter((o) => o.id !== id);
      saveState();
      renderAdminOrders();
      showToast('Pedido eliminado del seguimiento');
    }
  });

  function fillStoreSettingsForm() {
    $('settingStoreName').value = state.settings.storeName;
    $('settingAnnouncement').value = state.settings.announcement;
    $('settingWhatsapp').value = state.settings.whatsapp;
    $('settingPin').value = '';
  }

  // Redimensiona la foto subida desde el celular para guardarla ligera en localStorage
  function processUploadedImage(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 820;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        callback(dataUrl);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ---------- Eventos ----------
  $('categoryFilters').addEventListener('click', (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    activeCategory = pill.dataset.category;
    document.querySelectorAll('.filter-pill').forEach((btn) => {
      const active = btn === pill;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderCatalog();
  });

  $('productGrid').addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const { action, id } = target.dataset;
    if (action === 'add') addToCart(id);
    if (action === 'view') openProductModal(id);
  });

  $('modalAddBtn').addEventListener('click', () => {
    if (currentModalProductId) {
      addToCart(currentModalProductId);
      closeAllOverlays();
    }
  });

  $('openCartBtn').addEventListener('click', () => {
    updateCartUI();
    openOverlay('cartDrawer');
  });

  $('cartItemsContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cart-action]');
    if (!btn) return;
    const { cartAction, id } = btn.dataset;
    changeCartQty(id, cartAction === 'inc' ? 1 : -1);
  });

  $('checkoutWhatsappBtn').addEventListener('click', sendOrderToWhatsApp);

  $('openAdminBtn').addEventListener('click', openAdminEntry);
  $('footerAdminBtn').addEventListener('click', openAdminEntry);

  $('backdrop').addEventListener('click', closeAllOverlays);
  $('closeProductModal').addEventListener('click', closeAllOverlays);
  $('closeCartBtn').addEventListener('click', closeAllOverlays);
  $('closeAdminLogin').addEventListener('click', closeAllOverlays);
  $('closeAdminBtn').addEventListener('click', closeAllOverlays);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllOverlays();
  });

  $('adminLoginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = $('adminPinInput').value.trim();
    if (entered === String(state.settings.pin)) {
      isAdminAuthenticated = true;
      renderAdminProducts();
      renderAdminOrders();
      fillStoreSettingsForm();
      openOverlay('adminDrawer');
      showToast('Bienvenida al panel de administradora');
    } else {
      $('adminLoginError').hidden = false;
    }
  });

  document.querySelectorAll('.admin-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.querySelectorAll('.admin-tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.admin-panel').forEach((panel) => {
        panel.hidden = panel.id !== `tab-${target}`;
      });
    });
  });

  $('addNewProductBtn').addEventListener('click', () => openProductEditor(null));
  $('cancelEditBtn').addEventListener('click', () => {
    $('productEditorForm').hidden = true;
  });

  $('editImageFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processUploadedImage(file, (dataUrl) => {
      $('editImagePreview').src = dataUrl;
      $('editImageUrl').value = '';
      showToast('Foto cargada correctamente');
    });
  });

  $('editImageUrl').addEventListener('input', (e) => {
    const url = e.target.value.trim();
    if (url) $('editImagePreview').src = url;
  });

  $('productEditorForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('editProductId').value || `p-${Date.now()}`;
    const urlVal = $('editImageUrl').value.trim();
    const imageSrc = urlVal || $('editImagePreview').getAttribute('src') || 'assets/dusty_rose.jpg';

    const updated = {
      id,
      name: $('editName').value.trim(),
      price: Number($('editPrice').value) || 0,
      category: $('editCategory').value,
      badge: $('editBadge').value.trim(),
      description: $('editDesc').value.trim(),
      image: imageSrc
    };

    const idx = state.products.findIndex((p) => p.id === id);
    if (idx >= 0) {
      state.products[idx] = updated;
      showToast('Producto actualizado');
    } else {
      state.products.unshift(updated);
      showToast('Nuevo producto agregado');
    }

    saveState();
    renderCatalog();
    renderAdminProducts();
    updateCartUI();
    $('productEditorForm').hidden = true;
  });

  $('adminProductList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-admin-action]');
    if (!btn) return;
    const { adminAction, id } = btn.dataset;
    if (adminAction === 'edit') {
      openProductEditor(id);
    } else if (adminAction === 'delete') {
      const p = state.products.find((item) => item.id === id);
      if (!p) return;
      if (confirm(`¿Seguro que deseas eliminar "${p.name}"?`)) {
        state.products = state.products.filter((item) => item.id !== id);
        cart = cart.filter((c) => c.id !== id);
        saveState();
        renderCatalog();
        renderAdminProducts();
        updateCartUI();
        showToast('Producto eliminado');
      }
    }
  });

  $('storeSettingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    state.settings.storeName = $('settingStoreName').value.trim() || DEFAULT_DATA.settings.storeName;
    state.settings.announcement = $('settingAnnouncement').value.trim();
    state.settings.whatsapp = sanitizePhone($('settingWhatsapp').value) || DEFAULT_DATA.settings.whatsapp;
    const newPin = $('settingPin').value.trim();
    if (newPin.length > 0 && newPin.length < 4) {
      showToast('El nuevo PIN debe tener al menos 4 dígitos');
      $('settingPin').focus();
      return;
    }
    const pinChanged = newPin.length >= 4;
    if (pinChanged) {
      state.settings.pin = newPin;
    }
    saveState();
    applyStoreSettings();
    $('settingPin').value = '';
    showToast(pinChanged ? 'PIN actualizado y configuración guardada' : 'Configuración de tienda guardada');
  });

  $('exportDataBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo-${state.settings.storeName.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo descargado');
  });

  $('importDataFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!Array.isArray(parsed.products)) throw new Error('Invalid');
        state = {
          settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
          products: parsed.products
        };
        saveState();
        applyStoreSettings();
        renderCatalog();
        renderAdminProducts();
        fillStoreSettingsForm();
        showToast('Respaldo importado con éxito');
      } catch {
        showToast('Archivo de respaldo no válido');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('resetDataBtn').addEventListener('click', () => {
    if (confirm('¿Restaurar todos los productos y textos originales de ejemplo?')) {
      state = structuredClone(DEFAULT_DATA);
      cart = [];
      saveState();
      applyStoreSettings();
      renderCatalog();
      renderAdminProducts();
      fillStoreSettingsForm();
      updateCartUI();
      showToast('Catálogo inicial restaurado');
    }
  });

  // Inicialización
  applyStoreSettings();
  renderCatalog();
  updateCartUI();
  syncFromCloud();
})();
