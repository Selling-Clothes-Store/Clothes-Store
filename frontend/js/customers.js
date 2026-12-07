(function () {
  async function render(container) {
    container.innerHTML = window.StoreApp.loading('Loading customers...');
    const result = await window.StoreAPI.get('/customers');
    const customers = result.data;
    container.innerHTML = `<section class="card-panel panel">
      <div class="toolbar"><div class="input-group" style="max-width:330px"><span class="input-group-text bg-white border-end-0"><i class="fa-solid fa-magnifying-glass text-secondary"></i></span><input id="customer-search" class="form-control border-start-0" type="search" placeholder="Search name, phone, or email"></div><span class="muted ms-auto">${customers.length} customer${customers.length === 1 ? '' : 's'}</span></div>
      ${customers.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Address</th><th class="text-end">Actions</th></tr></thead>
      <tbody>${customers.map((customer) => `<tr>
        <td class="name-cell">${window.StoreApp.escapeHtml(customer.name)}</td><td>${window.StoreApp.escapeHtml(customer.phone)}</td><td>${window.StoreApp.escapeHtml(customer.email || '—')}</td><td>${window.StoreApp.escapeHtml(customer.address || '—')}</td>
        <td><div class="row-actions"><button class="icon-button" data-action="customer-view" data-id="${customer._id}" aria-label="View purchase history"><i class="fa-regular fa-eye"></i></button><button class="icon-button" data-action="customer-edit" data-id="${customer._id}" aria-label="Edit customer"><i class="fa-regular fa-pen-to-square"></i></button><button class="icon-button text-danger" data-action="customer-delete" data-id="${customer._id}" aria-label="Delete customer"><i class="fa-regular fa-trash-can"></i></button></div></td>
      </tr>`).join('')}</tbody></table></div>` : window.StoreApp.emptyState('fa-users', 'No customers yet', 'Add a customer or create your first customer sale.')}</section>`;

    document.getElementById('customer-search').addEventListener('input', window.StoreApp.debounce(async (event) => {
      try {
        const filtered = await window.StoreAPI.get(`/customers${window.StoreAPI.queryString({ search: event.target.value })}`);
        updateRows(container, filtered.data);
      } catch (error) {
        window.StoreApp.toast(error.message, true);
      }
    }, 250));
  }

  function updateRows(container, customers) {
    const table = container.querySelector('.table-wrap');
    const empty = container.querySelector('.empty-state');
    if (table) table.remove();
    if (empty) empty.remove();
    const toolbar = container.querySelector('.toolbar');
    toolbar.querySelector('.muted').textContent = `${customers.length} customer${customers.length === 1 ? '' : 's'}`;
    if (!customers.length) {
      toolbar.insertAdjacentHTML('afterend', window.StoreApp.emptyState('fa-users', 'No matching customers', 'Try a different search.'));
      return;
    }
    toolbar.insertAdjacentHTML('afterend', `<div class="table-wrap"><table class="data-table"><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>Address</th><th class="text-end">Actions</th></tr></thead><tbody>${customers.map((customer) => `<tr>
      <td class="name-cell">${window.StoreApp.escapeHtml(customer.name)}</td><td>${window.StoreApp.escapeHtml(customer.phone)}</td><td>${window.StoreApp.escapeHtml(customer.email || '—')}</td><td>${window.StoreApp.escapeHtml(customer.address || '—')}</td>
      <td><div class="row-actions"><button class="icon-button" data-action="customer-view" data-id="${customer._id}" aria-label="View"><i class="fa-regular fa-eye"></i></button><button class="icon-button" data-action="customer-edit" data-id="${customer._id}" aria-label="Edit"><i class="fa-regular fa-pen-to-square"></i></button><button class="icon-button text-danger" data-action="customer-delete" data-id="${customer._id}" aria-label="Delete"><i class="fa-regular fa-trash-can"></i></button></div></td>
    </tr>`).join('')}</tbody></table></div>`);
  }

  async function openForm(id) {
    try {
      const result = id ? await window.StoreAPI.get(`/customers/${id}`) : null;
      const customer = result ? result.data.customer : null;
      window.StoreApp.modal(customer ? 'Edit customer' : 'Add customer', `
        <form data-form="customer" data-id="${customer ? customer._id : ''}">
          <div class="row g-3">
            <div class="col-md-6"><label class="form-label">Full name *</label><input class="form-control" name="name" maxlength="120" value="${window.StoreApp.escapeHtml(customer ? customer.name : '')}" required></div>
            <div class="col-md-6"><label class="form-label">Phone number *</label><input class="form-control" name="phone" type="tel" maxlength="30" value="${window.StoreApp.escapeHtml(customer ? customer.phone : '')}" required></div>
            <div class="col-md-6"><label class="form-label">Email</label><input class="form-control" name="email" type="email" maxlength="254" value="${window.StoreApp.escapeHtml(customer ? customer.email : '')}"></div>
            <div class="col-md-6"><label class="form-label">Address</label><input class="form-control" name="address" maxlength="500" value="${window.StoreApp.escapeHtml(customer ? customer.address : '')}"></div>
          </div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">${customer ? 'Save changes' : 'Add customer'}</button></div>
        </form>`);
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  async function save(form) {
    const data = new FormData(form);
    const customer = {
      name: data.get('name').trim(),
      phone: data.get('phone').trim(),
      email: data.get('email').trim(),
      address: data.get('address').trim()
    };
    const id = form.dataset.id;
    if (id) await window.StoreAPI.put(`/customers/${id}`, customer);
    else await window.StoreAPI.post('/customers', customer);
    window.StoreApp.closeModal();
    window.StoreApp.toast(id ? 'Customer updated.' : 'Customer added.');
    await window.StoreApp.refresh();
  }

  async function view(id) {
    const result = await window.StoreAPI.get(`/customers/${id}`);
    const { customer, purchaseHistory } = result.data;
    window.StoreApp.modal(customer.name, `
      <div class="detail-copy mb-3"><p class="mb-1"><strong>Phone:</strong> ${window.StoreApp.escapeHtml(customer.phone)}</p><p class="mb-1"><strong>Email:</strong> ${window.StoreApp.escapeHtml(customer.email || 'Not provided')}</p><p class="mb-0"><strong>Address:</strong> ${window.StoreApp.escapeHtml(customer.address || 'Not provided')}</p></div>
      <h3 class="fs-6 mt-4">Purchase history</h3>
      ${purchaseHistory.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Items</th><th>Total</th></tr></thead><tbody>${purchaseHistory.map((sale) => `<tr><td>${window.StoreApp.formatDate(sale.saleDate)}</td><td>${sale.items.reduce((sum, item) => sum + item.quantity, 0)}</td><td class="name-cell">${window.StoreApp.money(sale.total)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No purchases recorded for this customer.</p>'}
      <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Close</button></div>`);
  }

  async function remove(id) {
    if (!window.confirm('Delete this customer? Customers with sales history cannot be deleted.')) return;
    await window.StoreAPI.delete(`/customers/${id}`);
    window.StoreApp.toast('Customer deleted.');
    await window.StoreApp.refresh();
  }

  window.StoreCustomers = { render, openForm, save, view, remove };
})();
