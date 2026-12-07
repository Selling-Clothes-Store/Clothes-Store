(function () {
  async function render(container, lowStockOnly) {
    container.innerHTML = window.StoreApp.loading('Loading inventory...');
    const result = await window.StoreAPI.get(`/inventory${lowStockOnly ? '?lowStock=true' : ''}`);
    const products = result.data;
    const totalUnits = products.reduce((sum, product) => sum + product.stock, 0);
    const lowCount = products.filter((product) => product.stock <= product.lowStockThreshold).length;

    container.innerHTML = `
      <section class="summary-strip">
        <article class="card-panel summary-tile"><span>Products tracked</span><strong>${products.length}</strong></article>
        <article class="card-panel summary-tile"><span>Units in stock</span><strong>${totalUnits}</strong></article>
        <article class="card-panel summary-tile"><span>Low-stock products</span><strong>${lowCount}</strong></article>
      </section>
      <section class="card-panel panel">
        <div class="toolbar">
          <label class="form-check form-switch mb-0"><input id="low-stock-toggle" class="form-check-input" type="checkbox" ${lowStockOnly ? 'checked' : ''}><span class="form-check-label ms-1">Show low stock only</span></label>
          <span class="muted ms-auto">Stock is shared across sizes for each product.</span>
        </div>
        ${products.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Product</th><th>Category</th><th>Sizes</th><th>In stock</th><th>Alert at</th><th>Status</th><th class="text-end">Action</th></tr></thead>
          <tbody>${products.map((product) => {
            const isLow = product.stock <= product.lowStockThreshold;
            return `<tr>
              <td><div class="d-flex align-items-center gap-2"><span class="product-thumb">${product.image ? `<img src="${window.StoreApp.escapeHtml(product.image)}" alt="" loading="lazy" onerror="this.remove()">` : '<i class="fa-solid fa-shirt"></i>'}</span><span class="name-cell">${window.StoreApp.escapeHtml(product.name)}</span></div></td>
              <td>${window.StoreApp.escapeHtml(product.category ? product.category.name : 'Uncategorized')}</td>
              <td>${window.StoreApp.escapeHtml(product.sizes.join(', '))}</td>
              <td class="name-cell">${product.stock}</td><td>${product.lowStockThreshold}</td>
              <td><span class="badge-soft ${isLow ? 'badge-low' : 'badge-ok'}">${product.stock === 0 ? 'Out of stock' : isLow ? 'Low stock' : 'In stock'}</span></td>
              <td><div class="row-actions"><button class="btn btn-sm btn-outline-primary" data-action="inventory-edit" data-id="${product._id}">Update stock</button></div></td>
            </tr>`;
          }).join('')}</tbody></table></div>` : window.StoreApp.emptyState('fa-boxes-stacked', 'No matching inventory', 'Try turning off the low-stock filter.')}
      </section>`;

    document.getElementById('low-stock-toggle').addEventListener('change', (event) => {
      window.StoreApp.navigate('inventory', { lowStock: event.target.checked });
    });
  }

  async function openForm(id) {
    try {
      const product = (await window.StoreAPI.get(`/products/${id}`)).data;
      window.StoreApp.modal('Update stock', `
        <form data-form="inventory" data-id="${product._id}">
          <p class="muted">Set the total stock quantity for <strong>${window.StoreApp.escapeHtml(product.name)}</strong>.</p>
          <div class="mb-3"><label class="form-label">Available units *</label><input class="form-control" type="number" name="stock" min="0" step="1" value="${product.stock}" required></div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">Save stock</button></div>
        </form>`);
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  async function save(form) {
    const stock = Number(new FormData(form).get('stock'));
    await window.StoreAPI.put(`/inventory/${form.dataset.id}`, { stock });
    window.StoreApp.closeModal();
    window.StoreApp.toast('Stock updated.');
    await window.StoreApp.refresh();
  }

  window.StoreInventory = { render, openForm, save };
})();
