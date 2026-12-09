(function () {
  const content = document.getElementById('customer-content');
  const modalElement = document.getElementById('customer-modal');
  let modalInstance;
  let currentUser;
  let products = [];
  let wishlistIds = new Set();
  let cart = [];
  let currentView = 'home';
  let searchTimer;
  let activePayment;
  let paymentPollTimer;
  let paymentPollInFlight = false;

  function h(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function money(value) {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
  }

  function date(value) {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(parsed);
  }

  function toast(message, error) {
    const element = document.getElementById('customer-toast');
    element.classList.toggle('toast-error', Boolean(error));
    document.getElementById('customer-toast-message').textContent = message;
    bootstrap.Toast.getOrCreateInstance(element, { delay: 3600 }).show();
  }

  function showError(message) {
    const error = document.getElementById('customer-auth-error');
    error.textContent = message;
    error.classList.remove('d-none');
  }

  function authMode(mode) {
    document.getElementById('customer-auth-error').classList.add('d-none');
    document.getElementById('customer-login-form').classList.toggle('d-none', mode !== 'login');
    document.getElementById('customer-register-form').classList.toggle('d-none', mode !== 'register');
  }

  function setAuthBusy(form, busy) {
    const button = form.querySelector('[type="submit"]');
    if (button) button.disabled = busy;
    if (button) button.textContent = busy ? 'Please wait...' : form.id === 'customer-login-form' ? 'Sign in' : 'Create account';
  }

  function showPortal(user) {
    currentUser = user;
    document.getElementById('customer-auth').classList.add('d-none');
    document.getElementById('customer-layout').classList.remove('d-none');
    const name = user.name || 'Customer';
    document.getElementById('customer-header-name').textContent = name;
    document.getElementById('customer-avatar').textContent = name.trim().charAt(0).toUpperCase();
    openView(getViewFromHash());
  }

  function getViewFromHash() {
    const view = window.location.hash.slice(1).split('?')[0];
    return ['home', 'shop', 'orders', 'wishlist', 'profile'].includes(view) ? view : 'home';
  }

  function navigate(view) {
    const nextHash = `#${view}`;
    if (window.location.hash === nextHash) openView(view);
    else window.location.hash = nextHash;
  }

  async function openView(view) {
    currentView = view;
    document.querySelectorAll('.customer-nav [data-cview]').forEach((link) => {
      link.classList.toggle('active', link.dataset.cview === view);
    });
    content.innerHTML = '<div class="loading-state"><span class="spinner-border text-primary" role="status"></span><span>Loading your store...</span></div>';
    try {
      if (view === 'home') await renderHome();
      else if (view === 'shop') await renderShop();
      else if (view === 'orders') await renderOrders();
      else if (view === 'wishlist') await renderWishlist();
      else await renderProfile();
    } catch (error) {
      content.innerHTML = `<div class="customer-empty"><i class="fa-solid fa-triangle-exclamation"></i><strong>Could not load this page</strong><span>${h(error.message)}</span><button class="btn btn-outline-primary mt-2" data-customer-action="retry">Try again</button></div>`;
    }
  }

  async function fetchProducts(search) {
    const response = await window.StoreAPI.get(`/storefront/products${window.StoreAPI.queryString({ search })}`);
    products = response.data;
    return products;
  }

  async function fetchWishlist() {
    const response = await window.StoreAPI.get('/storefront/wishlist');
    wishlistIds = new Set(response.data.map((product) => product._id));
    updateCounts();
    return response.data;
  }

  async function renderHome() {
    const [availableProducts, orders, favorites] = await Promise.all([
      fetchProducts(),
      window.StoreAPI.get('/storefront/orders'),
      fetchWishlist()
    ]);
    const recentOrders = orders.data.slice(0, 3);
    content.innerHTML = `
      <section class="customer-hero">
        <div class="customer-hero-copy"><p class="eyebrow mb-2">A LITTLE SOMETHING FOR YOU</p><h1>Welcome back, ${h(currentUser.name.split(' ')[0])}!</h1><p>Discover fresh styles and keep your favorite pieces close.</p><button class="btn btn-primary" data-cview="shop">Explore the shop <i class="fa-solid fa-arrow-right ms-2"></i></button></div>
        <div class="customer-hero-art" aria-hidden="true"><i class="fa-solid fa-bag-shopping"></i></div>
      </section>
      <section class="customer-section-grid">
        <article class="customer-panel">
          <div class="customer-panel-heading"><h2>My orders</h2><button data-cview="orders">View all <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${recentOrders.length ? `<div class="customer-orders">${recentOrders.map(orderRow).join('')}</div>` : empty('fa-box-open', 'No orders yet', 'Your purchases will appear here after checkout.')}
        </article>
        <article class="customer-panel">
          <div class="customer-panel-heading"><h2>Your wishlist</h2><button data-cview="wishlist">View all <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${favorites.length ? `<div class="customer-recommend-grid">${favorites.slice(0, 3).map((product) => productCard(product, true)).join('')}</div>` : empty('fa-heart', 'Your wishlist is empty', 'Tap the heart on a product to save it here.')}
        </article>
      </section>
      <section class="customer-panel mt-4">
        <div class="customer-panel-heading"><h2>Recommended for you</h2><button data-cview="shop">View the shop <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
        ${availableProducts.length ? `<div class="customer-recommend-grid">${availableProducts.slice(0, 3).map((product) => productCard(product)).join('')}</div>` : empty('fa-shirt', 'The shop is waiting for new styles', 'Check back when the store has added products.')}
      </section>`;
    updateCounts();
  }

  async function renderShop(search) {
    const items = await fetchProducts(search || '');
    const term = search || '';
    content.innerHTML = `
      <div class="customer-page-heading"><div><p class="eyebrow mb-1">MADE FOR YOUR EVERYDAY</p><h1>Shop the collection</h1></div>
        <div class="input-group customer-search"><span class="input-group-text bg-white border-end-0"><i class="fa-solid fa-magnifying-glass text-secondary"></i></span><input id="customer-product-search" class="form-control border-start-0" type="search" value="${h(term)}" placeholder="Search products"></div>
      </div>
      ${items.length ? `<div class="customer-product-grid">${items.map((product) => productCard(product)).join('')}</div>` : empty('fa-magnifying-glass', 'No products found', term ? 'Try another search.' : 'The store has not added products yet.')}`;
    const searchInput = document.getElementById('customer-product-search');
    searchInput.addEventListener('input', (event) => {
      clearTimeout(searchTimer);
      const value = event.target.value;
      searchTimer = setTimeout(() => {
        fetchProducts(value).then((filtered) => {
          if (currentView === 'shop' && document.getElementById('customer-product-search')) {
            document.querySelector('.customer-product-grid, .customer-empty')?.remove();
            const html = filtered.length ? `<div class="customer-product-grid">${filtered.map((product) => productCard(product)).join('')}</div>` : empty('fa-magnifying-glass', 'No products found', 'Try another search.');
            document.querySelector('.customer-page-heading').insertAdjacentHTML('afterend', html);
          }
        }).catch((error) => toast(error.message, true));
      }, 250);
    });
  }

  async function renderWishlist() {
    const favorites = await fetchWishlist();
    content.innerHTML = `<div class="customer-page-heading"><div><p class="eyebrow mb-1">SAVED FOR LATER</p><h1>Wishlist</h1></div><button class="btn btn-outline-primary" data-cview="shop">Browse products</button></div>
      ${favorites.length ? `<div class="customer-product-grid">${favorites.map((product) => productCard(product, true)).join('')}</div>` : empty('fa-heart', 'Nothing saved just yet', 'Browse the shop and tap a heart to save a style.')}`;
  }

  async function renderOrders() {
    const response = await window.StoreAPI.get('/storefront/orders');
    const orders = response.data;
    content.innerHTML = `<div class="customer-page-heading"><div><p class="eyebrow mb-1">YOUR PURCHASES</p><h1>My orders</h1></div><button class="btn btn-outline-primary" data-cview="shop">Continue shopping</button></div>
      ${orders.length ? orders.map((order) => `<article class="customer-order-card">
        <div class="customer-order-card-top"><div><h3>Order #${h(order._id.slice(-6).toUpperCase())}</h3><p>Placed ${date(order.saleDate)}</p></div><div class="text-end"><span class="badge-soft badge-ok">Completed</span><p class="fw-bold text-dark mt-2">${money(order.total)}</p></div></div>
        <div class="customer-order-items">${order.items.map((item) => `${h(item.productName)} · Size ${h(item.size)} × ${item.quantity}`).join('<br>')}</div>
      </article>`).join('') : empty('fa-box-open', 'No orders yet', 'Your order history will appear here after your first checkout.')}`;
  }

  async function renderProfile() {
    const response = await window.StoreAPI.get('/storefront/profile');
    const customer = response.data;
    content.innerHTML = `<div class="customer-page-heading"><div><p class="eyebrow mb-1">YOUR DETAILS</p><h1>Profile</h1></div></div>
      <form class="customer-profile-card" data-customer-form="profile">
        <p class="muted mb-4">Keep your contact details up to date for your store purchases.</p>
        <div class="mb-3"><label class="form-label">Full name</label><input class="form-control" name="name" maxlength="120" value="${h(customer.name)}" required></div>
        <div class="row g-3"><div class="col-md-6"><label class="form-label">Phone</label><input class="form-control" name="phone" type="tel" maxlength="30" value="${h(customer.phone)}" required></div><div class="col-md-6"><label class="form-label">Email</label><input class="form-control" value="${h(customer.email)}" readonly></div></div>
        <div class="mt-3"><label class="form-label">Address</label><textarea class="form-control" name="address" maxlength="500" rows="2">${h(customer.address || '')}</textarea></div>
        <div class="customer-form-actions"><button class="btn btn-primary" type="submit">Save changes</button></div>
      </form>`;
  }

  function productCard(product, favoriteOnly) {
    const favorite = wishlistIds.has(product._id);
    const image = `<img${product.image ? '' : ' class="product-image-placeholder"'} src="${h(product.image || 'images/customer-fashion.svg')}" alt="${h(product.name)}" loading="lazy" onerror="this.remove()">`;
    const sizes = (product.sizes || []).map((size) => `<option value="${h(size)}">${h(size)}</option>`).join('');
    return `<article class="customer-product-card">
      <div class="customer-product-image">${image}<button class="wishlist-button ${favorite ? 'active' : ''}" type="button" data-customer-action="wishlist-toggle" data-id="${product._id}" aria-label="${favorite ? 'Remove from wishlist' : 'Add to wishlist'}"><i class="fa-${favorite ? 'solid' : 'regular'} fa-heart"></i></button></div>
      <div class="customer-product-info"><small>${h(product.category ? product.category.name : 'New arrival')}</small><h3>${h(product.name)}</h3><span class="customer-product-price">${money(product.price)}</span>
        ${favoriteOnly ? '<button class="btn btn-light w-100" type="button" data-customer-action="wishlist-remove" data-id="' + product._id + '">Remove from wishlist</button>' : `<div class="customer-product-controls"><select class="form-select customer-size-select" aria-label="Choose size for ${h(product.name)}"><option value="">Size</option>${sizes}</select><button class="btn btn-outline-primary" type="button" data-customer-action="cart-add" data-id="${product._id}" aria-label="Add ${h(product.name)} to bag" ${product.stock < 1 ? 'disabled' : ''}><i class="fa-solid fa-plus"></i></button></div>${product.stock < 1 ? '<small class="text-danger mt-2">Out of stock</small>' : ''}`}
      </div>
    </article>`;
  }

  function orderRow(order) {
    const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
    return `<div class="customer-order-row"><span class="customer-order-icon"><i class="fa-solid fa-bag-shopping"></i></span><div class="customer-order-copy"><strong>Order #${h(order._id.slice(-6).toUpperCase())}</strong><small>${date(order.saleDate)} · ${count} item${count === 1 ? '' : 's'}</small></div><span class="badge-soft badge-ok">Completed</span><strong>${money(order.total)}</strong></div>`;
  }

  function empty(icon, title, description) {
    return `<div class="customer-empty"><i class="fa-solid ${icon}"></i><strong>${h(title)}</strong><span>${h(description)}</span></div>`;
  }

  function updateCounts() {
    document.getElementById('wishlist-count').textContent = wishlistIds.size;
    document.getElementById('cart-count').textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  async function toggleWishlist(id, remove) {
    const next = new Set(wishlistIds);
    const shouldAdd = !remove && !next.has(id);
    if (remove || next.has(id)) next.delete(id);
    else next.add(id);
    const response = await window.StoreAPI.put('/storefront/wishlist', { productIds: [...next] });
    wishlistIds = new Set(response.data.map((product) => product._id));
    updateCounts();
    toast(shouldAdd ? 'Added to wishlist.' : 'Removed from wishlist.');
    if (currentView === 'shop') {
      const buttons = content.querySelectorAll(`[data-customer-action="wishlist-toggle"][data-id="${id}"]`);
      buttons.forEach((button) => {
        const favorite = wishlistIds.has(id);
        button.classList.toggle('active', favorite);
        button.setAttribute('aria-label', favorite ? 'Remove from wishlist' : 'Add to wishlist');
        button.innerHTML = `<i class="fa-${favorite ? 'solid' : 'regular'} fa-heart"></i>`;
      });
    } else {
      await openView(currentView);
    }
  }

  function addToCart(button) {
    const id = button.dataset.id;
    const product = products.find((item) => item._id === id);
    const size = button.closest('.customer-product-info').querySelector('.customer-size-select').value;
    if (!product) throw new Error('This product is no longer available.');
    if (product.stock < 1) throw new Error('This product is out of stock.');
    if (!size) throw new Error('Choose a size before adding this product to your bag.');
    const existing = cart.find((item) => item.product._id === id && item.size === size);
    if (existing) {
      if (existing.quantity >= product.stock) throw new Error('There is not enough stock for another item in this size.');
      existing.quantity += 1;
    } else {
      cart.push({ product, size, quantity: 1 });
    }
    updateCounts();
    toast('Added to your bag.');
  }

  function openCart() {
    if (activePayment) {
      renderPayment(activePayment);
      bootstrap.Modal.getOrCreateInstance(modalElement).show();
      return;
    }
    const title = document.getElementById('customer-modal-title');
    const body = document.getElementById('customer-modal-body');
    title.textContent = 'Your shopping bag';
    if (!cart.length) {
      body.innerHTML = `${empty('fa-bag-shopping', 'Your bag is empty', 'Explore the collection and add something you love.')}<div class="customer-form-actions"><button class="btn btn-primary" type="button" data-cview="shop" data-bs-dismiss="modal">Browse the shop</button></div>`;
    } else {
      const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
      body.innerHTML = `<div>${cart.map((item, index) => `<div class="customer-cart-line"><span class="product-thumb">${item.product.image ? `<img src="${h(item.product.image)}" alt="" onerror="this.remove()">` : '<i class="fa-solid fa-shirt"></i>'}</span><div class="customer-order-copy"><strong>${h(item.product.name)}</strong><small>Size ${h(item.size)} · ${item.quantity} × ${money(item.product.price)}</small></div><strong>${money(item.product.price * item.quantity)}</strong><button class="icon-button text-danger" type="button" data-customer-action="cart-remove" data-index="${index}" aria-label="Remove item"><i class="fa-regular fa-trash-can"></i></button></div>`).join('')}</div>
        <div class="customer-cart-total d-flex justify-content-between"><span>Estimated total</span><strong>${money(subtotal)}</strong></div>
        <p class="form-hint">The store will confirm current stock and final prices during checkout.</p>
        <div class="customer-form-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Continue shopping</button><button class="btn btn-primary" type="button" data-customer-action="checkout">Place order</button></div>`;
    }
    bootstrap.Modal.getOrCreateInstance(modalElement).show();
  }

  function renderPayment(payment) {
    document.getElementById('customer-modal-title').textContent = 'Scan to pay';
    const expiresIn = Math.max(0, Math.ceil((new Date(payment.expiresAt).getTime() - Date.now()) / 1000));
    const itemSummary = payment.items.map((item) => `${h(item.name)} × ${item.quantity}`).join(', ');
    const qrExpired = expiresIn === 0;
    const expired = payment.status === 'expired';
    const failed = payment.status === 'failed';
    const statusText = expired
      ? 'This QR has expired. Start a new payment to try again.'
      : failed
        ? 'This payment could not be confirmed. Please contact the store before trying again.'
        : qrExpired
          ? 'The QR expired. Checking Bakong for a recent payment...'
          : 'Open your banking app and scan this code.';
    document.getElementById('customer-modal-body').innerHTML = `
      <div class="customer-payment">
        <p class="eyebrow">FASHION STORE</p>
        <h3>Scan to pay</h3>
        <p class="customer-payment-instructions">${statusText}</p>
        ${expired || failed || qrExpired ? '' : `<img class="customer-payment-qr" src="${h(payment.qrImage)}" alt="Bakong KHQR payment code">`}
        <strong class="customer-payment-total">${money(payment.total)}</strong>
        <p class="customer-payment-order">${itemSummary}</p>
        <p id="customer-payment-status" class="customer-payment-status" role="status" aria-live="polite">${expired || failed ? statusText : 'Waiting for payment...'}</p>
        ${expired || failed ? `<div class="customer-form-actions"><button class="btn btn-primary" type="button" data-customer-action="payment-retry">Try payment again</button></div>` : `<p class="customer-payment-expiry"><i class="fa-regular fa-clock"></i> ${qrExpired ? 'Expired' : 'Expires in'} <span id="customer-payment-countdown">${Math.floor(expiresIn / 60)}:${String(expiresIn % 60).padStart(2, '0')}</span></p><p class="customer-payment-note">Your items stay reserved briefly after expiry while Bakong is checked for a recent payment. The order is confirmed only after verification.</p>`}
      </div>`;
  }

  function stopPaymentPolling() {
    if (paymentPollTimer) window.clearInterval(paymentPollTimer);
    paymentPollTimer = undefined;
    paymentPollInFlight = false;
  }

  async function checkPaymentStatus() {
    if (!activePayment || paymentPollInFlight) return;
    paymentPollInFlight = true;
    try {
      const result = await window.StoreAPI.get(`/storefront/payments/${encodeURIComponent(activePayment.id)}`);
      if (result.data.status === 'paid') {
        const total = activePayment.total;
        stopPaymentPolling();
        activePayment = undefined;
        cart = [];
        updateCounts();
        bootstrap.Modal.getOrCreateInstance(modalElement).hide();
        toast(`Payment confirmed. Order total: ${money(total)}`);
        navigate('orders');
        return;
      }
      const status = document.getElementById('customer-payment-status');
      if (result.data.status === 'pending' && status) {
        const countdown = document.getElementById('customer-payment-countdown');
        status.textContent = countdown && countdown.textContent === '0:00'
          ? 'QR expired. Checking Bakong for a recent payment...'
          : 'Waiting for payment...';
        status.classList.remove('text-danger');
      }
      if (result.data.status === 'expired' || result.data.status === 'failed') {
        stopPaymentPolling();
        activePayment.status = result.data.status;
        renderPayment(activePayment);
      }
    } catch (error) {
      const status = document.getElementById('customer-payment-status');
      if (status) {
        status.textContent = `${error.message} Retrying...`;
        status.classList.add('text-danger');
      }
    } finally {
      paymentPollInFlight = false;
    }
  }

  function startPaymentPolling() {
    stopPaymentPolling();
    let seconds = 0;
    paymentPollTimer = window.setInterval(() => {
      seconds += 1;
      const countdown = document.getElementById('customer-payment-countdown');
      if (countdown && activePayment) {
        const remaining = Math.max(0, Math.ceil((new Date(activePayment.expiresAt).getTime() - Date.now()) / 1000));
        countdown.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
      }
      if (seconds % 5 === 0) checkPaymentStatus();
    }, 1000);
    checkPaymentStatus();
  }

  async function checkout() {
    if (!cart.length) return;
    const result = await window.StoreAPI.post('/storefront/payments', {
      items: cart.map((item) => ({ product: item.product._id, size: item.size, quantity: item.quantity }))
    });
    activePayment = result.data;
    renderPayment(activePayment);
    bootstrap.Modal.getOrCreateInstance(modalElement).show();
    startPaymentPolling();
  }

  async function saveProfile(form) {
    const data = new FormData(form);
    const result = await window.StoreAPI.put('/storefront/profile', {
      name: data.get('name').trim(),
      phone: data.get('phone').trim(),
      address: data.get('address').trim()
    });
    currentUser.name = result.data.name;
    document.getElementById('customer-header-name').textContent = result.data.name;
    document.getElementById('customer-avatar').textContent = result.data.name.trim().charAt(0).toUpperCase();
    toast('Profile updated.');
  }

  function bindEvents() {
    document.addEventListener('click', async (event) => {
      const authToggle = event.target.closest('[data-customer-auth]');
      if (authToggle) {
        authMode(authToggle.dataset.customerAuth);
        return;
      }

      const viewLink = event.target.closest('[data-cview]');
      if (viewLink) {
        event.preventDefault();
        navigate(viewLink.dataset.cview);
        return;
      }

      const action = event.target.closest('[data-customer-action]');
      if (!action) return;
      try {
        if (action.dataset.customerAction === 'wishlist-toggle') await toggleWishlist(action.dataset.id);
        else if (action.dataset.customerAction === 'wishlist-remove') await toggleWishlist(action.dataset.id, true);
        else if (action.dataset.customerAction === 'cart-add') addToCart(action);
        else if (action.dataset.customerAction === 'cart-remove') {
          cart.splice(Number(action.dataset.index), 1);
          updateCounts();
          openCart();
        } else if (action.dataset.customerAction === 'checkout' || action.dataset.customerAction === 'payment-retry') await checkout();
        else if (action.dataset.customerAction === 'retry') await openView(currentView);
      } catch (error) {
        toast(error.message, true);
      }
    });

    document.addEventListener('submit', async (event) => {
      const form = event.target;
      if (form.id === 'customer-login-form') {
        event.preventDefault();
        setAuthBusy(form, true);
        try {
          const user = await window.StoreAuth.login(form.elements.email.value, form.elements.password.value);
          if (user.role !== 'customer') {
            window.StoreAPI.clearToken();
            throw new Error('This is a store staff account. Use the staff sign-in page instead.');
          }
          showPortal(user);
        } catch (error) {
          showError(error.message);
        } finally {
          setAuthBusy(form, false);
        }
      } else if (form.id === 'customer-register-form') {
        event.preventDefault();
        setAuthBusy(form, true);
        try {
          const data = new FormData(form);
          const user = await window.StoreAuth.registerCustomer({
            name: data.get('name').trim(),
            email: data.get('email').trim(),
            phone: data.get('phone').trim(),
            address: data.get('address').trim(),
            password: data.get('password')
          });
          form.reset();
          showPortal(user);
        } catch (error) {
          showError(error.message);
        } finally {
          setAuthBusy(form, false);
        }
      } else if (form.matches('[data-customer-form="profile"]')) {
        event.preventDefault();
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
          await saveProfile(form);
        } catch (error) {
          toast(error.message, true);
        } finally {
          submit.disabled = false;
        }
      }
    });

    document.getElementById('customer-cart-button').addEventListener('click', openCart);
    document.getElementById('customer-logout').addEventListener('click', window.StoreAuth.logout);
    window.addEventListener('hashchange', () => openView(getViewFromHash()));
    window.addEventListener('store:logout', () => {
      stopPaymentPolling();
      activePayment = undefined;
      cart = [];
      updateCounts();
      document.getElementById('customer-layout').classList.add('d-none');
      document.getElementById('customer-auth').classList.remove('d-none');
      authMode('login');
    });
    window.addEventListener('store:auth-expired', () => {
      stopPaymentPolling();
      activePayment = undefined;
      cart = [];
      updateCounts();
      document.getElementById('customer-layout').classList.add('d-none');
      document.getElementById('customer-auth').classList.remove('d-none');
      authMode('login');
      showError('Your session expired. Please sign in again.');
    });
  }

  async function start() {
    bindEvents();
    try {
      const user = await window.StoreAuth.currentUser();
      if (user && user.role === 'customer') showPortal(user);
      else if (user) window.location.replace('index.html');
      else document.getElementById('customer-auth').classList.remove('d-none');
    } catch (error) {
      document.getElementById('customer-auth').classList.remove('d-none');
      showError(error.message);
    }
  }

  start();
})();
