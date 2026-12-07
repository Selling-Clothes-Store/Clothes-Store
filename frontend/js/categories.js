(function () {
  async function render(container) {
    container.innerHTML = window.StoreApp.loading('Loading categories...');
    const result = await window.StoreAPI.get('/categories');
    const categories = result.data;

    container.innerHTML = `<section class="card-panel panel">
      <div class="toolbar"><span class="muted">${categories.length} categor${categories.length === 1 ? 'y' : 'ies'}</span></div>
      ${categories.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Category</th><th>Description</th><th>Created</th><th class="text-end">Actions</th></tr></thead>
        <tbody>${categories.map((category) => `<tr>
          <td class="name-cell">${window.StoreApp.escapeHtml(category.name)}</td>
          <td>${window.StoreApp.escapeHtml(category.description || '—')}</td>
          <td>${window.StoreApp.formatDate(category.createdAt)}</td>
          <td><div class="row-actions">
            <button class="icon-button" data-action="category-edit" data-id="${category._id}" aria-label="Edit category"><i class="fa-regular fa-pen-to-square"></i></button>
            <button class="icon-button text-danger" data-action="category-delete" data-id="${category._id}" aria-label="Delete category"><i class="fa-regular fa-trash-can"></i></button>
          </div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : window.StoreApp.emptyState('fa-layer-group', 'No categories yet', 'Add a category before creating products.')}</section>`;
  }

  async function openForm(id) {
    try {
      const category = id ? (await window.StoreAPI.get('/categories')).data.find((item) => item._id === id) : null;
      if (id && !category) throw new Error('Category not found.');
      window.StoreApp.modal(category ? 'Edit category' : 'Add category', `
        <form data-form="category" data-id="${category ? category._id : ''}">
          <div class="mb-3"><label class="form-label">Category name *</label><input class="form-control" name="name" maxlength="80" value="${window.StoreApp.escapeHtml(category ? category.name : '')}" required></div>
          <div><label class="form-label">Description</label><textarea class="form-control" name="description" rows="3" maxlength="500">${window.StoreApp.escapeHtml(category ? category.description : '')}</textarea></div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">${category ? 'Save changes' : 'Add category'}</button></div>
        </form>`);
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  async function save(form) {
    const body = { name: new FormData(form).get('name').trim(), description: new FormData(form).get('description').trim() };
    const id = form.dataset.id;
    if (id) await window.StoreAPI.put(`/categories/${id}`, body);
    else await window.StoreAPI.post('/categories', body);
    window.StoreApp.closeModal();
    window.StoreApp.toast(id ? 'Category updated.' : 'Category added.');
    await window.StoreApp.refresh();
  }

  async function remove(id) {
    if (!window.confirm('Delete this category? Products still assigned to it must be moved first.')) return;
    await window.StoreAPI.delete(`/categories/${id}`);
    window.StoreApp.toast('Category deleted.');
    await window.StoreApp.refresh();
  }

  window.StoreCategories = { render, openForm, save, remove };
})();
