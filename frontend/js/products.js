(function () {
  const sizes = ['S', 'M', 'L', 'XL', 'XXL'];

  async function render(container, searchText) {
    container.innerHTML = window.StoreApp.loading('Loading products...');
    const [productsResult, categoriesResult] = await Promise.all([
      window.StoreAPI.get(`/products${window.StoreAPI.queryString({ search: searchText })}`),
      window.StoreAPI.get('/categories')
    ]);
    const products = productsResult.data;
    const categories = categoriesResult.data;

    container.innerHTML = `
      <section class="card-panel panel">
        <div class="toolbar">
          <div class="input-group" style="max-width:330px">
            <span class="input-group-text bg-white border-end-0"><i class="fa-solid fa-magnifying-glass text-secondary"></i></span>
            <input id="product-search" class="form-control border-start-0" type="search" value="${window.StoreApp.escapeHtml(searchText || '')}" placeholder="Search products">
          </div>
          <select id="product-category-filter" class="form-select" aria-label="Filter products by category">
            <option value="">All categories</option>
            ${categories.map((category) => `<option value="${category._id}">${window.StoreApp.escapeHtml(category.name)}</option>`).join('')}
          </select>
          <span class="muted ms-auto">${products.length} product${products.length === 1 ? '' : 's'}</span>
        </div>
        ${products.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Sizes</th><th>Stock</th><th class="text-end">Actions</th></tr></thead>
          <tbody>${products.map((product) => `<tr>
            <td><div class="d-flex align-items-center gap-2">${thumb(product)}<span class="name-cell">${window.StoreApp.escapeHtml(product.name)}</span></div></td>
            <td>${window.StoreApp.escapeHtml(product.category ? product.category.name : 'Uncategorized')}</td>
            <td>${window.StoreApp.money(product.price)}</td>
            <td>${window.StoreApp.escapeHtml(product.sizes.join(', '))}</td>
            <td><span class="badge-soft ${product.stock <= product.lowStockThreshold ? 'badge-warn' : 'badge-ok'}">${product.stock}</span></td>
            <td><div class="row-actions">
              <button class="icon-button" data-action="product-view" data-id="${product._id}" title="View product" aria-label="View product"><i class="fa-regular fa-eye"></i></button>
              <button class="icon-button" data-action="product-edit" data-id="${product._id}" title="Edit product" aria-label="Edit product"><i class="fa-regular fa-pen-to-square"></i></button>
              <button class="icon-button text-danger" data-action="product-delete" data-id="${product._id}" title="Delete product" aria-label="Delete product"><i class="fa-regular fa-trash-can"></i></button>
            </div></td>
          </tr>`).join('')}</tbody>
        </table></div>` : window.StoreApp.emptyState('fa-box-open', searchText ? 'No matching products' : 'No products yet', searchText ? 'Try another search term.' : 'Add your first product to start building the catalog.')}
      </section>`;

    document.getElementById('product-search').addEventListener('input', window.StoreApp.debounce(async () => {
      try {
        const search = document.getElementById('product-search').value.trim();
        const categoryId = document.getElementById('product-category-filter').value;
        const filteredResult = await window.StoreAPI.get(`/products${window.StoreAPI.queryString({ search, category: categoryId })}`);
        renderTableOnly(container, filteredResult.data, categories, searchText);
      } catch (error) {
        window.StoreApp.toast(error.message, true);
      }
    }, 250));
    document.getElementById('product-category-filter').addEventListener('change', async (event) => {
      try {
        const search = document.getElementById('product-search').value.trim();
        const filteredResult = await window.StoreAPI.get(`/products${window.StoreAPI.queryString({ search, category: event.target.value })}`);
        renderTableOnly(container, filteredResult.data, categories, search);
      } catch (error) {
        window.StoreApp.toast(error.message, true);
      }
    });
  }

  function renderTableOnly(container, products, categories, searchText) {
    const categorySelect = document.getElementById('product-category-filter');
    const currentCategory = categorySelect.value;
    const tablePanel = container.querySelector('.card-panel');
    const toolbar = tablePanel.querySelector('.toolbar');
    const oldTable = tablePanel.querySelector('.table-wrap, .empty-state');
    if (oldTable) oldTable.remove();
    const label = toolbar.querySelector('.muted');
    label.textContent = `${products.length} product${products.length === 1 ? '' : 's'}`;
    tablePanel.insertAdjacentHTML('beforeend', products.length ? productTable(products) : window.StoreApp.emptyState('fa-box-open', 'No products in this category', 'Try selecting a different category.'));
    categorySelect.value = currentCategory;
  }

  function productTable(products) {
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Sizes</th><th>Stock</th><th class="text-end">Actions</th></tr></thead>
      <tbody>${products.map((product) => `<tr>
        <td><div class="d-flex align-items-center gap-2">${thumb(product)}<span class="name-cell">${window.StoreApp.escapeHtml(product.name)}</span></div></td>
        <td>${window.StoreApp.escapeHtml(product.category ? product.category.name : 'Uncategorized')}</td>
        <td>${window.StoreApp.money(product.price)}</td>
        <td>${window.StoreApp.escapeHtml(product.sizes.join(', '))}</td>
        <td><span class="badge-soft ${product.stock <= product.lowStockThreshold ? 'badge-warn' : 'badge-ok'}">${product.stock}</span></td>
        <td><div class="row-actions">
          <button class="icon-button" data-action="product-view" data-id="${product._id}" aria-label="View"><i class="fa-regular fa-eye"></i></button>
          <button class="icon-button" data-action="product-edit" data-id="${product._id}" aria-label="Edit"><i class="fa-regular fa-pen-to-square"></i></button>
          <button class="icon-button text-danger" data-action="product-delete" data-id="${product._id}" aria-label="Delete"><i class="fa-regular fa-trash-can"></i></button>
        </div></td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  function thumb(product) {
    return `<span class="product-thumb">${product.image ? `<img src="${window.StoreApp.escapeHtml(product.image)}" alt="" loading="lazy" onerror="this.remove()">` : '<i class="fa-solid fa-shirt"></i>'}</span>`;
  }

  async function openForm(id) {
    try {
      const [categoriesResult, productResult] = await Promise.all([
        window.StoreAPI.get('/categories'),
        id ? window.StoreAPI.get(`/products/${id}`) : Promise.resolve({ data: null })
      ]);
      const product = productResult.data;
      const categories = categoriesResult.data;
      const selectedSizes = product ? product.sizes : [];
      window.StoreApp.modal(product ? 'Edit product' : 'Add a product', `
        <form data-form="product" data-id="${product ? product._id : ''}">
          <div class="row g-3">
            <div class="col-md-7"><label class="form-label">Product name *</label><input class="form-control" name="name" maxlength="160" value="${window.StoreApp.escapeHtml(product ? product.name : '')}" required></div>
            <div class="col-md-5"><label class="form-label">Category *</label><select class="form-select" name="category" required><option value="">Choose category</option>${categories.map((item) => `<option value="${item._id}" ${product && product.category._id === item._id ? 'selected' : ''}>${window.StoreApp.escapeHtml(item.name)}</option>`).join('')}</select></div>
            <div class="col-12"><label class="form-label">Description</label><textarea class="form-control" name="description" rows="2" maxlength="2000">${window.StoreApp.escapeHtml(product ? product.description : '')}</textarea></div>
            <div class="col-md-4"><label class="form-label">Price *</label><input class="form-control" name="price" type="number" min="0" step="0.01" value="${product ? product.price : ''}" required></div>
            <div class="col-md-4"><label class="form-label">Stock quantity *</label><input class="form-control" name="stock" type="number" min="0" step="1" value="${product ? product.stock : 0}" required></div>
            <div class="col-md-4"><label class="form-label">Low-stock alert at</label><input class="form-control" name="lowStockThreshold" type="number" min="0" step="1" value="${product ? product.lowStockThreshold : 5}"></div>
            <div class="col-12"><label class="form-label d-block">Available sizes *</label><div class="size-options">${sizes.map((size) => `<label class="size-option"><input class="form-check-input m-0" name="sizes" type="checkbox" value="${size}" ${selectedSizes.includes(size) ? 'checked' : ''}>${size}</label>`).join('')}</div></div>
            <div class="col-md-6"><label class="form-label">Colors</label><input class="form-control" name="colors" value="${window.StoreApp.escapeHtml(product ? product.colors.join(', ') : '')}" placeholder="Black, White, Navy"><div class="form-hint">Separate colors with commas.</div></div>
            <div class="col-md-6"><label class="form-label">Image URL</label><input class="form-control" name="image" type="url" maxlength="2000" value="${window.StoreApp.escapeHtml(product ? product.image : '')}" placeholder="https://..."></div>
          </div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">${product ? 'Save changes' : 'Add product'}</button></div>
        </form>`);
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  async function view(id) {
    try {
      const result = await window.StoreAPI.get(`/products/${id}`);
      const product = result.data;
      window.StoreApp.modal(product.name, `
        <div class="product-detail">
          <div class="detail-image">${product.image ? `<img src="${window.StoreApp.escapeHtml(product.image)}" alt="${window.StoreApp.escapeHtml(product.name)}">` : '<i class="fa-solid fa-shirt"></i>'}</div>
          <div class="detail-copy">
            <span class="badge-soft badge-warn">${window.StoreApp.escapeHtml(product.category ? product.category.name : 'Uncategorized')}</span>
            <h3>${window.StoreApp.escapeHtml(product.name)}</h3>
            <p class="muted">${window.StoreApp.escapeHtml(product.description || 'No description provided.')}</p>
            <p><strong>${window.StoreApp.money(product.price)}</strong> <span class="muted">· ${product.stock} in stock</span></p>
            <p class="muted mb-1">Sizes: ${window.StoreApp.escapeHtml(product.sizes.join(', '))}</p>
            <p class="muted mb-0">Colors: ${window.StoreApp.escapeHtml(product.colors.join(', ') || 'Not specified')}</p>
          </div>
        </div>
        <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Close</button><button class="btn btn-primary" type="button" data-action="product-edit" data-id="${product._id}">Edit product</button></div>`);
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  async function save(form) {
    const data = new FormData(form);
    const sizesValue = data.getAll('sizes');
    if (!sizesValue.length) throw new Error('Choose at least one product size.');
    const product = {
      name: data.get('name').trim(),
      description: data.get('description').trim(),
      category: data.get('category'),
      price: Number(data.get('price')),
      stock: Number(data.get('stock')),
      lowStockThreshold: Number(data.get('lowStockThreshold')),
      sizes: sizesValue,
      colors: data.get('colors').split(',').map((color) => color.trim()).filter(Boolean),
      image: data.get('image').trim()
    };
    const id = form.dataset.id;
    if (id) await window.StoreAPI.put(`/products/${id}`, product);
    else await window.StoreAPI.post('/products', product);
    window.StoreApp.closeModal();
    window.StoreApp.toast(id ? 'Product updated.' : 'Product added.');
    await window.StoreApp.refresh();
  }

  async function remove(id) {
    if (!window.confirm('Delete this product? This cannot be undone.')) return;
    await window.StoreAPI.delete(`/products/${id}`);
    window.StoreApp.toast('Product deleted.');
    await window.StoreApp.refresh();
  }

  window.StoreProducts = { render, openForm, view, save, remove };
})();
