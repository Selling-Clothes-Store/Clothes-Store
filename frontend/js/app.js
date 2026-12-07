(function () {
  const pageDetails = {
    dashboard: ['Dashboard', 'Welcome back. Here is what is happening today.'],
    products: ['Products', 'Manage the products and styles in your catalog.'],
    categories: ['Categories', 'Organize your products into clear collections.'],
    inventory: ['Inventory', 'Keep track of stock levels and low-stock alerts.'],
    sales: ['Sales', 'Record store sales and review completed transactions.'],
    customers: ['Customers', 'Manage customer details and purchase history.'],
    reports: ['Reports', 'Review sales performance and current inventory.'],
    settings: ['Settings', 'Connection and account information for this store.']
  };
  const modalElement = document.getElementById('app-modal');
  let modalInstance;
  let currentUser;
  let route = { page: 'dashboard', search: '', lowStock: false, period: 'daily' };
  let searchTimer;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function money(value) {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(value) || 0);
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
  }

  function loading(message) {
    return `<div class="loading-state"><span class="spinner-border text-primary" role="status"></span><span>${escapeHtml(message || 'Loading...')}</span></div>`;
  }

  function emptyState(icon, title, description) {
    return `<div class="empty-state"><i class="fa-solid ${icon}"></i><strong>${escapeHtml(title)}</strong><span>${escapeHtml(description)}</span></div>`;
  }

  function debounce(callback, wait) {
    let timer;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => callback.apply(this, args), wait);
    };
  }

  function toast(message, isError) {
    const toastElement = document.getElementById('app-toast');
    toastElement.classList.toggle('toast-error', Boolean(isError));
    document.getElementById('toast-message').textContent = message;
    bootstrap.Toast.getOrCreateInstance(toastElement, { delay: 3600 }).show();
  }

  function modal(title, content) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = content;
    modalInstance = bootstrap.Modal.getOrCreateInstance(modalElement);
    modalInstance.show();
  }

  function closeModal() {
    if (modalInstance) modalInstance.hide();
  }

  function setUser(user) {
    currentUser = user;
    const displayName = user.name || user.email || 'Admin';
    document.getElementById('user-name').textContent = displayName;
    document.getElementById('user-role').textContent = user.role === 'admin' ? 'Administrator' : 'Store staff';
    document.getElementById('user-avatar').textContent = displayName.trim().charAt(0).toUpperCase();
  }

  function showApp(user) {
    if (user.role === 'customer') {
      window.location.replace('customer.html');
      return;
    }
    setUser(user);
    document.getElementById('login-screen').classList.add('d-none');
    document.getElementById('app-shell').classList.remove('d-none');
    handleHashChange();
  }

  function showLogin() {
    document.getElementById('app-shell').classList.add('d-none');
    document.getElementById('login-screen').classList.remove('d-none');
    document.getElementById('login-email').focus();
  }

  function getRouteFromHash() {
    const [pagePart, queryPart] = window.location.hash.slice(1).split('?');
    const page = pageDetails[pagePart] ? pagePart : 'dashboard';
    const query = new URLSearchParams(queryPart || '');
    return {
      page,
      search: query.get('search') || '',
      lowStock: query.get('lowStock') === 'true',
      period: query.get('period') || 'daily'
    };
  }

  function setHash(page, options) {
    const params = new URLSearchParams();
    Object.entries(options || {}).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    const hash = `#${page}${query ? `?${query}` : ''}`;
    if (window.location.hash === hash) {
      route = getRouteFromHash();
      refresh();
    } else {
      window.location.hash = hash;
    }
    closeSidebar();
  }

  function navigate(page, options) {
    setHash(page, options);
  }

  function handleHashChange() {
    route = getRouteFromHash();
    refresh();
  }

  function pageActionMarkup(page) {
    const actions = {
      sales: '<button class="btn btn-primary" data-action="sale-create"><i class="fa-solid fa-plus me-2"></i>Create sale</button>',
      sellerDashboard: '<button class="btn btn-primary" data-action="sale-create"><i class="fa-solid fa-plus me-2"></i>New sale</button>',
      products: '<button class="btn btn-primary" data-action="product-create"><i class="fa-solid fa-plus me-2"></i>Add product</button>',
      categories: '<button class="btn btn-primary" data-action="category-create"><i class="fa-solid fa-plus me-2"></i>Add category</button>',
      customers: '<button class="btn btn-primary" data-action="customer-create"><i class="fa-solid fa-plus me-2"></i>Add customer</button>',
      settings: currentUser && currentUser.role === 'admin'
        ? '<button class="btn btn-primary" data-action="staff-create"><i class="fa-solid fa-user-plus me-2"></i>Create seller login</button>'
        : ''
    };
    return actions[page] || '';
  }

  function renderSettings(container) {
    container.innerHTML = `
      <section class="card-panel panel settings-panel">
        <div class="panel-heading"><div><h2>Account</h2><p>You are signed in to the store management system.</p></div><span class="badge-soft badge-ok">Signed in</span></div>
        <div class="settings-row"><span class="settings-icon"><i class="fa-solid fa-user"></i></span><div><strong>${escapeHtml(currentUser.name)}</strong><small>${escapeHtml(currentUser.email)} · ${escapeHtml(currentUser.role)}</small></div></div>
        <div class="settings-row"><span class="settings-icon"><i class="fa-solid fa-link"></i></span><div><strong>Backend API</strong><small>${escapeHtml(window.STORE_API_URL || 'http://localhost:5000/api')}</small></div><button class="btn btn-outline-primary btn-sm ms-auto" data-action="check-api">Check connection</button></div>
        <div class="settings-row"><span class="settings-icon"><i class="fa-solid fa-shield-halved"></i></span><div><strong>Authentication</strong><small>Protected API requests use your current sign-in token.</small></div></div>
        <div class="alert alert-light border mt-4 mb-0 small">Store products, customers, inventory, and sales are loaded from MongoDB through the backend API. This browser only keeps your sign-in token for the current session. Admins can create seller logins with the button above.</div>
      </section>`;
  }

  async function refresh() {
    if (!currentUser) return;
    const isSeller = currentUser.role === 'staff';
    const pageInfo = route.page === 'dashboard' && isSeller
      ? ['Seller dashboard', 'Manage today’s sales, products, and stock.']
      : pageDetails[route.page] || pageDetails.dashboard;
    document.getElementById('page-title').textContent = pageInfo[0];
    document.getElementById('page-subtitle').textContent = pageInfo[1];
    document.getElementById('page-actions').innerHTML = pageActionMarkup(
      route.page === 'dashboard' && isSeller ? 'sellerDashboard' : route.page
    );
    document.querySelectorAll('.sidebar-nav [data-page], .sidebar-bottom [data-page]').forEach((link) => {
      link.classList.toggle('active', link.dataset.page === route.page);
    });
    const container = document.getElementById('page-content');
    container.innerHTML = loading('Loading page...');
    try {
      if (route.page === 'dashboard' && isSeller) await window.StoreSellerDashboard.render(container);
      else if (route.page === 'dashboard') await window.StoreDashboard.render(container);
      else if (route.page === 'products') await window.StoreProducts.render(container, route.search);
      else if (route.page === 'categories') await window.StoreCategories.render(container);
      else if (route.page === 'inventory') await window.StoreInventory.render(container, route.lowStock);
      else if (route.page === 'sales') await window.StoreSales.render(container);
      else if (route.page === 'customers') await window.StoreCustomers.render(container);
      else if (route.page === 'reports') await window.StoreReports.render(container, route.period);
      else renderSettings(container);
    } catch (error) {
      container.innerHTML = `<section class="card-panel panel">${emptyState('fa-triangle-exclamation', 'Could not load this page', error.message)}<div class="text-center"><button class="btn btn-outline-primary" data-action="retry">Try again</button></div></section>`;
      if (error.message.includes('Cannot reach the API')) {
        document.getElementById('connection-label').textContent = 'API unavailable';
        document.querySelector('.status-dot').style.background = '#df5263';
      }
    }
  }

  function openSidebar() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebar-backdrop').classList.add('show');
  }

  function closeSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('show');
  }

  async function runAction(action, id, element) {
    if (action === 'product-create') await window.StoreProducts.openForm();
    else if (action === 'product-edit') await window.StoreProducts.openForm(id);
    else if (action === 'product-view') await window.StoreProducts.view(id);
    else if (action === 'product-delete') await window.StoreProducts.remove(id);
    else if (action === 'category-create') await window.StoreCategories.openForm();
    else if (action === 'category-edit') await window.StoreCategories.openForm(id);
    else if (action === 'category-delete') await window.StoreCategories.remove(id);
    else if (action === 'inventory-edit') await window.StoreInventory.openForm(id);
    else if (action === 'sale-create') await window.StoreSales.openForm();
    else if (action === 'sale-view') await window.StoreSales.view(id);
    else if (action === 'sale-add-row') window.StoreSales.addItemRow(element.closest('form'));
    else if (action === 'sale-remove-row') {
      const form = element.closest('form');
      if (form.querySelectorAll('.sale-item-row').length > 1) element.closest('.sale-item-row').remove();
      window.StoreSales.updateEstimate(form);
    } else if (action === 'customer-create') await window.StoreCustomers.openForm();
    else if (action === 'customer-edit') await window.StoreCustomers.openForm(id);
    else if (action === 'customer-view') await window.StoreCustomers.view(id);
    else if (action === 'customer-delete') await window.StoreCustomers.remove(id);
    else if (action === 'report-period') navigate('reports', { period: element.dataset.period });
    else if (action === 'check-api') {
      const result = await window.StoreAPI.get('/health');
      document.getElementById('connection-label').textContent = 'API connected';
      document.querySelector('.status-dot').style.background = '#26b67a';
      toast(`API status: ${result.status}; database: ${result.database}.`);
    } else if (action === 'staff-create') {
      modal('Create seller login', `
        <form data-form="staff">
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">Seller name *</label><input class="form-control" name="name" maxlength="100" required></div>
            <div class="col-md-6"><label class="form-label">Email *</label><input class="form-control" name="email" type="email" required></div>
            <div class="col-12"><label class="form-label">Password *</label><input class="form-control" name="password" type="password" minlength="8" required><div class="form-hint">Use a unique password and share it with the seller privately.</div></div>
          </div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">Create seller account</button></div>
        </form>`);
    } else if (action === 'retry') await refresh();
  }

  function bindEvents() {
    document.addEventListener('click', async (event) => {
      const pageLink = event.target.closest('[data-page]');
      if (pageLink) {
        event.preventDefault();
        navigate(pageLink.dataset.page);
        return;
      }
      const navButton = event.target.closest('[data-nav]');
      if (navButton) {
        navigate(navButton.dataset.nav);
        return;
      }
      const actionElement = event.target.closest('[data-action]');
      if (actionElement) {
        try {
          await runAction(actionElement.dataset.action, actionElement.dataset.id, actionElement);
        } catch (error) {
          toast(error.message, true);
        }
      }
    });

    document.addEventListener('submit', async (event) => {
      const form = event.target.closest('form[data-form]');
      if (!form) return;
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      try {
        const handlers = {
          product: window.StoreProducts.save,
          category: window.StoreCategories.save,
          inventory: window.StoreInventory.save,
          sale: window.StoreSales.save,
          customer: window.StoreCustomers.save,
          staff: async (staffForm) => {
            const values = new FormData(staffForm);
            await window.StoreAPI.post('/auth/register', {
              name: values.get('name').trim(),
              email: values.get('email').trim(),
              password: values.get('password'),
              role: 'staff'
            });
            closeModal();
            toast('Seller login created. Share the temporary password privately.');
          }
        };
        await handlers[form.dataset.form](form);
      } catch (error) {
        toast(error.message, true);
      } finally {
        if (submit && document.body.contains(submit)) submit.disabled = false;
      }
    });

    document.addEventListener('input', (event) => {
      const saleForm = event.target.closest('form[data-form="sale"]');
      if (saleForm) window.StoreSales.updateEstimate(saleForm);
    });

    document.addEventListener('change', (event) => {
      const saleForm = event.target.closest('form[data-form="sale"]');
      if (!saleForm) return;
      if (event.target.classList.contains('sale-product')) {
        window.StoreSales.syncRow(event.target.closest('.sale-item-row'));
      }
      window.StoreSales.updateEstimate(saleForm);
    });

    document.getElementById('login-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const errorBox = document.getElementById('login-error');
      const label = button.querySelector('.button-label');
      const spinner = button.querySelector('.spinner-border');
      errorBox.classList.add('d-none');
      label.textContent = 'Signing in...';
      spinner.classList.remove('d-none');
      button.disabled = true;
      try {
        const user = await window.StoreAuth.login(form.elements.email.value, form.elements.password.value);
        form.reset();
        document.getElementById('connection-label').textContent = 'API connected';
        document.querySelector('.status-dot').style.background = '#26b67a';
        showApp(user);
      } catch (error) {
        errorBox.textContent = error.message;
        errorBox.classList.remove('d-none');
      } finally {
        label.textContent = 'Sign in';
        spinner.classList.add('d-none');
        button.disabled = false;
      }
    });

    document.getElementById('logout-button').addEventListener('click', window.StoreAuth.logout);
    document.getElementById('sidebar-toggle').addEventListener('click', openSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeSidebar);
    document.getElementById('global-search').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.currentTarget.value.trim()) {
        navigate('products', { search: event.currentTarget.value.trim() });
        event.currentTarget.blur();
      }
    });
    document.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.getElementById('global-search').focus();
      }
    });
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('store:logout', showLogin);
    window.addEventListener('store:auth-expired', showLogin);
  }

  async function start() {
    bindEvents();
    if (!window.location.hash) window.location.hash = '#dashboard';
    try {
      const user = await window.StoreAuth.currentUser();
      if (user) showApp(user);
      else showLogin();
    } catch (error) {
      showLogin();
      const errorBox = document.getElementById('login-error');
      errorBox.textContent = error.message;
      errorBox.classList.remove('d-none');
    }
  }

  window.StoreApp = {
    escapeHtml,
    money,
    formatDate,
    loading,
    emptyState,
    debounce,
    toast,
    modal,
    closeModal,
    refresh,
    navigate
  };

  start();
})();
